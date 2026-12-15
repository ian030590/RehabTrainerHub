import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { CreateSessionForUser } from '../_lib/auth.js';
import { onRequestGet, onRequestPost } from './records.js';

const secret = '0123456789abcdef0123456789abcdef';
const signedSubjectId = '11111111-1111-4111-8111-111111111111';
const victim = { id: 'victim-user-id', display_name: 'Victim Case' };
const attacker = { id: 'attacker-user-id', display_name: 'Attacker Case' };
const victimRecord = {
  id: 'shared-record-id',
  savedAt: '2026-07-12T00:00:00.000Z',
  userName: 'Victim Case',
  moduleId: 'upper-limb-training',
  difficulty: 'beginner',
  results: [{ score: 88 }],
};
const victimVisionRecord = {
  ...victimRecord,
  id: 'victim-vision-record-id',
  moduleId: 'moving-card',
  results: [{ score: 77 }],
};
const attackerRecord = {
  ...victimRecord,
  userName: 'Attacker Case',
  results: [{ score: 0 }],
};
const env = {
  GAME_RELEASE_BUCKET: { get: async () => null },
  AUTH_SESSION_SECRET: secret,
  REHAB_DB: CreateTrainingRecordsDb([
    {
      id: victimRecord.id,
      user_id: victim.id,
      app_id: 'rehabtrainerhub',
      runtime_id: 'motor',
      payload_json: JSON.stringify(victimRecord),
      module_id: victimRecord.moduleId,
      saved_at: victimRecord.savedAt,
    },
    {
      id: victimVisionRecord.id,
      user_id: victim.id,
      app_id: 'rehabtrainerhub',
      runtime_id: 'vision',
      payload_json: JSON.stringify(victimVisionRecord),
      module_id: victimVisionRecord.moduleId,
      saved_at: '2026-07-12T00:01:00.000Z',
    },
  ]),
};
const victimToken = await CreateSessionForUser(env, victim);
const attackerToken = await CreateSessionForUser(env, attacker);

const anonymousRead = await onRequestGet({
  request: new Request('https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=motor', {
    headers: {
      Origin: 'https://trainerhub.cc',
    },
  }),
  env,
});
assert.equal(anonymousRead.status, 401);

