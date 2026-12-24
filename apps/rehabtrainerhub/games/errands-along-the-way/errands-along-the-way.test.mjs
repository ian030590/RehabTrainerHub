import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AssertGameEscape, AssertGameResultDelivery } from '../../../../scripts/game-result-contract.mjs';
import { IsGameResult, IsGameSettings } from '../../../../packages/ui/src/selfContainedGame.js';

const { createElement } = React;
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
    if (!name.startsWith('.')) return overrides[name] ?? require(name);
    const relative = './' + new URL(name, file).pathname.slice(root.length);
    return overrides[relative] ?? LoadModule(relative, overrides, cache);
  });
  cache.set(file.href, compiled.exports);
  return compiled.exports;
}

const languages = ['zh', 'en'];
const defaults = { errandCount: 3, sceneCount: 10, lookAgain: false };
const everySetting = [2, 3, 4].flatMap(errandCount => [10, 12].map(sceneCount => ({ ...defaults, errandCount, sceneCount })));
const Session = () => LoadModule('./session');
const Day = () => LoadModule('./data/day');
const PlaceOf = errand => Day().errands.find(item => item.id === errand).place;

function Seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const Create = (settings = defaults, seed = 3) => Session().CreateSession(settings, Seeded(seed));
const Run = (state, actions, settings = defaults) =>
  actions.reduce((current, [type, value]) => Session().Advance(current, { type, value }, settings), state);

// Learns every errand and answers the place check without a miss.
function ToDay(state, settings = defaults) {
  let current = Run(state, state.errands.map(() => ['next']), settings);
  while (current.stage === 'match') current = Run(current, [['match', current.queue[0]]], settings);
  return Run(current, [['start']], settings);
}
// Walks the day. `plan` maps a scene number (from 0) to the actions taken there before moving on.
function Walk(state, plan = {}, settings = defaults, until = state.scenes.length) {
  let current = state;
  while (current.index < until && current.stage !== 'done') {
    current = Run(current, [...(plan[current.index] ?? []), ['choose', 0], ['next']], settings);
  }
  return current;
}
const pick = errand => [['open'], ['pick', errand]];
const CueScenes = state => state.errands.map(errand => state.scenes.indexOf(PlaceOf(errand)));

test('the settings keep their choices and defaults and reject anything else', () => {
  const { defaultSettings, options, ValidateSettings } = LoadModule('./settings');
  assert.deepEqual(defaultSettings, defaults);
  assert.deepEqual(options, { errandCount: [2, 3, 4], sceneCount: [10, 12] });
  for (const settings of everySetting) assert.ok(ValidateSettings(settings));
  for (const wrong of [{ errandCount: 5 }, { errandCount: '3' }, { sceneCount: 8 }, { lookAgain: 1 }]) {
    assert.equal(ValidateSettings({ ...defaults, ...wrong }), false);
  }
  const { RestoreSettings } = LoadModule('./runtime/settingsMemory');
  assert.deepEqual(RestoreSettings({ sceneCount: 12, extra: 1 }, defaultSettings, ValidateSettings), { ...defaults, sceneCount: 12 });
  assert.ok(IsGameSettings(defaultSettings), 'The container can remember these settings.');
});

test('every day meets each errand place once, apart from each other and never first or last', () => {
  const { places } = Day();
  for (const settings of everySetting) {
    const arrangements = new Set();
    for (let seed = 1; seed <= 60; seed++) {
      const state = Create(settings, seed);
      assert.equal(state.errands.length, settings.errandCount);
      assert.equal(state.scenes.length, settings.sceneCount);
      assert.equal(new Set(state.scenes).size, state.scenes.length, 'No place is visited twice.');
      assert.deepEqual([state.scenes[0], state.scenes.at(-1)], [places[0].id, places.at(-1).id], 'Breakfast opens the day and the living room closes it.');
      const cues = CueScenes(state).sort((a, b) => a - b);
      assert.equal(new Set(cues).size, settings.errandCount);
      assert.ok(cues[0] >= 1 && cues.at(-1) <= settings.sceneCount - 2, `${cues}`);
      assert.ok(cues.every((cue, index) => !index || cue - cues[index - 1] >= 2), `${cues}`);
      arrangements.add(cues.join());
    }
    assert.ok(arrangements.size >= 4, `${JSON.stringify(settings)} has ${arrangements.size} arrangements`);
  }
});

