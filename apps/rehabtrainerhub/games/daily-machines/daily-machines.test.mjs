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
const defaults = { taskTicket: true, taskRefill: true, taskPills: true, voice: false, keepSheet: true, choices: 3,
  masteredTicket: false, masteredRefill: false, masteredPills: false };
const Tasks = () => LoadModule('./data/tasks');
const Session = () => LoadModule('./session');
const Words = () => LoadModule('./data/words');

function Seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const Create = (settings = defaults, seed = 3) => Session().CreateSession(settings, Seeded(seed));
const Do = (state, type, value, now = 0) => Session().Advance(state, { type, value, now });
const Current = state => state.cards[state.card].steps[state.step];
// Gives one answer the way the screen does: a choice, keys one by one, or slots then submit.
function Give(state, answer, now = 0) {
  const step = Current(state);
  if (step.kind === 'choose') return Do(state, 'choose', answer, now);
  if (step.kind === 'keys') return [...answer].reduce((next, digit) => Do(next, 'key', digit, now), state);
  // Slots stay chosen after a miss, so only the difference is tapped.
  const wanted = answer.split(',');
  const change = ['0', '1', '2', '3'].filter(slot => wanted.includes(slot) !== state.entry.split(',').includes(slot));
  return Do(change.reduce((next, slot) => Do(next, 'toggle', slot, now), state), 'submit', undefined, now);
}
function Wrong(step) {
  if (step.kind === 'choose') return step.options.find(option => option !== step.answer);
  if (step.kind === 'keys') return step.answer.replace(/./g, digit => String((Number(digit) + 1) % 10));
  return step.answer === '0' ? '1' : '0';
}
function Finish(state, wrongFirst = 0) {
  let current = state;
  let clock = 0;
  while (current.stage !== 'done') {
    if (current.stage !== 'step') { current = Do(current, 'next', undefined, clock); continue; }
    for (let miss = 0; miss < wrongFirst; miss++) current = Give(current, Wrong(Current(current)), clock);
    clock += 4000;
    current = Give(current, Current(current).answer, clock);
  }
  return current;
}

test('settings need at least one task and are accepted by the container', () => {
  const { defaultSettings, ValidateSettings } = LoadModule('./settings');
  assert.deepEqual(defaultSettings, defaults);
  assert.ok(ValidateSettings(defaults) && ValidateSettings({ ...defaults, choices: 5, taskTicket: false }));
  for (const wrong of [{ choices: 4 }, { voice: 1 }, { taskTicket: false, taskRefill: false, taskPills: false }]) {
    assert.equal(ValidateSettings({ ...defaults, ...wrong }), false);
  }
  assert.ok(IsGameSettings(defaultSettings), 'Every key passes the container check.');
});

test('every generated task sheet can be solved from what it says', () => {
  for (const choices of [3, 5]) for (let seed = 1; seed <= 400; seed++) {
    for (const task of ['ticket', 'refill', 'pills']) {
      const card = Tasks().CreateCard(task, choices, Seeded(seed));
      assert.ok(card.steps.length >= 3 && card.steps.length <= 4, `${task} has ${card.steps.length} steps`);
      for (const step of card.steps) {
        if (step.kind === 'choose') {
          assert.equal(new Set(step.options).size, step.options.length, `${task} ${seed} repeats an option`);
          assert.ok(step.options.includes(step.answer), `${task} ${seed} ${step.id}`);
        } else if (step.kind === 'keys') assert.match(step.answer, /^\d{1,4}$/);
        else assert.ok(step.answer.split(',').every(slot => ['0', '1', '2', '3'].includes(slot)) && step.answer);
      }
    }
    const ticket = Tasks().CreateCard('ticket', choices, Seeded(seed));
    const { fare, count, paid, station } = ticket.sheet;
    assert.equal(Number(ticket.steps.at(-1).answer), paid - fare * count);
    assert.ok(paid > fare * count);
    assert.equal(ticket.steps[0].answer, station);
    const refill = Tasks().CreateCard('refill', choices, Seeded(seed));
    const [menu, order, day, check] = refill.steps;
    assert.equal(menu.answer, String(refill.sheet.menu.indexOf('refill') + 1));
    assert.equal(order.answer, refill.sheet.order);
    assert.equal(day.answer, String(refill.sheet.days.indexOf(refill.sheet.day) + 1));
    const same = refill.sheet.heard.order === refill.sheet.order && refill.sheet.heard.day === refill.sheet.day;
    assert.equal(check.answer, same ? '1' : '2');
    const pills = Tasks().CreateCard('pills', choices, Seeded(seed));
    assert.equal(pills.sheet.bags.length, choices === 3 ? 2 : 3);
    assert.equal(pills.sheet.bags.filter(bag => bag.beforeMeal).length, 1, 'Only one answer to the meal question.');
    assert.deepEqual(pills.steps.slice(0, -1).map(step => step.answer), pills.sheet.bags.map(bag => bag.slots.join()));
  }
});

