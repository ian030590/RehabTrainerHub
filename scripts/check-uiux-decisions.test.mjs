import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ReadApp = path => readFileSync(new URL('../apps/rehabtrainerhub/app/' + path, import.meta.url), 'utf8');
const css = ReadApp('globals.css');

test('UX-001 Non-training pages share a centered 1440px frame and aligned headings', () => {
  assert.match(css, /--page-max:\s*1440px;/);
  const selector = '.hub-shell:not(.hub-shell-training) main#main-content';
  const frame = css.split(selector + ' {')[1]?.split('}')[0] ?? '';
  assert.match(frame, /width: min\(100%, var\(--page-max\)\)/);
  assert.match(frame, /margin: 0 auto/);
  assert.match(frame, /padding: var\(--page-top\) var\(--page-gutter\)/);
  assert.ok(css.includes(selector + ' h1 {\n  margin-top: 0;'));
});

test('UX-940 Progress presents days in total and this week before the streak and sessions', () => {
  assert.match(css, /\.progress-metrics\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(min-width: 768px\) \{\s*\.progress-metrics\s*\{\s*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/, 'The four numbers share one row where there is room.');
  const dashboard = ReadApp('progress/ProgressDashboard.tsx');
  const metrics = dashboard.split('className="progress-metrics"')[1]?.split('</section>')[0] ?? '';
  const articles = [...metrics.matchAll(/<article[^>]*>\s*<strong>([^<]+)<\/strong>\s*<small>\{([^<]+)\}<\/small>\s*<\/article>/g)];
  assert.deepEqual(articles.map(match => match[2].match(/copy\.\w+/g)), [['copy.practiceDays'], ['copy.weekDays'], ['copy.dayStreak'], ['copy.guestSessions', 'copy.totalSessions']]);
  assert.equal(metrics.match(/<article\b/g)?.length, 4);
  assert.match(articles[2][1], /streak/);
  assert.doesNotMatch(css.match(/\.progress-metrics article\s*\{([^}]*)\}/)[1], /overflow-wrap: anywhere|grid-template-columns/, 'The label sits below its value and never splits inside a word.');
  assert.match(articles[3][1], /totalSessions/);
});

test('UX-003 Lobby ends with six initially closed native guide disclosures', () => {
  const lobby = ReadApp('TrainingLobby.tsx');
  const guide = lobby.split('id="lobby-guide"')[1];
  assert.match(guide, /\['choose', 'prepare', 'limits', 'records', 'privacy', 'review'\]/);
  assert.match(guide, /<details key=\{topic\}>\s*<summary><h3>[^<]+<\/h3><\/summary>\s*<p>[^<]+<\/p>\s*<\/details>/);
  assert.match(guide, /<\/div>\s*<\/section>\s*<\/main>/);
});

test('UX-004 FAQ and education copy match the restored bilingual content', async () => {
  const snapshot = JSON.parse(readFileSync(new URL('./fixtures/uiux-qa-26f2fdd3.json', import.meta.url)));
  for (const [language, expected] of Object.entries(snapshot)) {
    const dictionary = await import('../apps/rehabtrainerhub/app/i18n/' + language + '.ts');
    const { questions, educationArticles } = Object.values(dictionary)[0].hubUi;
    assert.deepEqual({ questions, educationArticles }, expected, language);
  }
});

test('UX-605 Install guide shows illustrated instructions for desktop, Firefox, iPhone and Android', () => {
  const guide = readFileSync(new URL('../packages/ui/src/components/InstallAppPage.tsx', import.meta.url), 'utf8');
  const cards = [...guide.matchAll(/<section className="install-guide-card">([\s\S]+?)<\/section>/g)];
  assert.deepEqual(cards.map(([, body]) => body.match(/<h2>\{copy\.(\w+)Title\}/)?.[1]),
    ['desktop', 'firefox', 'iphone', 'android']);
  for (const [, body] of cards) {
    assert.match(body, /<img\b[^>]+alt=\{copy\.\w+Alt\}/);
    assert.match(body, /<SourceLink href=/);
  }
});

test('UX-631 UFOV lobby preview zooms into the direction ring', () => {
  const captures = JSON.parse(readFileSync(new URL('../docs/game-preview-captures.json', import.meta.url)));
  const ufov = captures.find(entry => entry.gameId === 'ufov');
  assert.equal(ufov.phase, 'gameplay-direction');
  assert.deepEqual(ufov.crop, { left: 208, top: 117, width: 864, height: 486 });
});

test('UX-632 Motor cortex lobby preview captures a laser hit', () => {
  const captures = JSON.parse(readFileSync(new URL('../docs/game-preview-captures.json', import.meta.url)));
  assert.equal(captures.find(entry => entry.gameId === 'motor-cortex-rehab').phase, 'playing-laser');
});

test('UX-633 The bilingual sign-in form offers Google sign-in', () => {
  const panel = readFileSync(new URL('../packages/ui/src/components/AuthPanel.tsx', import.meta.url), 'utf8');
  assert.match(panel, /<button\b[^>]*onClick=\{startGoogleLogin\}[^>]*>[\s\S]*?\{labels.loginGoogle\}[\s\S]*?<\/button>/);
  for (const label of ['使用 Google 登入', 'Sign in with Google']) assert.ok(panel.includes("loginGoogle: '" + label + "'"));
});

test('UX-634 Hub language changes update the document language for assistive technology', () => {
  const language = ReadApp('i18n/HubLanguage.tsx');
  assert.match(language, /document\.documentElement\.lang\s*=\s*lang === 'en' \? 'en' : 'zh-TW'/);
  assert.match(language, /<HubDocumentLanguage>\{children\}<\/HubDocumentLanguage>/);
});

test('UX-902 the Education page opens with the blog as its primary button, under the navigation name', () => {
  const content = ReadApp('qa/QuestionsContent.tsx');
  const order = ['</header>', '<EducationArticles />', 'about-site-title', 'professional-background-title'].map(part => content.indexOf(part));
  assert.ok(order.every((index, i) => index > (order[i - 1] ?? -1)), String(order));
  assert.match(ReadApp('qa/EducationArticles.tsx'), /<a className="admin-button admin-button-primary" href="https:\/\/ian\.trainerhub\.cc\/blog"/);
  for (const [language, label] of [['zh-TW', '衛教資訊'], ['en', 'Education']]) {
    assert.match(ReadApp(`i18n/${language}.ts`), new RegExp(`questions: \\{\\s*title: '${label}'`));
  }
  const page = ReadApp('qa/page.tsx');
  assert.match(page, /pageName = '衛教資訊'/);
  assert.doesNotMatch(page, /常見問答/);
});
