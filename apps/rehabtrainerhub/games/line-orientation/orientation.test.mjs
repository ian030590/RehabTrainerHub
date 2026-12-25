import assert from 'node:assert/strict';
import test from 'node:test';
import { AssertGameEscape } from '../../../../scripts/game-result-contract.mjs';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { RestoreSettings } from './runtime/settingsMemory.ts';
import { en } from './i18n/en.ts';
import { zh } from './i18n/zh.ts';
import { defaultSettings, ValidateSettings, Difficulty, EstimatedMinutes } from './settings.ts';
import { MakeTrials, PreviewTrial, AnswerKey, FeedbackDelay } from './trials.ts';
import { BuildGameScore, ResultBand } from './score.ts';

test('default configuration and the exact control stops', () => {
  assert.deepEqual(defaultSettings, { mode: 'dark', choiceCount: 2, angleDiff: 25, totalQuestions: 20 });
  for (const mode of ['dark', 'light']) for (const choiceCount of [2, 3]) {
    for (const totalQuestions of [10, 20, 30]) for (let angleDiff = 5; angleDiff <= 90; angleDiff += 5) {
      assert.ok(ValidateSettings({ mode, choiceCount, angleDiff, totalQuestions }));
    }
  }
  for (const patch of [{ mode: 'auto' }, { angleDiff: 3 }, { angleDiff: 26 }, { angleDiff: 95 },
    { angleDiff: NaN }, { choiceCount: '2' }, { totalQuestions: 11 }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...patch }), false);
  }
  assert.deepEqual([10, 20, 30].map(EstimatedMinutes), [1, 2, 3]);
  assert.deepEqual([5, 15, 20, 35, 40, 60, 65, 90].map(Difficulty), [0, 0, 1, 1, 2, 2, 3, 3]);
});

test('seeded sessions preserve answer count, oblique angles, spacing and fixed difficulty', () => {
  let seed = 332;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (const choiceCount of [2, 3]) for (let angleDiff = 5; angleDiff <= 90; angleDiff += 5) {
    const settings = { ...defaultSettings, angleDiff, choiceCount, totalQuestions: 30 };
    const trials = MakeTrials(settings, random);
    assert.equal(trials.length, 30);
    trials.forEach(({ target, angles, correctIndex }, index) => {
      assert.ok(target >= 20 && target <= 70);
      assert.equal(angles.length, choiceCount);
      assert.equal(angles[correctIndex], target);
      assert.equal(new Set(angles).size, choiceCount);
      for (const angle of angles) assert.ok(angle >= 12 && angle <= 168 && Math.abs(90 - angle) >= 12);
      if (index && Math.abs(target - trials[index - 1].target) < 8) {
        assert.equal(choiceCount, 3);
        assert.ok([30, 60].includes(angleDiff));
        assert.equal(target, 45, 'the archive repeats its fallback when no separated oblique target fits');
      }
      for (const angle of angles.filter(value => value !== target)) {
        const distance = Math.min(Math.abs(angle - target), 180 - Math.abs(angle - target));
        assert.ok(distance === angleDiff || (choiceCount === 3 && angleDiff === 90 && distance === 78));
      }
    });
    const preview = PreviewTrial(settings);
    assert.equal(preview.correctIndex, 1);
    assert.equal(preview.angles[1], preview.target);
    assert.equal(preview.angles.length, choiceCount);
  }
});

test('bounded retry uses the archived 45 degree fallback even with a constant random source', () => {
  const trials = MakeTrials({ ...defaultSettings, angleDiff: 45, choiceCount: 3 }, () => 0.5);
  assert.equal(trials[0].target, 45);
  assert.deepEqual(trials[0].angles.toSorted((a, b) => a - b), [45, 90]);
});

test('keyboard positions follow displayed candidates and each answer has its own feedback time', () => {
  assert.deepEqual(['1', '2', '3', 'ArrowLeft', 'ArrowRight', 'ArrowUp', '0'].map(key => AnswerKey(key, 2)),
    [0, 1, null, 0, 1, null, null]);
  assert.deepEqual(['1', '2', '3', 'ArrowLeft', 'ArrowRight'].map(key => AnswerKey(key, 3)), [0, 1, 2, 0, 2]);
  assert.deepEqual([true, false].map(FeedbackDelay), [720, 1350]);
});

