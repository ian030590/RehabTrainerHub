import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, FakeClock, GameRoot, LoadGameModule } from './brain-r2-game-checks.mjs';

test('pause freezes square timing and excludes the pause from recall time', async () => {
  const { PauseClock } = await LoadGameModule('spatial-span', 'logic/pauseClock.ts');
  const clock = FakeClock(), run = new PauseClock(clock), shown = [];
  run.set(() => shown.push('square'), 1000);
  clock.advance(400); run.pause(); clock.advance(5000);
  assert.deepEqual(shown, []); assert.equal(run.now(), 400);
  run.resume(); clock.advance(600);
  assert.deepEqual(shown, ['square']); assert.equal(run.now(), 1000);
  run.stop();
});

const gameId = 'spatial-span';
const LoadTrials = async () => LoadGameModule(gameId, 'logic/spatialSpanTrials.ts');

test('Spatial span keeps the original square time, length and 5 by 5 board, with smaller boards and practice as options', async () => {
  const { defaultSettings, ValidateSettings, EstimatedSeconds } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { itemExposureMs: 1000, rounds: 28, boardSize: 5, practice: true });
  assert.equal(ValidateSettings(defaultSettings), true);
  assert.equal(EstimatedSeconds(defaultSettings), 427);
  assert.equal(EstimatedSeconds({ itemExposureMs: 250, rounds: 16, boardSize: 3, practice: false }), 172);
  for (const change of [{ itemExposureMs: 250 }, { itemExposureMs: 2000 }, { rounds: 16 }, { rounds: 20 }, { boardSize: 3 }, { boardSize: 4 }, { practice: false }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true, JSON.stringify(change));
  }
  for (const change of [{ itemExposureMs: 0 }, { itemExposureMs: 600 }, { itemExposureMs: 2250 }, { rounds: 14 }, { rounds: 27 }, { rounds: 30 },
    { boardSize: 2 }, { boardSize: 6 }, { boardSize: '5' }, { practice: 'true' }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
});

test('the session is two practice sequences, then half the sequences forward and half in reverse', async () => {
  const { CreateSpatialSpanPlan, startLoad } = await LoadTrials();
  assert.equal(startLoad, 3);
  assert.deepEqual(CreateSpatialSpanPlan({ rounds: 28, practice: true }), [
    { kind: 'practice', reverse: false, count: 2 }, { kind: 'forward', reverse: false, count: 14 }, { kind: 'reverse', reverse: true, count: 14 }]);
  assert.deepEqual(CreateSpatialSpanPlan({ rounds: 20, practice: false }), [
    { kind: 'forward', reverse: false, count: 10 }, { kind: 'reverse', reverse: true, count: 10 }]);
});

test('squares come from the whole board and never light the same square twice in a row', async () => {
  const { CreateCells, CreateRandom } = await LoadTrials();
  for (const boardSize of [3, 4, 5]) {
    const seen = new Set();
    for (const seed of [1, 2, 3, 5, 8, 13, 21, 34, 55]) {
      const random = CreateRandom(seed);
      for (const count of [3, 7, 12]) {
        const cells = CreateCells(count, boardSize, random);
        assert.equal(cells.length, count);
        cells.forEach((cell, index) => {
          assert.ok(Number.isInteger(cell) && cell >= 1 && cell <= boardSize ** 2, `${boardSize}: ${cell}`);
          if (index) assert.notEqual(cell, cells[index - 1]);
          seen.add(cell);
        });
      }
    }
    assert.equal(seen.size, boardSize ** 2);
  }
});

test('length goes up after a correct answer and down after every second error, never below 1', async () => {
  const { NextLevel } = await LoadTrials();
  let level = { load: 3, errors: 0 };
  const loads = [];
  for (const correct of [true, false, true, false, false, false, true]) {
    level = NextLevel(level, correct);
    loads.push([level.load, level.errors]);
  }
  assert.deepEqual(loads, [[4, 0], [4, 1], [5, 1], [4, 0], [4, 1], [3, 0], [4, 0]]);
  assert.deepEqual(NextLevel(NextLevel({ load: 1, errors: 0 }, false), false), { load: 1, errors: 0 });
});

test('each sequence shows its length for 1 s, a 1 s pause, the empty board for 1 s, then one square after another', async () => {
  const { CreateSquareSchedule, IsRecallCorrect } = await LoadTrials();
  assert.deepEqual(CreateSquareSchedule([7, 19, 3], 1000), {
    events: [{ at: 0, state: 'count' }, { at: 1000, state: 'blank' }, { at: 2000, state: 'grid' },
      { at: 3000, state: 'square', cell: 7 }, { at: 4000, state: 'square', cell: 19 }, { at: 5000, state: 'square', cell: 3 }],
    answerAt: 6000,
  });
  assert.equal(IsRecallCorrect([7, 19, 3], [7, 19, 3], false), true);
  assert.equal(IsRecallCorrect([7, 19, 3], [3, 19, 7], true), true);
  assert.equal(IsRecallCorrect([7, 19, 3], [3, 19, 7], false), false);
  assert.equal(IsRecallCorrect([7, 19, 3], [7, 19, 3, 3], false), false);
});

test('the summary keeps the original fields and adds the longest correct length and accuracy per direction', async () => {
  const trials = await LoadTrials();
  const { SummarizeSpatialSpan } = await LoadGameModule(gameId, 'logic/spatialSpanScore.ts', { './spatialSpanTrials': trials });
  const row = (reverse, sequence, response, rtMs, practice = false) => ({ trial: 0, practice, reverse, load: sequence.length, sequence, response, rtMs });
  const rows = [row(false, [1, 2, 3], [1, 2, 3], 2000, true), row(false, [4, 8, 2], [4, 8, 2], 3000), row(false, [5, 9, 1, 6], [5, 9, 6, 1], 4000),
    row(false, [7, 3, 8, 2], [7, 3, 8, 2], 5000), row(true, [9, 5, 1], [1, 5, 9], 3000), row(true, [2, 6, 9, 4], [2, 6, 9, 4], 6000)];
  assert.deepEqual(SummarizeSpatialSpan(rows), { trials: 5, scored: 5, correct: 3, accuracy: 60, meanResponseMs: 4200,
    forwardSpan: 4, reverseSpan: 3, forwardAccuracy: 66.7, reverseAccuracy: 50 });
  assert.deepEqual(SummarizeSpatialSpan([]), { trials: 0, scored: 0, correct: 0, accuracy: null, meanResponseMs: null,
    forwardSpan: null, reverseSpan: null, forwardAccuracy: null, reverseAccuracy: null });
});

test('Spatial span rows keep the original columns, add the board size and practice, and save through the private channel', async () => {
  const trials = await LoadTrials();
  const scoreModule = await LoadGameModule(gameId, 'logic/spatialSpanScore.ts', { './spatialSpanTrials': trials });
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/spatialSpanScore': scoreModule });
  const settings = { itemExposureMs: 750, rounds: 16, boardSize: 4, practice: true };
  const score = BuildGameScore([
    { trial: 1, practice: true, reverse: false, load: 3, sequence: [1, 6, 11], response: [1, 6, 11], rtMs: 2500 },
    { trial: 2, practice: false, reverse: true, load: 4, sequence: [2, 16, 9, 4], response: [4], rtMs: 1800 }], settings);
  assert.deepEqual(score.rounds, [
    { trial: 1, practice: 1, reverse: 0, load: 3, entered: 3, correct: 1, responseMs: 2500, setting: 750, board: 4 },
    { trial: 2, practice: 0, reverse: 1, load: 4, entered: 1, correct: 0, responseMs: 1800, setting: 750, board: 4 }]);
  assert.equal(score.gameId, gameId);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, settings, score));
});

