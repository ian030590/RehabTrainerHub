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

// Loads a game module and its relative imports the way the bundler does, with optional replacements.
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

const languages = ['zh', 'en'];
const defaults = { pictureCount: 6, featureCount: 3, hintMode: 'ask', sentence: false };
const Settings = () => LoadModule('./settings');
const Session = () => LoadModule('./session');
const Objects = () => LoadModule('./data/objects');

function Seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

// Plays a list of actions from a new session. The last item of an action may be its time in seconds.
function Play(settings, actions, seed = 3) {
  const { CreateSession, Advance } = Session();
  return actions.reduce((state, [type, value, seconds = 10]) => Advance(state, { type, value }, settings, seconds),
    CreateSession(settings, Seeded(seed)));
}
const plainPicture = featureCount => [['first', 1], ...Array(featureCount).fill(['next']), ['reveal'], ['check', 2]];

test('the four settings keep the proposed choices and defaults and reject anything else', () => {
  const { defaultSettings, options, ValidateSettings } = Settings();
  assert.deepEqual(defaultSettings, defaults);
  assert.deepEqual(options, { pictureCount: [3, 6, 9, 12], featureCount: [2, 3, 5], hintMode: ['ask', 'options'] });
  for (const [key, values] of Object.entries(options)) {
    for (const value of values) assert.ok(ValidateSettings({ ...defaults, [key]: value }));
  }
  for (const wrong of [{ pictureCount: 4 }, { pictureCount: '6' }, { featureCount: 4 }, { hintMode: 'none' }, { sentence: 1 }]) {
    assert.equal(ValidateSettings({ ...defaults, ...wrong }), false);
  }
  const { RestoreSettings } = LoadModule('./runtime/settingsMemory');
  assert.deepEqual(RestoreSettings({ featureCount: 5, extra: 1 }, defaultSettings, ValidateSettings), { ...defaults, featureCount: 5 });
  assert.ok(IsGameSettings(defaultSettings), 'The container can remember these settings.');
});

test('a session shows different pictures and never the tutorial picture', () => {
  const { CreateSession } = Session();
  const { objects, demoObject } = Objects();
  assert.equal(objects.length, 24);
  assert.deepEqual(objects.map(item => item.id), Array.from({ length: 24 }, (_, index) => index + 1));
  assert.equal(demoObject.id, 0);
  for (let seed = 1; seed <= 30; seed++) {
    const { trials, stage, index } = CreateSession({ ...defaults, pictureCount: 12 }, Seeded(seed));
    assert.equal(new Set(trials.map(trial => trial.id)).size, 12);
    assert.ok(trials.every(trial => trial.id >= 1 && trial.id <= 24));
    assert.deepEqual([stage, index], ['first', 0]);
  }
  const sides = Array.from({ length: 40 }, (_, seed) => CreateSession(defaults, Seeded(seed)).trials[0].matchFirst.kind);
  assert.ok(sides.includes(true) && sides.includes(false), 'The matching option changes sides.');
});

test('one picture goes from a first try through its features to a second try and a self check', () => {
  const { FeaturesFor } = Session();
  assert.deepEqual([2, 3, 5].map(FeaturesFor), [['kind', 'use'], ['kind', 'look', 'use'], ['kind', 'look', 'use', 'place', 'mine']]);
  const stages = [];
  const steps = plainPicture(3);
  for (let count = 0; count <= steps.length; count++) {
    const state = Play(defaults, steps.slice(0, count));
    stages.push(state.stage + (state.stage === 'feature' ? state.feature : ''));
  }
  assert.deepEqual(stages, ['first', 'feature0', 'feature1', 'feature2', 'second', 'check', 'first']);
  const state = Play(defaults, [...steps.slice(0, -1), ['check', 2, 41.5]]);
  assert.equal(state.index, 1);
  assert.deepEqual(state.rows, [{ trial: 1, card: state.trials[0].id, skipped: 0, before: 1, described: 0, hintLevel: 0,
    kind: null, look: null, use: null, place: null, after: 2, seconds: 41.5 }]);
});