const missingAppId = await onRequestGet({
  request: new Request('https://trainerhub.cc/api/records?runtimeId=motor', {
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${victimToken}`,
    },
  }),
  env,
});
assert.equal(missingAppId.status, 400);

const legacyAppId = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'motortrainer',
      runtimeId: 'motor',
      record: { ...attackerRecord, id: 'legacy-app-record-id' },
    }),
  }),
  env,
});
assert.equal(legacyAppId.status, 400);

const missingRuntimeId = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      record: { ...attackerRecord, id: 'missing-runtime-record-id' },
    }),
  }),
  env,
});
assert.equal(missingRuntimeId.status, 400);

const mismatchedRuntimeModule = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'motor',
      record: {
        ...attackerRecord,
        id: 'mismatched-runtime-module-record-id',
        moduleId: 'moving-card',
      },
    }),
  }),
  env,
});
assert.equal(mismatchedRuntimeModule.status, 400);

const overwrite = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'motor',
      record: attackerRecord,
    }),
  }),
  env,
});
assert.equal(overwrite.status, 409);

const allowedInsert = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'motor',
      subjectId: signedSubjectId,
      record: { ...attackerRecord, id: 'attacker-record-id' },
    }),
  }),
  env,
});
assert.equal(allowedInsert.status, 201);
const insertedPayload = await allowedInsert.json();
assert.deepEqual(insertedPayload, { ok: true, recordId: 'attacker-record-id' });
assert.equal(env.REHAB_DB.rows.get('attacker-record-id')?.subject_id, signedSubjectId);
assert.equal(env.REHAB_DB.rows.get('attacker-record-id')?.user_id, attacker.id);

const crossModuleOverwrite = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'motor',
      subjectId: signedSubjectId,
      record: {
        ...attackerRecord,
        id: 'attacker-record-id',
        moduleId: 'lower-limb-training',
      },
    }),
  }),
  env,
});
assert.equal(crossModuleOverwrite.status, 409);

const eyeTrackingColumns = [
  't_ms',
  'gaze_x',
  'gaze_y',
  'target_x',
  'target_y',
  'distance_px',
  'pupil_size_px_estimate',
  'blink_event',
  'fixation_segment',
];
const eyeTrackingSamples = Array.from({ length: 3000 }, (_, index) => ([
  index * 100,
  320,
  240,
  330,
  245,
  11.2,
  4.8,
  0,
  0,
]));
const nativeWebGazerSamples = Array.from({ length: 3000 }, (_, index) => ({
  x: 320,
  y: 240,
  t: index * 100,
}));
const allowedEyeTrackingRecord = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'vision',
      record: {
        ...attackerRecord,
        id: 'eye-tracking-record-id',
        moduleId: 'oculomotor-training',
        results: [{
          trial_type: 'pixi-oculomotor-training',
          gaze_sample_columns: eyeTrackingColumns,
          gaze_sample_count: eyeTrackingSamples.length,
          gaze_samples: eyeTrackingSamples,
          gaze_coordinate_source: 'jspsych-webgazer-extension',
          webgazer_data: nativeWebGazerSamples,
          webgazer_data_consumed: true,
          webgazer_sample_count: nativeWebGazerSamples.length,
        }],
      },
    }),
  }),
  env,
});
assert.equal(allowedEyeTrackingRecord.status, 201);

const summarizedEyeTrackingRecords = await onRequestGet({
  request: new Request('https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=vision', {
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
    },
  }),
  env,
});
assert.equal(summarizedEyeTrackingRecords.status, 200);
const summarizedEyeTrackingPayload = await summarizedEyeTrackingRecords.json();
assert.equal(summarizedEyeTrackingPayload.records.length, 1);
assert.equal(summarizedEyeTrackingPayload.records[0].results[0].gaze_sample_count, 3000);
assert.equal(summarizedEyeTrackingPayload.records[0].results[0].gaze_samples, undefined);
assert.equal(summarizedEyeTrackingPayload.records[0].results[0].gaze_samples_omitted, true);
assert.equal(summarizedEyeTrackingPayload.records[0].results[0].webgazer_data, undefined);
assert.equal(summarizedEyeTrackingPayload.records[0].results[0].webgazer_data_omitted, true);
assert.equal(summarizedEyeTrackingPayload.records[0].results[0].webgazer_sample_count, 3000);

const detailedEyeTrackingRecords = await onRequestGet({
  request: new Request(
    'https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=vision&includeGazeSamples=1&limit=5',
    {
      headers: {
        Origin: 'https://trainerhub.cc',
        Authorization: `Bearer ${attackerToken}`,
      },
    },
  ),
  env,
});
assert.equal(detailedEyeTrackingRecords.status, 200);
const detailedEyeTrackingPayload = await detailedEyeTrackingRecords.json();
assert.equal(detailedEyeTrackingPayload.records[0].results[0].gaze_samples, undefined);
assert.equal(detailedEyeTrackingPayload.records[0].results[0].gaze_sample_count, 3000);
assert.equal(detailedEyeTrackingPayload.records[0].results[0].webgazer_data, undefined);
assert.equal(detailedEyeTrackingPayload.records[0].results[0].webgazer_sample_count, 3000);
const storedEyeRecord = env.REHAB_DB.rows.get('eye-tracking-record-id');
assert.equal(storedEyeRecord.payload_json, storedEyeRecord.summary_json);
assert.equal(JSON.parse(storedEyeRecord.payload_json).results[0].gaze_samples, undefined);

const excessiveDetailedPageSize = await onRequestGet({
  request: new Request(
    'https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=vision&includeGazeSamples=1&limit=6',
    {
      headers: {
        Origin: 'https://trainerhub.cc',
        Authorization: `Bearer ${attackerToken}`,
      },
    },
  ),
  env,
});
assert.equal(excessiveDetailedPageSize.status, 400);

const rawGazeForMotorRuntime = await onRequestGet({
  request: new Request(
    'https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=motor&includeGazeSamples=1',
    {
      headers: {
        Origin: 'https://trainerhub.cc',
        Authorization: `Bearer ${attackerToken}`,
      },
    },
  ),
  env,
});
assert.equal(rawGazeForMotorRuntime.status, 400);

const nonCanonicalGazeRecord = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'vision',
      record: {
        ...attackerRecord,
        id: 'non-canonical-gaze-record-id',
        moduleId: 'reading-training',
        results: [{
          gaze_samples: [[1, 2]],
          nested: { gaze_samples: [[3, 4]] },
        }],
      },
    }),
  }),
  env,
});
assert.equal(nonCanonicalGazeRecord.status, 201);

const summarizedNonCanonicalRecords = await onRequestGet({
  request: new Request('https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=vision', {
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
    },
  }),
  env,
});
assert.equal(summarizedNonCanonicalRecords.status, 200);
const summarizedNonCanonicalPayload = await summarizedNonCanonicalRecords.json();
const summarizedNonCanonicalRecord = summarizedNonCanonicalPayload.records.find(
  (record) => record.id === 'non-canonical-gaze-record-id',
);
assert.ok(summarizedNonCanonicalRecord);
assert.equal(summarizedNonCanonicalRecord.results[0].gaze_samples, undefined);
assert.equal(summarizedNonCanonicalRecord.results[0].gaze_samples_omitted, true);
assert.equal(summarizedNonCanonicalRecord.results[0].nested, undefined);

const oversizedNonEyeTrackingRecord = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'vision',
      record: {
        ...attackerRecord,
        id: 'oversized-non-eye-record-id',
        moduleId: 'reading-training',
        results: [{ raw: 'x'.repeat(40 * 1024) }],
      },
    }),
  }),
  env,
});
assert.equal(oversizedNonEyeTrackingRecord.status, 413);

const oversizedFakeEyeTrackingRecord = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'vision',
      record: {
        ...attackerRecord,
        id: 'oversized-fake-eye-record-id',
        moduleId: 'oculomotor-training',
        results: [{
          trial_type: 'pixi-oculomotor-training',
          gaze_sample_columns: eyeTrackingColumns,
          gaze_sample_count: 0,
          gaze_samples: [],
          extra: 'x'.repeat(40 * 1024),
        }],
      },
    }),
  }),
  env,
});
assert.equal(oversizedFakeEyeTrackingRecord.status, 413);

const oversizedSecondResultRecord = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'vision',
      record: {
        ...attackerRecord,
        id: 'oversized-second-result-record-id',
        moduleId: 'oculomotor-training',
        results: [{
          trial_type: 'pixi-oculomotor-training',
          gaze_sample_columns: eyeTrackingColumns,
          gaze_sample_count: 0,
          gaze_samples: [],
        }, { raw: 'x'.repeat(40 * 1024) }],
      },
    }),
  }),
  env,
});
assert.equal(oversizedSecondResultRecord.status, 413);

const malformedEyeTrackingRecord = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'vision',
      record: {
        ...attackerRecord,
        id: 'malformed-eye-tracking-record-id',
        moduleId: 'oculomotor-training',
        results: [{
          trial_type: 'pixi-oculomotor-training',
          gaze_sample_columns: eyeTrackingColumns,
          gaze_sample_count: 1000,
          gaze_samples: Array.from({ length: 1000 }, () => (
            ['not-a-time', 0, 0, 0, 0, 0, null, 0, 0]
          )),
        }],
      },
    }),
  }),
  env,
});
assert.equal(malformedEyeTrackingRecord.status, 413);

const malformedNativeWebGazerRecord = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'vision',
      record: {
        ...attackerRecord,
        id: 'malformed-native-webgazer-record-id',
        moduleId: 'oculomotor-training',
        results: [{
          trial_type: 'pixi-oculomotor-training',
          gaze_sample_columns: eyeTrackingColumns,
          gaze_sample_count: 0,
          gaze_samples: [],
          webgazer_data: Array.from({ length: 1500 }, (_, index) => ({
            x: 'not-a-coordinate',
            y: 240,
            t: index * 100,
          })),
          webgazer_data_consumed: true,
          webgazer_sample_count: 1500,
        }],
      },
    }),
  }),
  env,
});
assert.equal(malformedNativeWebGazerRecord.status, 413);

const oversizedPayload = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'motor',
      record: {
        ...attackerRecord,
        id: 'oversized-record-id',
        results: [{ raw: 'x'.repeat(600 * 1024) }],
      },
    }),
  }),
  env,
});
assert.equal(oversizedPayload.status, 413);

const overlongModule = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${attackerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'motor',
      record: {
        ...attackerRecord,
        id: 'invalid-module-record-id',
        moduleId: 'm'.repeat(121),
      },
    }),
  }),
  env,
});
assert.equal(overlongModule.status, 400);

const victimRecords = await onRequestGet({
  request: new Request('https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=motor', {
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${victimToken}`,
    },
  }),
  env,
});
assert.deepEqual(await victimRecords.json(), { records: [victimRecord] });

