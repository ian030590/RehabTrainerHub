import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '..');
const gameRoot = resolve(root, 'apps/rehabtrainerhub/games/motor-cortex-rehab');

test('input frames require private nonce, increasing sequence and bounded xyz coordinates', async () => {
  const { AcceptHandInput } = await LoadModule('runtime/handInput.ts');
  const state = { sessionNonce: 'a'.repeat(64), sequence: -1 };
  const message = { schema: 'trainerhub.input/v1', sessionNonce: state.sessionNonce, sequence: 0, type: 'frame',
    payload: { timestamp: 100, landmarks: Array.from({ length: 21 }, () => ({ x: 0.1, y: 0.2, z: -0.3 })) } };
  assert.equal(AcceptHandInput(message, { ...state }), true);
  for (const change of [{ sessionNonce: 'b'.repeat(64) }, { sequence: -1 }, { schema: 'unknown' },
    { payload: { ...message.payload, image: 'private' } },
    { payload: { ...message.payload, landmarks: [{ x: NaN, y: 0, z: 0 }] } },
    { payload: { ...message.payload, landmarks: Array.from({ length: 21 }, () => ({ x: 100, y: 0, z: 0 })) } }]) {
    assert.equal(AcceptHandInput({ ...message, ...change }, { ...state }), false);
  }
  assert.equal(AcceptHandInput(message, state), true);
  assert.equal(AcceptHandInput(message, state), false);
  assert.equal(AcceptHandInput({ ...message, sequence: 1, payload: { timestamp: 200, landmarks: [] } }, state), true);
});

