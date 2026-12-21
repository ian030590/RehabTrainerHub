import assert from 'node:assert/strict';
import test from 'node:test';
import { AssertGameEscape } from '../../../../scripts/game-result-contract.mjs';
import { createRequire, registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { defaultSettings, ValidateSettings } from './settings.ts';
import { RestoreSettings as Restore } from './runtime/settingsMemory.ts';
import { pairs, strokes } from './data/glyphs.ts';
import { AnswerTrial, BuildGameScore } from './score.ts';

const RestoreSettings = saved => Restore(saved, defaultSettings, ValidateSettings) ?? defaultSettings;
const directory = new URL('./', import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, resolve) {
    if (context.parentURL?.startsWith(directory) && specifier.startsWith('.') && specifier.endsWith('.js')) {
      return resolve(specifier.slice(0, -3) + '.ts', context);
    }
    return resolve(specifier, context);
  },
});
test.after(() => hooks.deregister());
const { CreateTrials, StrokeStyle } = await import('./trials.ts');

test('confirmed settings accept endpoints and exact steps, and reject malformed storage', () => {
  assert.deepEqual(defaultSettings, { level: 1, glyphSize: 240, optionGap: 128, questionCount: 10, shuffle: true, feedback: true });
  for (const [key, min, max, bad] of [['level', 1, 4, 1.5], ['glyphSize', 120, 400, 121],
    ['optionGap', 24, 320, 25], ['questionCount', 4, 30, 4.2]]) {
    for (const value of [min, max]) assert.ok(ValidateSettings({ ...defaultSettings, [key]: value }));
    for (const value of [min - 1, max + 1, bad, String(min), NaN]) {
      assert.equal(ValidateSettings({ ...defaultSettings, [key]: value }), false);
      assert.deepEqual(RestoreSettings({ feedback: false, [key]: value }), defaultSettings);
    }
  }
  assert.deepEqual(RestoreSettings({ level: 4, ignored: true }), { ...defaultSettings, level: 4 });
  assert.deepEqual(RestoreSettings({ shuffle: 1 }), defaultSettings);
});

test('the bank preserves all 50 pairs and contains exactly the used stroke outlines', () => {
  assert.equal(pairs.length, 50);
  assert.equal(pairs.map(p => p.a + p.b).join(' '),
    '人入 大太 千干 大犬 土士 未末 木本 木术 日目 日曰 口日 白百 白自 天夫 王玉 王主 牛午 田由 田甲 由申 刀力 己已 己巳 免兔 烏鳥 二三 口中 云去 止正 月用 今令 牙芽 方万 勺勿 又叉 夕歹 文丈 夫失 九丸 丙內 且目 貝見 冂几 了子 中申 古舌 矢失 市巿 戊戌 戌戍');
  const used = new Set(pairs.flatMap(pair => [pair.a, pair.b]));
  assert.equal(used.size, 84);
  assert.deepEqual(new Set(Object.keys(strokes)), used);
  for (const [index, pair] of pairs.entries()) {
    assert.equal(pair.id, index + 1);
    for (const [glyph, hints] of [[pair.a, pair.hintA], [pair.b, pair.hintB]]) {
      assert.ok(strokes[glyph].every(path => /^M .+Z$/.test(path)));
      assert.ok(hints.every(i => Number.isInteger(i) && i > 0 && i <= strokes[glyph].length));
    }
  }
});

test('pair order can be fixed while target and side are still randomized independently', () => {
  const settings = { ...defaultSettings, questionCount: 30, shuffle: false };
  const rolls = [0.1, 0.8, 0.9, 0.2];
  let index = 0;
  const trials = CreateTrials(settings, () => rolls[index++ % rolls.length]);
  assert.deepEqual(trials.map(t => t.pair.id), pairs.slice(0, 30).map(p => p.id));
  assert.deepEqual([trials[0].answer, trials[0].options, trials[1].answer, trials[1].options], ['人', ['入', '人'], '太', ['太', '大']]);
  const shuffled = CreateTrials({ ...settings, shuffle: true }, () => 0);
  assert.equal(new Set(shuffled.map(t => t.pair.id)).size, 30);
  assert.notDeepEqual(shuffled.map(t => t.pair.id), trials.map(t => t.pair.id));
});

test('only the specified one-based choice strokes get the level hint', () => {
  for (const [level, color, width] of [[1, true, 0], [2, false, 92], [3, false, 44], [4, false, 0]]) {
    assert.deepEqual(StrokeStyle(level, [2], 2), { red: color, width });
    assert.deepEqual(StrokeStyle(level, [2], 1), { red: false, width: 0 });
    assert.deepEqual(StrokeStyle(level, [], 2), { red: false, width: 0 });
  }
});

test('reaction time starts at choice reveal, and all answered trials enter the mean', () => {
  const settings = { ...defaultSettings, shuffle: false, questionCount: 4 };
  const trials = CreateTrials(settings, () => 0);
  const rows = trials.map((trial, i) => AnswerTrial(trial, i === 2 ? trial.options[1] : trial.answer, 5000, 5000 + i * 1000, { ...settings, level: i + 1 }));
  const { config, score } = BuildGameScore(settings, rows);
  assert.deepEqual(config, settings);
  assert.deepEqual(score.summary, { accuracy: 75, correctCount: 3, questionCount: 4, meanSeconds: 1.5 });
  assert.deepEqual(score.rounds[2], { trial: 3, pairId: 3, first: 21315, second: 24178,
    answer: 21315, chosen: 24178, correct: 0, reactionSeconds: 2, level: 3, glyphSize: 240, optionGap: 128, feedback: 1 });
  assert.ok(score.rounds.every(row => Object.values(row).every(Number.isFinite)));
  assert.throws(() => AnswerTrial(trials[0], 'X', 0, 1, settings), RangeError);
  assert.throws(() => BuildGameScore(settings, rows.slice(1)), RangeError);
});