const victimVisionRecords = await onRequestGet({
  request: new Request(
    'https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=vision',
    {
      headers: {
        Origin: 'https://trainerhub.cc',
        Authorization: `Bearer ${victimToken}`,
      },
    },
  ),
  env,
});
assert.deepEqual(await victimVisionRecords.json(), { records: [victimVisionRecord] });

const victimMotorCount = await onRequestGet({
  request: new Request(
    'https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=motor&count=1',
    {
      headers: {
        Origin: 'https://trainerhub.cc',
        Authorization: `Bearer ${victimToken}`,
      },
    },
  ),
  env,
});
assert.deepEqual(await victimMotorCount.json(), { count: 1 });

const victimVisionCount = await onRequestGet({
  request: new Request(
    'https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=vision&count=1',
    {
      headers: {
        Origin: 'https://trainerhub.cc',
        Authorization: `Bearer ${victimToken}`,
      },
    },
  ),
  env,
});
assert.deepEqual(await victimVisionCount.json(), { count: 1 });

// Every official game is on R2 now; a game outside the registry still uses the legacy Hub score path.
const scoreRecord = { id: 'hub-score-record', savedAt: new Date().toISOString(), userName: '', moduleId: 'unregistered-game', gameId: 'unregistered-game', score: {
  schema: 'rehab-trainer.game-score/v1', gameId: 'unregistered-game',
  rounds: Array.from({ length: 1500 }, (_, index) => ({ score: index % 2, responseMs: 300 })), summary: { total: 750 },
} };
const migratedScoreRecord = { ...scoreRecord, id: 'unsigned-reading-record', moduleId: 'reading-training', gameId: 'reading-training',
  score: { ...scoreRecord.score, gameId: 'reading-training' } };
