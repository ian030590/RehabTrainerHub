import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import { CreateSessionForUser } from '../_lib/auth.js';
import { CreateRawDataEnvironment } from '../_lib/rawDataTestFixtures.mjs';
import { EnsureAccountSubjectId } from '../_lib/subjects.js';
import { onRequest } from '../_middleware.js';
import { onRequestGet as readAnalysis } from './admin/anonymous-analysis.js';
import { onRequestDelete } from './auth/account.js';
import { onRequestGet as listGames } from './games.js';
import { onRequestPost as createSession } from './official-game-sessions.js';
import { onRequestPost as saveRecord } from './records.js';

const origin = 'https://trainerhub.cc';
const submissionTables = ['game_review_issue_jobs', 'game_review_issues', 'game_scan_findings', 'game_release_files',
  'game_runs', 'game_run_sessions', 'game_releases', 'developer_games'];

test('no Function reads or writes the retired submission tables or bucket', async () => {
  const functionsUrl = new URL('../', import.meta.url);
  const retired = new RegExp(`\\b(?:${submissionTables.join('|')}|GAME_QUARANTINE_BUCKET|GAME_RELEASE_OWNER_USER_ID)\\b`);
  const names = (await readdir(functionsUrl, { recursive: true })).filter(name => name.endsWith('.js'));
  assert.ok(names.length > 20);
  for (const name of names) assert.doesNotMatch(await readFile(new URL(name, functionsUrl), 'utf8'), retired, name);
});

test('submission, review and package result endpoints no longer exist', async () => {
  for (const path of ['game-submissions.js', 'developer/games.js', 'game-runs.js', 'game-run-sessions.js',
    'admin/game-releases.js', 'admin/game-releases/[id].js', 'admin/game-releases/[id]/artifact.js']) {
    await assert.rejects(stat(new URL(path, import.meta.url)), { code: 'ENOENT' }, path);
  }
});

test('sign-in, catalog, official results, analysis and account deletion work without the submission tables', async t => {
  const { env, sqlite } = CreateRawDataEnvironment('drawing-defense', ['pointer']);
  t.after(() => sqlite.close());
  sqlite.exec('PRAGMA foreign_keys = ON');
  const tables = sqlite.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all().map(row => row.name);
  assert.deepEqual(submissionTables.filter(name => tables.includes(name)), [], 'Migrations must leave no submission table.');
  const insertUser = sqlite.prepare("INSERT INTO app_users (id, role, created_at, updated_at) VALUES (?, ?, 'c', 'u')");
  insertUser.run('member', 'patient');
  insertUser.run('owner', 'admin');
  assert.match(await EnsureAccountSubjectId(env.REHAB_DB, 'member'), /^[0-9a-f-]{36}$/);

  const Call = async (handler, path, id, init = {}) => handler({ env, request: new Request(`${origin}/api/${path}`, { ...init,
    headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1',
      ...(id ? { Authorization: `Bearer ${await CreateSessionForUser(env, { id })}` } : {}) } }) });
  env.ADMIN_ALLOW_BEARER = '1';
  const started = await Call(createSession, 'official-game-sessions', 'member',
    { method: 'POST', body: JSON.stringify({ gameId: 'drawing-defense', subjectId: crypto.randomUUID() }) });
  assert.equal(started.status, 201);
  const session = await started.json();
  const saved = await Call(saveRecord, 'records', 'member', { method: 'POST', body: JSON.stringify({
    appId: 'rehabtrainerhub', runtimeId: 'hub', subjectId: session.subjectId,
    officialGameVersion: session.version, runSessionToken: session.token,
    record: { id: session.recordId, userName: '', moduleId: 'drawing-defense', gameId: 'drawing-defense', config: {},
      score: { schema: 'rehab-trainer.game-score/v1', gameId: 'drawing-defense', summary: { defeated: 1 }, rounds: [{ reactionSeconds: 0.2 }] } },
  }) });
  assert.equal(saved.status, 201, await saved.clone().text());
  env.GAME_RELEASE_BUCKET = { get: async () => null };
  const games = await Call(listGames, 'games');
  assert.equal(games.status, 200);
  assert.deepEqual(await games.json(), { games: [] });
  assert.equal((await Call(readAnalysis, 'admin/anonymous-analysis', 'owner')).status, 200);

  env.RAW_DATA = { delete: async () => {} };
  env.OCULOMOTOR_DATA = { delete: async () => {}, list: async () => ({ objects: [], truncated: false }) };
  const deleted = await Call(onRequestDelete, 'auth/account', 'member', { method: 'DELETE', body: '{"confirm":"delete"}' });
  assert.equal(deleted.status, 200);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM app_users WHERE id = 'member'").get().n, 0);
});

test('the retired developer page leads to the contact form', async () => {
  for (const path of ['/developer', '/developer/', '/developer/index.html?release=x']) {
    const response = await onRequest({ request: new Request(origin + path), next: () => new Response('next') });
    assert.equal(response.status, 301, path);
    assert.equal(response.headers.get('location'), `${origin}/about/#contact`, path);
  }
  const other = await onRequest({ request: new Request(`${origin}/developers-note/`), next: () => new Response('next') });
  assert.equal(other.status, 200);
});
