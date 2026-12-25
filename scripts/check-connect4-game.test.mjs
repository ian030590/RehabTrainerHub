import { runInNewContext } from 'node:vm';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import assert from 'node:assert/strict';
import test from 'node:test';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, FakeClock, LoadGameModule } from './brain-r2-game-checks.mjs';

const gameId = 'connect4';
const LoadLogic = () => LoadGameModule(gameId, 'logic/connect4.ts');
// Rows are written top to bottom, seven columns each; P is the player, A the computer.
const Board = (...rows) => {
  const padded = [...Array(6 - rows.length).fill('.......'), ...rows];
  return padded.flatMap(row => [...row].map(mark => mark === '.' ? null : mark));
};
const never = () => { throw new Error('No random choice expected.'); };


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

test('Connect 4 keeps the original opponent choices and sound setting', async () => {
  const { defaultSettings, ValidateSettings } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { difficulty: 'medium', soundEnabled: true });
  assert.equal(ValidateSettings(defaultSettings), true);
  for (const change of [{ difficulty: 'easy' }, { difficulty: 'hard' }, { soundEnabled: false }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true, JSON.stringify(change));
  }
  for (const change of [{ difficulty: 'expert' }, { difficulty: 2 }, { soundEnabled: 'yes' }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
  const { boardRows, boardCols } = await LoadLogic();
  assert.deepEqual([boardRows, boardCols], [6, 7]);
});

test('a disc lands on the lowest empty slot and four in a row counts in every direction', async () => {
  const { DropRow, FindLine } = await LoadLogic();
  assert.equal(DropRow(Board(), 3), 5);
  assert.equal(DropRow(Board('...P...', '...A...'), 3), 3);
  assert.equal(DropRow(Board('...P...', '...A...', '...P...', '...A...', '...P...', '...A...'), 3), null);
  assert.deepEqual(FindLine(Board('PPPP...'), 'P'), [35, 36, 37, 38]);
  assert.deepEqual(FindLine(Board('A......', 'A......', 'A......', 'A......'), 'A'), [14, 21, 28, 35]);
  assert.deepEqual(FindLine(Board('...P...', '..PA...', '.PAA...', 'PAAA...'), 'P'), [17, 23, 29, 35]);
  assert.deepEqual(FindLine(Board('P......', 'AP.....', 'AAP....', 'AAAP...'), 'P'), [14, 22, 30, 38]);
  assert.equal(FindLine(Board('PPP.PPP'), 'P'), null);
});

test('the computer follows the original policy for each opponent setting', async () => {
  const { ChooseComputerColumn } = await LoadLogic();
  // The computer can win in column 3 and the player threatens column 6.
  const both = Board('......P', '......P', 'AAA..PP');
  assert.equal(ChooseComputerColumn(both, 'easy', () => 0), 0, 'Easy plays a random legal column.');
  assert.equal(ChooseComputerColumn(both, 'medium', never), 3);
  assert.equal(ChooseComputerColumn(both, 'hard', never), 3, 'Winning comes before blocking.');
  const threat = Board('P.PP..A');
  assert.equal(ChooseComputerColumn(threat, 'hard', never), 1);
  assert.equal(ChooseComputerColumn(threat, 'medium', () => 0.99), 6, 'Medium does not block.');
  const fullFirst = Board('P......', 'A......', 'P......', 'A......', 'P......', 'A......');
  assert.equal(ChooseComputerColumn(fullFirst, 'easy', () => 0), 1, 'Full columns are skipped.');
});

test('a match counts taps on full columns, ignores taps on the computer turn and records each move', async () => {
  const { Connect4Match } = await LoadLogic();
  const match = new Connect4Match('easy', 1000);
  assert.deepEqual([match.board.length, match.turn], [42, 'player']);
  match.board = Board('...P...', '...A...', '...P...', '...A...', '...P...', '...A...');
  assert.deepEqual(match.play(3, 1500), { accepted: false, index: null, outcome: null });
  assert.deepEqual(match.play(3, 1600), { accepted: false, index: null, outcome: null });
  assert.equal(match.errors, 2);
  assert.deepEqual(match.play(0, 2500), { accepted: true, index: 35, outcome: null });
  assert.equal(match.turn, 'computer');
  assert.deepEqual(match.play(1, 2600), { accepted: false, index: null, outcome: null }, 'The computer turn takes no taps.');
  assert.equal(match.errors, 2);
  assert.deepEqual(match.computerTurn(() => 0, 3500), { index: 28, outcome: null }, 'Easy drops on the first open column.');
  assert.equal(match.turn, 'player');
  assert.deepEqual(match.play(6, 4700), { accepted: true, index: 41, outcome: null });
  assert.deepEqual(match.rows, [
    { move: 1, col: 1, height: 1, thinkMs: 1500, invalidTaps: 2 },
    { move: 2, col: 7, height: 1, thinkMs: 1200, invalidTaps: 0 },
  ]);
  assert.deepEqual([match.moves, match.opponentMoves], [2, 1]);
});

test('a match ends with four in a row for either side or a full board', async () => {
  const { Connect4Match } = await LoadLogic();
  const won = new Connect4Match('easy', 0);
  won.board = Board('PPP.AAA');
  assert.deepEqual(won.play(3, 100), { accepted: true, index: 38, outcome: 'Victory' });
  assert.deepEqual([won.turn, won.outcome, won.line], ['over', 'Victory', [35, 36, 37, 38]]);
  assert.deepEqual(won.play(0, 200), { accepted: false, index: null, outcome: null }, 'A finished match takes no taps.');
  const lost = new Connect4Match('medium', 0);
  lost.board = Board('P.....A', 'P.....A', 'P.....A');
  lost.turn = 'computer';
  assert.deepEqual(lost.computerTurn(never, 100), { index: 20, outcome: 'Defeat' });
  assert.deepEqual(lost.line, [20, 27, 34, 41]);
  const draw = new Connect4Match('hard', 0);
  draw.board = Board('A.PAPPA', 'PPAPPAP', 'PAPPAPP', 'PAAPPAA', 'APAAAPA', 'PAAAPAA');
  assert.deepEqual(draw.play(1, 100), { accepted: true, index: 1, outcome: 'Draw' });
  assert.equal(draw.line, null);
});

test('the summary keeps the original fields and adds the draw flag and the mean move time', async () => {
  const logic = await LoadLogic();
  const match = new logic.Connect4Match('medium', 0);
  match.play(2, 2000);
  match.computerTurn(() => 0, 3000);
  match.play(4, 7000);
  match.outcome = 'Victory';
  assert.deepEqual(logic.SummarizeConnect4(match, 7049), { duration: 7, completed: 1, draw: 0, moves: 2, errors: 0, opponentMoves: 1, meanThinkMs: 3000 });
  const empty = new logic.Connect4Match('hard', 0);
  empty.outcome = 'Draw';
  assert.deepEqual(logic.SummarizeConnect4(empty, 1260), { duration: 1.3, completed: 0, draw: 1, moves: 0, errors: 0, opponentMoves: 0, meanThinkMs: null });
});

test('Connect 4 results save one numeric row per move through the private channel', async () => {
  const logic = await LoadLogic();
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/connect4': logic });
  const match = new logic.Connect4Match('easy', 0);
  match.play(0, 1200);
  match.outcome = 'Defeat';
  const score = BuildGameScore(match, 4000);
  assert.equal(score.gameId, gameId);
  assert.deepEqual(score.rounds, [{ move: 1, col: 1, height: 1, thinkMs: 1200, invalidTaps: 0 }]);
  assert.equal(score.summary.completed, 0);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, { difficulty: 'easy', soundEnabled: true }, score));
});