const migratedWrite = await onRequestPost({ request: new Request('https://trainerhub.cc/api/records', {
  method: 'POST', headers: { Origin: 'https://trainerhub.cc', Authorization: `Bearer ${victimToken}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ appId: 'rehabtrainerhub', runtimeId: 'hub', record: migratedScoreRecord }),
}), env });
assert.equal(migratedWrite.status, 400, 'A migrated R2 game cannot save through the legacy unsigned Hub path.');
const unsignedHart = { ...scoreRecord, id: 'unsigned-hart-record', moduleId: 'hart-chart', gameId: 'hart-chart',
  score: { ...scoreRecord.score, gameId: 'hart-chart' } };
const hartWrite = await onRequestPost({ request: new Request('https://trainerhub.cc/api/records', {
  method: 'POST', headers: { Origin: 'https://trainerhub.cc', Authorization: `Bearer ${victimToken}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ appId: 'rehabtrainerhub', runtimeId: 'hub', record: unsignedHart }),
}), env });
assert.equal(hartWrite.status, 400, 'Hart results require their fixed official session.');
assert.equal(env.REHAB_DB.rows.has(unsignedHart.id), false);
const scoreWrite = await onRequestPost({ request: new Request('https://trainerhub.cc/api/records', {
  method: 'POST', headers: { Origin: 'https://trainerhub.cc', Authorization: `Bearer ${victimToken}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ appId: 'rehabtrainerhub', runtimeId: 'hub', record: scoreRecord }),
}), env });
assert.equal(scoreWrite.status, 201);
assert.deepEqual(await scoreWrite.json(), { ok: true, recordId: scoreRecord.id });
const scoreRead = await onRequestGet({ request: new Request('https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=hub', {
  headers: { Origin: 'https://trainerhub.cc', Authorization: `Bearer ${victimToken}` },
}), env });
const scoreListRecord = (await scoreRead.json()).records[0];
assert.equal(scoreListRecord.scoreRoundCount, 1500);
assert.deepEqual(scoreListRecord.score.summary, scoreRecord.score.summary);
assert.deepEqual(scoreListRecord.score.rounds, []);

const oculomotorScoreRecord = {
  ...scoreRecord,
  id: 'a'.repeat(64),
  moduleId: 'oculomotor-training',
  gameId: 'oculomotor-training',
  metadata: { mode: 'pursuit', pattern: 'horizontalSweep', eye_tracking_source: 'webgazer', screen_width_px: 1920 },
  score: { schema: 'rehab-trainer.game-score/v1', gameId: 'oculomotor-training', rounds: [], summary: { aoiScore: 80 } },
};
const oculomotorScoreWrite = await onRequestPost({ request: new Request('https://trainerhub.cc/api/records', {
  method: 'POST', headers: { Origin: 'https://trainerhub.cc', Authorization: `Bearer ${victimToken}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ appId: 'rehabtrainerhub', runtimeId: 'hub', record: oculomotorScoreRecord }),
}), env });
assert.equal(oculomotorScoreWrite.status, 400, 'Migrated eye scores require the fixed official session');
assert.equal(env.REHAB_DB.rows.has(oculomotorScoreRecord.id), false);
const standaloneOculomotorRecord = {
  ...attackerRecord,
  id: 'standalone-oculomotor-metadata',
  moduleId: 'oculomotor-training',
  metadata: oculomotorScoreRecord.metadata,
  results: [{ trial_type: 'pixi-oculomotor-training', mode: 'pursuit', pattern: 'horizontalSweep' }],
};
const standaloneOculomotorWrite = await onRequestPost({ request: new Request('https://trainerhub.cc/api/records', {
  method: 'POST', headers: { Origin: 'https://trainerhub.cc', Authorization: `Bearer ${victimToken}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ appId: 'rehabtrainerhub', runtimeId: 'vision', record: standaloneOculomotorRecord }),
}), env });
assert.equal(standaloneOculomotorWrite.status, 201);
assert.deepEqual(JSON.parse(env.REHAB_DB.rows.get(standaloneOculomotorRecord.id).payload_json).metadata, oculomotorScoreRecord.metadata);
const unsafeOculomotorMetadata = await onRequestPost({ request: new Request('https://trainerhub.cc/api/records', {
  method: 'POST', headers: { Origin: 'https://trainerhub.cc', Authorization: `Bearer ${victimToken}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ appId: 'rehabtrainerhub', runtimeId: 'hub', record: {
    ...oculomotorScoreRecord, id: 'b'.repeat(64), metadata: { userName: 'private' },
  } }),
}), env });
assert.equal(unsafeOculomotorMetadata.status, 400);

