import assert from 'node:assert/strict';
import test from 'node:test';
import { AssertGameEscape } from '../../../../scripts/game-result-contract.mjs';
import { en } from './i18n/en.ts';
import { defaultSettings, adaptiveDefaults, ValidateSettings } from './settings.ts';
import { MakeTrial, AdvanceLevel, Dimensions, FitTarget, ScoreChoice, positions, targetPools } from './trials.ts';
import { BuildGameScore } from './score.ts';

test('defaults, timing, count, adaptive ranges and primitive bridge limits', () => {
  assert.deepEqual(defaultSettings, { stimulusType: 'E', fixationDuration: 500, targetDuration: 500,
    adaptiveParam: 'size', initialValue: 60, step: 5, minValue: 20, maxValue: 150, trialCount: 40, fullscreen: false });
  assert.deepEqual(adaptiveDefaults.distance, { initialValue: 150, step: 15, minValue: 60, maxValue: 320 });
  for (const change of [{}, { fixationDuration: 100 }, { targetDuration: 3000 }, { trialCount: 5 },
    { trialCount: 200 }, { initialValue: 150 }, { step: 0.5 }]) {
    assert.ok(ValidateSettings({ ...defaultSettings, ...change }));
  }
  for (const change of [{ fixationDuration: 99 }, { targetDuration: 3001 }, { trialCount: 4 },
    { trialCount: 201 }, { trialCount: 5.5 }, { step: 0 }, { minValue: 60 }, { initialValue: 151 },
    { maxValue: Infinity }, { initialValue: NaN }, { step: 1e9 + 1 }, { adaptiveParam: 'both' },
    { stimulusType: 'letter' }, { fullscreen: 'yes' }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false);
  }
});

test('both adaptive axes require a minimum of at least one pixel', () => {
  for (const adaptiveParam of ['size', 'distance']) {
    const settings = { ...defaultSettings, adaptiveParam, ...adaptiveDefaults[adaptiveParam] };
    assert.ok(ValidateSettings(settings));
    assert.ok(ValidateSettings({ ...settings, minValue: 1 }));
    for (const minValue of [-10, 0, 0.5]) {
      assert.equal(ValidateSettings({ ...settings, minValue }), false);
    }
  }
});

test('target pools, paired vehicles, random response side and six hexagonal positions', () => {
  assert.deepEqual(targetPools, { E: ['right','down','left','up'], number: ['2','3','4','5','6','7','8','9'],
    shape: ['circle','square','triangle','heart','diamond'], vehicle: ['car','airplane','train','boat'] });
  for (const [index, foil] of ['truck','helicopter','bus','speedboat'].entries()) {
    for (const [position, [x, y]] of positions.entries()) {
      const values = [(index + .1) / 4, (position + .1) / 6, index % 2 ? .9 : .1];
      const trial = MakeTrial('vehicle', () => values.shift());
      assert.equal(trial.target, targetPools.vehicle[index]);
      assert.deepEqual(trial.choices, index % 2 ? [foil, trial.target] : [trial.target, foil]);
      assert.equal(trial.position, position);
      assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-9);
    }
  }
  assert.deepEqual(positions.slice(0, 2), [[-1,0],[1,0]]);
  const values = [0, .9, .2, .9];
  assert.deepEqual(MakeTrial('E', () => values.shift()), { target: 'right', choices: ['up','right'], position: 1 });
});

test('E, number and shape trials offer the target and one distinct foil', () => {
  let seed = 42;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  for (const type of ['E', 'number', 'shape']) {
    const pool = targetPools[type];
    for (let i = 0; i < 256; i++) {
      const trial = MakeTrial(type, random);
      assert.notEqual(trial.choices[0], trial.choices[1]);
      assert.ok(trial.choices.includes(trial.target));
      assert.ok(trial.choices.every(choice => pool.includes(choice)));
    }
    for (const [index, target] of pool.entries()) {
      let draws = 0;
      const trial = MakeTrial(type, () => {
        draws++;
        return (index + 0.5) / pool.length;
      });
      assert.equal(trial.target, target);
      assert.notEqual(trial.choices[0], trial.choices[1]);
      assert.ok(trial.choices.includes(target));
      assert.notEqual(ScoreChoice(trial, 0), ScoreChoice(trial, 1));
      assert.equal(draws, 4);
    }
  }
});