async function CreateBridge() {
  const { AcceptHandInput } = await LoadModule('runtime/handInput.ts');
  const listeners = new Map();
  const events = [];
  const sent = [];
  const parent = {};
  const window = { parent, setTimeout, clearTimeout,
    addEventListener(type, listener, capture) {
      if (type === 'keydown') assert.equal(capture, true);
      listeners.set(type, listener);
    },
    removeEventListener: type => listeners.delete(type),
    dispatchEvent: event => { events.push(event); listeners.get(event.type)?.(event); },
  };
  const module = { exports: {} };
  const source = ts.transpileModule(await readFile(resolve(gameRoot, 'runtime/hubBridge.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('module', 'exports', 'require', 'window', 'document', source)(module, module.exports,
    path => path.endsWith('package.json') ? { version: '2.0.1' } : { AcceptHandInput, DisposeAudioFeedback() {} }, window,
    { referrer: 'https://trainerhub.cc/' });
  const bridge = module.exports;
  bridge.InstallHubBridge();
  const init = listeners.get('message');
  const port = { postMessage: message => sent.push(message), start() {} };
  const message = { schema: 'trainerhub.game/v1', type: 'init', gameId: 'motor-cortex-rehab',
    version: '2.0.1', sessionNonce: 'a'.repeat(64), language: 'en' };
  const connect = initOptions => init({ data: { ...message, ...initOptions }, source: parent, origin: 'https://trainerhub.cc', ports: [port] });
  return { bridge, events, listeners, sent, parent, init, connect, port, message };
}

test('motor tracking bridge accepts one parent port, rejects forged input and cancels unfinished startup', async () => {
  const { bridge, events, listeners, sent, parent, init, connect, port, message } = await CreateBridge();
  init({ data: message, source: {}, origin: 'https://trainerhub.cc', ports: [port] });
  init({ data: message, source: parent, origin: 'https://evil.example', ports: [port] });
  assert.deepEqual(sent, []);
  connect();
  assert.equal(bridge.GetGameLanguage(), 'en');
  assert.equal(bridge.IsHubGame(), true);
  assert.equal(sent[0].type, 'ready');
  assert.deepEqual(sent[0].payload, {}, 'Older hosts receive the original ready envelope.');
  assert.equal(listeners.has('message'), false);
  const frame = { schema: 'trainerhub.input/v1', sessionNonce: message.sessionNonce,
    sequence: 0, type: 'frame', payload: { timestamp: 100, landmarks: [] } };
  port.onmessage({ data: { ...frame, sessionNonce: 'b'.repeat(64) } });
  port.onmessage({ data: frame });
  port.onmessage({ data: frame });
  assert.equal(events.filter(event => event.type === 'game:input').length, 1);
  const pending = bridge.StartHandInput();
  bridge.StopHandInput();
  await assert.rejects(pending, /cancelled/);
  assert.equal(listeners.has('game:input'), false);
  assert.deepEqual(sent.slice(-2).map(message => message.type), ['input-start', 'input-stop']);
});

test('UX-868 Escape guards play, confirms exit and waits for a saved result', async context => {
  const { bridge, events, listeners, sent, connect, port, message } = await CreateBridge();
  connect({ escapeCommand: true });
  let now = 0;
  context.mock.method(performance, 'now', () => now);
  const component = await readFile(resolve(gameRoot, 'MotorCortexRehabGame.tsx'), 'utf8');
  const tree = ts.createSourceFile('motor.tsx', component, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let registration;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'RegisterGameEscape') registration = node;
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(registration);
  const phaseRef = { current: 'menu' }, pausedRef = { current: false }, actions = [];
  const continueRef = { current: { focus: () => actions.push('continue focus') } };
  const retryRef = { current: { focus: () => actions.push('retry focus') } };
  let confirmingExit = false, unregister;
  const register = new Function('RegisterGameEscape', 'phaseRef', 'pausedRef', 'confirmingExit', 'setConfirmingExit',
    'continueRef', 'retryRef', 'focusRetryOnMount', 'pause', 'exitGame', 'return ' + registration.getText(tree));
  const render = () => {
    unregister?.();
    unregister = register(bridge.RegisterGameEscape, phaseRef, pausedRef, confirmingExit, value => { confirmingExit = value; },
      continueRef, retryRef, { current: false }, () => { pausedRef.current = true; actions.push('pause'); }, () => actions.push('exit'));
  };
  render();
  const key = (repeat = false) => {
    const e = { key: 'Escape', repeat, prevented: false, stopped: false,
      preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; } };
    listeners.get('keydown')(e);
    assert.ok(e.prevented && e.stopped);
  };
  const command = requestId => ({ schema: message.schema, sessionNonce: message.sessionNonce, type: 'escape', requestId });
  const receive = data => port.onmessage({ data });
  const forwarded = requestId => {
    const count = sent.length;
    receive(command(requestId));
    assert.equal(sent[count]?.type, 'escape-ack');
    assert.deepEqual(sent[count].payload, { requestId });
  };
  const saved = state => receive({ schema: message.schema, sessionNonce: message.sessionNonce, type: 'saved', state });
  for (const phase of ['menu', 'rules', 'ready', 'initializing']) {
    phaseRef.current = phase;
    now += 500;
    key();
    assert.deepEqual(actions.splice(0), ['exit'], phase);
  }
  assert.deepEqual(sent[0].payload, { escapeCommand: true });
  for (const invalid of [{ sessionNonce: 'wrong' }, { requestId: 0 }, { extra: true }]) receive({ ...command(1), ...invalid });
  assert.equal(sent.length, 1);
  phaseRef.current = 'playing';
  now += 500;
  const send = port.postMessage;
  port.postMessage = value => {
    if (value.type === 'escape-ack') assert.equal(actions.length, 0, 'ack precedes game work');
    send(value);
  };
  forwarded(1);
  assert.deepEqual(actions.splice(0), ['pause']);
  receive(command(1));
  assert.equal(sent.length, 2, 'replayed command rejected');
  now += 499;
  forwarded(2);
  assert.deepEqual(actions, []);
  now++;
  key(true);
  assert.deepEqual(actions, []);
  key();
  assert.equal(confirmingExit, true);
  assert.deepEqual(actions.splice(0), ['continue focus']);
  render();
  key();
  assert.deepEqual(actions, []);
  now += 500;
  forwarded(3);
  assert.deepEqual(actions.splice(0), ['exit']);

  // The browser may consume Escape to leave fullscreen and pause play without a keydown.
  now += 1000;
  confirmingExit = false;
  render();
  bridge.GuardFullscreenPause();
  key();
  assert.deepEqual(actions, []);
  now += 500;
  key();
  assert.deepEqual(actions.splice(0), ['continue focus']);
  phaseRef.current = 'results';
  for (const outcome of ['saved', 'error']) {
    bridge.SendGameResult({}, {}, []);
    now += 500;
    forwarded(outcome === 'saved' ? 4 : 5);
    assert.deepEqual(actions, [], 'pending save keeps results visible');
    saved('saving');
    assert.deepEqual(actions, []);
    saved(outcome);
    assert.deepEqual(actions.splice(0), outcome === 'saved' ? ['exit'] : ['retry focus']);
  }
  now += 500;
  key();
  assert.deepEqual(actions.splice(0), ['retry focus']);
  bridge.RetryGameSave();
  assert.equal(events.at(-1).detail, 'saving', 'start displaying the retry before the host responds');
  saved('saved');
  assert.deepEqual(actions, [], 'after failure the player controls exit');
  now += 500;
  key();
  assert.deepEqual(actions.splice(0), ['exit']);
  unregister();
  assert.equal(listeners.has('keydown'), false);
});

test('an Escape received before the game mounts acknowledges and exits initialization', async () => {
  const { connect, message, port, sent } = await CreateBridge();
  connect({ escapeCommand: true });
  port.onmessage({ data: { schema: message.schema, type: 'escape', sessionNonce: message.sessionNonce, requestId: 1 } });
  assert.deepEqual(sent.map(item => item.type), ['ready', 'escape-ack', 'input-stop', 'exit']);
});

test('pause confirmation is bilingual, Continue clears it, and a failed result focuses Retry', async () => {
  const source = await readFile(resolve(gameRoot, 'MotorCortexRehabGame.tsx'), 'utf8');
  assert.match(source, /role="status"[^>]*>[^\n]*Press Esc again to end the game[^\n]*再按一次 Esc 結束遊戲/);
  assert.match(source.slice(source.indexOf('const resume ='), source.indexOf('const showConfiguration')), /setConfirmingExit\(false\)/);
  assert.match(source, /saveState === 'error' && focusRetryOnMount\.current[\s\S]*?retryRef\.current\?\.focus\(\)/);
  assert.match(source, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(source, /'Saving…' : '正在儲存…'/);
});

async function LoadModule(path) {
  const source = await readFile(resolve(gameRoot, path), 'utf8');
  const module = { exports: {} };
  new Function('module', 'exports', ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(module, module.exports);
  return module.exports;
}
