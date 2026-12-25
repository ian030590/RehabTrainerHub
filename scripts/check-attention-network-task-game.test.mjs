import { runInNewContext } from 'node:vm';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import assert from 'node:assert/strict';
import test from 'node:test';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, FakeClock, LoadGameModule } from './brain-r2-game-checks.mjs';

const gameId = 'attention-network-task';
const LoadTrials = async () => LoadGameModule(gameId, 'logic/antTrials.ts');
const Count = (items, test) => items.filter(test).length;
const Key = trial => [trial.location, trial.cue, trial.condition, trial.target].join('/');

test('ANT keeps the original window and length, and practice can be turned off', async () => {
  const { defaultSettings, ValidateSettings, EstimatedSeconds } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { responseWindowMs: 1700, rounds: 144, practice: true });
  assert.equal(ValidateSettings(defaultSettings), true);
  assert.equal(EstimatedSeconds(defaultSettings), 594);
  assert.equal(EstimatedSeconds({ responseWindowMs: 500, rounds: 48, practice: false }), 170);
  for (const change of [{ responseWindowMs: 500 }, { responseWindowMs: 1800 }, { rounds: 48 }, { rounds: 96 }, { practice: false }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true, JSON.stringify(change));
  }
  for (const change of [{ responseWindowMs: 400 }, { responseWindowMs: 1750 }, { responseWindowMs: 1900 }, { rounds: 0 }, { rounds: 72 }, { rounds: 192 },
    { rounds: '144' }, { practice: 'yes' }, { responseWindowMs: Infinity }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
});

test('each block holds every cue, position, flanker type and direction once; practice keeps the original mix', async () => {
  const { CreateAntPlan, CreateRandom } = await LoadTrials();
  for (const seed of [4, 12, 77]) {
    const plan = CreateAntPlan({ responseWindowMs: 1700, rounds: 144, practice: true }, CreateRandom(seed));
    assert.deepEqual(CreateAntPlan({ responseWindowMs: 1700, rounds: 144, practice: true }, CreateRandom(seed)), plan, 'The same seed repeats the session.');
    assert.deepEqual(plan.map(segment => [segment.kind, segment.block, segment.trials.length]), [['practice', 0, 24], ['block', 1, 48], ['block', 2, 48], ['block', 3, 48]]);
    const practice = plan[0].trials;
    assert.ok(practice.every(trial => trial.practice));
    assert.deepEqual(['nocue', 'center', 'double', 'spatial'].map(cue => Count(practice, trial => trial.cue === cue)), [6, 6, 6, 6]);
    assert.deepEqual([Count(practice, trial => trial.location === 'up'), Count(practice, trial => trial.target === 'left')], [15, 15]);
    assert.equal(Count(practice, trial => trial.cue === 'nocue' && trial.location === 'down'), 0, 'Practice no-cue rows are all above.');
    assert.equal(Count(practice, trial => trial.cue === 'double' && trial.location === 'up'), 0, 'Practice double-cue rows are all below.');
    for (const block of plan.slice(1)) {
      assert.ok(block.trials.every(trial => !trial.practice));
      assert.equal(new Set(block.trials.map(Key)).size, 48, 'Every combination appears once per block.');
    }
  }
  const short = CreateAntPlan({ responseWindowMs: 1700, rounds: 48, practice: false }, CreateRandom(2));
  assert.deepEqual(short.map(segment => [segment.kind, segment.block]), [['block', 1]]);
});

test('each item has a random 400 to 1599 ms fixation, a 100 ms cue and a 400 ms fixation, padded to 3.5 s', async () => {
  const { CreateAntStep, CreateRandom } = await LoadTrials();
  const random = CreateRandom(5);
  const settings = { responseWindowMs: 1200, rounds: 48, practice: true };
  const gaps = new Set();
  for (const practice of [true, false]) {
    for (let index = 0; index < 200; index++) {
      const step = CreateAntStep({ cue: 'spatial', location: 'up', condition: 'neutral', target: 'left', practice }, settings, random);
      const [first, cue, second] = step.timing.lead;
      assert.equal(first.state, 'fixation');
      assert.ok(Number.isInteger(first.ms) && first.ms >= 400 && first.ms < 1600, `fixation ${first.ms}`);
      gaps.add(Math.floor((first.ms - 400) / 300));
      assert.deepEqual([cue, second], [{ state: 'cue', ms: 100 }, { state: 'fixation', ms: 400 }]);
      assert.deepEqual({ ...step.timing, lead: undefined }, { lead: undefined, exposureMs: 1200, windowMs: 1200, endOnResponse: true,
        feedbackMs: practice ? 1000 : 0, gapMs: 0, trialMs: 3500 });
    }
  }
  assert.deepEqual([...gaps].sort(), [0, 1, 2, 3], 'The first fixation spreads across its range.');
});

test('an answered item still lasts 3.5 s from its first fixation', async () => {
  const { TrialRun } = await LoadGameModule(gameId, 'logic/trialRun.ts');
  const clock = FakeClock();
  const shows = [];
  const timing = { lead: [{ state: 'fixation', ms: 700 }, { state: 'cue', ms: 100 }, { state: 'fixation', ms: 400 }], exposureMs: 1700, windowMs: 1700,
    endOnResponse: true, feedbackMs: 0, gapMs: 0, trialMs: 3500 };
  const run = new TrialRun(2, () => ({ trial: 'item', timing }), {
    lead() {}, show: () => shows.push(clock.now()), hide() {}, signal() {}, end() {}, clear() {},
  }, clock, () => {}, 1000);
  run.start();
  clock.advance(1000 + 1200 + 450);
  assert.equal(run.respond('left'), true);
  clock.advance(3500);
  assert.deepEqual(shows, [2200, 5700]);
});

test('pause discards the active item and resumes with a fresh response clock', async () => {
  const { TrialRun } = await LoadGameModule(gameId, 'logic/trialRun.ts');
  const clock = FakeClock();
  const shown = [];
  let finished;
  const timing = { lead: [{ state: 'fixation', ms: 500 }], exposureMs: null, windowMs: 1500, endOnResponse: true, feedbackMs: 0, gapMs: 0 };
  const run = new TrialRun(1, () => ({ trial: 'same', timing }), { lead() {}, show: step => shown.push(step.trial), hide() {}, signal() {}, end() {}, clear() {} }, clock, result => { finished = result; }, 0);
  run.start(); clock.advance(800); run.pause(); clock.advance(5000);
  assert.equal(run.respond('left'), false);
  assert.equal(finished, undefined);
  run.resume(); clock.advance(700); run.respond('left'); clock.advance(0);
  assert.deepEqual(shown, ['same', 'same']);
  assert.equal(finished[0].rtMs, 200);
});

test('the summary keeps the original fields and adds alerting, orienting and conflict differences from correct items', async () => {
  const { SummarizeAnt } = await LoadGameModule(gameId, 'logic/antScore.ts');
  const row = (cue, condition, response, rtMs, practice = false) => ({ trial: 0, practice, cue, location: 'up', condition, target: 'left', response, rtMs });
  const rows = [row('nocue', 'congruent', 'left', 900, true), row('nocue', 'congruent', 'left', 600), row('double', 'congruent', 'left', 520),
    row('center', 'incongruent', 'left', 640), row('spatial', 'neutral', 'left', 500), row('spatial', 'incongruent', 'right', 700), row('double', 'neutral', null, null)];
  assert.deepEqual(SummarizeAnt(rows), { trials: 6, scored: 6, correct: 4, accuracy: 66.7, meanResponseMs: 592, misses: 1, meanCorrectRtMs: 565,
    alertingMs: 80, orientingMs: 140, conflictMs: 80 });
  assert.deepEqual(SummarizeAnt([]), { trials: 0, scored: 0, correct: 0, accuracy: null, meanResponseMs: null, misses: 0, meanCorrectRtMs: null,
    alertingMs: null, orientingMs: null, conflictMs: null });
});

test('ANT rows keep the original columns, include practice and save through the private channel', async () => {
  const scoreModule = await LoadGameModule(gameId, 'logic/antScore.ts');
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/antScore': scoreModule });
  const settings = { responseWindowMs: 1700, rounds: 48, practice: true };
  const score = BuildGameScore([
    { trial: 1, practice: true, cue: 'spatial', location: 'down', condition: 'incongruent', target: 'right', response: 'right', rtMs: 610 },
    { trial: 2, practice: false, cue: 'nocue', location: 'up', condition: 'neutral', target: 'left', response: null, rtMs: null }], settings);
  assert.deepEqual(score.rounds, [
    { trial: 1, practice: 1, cue: 3, location: 1, condition: 2, target: 1, response: 1, correct: 1, responseMs: 610, setting: 1700 },
    { trial: 2, practice: 0, cue: 0, location: 0, condition: 0, target: 0, response: null, correct: 0, responseMs: null, setting: 1700 }]);
  assert.equal(score.gameId, gameId);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, settings, score));
});