test('Spatial span owns its runtime, catalogue entry and results without Hub dependencies', async () => {
  await CheckGamePackaging(gameId, { component: 'SpatialSpanRecall', category: 'memory', version: '2.1.3' });
});

test('Spatial span private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('UX-868 handles local and forwarded Escape across the game screens and waits for result saving', async () => {
  const directory = GameRoot(gameId);
  const source = await readFile(`${directory}/SpatialSpanRecall.tsx`, 'utf8');
  const tree = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let registration, activePlay;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'RegisterGameEscape') registration = node.getText(tree);
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === 'isActivePlay') activePlay = node.initializer.arguments[0].getText(tree);
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(registration && activePlay, 'The component registers its screen and exit actions.');
  for (const file of ['SpatialSpanRecall.tsx', 'rules/SpatialSpanTutorial.tsx', 'runtime/tour.ts']) {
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
    data: { ...envelope, type: 'init', version: '1.0.0', gameId: 'spatial-span', escapeCommand: true } }));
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
    runSegmentRef: { current: {} }, stageRef: { current: { dataset: { state: 'fixation' } } }, introRef: { current: null },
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
  model.runSegmentRef.current = null;
  expectExit('initialization');
  model.runSegmentRef.current = {};
  model.introRef.current = {};
  expectExit('rest');
  model.introRef.current = null;
  model.stageRef.current.dataset.state = 'ready';
  expectExit('ready');
  model.stageRef.current.dataset.state = 'fixation';
  model.stageRef.current.dataset.state = 'feedback';
  expectExit('feedback');
  model.stageRef.current.dataset.state = 'fixation';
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
