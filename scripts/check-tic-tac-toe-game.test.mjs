import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, FakeClock, GameRoot, LoadGameModule } from './brain-r2-game-checks.mjs';

const gameId = 'tic-tac-toe';
const LoadLogic = () => LoadGameModule(gameId, 'logic/ticTacToe.ts');
const Board = text => [...text].map(mark => mark === '.' ? null : mark);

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

test('Tic Tac Toe keeps the original board choices and sound setting', async () => {
  const { defaultSettings, ValidateSettings } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { difficulty: 'medium', soundEnabled: true });
  assert.equal(ValidateSettings(defaultSettings), true);
  for (const change of [{ difficulty: 'easy' }, { difficulty: 'hard' }, { soundEnabled: false }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true, JSON.stringify(change));
  }
  for (const change of [{ difficulty: 'expert' }, { difficulty: 1 }, { soundEnabled: 'yes' }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
  const { boardSpecs } = await LoadLogic();
  assert.deepEqual(boardSpecs, { easy: { size: 3, winLength: 3 }, medium: { size: 4, winLength: 3 }, hard: { size: 5, winLength: 4 } });
});

test('a line counts across rows, columns and both diagonals and returns its cells', async () => {
  const { FindLine } = await LoadLogic();
  assert.deepEqual(FindLine(Board('XXX......'), 3, 3, 'X'), [0, 1, 2]);
  assert.deepEqual(FindLine(Board('O..O..O..'), 3, 3, 'O'), [0, 3, 6]);
  assert.deepEqual(FindLine(Board('.X....X....X....'), 4, 3, 'X'), [1, 6, 11]);
  assert.deepEqual(FindLine(Board('...X..X..X......'), 4, 3, 'X'), [3, 6, 9]);
  assert.equal(FindLine(Board('XX.X.....'), 3, 3, 'X'), null);
  assert.equal(FindLine(Board('XXX..'.padEnd(25, '.')), 5, 4, 'X'), null, 'Hard boards need four in a row.');
  assert.deepEqual(FindLine(Board('XXXX.'.padEnd(25, '.')), 5, 4, 'X'), [0, 1, 2, 3]);
});

test('the computer wins when it can, blocks next, then takes the original middle index, then a random cell', async () => {
  const { ChooseComputerMove } = await LoadLogic();
  const never = () => { throw new Error('No random choice expected.'); };
  assert.equal(ChooseComputerMove(Board('OO.XX....'), 3, 3, never), 2, 'Win before blocking.');
  assert.equal(ChooseComputerMove(Board('XX..O....'), 3, 3, never), 2, 'Block the player line.');
  assert.equal(ChooseComputerMove(Board('X........'), 3, 3, never), 4);
  assert.equal(ChooseComputerMove(Board('X'.padEnd(16, '.')), 4, 3, never), 8, 'The original rule takes index floor(cells / 2).');
  assert.equal(ChooseComputerMove(Board('X...O....'), 3, 3, () => 0), 1);
  assert.equal(ChooseComputerMove(Board('X...O....'), 3, 3, () => 0.99), 8);
  assert.equal(ChooseComputerMove(Board('XOXXOOOXX'), 3, 3, never), null);
});

test('a match counts taps on filled cells, ignores taps on the computer turn and records each move', async () => {
  const { TicTacToeMatch } = await LoadLogic();
  const match = new TicTacToeMatch('easy', 1000);
  assert.deepEqual([match.size, match.winLength, match.turn], [3, 3, 'player']);
  assert.deepEqual(match.play(0, 2500), { accepted: true, outcome: null });
  assert.equal(match.turn, 'computer');
  assert.deepEqual(match.play(1, 2600), { accepted: false, outcome: null }, 'The computer turn takes no taps.');
  assert.deepEqual(match.computerTurn(() => 0, 3500), { index: 4, outcome: null });
  assert.equal(match.turn, 'player');
  assert.deepEqual(match.play(4, 3900), { accepted: false, outcome: null });
  assert.deepEqual(match.play(0, 4000), { accepted: false, outcome: null });
  assert.equal(match.errors, 2);
  assert.deepEqual(match.play(1, 5100), { accepted: true, outcome: null });
  assert.deepEqual(match.computerTurn(() => 0, 6100), { index: 2, outcome: null }, 'The computer blocks the top row.');
  assert.deepEqual(match.rows, [
    { move: 1, row: 1, col: 1, thinkMs: 1500, invalidTaps: 0 },
    { move: 2, row: 1, col: 2, thinkMs: 1600, invalidTaps: 2 },
  ]);
  assert.deepEqual([match.moves, match.opponentMoves], [2, 2]);
});

test('a match ends with a win, a computer line or a full board', async () => {
  const { TicTacToeMatch } = await LoadLogic();
  const won = new TicTacToeMatch('easy', 0);
  won.board = Board('XX.OO....');
  assert.deepEqual(won.play(2, 100), { accepted: true, outcome: 'Victory' });
  assert.deepEqual([won.turn, won.outcome, won.line], ['over', 'Victory', [0, 1, 2]]);
  assert.deepEqual(won.play(5, 200), { accepted: false, outcome: null }, 'A finished match takes no taps.');
  const lost = new TicTacToeMatch('easy', 0);
  lost.board = Board('OO.XX...X');
  lost.turn = 'computer';
  assert.deepEqual(lost.computerTurn(() => 0, 100), { index: 2, outcome: 'Defeat' });
  assert.deepEqual(lost.line, [0, 1, 2]);
  const draw = new TicTacToeMatch('easy', 0);
  draw.board = Board('XOXXOOO.X');
  assert.deepEqual(draw.play(7, 100), { accepted: true, outcome: 'Draw' });
  assert.equal(draw.line, null);
});

test('the summary keeps the original fields and adds the draw flag, the line length and the mean move time', async () => {
  const logic = await LoadLogic();
  const match = new logic.TicTacToeMatch('medium', 0);
  match.play(5, 2000);
  match.computerTurn(() => 0, 3000);
  match.play(6, 7000);
  match.outcome = 'Victory';
  assert.deepEqual(logic.SummarizeTicTacToe(match, 7049), { duration: 7, completed: 1, draw: 0, moves: 2, errors: 0, opponentMoves: 1,
    boardSize: 4, winLength: 3, meanThinkMs: 3000 });
  const empty = new logic.TicTacToeMatch('hard', 0);
  empty.outcome = 'Draw';
  assert.deepEqual(logic.SummarizeTicTacToe(empty, 1260), { duration: 1.3, completed: 0, draw: 1, moves: 0, errors: 0, opponentMoves: 0,
    boardSize: 5, winLength: 4, meanThinkMs: null });
});

test('Tic Tac Toe results save one numeric row per move through the private channel', async () => {
  const logic = await LoadLogic();
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/ticTacToe': logic });
  const match = new logic.TicTacToeMatch('easy', 0);
  match.play(0, 1200);
  match.outcome = 'Defeat';
  const score = BuildGameScore(match, 4000);
  assert.equal(score.gameId, gameId);
  assert.deepEqual(score.rounds, [{ move: 1, row: 1, col: 1, thinkMs: 1200, invalidTaps: 0 }]);
  assert.equal(score.summary.completed, 0);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, { difficulty: 'easy', soundEnabled: true }, score));
});

