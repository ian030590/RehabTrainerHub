import assert from 'node:assert/strict';
import test from 'node:test';
import { CreateSessionForUser } from '../../_lib/auth.js';
import { CreateRawDataEnvironment } from '../../_lib/rawDataTestFixtures.mjs';
import { onRequestPut as updateProfile } from './profile.js';

const userId = 'fake-profile-user';
const profile = {
  ageRange: '40-49', gender: 'woman', nationality: 'Taiwan',
  chronicDiagnoses: ['centralNervousSystem', 'metabolic'],
  smokingStatus: 'current', smokingFrequency: { interval: 'week', amount: '1', unit: 'packs' },
  alcoholStatus: 'none',
};

function CreateFixture(t) {
  const fixture = CreateRawDataEnvironment();
  t.after(() => fixture.sqlite.close());
  fixture.sqlite.prepare(`INSERT INTO app_users (id, email, subject_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)`).run(userId, 'profile@example.test',
    '00000000-0000-4000-8000-000000000002', '2026-11-06T00:00:00Z', '2026-11-06T00:00:00Z');
  return fixture;
}

async function UpdateProfile(fixture, body, headers = {}) {
  const token = await CreateSessionForUser(fixture.env, { id: userId });
  return updateProfile({ env: fixture.env, request: new Request('https://trainerhub.cc/api/auth/profile', {
    method: 'PUT', headers: { Origin: 'https://trainerhub.cc', 'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`, ...headers }, body,
  }) });
}

for (const declaredLength of [false, true]) {
  test(`profile rejects a body over sixteen KiB without writing (Content-Length: ${declaredLength})`, async t => {
    const fixture = CreateFixture(t);
    const before = fixture.sqlite.prepare('SELECT * FROM app_users WHERE id = ?').get(userId);
    const body = JSON.stringify({ ...profile, padding: '字'.repeat(6000) });
    const response = await UpdateProfile(fixture, body,
      declaredLength ? { 'Content-Length': String(Buffer.byteLength(body)) } : {});
    assert.equal(response.status, 413);
    assert.deepEqual(await response.json(), { error: 'Profile payload is too large.' });
    assert.deepEqual(fixture.sqlite.prepare('SELECT * FROM app_users WHERE id = ?').get(userId), before);
  });
}

const removedColumns = ['nationality', 'chronic_diagnoses_json', 'smoking_status', 'smoking_frequency_json',
  'alcohol_status', 'alcohol_frequency_json'];
const Stored = fixture => fixture.sqlite.prepare('SELECT * FROM app_users WHERE id = ?').get(userId);

test('profile stores only age range and gender and ignores fields older clients still send', async t => {
  const fixture = CreateFixture(t);
  fixture.sqlite.prepare("UPDATE app_users SET nationality = 'Taiwan', smoking_status = 'current' WHERE id = ?").run(userId);
  const response = await UpdateProfile(fixture, JSON.stringify(profile));
  assert.equal(response.status, 200);
  const { user } = await response.json();
  assert.equal(user.profileCompleted, true);
  assert.deepEqual(user.profile, { ageRange: '40-49', gender: 'woman' });
  assert.doesNotMatch(JSON.stringify(user), /Taiwan|metabolic|smoking|alcohol|nationality|chronic/i);
  const stored = Stored(fixture);
  assert.deepEqual([stored.age_range, stored.gender], ['40-49', 'woman']);
  assert.deepEqual(JSON.parse(stored.profile_json), { ageRange: '40-49', gender: 'woman' });
  for (const column of removedColumns) assert.equal(stored[column], null, column);
  assert.ok(stored.profile_completed_at);
});

test('profile answers are optional and empty answers are stored as NULL', async t => {
  for (const body of [{}, { ageRange: '', gender: '' }]) {
    const fixture = CreateFixture(t);
    const response = await UpdateProfile(fixture, JSON.stringify(body));
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).user.profile, { ageRange: '', gender: '' });
    const stored = Stored(fixture);
    assert.deepEqual([stored.age_range, stored.gender, stored.profile_json], [null, null, null]);
  }
  const fixture = CreateFixture(t);
  assert.equal((await UpdateProfile(fixture, '{"gender":"man"}')).status, 200);
  assert.deepEqual(JSON.parse(Stored(fixture).profile_json), { gender: 'man' });
});

test('profile rejects unknown values without writing', async t => {
  const fixture = CreateFixture(t);
  const before = Stored(fixture);
  for (const body of [{ ageRange: '0-17' }, { ageRange: 40 }, { gender: 'unknown' }, { gender: null }, [], 'text', null]) {
    const response = await UpdateProfile(fixture, JSON.stringify(body));
    assert.equal(response.status, 400, JSON.stringify(body));
  }
  assert.deepEqual(Stored(fixture), before);
});

test('profile rejects malformed JSON with the existing generic error and no writes', async t => {
  const fixture = CreateFixture(t);
  const response = await UpdateProfile(fixture, '{');
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Invalid profile payload.' });
  assert.equal(fixture.sqlite.prepare('SELECT profile_json FROM app_users WHERE id = ?').get(userId).profile_json, null);
});
