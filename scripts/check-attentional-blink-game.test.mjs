import { runInNewContext } from 'node:vm';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import assert from 'node:assert/strict';
import test from 'node:test';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, FakeClock, LoadGameModule } from './brain-r2-game-checks.mjs';

const gameId = 'attentional-blink';
const LoadLogic = async () => LoadGameModule(gameId, 'logic/blink.ts');

test('attentional blink settings keep lags balanced and reject values outside each range', async () => {
  const { defaultSettings, ValidateSettings, EstimatedSeconds } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { trials: 36, itemMs: 100 });
  assert.equal(ValidateSettings(defaultSettings), true);
  assert.equal(EstimatedSeconds(defaultSettings), 238);
  for (const change of [{ trials: 24 }, { trials: 72 }, { itemMs: 80 }, { itemMs: 150 }]) assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true);
  for (const change of [{ trials: 12 }, { trials: 30 }, { trials: 84 }, { itemMs: 70 }, { itemMs: 95 }, { itemMs: 160 }, { trials: '36' }, { itemMs: NaN }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
});

test('each trial hides two different digits in a stream of letters at one of six lags, equally often', async () => {
  const { CreateBlinkTrials, CreateRandom, lags, streamLength } = await LoadLogic();
  assert.deepEqual(lags, [1, 2, 3, 4, 6, 8]);
  for (const seed of [1, 4, 77]) {
    const trials = CreateBlinkTrials(36, CreateRandom(seed));
    assert.deepEqual(CreateBlinkTrials(36, CreateRandom(seed)), trials, 'The same seed repeats the trials.');
    assert.equal(trials.length, 36);
    for (const lag of lags) assert.equal(trials.filter(trial => trial.lag === lag).length, 6);
    for (const trial of trials) {
      assert.equal(trial.items.length, streamLength);
      assert.ok(trial.t1Index >= 4 && trial.t1Index <= 7);
      assert.equal(trial.items[trial.t1Index], String(trial.t1));
      assert.equal(trial.items[trial.t1Index + trial.lag], String(trial.t2));
      assert.notEqual(trial.t1, trial.t2);
      assert.ok(trial.t1 >= 2 && trial.t1 <= 9 && trial.t2 >= 2 && trial.t2 <= 9);
      const digits = trial.items.filter(item => /\d/.test(item));
      assert.equal(digits.length, 2, 'Only the two targets are digits.');
      assert.ok(trial.items.every(item => /^[2-9]$/.test(item) || /^[ACDEFHJKLMNPRTUVWXY]$/.test(item)), 'Letters that look like digits are left out.');
      for (let index = 1; index < trial.items.length; index++) assert.notEqual(trial.items[index], trial.items[index - 1]);
    }
  }
});

test('the stream shows each item at its planned time without drift, then blanks and hands over to the answers', async () => {
  const { PlayStream } = await LoadLogic();
  const clock = FakeClock();
  const events = [];
  let ended = 0;
  PlayStream(['A', '7', 'C'], 100, { show: (item, index) => events.push([item, index, clock.now()]), blank: () => events.push(['blank', clock.now()]) },
    clock, () => { ended++; });
  clock.advance(350);
  assert.deepEqual(events, [['A', 0, 0], ['7', 1, 100], ['C', 2, 200], ['blank', 300]]);
  assert.equal(ended, 1);
  assert.equal(clock.pending(), 0);
});

test('stopping the stream cancels its timers', async () => {
  const { PlayStream } = await LoadLogic();
  const clock = FakeClock();
  let ended = 0;
  const stop = PlayStream(['A', 'B', 'C'], 100, { show() {}, blank() {} }, clock, () => { ended++; });
  clock.advance(150);
  stop();
  clock.advance(1000);
  assert.equal(ended, 0);
  assert.equal(clock.pending(), 0);
});

test('pausing replays the interrupted stream, discards a partial answer and retains completed rounds', async () => {
  const { BlinkRun } = await LoadLogic();
  const clock = FakeClock();
  const shown = [];
  let finished;
  const trials = [{ lag: 1, t1: 2, t2: 3, t1Index: 0, items: ['2', '3'] }, { lag: 1, t1: 4, t2: 5, t1Index: 0, items: ['4', '5'] }];
  const run = new BlinkRun(trials, { fixationMs: 50, itemMs: 100, feedbackMs: 50 }, {
    fixation() {}, show: item => shown.push(item), blank() {}, step() {}, feedback() {},
  }, clock, rows => { finished = rows; });
  run.start(); clock.advance(250); run.answer(2); run.answer(3); clock.advance(50);
  clock.advance(250); run.answer(4); run.pause(); clock.advance(2000); run.answer(5);
  assert.equal(finished, undefined);
  run.resume(); clock.advance(250); run.answer(4); run.answer(5); clock.advance(50);
  assert.deepEqual(shown, ['2', '3', '4', '5', '4', '5']);
  assert.equal(finished.length, 2);
  assert.deepEqual(finished.map(row => [row.t1Response, row.t2Response]), [[2, 3], [4, 5]]);
});