test('three correct harder, one error easier, streak resets and endpoints clamp', () => {
  for (const [axis, harder, easier] of [['size',55,65],['distance',165,135]]) {
    const settings = { ...defaultSettings, adaptiveParam: axis, ...adaptiveDefaults[axis] };
    const level = settings.initialValue;
    assert.deepEqual(AdvanceLevel(settings, level, 0, true), { value: level, streak: 1 });
    assert.deepEqual(AdvanceLevel(settings, level, 1, true), { value: level, streak: 2 });
    assert.deepEqual(AdvanceLevel(settings, level, 2, true), { value: harder, streak: 0 });
    assert.deepEqual(AdvanceLevel(settings, level, 2, false), { value: easier, streak: 0 });
    for (const correct of [true,false]) {
      const endpoint = (axis === 'size') === correct ? settings.minValue : settings.maxValue;
      assert.deepEqual(AdvanceLevel(settings, endpoint, 2, correct), { value: endpoint, streak: 0 });
    }
    assert.deepEqual(Dimensions(axis, harder), axis === 'size' ? { size: 55, distance: 150 } : { size: 60, distance: 165 });
  }
});

test('target dimensions fit the stage at all six locations without moving the fixation point', () => {
  assert.deepEqual(FitTarget(60, 150, 760, 640, true), { size: 60, distance: 150 });
  const { size, distance } = FitTarget(150, 320, 320, 180, true);
  assert.ok(size > 0 && distance > 0);
  for (const [x, y] of positions) {
    assert.ok(Math.abs(x * distance) + size * .625 <= 160);
    assert.ok(Math.abs(y * distance) + size / 2 <= 90);
  }
  assert.ok(Math.abs(size / distance - 150 / 320) < 1e-9);
});

test('only submitted choices contribute to full, partial and empty session results', () => {
  const sample = { size: 60, distance: 150, shownSize: 60, shownDistance: 150, position: 1, target: 2, choice: 2, correct: 1 };
  const rows = [sample, { ...sample, correct: 0, choice: 3 }, sample];
  const { config, score } = BuildGameScore(defaultSettings, rows);
  assert.deepEqual(config, defaultSettings);
  assert.equal(score.gameId, 'visual-perception');
  assert.equal(score.schema, 'rehab-trainer.game-score/v1');
  assert.deepEqual(score.summary, { correctCount: 2, incorrectCount: 1, accuracy: 67 });
  assert.deepEqual(score.rounds, rows);
  assert.deepEqual(BuildGameScore(defaultSettings, []).score.summary, { correctCount: 0, incorrectCount: 0, accuracy: 0 });
});

test('restoring settings drops unknown fields and revalidates archived presets', async () => {
  const { RestoreSettings } = await import('./runtime/settingsMemory.ts');
  const restore = saved => RestoreSettings(saved, defaultSettings, ValidateSettings);
  assert.deepEqual(restore({ extra: 'foo' }), defaultSettings);
  assert.equal(restore({ fixationDuration: 60 }), null);
  const distance = { ...defaultSettings, adaptiveParam: 'distance', ...adaptiveDefaults.distance };
  assert.deepEqual(restore(distance), distance);
});

async function LoadLocalModule(file, dependencies, globals = {}) {
  const { readFile } = await import('node:fs/promises');
  const { runInNewContext } = await import('node:vm');
  const { default: ts } = await import('typescript');
  const source = await readFile(new URL(file, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { fileName: file, compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } });
  const exports = {};
  runInNewContext(compiled.outputText, { exports, ...globals, require: name => {
    assert.ok(Object.hasOwn(dependencies, name), 'Fixture dependency ' + name);
    return dependencies[name];
  } }, { filename: file });
  return exports;
}

test('windowed gameplay exposes the playing marker only on an active trial', async () => {
  const react = await import('react');
  const jsx = await import('react/jsx-runtime');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { TrialScene, ExampleScene } = await LoadLocalModule('TrialScene.tsx', {
    react, 'react/jsx-runtime': jsx,
    './i18n/useT': { useT: () => ({ copy: en }) },
    './Stimulus': await LoadLocalModule('Stimulus.tsx', { 'react/jsx-runtime': jsx }),
    './trials': await import('./trials.ts'),
  });
  const props = { settings: defaultSettings, fullscreen: false, canFullscreen: false };
  const render = (component, paused) => renderToStaticMarkup(react.createElement(component, { ...props, paused }));
  const marker = /class="[^"]*\bvisual-perception-phase-playing\b[^"]*"/;
  assert.match(render(TrialScene, false), marker);
  assert.doesNotMatch(render(TrialScene, true), marker);
  assert.doesNotMatch(render(ExampleScene, false), marker);
});