test('the list mixes the errands with four that were never asked for, including the other errand of each place', () => {
  const { errands } = Day();
  for (const settings of everySetting) {
    for (let seed = 1; seed <= 30; seed++) {
      const { errands: today, list } = Create(settings, seed);
      assert.equal(list.length, settings.errandCount + 4);
      assert.equal(new Set(list).size, list.length);
      for (const errand of today) {
        assert.ok(list.includes(errand));
        const twin = errands.find(item => item.place === PlaceOf(errand) && item.id !== errand);
        assert.ok(list.includes(twin.id), 'The place alone does not give the answer away.');
      }
    }
  }
  const spots = new Set(Array.from({ length: 40 }, (_, seed) => { const state = Create(defaults, seed); return state.list.indexOf(state.errands[0]); }));
  assert.ok(spots.size > 3, 'The errands move around in the list.');
});

test('errands are learned one at a time, with a way back, and then checked place by place', () => {
  const state = Create();
  assert.deepEqual([state.stage, state.index], ['learn', 0]);
  const second = Run(state, [['next']]);
  assert.deepEqual([second.stage, second.index], ['learn', 1]);
  assert.equal(Run(second, [['back']]).index, 0);
  assert.equal(Run(state, [['back']]), state);
  const check = Run(state, [['next'], ['next'], ['next']]);
  assert.equal(check.stage, 'match');
  assert.deepEqual([...check.queue].sort(), [...state.errands].sort());
  const ready = Run(check, check.queue.map(errand => ['match', errand]));
  assert.deepEqual([ready.stage, ready.relearned], ['ready', 0]);
  assert.deepEqual([Run(ready, [['start']]).stage, Run(ready, [['start']]).index], ['scene', 0]);
});

test('a miss in the check shows the pair again and asks once more later, but never without end', () => {
  const check = Run(Create(), [['next'], ['next'], ['next']]);
  const [first, second, third] = check.queue;
  const missed = Run(check, [['match', second]]);
  assert.deepEqual([missed.stage, missed.missed, missed.queue[0], missed.relearned], ['match', true, first, 1]);
  assert.equal(Run(missed, [['match', first]]), missed, 'The pair is read before the next question.');
  const later = Run(missed, [['next']]);
  assert.deepEqual([later.missed, later.queue], [false, [second, third, first]]);
  const end = Run(later, [['match', second], ['match', third], ['match', third], ['next']]);
  assert.deepEqual([end.stage, end.relearned], ['ready', 2]);
});

test('a scene asks for one everyday choice, which can be changed and never changes the day', () => {
  const day = ToDay(Create());
  const waiting = Run(day, [['next']]);
  assert.deepEqual([waiting.index, waiting.nudge], [0, true], 'The scene stays until something is chosen.');
  const chosen = Run(waiting, [['choose', 2], ['choose', 1]]);
  assert.deepEqual([chosen.nudge, chosen.visits[0].choice], [false, 1]);
  const next = Run(chosen, [['next']]);
  assert.deepEqual([next.stage, next.index, next.nudge], ['scene', 1, false]);
  const days = [0, 1, 2].map(choice => Run(day, day.scenes.flatMap(() => [['choose', choice], ['next']])));
  for (const other of days) {
    assert.equal(other.stage, 'done');
    assert.deepEqual(other.scenes, day.scenes);
    assert.equal(other.visits.length, day.scenes.length);
  }
});

test('the list takes one errand per place, which can be swapped or taken back before moving on', () => {
  const day = ToDay(Create());
  const [first, second] = day.list;
  const opened = Run(day, [['open']]);
  assert.deepEqual([opened.stage, opened.visits[0].opened, opened.visits[0].picked], ['list', 1, null]);
  assert.deepEqual([Run(opened, [['close']]).stage, Run(opened, [['close']]).visits[0].picked], ['scene', null]);
  assert.equal(Run(opened, [['next']]), opened, 'The list is closed before moving on.');
  assert.equal(Run(opened, [['pick', 99]]), opened);
  const picked = Run(opened, [['pick', first]]);
  assert.deepEqual([picked.stage, picked.visits[0].picked], ['scene', first]);
  assert.equal(Run(picked, pick(second)).visits[0].picked, second);
  assert.equal(Run(picked, [['open'], ['clear']]).visits[0].picked, null);
  assert.equal(Run(picked, [['open'], ['close']]).visits[0].picked, first);
  assert.equal(Run(picked, pick(second)).visits[0].opened, 2);
});