test('Connect 4 owns its runtime, catalogue entry and results without Hub dependencies', async () => {
  await CheckGamePackaging(gameId, { component: 'Connect4Game', category: 'higher-cognition', version: '2.1.6' });
});

test('Connect 4 private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('connect4 Escape routes each screen, guards repeated presses and waits for result saving', async () => {
  const read = file => readFile(new URL('../apps/rehabtrainerhub/games/connect4/' + file, import.meta.url), 'utf8');
  const source = await read('Connect4Game.tsx');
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
      data: { ...header, type: 'init', gameId: 'connect4', version, ...options } });
  };
  connect({ escapeCommand: true });
  const forward = requestId => port.onmessage({ data: { ...header, type: 'escape', requestId } });
  forward(1);
  assert.deepEqual(log.splice(0), [['ready', { escapeCommand: true }], ['escape-ack', { requestId: 1 }], ['exit', {}]]);
  const scope = {
    ...bridge, document, confirmingExit: false, phaseRef: { current: 'menu' }, pausedRef: { current: false },
    matchRef: { current: {} },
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
    [scope.matchRef.current, 'outcome', 'Victory'],
    [scope.matchRef, 'current', null],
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
  assert.doesNotMatch(await read('rules/Connect4Tutorial.tsx'), /event\.key === 'Escape'/);
  assert.match(source, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(source, /'Saving…' : '正在儲存…'/);
});
