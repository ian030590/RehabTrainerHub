import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, FakeClock, GameRoot, LoadGameModule } from './brain-r2-game-checks.mjs';

const gameId = 'time-perception';

test('the Stop control remains clickable above the first-item introduction', async () => {
  const source = await readFile(`${GameRoot(gameId)}/TimePerceptionGame.tsx`, 'utf8');
  const css = await readFile(`${GameRoot(gameId)}/game.css`, 'utf8');
  const declarations = selector => css.match(new RegExp(`\\${selector}\\s*\\{([^}]+)\\}`))?.[1] ?? '';
  const hud = declarations('.time-hud'), intro = declarations('.time-intro'), interrupt = declarations('.game-interrupt-overlay');
  assert.match(source, /<header className="time-hud">[\s\S]*?<button ref=\{stopRef\}[^>]*onClick=\{\(\) => pause\(\)\}/);
  assert.match(source, /step === 'intro' && trial && <section className="time-intro"/);
  assert.match(source, /className="btn btn-primary time-intro-start"[^>]*onClick=\{\(\) => runTrialRef\.current\(trialIndex\)\}/);
  assert.match(hud, /position:\s*(?:relative|absolute|fixed|sticky)\b/);
  const hudLayer = Number(hud.match(/z-index:\s*(\d+)/)?.[1] ?? 0);
  const introLayer = Number(intro.match(/z-index:\s*(\d+)/)?.[1] ?? 0);
  assert.ok(hudLayer > introLayer, `Stop must be above the introduction, but the HUD is at ${hudLayer} and the introduction at ${introLayer}.`);
  const interruptLayer = Number(interrupt.match(/z-index:\s*(\d+)/)?.[1] ?? 0);
  assert.ok(interruptLayer > hudLayer, 'The interrupt panel must cover the HUD when paused.');
});

test('resume restarts an interrupted item but preserves a recorded answer', async () => {
  const source = await readFile(`${GameRoot(gameId)}/TimePerceptionGame.tsx`, 'utf8');
  const body = source.match(/const resume = useCallback\(\(\) => \{([\s\S]*?)\n  \}, \[\]\);/)[1];
  for (const [step, count, expected] of [['watch', 0, 'trial:0'], ['holding', 0, 'trial:0'], ['feedback', 1, 'next:1'], ['intro', 0, 'none']]) {
    const events = [];
    const pausedRef = { current: true }, restoreStopRef = { current: false };
    const pausedStepRef = { current: step }, trialIndexRef = { current: 0 };
    const rowsRef = { current: Array(count).fill({}) }, planRef = { current: [{}, {}] };
    const runTrialRef = { current: index => events.push(`trial:${index}`) };
    const beginTrialRef = { current: index => events.push(`next:${index}`) };
    const finishRef = { current: () => events.push('finish') };
    new Function('pausedRef', 'restoreStopRef', 'pausedStepRef', 'trialIndexRef', 'rowsRef', 'planRef', 'runTrialRef', 'beginTrialRef', 'finishRef', 'setPaused', 'setConfirmingExit', body)(
      pausedRef, restoreStopRef, pausedStepRef, trialIndexRef, rowsRef, planRef, runTrialRef, beginTrialRef, finishRef, () => {}, value => assert.equal(value, false));
    assert.equal(events[0] ?? 'none', expected);
    assert.equal(restoreStopRef.current, true);
  }
});
const LoadLogic = async () => LoadGameModule(gameId, 'logic/timing.ts');

