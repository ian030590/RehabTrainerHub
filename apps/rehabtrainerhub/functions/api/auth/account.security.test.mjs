import assert from 'node:assert/strict';
import test from 'node:test';
import { CreateSessionForUser, RequireSession } from '../../_lib/auth.js';
import { CreateRawDataEnvironment } from '../../_lib/rawDataTestFixtures.mjs';

const origin = 'https://trainerhub.cc';
const userId = 'account-user';
const subjectId = '00000000-0000-4000-8000-000000000001';
const otherSubjectId = '00000000-0000-4000-8000-000000000002';
const Handlers = () => import('./account.js');

// A bucket that pages its listings, so the handler has to follow cursors.
function CreateBucket() {
  const objects = new Set();
  return { objects, fail: false,
    async delete(keys) {
      if (this.fail) throw new Error('bucket unavailable');
      for (const key of [keys].flat()) objects.delete(key);
    },
    async list({ prefix, cursor }) {
      const keys = [...objects].filter(key => key.startsWith(prefix) && (!cursor || key > cursor)).sort();
      const page = keys.slice(0, 2);
      return { objects: page.map(key => ({ key })), truncated: keys.length > 2, cursor: keys.length > 2 ? page.at(-1) : undefined };
    } };
}

const Variants = key => [key, `receipts/${key}`, `checksums/${key}`];
const ownRounds = `pending/rounds/stroop/${subjectId}/2026-12-01/record-1.csv`;
const ownHand = `pending/hand/motor-cortex-rehab/${subjectId}/2026-12-01/record-2.csv`;
const otherRounds = `pending/rounds/stroop/${otherSubjectId}/2026-12-01/record-3.csv`;

function CreateFixture(t) {
  const fixture = CreateRawDataEnvironment();
  const { env, sqlite } = fixture;
  t.after(() => sqlite.close());
  env.RAW_DATA = CreateBucket();
  env.OCULOMOTOR_DATA = CreateBucket();
  sqlite.exec('PRAGMA foreign_keys = ON');
  const insertUser = sqlite.prepare("INSERT INTO app_users (id, subject_id, created_at, updated_at) VALUES (?, ?, 'c', 'u')");
  insertUser.run(userId, subjectId);
  insertUser.run('other', otherSubjectId);
  const insertRecord = sqlite.prepare(`INSERT INTO training_records (id, subject_id, user_id, app_id, runtime_id, module_id,
    saved_at, payload_json, created_at, updated_at) VALUES (?, ?, ?, 'rehabtrainerhub', 'hub', 'stroop', 's', ?, 'c', 'u')`);
  // The second account's key inside this account's payload must not be deleted.
  insertRecord.run('record-1', subjectId, userId, JSON.stringify({ rawFiles: [{ key: ownRounds }, { key: otherRounds }, null, 'text'] }));
  insertRecord.run('record-2', subjectId, userId, JSON.stringify({ rawFiles: [{ key: ownHand }] }));
  insertRecord.run('record-broken', subjectId, userId, '{broken');
  insertRecord.run('record-3', otherSubjectId, 'other', JSON.stringify({ rawFiles: [{ key: otherRounds }] }));
  for (const key of [ownRounds, ownHand, otherRounds].flatMap(Variants)) env.RAW_DATA.objects.add(key);
  for (const key of ['a', 'b', 'c', 'd', 'e'].flatMap(id => Variants(`users/${userId}/${id}.csv`))) env.OCULOMOTOR_DATA.objects.add(key);
  env.OCULOMOTOR_DATA.objects.add(`users/${userId}-other/a.csv`);
  sqlite.exec(`
    INSERT INTO password_accounts (email, user_id, password_hash, display_name, created_at, updated_at)
      VALUES ('a@example.test', '${userId}', 'hash', 'A', 'c', 'u');
    INSERT INTO provider_accounts (provider, provider_user_id, user_id, linked_at, updated_at) VALUES ('google', '1', '${userId}', 'c', 'u');
    INSERT INTO builder_auth_codes (code_hash, user_id, code_challenge, expires_at) VALUES ('code', '${userId}', 'x', 1);
    INSERT INTO developer_games (id, slug, owner_user_id, developer_display_name, title, created_at, updated_at)
      VALUES ('game', 'fixture-game', 'other', 'Other', 'Fixture', 'c', 'u');
  `);
  return fixture;
}

function SeedGameRun(sqlite) {
  sqlite.exec(`INSERT INTO game_releases (id, game_id, version, submitted_developer_name, submitted_title, artifact_type,
    status, content_sha256, package_bytes, uncompressed_bytes, file_count, jspsych_version, files_json, scan_summary_json,
    submitted_at, created_at, updated_at) VALUES ('release', 'game', '1.0.0', 'd', 't', 'zip', 'approved', 'x', 1, 1, 1,
    'none', '[]', '{}', 'c', 'c', 'u')`);
  sqlite.exec(`INSERT INTO game_runs (id, game_id, release_id, subject_id, user_id, client_run_id, result_json, created_at)
    VALUES ('run', 'game', 'release', '${subjectId}', '${userId}', 'client-run', '{}', 'c')`);
}

