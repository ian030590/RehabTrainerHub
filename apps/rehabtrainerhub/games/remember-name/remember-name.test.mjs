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

const patterns = { right: () => true, wrong: () => false, alternate: count => count % 2 === 0, lateRight: count => count % 3 === 0 };

// Plays a whole session and returns it with every person asked about, in order.
function Play(settings, answer, seed = 3) {
  const { CreateSession, Advance } = Session();
  const random = Seeded(seed);
  let state = CreateSession(settings, random);
  const asked = [];
  let fillers = 0, answered = 0, steps = 0;
  const act = action => { const next = Advance(state, action, random); assert.notEqual(next, state, `${state.stage} ${action.type}`); state = next; };
  while (state.stage !== 'done') {
    assert.ok(++steps < 2000, 'the session ends');
    if (state.stage === 'study' || state.stage === 'feedback' || state.stage === 'finalIntro') act({ type: 'next' });
    else if (state.stage === 'filler') { fillers++; asked.push(-1); act({ type: 'filler', value: 1 }); }
    else if (state.stage === 'rest') act({ type: 'skipRest' });
    else {
      asked.push(state.current);
      const right = answer(answered++);
      if (state.mode === 'self') { act({ type: 'reveal' }); act({ type: 'judge', value: Number(right) }); }
      else act({ type: 'pick', value: right ? state.people[state.current].name : -1 });
    }
  }
  return { state, asked, fillers };
}

test('the four settings, their defaults and wrong values', () => {
  const { defaultSettings, options, ValidateSettings } = Settings();
  assert.deepEqual(options, { people: [3, 4, 6, 8], mode: ['self', 'choice'], rest: ['on', 'skip'], text: ['large', 'xlarge'] });
  assert.deepEqual(defaultSettings, { people: 4, mode: 'self', rest: 'on', text: 'large' });
  assert.ok(ValidateSettings(defaultSettings) && IsGameSettings(defaultSettings));
  for (const wrong of [{ people: 5 }, { mode: 'free' }, { rest: 'x' }, { text: 'small' }]) {
    assert.equal(ValidateSettings(base(wrong)), false, JSON.stringify(wrong));
  }
});

test('twenty-four drawn faces and fictional names, none repeated', () => {
  const { faceList, zhNames, enNames } = LoadModule('./data/faces');
  assert.deepEqual([faceList.length, zhNames.length, enNames.length], [24, 24, 24]);
  for (const list of [faceList.map(face => face.svg), faceList.map(face => face.zh), faceList.map(face => face.en), zhNames, enNames, zhNames.map(name => name[0])]) {
    assert.equal(new Set(list).size, 24);
  }
  for (const face of faceList) {
    assert.doesNotMatch(face.svg, /<script|<style|<text|<image|href|\son\w+=|\sid=/i);
    for (const name of [...zhNames, ...enNames]) assert.ok(!face.zh.includes(name) && !face.en.includes(name));
  }
});

test('every round draws new pairs of faces and names', () => {
  const { CreateSession } = Session();
  const first = CreateSession(base({ people: 8 }), Seeded(1)), second = CreateSession(base({ people: 8 }), Seeded(2));
  assert.equal(new Set(first.people.map(person => person.face)).size, 8);
  assert.equal(new Set(first.people.map(person => person.name)).size, 8);
  assert.notDeepEqual(first.people, second.people);
});

test('a face only gets a name with the same tag, for every group size, and replays change the pairs', () => {
  const { faceList, zhNames, nameTags } = LoadModule('./data/faces');
  const { CreateSession } = Session();
  assert.equal(nameTags.length, zhNames.length);
  for (const tag of ['m', 'f', 'any']) {
    assert.ok(nameTags.filter(item => item === tag).length >= faceList.filter(face => face.tag === tag).length, tag);
  }
  assert.ok(faceList.every(face => ['m', 'f', 'any'].includes(face.tag)));
  for (const people of [3, 4, 6, 8]) {
    const seen = new Set();
    for (let seed = 1; seed <= 200; seed++) {
      const { people: pairs } = CreateSession(base({ people }), Seeded(seed));
      assert.equal(new Set(pairs.map(pair => pair.name)).size, people);
      for (const { face, name } of pairs) assert.equal(nameTags[name], faceList[face].tag);
      seen.add(JSON.stringify(pairs));
    }
    assert.ok(seen.size > 190, `${people}: ${seen.size}`);
  }
});

