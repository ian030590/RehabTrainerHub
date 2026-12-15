import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { CreateSessionForUser } from '../_lib/auth.js';
import { onRequestGet, onRequestPost } from './oculomotor-data.js';
import { BuildOculomotorCsvRows } from '../../games/oculomotor-training/oculomotorCsvRows.ts';
import { CreateRawDataEnvironment, CreateMemoryBucket } from '../_lib/rawDataTestFixtures.mjs';
import { VerifySignedValue, GetSessionSecret } from '../_lib/auth.js';
import { GetServerDate } from '../_lib/progress.js';

const id = '11111111-1111-4111-8111-111111111111';
const subjectId = '22222222-2222-4222-8222-222222222222';
const valid = {
  recordId: id,
  subjectId,
  source: 'webgazer',
  metadata: { mode: 'pursuit', pattern: 'horizontalSweep', eye_tracking_source: 'webgazer', screen_width_px: 1920, duration_ms: 15000 },
  records: [[1, 10, null, 10, 100, 1, 320, 240, 330, 245, 11.18, 0.2, 1, 'training', 'right']],
};

function CreateEnv() {
  const objects = new Map();
  const limits = new Map();
  return {
    AUTH_SESSION_SECRET: '0123456789abcdef0123456789abcdef',
    ANONYMOUS_RECORDS_ENABLED: '1',
    objects,
    limits,
    REHAB_DB: {
      prepare(sql) {
        return {
          async run() { return { success: true }; },
          bind(...args) {
            return {
              async run() { return { success: true }; },
              async first() {
                if (/SELECT session_version FROM app_users/i.test(sql)) return { session_version: 0 };
                if (/SELECT subject_id FROM app_users/i.test(sql)) return { subject_id: '33333333-3333-4333-8333-333333333333' };
                if (!/INSERT INTO rate_limits/i.test(sql)) return null;
                const [key, resetAt] = args;
                const count = (limits.get(key) || 0) + 1;
                limits.set(key, count);
                return { count, reset_at: resetAt };
              },
            };
          },
        };
      },
    },
    OCULOMOTOR_DATA: {
      async put(key, csv, options) {
        if (objects.has(key) && options?.onlyIf?.etagDoesNotMatch === '*') return null;
        objects.set(key, { csv, uploaded: new Date(), options });
        return { key };
      },
      async get(key) {
        const value = objects.get(key);
        return value && { body: new Response(value.csv).body, text: async () => value.csv, customMetadata: value.options.customMetadata };
      },
      async list({ prefix }) {
        return {
          objects: [...objects.entries()].filter(([key]) => key.startsWith(prefix))
            .map(([key, value]) => ({ key, uploaded: value.uploaded, size: value.csv.length })),
          truncated: false,
        };
      },
    },
  };
}

let ip = 0;
function Post(body, token, env, origin = 'https://trainerhub.cc', clientIp = `192.0.2.${++ip}`) {
  return onRequestPost({
    request: new Request('https://trainerhub.cc/api/oculomotor-data', {
      method: 'POST',
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
        'X-Forwarded-For': clientIp,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    }),
    env,
  });
}

