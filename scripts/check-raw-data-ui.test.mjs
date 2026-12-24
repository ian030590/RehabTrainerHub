import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Hub records reviewed outgoing frames and uploads each kind before saving the result with retry state', () => {
  const source = read('apps/rehabtrainerhub/app/train/R2GameOverlay.tsx');
  assert.match(source, /CreateRawCoordinateRecorder/);
  assert.match(source, /rawRecorder\.current\?\.Record\('hand', message\)/);
  assert.match(source, /rawRecorder\.current\?\.Record\(input, message\)/);
  assert.ok(source.indexOf('await SaveRawCoordinateCsv(') < source.indexOf('await SaveRemoteTrainingRecord('));
  assert.match(source, /rawSaved\.current\.has\(file.kind\)/);
  assert.match(source, /rawSaved\.current\.add\(file.kind\)/);
  assert.match(source, /sessionRef.current !== selected \|\| portRef.current !== port/);
  assert.match(source, /rawRecorder.current\?\.Reset\(\)/);
  assert.match(source, /rawSaved.current.clear\(\)/);
  assert.match(source, /SensorAllowed\(state, input\)/);
  for (const text of ['匿名識別碼', 'pseudonymous subject ID']) assert.ok(source.includes(text));
});

test('privacy explains summary storage, private CSV archive and camera data in both languages', () => {
  const page = read('apps/rehabtrainerhub/app/privacy/PrivacyContent.tsx');
  assert.match(page, /copy\.rawStorageBody/);
  for (const language of ['en', 'zh-TW']) {
    const source = read(`apps/rehabtrainerhub/app/i18n/${language}.ts`);
    assert.match(source, /rawStorageBody:.*D1.*CSV.*pCloud/);
  }
});

test('a gaze download 404 removes its control and explains archival without losing the summary', () => {
  const source = read('apps/rehabtrainerhub/app/progress/ProgressDashboard.tsx');
  assert.match(source, /response.status === 404/);
  assert.match(source, /setGazeFiles\(.*filter/);
  assert.match(source, /site archive/);
  assert.match(source, /摘要仍保留/);
});

test('UX-891 privacy, guide and about texts say where guest records are kept and that signing in moves nothing', () => {
  for (const [language, facts] of [
    ['zh-TW', { intro: /另外存在這個瀏覽器的活動清單/, collectedItems: /最近 200 次.*不會上傳/, useBody: /只使用這個瀏覽器的活動清單/, privacyBody: /登入後的新紀錄會與帳號關聯/, aboutBody: /跨裝置查看/ }],
    ['en', { intro: /separate activity list kept in this browser/, collectedItems: /latest 200.*not uploaded/, useBody: /only the activity list in this browser/, privacyBody: /New records made after signing in/, aboutBody: /across devices/ }],
  ]) {
    const source = read(`apps/rehabtrainerhub/app/i18n/${language}.ts`);
    const privacy = source.split('\n    privacy: {')[1];
    const Section = name => (['intro', 'collectedItems', 'useBody'].includes(name) ? privacy : source).split(new RegExp(`\\b${name}: `))[1].split(name === 'collectedItems' ? /\n\s*\],/ : '\n')[0].replace(/\s+/g, ' ');
    for (const [name, fact] of Object.entries(facts)) assert.match(Section(name), fact, language + ' ' + name);
    assert.doesNotMatch(source, /不會顯示於進度追蹤|不列入進度追蹤|登入後會與帳號關聯|登入後可保存|do not appear in progress tracking|Signed-in users can save/);
  }
});