test('answers score each digit and the summary reports second-digit accuracy when the first was right', async () => {
  const { ScoreBlinkTrial, SummarizeBlink } = await LoadLogic();
  const trial = (lag, t1, t2) => ({ lag, t1, t2, t1Index: 5, items: [] });
  const rows = [
    ScoreBlinkTrial(trial(2, 3, 7), 1, 3, 4),
    ScoreBlinkTrial(trial(2, 5, 8), 2, 5, 8),
    ScoreBlinkTrial(trial(8, 4, 6), 3, 4, 6),
    ScoreBlinkTrial(trial(8, 9, 2), 4, 9, 2),
    ScoreBlinkTrial(trial(1, 6, 3), 5, 2, 3),
  ];
  assert.deepEqual(rows[0], { trial: 1, lag: 2, t1Position: 6, t1: 3, t2: 7, t1Response: 3, t2Response: 4, t1Correct: true, t2Correct: false });
  assert.deepEqual(SummarizeBlink(rows), { trials: 5, t1AccuracyPercent: 80, t2GivenT1Percent: 75, lag1Percent: null, lag2Percent: 50, lag3Percent: null,
    lag4Percent: null, lag6Percent: null, lag8Percent: 100, blinkDepthPercent: 50 });
  assert.deepEqual(SummarizeBlink([]), { trials: 0, t1AccuracyPercent: null, t2GivenT1Percent: null, lag1Percent: null, lag2Percent: null, lag3Percent: null,
    lag4Percent: null, lag6Percent: null, lag8Percent: null, blinkDepthPercent: null });
});

test('attentional blink results save bounded numeric rows through the private channel', async () => {
  const logic = await LoadLogic();
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/blink': logic });
  const score = BuildGameScore([{ trial: 1, lag: 3, t1Position: 6, t1: 3, t2: 7, t1Response: 3, t2Response: 7, t1Correct: true, t2Correct: true }]);
  assert.deepEqual(score.rounds, [{ trial: 1, lag: 3, t1Position: 6, t1: 3, t2: 7, t1Response: 3, t2Response: 7, t1Correct: 1, t2Correct: 1 }]);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, { trials: 36, itemMs: 100 }, score));
});

test('attentional blink owns its runtime, catalogue entry and results without Hub dependencies', async () => {
  await CheckGamePackaging(gameId, { component: 'AttentionalBlinkGame', category: 'attention', version: '1.1.4' });
});

