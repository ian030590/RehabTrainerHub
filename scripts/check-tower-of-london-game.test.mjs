import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, FakeClock, GameRoot, LoadGameModule } from './brain-r2-game-checks.mjs';

const gameId = 'tower-of-london';
test('pausing freezes elapsed time and pending timers until resumed', async () => {
  const { PauseClock } = await LoadGameModule(gameId, 'logic/pauseClock.ts');
  const clock = FakeClock();
  const pausedClock = new PauseClock(clock);
  const events = [];
  pausedClock.set(() => events.push('timer'), 1000);
  clock.advance(250);
  pausedClock.pause();
  clock.advance(5000);
  assert.equal(pausedClock.now(), 250);
  assert.deepEqual(events, []);
  pausedClock.resume();
  clock.advance(749);
  assert.deepEqual(events, []);
  clock.advance(1);
  assert.deepEqual(events, ['timer']);
  pausedClock.stop();
});



const LoadTower = async () => LoadGameModule(gameId, 'logic/towerOfLondon.ts');

test('Tower of London keeps the original time per problem, and practice can be turned off', async () => {
  const { defaultSettings, ValidateSettings, EstimatedSeconds } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { problemLimitMs: 20000, practice: true });
  assert.equal(ValidateSettings(defaultSettings), true);
  assert.equal(EstimatedSeconds(defaultSettings), 293);
  assert.equal(EstimatedSeconds({ problemLimitMs: 10000, practice: false }), 150);
  for (const change of [{ problemLimitMs: 10000 }, { problemLimitMs: 60000 }, { problemLimitMs: 35000 }, { practice: false }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true, JSON.stringify(change));
  }
  for (const change of [{ problemLimitMs: 5000 }, { problemLimitMs: 12000 }, { problemLimitMs: 65000 }, { problemLimitMs: '20000' }, { practice: null }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
});

test('the 12 original problems and the practice problem keep their targets, and each listed minimum is the true shortest solution', async () => {
  const { capacities, startBoard, practiceProblem, problems, MinimumMoves, CreateTowerProblems } = await LoadTower();
  assert.deepEqual(capacities, [3, 2, 1]);
  assert.deepEqual(startBoard, [[1, 2], [3], []]);
  assert.deepEqual(problems.map(problem => problem.target), [
    [[], [3, 1], [2]], [[1], [2], [3]], [[1, 3], [2], []], [[1], [2, 3], []], [[2, 1], [3], []], [[3], [2, 1], []],
    [[2, 3], [], [1]], [[], [2, 3], [1]], [[2, 1, 3], [], []], [[2, 3, 1], [], []], [[3, 1], [2], []], [[3], [2], [1]]]);
  assert.deepEqual(problems.map(problem => problem.minimumMoves), [2, 2, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5]);
  assert.deepEqual(practiceProblem, { target: [[1], [3, 2], []], minimumMoves: 1 });
  for (const problem of [practiceProblem, ...problems]) {
    assert.deepEqual(problem.target.flat().sort(), [1, 2, 3]);
    problem.target.forEach((peg, index) => assert.ok(peg.length <= capacities[index]));
    assert.equal(MinimumMoves(startBoard, problem.target), problem.minimumMoves, JSON.stringify(problem.target));
  }
  const withPractice = CreateTowerProblems({ problemLimitMs: 20000, practice: true });
  assert.deepEqual(withPractice.map(item => [item.practice, item.index]), [[true, null], ...problems.map((_, index) => [false, index])]);
  assert.deepEqual(CreateTowerProblems({ problemLimitMs: 20000, practice: false }).map(item => item.index), problems.map((_, index) => index));
});

test('a peg click picks up the top ball or places the held ball where there is room, and a move counts at pickup', async () => {
  const { startBoard, PegClick, Matches, practiceProblem } = await LoadTower();
  let state = { board: startBoard, held: null, moves: 0 };
  state = PegClick(state, 2);
  assert.deepEqual(state, { board: [[1, 2], [3], []], held: null, moves: 0 }, 'An empty peg gives nothing.');
  state = PegClick(state, 0);
  assert.deepEqual(state, { board: [[1], [3], []], held: 2, moves: 1 });
  assert.deepEqual(startBoard, [[1, 2], [3], []], 'The start layout is never changed.');
  state = PegClick(state, 2);
  assert.deepEqual(state, { board: [[1], [3], [2]], held: null, moves: 1 });
  state = PegClick(PegClick(state, 2), 2);
  assert.deepEqual(state, { board: [[1], [3], [2]], held: null, moves: 2 }, 'Putting a ball back still counts as a move.');
  state = PegClick(PegClick(state, 0), 2);
  assert.deepEqual(state, { board: [[], [3], [2]], held: 1, moves: 3 }, 'A full peg takes nothing.');
  state = PegClick(PegClick(PegClick(state, 0), 2), 1);
  assert.deepEqual(state, { board: [[1], [3, 2], []], held: null, moves: 4 });
  assert.equal(Matches(state.board, practiceProblem.target), true);
  assert.equal(Matches([[1], [2, 3], []], practiceProblem.target), false);
});

test('the summary keeps the original fields and adds fewest-move solutions, extra moves, solving time, planning time and time-outs', async () => {
  const { SummarizeTower } = await LoadGameModule(gameId, 'logic/towerScore.ts');
  const row = (solved, moves, minimumMoves, problemMs, firstMoveMs, practice = false) =>
    ({ trial: 0, practice, problem: practice ? null : 0, solved, moves, minimumMoves, problemMs, firstMoveMs });
  const rows = [row(true, 1, 1, 3000, 1500, true), row(true, 2, 2, 5000, 2000), row(true, 5, 3, 9000, 3000), row(false, 6, 4, 20000, 1000), row(true, 4, 4, 7000, 4000)];
  assert.deepEqual(SummarizeTower(rows), { trials: 4, scored: 4, correct: 3, accuracy: 75, perfect: 2, extraMoves: 2, meanSolveMs: 7000, planningMs: 2500, timeouts: 1 });
  assert.deepEqual(SummarizeTower([row(false, 0, 2, 20000, null)]),
    { trials: 1, scored: 1, correct: 0, accuracy: 0, perfect: 0, extraMoves: 0, meanSolveMs: null, planningMs: null, timeouts: 1 });
  assert.deepEqual(SummarizeTower([]), { trials: 0, scored: 0, correct: 0, accuracy: null, perfect: 0, extraMoves: 0, meanSolveMs: null, planningMs: null, timeouts: 0 });
});

test('Tower of London rows keep the original columns, add the first-move time and save through the private channel', async () => {
  const scoreModule = await LoadGameModule(gameId, 'logic/towerScore.ts');
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/towerScore': scoreModule });
  const settings = { problemLimitMs: 20000, practice: true };
  const score = BuildGameScore([
    { trial: 1, practice: true, problem: null, solved: true, moves: 1, minimumMoves: 1, problemMs: 4200, firstMoveMs: 1800 },
    { trial: 2, practice: false, problem: 4, solved: false, moves: 7, minimumMoves: 4, problemMs: 20000, firstMoveMs: 2600 }], settings);
  assert.deepEqual(score.rounds, [
    { trial: 1, practice: 1, problem: null, correct: 1, problemMs: 4200, moves: 1, minimumMoves: 1, firstMoveMs: 1800, setting: 20000 },
    { trial: 2, practice: 0, problem: 4, correct: 0, problemMs: 20000, moves: 7, minimumMoves: 4, firstMoveMs: 2600, setting: 20000 }]);
  assert.equal(score.gameId, gameId);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, settings, score));
});

