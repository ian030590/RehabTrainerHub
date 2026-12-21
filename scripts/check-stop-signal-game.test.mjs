import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, FakeClock, GameRoot, LoadGameModule } from './brain-r2-game-checks.mjs';

const gameId = 'stop-signal';
const LoadTrials = async () => LoadGameModule(gameId, 'logic/stopSignalTrials.ts');
const Count = (items, test) => items.filter(test).length;

test('Stop-signal keeps the original window and length, and practice and the key guide are options', async () => {
  const { defaultSettings, ValidateSettings, EstimatedSeconds } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { responseWindowMs: 1850, rounds: 600, practice: true, keyGuide: false });
  assert.equal(ValidateSettings(defaultSettings), true);
  assert.equal(EstimatedSeconds(defaultSettings), 1530);
  assert.equal(EstimatedSeconds({ responseWindowMs: 1000, rounds: 100, practice: false, keyGuide: false }), 153);
  for (const change of [{ responseWindowMs: 1000 }, { responseWindowMs: 3000 }, { rounds: 100 }, { rounds: 300 }, { practice: false }, { keyGuide: true }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true, JSON.stringify(change));
  }
  for (const change of [{ responseWindowMs: 950 }, { responseWindowMs: 1825 }, { responseWindowMs: 3050 }, { rounds: 0 }, { rounds: 150 }, { rounds: 700 },
    { rounds: '600' }, { practice: 1 }, { keyGuide: 'yes' }, { responseWindowMs: NaN }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
});

test('two shapes belong to each key, and the session runs practice then blocks of fifty in two stop-frequency conditions', async () => {
  const { CreateStopSignalPlan, CreateRandom } = await LoadTrials();
  const firstConditions = new Set();
  for (const seed of [2, 9, 31, 64]) {
    const plan = CreateStopSignalPlan({ responseWindowMs: 1850, rounds: 600, practice: true, keyGuide: false }, CreateRandom(seed));
    assert.deepEqual(CreateStopSignalPlan({ responseWindowMs: 1850, rounds: 600, practice: true, keyGuide: false }, CreateRandom(seed)), plan,
      'The same seed repeats the session.');
    assert.equal(plan.keyMap.length, 4);
    assert.deepEqual([Count(plan.keyMap, side => side === 'left'), Count(plan.keyMap, side => side === 'right')], [2, 2]);
    assert.deepEqual(plan.segments.map(segment => segment.kind), ['practice-go', 'practice-stop', ...Array(12).fill('block')]);
    const [practiceGo, practiceStop, ...blocks] = plan.segments;
    assert.equal(practiceGo.trials.length, 12);
    assert.equal(Count(practiceGo.trials, trial => trial.stop), 0);
    assert.equal(practiceStop.trials.length, 20);
    assert.equal(Count(practiceStop.trials, trial => trial.stop), 6);
    for (const shape of [0, 1, 2, 3]) {
      assert.equal(Count(practiceGo.trials, trial => trial.shape === shape), 3);
      assert.equal(Count(practiceStop.trials, trial => trial.shape === shape), 5);
    }
    assert.ok([...practiceGo.trials, ...practiceStop.trials].every(trial => trial.practice && trial.condition === null));
    firstConditions.add(blocks[0].condition);
    for (const [index, block] of blocks.entries()) {
      assert.equal(block.block, index + 1);
      assert.equal(block.condition, index < 6 ? blocks[0].condition : blocks[0].condition === 'high' ? 'low' : 'high');
      assert.equal(block.trials.length, 50);
      assert.equal(Count(block.trials, trial => trial.stop), block.condition === 'high' ? 20 : 10);
      for (const shape of [0, 1, 2, 3]) assert.ok([12, 13].includes(Count(block.trials, trial => trial.shape === shape)));
      assert.ok(block.trials.every(trial => !trial.practice && trial.condition === block.condition && trial.target === plan.keyMap[trial.shape]));
    }
  }
  assert.deepEqual([...firstConditions].sort(), ['high', 'low'], 'Either condition can come first.');
  const short = CreateStopSignalPlan({ responseWindowMs: 1850, rounds: 100, practice: false, keyGuide: false }, CreateRandom(3));
  assert.deepEqual(short.segments.map(segment => [segment.kind, segment.block]), [['block', 1], ['block', 2]]);
  assert.equal(short.segments[1].condition, short.segments[0].condition, 'Shorter sessions stop in the original order.');
});

test('the stop delay climbs after a successful stop and drops after a missed one, inside 0 to 850 ms', async () => {
  const { NextStopDelay, initialStopDelayMs } = await LoadTrials();
  assert.equal(initialStopDelayMs, 250);
  assert.equal(NextStopDelay(250, true), 300);
  assert.equal(NextStopDelay(250, false), 200);
  assert.equal(NextStopDelay(850, true), 850);
  assert.equal(NextStopDelay(0, false), 0);
});

test('each item has a fixation, an 850 ms shape and the full window; practice stops use a fixed 250 ms delay', async () => {
  const { CreateStopSignalStep } = await LoadTrials();
  const settings = { responseWindowMs: 1600, rounds: 100, practice: true, keyGuide: false };
  const trial = (stop, practice) => ({ shape: 0, target: 'left', stop, practice, condition: practice ? null : 'high' });
  const base = { lead: [{ state: 'fixation', ms: 500 }], exposureMs: 850, windowMs: 1600, endOnResponse: false, gapMs: 0, signalDurationMs: 500 };
  assert.deepEqual(CreateStopSignalStep(trial(false, false), 400, settings).timing, { ...base, feedbackMs: 0, signalMs: null });
  assert.deepEqual(CreateStopSignalStep(trial(true, false), 400, settings).timing, { ...base, feedbackMs: 0, signalMs: 400 });
  assert.deepEqual(CreateStopSignalStep(trial(true, true), 400, settings).timing, { ...base, feedbackMs: 750, signalMs: 250 });
  assert.deepEqual(CreateStopSignalStep(trial(false, true), 400, settings).timing, { ...base, feedbackMs: 750, signalMs: null });
});

test('the stop signal shows at its delay for 500 ms, and a press does not end the item early', async () => {
  const { TrialRun } = await LoadGameModule(gameId, 'logic/trialRun.ts');
  const clock = FakeClock();
  const events = [];
  let finished = null;
  const timing = { lead: [{ state: 'fixation', ms: 500 }], exposureMs: 850, windowMs: 1850, endOnResponse: false, feedbackMs: 0, gapMs: 0, signalMs: 300, signalDurationMs: 500 };
  const run = new TrialRun(1, () => ({ trial: 'stop', timing }), {
    lead: state => events.push([state, clock.now()]), show: () => events.push(['show', clock.now()]), hide: () => events.push(['hide', clock.now()]),
    signal: () => events.push(['signal', clock.now()]), signalOff: () => events.push(['signal-off', clock.now()]),
    end: outcome => events.push(['end', outcome.response, outcome.rtMs, outcome.signalled, clock.now()]), clear: () => events.push(['clear', clock.now()]),
  }, clock, outcomes => { finished = outcomes; }, 1000);
  run.start();
  clock.advance(1500 + 200);
  assert.equal(run.respond('left'), true);
  clock.advance(3000);
  assert.deepEqual(events, [['fixation', 1000], ['show', 1500], ['signal', 1800], ['signal-off', 2300], ['hide', 2350], ['end', 'left', 200, true, 3350], ['clear', 3350]]);
  assert.equal(finished.length, 1);
  assert.equal(clock.pending(), 0);
});

test('pausing restarts the interrupted stop signal with a fresh clock and keeps completed items', async () => {
  const { TrialRun } = await LoadGameModule(gameId, 'logic/trialRun.ts');
  const clock = FakeClock();
  const shown = [];
  let finished;
  const timing = { lead: [{ state: 'fixation', ms: 500 }], exposureMs: null, windowMs: 1500, endOnResponse: false, feedbackMs: 0, gapMs: 0, signalMs: 300, signalDurationMs: 500 };
  const run = new TrialRun(2, index => ({ trial: index, timing }), {
    lead() {}, show: step => shown.push(step.trial), hide() {}, signal() {}, signalOff() {}, end() {}, clear() {},
  }, clock, outcomes => { finished = outcomes; }, 0);
  run.start(); clock.advance(500); clock.advance(100); run.respond('left'); clock.advance(1400);
  clock.advance(500); clock.advance(400); run.pause(); clock.advance(5000);
  assert.equal(run.respond('right'), false);
  assert.equal(finished, undefined);
  run.resume(); clock.advance(500); clock.advance(200); run.respond('right'); clock.advance(1300);
  assert.deepEqual(shown, [0, 1, 1]);
  assert.deepEqual(finished.map(row => [row.trial, row.rtMs, row.signalled]), [[0, 100, true], [1, 200, true]]);
});

test('block feedback follows the original reminders for slow, missed, wrong and stop-balance problems', async () => {
  const { BlockFeedback } = await LoadGameModule(gameId, 'logic/stopSignalScore.ts');
  const go = (rtMs, correct = true) => ({ trial: 0, practice: false, shape: 0, target: 'left', response: rtMs === null ? null : correct ? 'left' : 'right', rtMs, stop: false, stopDelayMs: null, condition: 'low' });
  const stop = responded => ({ trial: 0, practice: false, shape: 0, target: 'left', response: responded ? 'left' : null, rtMs: responded ? 400 : null, stop: true, stopDelayMs: 250, condition: 'low' });
  const good = [...Array(9).fill(0).map((_, index) => go(400 + index * 10)), stop(true), stop(false)];
  assert.deepEqual(BlockFeedback(good, []), { medianGoRtMs: 440, goAccuracy: 100, stopSuccess: 50, tips: [] });
  const slow = [...Array(8).fill(0).map(() => go(1200)), go(1300, false), go(null), stop(false), stop(false), stop(false), stop(false)];
  assert.deepEqual(BlockFeedback(slow, []), { medianGoRtMs: 1200, goAccuracy: 80, stopSuccess: 100, tips: ['slow', 'missed', 'stop-less'] });
  assert.deepEqual(BlockFeedback([go(500, false), go(500), stop(true), stop(true), stop(true), stop(false)], []).tips, ['accuracy', 'stop-more']);
  assert.deepEqual(BlockFeedback(good, [40, 40]).tips, ['stop-more'], 'The running stop average across blocks also counts.');
  assert.deepEqual(BlockFeedback([go(400), go(410)], []), { medianGoRtMs: 405, goAccuracy: 100, stopSuccess: null, tips: [] });
});

test('the summary counts counted items only and estimates the stop time by the integration method', async () => {
  const { SummarizeStopSignal } = await LoadGameModule(gameId, 'logic/stopSignalScore.ts');
  const row = (target, response, rtMs, stop = false, stopDelayMs = null, practice = false) => ({ trial: 0, practice, shape: 0, target, response, rtMs, stop, stopDelayMs,
    condition: practice ? null : 'high' });
  const rows = [row('left', 'right', 200, false, null, true), row('right', 'right', 300), row('left', 'left', 400), row('right', 'left', 500), row('left', 'left', 600),
    row('right', null, null), row('left', null, null, true, 200), row('right', 'right', 350, true, 250)];
  assert.deepEqual(SummarizeStopSignal(rows), { trials: 7, scored: 7, correct: 4, accuracy: 57.1, meanResponseMs: 430, goTrials: 5, stopTrials: 2,
    omissionErrors: 1, stopSuccessRate: 50, meanGoRtMs: 433, meanStopDelayMs: 225, ssrtMs: 275 });
  const empty = SummarizeStopSignal([]);
  assert.deepEqual(empty, { trials: 0, scored: 0, correct: 0, accuracy: null, meanResponseMs: null, goTrials: 0, stopTrials: 0, omissionErrors: 0,
    stopSuccessRate: null, meanGoRtMs: null, meanStopDelayMs: null, ssrtMs: null });
  assert.equal(SummarizeStopSignal([row('left', 'left', 400), row('left', null, null, true, 250)]).ssrtMs, null, 'No estimate when every stop succeeded.');
});

test('Stop-signal rows keep the original columns, include practice and save through the private channel', async () => {
  const scoreModule = await LoadGameModule(gameId, 'logic/stopSignalScore.ts');
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/stopSignalScore': scoreModule });
  const settings = { responseWindowMs: 1850, rounds: 100, practice: true, keyGuide: false };
  const score = BuildGameScore([
    { trial: 1, practice: true, shape: 2, target: 'right', response: 'right', rtMs: 450, stop: false, stopDelayMs: null, condition: null },
    { trial: 2, practice: false, shape: 1, target: 'left', response: 'left', rtMs: 520, stop: true, stopDelayMs: 300, condition: 'high' },
    { trial: 3, practice: false, shape: 0, target: 'left', response: null, rtMs: null, stop: false, stopDelayMs: null, condition: 'low' }], settings);
  assert.deepEqual(score.rounds, [
    { trial: 1, practice: 1, shape: 2, target: 1, response: 1, correct: 1, responseMs: 450, stop: 0, stopDelayMs: null, condition: null, omission: 0, setting: 1850 },
    { trial: 2, practice: 0, shape: 1, target: 0, response: 0, correct: 0, responseMs: 520, stop: 1, stopDelayMs: 300, condition: 1, omission: 0, setting: 1850 },
    { trial: 3, practice: 0, shape: 0, target: 0, response: null, correct: 0, responseMs: null, stop: 0, stopDelayMs: null, condition: 0, omission: 1, setting: 1850 }]);
  assert.equal(score.gameId, gameId);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, settings, score));
});