test('each errand ends at the right place, early, late, swapped for another or missed', () => {
  const { Rows } = Session();
  const day = ToDay(Create());
  const [errand] = day.errands;
  const cue = day.scenes.indexOf(PlaceOf(errand));
  const other = day.list.find(item => !day.errands.includes(item));
  const row = plan => Rows(Walk(day, plan))[0];
  assert.deepEqual(row({ [cue]: pick(errand) }), { trial: 1, errand, place: PlaceOf(errand), scene: cue + 1, outcome: 3, pickedAt: cue + 1, instead: null, opened: 1 });
  const early = row({ [cue - 1]: pick(errand) });
  assert.deepEqual([early.outcome, early.pickedAt], [2, cue]);
  const late = row({ [cue + 1]: pick(errand) });
  assert.deepEqual([late.outcome, late.pickedAt], [2, cue + 2]);
  const swapped = row({ [cue]: pick(other) });
  assert.deepEqual([swapped.outcome, swapped.pickedAt, swapped.instead], [1, null, other]);
  const missed = row({});
  assert.deepEqual([missed.outcome, missed.pickedAt, missed.opened], [0, null, 0]);
  const both = row({ [cue - 1]: pick(errand), [cue]: pick(errand) });
  assert.deepEqual([both.outcome, both.pickedAt], [3, cue + 1], 'An early pick stays in the list and can still be done at the right place.');
});

test('opening the list at every place is reported next to the errands picked at the right place', () => {
  const { BuildGameScore } = LoadModule('./score');
  const day = ToDay(Create());
  const cues = CueScenes(day);
  const plan = Object.fromEntries(day.scenes.map((place, index) => {
    const errand = day.errands.find(item => PlaceOf(item) === place);
    return [index, errand ? pick(errand) : [['open'], ['close']]];
  }));
  const always = BuildGameScore(defaults, Walk(day, plan));
  assert.deepEqual(always.score.summary, { errands: 3, rightPlace: 3, earlyOrLate: 0, swapped: 0, missed: 0,
    scenes: 10, otherScenes: 7, otherOpened: 7, otherPicks: 0, looked: 0, relearned: 0 });
  assert.ok(IsGameResult({ config: always.config, score: always.score }, 'errands-along-the-way'));
  const stray = BuildGameScore(defaults, Walk(day, { [cues[0]]: pick(day.list.find(item => !day.errands.includes(item))), 0: pick(day.errands[1]) }));
  assert.deepEqual([stray.score.summary.swapped, stray.score.summary.earlyOrLate, stray.score.summary.missed, stray.score.summary.otherPicks, stray.score.summary.otherOpened], [1, 1, 1, 1, 1]);
  assert.doesNotMatch(JSON.stringify([always, stray]), /remember|recall|second|accura/i, 'Nothing is recorded as remembering or speed.');
  assert.throws(() => BuildGameScore(defaults, Walk(day, {}, defaults, 4)), RangeError);
});

test('the errands can be looked at again only when that setting is on, and each look is counted', () => {
  const day = ToDay(Create());
  assert.equal(Run(day, [['look']]), day);
  const settings = { ...defaults, lookAgain: true };
  const looking = Run(day, [['look']], settings);
  assert.deepEqual([looking.stage, looking.visits[0].looked], ['look', 1]);
  const back = Run(looking, [['close'], ['look'], ['close']], settings);
  assert.deepEqual([back.stage, back.visits[0].looked], ['scene', 2]);
  assert.equal(LoadModule('./score').BuildGameScore(settings, Walk(back, {}, settings)).score.summary.looked, 2);
});