test('3, 4, 6 and 8 people always end, and nobody is asked twice in a row', () => {
  for (const mode of ['self', 'choice']) for (const people of [3, 4, 6, 8]) for (const [pattern, answer] of Object.entries(patterns)) {
    for (let seed = 1; seed <= 10; seed++) {
      const label = `${mode} ${people} ${pattern} ${seed}`;
      const { state, asked } = Play(base({ people, mode }), answer, seed);
      asked.forEach((person, index) => person >= 0 && assert.notEqual(person, asked[index - 1], `${label} at ${index}`));
      for (let person = 0; person < people; person++) {
        const rows = state.rows.filter(row => row.person === person + 1);
        assert.equal(rows.filter(row => row.phase === 1).length, 1, label);
        assert.equal(rows.filter(row => row.phase === 3).length, 1, label);
        const spaced = rows.filter(row => row.phase === 2);
        assert.ok(spaced.length >= 3 && spaced.length <= (people === 8 ? 5 : 6), `${label}: ${spaced.length}`);
        for (const row of spaced) assert.ok(row.between >= row.gap, `${label}: asked before the gap`);
      }
    }
  }
});

test('the longest round stays within a stated number of questions', () => {
  const most = { 3: 30, 4: 40, 6: 54, 8: 66 };
  for (const [people, limit] of Object.entries(most)) for (const answer of Object.values(patterns)) {
    for (let seed = 1; seed <= 100; seed++) {
      const { state, fillers } = Play(base({ people: Number(people) }), answer, seed);
      assert.ok(state.rows.length + fillers <= limit, `${people} people: ${state.rows.length + fillers}`);
    }
  }
});

test('gaps go 1, 3, 6 after each recall and back to 1 after a miss', () => {
  const right = Play(base(), patterns.right).state.rows.filter(row => row.person === 1 && row.phase === 2);
  assert.deepEqual(right.map(row => row.gap), [1, 3, 6]);
  const wrong = Play(base(), patterns.wrong).state.rows.filter(row => row.person === 1 && row.phase === 2);
  assert.deepEqual(wrong.map(row => row.gap), [1, 1, 1, 1, 1, 1]);
});

test('number questions fill a gap that nobody else can, and are not recorded', () => {
  const { state, fillers } = Play(base({ people: 3 }), patterns.right);
  assert.ok(fillers > 0);
  assert.equal(state.rows.length, 3 + 9 + 3);
});

test('the rest is a minute of number questions that can be skipped, and the choice is recorded', () => {
  const { CreateSession, Advance, restMs } = Session();
  assert.equal(restMs, 60000);
  const random = Seeded(4);
  let state = CreateSession(base({ people: 3 }), random);
  while (state.stage !== 'rest') {
    const type = { study: 'next', ask: 'reveal', filler: 'filler' }[state.stage];
    state = state.revealed ? Advance(state, { type: 'judge', value: 1 }, random) : Advance(state, { type }, random);
  }
  const waited = Advance(Advance(state, { type: 'filler', value: 0 }, random), { type: 'restOver' }, random);
  assert.equal(waited.stage, 'rest', 'The question on screen is not replaced when the minute ends.');
  const after = Advance(waited, { type: 'filler', value: 0 }, random);
  assert.deepEqual([after.stage, after.restSkipped], ['finalIntro', false]);
  assert.equal(Advance(state, { type: 'skipRest' }, random).restSkipped, true);
  const skipped = Play(base({ people: 3, rest: 'skip' }), patterns.right).state;
  assert.equal(skipped.restSkipped, true);
});

