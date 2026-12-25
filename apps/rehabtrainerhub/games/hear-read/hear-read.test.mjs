import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AssertGameEscape, AssertGameResultDelivery } from '../../../../scripts/game-result-contract.mjs';
import { IsGameResult, IsGameSettings } from '../../../../packages/ui/src/selfContainedGame.js';

const require = createRequire(import.meta.url);
const here = name => new URL(name, import.meta.url);
const transpiled = new Map();
function Transpile(file) {
  if (!transpiled.has(file.href)) transpiled.set(file.href, ts.transpileModule(readFileSync(file, 'utf8'), { fileName: file.pathname,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText);
  return transpiled.get(file.href);
}
function LoadModule(path, overrides = {}, cache = new Map()) {
  const file = ['', '.ts', '.tsx', '.js'].map(extension => here(path.replace(/\.js$/, '') + extension))
    .find(url => /\.tsx?$/.test(url.pathname) && existsSync(url));
  assert.ok(file, `missing game module: ${path}`);
  if (cache.has(file.href)) return cache.get(file.href);
  const compiled = { exports: {} };
  cache.set(file.href, compiled.exports);
  const root = here('./').pathname;
  new Function('module', 'exports', 'require', Transpile(file))(compiled, compiled.exports, name => {
    if (!name.startsWith('.')) return require(name);
    const relative = './' + new URL(name, file).pathname.slice(root.length);
    return overrides[relative] ?? LoadModule(relative, overrides, cache);
  });
  cache.set(file.href, compiled.exports);
  return compiled.exports;
}
function Seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}
const Settings = () => LoadModule('./settings');
const Session = () => LoadModule('./session');
const Words = () => LoadModule('./data/words');
const base = () => ({ ...Settings().defaultSettings });

// Studies every word, then answers each question; `right` decides whether the answer is correct.
function PlayGroup(state, settings, right = () => true) {
  const { Advance } = Session();
  const act = (type, value) => { state = Advance(state, { type, value }, settings, Seeded(7)); };
  while (state.stage === 'look') act(state.lookOpen ? 'next' : 'show');
  while (state.stage === 'judge' || state.stage === 'feedback') {
    if (state.stage === 'feedback') act('next');
    else {
      const trial = state.trials[state.index];
      act('answer', Number(right(trial) === (trial.kind === 0)));
    }
  }
  return state;
}

test('the three visible settings, their defaults and the remembered progress are validated', () => {
  const { defaultSettings, options, ValidateSettings } = Settings();
  assert.deepEqual(options, { groups: [1, 2, 4], display: ['auto', 'fixed', 'untimed'], mode: ['listen', 'picture'] });
  assert.deepEqual([defaultSettings.groups, defaultSettings.display, defaultSettings.mode], [1, 'auto', 'listen']);
  assert.ok(ValidateSettings(defaultSettings) && IsGameSettings(defaultSettings));
  for (const wrong of [{ groups: 3 }, { display: '3' }, { mode: 'video' }, { nextGroup: 4 }, { level: 39 }, { misses: 3 }, { tiers: '012' }, { carried: '41' }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...wrong }), false, JSON.stringify(wrong));
  }
  const full = { ...defaultSettings, tiers: '2'.repeat(40), carried: '31,32,33,34,35,36,37,38,39,40' };
  assert.ok(ValidateSettings(full) && IsGameSettings(full), 'The container can remember a full set.');
});

test('forty single-character words come in four fixed groups with three kinds of distractor', () => {
  const { words } = Words();
  assert.equal(words.length, 40);
  const rows = readFileSync(here('./data/words.ts'), 'utf8');
  assert.ok(rows.includes('書') && !rows.includes('渦'));
  assert.equal(new Set(words.map(word => word.char)).size, 40);
  assert.equal(new Set(words.map(word => word.picture)).size, 40);
  for (const word of words) {
    for (const other of [word.char, word.sound, word.shape, word.meaning]) assert.equal([...other].length, 1);
    assert.equal(new Set([word.char, word.sound, word.shape, word.meaning]).size, 4, word.char);
    assert.ok(word.en);
  }
});