test('early completion counts only actual answers and records numeric positions and target angles', () => {
  const trial = { target: 40, angles: [15, 40], correctIndex: 1 };
  const answers = [0, 1, 1].map(chosenIndex => ({ trial, chosenIndex }));
  const { config, score } = BuildGameScore(defaultSettings, answers);
  assert.deepEqual(config, defaultSettings);
  assert.equal(score.summary.accuracy, 67);
  assert.equal(score.summary.correctCount, 2);
  assert.equal(score.summary.answered, 3);
  assert.equal(score.summary.endedEarly, 1);
  assert.deepEqual(score.rounds[0], { trial: 1, targetAngle: 40, chosenPosition: 1, correctPosition: 2, optionCount: 2, correct: 0 });
  assert.equal(BuildGameScore(defaultSettings, Array(20).fill(answers[1])).score.summary.endedEarly, 0);
  assert.throws(() => BuildGameScore(defaultSettings, []));
  assert.deepEqual([0, 49, 50, 74, 75, 89, 90, 100].map(ResultBand), [0, 0, 1, 1, 2, 2, 3, 3]);
});

test('only confirmed control types and allowed settings restore into a session', () => {
  const saved = { mode: 'light', choiceCount: 3, angleDiff: 90, totalQuestions: 10 };
  assert.deepEqual(RestoreSettings({ ...saved, extra: 12 }, defaultSettings, ValidateSettings), saved);
  assert.deepEqual(RestoreSettings({ choiceCount: '3' }, defaultSettings, ValidateSettings), defaultSettings);
  assert.equal(RestoreSettings({ angleDiff: 24 }, defaultSettings, ValidateSettings), null);
});

function LoadView(file, dependencies, { window, document } = {}) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { fileName: file, compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } });
  const require = createRequire(import.meta.url);
  const exports = {};
  new Function('exports', 'require', 'window', 'document', outputText)(
    exports, id => dependencies[id] ?? require(id), window, document,
  );
  return exports;
}

for (const [lang, copy] of Object.entries({ en, zh })) {
  test(lang + ': setup, preview, feedback and the early-result record use the current settings', () => {
    const labels = { useT: () => ({ copy, lang }) };
    const settings = { ...defaultSettings, mode: 'light', choiceCount: 3, totalQuestions: 10 };
    const { LineBoard, Line } = LoadView('./LineBoard.tsx', { './i18n/useT': labels });
    const { SettingControls } = LoadView('./SettingControls.tsx', { './i18n/useT': labels, './LineBoard': { LineBoard, Line },
      './settings': { defaultSettings, Difficulty, EstimatedMinutes }, './trials': { PreviewTrial } });
    const setup = renderToStaticMarkup(createElement(SettingControls, { settings, onChange() {} }));
    assert.match(setup, /type="range" min="5" max="90" step="5"/);
    assert.ok(setup.includes(copy.mode) && setup.includes(copy.bands[1]) && setup.includes(copy.instructions));
    assert.match(setup, /stimulus-light compact/);
    assert.equal((setup.match(/stroke-width="6"/g) ?? []).length, 4);
    const trial = PreviewTrial(settings);
    const feedback = renderToStaticMarkup(createElement(LineBoard, { trial, mode: 'light', count: 10, choice: 0 }));
    assert.equal((feedback.match(/class="candidate"/g) ?? []).length, 3);
    assert.equal((feedback.match(/data-verdict="incorrect"/g) ?? []).length, 1);
    assert.equal((feedback.match(/data-verdict="correct"/g) ?? []).length, 1);
    assert.equal((feedback.match(/stroke-width="7"/g) ?? []).length, 4);
    assert.ok(feedback.includes(copy.incorrect) && feedback.includes(copy.middle));
    const result = BuildGameScore(settings, [{ trial, chosenIndex: 0 }, { trial, chosenIndex: trial.correctIndex }]);
    const { SessionSummary } = LoadView('./SessionSummary.tsx', { './score': { ResultBand }, './i18n/useT': labels });
    const summary = renderToStaticMarkup(createElement(SessionSummary, { result, settings }));
    assert.ok(summary.includes('50%') && summary.includes('1 / 2') && summary.includes(copy.light));
    assert.ok(summary.includes(copy.advice[1]));
    const { ScoreAnalysis } = LoadView('./ScoreAnalysis.tsx', { './scoreStatistics': LoadView('./scoreStatistics.ts', {}) });
    const details = renderToStaticMarkup(createElement(ScoreAnalysis, { rounds: result.score.rounds, language: lang }));
    assert.equal((details.match(/<tbody>([\s\S]+?)<\/tbody>/)?.[1].match(/<tr>/g) ?? []).length, 2);
    assert.match(details, /<svg[^>]+role="img"/);
    assert.ok(details.includes(lang === 'en' ? 'Correct position' : '正確位置'));
  });
}