test('the last recall can be started early for the people met, and practice can be resumed', () => {
  const { CreateSession, Advance } = Session();
  const random = Seeded(5);
  let state = CreateSession(base({ people: 8 }), random);
  assert.equal(Advance(state, { type: 'toFinal' }, random), state, 'Not before two people have been met.');
  while (state.met < 2 || state.stage !== 'study') {
    state = state.stage === 'study' ? Advance(state, { type: 'next' }, random)
      : state.stage === 'filler' ? Advance(state, { type: 'filler', value: 1 }, random)
      : state.revealed ? Advance(state, { type: 'judge', value: 0 }, random) : Advance(state, { type: 'reveal' }, random);
  }
  const cut = Advance(state, { type: 'toFinal' }, random);
  assert.equal(cut.stage, 'finalIntro');
  const back = Advance(cut, { type: 'back' }, random);
  assert.deepEqual([back.stage, back.current], [state.stage, state.current]);
  const final = Advance(cut, { type: 'next' }, random);
  assert.equal(final.stage, 'final');
  assert.equal(final.order.length, state.met, 'A person on screen but not yet asked is left out.');
  assert.notEqual(final.current, cut.last);
});

test('four names to choose from come from people already met, filled with unused names', () => {
  const { CreateSession, Advance } = Session();
  const random = Seeded(6);
  let state = Advance(CreateSession(base({ mode: 'choice', people: 3 }), random), { type: 'next' }, random);
  assert.equal(new Set(state.choices).size, 4);
  assert.ok(state.choices.includes(state.people[0].name));
  assert.ok(!state.choices.includes(state.people[1].name), 'A name not yet introduced is not offered.');
});

test('choice mode holds the last answers back; a miss earlier shows the name', () => {
  const { CreateSession, Advance } = Session();
  const random = Seeded(7);
  let state = Advance(CreateSession(base({ mode: 'choice' }), random), { type: 'next' }, random);
  state = Advance(state, { type: 'pick', value: -1 }, random);
  assert.deepEqual([state.stage, state.rows.at(-1).recalled], ['feedback', 0]);
});

test('the result passes the platform contract and names nobody', () => {
  const { BuildGameScore } = LoadModule('./score');
  for (const mode of ['self', 'choice']) {
    const settings = base({ mode, people: 8 });
    const { state } = Play(settings, patterns.wrong);
    const { config, score } = BuildGameScore(settings, state);
    assert.ok(IsGameResult({ config, score }, 'remember-name'));
    assert.deepEqual([score.summary.met, score.summary.finalAsked, score.summary.finalRecalled, score.summary.selfReport], [8, 8, 0, Number(mode === 'self')]);
  }
});

const languages = ['zh', 'en'];
function Render(path, name, language, props) {
  const copy = LoadModule(`./i18n/${language}`)[language];
  const module = LoadModule(path, { './i18n/useT': { useT: () => ({ lang: language, copy }) } });
  return { copy, markup: renderToStaticMarkup(createElement(module[name], props)) };
}
const stageProps = session => ({ session, onAction() {} });

test('the question shows the face without the name until the answer is asked for', () => {
  const { CreateSession, Advance } = Session();
  for (const language of languages) {
    const { zhNames, enNames } = LoadModule('./data/faces');
    const random = Seeded(8);
    const state = Advance(CreateSession(base(), random), { type: 'next' }, random);
    const name = (language === 'en' ? enNames : zhNames)[state.people[0].name];
    const hidden = Render('./StageView', 'StageView', language, stageProps(state));
    assert.ok(hidden.markup.includes(hidden.copy.reveal) && !hidden.markup.includes(name));
    const shown = Render('./StageView', 'StageView', language, stageProps(Advance(state, { type: 'reveal' }, random)));
    assert.ok(shown.markup.includes(name) && shown.markup.includes(shown.copy.got) && shown.markup.includes(shown.copy.missed));
  }
});

test('the tutorial points at controls that exist in the example it shows', () => {
  const { GetTutorialSteps, TutorialSessions } = LoadModule('./rules/tutorialSteps');
  for (const language of languages) for (const mode of ['self', 'choice']) {
    const steps = GetTutorialSteps(language, mode), examples = TutorialSessions(mode);
    assert.equal(steps.length, examples.length);
    steps.forEach((step, index) => {
      const { markup } = Render('./StageView', 'StageView', language, stageProps(examples[index]));
      assert.match(markup, new RegExp(`class="[^"]*\\b${step.target.slice(1)}\\b`), step.target);
    });
  }
});