test('each word gets one same and one different question and never twice in a row', () => {
  const { CreateSession, BuildTrials } = Session();
  for (let seed = 1; seed <= 40; seed++) {
    const session = CreateSession(base(), Seeded(seed));
    assert.deepEqual(session.words, Array.from({ length: 10 }, (_, i) => i + 1));
    const trials = BuildTrials(session.words, session.tiers, Seeded(seed));
    assert.equal(trials.length, 20);
    for (const id of session.words) assert.deepEqual(trials.filter(t => t.word === id).map(t => t.kind).sort(), [0, 1]);
    for (let i = 1; i < trials.length; i++) assert.notEqual(trials[i].word, trials[i - 1].word);
  }
});

test('distractors move from meaning to sound to shape, one word at a time', () => {
  const { CreateSession, Progress } = Session();
  let settings = base();
  const up = PlayGroup(CreateSession(settings, Seeded(1)), settings);
  assert.ok(up.tiers.slice(0, 10).every(tier => tier === 1) && up.tiers.slice(10).every(tier => tier === 0));
  settings = { ...base(), tiers: '2'.repeat(40) };
  const down = PlayGroup(CreateSession(settings, Seeded(1)), settings, trial => trial.kind === 0);
  assert.ok(down.tiers.slice(0, 10).every(tier => tier === 1));
  assert.equal(Progress(down, settings).tiers, '1'.repeat(10) + '2'.repeat(30));
  const { Shown } = Session();
  const word = Words().words[0];
  assert.deepEqual([0, 1, 2, 3].map(kind => Shown({ word: 1, kind })), [word.char, word.meaning, word.sound, word.shape]);
});

test('display time shortens by 40 ms after a good group, lengthens after three weaker ones, and stays in bounds', () => {
  const { DisplayMs, NextLevel } = Session();
  assert.deepEqual([DisplayMs('auto', 0), DisplayMs('auto', 1), DisplayMs('auto', 38), DisplayMs('fixed', 5), DisplayMs('untimed', 5)], [2000, 1960, 500, 3000, null]);
  assert.deepEqual(NextLevel(0, 2, 17, 20), { level: 1, misses: 0 });
  assert.deepEqual(NextLevel(38, 0, 20, 20), { level: 38, misses: 0 });
  assert.deepEqual(NextLevel(3, 0, 16, 20), { level: 3, misses: 1 });
  assert.deepEqual(NextLevel(3, 2, 16, 20), { level: 2, misses: 0 });
  assert.deepEqual(NextLevel(0, 2, 0, 20), { level: 0, misses: 0 });
});

test('a hard day never makes a long set: at most five missed words join, the rest wait', () => {
  const { CreateSession, Advance, Progress } = Session();
  const settings = { ...base(), groups: 4 };
  let state = CreateSession(settings, Seeded(3));
  const lengths = [];
  while (state.stage !== 'done') {
    lengths.push(state.words.length);
    state = Advance(PlayGroup(state, settings, () => false), { type: 'next' }, settings, Seeded(3));
  }
  assert.deepEqual(lengths, [10, 15, 15, 15]);
  assert.equal(Progress(state, settings).carried.split(',').length, 10);
  const next = CreateSession({ ...base(), carried: '11,12,13,14,15,16,17' }, Seeded(3));
  assert.deepEqual(next.words.slice(10), [11, 12, 13, 14, 15]);
  assert.deepEqual(next.missed, [16, 17], 'Waiting words are kept for a later set.');
  const own = CreateSession({ ...base(), carried: '1,2,11' }, Seeded(3));
  assert.deepEqual(own.words, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 'A word already in the set takes no extra place.');
  assert.deepEqual(own.missed, []);
});

test('missed words join the next group or the next session, and groups rotate', () => {
  const { CreateSession, Advance, Progress } = Session();
  const settings = { ...base(), groups: 2 };
  let state = PlayGroup(CreateSession(settings, Seeded(2)), settings, trial => trial.word !== 3);
  assert.equal(state.stage, 'groupEnd');
  assert.deepEqual(state.missed, [3]);
  state = Advance(state, { type: 'next' }, settings, Seeded(2));
  assert.deepEqual(state.words, [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 3]);
  state = PlayGroup(state, settings, trial => trial.word !== 12);
  state = Advance(state, { type: 'next' }, settings, Seeded(2));
  assert.equal(state.stage, 'done');
  const progress = Progress(state, settings);
  assert.deepEqual([progress.nextGroup, progress.carried], [2, '12']);
  const later = CreateSession({ ...base(), ...progress }, Seeded(2));
  assert.deepEqual(later.words, [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 12]);
  assert.equal(CreateSession({ ...base(), nextGroup: 3 }, Seeded(1)).words[0], 31);
});

