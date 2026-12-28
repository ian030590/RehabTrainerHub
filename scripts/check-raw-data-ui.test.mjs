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
  for (const text of ['隨機代號', 'pseudonymous subject ID']) assert.ok(source.includes(text));
});

test('privacy explains summary storage, private CSV archive and camera data in both languages', () => {
  const page = read('apps/rehabtrainerhub/app/privacy/PrivacyContent.tsx');
  assert.match(page, /copy\.rawStorageBody/);
  for (const language of ['en', 'zh-TW']) {
    const source = read(`apps/rehabtrainerhub/app/i18n/${language}.ts`);
    assert.match(source, /rawStorageBody:.*Cloudflare.*CSV.*pCloud/);
  }
});

test('privacy names who sees the data, what is never collected and how to view, change or delete it', () => {
  const page = read('apps/rehabtrainerhub/app/privacy/PrivacyContent.tsx');
  for (const key of ['collectedNote', 'retentionItems', 'accessItems', 'rights', 'rightsItems']) assert.match(page, new RegExp(`copy\\.${key}\\b`));
  for (const [language, facts] of [
    ['zh-TW', [/不收病史、診斷、用藥、抽菸、喝酒或國籍/, /不到 10 人時不顯示/, /看得到你的名稱、電子郵件與訓練紀錄/, /可以刪除帳號/, /裝置類型.*介面語言.*遊玩時長/, /歐盟/, /IP 位址.*Cloudflare 會統計/, /30 天，備份到期後/]],
    ['en', [/does not collect medical history, diagnoses, medication, smoking, alcohol or nationality/, /fewer than 10 people/, /can see your name, email and training records/, /can delete your account/, /device type.*interface language and play time/, /in the EU/, /IP addresses.*Cloudflare counts/, /up to 30 more days. After that/]],
  ]) {
    const privacy = read(`apps/rehabtrainerhub/app/i18n/${language}.ts`).split('\n    privacy: {')[1].split('\n    },')[0];
    for (const fact of facts) assert.match(privacy, fact, language);
    assert.doesNotMatch(privacy, /匿名|anonymous/i, 'A random identifier is not anonymity.');
  }
});

test('UX-968 the contact form asks for little, keeps text on failure and is linked from Privacy', () => {
  const form = read('apps/rehabtrainerhub/app/about/ContactForm.tsx');
  assert.deepEqual([...form.matchAll(/ name="([a-z]+)"/g)].map(match => match[1]), ['topic', 'email', 'message', 'extra']);
  assert.match(form, /if \(state === 'sent'\) return/, 'Only a sent message replaces the form.');
  assert.match(form, /role="alert"/);
  assert.match(read('apps/rehabtrainerhub/app/about/AboutContent.tsx'), /<ContactForm \/>/);
  assert.match(read('apps/rehabtrainerhub/app/privacy/PrivacyContent.tsx'), /href="\/about\/#contact"/);
});

test('UX-969 a guest is told before the first session that the result is sent to the site', () => {
  assert.match(read('apps/rehabtrainerhub/app/GuestHistoryNotice.tsx'), /copy\.beforeStart\}.*href="\/privacy\/"/);
  assert.match(read('apps/rehabtrainerhub/app/i18n/zh-TW.ts'), /beforeStart: '開始後，遊玩情形、成績與每回合明細會以隨機代號傳到本站/);
  assert.match(read('apps/rehabtrainerhub/app/i18n/en.ts'), /beforeStart: 'Once you start, how you play, the result and round-by-round details are sent to this site under a random identifier/);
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
    ['zh-TW', { intro: /不用於研究或發表/, collectedItems: /最近 200 次.*只存在這個瀏覽器，不會上傳/, useBody: /只使用這個瀏覽器的活動清單/, privacyBody: /登入後的新紀錄會與帳號關聯/, aboutBody: /跨裝置查看/ }],
    ['en', { intro: /not for research or publication/, collectedItems: /latest 200.*kept only in this browser and not uploaded/, useBody: /only the activity list in this browser/, privacyBody: /New records made after signing in/, aboutBody: /across devices/ }],
  ]) {
    const source = read(`apps/rehabtrainerhub/app/i18n/${language}.ts`);
    const privacy = source.split('\n    privacy: {')[1];
    const Section = name => (['intro', 'collectedItems', 'useBody'].includes(name) ? privacy : source).split(new RegExp(`\\b${name}: `))[1].split(name === 'collectedItems' ? /\n\s*\],/ : '\n')[0].replace(/\s+/g, ' ');
    for (const [name, fact] of Object.entries(facts)) assert.match(Section(name), fact, language + ' ' + name);
    assert.doesNotMatch(source, /不會顯示於進度追蹤|不列入進度追蹤|登入後會與帳號關聯|登入後可保存|do not appear in progress tracking|Signed-in users can save/);
  }
});