test('ANT owns its runtime, catalogue entry and results without Hub dependencies, with compliant copy', async () => {
  await CheckGamePackaging(gameId, { component: 'AttentionNetworkGame', category: 'attention', version: '2.1.5' });
});

test('ANT private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('attention-network-task Escape routes each screen, guards repeated presses and waits for result saving', async () => {
  const read = file => readFile(new URL('../apps/rehabtrainerhub/games/attention-network-task/' + file, import.meta.url), 'utf8');
  const source = await read('AttentionNetworkGame.tsx');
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
      data: { ...header, type: 'init', gameId: 'attention-network-task', version, ...options } });
  };
  connect({ escapeCommand: true });
  const forward = requestId => port.onmessage({ data: { ...header, type: 'escape', requestId } });
  forward(1);
  assert.deepEqual(log.splice(0), [['ready', { escapeCommand: true }], ['escape-ack', { requestId: 1 }], ['exit', {}]]);
  const scope = {
    ...bridge, document, confirmingExit: false, phaseRef: { current: 'menu' }, pausedRef: { current: false },
    runRef: { current: {} },
    areaRef: { current: { dataset: { state: 'target' } } },
    restRef: { current: null },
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
    [scope.restRef, 'current', true],
    [scope.areaRef.current.dataset, 'state', 'feedback'],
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
  assert.doesNotMatch(await read('rules/AntTutorial.tsx'), /event\.key === 'Escape'/);
  assert.match(source, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(source, /'Saving…' : '正在儲存…'/);
});