test('a finished Hub session sends one score, retries saving and waits for the receipt before exiting', async () => {
  const window = new EventTarget();
  const parent = new EventTarget();
  window.parent = parent;
  const messages = [];
  const port = { start() {}, close() {}, postMessage(message) { messages.push(message); } };
  const origin = 'https://fixture.invalid';
  const schema = 'trainerhub.game/v1';
  const sessionNonce = 'a'.repeat(64);
  const bridge = await LoadLocalModule('runtime/hubBridge.ts', {
    '../package.json': { version: '1.0.1' }, './soundManager': { DisposeAudioFeedback() {} },
  }, { window, document: { referrer: origin + '/practice' }, URL, Event, CustomEvent, performance });
  bridge.InstallHubBridge();
  window.dispatchEvent(Object.assign(new Event('message'), { source: parent, origin, ports: [port], data: {
    schema, type: 'init', gameId: 'visual-perception', version: '1.0.1', sessionNonce, language: 'en',
    escapeCommand: true, settings: { trialCount: 12 },
  } }));
  assert.equal(bridge.IsHubGame(), true);
  assert.equal(bridge.GetGameLanguage(), 'en');
  bridge.OnSavedSettings(settings => assert.equal(settings.trialCount, 12))();
  bridge.SaveGameSettings(defaultSettings);
  const { config, score } = BuildGameScore(defaultSettings, []);
  bridge.SendGameResult(config, score.summary, score.rounds);
  bridge.SendGameResult(config, score.summary, score.rounds);
  port.onmessage({ data: { schema, sessionNonce, type: 'saved', state: 'error' } });
  bridge.RetryGameSave();
  let exits = 0;
  bridge.RegisterGameEscape(() => 'results', { exit: () => exits++, focusRetry() {}, pause() {}, confirmExit() {} });
  port.onmessage({ data: { schema, sessionNonce, type: 'escape', requestId: 1 } });
  assert.equal(exits, 0);
  port.onmessage({ data: { schema, sessionNonce, type: 'saved', state: 'saved' } });
  assert.equal(exits, 1);
  assert.deepEqual(messages.map(m => m.type), ['ready','settings','result','retry','escape-ack']);
  assert.deepEqual(messages.map(m => m.sequence), [0,1,2,3,4]);
  assert.ok(messages.every(m => m.gameId === 'visual-perception' && m.sessionNonce === sessionNonce));
});

test('the results chart and detail table render in both languages with missing values and shared pages', async () => {
  const react = await import('react');
  const jsx = await import('react/jsx-runtime');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const statistics = await import('./scoreStatistics.ts');
  const { ScoreAnalysis } = await LoadLocalModule('ScoreAnalysis.tsx', {
    react, 'react/jsx-runtime': jsx, './scoreStatistics': statistics,
  });
  const rows = Array.from({ length: 51 }, (_, i) => ({
    size: i === 2 ? null : 60, shownSize: 60, distance: 150, shownDistance: 150, correct: 1, position: 2, target: 0, choice: 0,
  }));
  for (const [language, missing, next] of [['en','N/A','Next'],['zh','無','下一頁']]) {
    const symbols = language === 'en' ? ['Car'] : ['汽車'];
    const html = renderToStaticMarkup(react.createElement(ScoreAnalysis, { rounds: rows, language, symbols }));
    assert.ok(html.includes(language === 'en' ? 'Upper left' : '左上'));
    assert.ok(html.includes(symbols[0]));
    assert.match(html, /class="score-chart"/);
    assert.match(html, /class="score-pagination"/);
    assert.ok(html.includes(missing) && html.includes(next));
    assert.equal((html.match(/<tbody><tr>|<\/tr><tr>/g) ?? []).length, 50);
    assert.equal((html.match(/<circle /g) ?? []).length, 49);
  }
});

test('visual-perception Escape routes each screen, guards repeated presses and waits for result saving', () => {
  AssertGameEscape('visual-perception', 'VisualPerceptionGame', {
    nonPlay: [['running', 'feedback']],
    play: ['fixation', 'target', 'response'],
    controls: { copy: en, active: { current: true }, restoreStopFocus: { current: false } },
  });
});