test('hints open one step at a time and only the first option choice is kept', () => {
  const asked = Play(defaults, [['first', 0], ['hint']]);
  assert.deepEqual([asked.hint, asked.choice], [1, null]);
  const options = Play(defaults, [['first', 0], ['choose', 1], ['hint'], ['hint'], ['hint']]);
  assert.deepEqual([options.hint, options.choice], [2, null], 'Choices do nothing until the options are open.');
  const done = Play(defaults, [['first', 0], ['hint'], ['hint'], ['choose', 0], ['choose', 1], ['next'], ['hint'], ['next'], ['next'], ['reveal'], ['check', 1]]);
  assert.deepEqual([done.rows[0].kind, done.rows[0].look, done.rows[0].use], [0, null, null]);
  assert.deepEqual([done.rows[0].hintLevel, done.rows[0].before, done.rows[0].after], [2, 0, 1]);
  assert.deepEqual([done.hint, done.choice], [0, null], 'The next picture starts without hints.');
});

test('always-open options are not counted as hints the person asked for', () => {
  const settings = { ...defaults, hintMode: 'options', featureCount: 5 };
  const state = Play(settings, [['first', 1], ['choose', 1], ['next'], ['choose', 0], ['next'], ['next'], ['hint'], ['hint'], ['next'], ['choose', 1], ['next'], ['reveal'], ['check', 0]]);
  const [row] = state.rows;
  assert.deepEqual([row.kind, row.look, row.use, row.place], [1, 0, null, null], 'The personal question has no options.');
  assert.equal(row.hintLevel, 1);
});

test('the written description counts as help, and a skipped picture has no self check', () => {
  const [described] = Play(defaults, [['describe'], ...plainPicture(3)]).rows;
  assert.equal(described.described, 1);
  const [early] = Play(defaults, [['skip', undefined, 4]]).rows;
  assert.deepEqual([early.skipped, early.before, early.after, early.seconds], [1, null, null, 4]);
  const [later] = Play(defaults, [['first', 0], ['hint'], ['skip']]).rows;
  assert.deepEqual([later.skipped, later.before, later.hintLevel, later.after], [1, 0, 1, null]);
  const afterReveal = Play(defaults, [...plainPicture(3).slice(0, -1), ['skip']]);
  assert.deepEqual([afterReveal.stage, afterReveal.rows.length], ['check', 0], 'The name is already visible, so there is nothing left to skip.');
});

test('actions from another stage change nothing', () => {
  const { CreateSession, Advance } = Session();
  const state = CreateSession(defaults, Seeded(1));
  for (const type of ['next', 'hint', 'choose', 'reveal', 'check']) assert.equal(Advance(state, { type, value: 1 }, defaults, 1), state, type);
});

test('the optional sentence follows the self check and a rest is offered after every third picture', () => {
  const settings = { ...defaults, featureCount: 2, sentence: true };
  const picture = [...plainPicture(2), ['next']];
  assert.equal(Play(settings, plainPicture(2)).stage, 'sentence');
  assert.equal(Play(settings, picture).stage, 'first');
  const third = [...picture, ...picture, ...picture];
  assert.equal(Play(settings, third).stage, 'rest');
  const resumed = Play(settings, [...third, ['next']]);
  assert.deepEqual([resumed.stage, resumed.index], ['first', 3]);
  const last = Play({ ...settings, pictureCount: 3 }, third);
  assert.deepEqual([last.stage, last.rows.length], ['done', 3], 'The last picture goes straight to the results.');
  assert.equal(Play({ ...defaults, pictureCount: 3 }, [['skip'], ['skip'], ['skip']]).stage, 'done');
});

test('the result separates self reports from option matches and passes the platform contract', () => {
  const { BuildGameScore } = LoadModule('./score');
  const settings = { ...defaults, pictureCount: 3 };
  const withOptions = [['first', 0], ['hint'], ['hint'], ['choose', 1], ['next'], ['hint'], ['hint'], ['choose', 0], ['next'], ['next'], ['reveal'], ['check', 1]];
  const { rows } = Play(settings, [...withOptions, ['describe'], ...plainPicture(3), ['skip']]);
  const { config, score } = BuildGameScore(settings, rows);
  assert.deepEqual(score.summary, { shown: 3, finished: 2, skipped: 1, helped: 2, beforeYes: 1,
    afterYes: 1, afterUnsure: 1, afterNo: 0, optionsAnswered: 2, optionsMatched: 1 });
  assert.ok(IsGameResult({ config, score }, 'find-the-word'));
  assert.doesNotMatch(JSON.stringify(score), /accura|correct/i);
  const none = BuildGameScore(settings, Play(settings, [...plainPicture(3), ...plainPicture(3), ...plainPicture(3)]).rows);
  assert.deepEqual([none.score.summary.optionsAnswered, none.score.summary.optionsMatched], [0, null]);
  assert.throws(() => BuildGameScore(settings, rows.slice(1)), RangeError);
});