test('Tower of London owns its runtime, catalogue entry and results without Hub dependencies', async () => {
  await CheckGamePackaging(gameId, { component: 'TowerPlanning', category: 'higher-cognition', version: '2.1.5' });
});

test('Tower of London private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('UX-868 handles local and forwarded Escape across the game screens and waits for result saving', async () => {
  const directory = GameRoot(gameId);
  const source = await readFile(`${directory}/TowerPlanning.tsx`, 'utf8');
  const tree = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let registration, activePlay;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'RegisterGameEscape') registration = node.getText(tree);
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === 'isActivePlay') activePlay = node.initializer.arguments[0].getText(tree);
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(registration && activePlay, 'The component registers its screen and exit actions.');
  for (const file of ['TowerPlanning.tsx', 'rules/TowerTutorial.tsx', 'runtime/tour.ts']) {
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
    data: { ...envelope, type: 'init', version: '1.0.0', gameId: 'tower-of-london', escapeCommand: true } }));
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
    pegRef: { current: () => {} }, introRef: { current: null },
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
  model.introRef.current = {};
  expectExit('intro/rest');
  model.introRef.current = null;
  model.pegRef.current = null;
  expectExit('preparation or outcome feedback');
  model.pegRef.current = () => {};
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

test('a time and its unit stay on one line in the result statistics', async () => {
  const require = createRequire(import.meta.url);
  const source = await readFile(`${GameRoot(gameId)}/ScoreAnalysis.tsx`, 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } });
  const statistics = await LoadGameModule(gameId, 'scoreStatistics.ts');
  const exports = {};
  runInNewContext(outputText, { exports, Intl, require: id => id === './scoreStatistics' ? statistics : require(id) });
  const markup = renderToStaticMarkup(createElement(exports.ScoreAnalysis, { rounds: [{ problemMs: 10000 }, { problemMs: 10000 }], language: 'en' }));
  assert.match(markup, /<dd>10,000\u00a0ms<\/dd>/);
  assert.match(markup, /<dd>10,000–10,000\u00a0ms<\/dd>/);
  assert.doesNotMatch(markup, /10,000 ms<\/dd>/);
});