async function Delete(fixture, { body = '{"confirm":"delete"}', headers = {}, token } = {}) {
  const { onRequestDelete } = await Handlers();
  const bearer = token === undefined ? await CreateSessionForUser(fixture.env, { id: userId }) : token;
  return onRequestDelete({ env: fixture.env, request: new Request(`${origin}/api/auth/account`, {
    method: 'DELETE', body,
    headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1',
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), ...headers },
  }) });
}

const Count = (fixture, table, column = 'user_id') =>
  fixture.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`).get(userId).n;
const Snapshot = fixture => ({ raw: [...fixture.env.RAW_DATA.objects].sort(), eye: [...fixture.env.OCULOMOTOR_DATA.objects].sort(),
  users: Count(fixture, 'app_users', 'id'), records: Count(fixture, 'training_records'), runs: Count(fixture, 'game_runs') });

test('account deletion removes its files and rows, leaves others, and ends the session', async t => {
  const fixture = CreateFixture(t);
  SeedGameRun(fixture.sqlite);
  const token = await CreateSessionForUser(fixture.env, { id: userId });
  const response = await Delete(fixture, { token });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.match(response.headers.get('Set-Cookie'), /Max-Age=0/);
  assert.deepEqual([...fixture.env.RAW_DATA.objects].sort(), Variants(otherRounds).sort());
  assert.deepEqual([...fixture.env.OCULOMOTOR_DATA.objects], [`users/${userId}-other/a.csv`]);
  assert.equal(Count(fixture, 'app_users', 'id'), 0);
  for (const table of ['training_records', 'game_runs', 'password_accounts', 'provider_accounts', 'builder_auth_codes']) {
    assert.equal(Count(fixture, table), 0, table);
  }
  assert.equal(fixture.sqlite.prepare('SELECT COUNT(*) AS n FROM game_runs').get().n, 0);
  assert.equal(fixture.sqlite.prepare("SELECT COUNT(*) AS n FROM training_records WHERE user_id = 'other'").get().n, 1);
  assert.equal(await RequireSession(new Request(origin, { headers: { Authorization: `Bearer ${token}` } }), fixture.env), null);
  assert.equal((await Delete(fixture, { token })).status, 401);
});

test('account deletion requires sign-in, an allowed origin and the exact confirmation', async t => {
  const fixture = CreateFixture(t);
  const before = Snapshot(fixture);
  assert.equal((await Delete(fixture, { token: null })).status, 401);
  assert.equal((await Delete(fixture, { headers: { Origin: 'https://other.example' } })).status, 403);
  for (const body of ['{', '{}', '{"confirm":"yes"}', '{"confirm":"delete","extra":1}', '[]', 'null']) {
    assert.equal((await Delete(fixture, { body })).status, 400, body);
  }
  assert.deepEqual(Snapshot(fixture), before);
});

test('account deletion is rate limited', async t => {
  const fixture = CreateFixture(t);
  const statuses = [];
  for (let attempt = 0; attempt < 11; attempt += 1) statuses.push((await Delete(fixture, { body: '{}' })).status);
  assert.equal(statuses.at(-1), 429);
});

for (const [name, sql] of [
  ['a therapist', `UPDATE app_users SET role = 'therapist' WHERE id = '${userId}'`],
  ['an admin', `UPDATE app_users SET role = 'admin' WHERE id = '${userId}'`],
  ['a game owner', `UPDATE developer_games SET owner_user_id = '${userId}'`],
  ['an article author', `INSERT INTO education_articles (id, slug, title, content, author_user_id, created_at, updated_at)
    VALUES ('article', 'a', 't', 'c', '${userId}', 'c', 'u')`],
  ['an audit actor', `INSERT INTO admin_audit_events (id, actor_user_id, action, created_at) VALUES ('event', '${userId}', 'x', 'c')`],
]) {
  test(`account deletion refuses ${name} and deletes nothing`, async t => {
    const fixture = CreateFixture(t);
    fixture.sqlite.exec(sql);
    const before = Snapshot(fixture);
    // A role change revokes earlier sessions, so sign in after it.
    const version = fixture.sqlite.prepare('SELECT session_version AS v FROM app_users WHERE id = ?').get(userId).v;
    const token = await CreateSessionForUser(fixture.env, { id: userId, session_version: version });
    assert.equal((await Delete(fixture, { token })).status, 409);
    assert.deepEqual(Snapshot(fixture), before);
  });
}

for (const binding of ['RAW_DATA', 'OCULOMOTOR_DATA']) {
  test(`account deletion keeps the database when ${binding} deletion fails, then succeeds on retry`, async t => {
    const fixture = CreateFixture(t);
    fixture.env[binding].fail = true;
    assert.equal((await Delete(fixture)).status, 503);
    assert.equal(Count(fixture, 'app_users', 'id'), 1);
    assert.equal(Count(fixture, 'training_records'), 3);
    fixture.env[binding].fail = false;
    assert.equal((await Delete(fixture)).status, 200);
    assert.equal(Count(fixture, 'app_users', 'id'), 0);
  });
}

test('cross-origin callers may preflight DELETE', async t => {
  const fixture = CreateFixture(t);
  const { onRequestOptions } = await Handlers();
  const response = onRequestOptions({ env: fixture.env, request: new Request(`${origin}/api/auth/account`,
    { method: 'OPTIONS', headers: { Origin: origin } }) });
  assert.match(response.headers.get('Access-Control-Allow-Methods'), /DELETE/);
});
