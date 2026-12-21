import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { GameRoot } from './brain-r2-game-checks.mjs';

export function CheckHexEscape() {
  return CheckGameEscape('hex', 'HexGame', [
    ['initialization', false, { matchRef: { current: null } }],
    ['final board feedback', false, { matchRef: { current: { outcome: 'Victory' } } }],
    ['board in play', true, { matchRef: { current: { outcome: null } } }],
  ]);
}

if (import.meta.main) test('hex dispatches Escape for every screen and waits for result saving', CheckHexEscape);

// Exercise the game's registration, including its screen selection, on the real private-port bridge.
export async function CheckGameEscape(gameId, component, screens) {
  const read = file => readFile(resolve(GameRoot(gameId), file), 'utf8');
  const { version } = JSON.parse(await read('package.json'));
  const listeners = new Map();
  const events = [];
  const parent = {};
  const window = {
    parent,
    addEventListener(type, listener, capture) {
      if (type === 'keydown') assert.equal(capture, true);
      listeners.set(type, listener);
    },
    removeEventListener: type => listeners.delete(type),
    dispatchEvent: event => events.push(event.detail),
  };
  const document = { referrer: 'https://trainerhub.cc/' };
  let now = 0;
  const code = ts.transpileModule(await read('runtime/hubBridge.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const actions = [];
  const port = { start() {}, postMessage: message => actions.push([message.type, message.payload]) };
  const schema = 'trainerhub.game/v1';
  const sessionNonce = 'c'.repeat(64);
  const receive = data => port.onmessage({ data: { schema, sessionNonce, ...data } });
  const forward = requestId => receive({ type: 'escape', requestId });
  const ack = requestId => ['escape-ack', { requestId }];
  const check = (...expected) => assert.deepEqual(actions.splice(0), expected);

  function Connect(options) {
    const module = { exports: {} };
    new Function('require', 'module', 'exports', 'window', 'document', 'performance', code)(
      name => name.endsWith('package.json') ? { version } : { DisposeAudioFeedback() {} },
      module, module.exports, window, document, { now: () => now });
    module.exports.InstallHubBridge();
    listeners.get('message')({ source: parent, origin: 'https://trainerhub.cc', ports: [port],
      data: { schema, type: 'init', gameId, version, sessionNonce, ...options } });
    return module.exports;
  }
  Connect({});
  check(['ready', {}]);
  forward(1);
  check();
  const bridge = Connect({ escapeCommand: true });
  check(['ready', { escapeCommand: true }]);
  forward(1);
  check(ack(1), ['exit', {}]);
  receive({ type: 'escape', requestId: 2, unexpected: true });
  receive({ type: 'escape', requestId: 2, sessionNonce: 'wrong' });
  forward(1);
  check();

  const source = await read(component + '.tsx');
  const tree = ts.createSourceFile(component, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let registration, resume, fullscreenChanged, retryFocus;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'RegisterGameEscape') registration = node;
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === 'resume') resume = node.initializer.arguments[0];
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === 'fullscreenChanged') fullscreenChanged = node.initializer;
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'useLayoutEffect'
      && node.arguments[0].getText(tree).includes('focusRetryOnMount.current = false')) retryFocus = node.arguments[0];
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(registration, 'the component registers its screens and actions');
  const scope = {
    RegisterGameEscape: bridge.RegisterGameEscape,
    phaseRef: { current: 'menu' },
    pausedRef: { current: false },
    confirmingExit: false,
    setConfirmingExit: value => { scope.confirmingExit = value; },
    continueRef: { current: { focus: () => actions.push('continue focus') } },
    retryRef: { current: { focus: () => actions.push('retry focus') } },
    focusRetryOnMount: { current: false },
    restoreStopRef: { current: false },
    setPaused() {},
    SetMovingCardPaused() {},
    runRef: { current: null },
    checksRef: { current: null },
    pauseClockRef: { current: null },
    endingRef: { current: false },
    skipFinishRef: { current: false },
    setFullscreenInterrupted() {},
    window, document,
    GuardFullscreenPause: bridge.GuardFullscreenPause,
    pause: () => { scope.pausedRef.current = true; actions.push('pause'); },
    exit: () => actions.push('exit'),
  };
  let unregister;
  const evaluate = node => new Function(...Object.keys(scope), 'return ' + node.getText(tree))(...Object.values(scope));
  const render = state => {
    unregister?.();
    Object.assign(scope, state);
    unregister = evaluate(registration);
  };
  const key = (repeat = false) => {
    let prevented = false, stopped = false;
    listeners.get('keydown')({ key: 'Escape', repeat, preventDefault() { prevented = true; },
      stopImmediatePropagation() { stopped = true; } });
    assert.ok(prevented && stopped);
  };
  render({});
  for (const phase of ['menu', 'rules']) {
    scope.phaseRef.current = phase;
    now += 500;
    key();
    check('exit');
  }
  for (const [name, playing, state] of screens) {
    scope.phaseRef.current = 'running';
    scope.pausedRef.current = false;
    render(state);
    now += 500;
    if (!playing) {
      evaluate(fullscreenChanged)();
      check();
    }
    key();
    assert.deepEqual(actions.splice(0), [playing ? 'pause' : 'exit'], name);
  }
  assert.ok(screens.at(-1)[1], 'finish the screen cases in active play');
  scope.pausedRef.current = false;
  now += 500;
  forward(2);
  check(ack(2), 'pause');
  now += 499;
  forward(3);
  check(ack(3));
  now++;
  key(true);
  check();
  key();
  check('continue focus');
  assert.equal(scope.confirmingExit, true);
  render({});
  now += 500;
  forward(4);
  check(ack(4), 'exit');

  // Losing fullscreen can also happen without a key. It cannot confirm the player's exit.
  now += 500;
  evaluate(fullscreenChanged)();
  assert.ok(!actions.includes('exit'));
  actions.length = 0;
  evaluate(resume)();
  assert.equal(scope.confirmingExit, false);
  assert.equal(scope.pausedRef.current, false);
  render({});
  now += 500;
  evaluate(fullscreenChanged)();
  key();
  check('pause');
  now += 500;
  key();
  check('continue focus');

  scope.phaseRef.current = 'results';
  for (const [id, outcome] of [[5, 'saved'], [6, 'error']]) {
    now += 500;
    bridge.SendGameResult({}, {}, []);
    assert.equal(actions.pop()[0], 'result');
    forward(id);
    check(ack(id));
    receive({ type: 'saved', state: 'saving' });
    check();
    if (outcome === 'error') scope.retryRef.current = null;
    receive({ type: 'saved', state: outcome });
    if (outcome === 'saved') check('exit');
    else {
      assert.equal(scope.focusRetryOnMount.current, true);
      scope.retryRef.current = { focus: () => actions.push('retry focus') };
      scope.phase = 'results';
      scope.saveState = 'error';
      evaluate(retryFocus)();
      check('retry focus');
    }
  }
  now += 500;
  key();
  check('retry focus');
  bridge.RetryGameSave();
  assert.equal(events.at(-1), 'saving');
  check(['retry', {}]);
  receive({ type: 'saved', state: 'saved' });
  check();
  now += 500;
  key();
  check('exit');
  unregister();
  assert.ok(!listeners.has('keydown'));
  const standalone = Connect({ escapeCommand: true, mode: 'standalone' });
  check(['ready', { escapeCommand: true }]);
  scope.RegisterGameEscape = standalone.RegisterGameEscape;
  render({});
  standalone.SendGameResult({}, {}, []);
  assert.equal(actions.pop()[0], 'result');
  forward(1);
  check(ack(1), 'exit');
  unregister();
  assert.match(source, /role="status"[^>]*>[^\n]*Press Esc again to end the game[^\n]*再按一次 Esc 結束遊戲/);
  assert.match(source, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(source, /'Saving…' : '正在儲存…'/);
  assert.match(source.slice(0, source.indexOf('SendGameResult({')), /phaseRef\.current = 'results'/,
    'an Escape arriving before React renders the published result enters the save guard');
  assert.doesNotMatch(await read('runtime/tour.ts'), /\.key === 'Escape'/);
  const tutorial = source.match(/from '\.\/(rules\/\w+Tutorial)'/)[1];
  assert.doesNotMatch(await read(tutorial + '.tsx'), /\.key === 'Escape'/);
}