test('actions from another stage change nothing', () => {
  const learning = Create();
  for (const type of ['match', 'start', 'choose', 'open', 'close', 'pick', 'clear', 'look']) assert.equal(Run(learning, [[type, 1]]), learning, type);
  const day = ToDay(learning);
  for (const type of ['back', 'match', 'start', 'close', 'pick', 'clear']) assert.equal(Run(day, [[type, 1]]), day, type);
});

const objectWords = {
  zh: { 1: /花|澆/, 2: /衣/, 3: /雜誌/, 4: /影印|文件/, 5: /橘/, 6: /蛋/, 7: /蛋糕|訂/, 8: /吐司/, 9: /明信片|寄/, 10: /郵票/, 11: /傘/, 12: /鍋/ },
  en: { 1: /plant|water/i, 2: /laundry|wash|cloth/i, 3: /magazine/i, 4: /cop(y|ies)|document/i, 5: /orange/i, 6: /egg/i, 7: /cake/i, 8: /toast|sliced/i, 9: /postcard|\bpost a\b/i, 10: /stamp/i, 11: /umbrella/i, 12: /\bpot\b/i },
};

test('places and errands are complete in both languages, and no place mentions an errand', () => {
  const { places, errands, demoPlace, demoErrand } = Day();
  assert.deepEqual(places.map(item => item.id), Array.from({ length: 12 }, (_, index) => index + 1));
  assert.deepEqual(errands.map(item => item.id), Array.from({ length: 12 }, (_, index) => index + 1));
  for (const place of new Set(errands.map(item => item.place))) assert.equal(errands.filter(item => item.place === place).length, 2);
  for (const language of languages) {
    for (const place of [demoPlace, ...places]) {
      const { title, sentence, ask, choices } = place[language];
      assert.equal(choices.length, 3);
      assert.equal(new Set(choices).size, 3);
      const key = language === 'zh' ? title.replace(/門口$/, '') : title.replace(/^The /, '');
      assert.ok(sentence.toLowerCase().includes(key.toLowerCase()), `${sentence} names ${key}`);
      for (const [errand, words] of Object.entries(objectWords[language])) {
        assert.doesNotMatch([title, sentence, ask, ...choices].join(' '), words, `${place.key} ${language} hints at errand ${errand}`);
      }
    }
    for (const errand of [demoErrand, ...errands]) {
      assert.ok(errand[language].label && errand[language].learn.length > errand[language].label.length);
      assert.doesNotMatch(errand[language].label, /藥|錢|瓦斯|開車|medicine|pill|money|stove|drive/i, 'Pretend errands stay harmless.');
    }
    assert.equal(new Set(errands.map(item => item[language].label)).size, 12);
  }
  assert.doesNotMatch(JSON.stringify([places, errands]), /\u2014/);
});

function RenderState(language, state, settings = defaults) {
  const copy = LoadModule(`./i18n/${language}`)[language];
  const { StageView } = LoadModule('./StageView', { './i18n/useT': { useT: () => ({ lang: language, copy }) } });
  return { copy, markup: renderToStaticMarkup(createElement(StageView, { session: state, settings, onAction() {} })) };
}

// Leaves only the structure: the words, the picture and the position in the day are the content that may differ.
const Shape = markup => markup.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').replace(/data-part="\w+"/g, '').replace(/name="[^"]*"/g, '').replace(/>[^<]+</g, '><');

