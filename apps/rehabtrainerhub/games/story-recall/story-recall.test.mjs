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
function LoadModule(path, overrides = {}, cache = new Map()) {
  const file = ['.ts', '.tsx'].map(extension => here(path.replace(/\.js$/, '') + extension)).find(url => existsSync(url));
  assert.ok(file, `missing game module: ${path}`);
  if (cache.has(file.href)) return cache.get(file.href);
  const compiled = { exports: {} };
  cache.set(file.href, compiled.exports);
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), { fileName: file.pathname,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } });
  const root = here('./').pathname;
  new Function('module', 'exports', 'require', outputText)(compiled, compiled.exports, name => {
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
const base = extra => ({ ...Settings().defaultSettings, ...extra });

// Made-up material, so the rules are tested apart from the real stories.
const Word = id => ({ text: `w${id}x`, category: `kind ${id}`, picture: `picture ${id}` });
const material = {
  stories: Array.from({ length: 12 }, (_, s) => ({ id: `story-${s}`, title: `title ${s}`,
    sentences: Array.from({ length: 6 }, (_, i) => {
      const words = [Word(s * 12 + i * 2), Word(s * 12 + i * 2 + 1)];
      return { text: `The ${words[0].text} met the ${words[1].text}.`, words };
    }) })),
  lists: Array.from({ length: 12 }, (_, l) => ({ id: `list-${l}`, opening: `opening ${l}`, words: Array.from({ length: 12 }, (_, i) => Word(1000 + l * 12 + i)) })),
};
const counts = [6, 8, 10, 12];
const Create = (extra = {}, seed = 3) => Session().CreateSession(base(extra), material, Seeded(seed));

function Act(state, action, random = Seeded(1)) {
  const next = Session().Advance(state, action, random);
  assert.notEqual(next, state, `${state.stage} ${action.type}`);
  return next;
}
// Plays to the end; `knows` decides each word, `hints` how many hints are opened first.
function Play(settings, knows, hints = 0, seed = 3) {
  let state = Create(settings, seed);
  let steps = 0;
  while (state.stage !== 'done') {
    assert.ok(++steps < 500, 'the session ends');
    if (state.stage === 'study' || state.stage === 'finalIntro') state = Act(state, { type: 'next' });
    else if (state.stage === 'rest') state = Act(state, { type: 'skipRest' });
    else if (state.stage === 'final') state = Act(state, { type: 'reveal' });
    else if (state.stage === 'pick') {
      state.grid.forEach((word, index) => { if (state.words.some(item => item.text === word) && knows(state.words.findIndex(item => item.text === word))) state = Act(state, { type: 'toggle', value: index }); });
      state = Act(state, { type: 'submit' });
    } else if (state.revealed) state = Act(state, { type: 'judge', value: Number(knows(state.index)) });
    else {
      for (let i = 0; state.stage === 'recall' && i < hints && Session().Advance(state, { type: 'hint' }) !== state; i++) state = Act(state, { type: 'hint' });
      state = Act(state, { type: 'reveal' });
    }
  }
  return state;
}

test('the five settings, their defaults and wrong values', () => {
  const { defaultSettings, options, ValidateSettings } = Settings();
  assert.deepEqual(options, { words: [6, 8, 10, 12], way: ['story', 'own'], answer: ['self', 'grid'], rest: ['on', 'skip'], text: ['large', 'xlarge'] });
  assert.deepEqual(defaultSettings, { words: 8, way: 'story', answer: 'self', rest: 'on', text: 'large', seenZh: '-', seenEn: '-', listsZh: '-', listsEn: '-' });
  assert.ok(ValidateSettings(defaultSettings) && IsGameSettings(defaultSettings));
  for (const wrong of [{ words: 7 }, { way: 'x' }, { answer: 'x' }, { rest: 'x' }, { text: 'small' }, { seenZh: '' }, { listsEn: 'a,b' }]) {
    assert.equal(ValidateSettings(base(wrong)), false, JSON.stringify(wrong));
  }
});

test('every word count, way and answer style reaches the end, with all or nothing recalled', () => {
  for (const words of counts) for (const way of ['story', 'own']) for (const answer of ['self', 'grid']) for (const all of [true, false]) {
    const state = Play({ words, way, answer }, () => all);
    assert.equal(state.words.length, words);
    assert.equal(state.rows.length, words * 2, `${words} ${way} ${answer}`);
    assert.ok(state.rows.every(row => row.recalled === Number(all) && row.choice === Number(answer === 'grid')));
  }
});

test('a story round takes the first sentences; an own-story round takes the first words of a list', () => {
  for (const words of counts) {
    const story = Create({ words });
    assert.equal(story.sentences.length, words / 2);
    assert.deepEqual(story.words, story.sentences.flatMap(item => item.words));
    const own = Create({ words, way: 'own' });
    assert.equal(own.sentences.length, 0);
    assert.equal(own.words.length, words);
    assert.match(own.opening, /^opening/);
  }
});

test('the grid mixes the targets with as many other words, none repeated', () => {
  for (const words of counts) for (const way of ['story', 'own']) {
    const state = Create({ words, way, answer: 'grid' });
    assert.equal(new Set(state.grid).size, words * 2);
    for (const word of state.words) assert.ok(state.grid.includes(word.text));
  }
});

test('no grid word contains a target or sits inside one', () => {
  // Every list word here sits inside a story word, as "stool" sits inside "footstool".
  const nested = { ...material, stories: material.stories.map(story => ({ ...story, sentences: story.sentences.map(sentence => ({
    ...sentence, words: sentence.words.map(word => ({ ...word, text: `foot${word.text}` })) })) })),
    lists: [{ id: 'x', opening: 'o', words: material.stories.flatMap(story => story.sentences.flatMap(sentence => sentence.words)) }] };
  for (let seed = 1; seed <= 20; seed++) {
    const state = Session().CreateSession(base({ answer: 'grid', words: 12 }), nested, Seeded(seed));
    const targets = state.words.map(word => word.text);
    for (const other of state.grid.filter(text => !targets.includes(text))) {
      assert.ok(targets.every(target => !target.includes(other) && !other.includes(target)), other);
    }
  }
});

test('hints open one level at a time and the level is recorded; an own story has only the category hint', () => {
  let state = Act(Create(), { type: 'next' });
  assert.equal(state.stage, 'recall');
  state = Act(state, { type: 'hint' });
  assert.equal(state.hints, 1);
  state = Act(state, { type: 'hint' });
  assert.equal(state.hints, 2);
  assert.equal(Session().Advance(state, { type: 'hint' }), state);
  state = Act(Act(state, { type: 'reveal' }), { type: 'judge', value: 1 });
  assert.deepEqual([state.rows[0].hints, state.index, state.hints, state.revealed], [2, 1, 0, false]);
  const own = Act(Act(Create({ way: 'own' }), { type: 'next' }), { type: 'hint' });
  assert.equal(own.hints, 2);
  assert.equal(Session().Advance(own, { type: 'hint' }), own);
});

test('an action that does not belong to the stage changes nothing, so a second press is ignored', () => {
  const { Advance } = Session();
  let state = Create();
  for (const type of ['reveal', 'judge', 'hint', 'submit', 'toggle']) assert.equal(Advance(state, { type, value: 0 }), state, type);
  state = Act(state, { type: 'next' });
  assert.equal(Advance(state, { type: 'judge', value: 1 }), state, 'no judging before the answer is shown');
});

test('the rest is a minute of odd or even that can be skipped, and either choice is recorded', () => {
  assert.equal(Session().restMs, 60000);
  let state = Create({ words: 6 });
  state = Act(state, { type: 'next' });
  while (state.stage === 'recall') state = Act(Act(state, { type: 'reveal' }), { type: 'judge', value: 1 });
  assert.equal(state.stage, 'rest');
  const waited = Act(Act(state, { type: 'filler' }), { type: 'restOver' });
  assert.equal(waited.stage, 'rest', 'the number on screen stays when the minute ends');
  assert.deepEqual([Act(waited, { type: 'filler' }).stage, Act(waited, { type: 'filler' }).restSkipped], ['finalIntro', false]);
  assert.equal(Act(state, { type: 'skipRest' }).restSkipped, true);
  assert.equal(Play({ rest: 'skip' }, () => true).restSkipped, true);
});

test('a used story or list goes to the back, in each language on its own', () => {
  const { Pick } = LoadModule('./order');
  let seen = '-';
  const first = [];
  for (let i = 0; i < 12; i++) { const picked = Pick(seen, 12, Seeded(i + 1)); first.push(picked.index); seen = picked.seen; }
  assert.equal(new Set(first).size, 12, 'all twelve before any repeat');
  assert.ok(seen.length <= 80);
  assert.equal(Pick(seen, 12, Seeded(9)).index, first[0], 'then the one used longest ago');
  assert.equal(Pick('99,-3', 12, Seeded(2)).index >= 0, true, 'junk is ignored');
});

test('the result passes the platform contract and counts first recall by hint level', () => {
  const { BuildGameScore } = LoadModule('./score');
  const settings = base({ words: 6 });
  const state = Play(settings, i => i % 2 === 0, 1);
  const { config, score } = BuildGameScore(settings, state);
  assert.ok(IsGameResult({ config, score }, 'story-recall'));
  assert.deepEqual(score.summary, { words: 6, selfReport: 1, ownStory: 0, firstFree: 0, firstSentence: 3, firstCategory: 0, firstWrong: null, finalRecalled: 3, finalWrong: null, restSkipped: 1, fillers: 0 });
  const grid = base({ words: 6, answer: 'grid' });
  const summary = BuildGameScore(grid, Play(grid, () => true)).score.summary;
  assert.deepEqual([summary.selfReport, summary.firstFree, summary.firstSentence, summary.firstWrong, summary.finalWrong], [0, 6, null, 0, 0]);
  assert.ok(!('seenZh' in config));
});

test('one completed session reaches the container through the private port', () => {
  AssertGameResultDelivery('story-recall', readFileSync(here('./StoryRecallGame.tsx'), 'utf8'));
});

test('Escape pauses play, guards repeated presses and waits for saving', () => {
  AssertGameEscape('story-recall', 'StoryRecallGame', { nonPlay: [], controls: {
    pausedAt: { current: 0 }, focusedAfterPause: { current: false }, RequestFullscreen() {}, session: null,
  } });
});

const languages = ['zh', 'en'];
function Render(path, name, language, props) {
  const copy = LoadModule(`./i18n/${language}`)[language];
  const module = LoadModule(path, { './i18n/useT': { useT: () => ({ lang: language, copy }) } });
  return { copy, markup: renderToStaticMarkup(createElement(module[name], props)) };
}
const View = (session, language) => Render('./StageView', 'StageView', language, { session, onAction() {} });

test('the story shows the targets marked, and they are gone while recalling', () => {
  for (const language of languages) {
    const study = Create();
    const shown = View(study, language);
    for (const word of study.words) assert.ok(shown.markup.includes(`<strong class="target">${word.text}</strong>`));
    const recall = Act(study, { type: 'next' });
    assert.ok(study.words.every(word => !View(recall, language).markup.includes(word.text)));
    const first = View(Act(recall, { type: 'hint' }), language);
    assert.ok(first.markup.includes('class="blank asked"') && study.words.every(word => !first.markup.includes(word.text)));
    const second = View(Act(Act(recall, { type: 'hint' }), { type: 'hint' }), language);
    assert.ok(second.markup.includes(study.words[0].category));
    const answer = View(Act(recall, { type: 'reveal' }), language);
    assert.ok(answer.markup.includes(study.words[0].text) && answer.markup.includes(answer.copy.got) && answer.markup.includes(answer.copy.missed));
  }
});

test('the tour points at controls that exist in the example it shows', () => {
  const { GetTutorialSteps, TutorialSessions } = LoadModule('./rules/tutorialSteps');
  assert.doesNotMatch(readFileSync(here('rules/tutorialSteps.ts'), 'utf8'), /\bsledge\b/i, 'the English copy uses American spelling');
  for (const language of languages) for (const way of ['story', 'own']) for (const answer of ['self', 'grid']) {
    const settings = base({ way, answer });
    const steps = GetTutorialSteps(language, settings), examples = TutorialSessions(settings, language);
    assert.equal(steps.length, examples.length);
    steps.forEach((step, index) => assert.match(View(examples[index], language).markup, new RegExp(`class="[^"]*\\b${step.target.slice(1)}\\b`), `${way} ${answer} ${step.target}`));
  }
});

test('results mark self-report, keep the grid apart and give no memory score', () => {
  const { BuildGameScore } = LoadModule('./score');
  for (const language of languages) for (const answer of ['self', 'grid']) {
    const settings = base({ words: 6, answer });
    const state = Play(settings, i => i % 2 === 0);
    const { summary } = BuildGameScore(settings, state).score;
    const view = Render('./SessionSummary', 'SessionSummary', language, { summary, session: state, onWords() {} });
    assert.ok(view.markup.includes(answer === 'self' ? view.copy.selfReport : view.copy.recognition));
    assert.ok(!view.markup.includes(answer === 'self' ? view.copy.recognition : view.copy.selfReport));
    assert.ok(view.markup.includes(view.copy.onlyThese));
    assert.doesNotMatch(view.markup, /undefined|NaN/);
    for (const word of state.words) assert.ok(view.markup.includes(word.text));
  }
});

test('the settings screen says you may stop and that this is not a memory test', () => {
  assert.equal(LoadModule('./i18n/zh').zh.stopNote, '想停隨時可以停，累了就休息。這不是記憶檢查。');
  assert.equal(LoadModule('./i18n/en').en.stopNote, 'Stop whenever you like and rest if you are tired. This is not a memory test.');
  assert.match(readFileSync(here('./StoryRecallGame.tsx'), 'utf8'), /\{copy\.settingsHelp\}<\/p><p>\{copy\.stopNote\}<\/p>/);
});

const Results = (answer, language, hints = 0, knows = i => i % 2 === 0) => {
  const settings = base({ words: 6, answer });
  const state = Play(settings, knows, hints);
  const { score } = LoadModule('./score').BuildGameScore(settings, state);
  return {
    summary: Render('./SessionSummary', 'SessionSummary', language, { summary: score.summary, session: state, onWords() {} }),
    analysis: Render('./ScoreAnalysis', 'ScoreAnalysis', language, { rounds: score.rounds, language, answer }),
  };
};

test('a grid round speaks of picking, never of recalling, and has no hint metric or column', () => {
  for (const language of languages) {
    const { summary, analysis } = Results('grid', language);
    const words = language === 'en' ? ['Picked', 'Not picked'] : ['挑到', '沒挑到'];
    for (const view of [summary, analysis]) {
      for (const word of words) assert.ok(view.markup.includes(word), word);
      assert.doesNotMatch(view.markup, language === 'en' ? /Had it|Missed|Recalled|Hint/ : /想到|提示/);
    }
    const self = Results('self', language).analysis.markup;
    assert.match(self, language === 'en' ? /Hint level/ : /看了幾層提示/);
  }
});

test('the hint metric counts the first recall only, so the last one is not reported as missing', () => {
  const { MetricRows } = LoadModule('./scoreStatistics');
  const rows = [{ phase: 1, hints: 1 }, { phase: 2, hints: null }, { phase: 1, hints: 0 }];
  assert.deepEqual(MetricRows(rows, 'hints'), [rows[0], rows[2]]);
  assert.equal(MetricRows(rows, 'recalled'), rows);
});

test('a word recalled after a hint says so in the list', () => {
  for (const language of languages) {
    const label = language === 'en' ? 'After a hint' : '看提示後想到';
    assert.ok(Results('self', language, 1, () => true).summary.markup.includes(label));
    assert.ok(!Results('self', language, 0, () => true).summary.markup.includes(label));
    assert.ok(!Results('self', language, 1, () => false).summary.markup.includes(label));
  }
});

test('the tour uses its own example, which is in none of the stories or word sets', () => {
  const { TutorialSessions } = LoadModule('./rules/tutorialSteps');
  const { stories } = LoadModule('./data/stories');
  const { wordLists } = LoadModule('./data/lists');
  for (const [language, key] of [['zh', 'zh-TW'], ['en', 'en']]) for (const way of ['story', 'own']) {
    const example = TutorialSessions(base({ way, answer: 'grid' }), language)[0];
    const sentences = new Set(stories[key].flatMap(story => story.sentences.map(sentence => sentence.text)));
    const real = new Set([...stories[key].flatMap(story => story.sentences.flatMap(sentence => sentence.words)),
      ...wordLists[key].flatMap(list => list.words)].map(word => word.text));
    assert.equal(example.words.length, 6);
    assert.equal(new Set(example.grid).size, 12);
    assert.equal(example.sentences.length, way === 'story' ? 3 : 0);
    for (const sentence of example.sentences) assert.ok(!sentences.has(sentence.text));
    for (const word of example.grid) assert.ok(!real.has(word), word);
  }
});