test('actions from another stage change nothing, and the picture version can be switched on mid-run', () => {
  const { CreateSession, Advance } = Session();
  const state = CreateSession(base(), Seeded(1));
  assert.equal(Advance(state, { type: 'answer', value: 1 }, base()), state);
  assert.equal(Advance(state, { type: 'next' }, base()), state);
  assert.equal(Advance(state, { type: 'picture' }, base()).mode, 'picture');
});

test('partial and full results pass the platform contract without speed or reading scores', () => {
  const { CreateSession } = Session();
  const { BuildGameScore } = LoadModule('./score');
  const settings = base();
  const state = PlayGroup(CreateSession(settings, Seeded(4)), settings, trial => trial.kind === 0);
  const { config, score } = BuildGameScore(settings, state.rows);
  assert.deepEqual(config, { groups: 1, display: 'auto', mode: 'listen' });
  assert.ok(IsGameResult({ config, score }, 'hear-read'));
  assert.deepEqual(score.summary, { answered: 20, correct: 10, sameShown: 10, sameWrong: 0, meaningShown: 10, meaningWrong: 10,
    soundShown: 0, soundWrong: 0, shapeShown: 0, shapeWrong: 0, pictureTrials: 0, finalDisplayMs: 2000 });
  assert.equal(BuildGameScore(settings, state.rows.slice(0, 3)).score.summary.answered, 3);
  assert.throws(() => BuildGameScore(settings, []));
});

test('only a Taiwan Mandarin voice is used, a local one first', () => {
  const { PickVoice } = LoadModule('./voice');
  const voice = (lang, localService = true) => ({ lang, localService, name: lang + localService });
  assert.equal(PickVoice([voice('zh-CN'), voice('zh-HK'), voice('en-US')]), null);
  assert.equal(PickVoice([voice('zh-TW', false), voice('zh_TW')]).lang, 'zh_TW');
  assert.equal(PickVoice([voice('zh-CN'), voice('zh-TW', false)]).lang, 'zh-TW');
});

test('speech reports success, failure and cancellation, and stops when the screen is left', async () => {
  const spoken = [];
  let cancels = 0;
  globalThis.window = { speechSynthesis: { getVoices: () => [{ lang: 'zh-TW', localService: true }], speak: u => spoken.push(u), cancel: () => cancels++, addEventListener() {}, removeEventListener() {} }, addEventListener() {}, removeEventListener() {} };
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  try {
    const { Speak } = LoadModule('./voice');
    let result = Speak('書');
    assert.deepEqual([spoken[0].text, spoken[0].lang, spoken[0].voice.lang], ['書', 'zh-TW', 'zh-TW']);
    spoken[0].onend();
    assert.equal(await result, 'done');
    result = Speak('樹'); spoken[1].onerror({ error: 'synthesis-failed' });
    assert.equal(await result, 'failed');
    result = Speak('鳥'); spoken[2].onerror({ error: 'interrupted' });
    assert.equal(await result, 'cancelled');
    const before = cancels;
    LoadModule('./runtime/soundManager').DisposeAudioFeedback();
    assert.equal(cancels, before + 1);
    globalThis.window.speechSynthesis.getVoices = () => [{ lang: 'zh-CN' }];
    assert.equal(await Speak('書'), 'failed', 'No other accent stands in.');
  } finally {
    delete globalThis.window;
    delete globalThis.SpeechSynthesisUtterance;
  }
});

const languages = ['zh', 'en'];
function Render(path, name, language, props) {
  const copy = LoadModule(`./i18n/${language}`)[language];
  const module = LoadModule(path, { './i18n/useT': { useT: () => ({ lang: language, copy }) } });
  return { copy, markup: renderToStaticMarkup(createElement(module[name], props)) };
}
const stageProps = session => ({ session, settings: base(), visible: true, onAction() {}, onReplay() {}, onShow() {} });

