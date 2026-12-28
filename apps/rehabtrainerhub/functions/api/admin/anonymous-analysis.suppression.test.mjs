import assert from 'node:assert/strict';
import test from 'node:test';
import { authCookieName, CreateSignedValue } from '../../_lib/auth.js';
import { CreateRawDataEnvironment } from '../../_lib/rawDataTestFixtures.mjs';
import { onRequestGet } from './anonymous-analysis.js';

const origin = 'https://trainerhub.cc';

// Each group is [runtime, date, first subject number, subject count].
async function Analyze(t, groups, query = '') {
  const { env, sqlite } = CreateRawDataEnvironment();
  t.after(() => sqlite.close());
  sqlite.exec("INSERT INTO app_users (id, role, created_at, updated_at) VALUES ('admin', 'admin', 'c', 'u')");
  const insert = sqlite.prepare(`INSERT INTO training_records (id, subject_id, app_id, runtime_id, module_id,
    verified_training_date, saved_at, payload_json, created_at, updated_at)
    VALUES (?, ?, 'rehabtrainerhub', ?, 'm', ?, ?, '{}', 'c', 'u')`);
  let id = 0;
  for (const [runtime, date, first, count] of groups) {
    for (let subject = first; subject < first + count; subject += 1) {
      insert.run(`record-${id += 1}`, `subject-${subject}`, runtime, date, `${date}T00:00:00Z`);
    }
  }
  const version = sqlite.prepare("SELECT session_version AS v FROM app_users WHERE id = 'admin'").get().v;
  const token = await CreateSignedValue({ sub: 'admin', ver: version }, env.AUTH_SESSION_SECRET, 60);
  const response = await onRequestGet({ env, request: new Request(`${origin}/api/admin/anonymous-analysis${query}`,
    { headers: { Origin: origin, Cookie: `${authCookieName}=${token}` } }) });
  assert.equal(response.status, 200);
  const audit = sqlite.prepare('SELECT metadata_json FROM admin_audit_events').all();
  assert.equal(audit.length, 1);
  return query.includes('csv') ? (await response.text()).replace('\uFEFF', '').trim().split('\r\n') : response.json();
}

const Runtimes = result => result.byRuntime.map(row => row.runtimeId);

test('a total below ten subjects returns no numbers or groups', async t => {
  const result = await Analyze(t, [['motor', '2026-09-01', 0, 9]]);
  assert.equal(result.minimumSubjects, 10);
  assert.equal(result.suppressed, true);
  assert.deepEqual(result.summary, { recordCount: null, uniqueSubjectCount: null, firstRecordedAt: null, latestRecordedAt: null });
  assert.deepEqual([result.byRuntime, result.byDate], [[], []]);
});

test('ten subjects in every group are returned unchanged', async t => {
  const result = await Analyze(t, [['motor', '2026-09-01', 0, 10], ['brain', '2026-09-02', 0, 10]]);
  assert.equal(result.suppressed, false);
  assert.equal(result.summary.recordCount, 20);
  assert.deepEqual(Runtimes(result), ['brain', 'motor']);
  assert.equal(result.byDate.length, 2);
});

test('a single small row takes the smallest visible row with it', async t => {
  const result = await Analyze(t, [['motor', '2026-09-01', 0, 3], ['brain', '2026-09-02', 10, 12], ['vision', '2026-09-03', 30, 15]]);
  assert.equal(result.suppressed, true);
  assert.deepEqual(Runtimes(result), ['vision']);
  assert.deepEqual(result.byDate.map(row => row.date), ['2026-09-03']);
});

test('small rows that together reach ten subjects hide no further row', async t => {
  const result = await Analyze(t, [['motor', '2026-09-01', 0, 6], ['brain', '2026-09-01', 10, 6], ['vision', '2026-09-03', 30, 15]]);
  assert.deepEqual(Runtimes(result), ['vision']);
  const spread = await Analyze(t, [['motor', '2026-09-01', 0, 6], ['brain', '2026-09-02', 10, 6],
    ['vision', '2026-09-03', 30, 15], ['mouth', '2026-09-04', 60, 12]]);
  assert.deepEqual(Runtimes(spread), ['mouth', 'vision']);
});

test('hidden rows are measured by distinct subjects, not by adding their counts', async t => {
  const result = await Analyze(t, [['motor', '2026-09-01', 0, 6], ['brain', '2026-09-02', 0, 6],
    ['vision', '2026-09-03', 30, 15], ['mouth', '2026-09-04', 60, 12]]);
  assert.deepEqual(Runtimes(result), ['vision']);
});

test('CSV omits the same rows and blanks a suppressed total', async t => {
  const rows = await Analyze(t, [['motor', '2026-09-01', 0, 3], ['brain', '2026-09-02', 10, 12], ['vision', '2026-09-03', 30, 15]], '?format=csv');
  assert.deepEqual(rows.slice(1), ['summary,all,,30,30', 'runtime,vision,training_record,15,15', 'date,2026-09-03,,15,15']);
  const small = await Analyze(t, [['motor', '2026-09-01', 0, 2]], '?format=csv');
  assert.deepEqual(small.slice(1), ['summary,all,,,']);
});