test('a place with an errand looks and reads exactly like any other place', () => {
  const settings = { ...defaults, lookAgain: true };
  for (const language of languages) {
    const day = ToDay(Create(settings), settings);
    const cues = CueScenes(day);
    for (const actions of [[], [['choose', 1]], [['open']], [['open'], ['close']], pick(day.list[0]), [['look']]]) {
      const shapes = day.scenes.map((_, index) => Shape(RenderState(language, Run(Walk(day, {}, settings, index), actions, settings), settings).markup));
      assert.equal(new Set(shapes).size, 1, `${language} ${JSON.stringify(actions)}: places ${cues} stand out`);
    }
  }
  const source = readFileSync(here('./StageView.tsx'), 'utf8');
  assert.doesNotMatch(source, /outcome|Rows\(|CueOf/, 'The play screen does not know where the errands belong.');
});

test('a pick is only noted during the day, whether or not it fits', () => {
  for (const language of languages) {
    const day = ToDay(Create());
    const cue = CueScenes(day)[0];
    const at = Walk(day, {}, defaults, cue);
    const labels = errand => Day().errands.find(item => item.id === errand)[language].label;
    const views = [day.errands[0], day.list.find(item => !day.errands.includes(item))].map(errand => {
      const { markup, copy } = RenderState(language, Run(at, pick(errand)));
      assert.ok(markup.includes(copy.noted(labels(errand))));
      return markup.replace(labels(errand), '');
    });
    assert.equal(views[0], views[1]);
    assert.doesNotMatch(views.join(), /正確|錯|準時|對的地方|correct|wrong|right|on time/i);
  }
});

test('the scene asks in words when nothing is chosen yet', () => {
  for (const language of languages) {
    const day = ToDay(Create());
    assert.ok(!RenderState(language, day).markup.includes(RenderState(language, day).copy.chooseFirst));
    const { markup, copy } = RenderState(language, Run(day, [['next']]));
    assert.ok(markup.includes(copy.chooseFirst));
  }
});

test('the tutorial points at controls that exist in the example it shows, and its example is never used in a session', () => {
  const { GetTutorialSteps, tutorialSessions } = LoadModule('./rules/tutorialSteps');
  const { places, errands, demoPlace, demoErrand } = Day();
  assert.ok(!places.includes(demoPlace) && !errands.includes(demoErrand));
  for (const language of languages) {
    const steps = GetTutorialSteps(language);
    assert.equal(steps.length, tutorialSessions.length);
    for (const [index, step] of steps.entries()) {
      const { markup } = RenderState(language, tutorialSessions[index]);
      assert.match(markup, new RegExp(`class="[^"]*\\b${step.target.slice(1)}\\b`), step.target);
      assert.ok(step.title && step.text && step.place);
    }
    assert.match(steps.map(step => step.text).join(' '), language === 'zh' ? /不會提醒/ : /not remind/);
    assert.match(steps.map(step => step.text).join(' '), language === 'zh' ? /模擬/ : /pretend/i);
  }
});

test('results say what happened to each errand, keep list openings apart and make no memory claim', () => {
  const day = ToDay(Create());
  const [first, second] = day.errands;
  const session = Walk(day, { 0: pick(second), [CueScenes(day)[0]]: pick(first) });
  const { score } = LoadModule('./score').BuildGameScore(defaults, session);
  for (const language of languages) {
    const copy = LoadModule(`./i18n/${language}`)[language];
    const overrides = { './i18n/useT': { useT: () => ({ lang: language, copy }) } };
    const { SessionSummary } = LoadModule('./SessionSummary', overrides);
    const markup = renderToStaticMarkup(createElement(SessionSummary, { score, session }));
    assert.ok(markup.includes(`<dd>${copy.of(1, 3)}</dd>`) && markup.includes(copy.rightPlace) && markup.includes(copy.otherOpened));
    const cell = label => Number(markup.match(new RegExp(`<dt>${label}</dt><dd>(\\d+)`))[1]);
    assert.equal(cell(copy.rightPlace) + cell(copy.earlyOrLate) + cell(copy.notPicked), 3, 'The first three numbers add up to every errand.');
    assert.ok(markup.includes(copy.outcomes.rightPlace) && markup.includes(copy.outcomes.early(Day().places[0][language].title)));
    assert.ok(markup.includes(copy.resultHelp));
    for (const place of day.scenes) assert.ok(markup.includes(Day().places[place - 1][language].title), 'The whole day can be read again.');
    assert.doesNotMatch(markup, /你記得|想起|remembered|recalled|undefined/i);
    const { ScoreAnalysis } = LoadModule('./ScoreAnalysis');
    const table = renderToStaticMarkup(createElement(ScoreAnalysis, { rounds: score.rounds, language, errandOf: id => `errand ${id}`, placeOf: id => `place ${id}` }));
    assert.ok(table.includes(`errand ${first}`) && table.includes('role="img"'));
    assert.doesNotMatch(table, /undefined|NaN/);
    // What happened is a category, so it is counted. An average of category numbers would mean nothing.
    const react = { ...React, useState: initial => [initial === 'opened' ? 'outcome' : initial, () => {}] };
    const { ScoreAnalysis: Categories } = LoadModule('./ScoreAnalysis', { react });
    const counts = renderToStaticMarkup(createElement(Categories, { rounds: score.rounds, language, errandOf: String, placeOf: String }));
    assert.deepEqual([...counts.matchAll(/<div class="outcome-count"><dt>.*?<\/dt><dd>(\d+)/g)].map(match => match[1]), ['1', '1', '0', '1']);
    assert.doesNotMatch(counts, /平均|中位數|標準差|mean|median|deviation|undefined|NaN/i);
  }
});

test('nothing sounds timed, because only the place matters', () => {
  for (const file of ['i18n/zh.ts', 'i18n/en.ts', 'rules/tutorialSteps.ts', 'ScoreAnalysis.tsx', 'public/game.json']) {
    assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), 'utf8'), /準時|on time/i, file);
  }
});