test('the listening question shows no picture, the picture version shows one, and feedback uses words and a mark', () => {
  const { CreateSession, Advance } = Session();
  let state = CreateSession(base(), Seeded(5));
  while (state.stage === 'look') state = Advance(state, { type: state.lookOpen ? 'next' : 'show' }, base(), Seeded(5));
  for (const language of languages) {
    const listen = Render('./StageView', 'StageView', language, stageProps(state));
    assert.doesNotMatch(listen.markup, /class="picture"/);
    assert.ok(listen.markup.includes(listen.copy.listenQuestion) && /class="[^"]*answer-actions/.test(listen.markup));
    const picture = Render('./StageView', 'StageView', language, stageProps({ ...state, mode: 'picture' }));
    assert.match(picture.markup, /class="picture"/);
    assert.ok(picture.markup.includes(picture.copy.pictureQuestion));
    const wrong = Advance(state, { type: 'answer', value: Number(state.trials[0].kind !== 0) }, base());
    const feedback = Render('./StageView', 'StageView', language, stageProps(wrong));
    assert.ok(feedback.markup.includes(feedback.copy.wrong) && feedback.markup.includes('class="verdict-mark"') && feedback.markup.includes('class="picture"'));
    const hidden = Render('./StageView', 'StageView', language, { ...stageProps(state), visible: false });
    assert.ok(hidden.markup.includes(hidden.copy.hidden) && !hidden.markup.includes('class="glyph"'));
  }
});

test('the tutorial points at controls that exist in the example it shows', () => {
  const { GetTutorialSteps, tutorialSessions } = LoadModule('./rules/tutorialSteps');
  for (const language of languages) for (const mode of ['listen', 'picture']) {
    const steps = GetTutorialSteps(language, mode);
    assert.equal(steps.length, tutorialSessions.length);
    for (const [index, step] of steps.entries()) {
      const { markup } = Render('./StageView', 'StageView', language, stageProps({ ...tutorialSessions[index], mode }));
      assert.match(markup, new RegExp(`class="[^"]*\\b${step.target.slice(1)}\\b`), step.target);
      assert.ok(step.title && step.text && step.place);
    }
  }
});

test('results give both answers per word, the three distractor counts, the version and the fixed sentence', () => {
  const { CreateSession } = Session();
  const settings = base();
  const state = PlayGroup(CreateSession(settings, Seeded(6)), settings, trial => trial.word !== 1);
  const { score } = LoadModule('./score').BuildGameScore(settings, state.rows);
  for (const language of languages) {
    const summary = Render('./SessionSummary', 'SessionSummary', language, { summary: score.summary, rows: state.rows });
    assert.ok(summary.markup.includes(summary.copy.onlyThese) && summary.markup.includes(summary.copy.versionListen));
    for (const label of summary.copy.kinds) assert.ok(summary.markup.includes(label), label);
    assert.ok(summary.markup.includes('書') && summary.markup.includes(summary.copy.of(18, 20)));
    const picture = Render('./SessionSummary', 'SessionSummary', language, { summary: { ...score.summary, pictureTrials: 20 }, rows: state.rows });
    assert.ok(picture.markup.includes(picture.copy.versionPicture));
    const table = Render('./ScoreAnalysis', 'ScoreAnalysis', language, { rounds: state.rows, language, nameOf: () => ['書', '筆'] });
    assert.ok(table.markup.includes('role="img"') && table.markup.includes('<table'));
    assert.doesNotMatch(summary.markup + table.markup, /undefined|NaN/);
  }
  assert.equal(LoadModule('./i18n/zh').zh.onlyThese, '這裡只記錄這次練過的詞。');
});