const subjectId = '550e8400-e29b-41d4-a716-446655440000';
const anonymousRecord = {
  ...victimRecord,
  id: 'anonymous-record-id',
  userName: 'Do not persist this name',
  details: {
    Participant_ID: 'Do not persist this participant',
    Score: 9,
  },
};
const anonymousEnv = { ...env, ANONYMOUS_RECORDS_ENABLED: '1' };
const anonymousWrite = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'motor',
      subjectId,
      record: anonymousRecord,
    }),
  }),
  env: anonymousEnv,
});
assert.equal(anonymousWrite.status, 201);
assert.deepEqual(await anonymousWrite.json(), { ok: true, recordId: anonymousRecord.id });
assert.equal(env.REHAB_DB.rows.get(anonymousRecord.id)?.subject_id, subjectId);
assert.equal(env.REHAB_DB.rows.get(anonymousRecord.id)?.user_id, null);
assert.equal(env.REHAB_DB.rows.get(anonymousRecord.id)?.user_name, null);
const storedAnonymousPayload = JSON.parse(
  env.REHAB_DB.rows.get(anonymousRecord.id)?.payload_json,
);
assert.equal(storedAnonymousPayload.userName, '');
assert.equal(storedAnonymousPayload.details.Participant_ID, undefined);
assert.equal(storedAnonymousPayload.details.Score, 9);

