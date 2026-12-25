import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BuildProgressSummary,
  GetServerDate,
} from '../_lib/progress.js';
import { onRequestGet } from './progress.js';

const anonymousProgress = await onRequestGet({
  request: new Request(
    'https://trainerhub.cc/api/progress?subjectId=550e8400-e29b-41d4-a716-446655440000',
    { headers: { Origin: 'https://trainerhub.cc' } },
  ),
  env: {},
});
assert.equal(anonymousProgress.status, 401);

assert.equal(
  GetServerDate(new Date('2026-07-23T16:30:00.000Z'), 'Asia/Taipei'),
  '2026-07-24',
);

const activeSummary = BuildProgressSummary([
  CreateRow('2026-07-18', 'vision-training', 'moving-card'),
  CreateRow('2026-07-19', 'vision-training', 'moving-card'),
  CreateRow('2026-07-20', 'attention-training', 'reaction-time'),
  CreateRow('2026-07-21', 'attention-training', 'reaction-time'),
  CreateRow('2026-07-22', 'memory-training', 'memory-match'),
  CreateRow('2026-07-23', 'upper-limb-training', 'drawing-defense'),
  CreateRow('2026-07-24', 'upper-limb-training', 'drawing-defense'),
  CreateRow('2026-07-24', 'vision-training', 'moving-card'),
  CreateRow('2026-07-24', 'vision-training', 'moving-card'),
], '2026-07-24');

assert.equal(activeSummary.startedOn, '2026-07-18');
assert.equal(activeSummary.daysSinceStart, 7);
assert.equal(activeSummary.rehabilitationDays, 7);
assert.equal(activeSummary.totalRehabilitationDays, 7);
assert.equal(activeSummary.achievements[0].achieved, true);
assert.equal(activeSummary.achievements[1].achieved, false);
assert.deepEqual(
  activeSummary.dailyTasks.map((task) => [task.current, task.completed]),
  [[1, true], [3, true], [2, true]],
);
assert.deepEqual(
  activeSummary.recentModules.map((module) => module.moduleId),
  ['moving-card', 'reaction-time', 'memory-match'],
);

const interruptedSummary = BuildProgressSummary([
  CreateRow('2026-07-01', 'vision-training', 'moving-card'),
  CreateRow('2026-07-02', 'vision-training', 'moving-card'),
], '2026-07-24');

assert.equal(interruptedSummary.daysSinceStart, 24);
assert.equal(interruptedSummary.rehabilitationDays, 0);
assert.equal(interruptedSummary.achievements.some((achievement) => achievement.achieved), false);

test('progress counts all saved plays by activity and preserves recent modules', () => {
  const rows = [
    { ...CreateRow('2026-07-24', 'vision-training', 'moving-card'), created_at: '2026-07-24T09:00:00.000Z' },
    { ...CreateRow('2026-07-24', 'attention-training', 'reaction-time'), created_at: '2026-07-24T08:00:00.000Z' },
    { ...CreateRow('2026-07-23', 'memory-training', 'memory-match'), created_at: '2026-07-23T09:00:00.000Z' },
    { ...CreateRow('2026-07-23', 'moving-card', null), created_at: '2026-07-23 08:00:00' },
    { ...CreateRow('2026-07-22', 'upper-limb-training', 'drawing-defense'), created_at: '2026-07-22T09:00:00.000Z' },
    { ...CreateRow('2026-07-22', 'vision-training', 'moving-card'), created_at: '2026-07-22T08:00:00.000Z' },
  ];
  const summary = BuildProgressSummary(rows, '2026-07-24');
  assert.deepEqual(summary.playCounts, [
    { gameId: 'moving-card', count: 3, lastPlayedAt: rows[0].created_at },
    { gameId: 'reaction-time', count: 1, lastPlayedAt: rows[1].created_at },
    { gameId: 'memory-match', count: 1, lastPlayedAt: rows[2].created_at },
    { gameId: 'drawing-defense', count: 1, lastPlayedAt: rows[4].created_at },
  ]);
  assert.deepEqual(summary.recentModules, rows.slice(0, 3).map(row => ({
    moduleId: row.game_id, gameId: row.game_id, playedAt: row.created_at,
  })));
  assert.equal(summary.totalRehabilitationDays, 3);
  assert.equal(summary.dailyTasks[1].current, 2);
  assert.deepEqual(BuildProgressSummary([], '2026-07-24').playCounts, []);
});

