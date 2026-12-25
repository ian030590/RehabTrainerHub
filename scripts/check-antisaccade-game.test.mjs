import { runInNewContext } from 'node:vm';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import assert from 'node:assert/strict';
import test from 'node:test';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, FakeClock, LoadGameModule } from './brain-r2-game-checks.mjs';

const gameId = 'antisaccade';
const LoadTrials = async () => LoadGameModule(gameId, 'logic/antisaccadeTrials.ts', { '../settings': await LoadGameModule(gameId, 'settings.ts') });

test('Antisaccade keeps the original arrow time, counted items and 22 practice items', async () => {
  const { defaultSettings, ValidateSettings, EstimatedSeconds, practiceItems } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { exposureMs: 150, rounds: 90, practice: true });
  assert.equal(practiceItems, 22);
  assert.equal(ValidateSettings(defaultSettings), true);
  // Each item: 0.5 s cross, 0.225 s square, the arrow, then 1 s of mask; practice adds 0.8 s of feedback and a 3 s break.
  assert.equal(EstimatedSeconds(defaultSettings), Math.round((1500 + 112 * 1875 + 22 * 800 + 3000) / 1000));
  assert.equal(EstimatedSeconds({ exposureMs: 300, rounds: 30, practice: false }), Math.round((1500 + 30 * 2025) / 1000));
  for (const change of [{ exposureMs: 50 }, { exposureMs: 75 }, { exposureMs: 300 }, { rounds: 30 }, { rounds: 60 }, { practice: false }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true, JSON.stringify(change));
  }
  for (const change of [{ exposureMs: 25 }, { exposureMs: 160 }, { exposureMs: 325 }, { rounds: 20 }, { rounds: 45 }, { rounds: 120 }, { rounds: '90' }, { practice: 'yes' }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
});

test('the square and the arrow are always on opposite sides, with sides and directions balanced in blocks of six', async () => {
  const { CreateAntisaccadeTrials, CreateRandom } = await LoadTrials();
  for (const seed of [2, 19, 404]) {
    const trials = CreateAntisaccadeTrials(90, CreateRandom(seed));
    assert.equal(trials.length, 90);
    assert.deepEqual(CreateAntisaccadeTrials(90, CreateRandom(seed)), trials, 'The same seed repeats the sequence.');
    for (const trial of trials) assert.notEqual(trial.cue, trial.side, 'The arrow appears on the side away from the square.');
    for (let block = 0; block < 15; block++) {
      assert.deepEqual(trials.slice(block * 6, block * 6 + 6).map(trial => `${trial.cue}-${trial.arrow}`).sort(),
        ['left-left', 'left-right', 'left-up', 'right-left', 'right-right', 'right-up']);
    }
  }
  assert.equal(CreateAntisaccadeTrials(22, CreateRandom(1), true).every(trial => trial.practice), true);
});

test('each item shows the cross, the square, the arrow and the mask; answers stay open through the mask', async () => {
  const { CreateAntisaccadeSteps, CreateRandom } = await LoadTrials();
  const steps = CreateAntisaccadeSteps({ exposureMs: 200, rounds: 30, practice: true }, CreateRandom(5));
  assert.equal(steps.length, 52);
  assert.deepEqual(steps.map(step => step.trial.practice), [...Array(22).fill(true), ...Array(30).fill(false)]);
  for (const [index, step] of steps.entries()) {
    const lead = [{ state: 'fixation', ms: 500 }, { state: 'cue', ms: 225 }];
    assert.deepEqual(step.timing, { lead: index === 22 ? [{ state: 'break', ms: 3000 }, ...lead] : lead,
      exposureMs: 200, windowMs: 1200, endOnResponse: false, feedbackMs: index < 22 ? 800 : 0, gapMs: 0 });
  }
  const counted = CreateAntisaccadeSteps({ exposureMs: 150, rounds: 60, practice: false }, CreateRandom(5));
  assert.equal(counted.length, 60);
  assert.ok(counted.every(step => !step.trial.practice && step.timing.lead.length === 2));
});

test('an answer during the mask counts from arrow onset and does not cut the item short', async () => {
  const { TrialRun } = await LoadGameModule(gameId, 'logic/trialRun.ts');
  const clock = FakeClock();
  const seen = [];
  const timing = { lead: [{ state: 'fixation', ms: 500 }, { state: 'cue', ms: 225 }], exposureMs: 150, windowMs: 1150, endOnResponse: false, feedbackMs: 0, gapMs: 0 };
  const run = new TrialRun(2, () => ({ trial: 'x', timing }), { lead: state => seen.push(state), show: () => seen.push('arrow'), hide: () => seen.push('mask'), signal() {},
    end: outcome => seen.push([outcome.response, outcome.rtMs, clock.now()]), clear() {} }, clock, () => {}, 1000);
  run.start();
  clock.advance(1000 + 500 + 100);
  assert.equal(run.respond('left'), false, 'A key during the square is ignored.');
  clock.advance(125 + 400);
  assert.equal(run.respond('up'), true);
  assert.equal(run.respond('right'), false, 'Only the first answer counts.');
  clock.advance(750 + 1875);
  assert.deepEqual(seen, ['fixation', 'cue', 'arrow', 'mask', ['up', 400, 2875], 'fixation', 'cue', 'arrow', 'mask', [null, null, 4750]]);
});

test('pause keeps completed items and restarts the interrupted arrow with a fresh clock', async () => {
  const { TrialRun } = await LoadGameModule(gameId, 'logic/trialRun.ts');
  const clock = FakeClock();
  const shown = [];
  let finished;
  const timing = { lead: [{ state: 'fixation', ms: 500 }], exposureMs: null, windowMs: 1500, endOnResponse: true, feedbackMs: 0, gapMs: 0 };
  const run = new TrialRun(2, index => ({ trial: index, timing }), {
    lead() {}, show: step => shown.push(step.trial), hide() {}, signal() {}, end() {}, clear() {},
  }, clock, outcomes => { finished = outcomes; }, 0);
  run.start(); clock.advance(500); clock.advance(100); run.respond('left');
  clock.advance(500); clock.advance(300); run.pause(); clock.advance(5000);
  assert.equal(run.respond('right'), false);
  assert.equal(finished, undefined);
  run.resume(); clock.advance(500); clock.advance(200); run.respond('right'); clock.advance(0);
  assert.deepEqual(shown, [0, 1, 1]);
  assert.deepEqual(finished.map(row => [row.trial, row.rtMs]), [[0, 100], [1, 200]]);
});

test('the summary counts only counted items, and the mean answer time keeps every answered item', async () => {
  const { SummarizeAntisaccade } = await LoadGameModule(gameId, 'logic/antisaccadeScore.ts');
  const row = (correct, rtMs, practice = false) => ({ trial: 0, practice, side: 1, arrow: 1, response: rtMs === null ? null : correct ? 1 : 0, correct, rtMs });
  const rows = [row(false, 700, true), row(true, 400), row(true, 600), row(false, 300), row(false, null), row(true, 500)];
  assert.deepEqual(SummarizeAntisaccade(rows), { trials: 5, scored: 5, correct: 3, accuracy: 60, meanResponseMs: 450, correctResponseMs: 500, wrong: 1, misses: 1 });
  assert.deepEqual(SummarizeAntisaccade([]), { trials: 0, scored: 0, correct: 0, accuracy: null, meanResponseMs: null, correctResponseMs: null, wrong: 0, misses: 0 });
});

test('Antisaccade rows keep the original columns, include practice items and save through the private channel', async () => {
  const scoreModule = await LoadGameModule(gameId, 'logic/antisaccadeScore.ts');
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/antisaccadeScore': scoreModule });
  const settings = { exposureMs: 150, rounds: 30, practice: true };
  const score = BuildGameScore([{ trial: 1, practice: true, side: 0, arrow: 2, response: 2, correct: true, rtMs: 520 },
    { trial: 2, practice: false, side: 1, arrow: 1, response: null, correct: false, rtMs: null }], settings);
  assert.deepEqual(score.rounds, [
    { trial: 1, practice: 1, location: 0, arrow: 2, response: 2, correct: 1, omission: 0, responseMs: 520, setting: 150 },
    { trial: 2, practice: 0, location: 1, arrow: 1, response: null, correct: 0, omission: 1, responseMs: null, setting: 150 }]);
  assert.equal(score.gameId, gameId);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, settings, score));
});