const require = createRequire(import.meta.url);

function Load(name, dependencies) {
  const source = readFileSync(new URL(name, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { fileName: name, compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, id => dependencies[id] ?? require(id));
  return exports;
}

test('the cue and options are distinct screens, using the same glyph outlines in both languages', async () => {
  const trial = CreateTrials({ ...defaultSettings, shuffle: false }, () => 0)[0];
  const { Glyph } = Load('./Glyph.tsx', {
    './data/glyphs': await import('./data/glyphs.ts'), './trials': await import('./trials.ts'),
  });
  for (const lang of ['en', 'zh']) {
    const { [lang]: copy } = await import(`./i18n/${lang}.ts`);
    const { TrialView } = Load('./TrialView.tsx', { './Glyph': { Glyph }, './i18n/useT': { useT: () => ({ copy, lang }) } });
    const render = (stage, answer = null) => renderToStaticMarkup(TrialView({ trial, stage, answer, settings: defaultSettings, isLast: false }));
    const cue = render('cue');
    assert.equal((cue.match(/<svg\b/g) ?? []).length, 1);
    assert.ok(cue.includes(copy.reveal) && !cue.includes(copy.choose));
    assert.ok(!cue.includes('class="hint-stroke"'));
    const choices = render('options');
    assert.equal((choices.match(/<svg\b/g) ?? []).length, 2);
    assert.equal((choices.match(/class="hint-stroke"/g) ?? []).length, 2);
    assert.ok(choices.includes(copy.choose) && !choices.includes(copy.reveal));
    const feedback = render('feedback', { chosen: '入'.codePointAt(0), correct: 0, reactionSeconds: 0.312 });
    assert.ok(feedback.includes(copy.wrong('人')) && feedback.includes(copy.next));
    assert.equal((feedback.match(/disabled=""/g) ?? []).length, 2);
  }
});

test('the spotlight moves from a single cue to a choice and then the question counter', async () => {
  const { GetTutorialSteps } = await import('./rules/tutorialSteps.ts');
  for (const language of ['en', 'zh']) {
    assert.deepEqual(GetTutorialSteps(language).map(step => step.target), ['.cue-glyph', '.glyph-options button:first-child', '.question-progress']);
  }
});

test('the private port sends one result, retries its save and releases a queued return', async () => {
  const window = new EventTarget();
  window.parent = new EventTarget();
  const document = { referrer: 'https://fixture.invalid/lobby/', fullscreenElement: null };
  const { runInNewContext } = await import('node:vm');
  const file = new URL('./runtime/hubBridge.ts', import.meta.url);
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const bridge = {};
  const version = '1.0.0';
  runInNewContext(outputText, {
    exports: bridge, window, document, Event, CustomEvent, URL, performance,
    require: id => id === '../package.json' ? { version } : { DisposeAudioFeedback() {} },
  });
  bridge.InstallHubBridge();
  const sent = [];
  const port = new EventTarget();
  port.start = () => {};
  port.close = () => {};
  port.postMessage = message => sent.push(message);
  const schema = 'trainerhub.game/v1';
  const sessionNonce = 'a'.repeat(64);
  const settings = { ...defaultSettings, questionCount: 4, shuffle: false };
  const init = Object.assign(new Event('message'), {
    data: { type: 'init', gameId: 'glyph-discrimination', version, schema, sessionNonce, settings, language: 'en', escapeCommand: true },
    origin: new URL(document.referrer).origin, source: window.parent, ports: [port],
  });
  window.dispatchEvent(init);
  assert.ok(bridge.IsHubGame());
  assert.equal(bridge.GetGameLanguage(), 'en');
  const unsubscribe = bridge.OnSavedSettings(saved => assert.deepEqual(saved, settings));
  bridge.SaveGameSettings(settings);
  bridge.SendGameEvent('active');
  const answers = CreateTrials(settings, () => 0).map(t => AnswerTrial(t, t.answer, 0, 1200, settings));
  const { config, score } = BuildGameScore(settings, answers);
  bridge.SendGameResult(config, score.summary, score.rounds);
  bridge.SendGameResult(config, score.summary, score.rounds);
  const state = value => port.onmessage({ data: { schema, sessionNonce, type: 'saved', state: value } });
  state('error');
  bridge.RetryGameSave();
  let exits = 0;
  const removeEscape = bridge.RegisterGameEscape(() => 'results', { exit: () => { exits++; } });
  port.onmessage({ data: { schema, sessionNonce, type: 'escape', requestId: 1 } });
  assert.equal(exits, 0);
  state('saved');
  assert.equal(exits, 1);
  assert.deepEqual(sent.map(m => m.type), ['ready', 'settings', 'active', 'result', 'retry', 'escape-ack']);
  assert.deepEqual(sent.map(m => m.sequence), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(structuredClone(sent[3].payload), { config, score });
  removeEscape();
  unsubscribe();
});

test('glyph-discrimination Escape routes each screen, guards repeated presses and waits for result saving', () => {
  AssertGameEscape('glyph-discrimination', 'GlyphDiscriminationGame', {
    nonPlay: ['edit', ['running', 'feedback']],
    play: ['cue', 'options'],
    controls: { pausedAt: { current: 0 }, revealedAt: { current: 0 },
      focusedAfterPause: { current: false }, requestFullscreen() {} },
  });
});
