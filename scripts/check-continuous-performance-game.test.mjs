import { runInNewContext } from 'node:vm';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import assert from 'node:assert/strict';
import test from 'node:test';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, FakeClock, LoadGameModule } from './brain-r2-game-checks.mjs';

const gameId = 'continuous-performance';

test('CPT settings default to the single-letter version and reject values outside each range', async () => {
  const { defaultSettings, ValidateSettings, EstimatedSeconds } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { variant: 'x', trials: 150, targetPercent: 20, letterMs: 200, isiMs: 1000 });
  assert.equal(ValidateSettings(defaultSettings), true);
  assert.equal(EstimatedSeconds(defaultSettings), 180);
  for (const change of [{ variant: 'ax' }, { trials: 100 }, { trials: 400 }, { targetPercent: 10 }, { targetPercent: 30 }, { letterMs: 100 }, { letterMs: 500 }, { isiMs: 800 }, { isiMs: 2000 }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true, JSON.stringify(change));
  }
  for (const change of [{ variant: 'ab' }, { trials: 50 }, { trials: 175 }, { trials: 450 }, { targetPercent: 5 }, { targetPercent: 12 }, { targetPercent: 35 },
    { letterMs: 50 }, { letterMs: 120 }, { isiMs: 700 }, { isiMs: 1050 }, { isiMs: 2100 }, { trials: '150' }, { letterMs: NaN }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
});

test('the X version shows the planned share of X letters and never two X in a row', async () => {
  const { CreateCptTrials, CreateRandom, trialKinds } = await LoadGameModule(gameId, 'logic/cptTrials.ts');
  for (const seed of [1, 5, 42]) {
    const trials = CreateCptTrials({ variant: 'x', trials: 150, targetPercent: 20 }, CreateRandom(seed));
    assert.equal(trials.length, 150);
    assert.deepEqual(CreateCptTrials({ variant: 'x', trials: 150, targetPercent: 20 }, CreateRandom(seed)), trials, 'The same seed repeats the stream.');
    assert.equal(trials.filter(trial => trial.letter === 'X').length, 30);
    assert.ok(trials.every(trial => (trial.kind === trialKinds.target) === (trial.letter === 'X')));
    assert.ok(trials.every(trial => /^[A-Z]$/.test(trial.letter) && !'IOQ'.includes(trial.letter)), 'Letters easily mistaken for others are left out.');
    for (let index = 1; index < trials.length; index++) {
      assert.ok(!(trials[index].letter === 'X' && trials[index - 1].letter === 'X'), 'Targets stay separated.');
      assert.notEqual(trials[index].letter, trials[index - 1].letter, 'No letter repeats back to back.');
    }
  }
});

test('the A-then-X version marks only an X that follows an A as a target and includes both kinds of near-miss', async () => {
  const { CreateCptTrials, CreateRandom, trialKinds } = await LoadGameModule(gameId, 'logic/cptTrials.ts');
  for (const seed of [2, 9]) {
    const trials = CreateCptTrials({ variant: 'ax', trials: 200, targetPercent: 15 }, CreateRandom(seed));
    assert.equal(trials.length, 200);
    for (const [index, trial] of trials.entries()) {
      const afterA = trials[index - 1]?.letter === 'A';
      assert.equal(trial.kind === trialKinds.target, trial.letter === 'X' && afterA, `trial ${index}`);
      if (trial.letter === 'A') assert.equal(trial.kind, trialKinds.cue);
      if (trial.letter === 'X' && !afterA) assert.equal(trial.kind, trialKinds.bx);
      if (afterA && trial.letter !== 'X') assert.equal(trial.kind, trialKinds.ay);
      if (index && trial.letter !== 'X' && trial.letter !== 'A' && !afterA) assert.equal(trial.kind, trialKinds.filler);
    }
    assert.equal(trials.filter(trial => trial.kind === trialKinds.target).length, 30);
    assert.equal(trials.filter(trial => trial.kind === trialKinds.ay).length, 10);
    assert.equal(trials.filter(trial => trial.kind === trialKinds.bx).length, 10);
  }
});

test('the run shows each letter for its display time and keeps the first press inside each letter window', async () => {
  const { CptRun } = await LoadGameModule(gameId, 'logic/cptRun.ts', { './cptTrials': await LoadGameModule(gameId, 'logic/cptTrials.ts') });
  const clock = FakeClock();
  const events = [];
  let finished = null;
  const trials = [{ letter: 'B', kind: 0 }, { letter: 'X', kind: 1 }, { letter: 'C', kind: 0 }];
  const run = new CptRun(trials, { letterMs: 200, isiMs: 1000, leadInMs: 1000 },
    { show: (trial, index) => events.push(['show', trial.letter, index, clock.now()]), blank: () => events.push(['blank', clock.now()]) },
    clock, rows => { finished = rows; });
  run.start();
  run.respond();
  clock.advance(1000);
  clock.advance(150);
  clock.advance(1050 + 300);
  run.respond();
  run.respond();
  clock.advance(1200 - 300 + 900);
  run.respond();
  assert.equal(finished, null);
  clock.advance(300);
  assert.deepEqual(events, [['show', 'B', 0, 1000], ['blank', 1200], ['show', 'X', 1, 2200], ['blank', 2400], ['show', 'C', 2, 3400], ['blank', 3600]]);
  assert.deepEqual(finished, [
    { trial: 1, letterCode: 66, kind: 0, target: false, responded: false, rtMs: null },
    { trial: 2, letterCode: 88, kind: 1, target: true, responded: true, rtMs: 300 },
    { trial: 3, letterCode: 67, kind: 0, target: false, responded: true, rtMs: 900 },
  ]);
  assert.equal(clock.pending(), 0);
});

test('pause restarts the interrupted letter with a fresh clock and retains prior letters', async () => {
  const { CptRun } = await LoadGameModule(gameId, 'logic/cptRun.ts', { './cptTrials': await LoadGameModule(gameId, 'logic/cptTrials.ts') });
  const clock = FakeClock();
  const shown = [];
  let finished;
  const run = new CptRun([{ letter: 'B', kind: 0 }, { letter: 'X', kind: 1 }], { letterMs: 200, isiMs: 1000, leadInMs: 0 },
    { show: trial => shown.push(trial.letter), blank() {} }, clock, rows => { finished = rows; });
  run.start(); clock.advance(1200); clock.advance(100); run.respond(); run.pause(); clock.advance(5000); run.respond();
  assert.equal(finished, undefined);
  run.resume(); clock.advance(300); run.respond(); clock.advance(900);
  assert.deepEqual(shown, ['B', 'X', 'X']);
  assert.equal(finished.length, 2);
  assert.equal(finished[1].rtMs, 300);
});

test('stopping the run cancels every timer and ignores later presses', async () => {
  const { CptRun } = await LoadGameModule(gameId, 'logic/cptRun.ts', { './cptTrials': await LoadGameModule(gameId, 'logic/cptTrials.ts') });
  const clock = FakeClock();
  let finished = false;
  const run = new CptRun([{ letter: 'X', kind: 1 }, { letter: 'B', kind: 0 }], { letterMs: 200, isiMs: 1000, leadInMs: 1000 },
    { show() {}, blank() {} }, clock, () => { finished = true; });
  run.start();
  clock.advance(1100);
  run.stop();
  run.respond();
  clock.advance(10000);
  assert.equal(finished, false);
  assert.equal(clock.pending(), 0);
});

test('the summary separates hits, misses and false presses and reports sensitivity', async () => {
  const { SummarizeCpt } = await LoadGameModule(gameId, 'logic/cptScore.ts', { './cptTrials': await LoadGameModule(gameId, 'logic/cptTrials.ts') });
  const row = (kind, responded, rtMs = null) => ({ trial: 0, letterCode: 66, kind, target: kind === 1, responded, rtMs });
  const rows = [row(1, true, 400), row(1, true, 500), row(1, true, 600), row(1, false),
    row(0, true, 300), row(0, false), row(0, false), row(0, false), row(0, false), row(0, false), row(3, true, 350), row(4, false)];
  const summary = SummarizeCpt(rows);
  assert.deepEqual({ ...summary, dPrime: undefined }, { trials: 12, targets: 4, hits: 3, omissions: 1, commissions: 2,
    hitPercent: 75, falseAlarmPercent: 25, dPrime: undefined, meanHitRtMs: 500, hitRtSdMs: 100, nearMissPresses: 1, accuracyPercent: 75 });
  // Log-linear corrected rates: hits (3 + .5) / 5 and false presses (2 + .5) / 9.
  assert.ok(Math.abs(summary.dPrime - 1.11) < .01, String(summary.dPrime));
  assert.deepEqual(SummarizeCpt([]), { trials: 0, targets: 0, hits: 0, omissions: 0, commissions: 0, hitPercent: null, falseAlarmPercent: null,
    dPrime: null, meanHitRtMs: null, hitRtSdMs: null, nearMissPresses: 0, accuracyPercent: null });
});

test('CPT results save bounded numeric rows through the private channel', async () => {
  const scoreModule = await LoadGameModule(gameId, 'logic/cptScore.ts', { './cptTrials': await LoadGameModule(gameId, 'logic/cptTrials.ts') });
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/cptScore': scoreModule });
  const rows = [{ trial: 1, letterCode: 88, kind: 1, target: true, responded: true, rtMs: 420 },
    { trial: 2, letterCode: 66, kind: 0, target: false, responded: true, rtMs: 380 }];
  const score = BuildGameScore(rows);
  assert.deepEqual(score.rounds, [{ trial: 1, letterCode: 88, kind: 1, target: 1, responded: 1, correct: 1, rtMs: 420 },
    { trial: 2, letterCode: 66, kind: 0, target: 0, responded: 1, correct: 0, rtMs: 380 }]);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, { variant: 'x', trials: 150, targetPercent: 20, letterMs: 200, isiMs: 1000 }, score));
});

