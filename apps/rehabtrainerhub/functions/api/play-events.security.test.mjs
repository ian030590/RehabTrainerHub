import assert from 'node:assert/strict';
import test from 'node:test';
import { CreateSignedValue, GetSessionSecret } from '../_lib/auth.js';
import { CreateRawDataEnvironment } from '../_lib/rawDataTestFixtures.mjs';
import { onRequestPost } from './play-events.js';

const origin = 'https://trainerhub.cc';
const subjectId = '00000000-0000-4000-8000-000000000001';

function Fixture(t) {
  const { env, sqlite } = CreateRawDataEnvironment();
  t.after(() => sqlite.close());
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec(`INSERT INTO app_users (id, subject_id, created_at, updated_at) VALUES ('member', '${subjectId}', 'c', 'u')`);
  const Token = (claims = {}, seconds = 60) => CreateSignedValue({ purpose: 'official-game-result', gameId: 'stroop', version: '1.0.0',
    recordId: 'record-1', subjectId, userId: null, ...claims }, GetSessionSecret(env), seconds);
  const Send = (body, headers = {}) => onRequestPost({ env, request: new Request(`${origin}/api/play-events`, { method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5', ...headers }, body: JSON.stringify(body) }) });
  return { sqlite, Token, Send, Rows: () => sqlite.prepare('SELECT * FROM play_sessions').all().map(row => ({ ...row })) };
}

test('a started session keeps its play time and answers in one row', async t => {
  const { Token, Send, Rows } = Fixture(t);
  const runSessionToken = await Token();
  assert.equal((await Send({ runSessionToken, event: 'started' })).status, 200);
  const [{ started_at: startedAt, ...row }] = Rows();
  assert.ok(Date.parse(startedAt));
  assert.deepEqual(row, { record_id: 'record-1', game_id: 'stroop', release_version: '1.0.0', subject_id: subjectId,
    user_id: null, finished_at: null, active_ms: null, difficulty: null, play_again: null });
  assert.equal((await Send({ runSessionToken, event: 'left', activeMs: 4200 })).status, 200);
  assert.equal((await Send({ runSessionToken, event: 'feedback', difficulty: 'hard' })).status, 200);
  assert.equal((await Send({ runSessionToken, event: 'feedback', playAgain: 'yes' })).status, 200);
  assert.equal((await Send({ runSessionToken, event: 'started' })).status, 200);
  assert.deepEqual(Rows(), [{ ...row, started_at: startedAt, active_ms: 4200, difficulty: 'hard', play_again: 'yes' }]);
  assert.equal((await Send({ runSessionToken, event: 'finished' })).status, 200);
  const { finished_at: finishedAt } = Rows()[0];
  assert.ok(Date.parse(finishedAt), 'A finished session counts even when its record is never saved.');
  await Send({ runSessionToken, event: 'left', activeMs: 1 }); assert.equal(Rows()[0].finished_at, finishedAt);
});

test('only a valid session token from this site can write, and only with the listed answers', async t => {
  const { Token, Send, Rows } = Fixture(t);
  const runSessionToken = await Token();
  assert.equal((await Send({ runSessionToken, event: 'started' }, { Origin: 'https://evil.example' })).status, 403);
  for (const body of [
    { runSessionToken: `${runSessionToken}x`, event: 'started' }, { runSessionToken: await Token({ purpose: 'other' }), event: 'started' },
    { runSessionToken: await Token({}, -1), event: 'started' }, { event: 'started' }, { runSessionToken, event: 'opened' },
    { runSessionToken, event: 'started', note: 'free text' }, { runSessionToken, event: 'left' }, { runSessionToken, event: 'left', activeMs: -1 },
    { runSessionToken, event: 'left', activeMs: 1.5 }, { runSessionToken, event: 'left', activeMs: 86400001 },
    { runSessionToken, event: 'feedback' }, { runSessionToken, event: 'feedback', difficulty: 'pain' },
    { runSessionToken, event: 'feedback', playAgain: true }, null, [],
  ]) assert.equal((await Send(body)).status, 400, JSON.stringify(body)?.slice(-60));
  assert.deepEqual(Rows(), []);
});

test('a member session goes away with the account and cannot come back', async t => {
  const { sqlite, Token, Send, Rows } = Fixture(t);
  const runSessionToken = await Token({ userId: 'member' });
  assert.equal((await Send({ runSessionToken, event: 'started' })).status, 200);
  assert.equal(Rows()[0].user_id, 'member');
  sqlite.exec("DELETE FROM app_users WHERE id = 'member'");
  assert.deepEqual(Rows(), []);
  await Send({ runSessionToken, event: 'left', activeMs: 1 });
  assert.deepEqual(Rows(), []);
});
