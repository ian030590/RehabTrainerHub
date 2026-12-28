import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

const migrations = new URL('../../migrations/', import.meta.url);

test('0018 clears removed profile answers and keeps only age range and gender', t => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const names = readdirSync(migrations).filter(name => name.endsWith('.sql')).sort();
  for (const name of names.filter(name => name < '0018')) sqlite.exec(readFileSync(new URL(name, migrations), 'utf8'));
  const insert = sqlite.prepare(`INSERT INTO app_users (id, age_range, gender, nationality, chronic_diagnoses_json,
    smoking_status, smoking_frequency_json, alcohol_status, alcohol_frequency_json, profile_json, profile_completed_at,
    created_at, updated_at) VALUES (?, '40-49', 'woman', 'Taiwan', '["metabolic"]', 'current', '{}', 'former', '{}', ?, 'done', 'c', 'u')`);
  const cases = {
    full: [JSON.stringify({ ageRange: '40-49', gender: 'woman', nationality: 'Taiwan', chronicDiagnoses: ['metabolic'] }),
      { ageRange: '40-49', gender: 'woman' }],
    partial: ['{"gender":"man","smokingStatus":"none"}', { gender: 'man' }],
    removedOnly: ['{"nationality":"Taiwan"}', null],
    blank: ['{"ageRange":"","gender":""}', null],
    nested: ['{"ageRange":{"nationality":"Taiwan"},"gender":5}', null],
    empty: [null, null],
    broken: ['{broken', null],
    array: ['["Taiwan"]', null],
    scalar: ['"Taiwan"', null],
  };
  for (const [id, [profile]] of Object.entries(cases)) insert.run(id, profile);

  sqlite.exec(readFileSync(new URL('0018_minimize_profile.sql', migrations), 'utf8'));

  for (const [id, [, expected]] of Object.entries(cases)) {
    const row = sqlite.prepare('SELECT * FROM app_users WHERE id = ?').get(id);
    for (const column of ['nationality', 'chronic_diagnoses_json', 'smoking_status', 'smoking_frequency_json',
      'alcohol_status', 'alcohol_frequency_json']) assert.equal(row[column], null, `${id} ${column}`);
    assert.deepEqual(row.profile_json === null ? null : JSON.parse(row.profile_json), expected, id);
    assert.deepEqual([row.age_range, row.gender, row.profile_completed_at], ['40-49', 'woman', 'done'], id);
  }
});