function Get(query, token, env) {
  return onRequestGet({
    request: new Request(`https://trainerhub.cc/api/oculomotor-data${query}`, {
      headers: { Origin: 'https://trainerhub.cc', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    }),
    env,
  });
}

test('private R2 CSV stores canonical rows and only the owner can list or read it', async () => {
  const env = CreateEnv();
  const owner = await CreateSessionForUser(env, { id: 'owner' });
  const other = await CreateSessionForUser(env, { id: 'other' });
  assert.equal((await Post(valid, owner, env)).status, 201);
  const key = `users/owner/${id}.csv`;
  const csv = env.objects.get(key).csv;
  assert.match(csv, /^\uFEFF# subject_id,33333333-3333-4333-8333-333333333333\r\n/);
  assert.match(csv, /# mode,pursuit\r\n# pattern,horizontalSweep\r\n# screen_width_px,1920\r\n# duration_ms,15000\r\n/);
  assert.doesNotMatch(csv, /aoi_score|valid_gaze_ms|in_threshold_ms|# score/);
  assert.match(csv, /sample_index,trial_time_ms,device_timestamp_us,delta_t_ms,instant_hz,gaze_valid,gaze_x_px,gaze_y_px,stimulus_x_px,stimulus_y_px,distance_error_px,distance_error_deg,is_within_threshold,phase,direction\r\n/);
  assert.match(csv, /1,10,,10,100,1,320,240,330,245,11\.18,0\.2,1,training,right\r\n$/);
  assert.equal(env.objects.get(key).options.httpMetadata.contentType, 'text/csv; charset=utf-8');
  assert.equal(env.objects.get(key).options.customMetadata.pattern, 'horizontalSweep');
  assert.equal(env.objects.get(key).options.customMetadata.subjectId, '33333333-3333-4333-8333-333333333333');
  assert.match(env.objects.get(key).options.customMetadata.recordedDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(env.objects.get(key).options.customMetadata.screen_width_px, '1920');
  assert.equal((await Post(valid, owner, env)).status, 201);
  assert.equal([...env.objects.keys()].filter(key => key.startsWith('users/')).length, 1);
  assert.equal((await Post({ ...valid, records: [[1, 10, null, 10, 100, 1, 320, 240, 330, 245, 12, 0.2, 1, 'training', 'right']] }, owner, env)).status, 409);
  assert.equal(env.objects.get(key).csv, csv);
  assert.equal((await Get('', owner, env)).status, 200);
  assert.equal((await Get(`?recordId=${id}`, owner, env)).status, 200);
  assert.equal((await Get('', other, env)).status, 200);
  assert.deepEqual((await (await Get('', other, env)).json()).records, []);
  assert.equal((await Get(`?recordId=${id}`, other, env)).status, 404);
  assert.equal((await Get(`?recordId=${id}`, null, env)).status, 401);
  assert.equal((await Get('?recordId=../../owner', owner, env)).status, 400);
  assert.equal((await Get('?subjectId=22222222-2222-4222-8222-222222222222', owner, env)).status, 400);
});

test('an R2 gaze upload cannot write without its fixed official session or under a different identity', async () => {
  const env = CreateEnv();
  const owner = await CreateSessionForUser(env, { id: 'owner' });
  assert.equal((await Post({ ...valid, officialGameVersion: '2.0.0' }, owner, env)).status, 400);
  assert.equal((await Post({ ...valid, officialGameVersion: '2.0.0', runSessionToken: 'forged' }, owner, env)).status, 400);
  assert.equal((await Post({ ...valid, runSessionToken: 'forged' }, owner, env)).status, 400);
  assert.equal(env.objects.size, 0);
});

test('reference WebGazer rows and metadata are stored in the private CSV', async () => {
  const env = CreateEnv();
  const owner = await CreateSessionForUser(env, { id: 'owner' });
  const payload = {
    ...valid,
    metadata: {
      mode: 'pursuit', run_mode: 'predictable', stimulus_type: 'white_dot',
      eye_tracking_source: 'webgazer', screen_width_px: 1920, screen_height_px: 1080,
      screen_width_cm: 53, screen_height_cm: 30, viewing_distance_cm: 60,
      validation_error_deg: 1.2, gaze_threshold_deg: 2.4, gaze_sampling_interval_ms: 34,
    },
    records: BuildOculomotorCsvRows([{
      sample_index: 1, trial_time_ms: 12.6, device_timestamp_us: 1000000,
      delta_t_ms: 30.3, instant_hz: 33, gaze_valid: 1,
      gaze_x_px: 320, gaze_y_px: 240, stimulus_x_px: 330, stimulus_y_px: 245,
      distance_error_px: 11.18, distance_error_deg: 0.2,
      is_within_threshold: 1, phase: 'movement', direction: 'rightUp',
    }, {
      sample_index: 2, trial_time_ms: 50.1, device_timestamp_us: 1030300,
      delta_t_ms: 30.3, instant_hz: 33, gaze_valid: 0,
      gaze_x_px: '', gaze_y_px: '', stimulus_x_px: 330, stimulus_y_px: 245,
      distance_error_px: '', distance_error_deg: '',
      is_within_threshold: 0, phase: 'arrival_frame', direction: 'middleUp',
    }]),
  };
  assert.equal((await Post(payload, owner, env)).status, 201);
  const csv = env.objects.get(`users/owner/${id}.csv`).csv;
  assert.match(csv, /# validation_error_deg,1\.2\r\n# gaze_threshold_deg,2\.4\r\n/);
  assert.match(csv, /1,13,1000000,30\.3,33,1,320,240,330,245,11\.18,0\.2,1,movement,up_right\r\n/);
  assert.match(csv, /2,50,1030300,30\.3,33,0,,,330,245,,,0,arrival_frame,up\r\n$/);
});

test('reference drills store physical geometry, validation metadata, and phase rows', async () => {
  const env = CreateEnv();
  const phases = ['idle', 'cross', 'movement', 'arrival_frame', 'dwell', 'hold', 'vor'];
  const payload = {
    ...valid,
    metadata: {
      ...valid.metadata,
      mode: 'fixation', run_mode: 'evaluation', stimulus_type: 'numbers_dot',
      screen_width_cm: 53, screen_height_cm: 30, viewing_distance_cm: 60,
      css_px_per_cm_y: 36, target_size_arcmin: 60, speed_arcmin_sec: 300,
      validation_error_deg: 2.1, gaze_threshold_deg: 4.2,
    },
    records: phases.map((phase, index) => {
      const row = [...valid.records[0]];
      row[0] = index + 1;
      row[1] = index === phases.length - 1 ? 400000 : index * 100;
      row[13] = phase;
      return row;
    }),
  };
  assert.equal((await Post(payload, null, env)).status, 201);
  const csv = env.objects.get(`guests/${subjectId}/${id}.csv`).csv;
  assert.match(csv, /# screen_width_cm,53\r\n# screen_height_cm,30\r\n/);
  assert.match(csv, /# validation_error_deg,2\.1\r\n# gaze_threshold_deg,4\.2\r\n/);
  assert.match(csv, /400000[^\r\n]*,vor,right\r\n$/);
});

test('rejects forged, malformed, oversized, and cross-origin uploads before R2', async () => {
  const env = CreateEnv();
  const cases = [
    { ...valid, recordId: '../other/record' },
    { ...valid, subjectId: 'public' },
    { ...valid, source: 'off' },
    { ...valid, source: 'tobii', metadata: { ...valid.metadata, eye_tracking_source: 'tobii' } },
    { ...valid, metadata: { aoi_score: 100 } },
    { ...valid, metadata: { ...valid.metadata, eye_tracking_source: 'tobii' } },
    { ...valid, metadata: { ...valid.metadata, mode: '=cmd' } },
    { ...valid, records: [[1, 10, null, 10, 100, 1, '=HYPERLINK(1)', 240, 330, 245, 11, 0.2, 1, 'training', 'right']] },
    { ...valid, records: [[1, 10, null, 10, 100, 1, 320, 240, 330, 245, 11, 0.2, 1, 'training', '=cmd']] },
    { ...valid, records: [[1, 10, null, 10, 100, 0, 320, 240, 330, 245, null, null, 0, 'training', 'right']] },
    { ...valid, records: [[2, 10, null, 10, 100, 1, 320, 240, 330, 245, 11, 0.2, 1, 'training', 'right']] },
  ];
  for (const payload of cases) assert.equal((await Post(payload, null, env)).status, 400);
  assert.equal((await Post(valid, 'forged-token', env)).status, 401);
  assert.equal((await Post(valid, null, env, 'https://evil.example')).status, 403);
  assert.equal((await Post({ ...valid, records: Array(36001).fill(valid.records[0]) }, null, env)).status, 400);
  assert.equal(env.objects.size, 0);
});

test('guest CSV stays private and storage failures never report success', async () => {
  const env = CreateEnv();
  assert.equal((await Post(valid, null, env)).status, 201);
  assert.equal(env.objects.has(`guests/${subjectId}/${id}.csv`), true);
  assert.equal((await Get(`?recordId=${id}`, null, env)).status, 401);
  env.OCULOMOTOR_DATA.put = async () => { throw new Error('R2 unavailable'); };
  assert.equal((await Post({ ...valid, recordId: '33333333-3333-4333-8333-333333333333' }, null, env)).status, 503);
  delete env.OCULOMOTOR_DATA;
  assert.equal((await Post(valid, null, env)).status, 503);
});

test('R2 read failures return a retryable status without exposing CSV data', async () => {
  const env = CreateEnv();
  const owner = await CreateSessionForUser(env, { id: 'read-failure-owner' });
  env.OCULOMOTOR_DATA.get = async () => { throw new Error('R2 read unavailable'); };
  env.OCULOMOTOR_DATA.list = async () => { throw new Error('R2 list unavailable'); };
  assert.equal((await Get(`?recordId=${id}`, owner, env)).status, 503);
  assert.equal((await Get('', owner, env)).status, 503);
});

test('official eye CSV metadata uses the signed issue date and a missing archived file returns 404', async () => {
  const fixture = CreateRawDataEnvironment('oculomotor-training', ['eye-tracking']);
  try {
    fixture.env.OCULOMOTOR_DATA = CreateMemoryBucket();
    const session = await fixture.session();
    const claims = await VerifySignedValue(session.token, GetSessionSecret(fixture.env));
    assert.equal((await Post({ ...valid, recordId: session.recordId, subjectId: session.subjectId,
      officialGameVersion: session.version, runSessionToken: session.token }, null, fixture.env)).status, 201);
    const object = fixture.env.OCULOMOTOR_DATA.objects.get(`guests/${session.subjectId}/${session.recordId}.csv`);
    assert.equal(object.customMetadata.subjectId, session.subjectId);
    assert.equal(object.customMetadata.recordedDate, GetServerDate(new Date(claims.iat * 1000), 'Asia/Taipei'));
    fixture.sqlite.exec("INSERT INTO app_users (id, created_at, updated_at) VALUES ('archive-reader', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)");
    const auth = await CreateSessionForUser(fixture.env, { id: 'archive-reader' });
    assert.equal((await Get(`?recordId=${id}`, auth, fixture.env)).status, 404);
  } finally { fixture.sqlite.close(); }
});

test('maximum five-minute run survives CSV generation without dropping samples', async () => {
  const env = CreateEnv();
  const token = await CreateSessionForUser(env, { id: 'large-run-owner' });
  const records = Array.from({ length: 36000 }, (_, index) => [
    index + 1, index * 8, null, 8, 125, 1, 320, 240, 330, 245, 11.18, 0.2, 1, 'training', 'right',
  ]);
  assert.equal((await Post({ ...valid, records }, token, env)).status, 201);
  const csv = env.objects.get(`users/large-run-owner/${id}.csv`).csv;
  assert.equal(csv.split('\r\n').length, 36000 + 9);
  assert.match(csv, /36000,287992,,8,125,1,320,240,330,245,11\.18,0\.2,1,training,right\r\n$/);
});

test('eye CSV transient limit accepts 30 uploads per minute and rejects 31', async (t) => {
  t.mock.method(Date, 'now', () => Date.UTC(2026, 10, 7, 4, 0, 10));
  const env = CreateEnv();
  for (let count = 1; count <= 30; count++) {
    assert.equal((await Post(valid, null, env, undefined, '203.0.113.10')).status, 201, `Upload ${count} is accepted`);
    env.limits.clear();
  }
  const response = await Post(valid, null, env, undefined, '203.0.113.10');
  assert.equal(response.status, 429, 'Upload 31 is rate limited');
  assert.equal(response.headers.get('Retry-After'), '50');
});

for (const { name, limit, account, client, identity } of [
  { name: 'oculomotor-data-upload-user', limit: 150, account: 'hourly-owner', client: 'identity-only', identity: ':hourly-owner' },
  { name: 'oculomotor-data-upload-guest-ip', limit: 1500, client: '203.0.113.11', identity: '' },
  { name: 'oculomotor-data-upload-guest-subject', limit: 150, client: 'identity-only', identity: `:${subjectId}` },
]) {
  test(`${name} accepts hourly upload ${limit} and rejects ${limit + 1}`, async (t) => {
    t.mock.method(Date, 'now', () => Date.UTC(2026, 10, 7, 4, 0, 10));
    const env = CreateEnv();
    const token = account ? await CreateSessionForUser(env, { id: account }) : null;
    const windowId = Math.floor(Date.now() / 1000 / 3600);
    const key = createHash('sha256').update(`${name}:${client}${identity}:${windowId}`).digest('base64url');
    env.limits.set(key, limit - 1);
    const clientIp = client === 'identity-only' ? undefined : client;
    assert.equal((await Post(valid, token, env, undefined, clientIp)).status, 201, `Upload ${limit} is accepted`);
    assert.equal(env.limits.get(key), limit);
    const response = await Post(valid, token, env, undefined, clientIp);
    assert.equal(response.status, 429, `Upload ${limit + 1} is rate limited`);
    assert.equal(env.limits.get(key), limit + 1);
    assert.equal(response.headers.get('Retry-After'), '3590');
  });
}
