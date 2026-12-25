import assert from 'node:assert/strict';
import test from 'node:test';
import { AssertGameEscape } from '../../../../scripts/game-result-contract.mjs';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import ts from 'typescript';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CalculateScoreStatistics } from './scoreStatistics.ts';

const require = createRequire(import.meta.url);
function LoadModule(path, overrides = {}, globals = {}) {
  const compiled = { exports: {} };
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } });
  new Function('module', 'exports', 'require', ...Object.keys(globals), outputText)(compiled, compiled.exports,
    name => overrides[name] ?? require(name), ...Object.values(globals));
  return compiled.exports;
}
import { defaultSettings, ValidateSettings } from './settings.ts';
import { MakeField, SelectDigit, sizePixels } from './search.ts';
import { BuildGameScore } from './score.ts';
import { RestoreSettings } from './runtime/settingsMemory.ts';

function Seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

test('the seven archived defaults and closed ranges restore only known settings', () => {
  assert.deepEqual(defaultSettings, { targetDigit: 6, targetCount: 3, distractorCount: 20,
    digitSize: 'md', digitAppearance: 'plain', targetDistribution: 'random', totalRounds: 5 });
  for (const [key, low, high] of [['targetDigit', 0, 9], ['targetCount', 1, 10], ['distractorCount', 1, 60], ['totalRounds', 1, 20]]) {
    for (const value of [low, high]) assert.ok(ValidateSettings({ ...defaultSettings, [key]: value }));
    for (const value of [low - 1, high + 1, low + .5, String(low), NaN]) {
      assert.equal(ValidateSettings({ ...defaultSettings, [key]: value }), false);
    }
  }
  for (const key of ['digitSize', 'digitAppearance', 'targetDistribution']) {
    assert.equal(ValidateSettings({ ...defaultSettings, [key]: 'invalid' }), false);
  }
  assert.equal(RestoreSettings({ totalRounds: 21 }, defaultSettings, ValidateSettings), null);
  assert.deepEqual(RestoreSettings({ targetDigit: 0, extra: 'discard' }, defaultSettings, ValidateSettings),
    { ...defaultSettings, targetDigit: 0 });
  assert.deepEqual(sizePixels, { sm: 36, md: 48, lg: 64 });
});

test('the settings dialog and form share a viewport height cap with a scrollable middle row', () => {
  const css = postcss.parse(readFileSync(new URL('./game.css', import.meta.url), 'utf8'));
  function Value(selector, property) {
    let value;
    css.each(rule => {
      if (rule.type === 'rule' && rule.selectors.includes(selector)) {
        rule.walkDecls(property, declaration => { value = declaration.value; });
      }
    });
    return value;
  }
  assert.equal(Value('.training-config', 'max-height'), 'calc(100dvh - 32px)');
  assert.equal(Value('.game-settings-dialog', 'max-height'), Value('.training-config', 'max-height'));
  assert.equal(Value('.training-config', 'grid-template-rows'), 'auto minmax(0, 1fr) auto');
  assert.equal(Value('.training-config-body', 'overflow'), 'auto');
});

test('ten distinct target identities, sixty other digits and no unreachable items in crowded fields', () => {
  for (const [width, height] of [[768, 576], [342, 256], [772, 579], [1280, 720]]) {
    for (const digitAppearance of ['plain', 'train', 'car', 'airplane']) {
      const settings = { ...defaultSettings, targetCount: 10, distractorCount: 60, digitSize: 'lg', digitAppearance };
      const { items, size } = MakeField(settings, width, height, Seeded(12));
      assert.equal(items.length, 70);
      assert.equal(new Set(items.map(item => item.id)).size, 70);
      assert.equal(items.filter(item => item.value === settings.targetDigit).length, 10);
      for (const [index, item] of items.entries()) {
        assert.ok(Number.isInteger(item.value) && item.value >= 0 && item.value <= 9);
        assert.ok(item.x >= size / 2 && item.x <= width - size / 2 + .001);
        assert.ok(item.y >= size / 2 && item.y <= height - size / 2 + .001);
        assert.ok(Math.hypot(item.x - width / 2, item.y - height / 2) >= size / 2 + 10);
        for (const other of items.slice(0, index)) {
          assert.ok(Math.max(Math.abs(item.x - other.x), Math.abs(item.y - other.y)) >= size - .001);
        }
      }
    }
  }
});