test('Antisaccade owns its runtime, catalogue entry and results without Hub dependencies', async () => {
  await CheckGamePackaging(gameId, { component: 'AntisaccadeGame', category: 'attention', version: '2.1.5' });
});

test('Antisaccade private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('antisaccade Escape routes each screen, guards repeated presses and waits for result saving', async () => {
  const read = file => readFile(new URL('../apps/rehabtrainerhub/games/antisaccade/' + file, import.meta.url), 'utf8');
  const source = await read('AntisaccadeGame.tsx');
  const tree = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let effect, trialScreen;
  let retryEffect;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'useLayoutEffect'
      && node.arguments[0].getText(tree).includes("saveState === 'error'")) retryEffect = node.arguments[0].getText(tree);
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === 'trialScreen') {
      trialScreen = node.initializer.arguments[0].getText(tree);
    }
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
      data: { ...header, type: 'init', gameId: 'antisaccade', version, ...options } });
  };
  connect({ escapeCommand: true });
  const forward = requestId => port.onmessage({ data: { ...header, type: 'escape', requestId } });
  forward(1);
  assert.deepEqual(log.splice(0), [['ready', { escapeCommand: true }], ['escape-ack', { requestId: 1 }], ['exit', {}]]);
  const scope = {
    ...bridge, document, confirmingExit: false, phaseRef: { current: 'menu' }, pausedRef: { current: false },
    runRef: { current: {} },
    fieldRef: { current: { dataset: { state: 'target' } } },
    endingRef: { current: false }, setFullscreenInterrupted() {},
    pause: () => { scope.pausedRef.current = true; log.push('pause'); },
    exit: () => log.push('exit'), setConfirmingExit: value => { scope.confirmingExit = value; },
    continueRef: { current: { focus: () => log.push('continue') } },
    retryRef: { current: { focus: () => log.push('retry') } }, focusRetryOnMount: { current: false },
  };
  scope.trialScreen = runInNewContext('(' + trialScreen + ')', scope);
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
    [scope.fieldRef.current.dataset, 'state', 'break'],
    [scope.fieldRef.current.dataset, 'state', 'feedback'],
    [scope.fieldRef.current.dataset, 'state', 'ready'],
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
  assert.doesNotMatch(await read('rules/AntisaccadeTutorial.tsx'), /event\.key === 'Escape'/);
  assert.match(source, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(source, /'Saving…' : '正在儲存…'/);
});
