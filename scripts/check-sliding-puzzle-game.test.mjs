import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, FakeClock, GameRoot, LoadGameModule } from './brain-r2-game-checks.mjs';

const gameId = 'sliding-puzzle';
const LoadLogic = () => LoadGameModule(gameId, 'logic/slidingPuzzle.ts');

// Plays the solution traced by hand for the easy board scrambled with random() always 0:
//   1 5 2      1 2 3
//   4 8 3  ->  4 5 6
//   _ 7 6      7 8 _
function SolveEasy(match) {
  assert.deepEqual(match.slide(0, 2000), { accepted: false, solved: false }, 'Tile 1 is not beside the blank.');
  return [[7, 2500], [4, 3000], [1, 3200], [2, 3600], [5, 4000], [8, 4100]].map(([index, now]) => match.slide(index, now));
}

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


test('Sliding Puzzle keeps the original boards, scramble lengths, time limits and sound setting', async () => {
  const { defaultSettings, ValidateSettings } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { difficulty: 'medium', timeLimitSec: 0, soundEnabled: true });
  assert.equal(ValidateSettings(defaultSettings), true);
  for (const change of [{ difficulty: 'easy' }, { difficulty: 'hard' }, { timeLimitSec: 60 }, { timeLimitSec: 180 }, { timeLimitSec: 300 }, { soundEnabled: false }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true, JSON.stringify(change));
  }
  for (const change of [{ difficulty: 'expert' }, { timeLimitSec: 30 }, { timeLimitSec: '60' }, { soundEnabled: 'yes' }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
  const { slidingConfig } = await LoadLogic();
  assert.deepEqual(slidingConfig, { easy: { size: 3, shuffles: 36 }, medium: { size: 4, shuffles: 72 }, hard: { size: 5, shuffles: 120 } });
});

test('only the tiles directly above, below, left or right of the blank can slide', async () => {
  const { Neighbors, IsSolved } = await LoadLogic();
  assert.deepEqual(Neighbors(4, 3), [1, 7, 3, 5]);
  assert.deepEqual(Neighbors(0, 3), [3, 1]);
  assert.deepEqual(Neighbors(8, 3), [5, 7]);
  assert.equal(IsSolved([1, 2, 3, 4, 5, 6, 7, 8, 0]), true);
  assert.equal(IsSolved([1, 2, 3, 4, 5, 6, 7, 0, 8]), false);
});

test('a puzzle is the original random walk of the blank from the solved board', async () => {
  const { CreateSlidingPuzzle } = await LoadLogic();
  assert.deepEqual(CreateSlidingPuzzle(3, 1, () => 0), [1, 2, 3, 4, 5, 0, 7, 8, 6]);
  assert.deepEqual(CreateSlidingPuzzle(3, 2, () => 0.99), [1, 2, 3, 4, 5, 6, 0, 7, 8], 'The blank never steps straight back.');
  assert.deepEqual(CreateSlidingPuzzle(3, 36, () => 0), [1, 5, 2, 4, 8, 3, 0, 7, 6]);
  assert.deepEqual(CreateSlidingPuzzle(4, 72, () => 0), [5, 1, 7, 3, 9, 2, 11, 4, 13, 6, 15, 8, 10, 0, 14, 12]);
  assert.deepEqual(CreateSlidingPuzzle(3, 0, () => 0), [1, 2, 3, 4, 5, 0, 7, 8, 6], 'A walk that lands on the solved board keeps going.');
});

test('a match counts taps on tiles away from the blank and records each slide', async () => {
  const { SlidingMatch } = await LoadLogic();
  const match = new SlidingMatch('easy', 1000, () => 0);
  assert.deepEqual(match.tiles, [1, 5, 2, 4, 8, 3, 0, 7, 6]);
  assert.deepEqual(match.slide(6, 1500), { accepted: false, solved: false }, 'The blank itself is not a tile.');
  assert.equal(match.errors, 0);
  const results = SolveEasy(match);
  assert.deepEqual(results.at(-1), { accepted: true, solved: true });
  assert.ok(results.slice(0, -1).every(result => result.accepted && !result.solved));
  assert.deepEqual([match.outcome, match.moves, match.errors, match.misplaced], ['Victory', 6, 1, 0]);
  assert.deepEqual(match.slide(5, 4500), { accepted: false, solved: true }, 'A solved board takes no slides.');
  assert.equal(match.errors, 1);
  assert.equal(match.expire(), null, 'The time limit cannot undo a solved board.');
  assert.deepEqual(match.rows, [
    { move: 1, tile: 7, thinkMs: 1500, invalidTaps: 1, misplaced: 5 },
    { move: 2, tile: 8, thinkMs: 500, invalidTaps: 0, misplaced: 4 },
    { move: 3, tile: 5, thinkMs: 200, invalidTaps: 0, misplaced: 3 },
    { move: 4, tile: 2, thinkMs: 400, invalidTaps: 0, misplaced: 2 },
    { move: 5, tile: 3, thinkMs: 400, invalidTaps: 0, misplaced: 1 },
    { move: 6, tile: 6, thinkMs: 100, invalidTaps: 0, misplaced: 0 },
  ]);
});

test('the time limit ends an unsolved board and stops further slides', async () => {
  const { SlidingMatch } = await LoadLogic();
  const timed = new SlidingMatch('medium', 0, () => 0);
  assert.equal(timed.misplaced, 15);
  assert.equal(timed.expire(), 'TimeUp');
  assert.deepEqual(timed.slide(9, 60100), { accepted: false, solved: false });
  assert.deepEqual([timed.outcome, timed.moves, timed.errors], ['TimeUp', 0, 0]);
});

test('the summary keeps the original fields and adds the tiles out of place and the mean move time', async () => {
  const logic = await LoadLogic();
  const solved = new logic.SlidingMatch('easy', 1000, () => 0);
  SolveEasy(solved);
  assert.deepEqual(logic.SummarizeSliding(solved, 3149), { duration: 3.1, completed: 1, moves: 6, errors: 1, boardSize: 3, misplaced: 0, meanThinkMs: 517 });
  const timed = new logic.SlidingMatch('medium', 0, () => 0);
  timed.expire();
  assert.deepEqual(logic.SummarizeSliding(timed, 60000), { duration: 60, completed: 0, moves: 0, errors: 0, boardSize: 4, misplaced: 15, meanThinkMs: null });
});

test('Sliding Puzzle results save one numeric row per slide through the private channel', async () => {
  const logic = await LoadLogic();
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/slidingPuzzle': logic });
  const match = new logic.SlidingMatch('easy', 1000, () => 0);
  SolveEasy(match);
  const score = BuildGameScore(match, 3100);
  assert.equal(score.gameId, gameId);
  assert.equal(score.rounds.length, 6);
  assert.deepEqual(score.rounds[0], { move: 1, tile: 7, thinkMs: 1500, invalidTaps: 1, misplaced: 5 });
  assert.equal(score.summary.completed, 1);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, { difficulty: 'easy', timeLimitSec: 0, soundEnabled: true }, score));
});

