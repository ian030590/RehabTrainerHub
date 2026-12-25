import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, FakeClock, GameRoot, LoadGameModule } from './brain-r2-game-checks.mjs';

const gameId = 'sudoku';
const LoadLogic = () => LoadGameModule(gameId, 'logic/numberGrid.ts');
const sudokuSolution = [
  5, 3, 4, 6, 7, 8, 9, 1, 2,
  6, 7, 2, 1, 9, 5, 3, 4, 8,
  1, 9, 8, 3, 4, 2, 5, 6, 7,
  8, 5, 9, 7, 6, 1, 4, 2, 3,
  4, 2, 6, 8, 5, 3, 7, 9, 1,
  7, 1, 3, 9, 2, 4, 8, 5, 6,
  9, 6, 1, 5, 3, 7, 2, 8, 4,
  2, 8, 7, 4, 1, 9, 6, 3, 5,
  3, 4, 5, 2, 8, 6, 1, 7, 9,
];

// With random() always 0 the easy board keeps rows 3 and 4 and the two 1s:
//   1 _ _ _
//   _ _ _ 1
//   3 4 1 2
//   4 1 2 3
function PlayEasy(match) {
  return [
    match.cycle(1, 1500), match.cycle(1, 1700), match.set(2, 3, 2000), match.set(2, 3, 2050), match.set(3, 4, 2100),
    match.set(4, 2, 2200), match.set(5, 4, 2300), match.set(6, 3, 2400), match.set(5, 3, 2500), match.set(6, 4, 2600),
  ];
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


test('Sudoku keeps the three original rule sets, blank counts, time limits and sound setting', async () => {
  const { defaultSettings, ValidateSettings } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { difficulty: 'medium', timeLimitSec: 0, soundEnabled: true });
  assert.equal(ValidateSettings(defaultSettings), true);
  for (const change of [{ difficulty: 'easy' }, { difficulty: 'hard' }, { timeLimitSec: 60 }, { timeLimitSec: 180 }, { timeLimitSec: 300 }, { soundEnabled: false }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true, JSON.stringify(change));
  }
  for (const change of [{ difficulty: 'expert' }, { timeLimitSec: 30 }, { timeLimitSec: '60' }, { soundEnabled: 'yes' }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
  const { gridConfig } = await LoadLogic();
  assert.deepEqual(gridConfig, {
    easy: { kind: 'latin-square', size: 4, blanks: 6 },
    medium: { kind: 'magic-square', size: 3, blanks: 6 },
    hard: { kind: 'sudoku', size: 9, blanks: 50 },
  });
});

test('each board uses its rule, its original answer grid and its blank count', async () => {
  const { CreateNumberGrid } = await LoadLogic();
  const easy = CreateNumberGrid('easy', () => 0);
  assert.deepEqual([easy.kind, easy.size, easy.maxValue], ['latin-square', 4, 4]);
  assert.deepEqual(easy.values, [1, 0, 0, 0, 0, 0, 0, 1, 3, 4, 1, 2, 4, 1, 2, 3]);
  const medium = CreateNumberGrid('medium', () => 0);
  assert.deepEqual([medium.kind, medium.size, medium.maxValue], ['magic-square', 3, 9]);
  assert.deepEqual(medium.values, [8, 0, 0, 0, 0, 0, 0, 9, 2]);
  const hard = CreateNumberGrid('hard', () => 0);
  assert.deepEqual([hard.kind, hard.size, hard.maxValue], ['sudoku', 9, 9]);
  assert.equal(hard.givens.filter(given => !given).length, 50);
  assert.deepEqual(hard.values, sudokuSolution.map((value, index) => index === 0 || index > 50 ? value : 0));
  for (const grid of [easy, medium, hard]) assert.deepEqual(grid.givens, grid.values.map(Boolean));
});

test('a full board is checked against its rule, so any correct filling counts', async () => {
  const { IsValidGrid } = await LoadLogic();
  assert.equal(IsValidGrid('latin-square', 4, [1, 2, 3, 4, 2, 3, 4, 1, 3, 4, 1, 2, 4, 1, 2, 3]), true);
  assert.equal(IsValidGrid('latin-square', 4, [1, 2, 3, 4, 2, 1, 4, 3, 3, 4, 1, 2, 4, 3, 2, 1]), true, 'Another Latin square is still correct.');
  assert.equal(IsValidGrid('latin-square', 4, [1, 2, 3, 4, 2, 3, 4, 1, 3, 4, 1, 2, 4, 1, 3, 2]), false);
  assert.equal(IsValidGrid('magic-square', 3, [8, 1, 6, 3, 5, 7, 4, 9, 2]), true);
  assert.equal(IsValidGrid('magic-square', 3, [8, 1, 6, 3, 5, 7, 4, 2, 9]), false);
  assert.equal(IsValidGrid('magic-square', 3, [5, 5, 5, 5, 5, 5, 5, 5, 5]), false, 'Each of 1 to 9 is used once.');
  assert.equal(IsValidGrid('sudoku', 9, sudokuSolution), true);
  const rowsSwapped = [...sudokuSolution.slice(0, 9), ...sudokuSolution.slice(18, 27), ...sudokuSolution.slice(9, 18), ...sudokuSolution.slice(27)];
  assert.equal(IsValidGrid('sudoku', 9, rowsSwapped), true, 'Swapping two rows inside a band is still a valid sudoku.');
  const cellsSwapped = [...sudokuSolution];
  [cellsSwapped[9], cellsSwapped[10]] = [cellsSwapped[10], cellsSwapped[9]];
  assert.equal(IsValidGrid('sudoku', 9, cellsSwapped), false);
  assert.equal(IsValidGrid('sudoku', 9, sudokuSolution.map((value, index) => index ? value : 0)), false, 'A board with a blank is not finished.');
});

test('a match cycles or sets values, counts full boards that break the rule and ends when solved', async () => {
  const { NumberGridMatch } = await LoadLogic();
  const match = new NumberGridMatch('easy', 1000, () => 0);
  assert.deepEqual(match.cycle(0, 1200), { accepted: false, solved: false, fullWrong: false }, 'Given numbers cannot change.');
  const results = PlayEasy(match);
  assert.deepEqual(results[3], { accepted: false, solved: false, fullWrong: false }, 'Setting the same number again is not a move.');
  assert.deepEqual(results[7], { accepted: true, solved: false, fullWrong: true });
  assert.deepEqual(results[8], { accepted: true, solved: false, fullWrong: true });
  assert.deepEqual(results.at(-1), { accepted: true, solved: true, fullWrong: false });
  assert.deepEqual([match.outcome, match.moves, match.errors, match.blanksLeft], ['Victory', 9, 2, 0]);
  assert.deepEqual(match.set(6, 1, 2700), { accepted: false, solved: true, fullWrong: false }, 'A solved board takes no changes.');
  assert.equal(match.expire(), null);
  assert.deepEqual(match.rows, [
    { move: 1, row: 1, col: 2, value: 1, thinkMs: 500, blanksLeft: 5 },
    { move: 2, row: 1, col: 2, value: 2, thinkMs: 200, blanksLeft: 5 },
    { move: 3, row: 1, col: 3, value: 3, thinkMs: 300, blanksLeft: 4 },
    { move: 4, row: 1, col: 4, value: 4, thinkMs: 100, blanksLeft: 3 },
    { move: 5, row: 2, col: 1, value: 2, thinkMs: 100, blanksLeft: 2 },
    { move: 6, row: 2, col: 2, value: 4, thinkMs: 100, blanksLeft: 1 },
    { move: 7, row: 2, col: 3, value: 3, thinkMs: 100, blanksLeft: 0 },
    { move: 8, row: 2, col: 2, value: 3, thinkMs: 100, blanksLeft: 0 },
    { move: 9, row: 2, col: 3, value: 4, thinkMs: 100, blanksLeft: 0 },
  ]);
});

test('a tap past the largest number clears the cell, and 0 clears it from the keyboard', async () => {
  const { NumberGridMatch } = await LoadLogic();
  const match = new NumberGridMatch('medium', 0, () => 0);
  match.set(1, 9, 100);
  assert.equal(match.blanksLeft, 5);
  match.cycle(1, 200);
  assert.deepEqual([match.values[1], match.blanksLeft], [0, 6]);
  match.set(2, 6, 300);
  match.set(2, 0, 400);
  assert.deepEqual([match.values[2], match.blanksLeft, match.moves], [0, 6, 4]);
});

test('the hard board accepts a correct sudoku that differs from the stored answer', async () => {
  const { NumberGridMatch } = await LoadLogic();
  const match = new NumberGridMatch('hard', 0, () => 0);
  const answer = [...sudokuSolution.slice(0, 9), ...sudokuSolution.slice(18, 27), ...sudokuSolution.slice(9, 18), ...sudokuSolution.slice(27)];
  const blanks = match.givens.flatMap((given, index) => given ? [] : [index]);
  const results = blanks.map((index, step) => match.set(index, answer[index], 100 + step));
  assert.deepEqual(results.at(-1), { accepted: true, solved: true, fullWrong: false });
  assert.deepEqual([match.outcome, match.errors], ['Victory', 0]);
});

test('the time limit ends an unfinished board and stops further changes', async () => {
  const { NumberGridMatch } = await LoadLogic();
  const timed = new NumberGridMatch('medium', 0, () => 0);
  timed.set(1, 1, 500);
  assert.equal(timed.expire(), 'TimeUp');
  assert.deepEqual(timed.cycle(2, 60100), { accepted: false, solved: false, fullWrong: false });
  assert.deepEqual([timed.outcome, timed.moves, timed.blanksLeft], ['TimeUp', 1, 5]);
});

test('the summary keeps the original fields and adds the blanks left and the mean move time', async () => {
  const logic = await LoadLogic();
  const solved = new logic.NumberGridMatch('easy', 1000, () => 0);
  PlayEasy(solved);
  assert.deepEqual(logic.SummarizeNumberGrid(solved, 1649), { duration: 1.6, completed: 1, moves: 9, errors: 2, boardSize: 4, puzzleKind: 0, initialBlanks: 6, blanksLeft: 0, meanThinkMs: 178 });
  const timed = new logic.NumberGridMatch('medium', 0, () => 0);
  timed.set(1, 1, 500);
  timed.expire();
  assert.deepEqual(logic.SummarizeNumberGrid(timed, 60000), { duration: 60, completed: 0, moves: 1, errors: 0, boardSize: 3, puzzleKind: 1, initialBlanks: 6, blanksLeft: 5, meanThinkMs: 500 });
  const hard = new logic.NumberGridMatch('hard', 0, () => 0);
  assert.deepEqual([logic.SummarizeNumberGrid(hard, 0).puzzleKind, logic.SummarizeNumberGrid(hard, 0).meanThinkMs], [2, null]);
});

test('Sudoku results save one numeric row per change through the private channel', async () => {
  const logic = await LoadLogic();
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/numberGrid': logic });
  const match = new logic.NumberGridMatch('medium', 0, () => 0);
  match.set(1, 1, 700);
  const score = BuildGameScore(match, 700);
  assert.equal(score.gameId, gameId);
  assert.deepEqual(score.rounds, [{ move: 1, row: 1, col: 2, value: 1, thinkMs: 700, blanksLeft: 5 }]);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, { difficulty: 'medium', timeLimitSec: 0, soundEnabled: true }, score));
});

test('number entries stay silent until the board is solved', async () => {
  const source = await readFile(new URL('../apps/rehabtrainerhub/games/sudoku/SudokuGame.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /PlaySuccessSound/, 'Only the solved board plays a success sound, through the end sound.');
  assert.match(source, /PlayGameEndSound\(/);
});

test('Sudoku owns its runtime, catalogue entry and results without Hub dependencies', async () => {
  await CheckGamePackaging(gameId, { component: 'SudokuGame', category: 'higher-cognition', version: '2.1.5' });
});

test('Sudoku private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('UX-868 handles local and forwarded Escape across the game screens and waits for result saving', async () => {
  const directory = GameRoot(gameId);
  const source = await readFile(`${directory}/SudokuGame.tsx`, 'utf8');
  const tree = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let registration, activePlay;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'RegisterGameEscape') registration = node.getText(tree);
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === 'isActivePlay') activePlay = node.initializer.arguments[0].getText(tree);
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(registration && activePlay, 'The component registers its screen and exit actions.');
  for (const file of ['SudokuGame.tsx', 'rules/SudokuTutorial.tsx', 'runtime/tour.ts']) {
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
    data: { ...envelope, type: 'init', version: '1.0.0', gameId: 'sudoku', escapeCommand: true } }));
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
