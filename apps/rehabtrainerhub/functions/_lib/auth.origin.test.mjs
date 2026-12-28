import assert from 'node:assert/strict';
import { onRequestGet as getRecords } from '../api/records.js';
import { onRequestGet as getSession } from '../api/auth/session.js';
import { authCookieName, CreateSessionForUser, GetAllowedOrigins, GetAuthBaseUrl } from './auth.js';

const secret = '0123456789abcdef0123456789abcdef';
const user = {
  id: 'victim-user-id',
  session_version: 0,
  display_name: 'Victim Case',
  email: 'victim@example.test',
  profile_completed_at: '2026-07-12T00:00:00.000Z',
  age_range: '40-49',
  gender: 'woman',
  nationality: 'Taiwan',
  chronic_diagnoses_json: JSON.stringify(['centralNervousSystem']),
  smoking_status: 'none',
  alcohol_status: 'none',
  profile_json: JSON.stringify({
    ageRange: '40-49',
    gender: 'woman',
    nationality: 'Taiwan',
    chronicDiagnoses: ['centralNervousSystem'],
    smokingStatus: 'none',
    alcoholStatus: 'none',
  }),
};
const record = {
  id: 'rec-1',
  savedAt: '2026-07-12T00:00:00.000Z',
  userName: 'Case A',
  moduleId: 'upper-limb-training',
  difficulty: 'beginner',
  results: [{ score: 88 }],
};

const env = {
  AUTH_SESSION_SECRET: secret,
  REHAB_DB: {
    prepare(sql) {
      return {
        bind() {
          return {
            async first() {
              return sql.includes('app_users') ? { ...user, subject_id: '11111111-1111-4111-8111-111111111111' } : null;
            },
            async all() {
              return { results: [{ payload_json: JSON.stringify(record) }] };
            },
          };
        },
      };
    },
  },
};

const token = await CreateSessionForUser(env, user);
const cookie = `${authCookieName}=${encodeURIComponent(token)}`;

assert.equal(GetAuthBaseUrl(new Request('https://trainerhub.cc/api/auth/start'), env), 'https://trainerhub.cc');
assert.equal(
  GetAuthBaseUrl(new Request('https://trainerhub.cc/api/auth/start'), {
    ...env,
    AUTH_BASE_URL: 'https://auth.example.test/',
  }),
  'https://auth.example.test',
);
assert.equal(
  GetAllowedOrigins({ ...env, AUTH_ALLOWED_ORIGINS: 'https://extra.example.test,not a url' }, new Request('https://trainerhub.cc/')).has('https://extra.example.test'),
  true,
);

async function AssertSessionStatus(url, origin, expectedStatus, expectedCorsOrigin) {
  const response = await getSession({
    request: new Request(url, {
      headers: {
        Origin: origin,
        Cookie: cookie,
      },
    }),
    env,
  });

  assert.equal(response.status, expectedStatus);
  assert.equal(response.headers.get('access-control-allow-origin'), expectedCorsOrigin);
  return response;
}

await AssertSessionStatus(
  'https://trainerhub.cc/api/auth/session',
  'http://localhost:5173',
  403,
  null,
);

const allowedSession = await AssertSessionStatus(
  'https://trainerhub.cc/api/auth/session',
  'https://trainerhub.cc',
  200,
  'https://trainerhub.cc',
);
const allowedSessionBody = await allowedSession.json();
assert.equal(allowedSessionBody.token, token);
assert.deepEqual(allowedSessionBody.user.profile, { ageRange: '40-49', gender: 'woman' });

await AssertSessionStatus(
  'https://trainerhub.cc/api/auth/session',
  'https://mouth.trainerhub.cc',
  403,
  null,
);

const localDevSession = await AssertSessionStatus(
  'http://localhost:3010/api/auth/session',
  'http://localhost:5173',
  200,
  'http://localhost:5173',
);
assert.equal((await localDevSession.json()).token, token);

const blockedRecords = await getRecords({
  request: new Request('https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=motor', {
    headers: {
      Origin: 'http://localhost:5173',
      Authorization: `Bearer ${token}`,
    },
  }),
  env,
});
assert.equal(blockedRecords.status, 403);

const allowedRecords = await getRecords({
  request: new Request('https://trainerhub.cc/api/records?appId=rehabtrainerhub&runtimeId=motor', {
    headers: {
      Origin: 'https://trainerhub.cc',
      Authorization: `Bearer ${token}`,
    },
  }),
  env,
});
assert.equal(allowedRecords.status, 200);
assert.deepEqual(await allowedRecords.json(), { records: [record] });

console.log('auth origin checks passed');