test('Sliding Puzzle owns its runtime, catalogue entry and results without Hub dependencies', async () => {
  await CheckGamePackaging(gameId, { component: 'SlidingPuzzleGame', category: 'higher-cognition', version: '2.1.3' });
});

test('Sliding Puzzle private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('UX-868 handles local and forwarded Escape across the game screens and waits for result saving', async () => {
  const directory = GameRoot(gameId);
  const source = await readFile(`${directory}/SlidingPuzzleGame.tsx`, 'utf8');
  const tree = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let registration, activePlay;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'RegisterGameEscape') registration = node.getText(tree);
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === 'isActivePlay') activePlay = node.initializer.arguments[0].getText(tree);
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(registration && activePlay, 'The component registers its screen and exit actions.');
  for (const file of ['SlidingPuzzleGame.tsx', 'rules/SlidingTutorial.tsx', 'runtime/tour.ts']) {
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
    data: { ...envelope, type: 'init', version: '1.0.0', gameId: 'sliding-puzzle', escapeCommand: true } }));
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
    matchRef: { current: {} }, endedAtRef: { current: null },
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
  model.matchRef.current = null;
  expectExit('initialization');
  model.matchRef.current = {};
  model.endedAtRef.current = 1200;
  expectExit('final board feedback');
  model.endedAtRef.current = null;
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