test('playing again does not repeat the same sheets', () => {
  for (const task of ['ticket', 'refill', 'pills']) {
    const seen = new Set(Array.from({ length: 40 }, (_, seed) => JSON.stringify(Tasks().CreateCard(task, 3, Seeded(seed + 1)).sheet)));
    assert.ok(seen.size >= 10, `${task}: ${seen.size}`);
  }
});

test('a session takes the chosen tasks one at a time, sheet first', () => {
  const state = Create({ ...defaults, taskRefill: false });
  assert.deepEqual(state.cards.map(card => card.task), ['ticket', 'pills']);
  assert.deepEqual([state.stage, state.card, state.step], ['sheet', 0, 0]);
  assert.equal(Do(state, 'choose', 'x'), state, 'Nothing can be answered before the sheet is read.');
  const done = Finish(state);
  assert.equal(done.records.length, done.cards.reduce((sum, card) => sum + card.steps.length, 0));
});

test('each miss on a step gives one more level of help, up to showing the keys', () => {
  let state = Do(Create(), 'next');
  const step = Current(state);
  for (const expected of [1, 2, 3, 4, 4]) {
    state = Give(state, Wrong(step));
    assert.deepEqual([state.step, state.errors, Session().HelpLevel(state.errors)], [0, state.errors, expected]);
  }
  state = Give(state, step.answer, 9000);
  assert.deepEqual([state.step, state.errors], [1, 0]);
  assert.deepEqual(state.records[0], { task: 1, step: 1, errors: 5, prompts: 4, seconds: 9 });
});

test('keys are judged when the whole number is in, and can be erased first', () => {
  let state = Do(Create({ ...defaults, taskTicket: false, taskPills: false }), 'next');
  state = Give(state, Current(state).answer);
  const number = Current(state).answer;
  state = Do(state, 'key', number[0]);
  assert.deepEqual([state.entry, state.errors], [number[0], 0]);
  state = Do(state, 'erase');
  assert.equal(state.entry, '');
  assert.equal(Do(state, 'key', '#'), state);
  state = Give(state, number);
  assert.deepEqual([state.step, state.entry], [2, '']);
});

test('a task is marked learned only when no step needed more than one miss', () => {
  const { BuildGameScore } = LoadModule('./score');
  for (const [misses, learned] of [[0, true], [1, true], [2, false]]) {
    const done = Finish(Create(), misses);
    assert.deepEqual(Session().Mastered(done), { ticket: learned, refill: learned, pills: learned });
    const { score } = BuildGameScore(defaults, done);
    assert.equal(score.summary.mastered, learned ? 3 : 0);
  }
});

test('the record counts steps and help, and passes the container check', () => {
  const { BuildGameScore } = LoadModule('./score');
  const { config, score } = BuildGameScore(defaults, Finish(Create(), 2));
  const steps = score.rounds.length;
  assert.deepEqual(score.summary, { tasks: 3, steps, firstTry: 0, errors: steps * 2, prompts: steps * 2, seconds: steps * 4, mastered: 0 });
  assert.ok(IsGameResult({ config, score }, 'daily-machines'));
  assert.throws(() => BuildGameScore(defaults, Create()), RangeError);
});