const anonymousMissingSubject = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: { Origin: 'https://trainerhub.cc', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'motor',
      record: { ...anonymousRecord, id: 'anonymous-missing-subject' },
    }),
  }),
  env: anonymousEnv,
});
assert.equal(anonymousMissingSubject.status, 400);

const anonymousInvalidSubject = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: { Origin: 'https://trainerhub.cc', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'motor',
      subjectId: 'guessable-subject-id',
      record: { ...anonymousRecord, id: 'anonymous-invalid-subject' },
    }),
  }),
  env: anonymousEnv,
});
assert.equal(anonymousInvalidSubject.status, 400);

const anonymousFeatureDisabled = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: { Origin: 'https://trainerhub.cc', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'motor',
      subjectId,
      record: { ...anonymousRecord, id: 'anonymous-disabled-record' },
    }),
  }),
  env,
});
assert.equal(anonymousFeatureDisabled.status, 503);

const invalidBearerDoesNotDowngradeToAnonymous = await onRequestPost({
  request: new Request('https://trainerhub.cc/api/records', {
    method: 'POST',
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: 'Bearer invalid-token',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      appId: 'rehabtrainerhub',
      runtimeId: 'motor',
      subjectId,
      record: { ...anonymousRecord, id: 'anonymous-invalid-auth-record' },
    }),
  }),
  env: anonymousEnv,
});
assert.equal(invalidBearerDoesNotDowngradeToAnonymous.status, 401);

for (const queryName of ['subjectId', 'subject_id']) {
  const subjectLookup = await onRequestGet({
    request: new Request(
      `https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=motor&${queryName}=${subjectId}`,
      {
        headers: {
          Origin: 'https://trainerhub.cc',
          Authorization: `Bearer ${victimToken}`,
        },
      },
    ),
    env: anonymousEnv,
  });
  assert.equal(subjectLookup.status, 400);
  assert.deepEqual(await subjectLookup.json(), {
    error: 'Subject identifiers cannot be used to read records.',
  });
}