test('every word has its own inline drawing without text, images or links', () => {
  const { Picture } = LoadModule('./Picture');
  const seen = new Set();
  for (const { picture } of [Words().demoWord, ...Words().words]) {
    const markup = renderToStaticMarkup(createElement(Picture, { name: picture, label: 'x' }));
    assert.match(markup, /<(path|circle|ellipse|rect)/, picture);
    assert.doesNotMatch(markup, /<text|<image|href|#[0-9a-f]{3}|style=/i, picture);
    seen.add(markup);
  }
  assert.equal(seen.size, 41);
});

function Tokens(css) {
  const read = block => Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6});/g)].map(match => [match[1], match[2]]));
  const [light, dark] = [css.match(/^:root \{[\s\S]*?\n\}/m)[0], css.match(/^:root\[data-theme="dark"\] \{[\s\S]*?\n\}/m)[0]].map(read);
  return { light, dark: { ...light, ...dark } };
}
function Contrast(first, second) {
  const [low, high] = [first, second].map(color => [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16) / 255)
    .map(value => value <= .03928 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4))
    .map(([red, green, blue]) => .2126 * red + .7152 * green + .0722 * blue).sort((a, b) => a - b);
  return (high + .05) / (low + .05);
}

test('text, controls and drawings are readable in light and dark, with large targets', () => {
  const css = readFileSync(here('./game.css'), 'utf8');
  for (const [theme, token] of Object.entries(Tokens(css))) {
    for (const [ink, paper, least] of [['text', 'background', 7], ['text', 'surface', 7], ['text-muted', 'surface', 4.5], ['text-muted', 'background', 4.5],
      ['text-on-accent', 'primary', 4.5], ['text-on-accent', 'primary-hover', 4.5], ['border-strong', 'surface', 3], ['ink', 'paper', 7], ['ink-muted', 'paper', 4.5],
      ...['red', 'honey', 'blue', 'wood', 'leaf', 'pink'].map(fill => ['ink', fill, 3])]) {
      const ratio = Contrast(token[ink], token[paper]);
      assert.ok(ratio >= least, `${theme}: ${ink} on ${paper} is ${ratio.toFixed(2)}, needs ${least}`);
    }
    for (const paper of ['background', 'surface', 'paper']) assert.notEqual(token[paper], '#ffffff');
    if (theme === 'dark') assert.ok(Contrast(token.paper, '#000000') < 2.5, 'Picture cards are dark in the dark theme.');
  }
  assert.doesNotMatch(css, /h2:focus-visible/, 'A question heading is not drawn like a field.');
  assert.match(css, /\.play-button \{[^}]*min-height: 56px;/);
  assert.match(css, /\.quiet-button \{[^}]*min-height: 48px;/);
  assert.doesNotMatch(css.split('@media (prefers-reduced-motion: no-preference)')[0], /animation:|transition:/);
});

test('one completed session reaches the container through the private port', () => {
  AssertGameResultDelivery('hear-read', readFileSync(here('./HearReadGame.tsx'), 'utf8'));
});

test('hear-read Escape pauses play, guards repeated presses and waits for saving', () => {
  AssertGameEscape('hear-read', 'HearReadGame', { nonPlay: [], controls: {
    pausedAt: { current: 0 }, focusedAfterPause: { current: false }, RequestFullscreen() {}, Present() {}, setSoundFailed() {}, session: null,
  } });
});

const Source = () => ['HearReadGame.tsx', 'StageView.tsx', 'SoundCheck.tsx', 'SessionSummary.tsx', 'ScoreAnalysis.tsx', 'Picture.tsx', 'voice.ts',
  'rules/HearReadTutorial.tsx', 'rules/tutorialSteps.ts', 'music.ts', 'scoreStatistics.ts', 'runtime/tour.ts', 'runtime/jsPsychLifecycle.ts', 'i18n/useT.tsx'].map(file => readFileSync(here('./' + file), 'utf8')).join('\n');

test('English names match the drawings', () => {
  const byChar = Object.fromEntries(Words().words.map(word => [word.char, [word.en, word.picture]]));
  assert.deepEqual(byChar['鐘'], ['clock', 'clock']);
  assert.deepEqual(byChar['筆'], ['pencil', 'pencil']);
});