test('targets follow the selected geometric distribution, independent of their appearance', () => {
  for (const targetDistribution of ['cardinal', 'peripheral', 'random']) {
    const settings = { ...defaultSettings, distractorCount: 1, targetDistribution };
    for (let seed = 1; seed <= 40; seed++) {
      const { items, size } = MakeField(settings, 768, 576, Seeded(seed));
      assert.equal(size, 48);
      for (const { x, y } of items.filter(item => item.value === 6)) {
        const dx = x - 384, dy = y - 288, radius = Math.hypot(dx, dy);
        assert.ok(radius >= 64);
        if (targetDistribution === 'cardinal') {
          assert.ok(Math.atan2(Math.min(Math.abs(dx), Math.abs(dy)), Math.max(Math.abs(dx), Math.abs(dy))) <= Math.PI / 9);
        }
        if (targetDistribution === 'peripheral') {
          const limit = Math.min(360 / Math.abs(dx / radius), 264 / Math.abs(dy / radius));
          assert.ok(radius >= 64 + .6 * (limit - 64) - 1e-8);
        }
      }
    }
  }
});

test('repeated distractor clicks count, repeat target clicks and clicks after completion do nothing', () => {
  const items = [{ id: 0, value: 6 }, { id: 1, value: 2 }, { id: 2, value: 6 }];
  let progress = { found: [], wrongClicks: 0, elapsedMs: null };
  for (const [id, time] of [[1, 100], [0, 150], [0, 180], [1, 200], [2, 1234], [1, 1300]]) {
    progress = SelectDigit(items, defaultSettings.targetDigit, progress, id, time);
  }
  assert.deepEqual(progress, { found: [0, 2], wrongClicks: 2, elapsedMs: 1234 });
});

test('the session aggregates only completed rounds and preserves timing precision in seconds', () => {
  const settings = { ...defaultSettings, totalRounds: 2 };
  const rows = [{ completionSeconds: 1.234, targetCount: 3, wrongClicks: 2 },
    { completionSeconds: 2.346, targetCount: 3, wrongClicks: 0 }];
  const { config, score } = BuildGameScore(settings, rows);
  assert.deepEqual(config, settings);
  assert.deepEqual(score.rounds, rows);
  assert.equal(score.gameId, 'digit-search');
  assert.equal(score.schema, 'rehab-trainer.game-score/v1');
  assert.deepEqual(score.summary, { completedRounds: 2, totalTargets: 6, wrongClicks: 2, meanCompletionSeconds: 1.79 });
  assert.throws(() => BuildGameScore(settings, rows.slice(1)));
  assert.throws(() => BuildGameScore(settings, [rows[0], { ...rows[1], completionSeconds: NaN }]));
});

test('manual rest works after the last round too, and only advancing the last round finishes', async () => {
  const { AdvanceRound } = await import('./search.ts');
  assert.equal(AdvanceRound(1, 5), 'fixation');
  assert.equal(AdvanceRound(4, 5), 'fixation');
  assert.equal(AdvanceRound(5, 5), 'results');
  assert.equal(AdvanceRound(1, 1), 'results');
});

test('English and Chinese spotlight steps reference the live fixation, example and search controls', async () => {
  const { GetTutorialSteps } = await import('./rules/tutorialSteps.ts');
  for (const lang of ['en', 'zh']) {
    const steps = GetTutorialSteps(lang, 8);
    assert.deepEqual(steps.map(step => step.target), ['.fixation-dot', '.example-digit', '.search-start']);
    assert.ok(steps.some(step => step.text.includes('8')));
    assert.ok(steps.every(step => step.title.length && step.text.length && step.place.length));
  }
});