test('line-orientation Escape routes each screen, guards repeated presses and waits for result saving', () => {
  AssertGameEscape('line-orientation', 'LineOrientationGame', {
    nonPlay: ['feedback'],
    controls: { locked: { current: false }, returnStopFocus: { current: false }, choice: undefined, RequestFullscreen() {} },
  });
});

function FullscreenFixture() {
  const window = new EventTarget();
  window.parent = window;
  const document = Object.assign(new EventTarget(), {
    fullscreenEnabled: true, fullscreenElement: null, hidden: false,
    async exitFullscreen() { this.fullscreenElement = null; },
  });
  const requests = [];
  const root = {
    querySelector() { return null; },
    requestFullscreen() {
      const request = Promise.withResolvers();
      requests.push(request);
      return request.promise;
    },
  };
  const slots = [], effects = [], elements = [];
  let cursor = 0, escapeGuards = 0;
  function Slot() { return slots[cursor++] ??= {}; }
  function Changed(slot, deps) {
    const changed = !slot.deps || deps.some((value, i) => value !== slot.deps[i]);
    slot.deps = deps;
    return changed;
  }
  function Effect(effect, deps) {
    const slot = Slot();
    if (Changed(slot, deps)) effects.push(() => { slot.cleanup?.(); slot.cleanup = effect(); });
  }
  const hooks = {
    useRef(value) { return Slot().ref ??= { current: value }; },
    useState(initial) {
      const slot = Slot();
      slot.value ??= initial;
      return [slot.value, value => { slot.value = typeof value === 'function' ? value(slot.value) : value; }];
    },
    useCallback(callback, deps) {
      const slot = Slot();
      if (Changed(slot, deps)) slot.callback = callback;
      return slot.callback;
    },
    useEffect: Effect, useLayoutEffect: Effect,
  };
  function Element(type, props) {
    if (type === 'main') props.ref.current = root;
    if (type === 'form') props.ref.current = { reportValidity: () => true };
    elements.push(props);
    return { type, props };
  }
  const { LineOrientationGame } = LoadView('./LineOrientationGame.tsx', {
    react: hooks, 'react/jsx-runtime': { jsx: Element, jsxs: Element },
    jspsych: { initJsPsych() {} },
    './runtime/jsPsychLifecycle': { JsPsychExternalLifecycle: class {
      async start({ onStart }) { onStart(); return true; }
      abort() {}
    } },
    './runtime/hubBridge': { RegisterGameEscape() {}, IsHubGame: () => false, OnSavedSettings() {},
      SaveGameSettings() {}, SendGameEvent() {}, GuardFullscreenPause() { escapeGuards++; } },
    './runtime/soundManager': { StopMidiMusic() {}, PrepareAudioFeedback() {}, DisposeAudioFeedback() {} },
    './i18n/useT': { useT: () => ({ copy: en, lang: 'en' }) }, './settings': { defaultSettings, ValidateSettings },
    './trials': { MakeTrials, PreviewTrial }, './score': {}, './music': {}, './runtime/settingsMemory': {},
    './LineBoard': {}, './SettingControls': {}, './SessionSummary': {}, './ScoreAnalysis': {}, './rules/LineOrientationTutorial': {},
  }, { window, document });
  function Render() {
    cursor = 0;
    elements.length = 0;
    const view = LineOrientationGame();
    effects.splice(0).forEach(run => run());
    return view.props.className;
  }
  function Start() {
    Render();
    elements.find(props => props.id === 'confirm-settings').onClick();
    Render();
    elements.find(props => props.onContinue).onContinue();
    Render();
    elements.find(props => props.onStart).onStart();
    assert.equal(Render(), 'line-orientation-phase-playing');
    return requests.at(-1);
  }
  function End() {
    elements.find(props => props.id === 'stop').onClick();
    assert.equal(Render(), 'line-orientation-phase-paused');
    elements.find(props => props.title === 'End activity').onClick();
    assert.equal(Render(), 'line-orientation-phase-menu');
  }
  function Resume() {
    elements.find(props => props.id === 'resume').onClick();
    assert.equal(Render(), 'line-orientation-phase-playing');
    return requests.at(-1);
  }
  async function Enter(request) {
    document.fullscreenElement = root;
    request.resolve();
    await new Promise(resolve => setImmediate(resolve));
    document.dispatchEvent(new Event('fullscreenchange'));
  }
  return { Start, End, Enter, Resume, Render, document, root, guards: () => escapeGuards };
}