test('every picture has complete wording in both languages', () => {
  const { objects, demoObject } = Objects();
  for (const item of [demoObject, ...objects]) {
    for (const language of languages) {
      const copy = item[language];
      const at = `${item.key} ${language}`;
      assert.ok(copy.names.length && copy.names.every(name => name.trim()), at);
      for (const text of [copy.describe, copy.mine, copy.sentence]) assert.ok(text.trim().length > 3, at);
      assert.ok(copy.names.some(name => copy.sentence.toLowerCase().includes(name.toLowerCase())), `${at}: the example uses the word`);
      for (const feature of ['kind', 'look', 'use', 'place']) {
        const { hint, match, other, why } = copy[feature];
        for (const text of [hint, match, other, why]) assert.ok(text?.trim().length > 1, `${at} ${feature}`);
        assert.notEqual(match, other);
      }
      assert.doesNotMatch(JSON.stringify(copy), /\u2014/, at);
    }
  }
  for (const language of languages) {
    const names = objects.flatMap(item => item[language].names.map(name => name.toLowerCase()));
    assert.equal(new Set(names).size, names.length, 'No two pictures share a name.');
  }
});

test('nothing shown before the name gives the name away', () => {
  const { objects, demoObject } = Objects();
  const leaks = [];
  for (const item of [demoObject, ...objects]) {
    for (const language of languages) {
      const copy = item[language];
      const texts = [copy.describe, copy.mine, ...['kind', 'look', 'use', 'place'].flatMap(feature => Object.values(copy[feature]))];
      for (const name of copy.names) {
        // In English this also catches words that begin with the name, such as cupboard for cup.
        const pattern = new RegExp(language === 'en' ? `\\b${name}` : name, 'i');
        for (const text of texts) if (pattern.test(text)) leaks.push(`${item.key} ${language}: ${name} in ${text}`);
      }
    }
  }
  assert.deepEqual(leaks, []);
});

test('common Taiwan names are accepted', () => {
  const { objects } = Objects();
  const names = key => objects.find(item => item.key === key).zh.names;
  for (const [key, expected] of [['umbrella', ['雨傘', '傘']], ['bicycle', ['腳踏車', '單車', '自行車']], ['broom', ['掃把', '掃帚']]]) {
    for (const name of expected) assert.ok(names(key).includes(name), name);
  }
});

function RenderStage(language, settings, actions) {
  const state = actions.reduce((current, [type, value]) => Session().Advance(current, { type, value }, settings, 5),
    Session().CreateSession(settings, Seeded(3)));
  return RenderState(language, settings, state);
}
function RenderState(language, settings, state) {
  const copy = LoadModule(`./i18n/${language}`)[language];
  const { StageView } = LoadModule('./StageView', { './i18n/useT': { useT: () => ({ lang: language, copy }) } });
  const item = [Objects().demoObject, ...Objects().objects].find(object => object.id === state.trials[state.index].id);
  const markup = renderToStaticMarkup(createElement(StageView, { session: state, settings, onAction() {} }));
  return { markup, copy, item, words: item[language] };
}

test('the name stays covered on screen and in accessible labels until it is revealed', () => {
  for (const language of languages) {
    const settings = { ...defaults, featureCount: 5 };
    const steps = [['describe'], ['first', 0], ['hint'], ['hint'], ['choose', 0], ['next'], ['next'], ['next'], ['next'], ['next']];
    for (let count = 0; count <= steps.length; count++) {
      const { markup, words, item } = RenderStage(language, settings, steps.slice(0, count));
      for (const name of [...words.names, item.key]) {
        assert.doesNotMatch(markup, new RegExp(/[a-z]/.test(name) ? `\\b${name}` : name, 'i'), `${language} step ${count}: ${name}`);
      }
    }
    const { markup, words, copy } = RenderStage(language, settings, [...steps, ['reveal']]);
    assert.ok(markup.includes(words.names[0]));
    for (const label of [copy.yes, copy.unsure, copy.no]) assert.ok(markup.includes(`>${label}</button>`));
  }
});