test('CPT owns its runtime, catalogue entry and results without Hub dependencies', async () => {
  await CheckGamePackaging(gameId, { component: 'ContinuousPerformanceGame', category: 'attention', version: '1.1.3' });
});

test('CPT private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('continuous-performance Escape routes each screen, guards repeated presses and waits for result saving', async () => {
  const read = file => readFile(new URL('../apps/rehabtrainerhub/games/continuous-performance/' + file, import.meta.url), 'utf8');
  const source = await read('ContinuousPerformanceGame.tsx');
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
      data: { ...header, type: 'init', gameId: 'continuous-performance', version, ...options } });
  };
  connect({ escapeCommand: true });
  const forward = requestId => port.onmessage({ data: { ...header, type: 'escape', requestId } });
  forward(1);
  assert.deepEqual(log.splice(0), [['ready', { escapeCommand: true }], ['escape-ack', { requestId: 1 }], ['exit', {}]]);
  const scope = {
    ...bridge, document, confirmingExit: false, phaseRef: { current: 'menu' }, pausedRef: { current: false },
    runRef: { current: {} },
    areaRef: { current: { dataset: { state: 'target' } } },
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
    [scope.areaRef.current.dataset, 'state', 'ready'],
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
  assert.doesNotMatch(await read('rules/CptTutorial.tsx'), /event\.key === 'Escape'/);
  assert.match(source, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(source, /'Saving…' : '正在儲存…'/);
});
