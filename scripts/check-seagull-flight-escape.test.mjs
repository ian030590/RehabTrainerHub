import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import ts from 'typescript';
import { GameRoot } from './brain-r2-game-checks.mjs';

// Run each package's private port and the Escape callbacks registered by its React component.
export async function CheckGameEscape(game, component, stages, phases = []) {
  const read = name => readFile(resolve(GameRoot(game), name), 'utf8');
  const { version } = JSON.parse(await read('package.json'));
  const source = await read(component + '.tsx');
  const parsed = ts.createSourceFile(component + '.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let registration, retryFocus, resume;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(parsed) === 'RegisterGameEscape') registration = node;
    if (ts.isCallExpression(node) && node.expression.getText(parsed) === 'useLayoutEffect'
      && node.arguments[0].getText(parsed).includes('focusRetryOnMount.current = false')) retryFocus = node.arguments[0];
    if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === 'resume') resume = node.initializer.arguments[0];
    ts.forEachChild(node, Visit);
  }
  Visit(parsed);
  assert.ok(registration && retryFocus && resume);
  let now = 0;
  const listeners = new Map(), calls = [], events = [];
  const port = { start() {}, postMessage: message => calls.push([message.type, message.payload]) };
  const window = { parent: {}, dispatchEvent: event => events.push(event.detail),
    addEventListener(type, fn, capture) {
      if (type === 'keydown') assert.equal(capture, true);
      listeners.set(type, fn);
    },
    removeEventListener: type => listeners.delete(type),
  };
  const options = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 };
  const module = { exports: {} };
  const dependencies = { '../package.json': { version }, './soundManager': { DisposeAudioFeedback() {} },
    './sensorInput': { AcceptSensorInput: () => false } };
  const code = ts.transpileModule(await read('runtime/hubBridge.ts'), { compilerOptions: options }).outputText;
  new Function('module', 'exports', 'require', 'window', 'document', 'performance', code)(
    module, module.exports, name => dependencies[name], window, { referrer: 'https://trainerhub.cc/' }, { now: () => now });
  const bridge = module.exports;
  const envelope = { schema: 'trainerhub.game/v1', sessionNonce: 'a'.repeat(64) };
  const receive = payload => port.onmessage({ data: { ...envelope, ...payload } });
  const forward = requestId => receive({ type: 'escape', requestId });
  const ack = requestId => ['escape-ack', { requestId }];
  const check = (...expected) => assert.deepEqual(calls.splice(0), expected);
  bridge.InstallHubBridge();
  listeners.get('message')({ source: window.parent, origin: 'https://trainerhub.cc', ports: [port],
    data: { ...envelope, gameId: game, version, type: 'init', escapeCommand: true } });
  check(['ready', { escapeCommand: true }]);
  receive({ type: 'escape', requestId: 1, extra: true });
  receive({ type: 'escape', requestId: 1, sessionNonce: 'wrong' });
  check();
  forward(1); await Promise.resolve();
  check(ack(1), ...(['seagull-flight', 'oculomotor-training'].includes(game) ? [['input-stop', {}]] : []), ['exit', {}]);
  forward(2); forward(2);
  check(ack(2));

  const scope = {
    RegisterGameEscape: bridge.RegisterGameEscape, phaseRef: { current: 'menu' }, pausedRef: { current: false },
    window, cameraLostRef: { current: false }, reconnectingRef: { current: false }, restoreFullscreenRef: { current: false },
    restoreStopRef: { current: false }, pauseClockRef: { current: null }, resumeRunRef: { current: null },
    runRef: { current: null }, replayRef: { current: null }, clockRef: { current: { Resume() {} } },
    generationRef: { current: 0 }, setViewportMismatch() {}, SetReadingPaused() {}, setPaused() {}, PrepareAudioFeedback() {},
    confirmingExit: false, setConfirmingExit: value => { scope.confirmingExit = value; },
    continueRef: { current: { focus: () => calls.push('continue focus') } },
    retryRef: { current: null }, focusRetryOnMount: { current: false },
    pause: () => { scope.pausedRef.current = true; calls.push('pause'); }, exit: () => calls.push('exit'),
  };
  const evaluate = node => new Function(...Object.keys(scope), 'return ' + node.getText(parsed))(...Object.values(scope));
  let unregister;
  const render = state => {
    unregister?.();
    Object.assign(scope, state);
    unregister = evaluate(registration);
  };
  const key = (repeat = false) => {
    let prevented = false, stopped = false;
    listeners.get('keydown')({ key: 'Escape', repeat, preventDefault() { prevented = true; }, stopImmediatePropagation() { stopped = true; } });
    assert.ok(prevented && stopped);
  };
  render({});
  for (const phase of ['menu', 'rules', ...phases]) {
    scope.phaseRef.current = phase;
    now += 500; key(); check('exit');
  }
  scope.phaseRef.current = game === 'seagull-flight' ? 'playing' : 'running';
  for (const [screen, playing, state] of stages) {
    scope.pausedRef.current = false;
    render(state);
    now += 500; key();
    assert.deepEqual(calls.splice(0), [playing ? 'pause' : 'exit'], screen);
  }
  assert.ok(stages.at(-1)[1], 'The final fixture is active play.');
  scope.pausedRef.current = false;
  now += 500; forward(3); check(ack(3), 'pause');
  now += 499; forward(4); check(ack(4));
  now++; key(true); check();
  key(); check('continue focus');
  assert.equal(scope.confirmingExit, true);
  render({});
  await evaluate(resume)();
  assert.equal(scope.confirmingExit, false); assert.equal(scope.pausedRef.current, false);
  render({}); now += 500; key(); check('pause');
  now += 500; key(); check('continue focus');
  render({}); now += 500; key(); check('exit');
  assert.match(source, /role="status"[^>]*>[^\n]*Press Esc again to end the game[^\n]*再按一次 Esc 結束遊戲/);
  now += 500; bridge.GuardFullscreenPause(); key(); check();

  scope.phaseRef.current = 'results';
  const sendResult = () => game === 'oculomotor-training'
    ? bridge.SendGameResult({ config: {}, score: {} }) : bridge.SendGameResult({}, {}, []);
  for (const [id, outcome] of [[5, 'saved'], [6, 'error']]) {
    sendResult(); assert.equal(calls.pop()[0], 'result');
    now += 500; forward(id); check(ack(id));
    receive({ type: 'saved', state: 'saving' }); check();
    receive({ type: 'saved', state: outcome });
    if (outcome === 'saved') {
      check('exit');
      now += 500; key(); check('exit');
    } else {
      check(); assert.equal(scope.focusRetryOnMount.current, true);
      scope.retryRef.current = { focus: () => calls.push('retry focus') };
      scope.phase = 'results'; scope.saveState = 'error';
      evaluate(retryFocus)(); check('retry focus');
      now += 500; key(); check('retry focus');
    }
  }
  bridge.RetryGameSave(); check(['retry', {}]); assert.equal(events.at(-1), 'saving');
  receive({ type: 'saved', state: 'saved' }); check();
  now += 500; key(); check('exit');
  unregister(); assert.equal(listeners.has('keydown'), false);
  const result = game === 'oculomotor-training' ? await read('OculomotorResults.tsx') : source;
  assert.match(result, /ref=\{retryRef\}[^>]*score-retry-button/);
  const labels = game === 'seagull-flight' ? await read('labels.ts') : result;
  assert.ok(labels.includes("'Saving…'") && labels.includes("'正在儲存…'"));
  const tutorial = source.match(/from '\.\/(rules\/\w+Tutorial)'/)[1];
  for (const file of ['runtime/tour.ts', tutorial + '.tsx']) assert.doesNotMatch(await read(file), /\.key === 'Escape'/);
}