test('every place has its own inline drawing without text, images or links', () => {
  const { PlacePicture } = LoadModule('./PlacePicture');
  const { places, demoPlace } = Day();
  const seen = new Set([demoPlace, ...places].map(({ key }) => {
    const markup = renderToStaticMarkup(createElement(PlacePicture, { name: key }));
    assert.match(markup, /<(path|circle|ellipse)/, key);
    assert.match(markup, /aria-hidden="true"/, 'The place is always written next to the picture.');
    assert.doesNotMatch(markup, /<text|<image|href|#[0-9a-f]{3}|style=/i, key);
    return markup;
  }));
  assert.equal(seen.size, 13);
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

test('text, controls and picture outlines are readable in light and dark at every part of the day', () => {
  const css = readFileSync(here('./game.css'), 'utf8');
  for (const [theme, token] of Object.entries(Tokens(css))) {
    for (const [ink, paper, least] of [['text', 'background', 7], ['text', 'surface', 7], ['heading', 'surface', 7], ['text', 'match', 7],
      ['text-muted', 'surface', 4.5], ['text-muted', 'background', 4.5], ['text-on-accent', 'primary', 4.5], ['text-on-accent', 'primary-hover', 4.5],
      ['error', 'surface', 4.5], ['primary', 'background', 3], ['border-strong', 'surface', 3], ['border-strong', 'background', 3],
      ...['morning', 'noon', 'evening'].map(part => ['ink', part, 7]),
      ...['red', 'honey', 'blue', 'wood', 'leaf'].map(fill => ['ink', fill, 3])]) {
      assert.ok(token[ink] && token[paper], `${theme} defines ${ink} and ${paper}`);
      const ratio = Contrast(token[ink], token[paper]);
      assert.ok(ratio >= least, `${theme}: ${ink} on ${paper} is ${ratio.toFixed(2)}, needs ${least}`);
    }
    for (const paper of ['background', 'surface', 'morning', 'noon', 'evening']) assert.notEqual(token[paper], '#ffffff', `${theme} ${paper} is not pure white`);
  }
});

test('main play controls are at least 56 px tall, others 48 px, and motion follows the device setting', () => {
  const css = readFileSync(here('./game.css'), 'utf8');
  assert.match(css, /\.play-button \{[^}]*min-height: 56px;/);
  assert.match(css, /\.scene-choice \{[^}]*min-height: 56px;/);
  assert.match(css, /\.errand-option \{[^}]*min-height: 56px;/);
  assert.match(css, /\.quiet-button \{[^}]*min-height: 48px;/);
  assert.doesNotMatch(css.split('@media (prefers-reduced-motion: no-preference)')[0], /animation:|transition:/);
});

test('one completed session reaches the container through the private port', () => {
  AssertGameResultDelivery('errands-along-the-way', readFileSync(here('./ErrandsAlongTheWayGame.tsx'), 'utf8'));
});

test('errands-along-the-way Escape pauses play, guards repeated presses and waits for saving', () => {
  AssertGameEscape('errands-along-the-way', 'ErrandsAlongTheWayGame', { nonPlay: [], controls: {
    focusedAfterPause: { current: false }, RequestFullscreen() {},
  } });
});
