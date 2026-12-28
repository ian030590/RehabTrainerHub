import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { onRequestPost } from './contact.js';

const origin = 'https://trainerhub.cc';
const valid = { topic: 'privacy', email: ' visitor@example.org ', message: '想取得資料副本。\n第二行。', extra: '', turnstileToken: 'token' };

// The rate limiter creates its table once per process, so every fixture shares one database.
const sqlite = new DatabaseSync(':memory:');
function Fixture(t, overrides = {}) {
  if (sqlite.prepare("SELECT 1 FROM sqlite_master WHERE name = 'rate_limits'").get()) sqlite.exec('DELETE FROM rate_limits');
  const db = { prepare: sql => ({ values: [], bind(...values) { this.values = values; return this; },
    async first() { return sqlite.prepare(sql).get(...this.values) ?? null; },
    async all() { return { results: sqlite.prepare(sql).all(...this.values) }; },
    async run() { return sqlite.prepare(sql).run(...this.values); } }) };
  const calls = [], state = { human: true, mail: 200 };
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (String(url).includes('siteverify')) return Response.json({ success: state.human, action: 'contact', hostname: 'trainerhub.cc' });
    if (state.mail === 'offline') throw new Error('offline');
    calls.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    return Response.json({}, { status: state.mail });
  });
  t.mock.method(console, 'error', () => {}); t.mock.method(console, 'warn', () => {});
  const env = { REHAB_DB: db, AUTH_BASE_URL: origin, AUTH_ALLOWED_ORIGINS: origin, TURNSTILE_SECRET_KEY: 'turnstile', TURNSTILE_REQUIRED: '1',
    RESEND_API_KEY: 're_test', CONTACT_TO_EMAIL: 'owner@example.com', ...overrides };
  const Send = (body = valid, headers = {}) => onRequestPost({ env, request: new Request(`${origin}/api/contact`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, 'CF-Connecting-IP': '203.0.113.7', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body) }) });
  return { Send, calls, state };
}

test('a contact message is emailed once, replies go to the visitor and nothing leaks in the response', async t => {
  const { Send, calls } = Fixture(t);
  const response = await Send();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.equal(calls[0].headers.Authorization, 'Bearer re_test');
  assert.match(calls[0].body.from, /<contact@email\.trainerhub\.cc>$/);
  assert.equal(calls[0].body.to, 'owner@example.com');
  assert.equal(calls[0].body.reply_to, 'visitor@example.org');
  assert.equal(calls[0].body.subject, '[居家訓練網] 資料與隱私');
  assert.match(calls[0].body.text, /想取得資料副本。\n第二行。/);
});

test('contact rejects other sites, bad fields and failed verification without sending', async t => {
  const { Send, calls, state } = Fixture(t);
  assert.equal((await Send(valid, { Origin: 'https://evil.example' })).status, 403);
  for (const change of [{ email: 'a@b' }, { email: 'a@example.org,b@example.org' }, { email: 'a@example.org\r\nBcc: b@example.org' },
    { message: ' ' }, { message: 'x'.repeat(2001) }, { topic: 'other-topic' }, { topic: '__proto__' }]) {
    assert.equal((await Send({ ...valid, ...change }, { 'CF-Connecting-IP': crypto.randomUUID() })).status, 400, JSON.stringify(change).slice(0, 60));
  }
  assert.equal((await Send('{', { 'CF-Connecting-IP': '203.0.113.8' })).status, 400);
  state.human = false;
  assert.equal((await Send(valid, { 'CF-Connecting-IP': '203.0.113.9' })).status, 403);
  assert.equal(calls.length, 0);
});

test('contact is rate limited and the hidden field quietly drops bots', async t => {
  const { Send, calls } = Fixture(t);
  assert.equal((await Send({ ...valid, extra: 'spam' })).status, 200);
  assert.equal(calls.length, 0);
  const statuses = [];
  for (let count = 0; count < 5; count++) statuses.push((await Send()).status);
  assert.deepEqual(statuses, [200, 200, 200, 200, 429]);
});

test('invalid requests cannot use up the shared daily quota', async t => {
  const { Send } = Fixture(t);
  for (let count = 0; count < 90; count++) await Send({}, { 'CF-Connecting-IP': `198.51.100.${count}` });
  assert.equal((await Send()).status, 200);
  const statuses = [];
  for (let count = 0; count < 80; count++) statuses.push((await Send(valid, { 'CF-Connecting-IP': `192.0.2.${count}` })).status);
  assert.deepEqual([statuses[78], statuses[79]], [200, 429]);
});

test('contact reports missing settings and mail failures instead of pretending', async t => {
  assert.equal((await Fixture(t, { RESEND_API_KEY: '' }).Send()).status, 503);
  assert.equal((await Fixture(t, { TURNSTILE_SECRET_KEY: '', TURNSTILE_REQUIRED: '0' }).Send()).status, 503, 'The form never runs without human verification.');
  const { Send, state } = Fixture(t);
  state.mail = 422; assert.equal((await Send()).status, 502);
  state.mail = 'offline'; assert.equal((await Send()).status, 502);
});