test('a feature question shows a direction, then two options, then a plain explanation', () => {
  for (const language of languages) {
    const plain = RenderStage(language, defaults, [['first', 1]]);
    const { kind } = plain.words;
    assert.ok(!plain.markup.includes(kind.hint) && !plain.markup.includes('data-option'));
    const hinted = RenderStage(language, defaults, [['first', 1], ['hint']]).markup;
    assert.ok(hinted.includes(kind.hint) && !hinted.includes('data-option'));
    assert.ok(hinted.includes(plain.copy.moreHint));
    const open = RenderStage(language, defaults, [['first', 1], ['hint'], ['hint']]).markup;
    assert.equal(open.match(/data-option/g).length, 2);
    assert.ok(!open.includes(kind.why) && !open.includes(plain.copy.matchTag + '</small>'));
    for (const [value, feedback] of [[1, plain.copy.matched], [0, plain.copy.notMatched]]) {
      const answered = RenderStage(language, defaults, [['first', 1], ['hint'], ['hint'], ['choose', value]]).markup;
      assert.ok(answered.includes(feedback) && answered.includes(kind.why));
      assert.equal(answered.match(/data-option[^>]*disabled=""/g).length, 2, 'The first choice is kept.');
      assert.ok(answered.includes(plain.copy.matchTag), 'The fitting option is marked in words as well as color.');
      assert.doesNotMatch(answered, /答錯|錯誤|Wrong|Incorrect/i);
    }
  }
});

test('the options can be shown from the start, and the personal question never has any', () => {
  const settings = { ...defaults, hintMode: 'options', featureCount: 5 };
  assert.equal(RenderStage('zh', settings, [['first', 1]]).markup.match(/data-option/g).length, 2);
  const { markup, copy } = RenderStage('zh', settings, [['first', 1], ['next'], ['next'], ['next'], ['next']]);
  assert.ok(markup.includes(copy.questions.mine) && markup.includes(copy.mineAsk) && !markup.includes('data-option'));
});

test('the tutorial points at controls that exist in the example it shows', () => {
  const { GetTutorialSteps, tutorialSessions } = LoadModule('./rules/tutorialSteps');
  for (const language of languages) {
    const steps = GetTutorialSteps(language);
    assert.equal(steps.length, tutorialSessions.length);
    for (const [index, step] of steps.entries()) {
      const { markup } = RenderState(language, defaults, tutorialSessions[index]);
      assert.match(markup, new RegExp(`class="[^"]*\\b${step.target.slice(1)}\\b`), step.target);
      assert.ok(step.title && step.text && step.place);
    }
  }
});

test('results list the words seen, keep self checks apart from option matches and show missing values', () => {
  const settings = { ...defaults, pictureCount: 3 };
  const { rows } = Play(settings, [...plainPicture(3), ['first', 0], ['next'], ['next'], ['next'], ['reveal'], ['check', 0], ['skip']]);
  const { score } = LoadModule('./score').BuildGameScore(settings, rows);
  for (const language of languages) {
    const copy = LoadModule(`./i18n/${language}`)[language];
    const { SessionSummary } = LoadModule('./SessionSummary', { './i18n/useT': { useT: () => ({ lang: language, copy }) } });
    const markup = renderToStaticMarkup(createElement(SessionSummary, { summary: score.summary, rows }));
    assert.ok(markup.includes(`<dd>${copy.of(2, 3)}</dd>`) && markup.includes(`<dd>${copy.missing}</dd>`));
    assert.ok(markup.includes(copy.selfAfterValue(1, 0, 1)) && markup.includes(copy.selfHelp));
    for (const row of rows) assert.ok(markup.includes(Objects().objects[row.card - 1][language].names[0]));
    assert.ok(markup.includes(copy.cardSkipped));
    assert.doesNotMatch(markup, /正確|答對|accura|correct/i);
    const { ScoreAnalysis } = LoadModule('./ScoreAnalysis');
    const table = renderToStaticMarkup(createElement(ScoreAnalysis, { rounds: rows, language, nameOf: card => `card ${card}` }));
    assert.ok(table.includes(`card ${rows[0].card}`) && table.includes('role="img"'));
    assert.doesNotMatch(table, /undefined|NaN|答對|Correct/);
  }
});