test('Stop-signal owns its runtime, catalogue entry and results without Hub dependencies', async () => {
  await CheckGamePackaging(gameId, { component: 'StopSignalGame', category: 'attention', version: '2.1.3' });
});

test('Stop-signal private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('UX-868 handles local and forwarded Escape across the game screens and waits for result saving', async () => {
  const directory = GameRoot(gameId);
  const source = await readFile(`${directory}/StopSignalGame.tsx`, 'utf8');
  const tree = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let registration, activePlay;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'RegisterGameEscape') registration = node.getText(tree);
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === 'isActivePlay') activePlay = node.initializer.arguments[0].getText(tree);
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(registration && activePlay, 'The component registers its screen and exit actions.');
  for (const file of ['StopSignalGame.tsx', 'rules/StopSignalTutorial.tsx', 'runtime/tour.ts']) {
    assert.doesNotMatch(await readFile(`${directory}/${file}`, 'utf8'), /\.key === 'Escape'/, file);
  }
  assert.match(source, /role="status"[^\n]*Press Esc again to end the game[^\n]*再按一次 Esc 結束遊戲/);
  const resume = source.match(/const resume = useCallback\([\s\S]*?\n  \}, \[/)?.[0];
  assert.match(resume, /setConfirmingExit\(false\)/);
  assert.match(source, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(source, /saveState === 'error' && focusRetryOnMount.current[\s\S]*?retryRef.current\?\.focus\(\)/);
  const saveCopy = source;
  for (const text of ['正在儲存…', 'Saving…']) assert.ok(saveCopy.includes(text));
  const messages = [], actions = [];
  let now = 0;
  const window = new EventTarget();
  window.parent = {};
  const module = { exports: {} };
  const code = ts.transpileModule(await readFile(`${directory}/runtime/hubBridge.ts`, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const dependencies = { '../package.json': { version: '1.0.0' }, './soundManager': { DisposeAudioFeedback() {} } };
  new Function('exports', 'require', 'window', 'document', 'performance', code)(
    module.exports, name => dependencies[name], window, { referrer: 'https://trainerhub.cc/' }, { now: () => now });
  const bridge = module.exports;
  bridge.InstallHubBridge();
  const envelope = { schema: 'trainerhub.game/v1', sessionNonce: 'a'.repeat(64) };
  const port = { start() {}, postMessage: message => messages.push(message) };
  window.dispatchEvent(Object.assign(new Event('message'), { source: window.parent, origin: 'https://trainerhub.cc', ports: [port],
    data: { ...envelope, type: 'init', version: '1.0.0', gameId: 'stop-signal', escapeCommand: true } }));
  assert.deepEqual(messages[0].payload, { escapeCommand: true });
  const receive = data => port.onmessage({ data: { ...envelope, ...data } });
  const command = requestId => receive({ type: 'escape', requestId });
  const key = (repeat = false) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape', repeat });
    window.dispatchEvent(event);
    assert.ok(event.defaultPrevented);
  };
  receive({ type: 'escape', requestId: 1, extra: true });
  receive({ type: 'escape', requestId: 1, sessionNonce: 'wrong' });
  command(0);
  assert.equal(messages.length, 1);
  command(1);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(messages.slice(1).map(message => message.type), ['escape-ack', 'exit'], 'Escape before mount closes initialization');
  const model = {
    runRef: { current: {} }, areaRef: { current: { dataset: { state: 'fixation' } } }, restRef: { current: null },
    phaseRef: { current: 'menu' }, pausedRef: { current: false }, confirmingExit: false,
    RegisterGameEscape: bridge.RegisterGameEscape, exit: () => actions.push('exit'),
    pause: () => { model.pausedRef.current = true; actions.push('pause'); },
    setConfirmingExit: value => { model.confirmingExit = value; },
    continueRef: { current: { focus: () => actions.push('continue') } },
    retryRef: { current: { focus: () => actions.push('retry') } }, focusRetryOnMount: { current: false },
  };
  const register = new Function(...Object.keys(model), `const isActivePlay = ${activePlay}; return ${registration};`);
  let unregister = register(...Object.values(model));
  const expectExit = screen => { now += 500; key(); assert.deepEqual(actions.splice(0), ['exit'], screen); };
  for (const phase of ['menu', 'rules']) { model.phaseRef.current = phase; expectExit(phase); }
  model.phaseRef.current = 'running';
  model.runRef.current = null;
  expectExit('initialization');
  model.runRef.current = {};
  model.restRef.current = {};
  expectExit('rest');
  model.restRef.current = null;
  model.areaRef.current.dataset.state = 'ready';
  expectExit('ready');
  model.areaRef.current.dataset.state = 'fixation';
  model.areaRef.current.dataset.state = 'feedback';
  expectExit('feedback');
  model.areaRef.current.dataset.state = 'fixation';
  now += 500;
  port.postMessage = message => { assert.deepEqual(actions, [], 'ack precedes the action'); messages.push(message); };
  command(2);
  assert.deepEqual(actions.splice(0), ['pause']);
  now += 499;
  command(3);
  command(3);
  assert.deepEqual(messages.filter(message => message.type === 'escape-ack').map(message => message.payload.requestId), [1, 2, 3]);
  now++;
  key(true);
  assert.equal(model.confirmingExit, false);
  key();
  assert.equal(model.confirmingExit, true);
  assert.deepEqual(actions.splice(0), ['continue']);
  unregister();
  unregister = register(...Object.values(model));
  expectExit('confirmed pause');
  now += 1000;
  bridge.GuardFullscreenPause();
  key();
  assert.deepEqual(actions, [], 'fullscreen and a subsequent keydown count as one press');
  // A browser can consume keydown when leaving fullscreen on a rest or pause screen.
  const release = () => window.dispatchEvent(Object.assign(new Event('keyup'), { key: 'Escape' }));
  release();
  model.phaseRef.current = 'rules';
  now += 500;
  bridge.RecoverFullscreenEscapeOnRelease();
  assert.deepEqual(actions, [], 'a fullscreen change alone cannot end the session');
  release();
  assert.deepEqual(actions.splice(0), ['exit']);
  now += 500;
  key();
  bridge.RecoverFullscreenEscapeOnRelease();
  now += 600;
  release();
  assert.deepEqual(actions.splice(0), ['exit'], 'holding the key through the fullscreen change exits only once');
  now += 500;
  command(4);
  bridge.RecoverFullscreenEscapeOnRelease();
  now += 600;
  release();
  assert.deepEqual(actions.splice(0), ['exit'], 'a forwarded press and a late key release also count once');
  model.phaseRef.current = 'results';
  for (const state of ['saved', 'error']) {
    bridge.SendGameResult({}, {}, []);
    now += 500;
    const requestId = state === 'saved' ? 5 : 6;
    command(requestId);
    assert.deepEqual(messages.at(-1).payload, { requestId });
    receive({ type: 'saved', state: 'saving' });
    assert.deepEqual(actions, []);
    receive({ type: 'saved', state });
    assert.deepEqual(actions.splice(0), [state === 'saved' ? 'exit' : 'retry']);
  }
  now += 500;
  key();
  assert.deepEqual(actions.splice(0), ['retry']);
  const statuses = [];
  window.addEventListener('game:saved', event => statuses.push(event.detail));
  bridge.RetryGameSave();
  assert.deepEqual(statuses, ['saving']);
  receive({ type: 'saved', state: 'saved' });
  assert.deepEqual(actions, [], 'a failed save cancels the pending exit');
  expectExit('saved result');
  unregister();
});