test('result cards use short marks that screen readers hear in full, and the version stays short', () => {
  const { CreateSession } = Session();
  const settings = { ...base(), mode: 'picture' };
  const state = PlayGroup(CreateSession(settings, Seeded(6)), settings, trial => trial.kind === 0);
  const { score } = LoadModule('./score').BuildGameScore(settings, state.rows);
  for (const language of languages) {
    const { markup, copy } = Render('./SessionSummary', 'SessionSummary', language, { summary: score.summary, rows: state.rows });
    assert.ok(markup.includes(`<span aria-hidden="true">${copy.sameShort} ✓</span><span class="sr-only">${copy.sameResult}`));
    assert.ok(markup.includes(`<span aria-hidden="true">${copy.differentShort} ✗</span>`));
    assert.ok(markup.includes(`<dd class="version-value">${copy.versionPicture}</dd>`) && markup.includes(copy.pictureNote));
    assert.ok([...copy.versionPicture].length <= 16);
  }
  assert.equal(LoadModule('./i18n/zh').zh.versionPicture, '看圖版');
  assert.equal(LoadModule('./i18n/zh').zh.displayShort, '字顯示時間');
  assert.match(Source(), /label: copy\.displayShort/);
});

test('the two footer buttons sit side by side whenever they fit', () => {
  const css = readFileSync(here('./rules.css'), 'utf8');
  assert.doesNotMatch(css, /navigation-buttons \{ display: grid/);
  assert.match(css, /\.training-config-navigation-buttons \.btn \{ flex: 1 1 /);
});

test('no copy key or style rule is left unused', () => {
  // The save states are read as copy[saveState], and the phase class is built from the phase name.
  const source = Source() + " copy.saving copy.saved copy.error word-phase-results";
  for (const key of Object.keys(LoadModule('./i18n/zh').zh)) assert.match(source, new RegExp(`copy\\.${key}\\b|copy\\[[^\\]]*\\b${key}\\b`), `copy.${key}`);
  const css = ['game.css', 'rules.css', 'results.css'].map(file => readFileSync(here('./' + file), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\([^)]*\)|[\d]+\.\d+/g, '');
  const unused = [...new Set([...css.matchAll(/\.([a-z][a-z0-9-]*)/g)].map(match => match[1]))].filter(name => !new RegExp(`\\b${name}\\b`).test(source));
  assert.deepEqual(unused, []);
});

test('the confirmation focuses Start, or the sound test while Start is not yet allowed', () => {
  const { FocusStart } = LoadModule('./rules/HearReadTutorial', { './runtime/tour': {}, './rules/tutorialSteps': {}, './i18n/useT': {} });
  const focused = [];
  const control = name => ({ focus: () => focused.push(name) });
  const dialog = found => ({ querySelector: selector => found[selector] ?? null });
  FocusStart(dialog({ '#start:not(:disabled)': control('start'), '[data-sound-focus]': control('test') }));
  FocusStart(dialog({ '[data-sound-focus]': control('test') }));
  FocusStart(null);
  assert.deepEqual(focused, ['start', 'test']);
  const tutorial = readFileSync(here('./rules/HearReadTutorial.tsx'), 'utf8');
  assert.match(tutorial, /showModal\(\);\s*FocusStart\(dialog\.current\);/);
  assert.match(tutorial, /\[ready, canStart\]/);
  const check = readFileSync(here('./SoundCheck.tsx'), 'utf8');
  assert.match(check, /data-sound-focus/);
  assert.match(check, /\.focus\(\)/, 'The test button takes focus once the voice list has loaded.');
});

test('the clearer voice reads when a device lists novelty voices first', () => {
  const { PickVoice } = LoadModule('./voice');
  // The zh-TW voices in the order that Brave on macOS lists them.
  const listed = ['Eddy', 'Flo', 'Grandma', 'Grandpa', 'Meijia', 'Reed', 'Rocko', 'Sandy', 'Shelley']
    .map(name => ({ name: `${name} (中文（台灣）)`, lang: 'zh-TW', localService: true }));
  assert.equal(PickVoice(listed), listed[4]);
  assert.equal(PickVoice([listed[0]]), listed[0]);
  assert.equal(PickVoice([{ name: 'Tingting', lang: 'zh-CN', localService: true }]), null);
  const remote = { name: 'Cloud', lang: 'zh-TW', localService: false };
  assert.equal(PickVoice([remote, listed[4]]), listed[4]);
  assert.equal(PickVoice([listed[0], remote]), remote);
});