test('every picture is original inline drawing without text, images or links', () => {
  const { Picture } = LoadModule('./Picture');
  const seen = new Set();
  for (const { key } of [Objects().demoObject, ...Objects().objects]) {
    const markup = renderToStaticMarkup(createElement(Picture, { name: key, label: 'x' }));
    assert.match(markup, /<(path|circle|ellipse)/, key);
    assert.doesNotMatch(markup, /<text|<image|href|#[0-9a-f]{3}|style=/i, key);
    seen.add(markup);
  }
  assert.equal(seen.size, 25);
});

function Tokens(css) {
  const read = block => Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6});/g)].map(match => [match[1], match[2]]));
  const [light, dark] = [css.match(/^:root \{[\s\S]*?\n\}/m)[0], css.match(/prefers-color-scheme: dark\) \{\s*:root \{[\s\S]*?\n  \}/)[0]].map(read);
  return { light, dark: { ...light, ...dark } };
}
function Contrast(first, second) {
  const [low, high] = [first, second].map(color => [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16) / 255)
    .map(value => value <= .03928 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4))
    .map(([red, green, blue]) => .2126 * red + .7152 * green + .0722 * blue).sort((a, b) => a - b);
  return (high + .05) / (low + .05);
}

test('text, controls and picture outlines are readable in light and dark', () => {
  const css = readFileSync(here('./game.css'), 'utf8');
  for (const [theme, token] of Object.entries(Tokens(css))) {
    for (const [ink, paper, least] of [['text', 'background', 7], ['text', 'surface', 7], ['heading', 'surface', 7], ['text-muted', 'surface', 4.5],
      ['text-muted', 'background', 4.5], ['text-on-accent', 'primary', 4.5], ['text-on-accent', 'primary-hover', 4.5], ['error', 'surface', 4.5],
      ['primary', 'background', 3], ['border-strong', 'surface', 3], ['border-strong', 'background', 3], ['ink', 'paper', 7],
      ...['red', 'honey', 'blue', 'wood', 'leaf'].map(fill => ['ink', fill, 3])]) {
      assert.ok(token[ink] && token[paper], `${theme} defines ${ink} and ${paper}`);
      const ratio = Contrast(token[ink], token[paper]);
      assert.ok(ratio >= least, `${theme}: ${ink} on ${paper} is ${ratio.toFixed(2)}, needs ${least}`);
    }
    for (const paper of ['background', 'surface', 'paper']) assert.notEqual(token[paper], '#ffffff', `${theme} ${paper} is not pure white`);
  }
});

test('main play controls are at least 56 px tall, others 48 px, and motion follows the device setting', () => {
  const css = readFileSync(here('./game.css'), 'utf8');
  assert.match(css, /\.play-button \{[^}]*min-height: 56px;/);
  assert.match(css, /\.quiet-button \{[^}]*min-height: 48px;/);
  assert.doesNotMatch(css.split('@media (prefers-reduced-motion: no-preference)')[0], /animation:|transition:/);
});

test('one completed session reaches the container through the private port', () => {
  AssertGameResultDelivery('find-the-word', readFileSync(here('./FindTheWordGame.tsx'), 'utf8'));
});

test('find-the-word Escape pauses play, guards repeated presses and waits for saving', () => {
  AssertGameEscape('find-the-word', 'FindTheWordGame', { nonPlay: [], controls: {
    startedAt: { current: 0 }, pausedAt: { current: 0 }, focusedAfterPause: { current: false }, RequestFullscreen() {},
  } });
});

test('the details average real quantities only and count pictures for each hint level', () => {
  const { ScoreAnalysis } = LoadModule('./ScoreAnalysis');
  const row = { trial: 1, card: 1, skipped: 0, before: 1, described: 0, hintLevel: 0, kind: 1, look: null, use: 1, place: null, after: 2, seconds: 30 };
  for (const [language, labels] of [['zh', ['沒看提示', '看了方向', '看了兩個選項']], ['en', ['No hint', 'A nudge', 'Two choices']]]) {
    const markup = renderToStaticMarkup(createElement(ScoreAnalysis, { language, rounds: [row, { ...row, hintLevel: 2 }, { ...row, hintLevel: 2, kind: null, use: null }] }));
    assert.doesNotMatch(markup, /<option value="(?:hintLevel|after)"/, 'Labels with a number are not averaged.');
    assert.match(markup, /<option value="seconds" selected/);
    assert.match(markup, /<option value="matched"/);
    assert.deepEqual(labels.map(label => markup.match(new RegExp(`<dt>${label}</dt><dd>(\\d+)`))?.[1]), ['1', '0', '2']);
  }
});