test('rendered results show the recorded seconds, target counts and errors without inventing timeouts', async () => {
  const { ScoreAnalysis } = LoadModule('./ScoreAnalysis.tsx', { './scoreStatistics': { CalculateScoreStatistics } });
  const rows = [{ completionSeconds: 1.25, wrongClicks: 2, targetCount: 3 }, { completionSeconds: 3, wrongClicks: 0, targetCount: 3 }];
  for (const language of ['zh', 'en']) {
    const markup = renderToStaticMarkup(createElement(ScoreAnalysis, { rounds: rows, language }));
    assert.match(markup, /<svg[^>]+role="img"/);
    assert.match(markup, /<td>1<\/td><td>1.25<\/td><td>3<\/td><td>2<\/td>/);
    assert.match(markup, /<td>2<\/td><td>3<\/td><td>3<\/td><td>0<\/td>/);
    assert.ok(!/timeout|逾時/i.test(markup), 'Search rounds have no time limit.');
  }
});

test('all three vehicle skins keep the value as local SVG text and plain digits use text only', () => {
  const { DigitGlyph } = LoadModule('./DigitGlyph.tsx');
  for (const appearance of ['plain', 'car', 'airplane', 'train']) {
    const markup = renderToStaticMarkup(createElement(DigitGlyph, { appearance, value: 0 }));
    assert.match(markup, appearance === 'plain' ? /<span[^>]*>0<\/span>/ : /<text[^>]+>0<\/text>/);
    assert.doesNotMatch(markup, /<image|<img|href=/);
  }
});

test('the private bridge sends settings and one result, retries the same save and honours the Escape save guard', () => {
  const window = Object.assign(new EventTarget(), { parent: {} });
  const origin = 'https://hub.invalid';
  const bridge = LoadModule('./runtime/hubBridge.ts', {
    '../package.json': { version: '1.0.1' }, './soundManager': { DisposeAudioFeedback() {} },
  }, { window, document: { referrer: origin } });
  const sent = [];
  const port = { start() {}, close() {}, postMessage: message => sent.push(message) };
  const header = { schema: 'trainerhub.game/v1', gameId: 'digit-search', version: '1.0.1', sessionNonce: '0'.repeat(64) };
  bridge.InstallHubBridge();
  window.dispatchEvent(Object.assign(new Event('message'), {
    source: window.parent, origin, ports: [port], data: { ...header, type: 'init', escapeCommand: true,
      settings: { targetDigit: 4 }, language: 'en' },
  }));
  assert.equal(bridge.GetGameLanguage(), 'en');
  bridge.OnSavedSettings(saved => assert.equal(saved.targetDigit, 4))();
  bridge.SaveGameSettings(defaultSettings);
  const { config, score } = BuildGameScore({ ...defaultSettings, totalRounds: 1 }, [{ completionSeconds: .25, targetCount: 3, wrongClicks: 4 }]);
  bridge.SendGameResult(config, score.summary, score.rounds);
  bridge.SendGameResult(config, score.summary, score.rounds);
  const actions = [];
  const stop = bridge.RegisterGameEscape(() => 'results', {
    pause() {}, confirmExit() {}, exit: () => actions.push('exit'), focusRetry: () => actions.push('retry'),
  });
  const reply = fields => port.onmessage({ data: { schema: header.schema, sessionNonce: header.sessionNonce, ...fields } });
  reply({ type: 'escape', requestId: 1 });
  assert.deepEqual(actions, []);
  reply({ type: 'saved', state: 'error' });
  assert.deepEqual(actions, ['retry']);
  bridge.RetryGameSave();
  reply({ type: 'saved', state: 'saved' });
  assert.deepEqual(sent.map(message => message.type), ['ready', 'settings', 'result', 'escape-ack', 'retry']);
  assert.deepEqual(sent.map(message => message.sequence), [0, 1, 2, 3, 4]);
  assert.deepEqual(sent[2].payload, { config, score });
  stop();
});

test('digit-search Escape routes each screen, guards repeated presses and waits for result saving', () => {
  AssertGameEscape('digit-search', 'DigitSearchGame', {
    nonPlay: ['fixation', 'feedback', 'resting'],
    controls: { pausedPhase: { current: 'running' }, pausedAt: { current: 0 },
      startedAt: { current: 0 }, restoreStop: { current: false } },
  });
});

test('on a phone the field grows while the round card shows, so its buttons need no scrolling', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('./game.css', import.meta.url), 'utf8');
  assert.match(css, /\.search-field:has\(\.round-feedback\) \{ min-height: 21rem; \}/);
});