test('every step has a question and four kinds of help in both languages, and help level 3 names the answer', () => {
  for (const lang of languages) for (let seed = 1; seed <= 60; seed++) {
    for (const task of ['ticket', 'refill', 'pills']) {
      const card = Tasks().CreateCard(task, 5, Seeded(seed));
      assert.ok(Words().TaskTitle(task, lang));
      assert.ok(Words().SheetLines(card, lang).length >= 2);
      for (const step of card.steps) {
        const words = Words().StepWords(card, step, lang);
        for (const key of ['ask', 'repeat', 'hint', 'tell', 'show']) assert.ok(words[key], `${lang} ${task} ${step.id} ${key}`);
        assert.doesNotMatch(Object.values(words).filter(value => typeof value === 'string').join(' '), /undefined|NaN/);
        if (step.kind === 'choose') step.options.forEach(option => assert.ok(words.option(option)));
      }
    }
  }
});

function Render(lang, state, settings = defaults) {
  const { MachineView } = LoadModule('./MachineView', { './i18n/useT': { useT: () => ({ lang, copy: LoadModule('./i18n/index').dictionary[lang] }) } });
  return renderToStaticMarkup(createElement(MachineView, { session: state, settings, onAction() {} }));
}

test('each screen says it is practice, asks for no real data and marks the keys at the fourth miss', () => {
  for (const lang of languages) {
    for (const task of ['taskTicket', 'taskRefill', 'taskPills']) {
      const only = { ...defaults, taskTicket: false, taskRefill: false, taskPills: false, [task]: true };
      let state = Do(Create(only), 'next');
      const markup = Render(lang, state);
      assert.match(markup, lang === 'zh' ? /練習用/ : /Practice only/);
      assert.doesNotMatch(markup, /type="(password|text|tel|number)"|<textarea/);
      assert.doesNotMatch(markup, /is-target/);
      for (let miss = 0; miss < 4; miss++) state = Give(state, Wrong(Current(state)));
      assert.match(Render(lang, state), /is-target/);
    }
  }
});

