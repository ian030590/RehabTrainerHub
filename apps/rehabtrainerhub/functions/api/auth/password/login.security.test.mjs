import assert from 'node:assert/strict';
import test from 'node:test';
import { HashPassword, VerifySignedValue } from '../../../_lib/auth.js';
import { CreateRawDataEnvironment } from '../../../_lib/rawDataTestFixtures.mjs';
import { onRequestPost as login } from './login.js';

const email = 'victim@example.test';
const password = 'fake-correct-password';
const passwordHash = await HashPassword(password);

function CreateFixture(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-06T00:00:00Z').getTime() });
  const { env, sqlite } = CreateRawDataEnvironment();
  t.after(() => sqlite.close());
  const account = { id: 'fake-user' };
  sqlite.prepare(`INSERT INTO app_users (id, email, subject_id, created_at, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`).run(account.id, email, crypto.randomUUID());
  sqlite.prepare(`INSERT INTO password_accounts (email, user_id, password_hash, display_name, created_at, updated_at)
    VALUES (?, ?, ?, 'Test User', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`).run(email, account.id, passwordHash);
  return { env, account, sqlite };
}

async function Login(fixture, ip, attemptedPassword = 'fake-wrong-password', attemptedEmail = email) {
  const request = new Request('https://trainerhub.cc/api/auth/password/login', {
    method: 'POST',
    headers: { Origin: 'https://trainerhub.cc', 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
    body: JSON.stringify({ email: attemptedEmail, password: attemptedPassword }),
  });
  return login({ request, env: fixture.env });
}

async function TenFailedAttempts(t, fixture, ip) {
  for (let index = 0; index < 10; index += 1) {
    if (index === 5) t.mock.timers.tick(61000);
    const response = await Login(fixture, ip, undefined, ' Victim@EXAMPLE.test ');
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'Invalid email or password.' });
  }
}

test('password login succeeds from another IP after ten failed attempts against the account', async t => {
  const fixture = CreateFixture(t);
  fixture.sqlite.prepare("UPDATE app_users SET role = 'therapist' WHERE id = ?").run(fixture.account.id);
  await TenFailedAttempts(t, fixture, '203.0.113.10');
  const response = await Login(fixture, '203.0.113.11', password);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.user.id, fixture.account.id);
  const claims = await VerifySignedValue(body.token, fixture.env.AUTH_SESSION_SECRET);
  assert.equal(claims.sub, fixture.account.id);
  assert.equal(claims.ver, 1);
  assert.match(response.headers.get('Set-Cookie'), /HttpOnly/);
});

test('password login limits the eleventh attempt from the same email and IP within fifteen minutes', async t => {
  const fixture = CreateFixture(t);
  const ip = '203.0.113.20';
  await TenFailedAttempts(t, fixture, ip);
  t.mock.timers.tick(61000);
  const response = await Login(fixture, ip, password);
  assert.equal(response.status, 429);
  assert.deepEqual(await response.json(), { error: 'Too many requests.' });
  assert.equal(Number(response.headers.get('Retry-After')), 15 * 60 - 122);
  assert.equal((await Login(fixture, '203.0.113.21', password)).status, 200);
  t.mock.timers.tick(15 * 60 * 1000);
  assert.equal((await Login(fixture, ip, password)).status, 200);
});

for (const attemptedEmail of [email, 'unknown@example.test']) {
  test(`password login bounds distributed guessing to one hundred attempts per hour for ${attemptedEmail}`, async t => {
    const fixture = CreateFixture(t);
    const subnet = attemptedEmail === email ? '198.51.100' : '192.0.2';
    for (let index = 1; index <= 100; index += 1) {
      const response = await Login(fixture, `${subnet}.${index}`, undefined, attemptedEmail);
      assert.equal(response.status, 401, `Attempt ${index} must reach password verification.`);
    }
    const response = await Login(fixture, `${subnet}.101`, password, attemptedEmail.toUpperCase());
    assert.equal(response.status, 429);
    assert.deepEqual(await response.json(), { error: 'Too many requests.' });
    assert.equal(Number(response.headers.get('Retry-After')), 60 * 60);
    t.mock.timers.tick(60 * 60 * 1000);
    assert.equal((await Login(fixture, `${subnet}.101`, password, attemptedEmail)).status,
      attemptedEmail === email ? 200 : 401);
  });
}

test('password login retains the six attempts per minute IP limit across accounts', async t => {
  const fixture = CreateFixture(t);
  for (let index = 0; index < 6; index += 1) {
    assert.equal((await Login(fixture, '203.0.113.30', undefined, `unknown${index}@example.test`)).status, 401);
  }
  const response = await Login(fixture, '203.0.113.30', password);
  assert.equal(response.status, 429);
  assert.deepEqual(await response.json(), { error: 'Too many requests.' });
  assert.equal(Number(response.headers.get('Retry-After')), 60);
});

test('password login still requires Turnstile when enabled', async t => {
  const fixture = CreateFixture(t);
  fixture.env.TURNSTILE_REQUIRED = '1';
  const response = await Login(fixture, '203.0.113.40', password);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Human verification failed.' });
});

test('successful logins leave only the per-IP attempt counter', async t => {
  const fixture = CreateFixture(t);
  for (let index = 0; index < 11; index += 1) {
    if (index === 5 || index === 10) t.mock.timers.tick(61000);
    assert.equal((await Login(fixture, '203.0.113.51', password)).status, 200);
  }
  assert.deepEqual(fixture.sqlite.prepare('SELECT count FROM rate_limits ORDER BY count').all().map(row => row.count), [1, 5, 5]);
});

test('a failed login increments both account counters and a success clears them', async t => {
  const fixture = CreateFixture(t);
  const ip = '203.0.113.52';
  const counts = () => fixture.sqlite.prepare('SELECT count FROM rate_limits ORDER BY count').all().map(row => row.count);
  assert.equal((await Login(fixture, ip)).status, 401);
  assert.deepEqual(counts(), [1, 1, 1]);
  assert.equal((await Login(fixture, ip, password)).status, 200);
  assert.deepEqual(counts(), [2]);
  assert.equal((await Login(fixture, ip)).status, 401);
  assert.deepEqual(counts(), [1, 1, 3]);
});