test('results mark self-report, keep choice apart and give no memory score', () => {
  const { BuildGameScore } = LoadModule('./score');
  for (const language of languages) for (const mode of ['self', 'choice']) {
    const settings = base({ mode, people: 3 });
    const { state } = Play(settings, patterns.alternate);
    const { summary } = BuildGameScore(settings, state).score;
    const view = Render('./SessionSummary', 'SessionSummary', language, { summary, session: state, onPeople() {} });
    assert.ok(view.markup.includes(mode === 'self' ? view.copy.selfReport : view.copy.recognition));
    assert.ok(!view.markup.includes(mode === 'self' ? view.copy.recognition : view.copy.selfReport));
    assert.ok(view.markup.includes(view.copy.onlyThese));
    assert.equal(view.markup.includes(view.copy.guessNote), mode === 'choice');
    assert.doesNotMatch(view.markup, /undefined|NaN/);
  }
  assert.equal(LoadModule('./i18n/zh').zh.onlyThese, '這裡只記錄這次學的人。');
  assert.equal(LoadModule('./i18n/zh').zh.selfReport, '本人自評');
});

test('one completed session reaches the container through the private port', () => {
  AssertGameResultDelivery('remember-name', readFileSync(here('./RememberNameGame.tsx'), 'utf8'));
});

test('Escape pauses play, guards repeated presses and waits for saving', () => {
  AssertGameEscape('remember-name', 'RememberNameGame', { nonPlay: [], controls: {
    pausedAt: { current: 0 }, focusedAfterPause: { current: false }, RequestFullscreen() {}, session: null,
  } });
});

// Plays right answers until the screen that `stop` describes.
function Until(settings, stop, seed = 9) {
  const { CreateSession, Advance } = Session();
  const random = Seeded(seed);
  let state = CreateSession(settings, random);
  while (!stop(state)) {
    state = state.stage === 'filler' ? Advance(state, { type: 'filler' }, random)
      : state.stage === 'ask' && !state.revealed ? Advance(state, { type: 'reveal' }, random)
      : state.stage === 'ask' ? Advance(state, { type: 'judge', value: 1 }, random) : Advance(state, { type: 'next' }, random);
  }
  return state;
}

test('once everyone is met the header counts who is still practising, and says rest during the break', () => {
  const { ProgressLabel } = LoadModule('./progress');
  const { zh } = LoadModule('./i18n/zh'), { en } = LoadModule('./i18n/en');
  const first = Until(base(), () => true);
  assert.equal(ProgressLabel(first, zh), '認識 1／4 位');
  const allMet = Until(base(), state => state.met === 4);
  assert.deepEqual([ProgressLabel(allMet, zh), ProgressLabel(allMet, en)], ['還在練 4 位', '4 still practising']);
  const later = Until(base(), state => state.met === 4 && state.memory.filter(memory => memory.done).length === 3);
  assert.equal(ProgressLabel(later, zh), '還在練 1 位');
  const rest = Until(base(), state => state.stage === 'rest');
  assert.deepEqual([ProgressLabel(rest, zh), ProgressLabel(rest, en)], ['休息', 'Break']);
  assert.equal(ProgressLabel({ ...rest, stage: 'finalIntro' }, zh), '');
});

test('the break offers only one way to move on', () => {
  const { Advance } = Session();
  const rest = Until(base(), state => state.stage === 'rest');
  assert.equal(Advance(rest, { type: 'toFinal' }), rest);
});

test('the dash is explained only when the results show one', () => {
  const { BuildGameScore } = LoadModule('./score');
  for (const language of languages) for (const [answer, dash] of [[patterns.right, false], [patterns.wrong, true]]) {
    const settings = base({ people: 3 });
    const { state } = Play(settings, answer);
    const { summary } = BuildGameScore(settings, state).score;
    const view = Render('./SessionSummary', 'SessionSummary', language, { summary, session: state, onPeople() {} });
    assert.equal(view.markup.includes('>–<'), dash);
    assert.equal(view.markup.includes(view.copy.dashNote), dash);
  }
});