test('time perception settings mix the three tasks by default and reject values outside each range', async () => {
  const { defaultSettings, ValidateSettings } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { mode: 'mixed', trials: 24 });
  assert.equal(ValidateSettings(defaultSettings), true);
  for (const change of [{ mode: 'reproduce' }, { mode: 'compare' }, { mode: 'estimate' }, { trials: 12 }, { trials: 48 }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true, JSON.stringify(change));
  }
  for (const change of [{ mode: 'guess' }, { trials: 6 }, { trials: 15 }, { trials: 54 }, { trials: '24' }, { trials: NaN }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
});

test('a mixed session runs the three tasks in equal blocks and single-task sessions use one task', async () => {
  const { CreateTimingPlan, CreateRandom, reproduceTargets, estimateTargets } = await LoadLogic();
  const plan = CreateTimingPlan({ mode: 'mixed', trials: 24 }, CreateRandom(5));
  assert.deepEqual(CreateTimingPlan({ mode: 'mixed', trials: 24 }, CreateRandom(5)), plan, 'The same seed repeats the plan.');
  assert.deepEqual(plan.map(trial => trial.task), [...Array(8).fill('reproduce'), ...Array(8).fill('compare'), ...Array(8).fill('estimate')]);
  for (const trial of plan) {
    if (trial.task === 'reproduce') assert.ok(reproduceTargets.includes(trial.targetMs));
    if (trial.task === 'estimate') assert.ok(estimateTargets.includes(trial.targetMs));
    if (trial.task === 'compare') assert.equal(trial.targetMs, 1000);
  }
  const compares = plan.filter(trial => trial.task === 'compare');
  assert.equal(compares.filter(trial => trial.longer).length, 4, 'Half the comparisons are longer than the standard.');
  assert.ok(compares.some(trial => trial.standardFirst) && compares.some(trial => !trial.standardFirst));
  assert.ok(CreateTimingPlan({ mode: 'estimate', trials: 12 }, CreateRandom(1)).every(trial => trial.task === 'estimate'));
});

test('the comparison gap narrows after two right answers in a row and widens after a wrong one', async () => {
  const { Staircase } = await LoadLogic();
  const staircase = new Staircase({ startMs: 400, stepMs: 40, minMs: 40, maxMs: 600 });
  assert.equal(staircase.differenceMs, 400);
  staircase.record(true);
  assert.equal(staircase.differenceMs, 400);
  staircase.record(true);
  assert.equal(staircase.differenceMs, 360);
  staircase.record(false);
  assert.equal(staircase.differenceMs, 400);
  staircase.record(true); staircase.record(true);
  assert.equal(staircase.differenceMs, 360);
  assert.deepEqual(staircase.reversals, [360, 400]);
  assert.equal(staircase.thresholdMs(), 380);
  const floor = new Staircase({ startMs: 60, stepMs: 40, minMs: 40, maxMs: 600 });
  floor.record(true); floor.record(true);
  assert.equal(floor.differenceMs, 40, 'The gap never drops below the minimum.');
});

test('each duration is shown for its planned time and then cleared', async () => {
  const { PresentDuration } = await LoadLogic();
  const clock = FakeClock();
  const events = [];
  PresentDuration(1500, { show: () => events.push(['on', clock.now()]), hide: () => events.push(['off', clock.now()]) }, clock, () => events.push(['done', clock.now()]));
  clock.advance(2000);
  assert.deepEqual(events, [['on', 0], ['off', 1500], ['done', 1500]]);
  const stop = PresentDuration(1000, { show() {}, hide() {} }, clock, () => events.push(['late']));
  stop();
  clock.advance(2000);
  assert.equal(events.length, 3);
  assert.equal(clock.pending(), 0);
});

test('each task is scored on its own terms and the summary keeps them apart', async () => {
  const { ScoreReproduce, ScoreCompare, ScoreEstimate, SummarizeTiming } = await LoadLogic();
  const rows = [
    ScoreReproduce(1, 2000, 2300), ScoreReproduce(2, 1000, 900),
    ScoreCompare(3, 1000, 1200, 'longer'), ScoreCompare(4, 1000, 880, 'longer'),
    ScoreEstimate(5, 3000, 3000), ScoreEstimate(6, 2000, 4000),
  ];
  assert.deepEqual(rows[0], { trial: 1, task: 0, targetMs: 2000, comparisonMs: null, answerMs: 2300, errorMs: 300, correct: true });
  assert.deepEqual(rows[1], { trial: 2, task: 0, targetMs: 1000, comparisonMs: null, answerMs: 900, errorMs: -100, correct: true });
  assert.deepEqual(rows[2], { trial: 3, task: 1, targetMs: 1000, comparisonMs: 1200, answerMs: null, errorMs: null, correct: true });
  assert.deepEqual(rows[3], { trial: 4, task: 1, targetMs: 1000, comparisonMs: 880, answerMs: null, errorMs: null, correct: false });
  assert.deepEqual(rows[5], { trial: 6, task: 2, targetMs: 2000, comparisonMs: null, answerMs: 4000, errorMs: 2000, correct: false });
  assert.deepEqual(SummarizeTiming(rows, 160), { trials: 6, reproduceTrials: 2, reproduceErrorPercent: 12.5, reproduceRatio: 1.03,
    compareTrials: 2, compareAccuracyPercent: 50, compareThresholdMs: 160, estimateTrials: 2, estimateAccuracyPercent: 50, estimateMeanErrorMs: 1000 });
  assert.deepEqual(SummarizeTiming([], null), { trials: 0, reproduceTrials: 0, reproduceErrorPercent: null, reproduceRatio: null,
    compareTrials: 0, compareAccuracyPercent: null, compareThresholdMs: null, estimateTrials: 0, estimateAccuracyPercent: null, estimateMeanErrorMs: null });
});

test('time perception results save bounded numeric rows through the private channel', async () => {
  const logic = await LoadLogic();
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/timing': logic });
  const score = BuildGameScore([logic.ScoreReproduce(1, 2000, 2300), logic.ScoreCompare(2, 1000, 1200, 'shorter')], 200);
  assert.deepEqual(score.rounds, [{ trial: 1, task: 0, targetMs: 2000, comparisonMs: null, answerMs: 2300, errorMs: 300, correct: 1 },
    { trial: 2, task: 1, targetMs: 1000, comparisonMs: 1200, answerMs: null, errorMs: null, correct: 0 }]);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, { mode: 'mixed', trials: 24 }, score));
});

test('time perception owns its runtime, catalogue entry and results without Hub dependencies', async () => {
  await CheckGamePackaging(gameId, { component: 'TimePerceptionGame', category: 'higher-cognition', version: '1.1.5' });
});

test('time perception private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('UX-868 handles local and forwarded Escape across the game screens and waits for result saving', async () => {
  const directory = GameRoot(gameId);
  const source = await readFile(`${directory}/TimePerceptionGame.tsx`, 'utf8');
  const tree = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let registration, activePlay;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'RegisterGameEscape') registration = node.getText(tree);
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === 'isActivePlay') activePlay = node.initializer.arguments[0].getText(tree);
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(registration && activePlay, 'The component registers its screen and exit actions.');
  for (const file of ['TimePerceptionGame.tsx', 'rules/TimingTutorial.tsx', 'runtime/tour.ts']) {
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
    data: { ...envelope, type: 'init', version: '1.0.0', gameId: 'time-perception', escapeCommand: true } }));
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
    stepRef: { current: 'hold' },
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
  model.stepRef.current = 'intro';
  expectExit('intro');
  model.stepRef.current = 'hold';
  model.stepRef.current = 'ready';
  expectExit('ready');
  model.stepRef.current = 'hold';
  model.stepRef.current = 'feedback';
  expectExit('feedback');
  model.stepRef.current = 'hold';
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
