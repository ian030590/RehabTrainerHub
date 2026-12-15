import assert from 'node:assert/strict';
import test from 'node:test';
import {
  authCookieName, CreateSessionForUser, CreateSignedValue, GetCookieSession, RequireSession,
} from '../_lib/auth.js';
import { GetAuthenticatedUser } from '../_lib/authorization.js';
import { CreateRawDataEnvironment } from '../_lib/rawDataTestFixtures.mjs';
import { onRequestPost as logout } from './auth/logout.js';
import { onRequestGet as me } from './auth/me.js';
import { onRequestGet as session } from './auth/session.js';
import { onRequestGet as start } from './auth/start.js';

function CreateFixture(t) {
  const { env, sqlite } = CreateRawDataEnvironment();
  t.after(() => sqlite.close());
  sqlite.exec(`
    INSERT INTO app_users (id, created_at, updated_at)
    VALUES ('account', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP), ('other', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    INSERT INTO password_accounts (email, user_id, password_hash, display_name, created_at, updated_at)
    VALUES ('a@example.test', 'account', 'old', 'Test User', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
  `);
  env.ADMIN_ALLOW_BEARER = '1';
  const user = () => sqlite.prepare("SELECT * FROM app_users WHERE id = 'account'").get();
  return { env, sqlite, user };
}

function SessionRequest(token, transport) {
  const headers = transport === 'cookie'
    ? { Cookie: `${authCookieName}=${token}` }
    : { Authorization: `Bearer ${token}` };
  return new Request('https://trainerhub.cc/api/auth/logout', { method: 'POST', headers });
}

async function AssertSession(env, token, accepted) {
  const bearer = SessionRequest(token, 'bearer');
  const cookie = SessionRequest(token, 'cookie');
  const expected = accepted ? 'account' : null;
  assert.equal((await RequireSession(bearer, env))?.sub ?? null, expected);
  assert.equal((await GetCookieSession(cookie, env))?.payload.sub ?? null, expected);
  for (const request of [bearer, cookie]) {
    assert.equal((await GetAuthenticatedUser(request, env))?.id ?? null, expected);
  }
}

test('legacy sessions last until the first real role or password change', async t => {
  const { env, sqlite, user } = CreateFixture(t);
  const legacy = await CreateSignedValue({ sub: 'account' }, env.AUTH_SESSION_SECRET, 60);
  sqlite.exec("UPDATE app_users SET role = role; UPDATE password_accounts SET password_hash = password_hash");
  await AssertSession(env, legacy, true);
  sqlite.exec("UPDATE app_users SET role = 'admin' WHERE id = 'account'");
  await AssertSession(env, legacy, false);
  assert.equal(user().session_version, 1);
  const fresh = await CreateSessionForUser(env, user());
  await AssertSession(env, fresh, true);
  sqlite.exec("UPDATE password_accounts SET password_hash = 'new' WHERE user_id = 'account'");
  await AssertSession(env, fresh, false);
  assert.equal(user().session_version, 2);
  assert.equal(sqlite.prepare("SELECT session_version FROM app_users WHERE id = 'other'").get().session_version, 0);
});

test('a deleted user cannot authenticate with a previously issued session', async t => {
  const { env, sqlite, user } = CreateFixture(t);
  const token = await CreateSessionForUser(env, user());
  sqlite.exec("DELETE FROM app_users WHERE id = 'account'");
  await AssertSession(env, token, false);
});

for (const transport of ['cookie', 'bearer']) {
  test(`logout using ${transport} revokes all existing sessions and allows a fresh sign-in`, async t => {
    const { env, user } = CreateFixture(t);
    const token = await CreateSessionForUser(env, user());
    const otherToken = await CreateSignedValue({ sub: 'account', ver: 0 }, env.AUTH_SESSION_SECRET, 60);
    const request = SessionRequest(token, transport);
    const response = await logout({ env, request });
    assert.deepEqual(await response.json(), { ok: true });
    assert.match(response.headers.get('Set-Cookie'), /Max-Age=0/);
    await AssertSession(env, token, false);
    await AssertSession(env, otherToken, false);
    assert.equal((await logout({ env, request })).status, 200);
    assert.equal(user().session_version, 1);
    await AssertSession(env, await CreateSessionForUser(env, user()), true);
  });
}

test('logout rejects disallowed origins and succeeds without a session', async t => {
  const { env, user } = CreateFixture(t);
  const token = await CreateSessionForUser(env, user());
  const request = SessionRequest(token, 'cookie');
  request.headers.set('Origin', 'https://other.example');
  assert.equal((await logout({ env, request })).status, 403);
  assert.equal((await logout({ env, request: new Request(request.url, { method: 'POST' }) })).status, 200);
  assert.equal((await logout({ env, request: SessionRequest('invalid', 'bearer') })).status, 200);
  await AssertSession(env, token, true);
});

test('auth endpoints use one user lookup for session version and profile', async t => {
  const { env, user, sqlite } = CreateFixture(t);
  sqlite.prepare("UPDATE app_users SET subject_id = ? WHERE id = 'account'").run(crypto.randomUUID());
  const token = await CreateSessionForUser(env, user());
  const prepare = t.mock.method(env.REHAB_DB, 'prepare');
  const origin = 'https://trainerhub.cc';
  for (const [handler, path, transport] of [
    [me, '/api/auth/me', 'bearer'],
    [session, '/api/auth/session', 'cookie'],
    [start, '/api/auth/start?provider=google&privacyAccepted=1&returnTo=' + origin, 'cookie'],
  ]) {
    prepare.mock.resetCalls();
    const request = new Request(origin + path, { headers: SessionRequest(token, transport).headers });
    assert.equal((await handler({ env, request })).status, 200);
    const userReads = prepare.mock.calls.filter(({ arguments: [sql] }) =>
      /FROM app_users/i.test(sql) && !/SELECT subject_id FROM/i.test(sql));
    assert.equal(userReads.length, 1, path);
  }
});