test('attentional blink private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('attentional-blink Escape routes each screen, guards repeated presses and waits for result saving', async () => {
  const read = file => readFile(new URL('../apps/rehabtrainerhub/games/attentional-blink/' + file, import.meta.url), 'utf8');
  const source = await read('AttentionalBlinkGame.tsx');
  const tree = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let effect;
  let retryEffect;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'useLayoutEffect'
      && node.arguments[0].getText(tree).includes("saveState === 'error'")) retryEffect = node.arguments[0].getText(tree);
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'useLayoutEffect'
      && node.arguments[0].getText(tree).includes('RegisterGameEscape(')) effect = node.arguments[0].getText(tree);
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(effect, 'The game registers its own Escape actions.');
  const listeners = new Map();
  const log = [];
  let now = 0;
  const window = { parent: {}, dispatchEvent() {},
    addEventListener(type, handler, capture) {
      if (type === 'keydown') assert.equal(capture, true);
      listeners.set(type, handler);
    },
    removeEventListener: type => listeners.delete(type),
  };
  const document = Object.assign(new EventTarget(), { referrer: 'https://trainerhub.cc/' });
  const bridge = {};
  const { version } = JSON.parse(await read('package.json'));
  const { outputText } = ts.transpileModule(await read('runtime/hubBridge.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const header = { schema: 'trainerhub.game/v1', sessionNonce: 'a'.repeat(64) };
  const port = { start() {}, postMessage: message => log.push([message.type, { ...message.payload }]) };
  const connect = options => {
    runInNewContext(outputText, { exports: bridge, window, document, URL, Event, CustomEvent, performance: { now: () => now },
      require: name => name.endsWith('package.json') ? { version } : { DisposeAudioFeedback() {} },
    });
    bridge.InstallHubBridge();
    listeners.get('message')({ source: window.parent, origin: 'https://trainerhub.cc', ports: [port],
      data: { ...header, type: 'init', gameId: 'attentional-blink', version, ...options } });
  };
  connect({ escapeCommand: true });
  const forward = requestId => port.onmessage({ data: { ...header, type: 'escape', requestId } });
  forward(1);
  assert.deepEqual(log.splice(0), [['ready', { escapeCommand: true }], ['escape-ack', { requestId: 1 }], ['exit', {}]]);
  const scope = {
    ...bridge, document, confirmingExit: false, phaseRef: { current: 'menu' }, pausedRef: { current: false },
    runRef: { current: {} },
    step: 'stream',
    endingRef: { current: false }, setFullscreenInterrupted() {},
    pause: () => { scope.pausedRef.current = true; log.push('pause'); },
    exit: () => log.push('exit'), setConfirmingExit: value => { scope.confirmingExit = value; },
    continueRef: { current: { focus: () => log.push('continue') } },
    retryRef: { current: { focus: () => log.push('retry') } }, focusRetryOnMount: { current: false },
  };
  const unregister = runInNewContext('(' + effect + ')()', scope);
  const key = (repeat = false) => {
    const event = new Event('keydown', { cancelable: true });
    Object.assign(event, { key: 'Escape', repeat });
    listeners.get('keydown')(event);
    assert.ok(event.defaultPrevented);
  };
  const phase = value => { scope.phaseRef.current = value; };
  for (const screen of ['menu', 'rules']) {
    phase(screen); now += 500; key();
    assert.deepEqual(log.splice(0), ['exit'], screen);
  }
  phase('running');
  for (const [target, property, value] of [
    [scope, 'step', 'feedback'],
    [scope.runRef, 'current', null],
  ]) {
    const previous = target[property];
    target[property] = value; now += 500; key();
    assert.deepEqual(log.splice(0), ['exit'], String(value));
    target[property] = previous;
  }
  now += 500; key(true);
  assert.deepEqual(log, []);
  forward(2);
  assert.deepEqual(log.splice(0), [['escape-ack', { requestId: 2 }], 'pause']);
  now += 499; forward(3); forward(3);
  assert.deepEqual(log.splice(0), [['escape-ack', { requestId: 3 }]]);
  now++; key();
  assert.equal(scope.confirmingExit, true);
  assert.deepEqual(log.splice(0), ['continue']);
  now += 500; forward(4);
  assert.deepEqual(log.splice(0), [['escape-ack', { requestId: 4 }], 'exit']);
  phase('results'); scope.pausedRef.current = false;
  bridge.SendGameResult({}, {}, []);
  log.length = 0;
  const saved = state => port.onmessage({ data: { ...header, type: 'saved', state } });
  now += 500; forward(5); saved('saving');
  assert.deepEqual(log.splice(0), [['escape-ack', { requestId: 5 }]]);
  const retryButton = scope.retryRef.current;
  scope.retryRef.current = null;
  saved('error');
  assert.deepEqual(log, []);
  assert.equal(scope.focusRetryOnMount.current, true);
  scope.retryRef.current = retryButton;
  scope.phase = 'results';
  scope.saveState = 'error';
  runInNewContext('(' + retryEffect + ')()', scope);
  assert.deepEqual(log.splice(0), ['retry']);
  assert.equal(scope.focusRetryOnMount.current, false);
  now += 500; key();
  assert.deepEqual(log.splice(0), ['retry']);
  bridge.RetryGameSave();
  assert.deepEqual(log.splice(0), [['retry', {}]]);
  now += 500; key();
  assert.deepEqual(log, []);
  saved('saved');
  assert.deepEqual(log.splice(0), ['exit']);
  now += 500; key();
  assert.deepEqual(log.splice(0), ['exit']);
  unregister();
  assert.equal(listeners.has('keydown'), false);
  connect({ mode: 'standalone' });
  forward(1);
  assert.deepEqual(log.splice(0), [['ready', {}]], 'A legacy launcher does not negotiate forwarded Esc.');
  bridge.SendGameResult({}, {}, []);
  log.length = 0;
  const closeStandalone = bridge.RegisterGameEscape(() => 'results', { exit: () => log.push('exit') });
  key();
  assert.deepEqual(log.splice(0), ['exit'], 'A standalone result exits without a Hub save.');
  closeStandalone();
  assert.match(source, /role="status"[^\n]+Press Esc again to end the game[^\n]+再按一次 Esc 結束遊戲/);
  assert.match(source, /const resume =[\s\S]*?setConfirmingExit\(false\)/);
  assert.match(source, /saveState === 'error' && focusRetryOnMount\.current[\s\S]*?retryRef\.current\?\.focus\(\)/);
  assert.doesNotMatch(await read('runtime/tour.ts'), /event\.key === 'Escape'/);
  assert.doesNotMatch(await read('rules/BlinkTutorial.tsx'), /event\.key === 'Escape'/);
  assert.match(source, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(source, /'Saving…' : '正在儲存…'/);
});