const victimRecordsAfterAnonymousWrite = await onRequestGet({
  request: new Request('https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=motor', {
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${victimToken}`,
    },
  }),
  env: anonymousEnv,
});
assert.deepEqual(await victimRecordsAfterAnonymousWrite.json(), { records: [victimRecord] });

console.log('records security checks passed');

test('record siteverify transient limit accepts 30 writes per minute and rejects 31', async (t) => {
  t.mock.method(Date, 'now', () => Date.UTC(2026, 10, 7, 4, 0, 10));
  const environment = { ...anonymousEnv, REHAB_DB: CreateTrainingRecordsDb([]) };
  const subjects = Array.from({ length: 10 }, () => crypto.randomUUID());
  const request = (count) => new Request('https://trainerhub.cc/api/records', {
    method: 'POST', headers: { Origin: 'https://trainerhub.cc', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.30' },
    body: JSON.stringify({ appId: 'rehabtrainerhub', runtimeId: 'motor', subjectId: subjects[count % subjects.length],
      record: { ...anonymousRecord, id: `transient-record-${count}` } }),
  });
  for (let count = 1; count <= 30; count++) {
    assert.equal((await onRequestPost({ request: request(count), env: environment })).status, 201, `Write ${count} is accepted`);
  }
  const response = await onRequestPost({ request: request(31), env: environment });
  assert.equal(response.status, 429, 'Write 31 is rate limited');
  assert.equal(response.headers.get('Retry-After'), '50');
  assert.equal(environment.REHAB_DB.rows.size, 30);
  const windowId = Math.floor(Date.now() / 1000 / 60);
  const key = createHash('sha256').update(`training-record-write-guest-ip:203.0.113.30:${windowId}`).digest('base64url');
  assert.equal(environment.REHAB_DB.rateLimits.get(key).count, 30, 'The transient rejection happens before the persistent limit');
});

test('guest IP daily record limit accepts 3000 writes and rejects 3001', async (t) => {
  t.mock.method(Date, 'now', () => Date.UTC(2026, 10, 7, 4, 0, 10));
  const environment = { ...anonymousEnv, REHAB_DB: CreateTrainingRecordsDb([]) };
  const windowSeconds = 24 * 60 * 60;
  const windowId = Math.floor(Date.now() / 1000 / windowSeconds);
  const clientIp = '203.0.113.31';
  const key = createHash('sha256').update(`training-record-write-guest-ip-daily:${clientIp}:${windowId}`).digest('base64url');
  environment.REHAB_DB.rateLimits.set(key, { count: 2999, reset_at: (windowId + 1) * windowSeconds });
  const request = () => new Request('https://trainerhub.cc/api/records', {
    method: 'POST', headers: { Origin: 'https://trainerhub.cc', 'Content-Type': 'application/json', 'CF-Connecting-IP': clientIp },
    body: JSON.stringify({ appId: 'rehabtrainerhub', runtimeId: 'motor', subjectId: crypto.randomUUID(),
      record: { ...anonymousRecord, id: crypto.randomUUID() } }),
  });
  assert.equal((await onRequestPost({ request: request(), env: environment })).status, 201, 'Write 3000 is accepted');
  assert.equal(environment.REHAB_DB.rateLimits.get(key).count, 3000);
  const response = await onRequestPost({ request: request(), env: environment });
  assert.equal(response.status, 429, 'Write 3001 is rate limited');
  assert.equal(environment.REHAB_DB.rateLimits.get(key).count, 3001);
  assert.equal(response.headers.get('Retry-After'), '71990');
  assert.equal(environment.REHAB_DB.rows.size, 1);
});

function CreateTrainingRecordsDb(initialRows) {
  const rows = new Map(initialRows.map((row) => [row.id, { ...row }]));
  const rateLimits = new Map();

  return {
    rows,
    rateLimits,
    prepare(sql) {
      return {
        async run() {
          return { success: true, meta: { changes: 0 } };
        },
        bind(...args) {
          return {
            async all() {
              if (/SELECT[\s\S]+payload_json[\s\S]+FROM training_records/i.test(sql)) {
                const [userId, appId, runtimeId] = args;
                const readsSummary = /COALESCE\(summary_json, payload_json\)/i.test(sql);
                return {
                  results: Array.from(rows.values())
                    .filter((row) => (
                      row.user_id === userId
                      && row.app_id === appId
                      && row.runtime_id === runtimeId
                    ))
                    .sort((left, right) => left.saved_at.localeCompare(right.saved_at))
                    .map((row) => {
                      if (
                        readsSummary
                        && row.payload_json.length > 32 * 1024
                        && !row.summary_json
                      ) {
                        throw new Error('Summary query attempted to materialize an oversized raw payload.');
                      }
                      return {
                        payload_json: readsSummary
                          ? row.summary_json ?? row.payload_json
                          : row.payload_json,
                        id: row.id,
                        saved_at: row.saved_at,
                      };
                    }),
                };
              }
              return { results: [] };
            },
            async first() {
              if (/SELECT session_version FROM app_users/i.test(sql)) {
                return [attacker.id, victim.id].includes(args[0]) ? { session_version: 0 } : null;
              }
              if (/SELECT subject_id FROM app_users/i.test(sql)) {
                if (args[0] === attacker.id) return { subject_id: signedSubjectId };
                if (args[0] === victim.id) return { subject_id: '22222222-2222-4222-8222-222222222222' };
                return null;
              }
              if (/INSERT INTO rate_limits/i.test(sql)) {
                const [key, resetAt] = args;
                const current = rateLimits.get(key);
                const row = {
                  count: Number(current?.count || 0) + 1,
                  reset_at: resetAt,
                };
                rateLimits.set(key, row);
                return row;
              }
              if (/SELECT COUNT\(\*\) AS total[\s\S]+FROM training_records/i.test(sql)) {
                const [userId, appId, runtimeId] = args;
                const total = Array.from(rows.values()).filter((row) => (
                  row.user_id === userId
                  && row.app_id === appId
                  && row.runtime_id === runtimeId
                )).length;
                return { total };
              }
              return null;
            },
            async run() {
              if (/INSERT INTO training_records/i.test(sql)) {
                const [
                  id,
                  subjectId,
                  userId,
                  appId,
                  runtimeId,
                  moduleId,
                  gameId,
                  savedAt,
                  trainingDate,
                  verifiedTrainingDate,
                  difficulty,
                  userName,
                  payloadJson,
                  summaryJson,
                  createdAt,
                  updatedAt,
                ] = args;
                const current = rows.get(id);
                if (
                  current
                  && (
                    current.user_id !== userId
                    || current.subject_id !== subjectId
                    || current.app_id !== appId
                    || current.runtime_id !== runtimeId
                    || current.module_id !== moduleId
                  )
                ) {
                  return { success: true, meta: { changes: 0 } };
                }
                rows.set(id, {
                  id,
                  subject_id: subjectId,
                  user_id: userId,
                  app_id: appId,
                  runtime_id: runtimeId,
                  module_id: moduleId,
                  game_id: gameId,
                  saved_at: savedAt,
                  training_date: trainingDate,
                  verified_training_date: verifiedTrainingDate,
                  difficulty,
                  user_name: userName,
                  payload_json: payloadJson,
                  summary_json: summaryJson,
                  created_at: current?.created_at ?? createdAt,
                  updated_at: updatedAt,
                });
                return { success: true, meta: { changes: 1 } };
              }
              return { success: true, meta: { changes: 0 } };
            },
          };
        },
      };
    },
  };
}

test('record cursor seeks the composite index and paginates timestamp ties', async t => {
  const { CreateRawDataEnvironment } = await import('../_lib/rawDataTestFixtures.mjs');
  const { env, sqlite } = CreateRawDataEnvironment();
  t.after(() => sqlite.close());
  sqlite.exec("INSERT INTO app_users (id, created_at, updated_at) VALUES ('patient', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)");
  for (const [id, savedAt] of [['a', '2026-01-01'], ['b', '2026-01-02'], ['c', '2026-01-02'], ['d', '2026-01-03']]) {
    sqlite.prepare(`INSERT INTO training_records (id, user_id, app_id, runtime_id, module_id, saved_at, created_at, updated_at, payload_json)
      VALUES (?, 'patient', 'rehabtrainerhub', 'hub', 'hub', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, ?)`).run(id, savedAt, JSON.stringify({ id }));
  }
  const token = await CreateSessionForUser(env, { id: 'patient' });
  const prepare = env.REHAB_DB.prepare;
  let plan;
  env.REHAB_DB.prepare = sql => {
    if (sql.includes('AND (saved_at')) plan = sqlite.prepare('EXPLAIN QUERY PLAN ' + sql).all().map(row => row.detail).join();
    return prepare(sql);
  };
  let cursor = '';
  const ids = [];
  do {
    const response = await onRequestGet({ env, request: new Request(
      `https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=hub&limit=2&cursor=${cursor}`,
      { headers: { Authorization: `Bearer ${token}` } }) });
    const page = await response.json();
    ids.push(...page.records.map(record => record.id));
    cursor = page.nextCursor;
  } while (cursor);
  assert.deepEqual(ids, ['d', 'c', 'b', 'a']);
  assert.match(plan, /\(saved_at,id\)<\(\?,\?\)/);
});