test('Tic Tac Toe owns its runtime, catalogue entry and results without Hub dependencies', async () => {
  await CheckGamePackaging(gameId, { component: 'TicTacToeGame', category: 'higher-cognition', version: '2.1.3' });
});

test('Tic Tac Toe private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('mobile touch layout for tic-tac-toe', async () => {
  const css = await readFile(new URL('../apps/rehabtrainerhub/games/tic-tac-toe/game.css', import.meta.url), 'utf8');
  assert.match(css, /\.ttt-board\s*\{[^}]*grid-template-rows: repeat\(var\(--board-size\), minmax\(0, 1fr\)\)/);
  assert.match(css, /\.ttt-board\s*\{[^}]*aspect-ratio: 1/);
});

test('UX-868 handles local and forwarded Escape across the game screens and waits for result saving', async () => {
  const directory = GameRoot(gameId);
  const source = await readFile(`${directory}/TicTacToeGame.tsx`, 'utf8');
  const tree = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let registration, activePlay;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'RegisterGameEscape') registration = node.getText(tree);
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === 'isActivePlay') activePlay = node.initializer.arguments[0].getText(tree);
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(registration && activePlay, 'The component registers its screen and exit actions.');
  for (const file of ['TicTacToeGame.tsx', 'rules/TicTacToeTutorial.tsx', 'runtime/tour.ts']) {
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
    data: { ...envelope, type: 'init', version: '1.0.0', gameId: 'tic-tac-toe', escapeCommand: true } }));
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