test('UX-941 an achievement stays earned after the streak breaks', () => {
  const week = Array.from({ length: 7 }, (_, i) => CreateRow(`2026-03-0${i + 1}`, 'vision-training', 'moving-card'));
  const Earned = summary => summary.achievements.filter(item => item.achieved).map(item => item.id);
  const broken = BuildProgressSummary(week, '2026-03-11');
  assert.deepEqual([broken.rehabilitationDays, broken.totalRehabilitationDays], [0, 7]);
  assert.deepEqual(Earned(broken), ['streak-7-days']);
  const back = BuildProgressSummary([...week, CreateRow('2026-03-11', 'vision-training', 'moving-card')], '2026-03-11');
  assert.equal(back.rehabilitationDays, 1, 'The next achievement still counts from the current streak.');
  assert.deepEqual(Earned(back), ['streak-7-days']);
  const acrossYear = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']
    .map(day => CreateRow(day, 'vision-training', 'moving-card'));
  assert.deepEqual(Earned(BuildProgressSummary(acrossYear, '2027-02-01')), ['streak-7-days']);
});

test('days this week count practice days from Monday', () => {
  const rows = ['2026-12-27', '2026-12-28', '2026-12-28', '2026-12-31', '2027-01-02']
    .map(day => CreateRow(day, 'vision-training', 'moving-card'));
  const Week = day => BuildProgressSummary(rows, day).weekRehabilitationDays;
  assert.equal(Week('2026-12-27'), 1, 'Sunday closes its week.');
  assert.equal(Week('2027-01-03'), 3, 'A week can cross a year, and a day counts once.');
  assert.equal(Week('2027-01-04'), 0);
  // 00:30 on Monday in Taipei is still Sunday in UTC.
  assert.equal(Week(GetServerDate(new Date('2027-01-03T16:30:00Z'))), 0);
});

console.log('progress calculations passed');

function CreateRow(trainingDate, moduleId, gameId) {
  return {
    training_date: trainingDate,
    module_id: moduleId,
    game_id: gameId,
  };
}

test('legacy progress uses the configured local day while a verified day takes precedence', async t => {
  const { CreateRawDataEnvironment } = await import('../_lib/rawDataTestFixtures.mjs');
  const { CreateSessionForUser } = await import('../_lib/auth.js');
  const { env, sqlite } = CreateRawDataEnvironment();
  t.after(() => sqlite.close());
  env.REHAB_TIME_ZONE = 'America/Los_Angeles';
  sqlite.exec("INSERT INTO app_users (id, created_at, updated_at) VALUES ('patient', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)");
  for (const [id, verified] of [['a', null], ['b', '2026-02-04']]) {
    sqlite.prepare(`INSERT INTO training_records
      (id, user_id, app_id, module_id, created_at, saved_at, updated_at, payload_json, verified_training_date)
      VALUES (?, 'patient', 'rehabtrainerhub', 'hub', '2026-02-03 02:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, '{}', ?)`).run(id, verified);
  }
  const token = await CreateSessionForUser(env, { id: 'patient' });
  const response = await onRequestGet({ env, request: new Request('https://trainerhub.cc/api/progress',
    { headers: { Authorization: `Bearer ${token}` } }) });
  const summary = await response.json();
  assert.equal(summary.startedOn, '2026-02-02');
  assert.equal(summary.totalRehabilitationDays, 2);
});