test('the tutorial points at controls that exist in the examples it shows', () => {
  const { GetTutorialSteps, tutorialSessions } = LoadModule('./rules/tutorialSteps');
  for (const lang of languages) {
    const steps = GetTutorialSteps(lang);
    assert.equal(steps.length, tutorialSessions.length);
    steps.forEach((step, index) => assert.match(Render(lang, tutorialSessions[index]), new RegExp(`class="[^"]*\\b${step.target.slice(1)}\\b`), step.target));
  }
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


test('text and controls are readable in light and dark, with no pure white surface', () => {
  const css = readFileSync(here('./game.css'), 'utf8');
  for (const [theme, token] of Object.entries(Tokens(css))) {
    for (const [ink, paper, least] of [['text', 'background', 7], ['text', 'surface', 7], ['heading', 'surface', 7], ['text', 'match', 7],
      ['text-muted', 'surface', 4.5], ['text-muted', 'background', 4.5], ['text-on-accent', 'primary', 4.5], ['error', 'surface', 4.5],
      ['primary', 'background', 3], ['border-strong', 'surface', 3], ['border-strong', 'background', 3], ['ink', 'card', 7]]) {
      const ratio = Contrast(token[ink], token[paper]);
      assert.ok(ratio >= least, `${theme}: ${ink} on ${paper} is ${ratio.toFixed(2)}, needs ${least}`);
    }
    for (const paper of ['background', 'surface', 'card']) assert.notEqual(token[paper], '#ffffff');
  }
});

test('main controls are at least 56 px tall and motion follows the device setting', () => {
  const css = readFileSync(here('./game.css'), 'utf8');
  for (const name of ['play-button', 'option', 'key', 'slot']) assert.match(css, new RegExp(`\\.${name} \\{[^}]*min-height: (56|64)px;`), name);
  assert.match(css, /\.quiet-button \{[^}]*min-height: 48px;/);
  assert.doesNotMatch(css.split('@media (prefers-reduced-motion: no-preference)')[0], /animation:|transition:/);
});

test('one completed session reaches the container through the private port', () => {
  AssertGameResultDelivery('daily-machines', readFileSync(here('./DailyMachinesGame.tsx'), 'utf8'));
});

test('daily-machines Escape pauses play, guards repeated presses and waits for saving', () => {
  AssertGameEscape('daily-machines', 'DailyMachinesGame', { nonPlay: [], controls: {
    focusedAfterPause: { current: false }, RequestFullscreen() {},
  } });
});

test('the dark task sheet is a dark warm card, not a pale block', () => {
  const dark = Tokens(readFileSync(here('./game.css'), 'utf8')).dark;
  assert.ok(Contrast(dark.card, '#000000') < 2.5, `dark card ${dark.card} is too bright`);
});

test('the screen before a task names the task sheet only once', () => {
  for (const lang of languages) {
    const markup = Render(lang, Create());
    assert.equal(markup.split(lang === 'zh' ? '>任務單<' : '>Task sheet<').length - 1, 1);
  }
});

test('a meal is named only for the daytime boxes, and the third hint says to choose only those boxes', () => {
  const names = { zh: ['早上', '中午', '晚上', '睡前'], en: ['Morning', 'Noon', 'Evening', 'Bedtime'] };
  for (const choices of [3, 5]) for (let seed = 1; seed <= 400; seed++) for (const lang of languages) {
    const card = Tasks().CreateCard('pills', choices, Seeded(seed));
    Words().SheetLines(card, lang).forEach(([, line], index) => {
      const { slots, beforeMeal } = card.sheet.bags[index];
      const zh = lang === 'zh';
      const day = slots.filter(slot => slot !== 3).map(slot => names[lang][slot]).join(zh ? '、' : ', ');
      const meal = beforeMeal ? (zh ? '飯前' : ' before meals') : (zh ? '飯後' : ' after meals');
      const parts = [day && day + meal, slots.includes(3) && names[lang][3]].filter(Boolean);
      assert.equal(line, parts.join(zh ? '、' : '; '));
    });
    assert.match(Words().StepWords(card, card.steps[0], lang).tell, lang === 'zh' ? /^只選/ : /^Choose only/);
  }
});

test('reading aloud uses only a Taiwan Mandarin or an English voice, and says nothing otherwise', () => {
  const { VoiceFor, Spoken } = LoadModule('./speech');
  const voices = ['en-GB', 'zh-CN', 'zh-HK', 'zh_TW'].map(lang => ({ lang }));
  assert.equal(VoiceFor(voices, 'zh'), voices[3]);
  assert.equal(VoiceFor(voices, 'en'), voices[0]);
  assert.equal(VoiceFor(voices.slice(0, 3), 'zh'), null);
  assert.equal(VoiceFor([], 'en'), null);
  assert.equal(Spoken('甲。\n乙。', 'zh'), '甲。乙。');
  assert.equal(Spoken('A.\nB.', 'en'), 'A. B.');
  const source = readFileSync(here('./DailyMachinesGame.tsx'), 'utf8');
  assert.match(source, /voiceschanged/);
  assert.match(source, /copy\.noVoice/);
});

test('the words about a learned task match the rule that allows one miss per step', () => {
  const { dictionary } = LoadModule('./i18n/index');
  assert.equal(dictionary.zh.taskLearned, '每一步最多按錯一次，記為「熟了」。');
  assert.equal(dictionary.zh.taskAgain, '有步驟按錯兩次以上，下次可以再練。');
  assert.match(dictionary.en.taskLearned, /at most one wrong press/);
  assert.match(dictionary.en.taskAgain, /two or more wrong presses/);
});

test('every "press N" choice on the phone has its own line', () => {
  for (const lang of languages) for (let seed = 1; seed <= 60; seed++) {
    const card = Tasks().CreateCard('refill', 5, Seeded(seed));
    for (const step of [card.steps[0], card.steps[2]]) {
      const lines = Words().StepWords(card, step, lang).ask.split('\n').filter(line => /按|press/.test(line));
      assert.equal(lines.length, step.id === 'menu' ? card.sheet.menu.length : card.sheet.days.length);
      for (const line of lines) assert.equal(line.match(/按|press/g).length, 1, line);
    }
  }
  assert.match(readFileSync(here('./game.css'), 'utf8'), /\.stage-panel h2 \{[^}]*white-space: pre-line/);
});

test('phone footers keep both buttons side by side when they fit, with the main button last on both screens', () => {
  const css = readFileSync(here('./game.css'), 'utf8') + readFileSync(here('./rules.css'), 'utf8');
  assert.doesNotMatch(css, /training-config-navigation-buttons[^{}]*\{[^}]*grid/);
  assert.match(css, /\.config-actions [^{}]*\.btn \{[^}]*white-space: nowrap/);
  const confirm = readFileSync(here('./rules/MachineTutorial.tsx'), 'utf8');
  assert.ok(confirm.indexOf('btn btn-ghost') < confirm.indexOf('btn btn-primary'));
});

test('the step label style does not reach the whole play screen', () => {
  const markup = Render('zh', Do(Create(), 'next'));
  assert.equal(markup.match(/class="[^"]*\bstep-count\b/g).length, 1);
  assert.doesNotMatch(markup, /class="stage[^"]*\bstep-count\b/);
  assert.doesNotMatch(readFileSync(here('./game.css'), 'utf8'), /\.stage-step \{/);
});

test('headings that receive focus from the program draw no box, while controls keep their keyboard outline', () => {
  const css = ['./game.css', './rules.css', './results.css'].map(file => readFileSync(here(file), 'utf8')).join('\n');
  // The results heading keeps the outline every activity shares (check-game-chrome-contract).
  assert.doesNotMatch(css, /(h2|title)[^{},]*:focus-visible[^{]*\{[^}]*outline: 3px/);
  assert.match(css, /\[tabindex="-1"\]:focus,\s*\[tabindex="-1"\]:focus-visible[^{]*\{ outline: none; \}/);
  assert.match(css, /(^|\n):focus-visible \{ outline: 3px solid/);
});

test('the confirmation screen puts focus on Start, so Enter does not go back', () => {
  const calls = [];
  const dialog = { showModal: () => calls.push('showModal'),
    querySelector: selector => ({ focus: () => calls.push('focus ' + selector) }) };
  const { MachineTutorial } = LoadModule('./rules/MachineTutorial', {
    react: { useEffect: run => run(), useRef: () => ({ current: dialog }) },
    './i18n/useT': { useT: () => ({ lang: 'zh', copy: {} }) },
    './runtime/tour': { StartTour: () => () => {} },
  });
  MachineTutorial({ ready: true, title: 't', summaryItems: [], onStep() {}, onContinue() {}, onStart() {}, onBack() {} });
  assert.deepEqual(calls, ['showModal', 'focus #start']);
});

test('the clearer voice reads when a device lists novelty voices first', () => {
  const { VoiceFor } = LoadModule('./speech');
  // The zh-TW voices in the order that Brave on macOS lists them.
  const listed = ['Eddy', 'Flo', 'Grandma', 'Grandpa', 'Meijia', 'Reed', 'Rocko', 'Sandy', 'Shelley']
    .map(name => ({ name: `${name} (中文（台灣）)`, lang: 'zh-TW', localService: true }));
  assert.equal(VoiceFor(listed, 'zh'), listed[4]);
  assert.equal(VoiceFor([listed[0]], 'zh'), listed[0]);
  assert.equal(VoiceFor([{ name: 'Tingting', lang: 'zh-CN', localService: true }], 'zh'), null);
  const english = [{ name: 'Eddy (English (US))', lang: 'en-US', localService: true },
    { name: 'Samantha', lang: 'en-US', localService: true }];
  assert.equal(VoiceFor(english, 'en'), english[1]);
  const remote = { name: 'Cloud', lang: 'zh-TW', localService: false };
  assert.equal(VoiceFor([remote, listed[4]], 'zh'), listed[4]);
});