test('a delayed fullscreen exit after restart leaves the first question playable until this run loses fullscreen', async () => {
  const game = FullscreenFixture();
  await game.Enter(game.Start());
  game.End();
  const second = game.Start();
  game.document.dispatchEvent(new Event('fullscreenchange'));
  assert.equal(game.Render(), 'line-orientation-phase-playing', 'the first run queued this exit');
  assert.equal(game.guards(), 0);
  await game.Enter(second);
  await game.document.exitFullscreen();
  game.document.dispatchEvent(new Event('fullscreenchange'));
  assert.equal(game.Render(), 'line-orientation-phase-paused');
  assert.equal(game.guards(), 1, 'a genuine fullscreen loss guards the accompanying Escape');
  await game.Enter(game.Resume());
  await game.document.exitFullscreen();
  game.document.dispatchEvent(new Event('fullscreenchange'));
  assert.equal(game.Render(), 'line-orientation-phase-paused');
  assert.equal(game.guards(), 2);
});

test('a previous exit still in flight at the next fullscreen grant cannot pause the new run', async () => {
  const game = FullscreenFixture();
  await game.Enter(game.Start());
  const exit = Promise.withResolvers();
  game.document.exitFullscreen = () => exit.promise;
  game.End();
  await game.Enter(game.Start());
  game.document.fullscreenElement = null;
  exit.resolve();
  await new Promise(resolve => setImmediate(resolve));
  game.document.dispatchEvent(new Event('fullscreenchange'));
  assert.equal(game.Render(), 'line-orientation-phase-playing');
  assert.equal(game.guards(), 0);
});

test('a rejected fullscreen request allows windowed play and hiding the document still pauses', async () => {
  const game = FullscreenFixture();
  const request = game.Start();
  request.reject(new Error('Fullscreen denied'));
  await new Promise(resolve => setImmediate(resolve));
  game.document.dispatchEvent(new Event('fullscreenchange'));
  assert.equal(game.Render(), 'line-orientation-phase-playing');
  game.document.hidden = true;
  game.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(game.Render(), 'line-orientation-phase-paused');
});

test('ending with a pending fullscreen request still releases a late grant on the settings screen', async () => {
  const game = FullscreenFixture();
  const request = game.Start();
  game.End();
  await game.Enter(request);
  assert.equal(game.document.fullscreenElement, null);
  assert.equal(game.Render(), 'line-orientation-phase-menu');
});

test('an earlier fullscreen request settling after restart cannot exit the current run', async () => {
  const game = FullscreenFixture();
  const first = game.Start();
  game.End();
  await game.Enter(game.Start());
  await game.Enter(first);
  assert.equal(game.document.fullscreenElement, game.root);
  assert.equal(game.Render(), 'line-orientation-phase-playing');
});

test('the settings dialog never grows wider than a small phone', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('./game.css', import.meta.url), 'utf8');
  assert.match(css, /\.training-config \{ grid-template-columns: minmax\(0,1fr\); \}/);
  assert.match(css, /\.segments label \{ min-width: 0; text-align: center; \}/);
  assert.match(css, /#game \{ grid-template-columns: minmax\(0,1fr\); \}/);
});
