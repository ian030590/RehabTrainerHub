import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MessageChannel, receiveMessageOnPort } from 'node:worker_threads';
import { runInNewContext } from 'node:vm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 };

function LoadGameBridge(gameId, window, document, clock = performance) {
  const root = new URL(`../apps/rehabtrainerhub/games/${gameId}/`, import.meta.url);
  const read = file => readFileSync(new URL(file, root), 'utf8');
  const manifest = JSON.parse(read('package.json'));
  const { outputText } = ts.transpileModule(read('runtime/hubBridge.ts'), { compilerOptions });
  const bridge = {};
  const dependencies = { '../package.json': manifest, './soundManager': { DisposeAudioFeedback() {} } };
  new Function('exports', 'require', 'window', 'document', 'performance', outputText)(
    bridge, name => dependencies[name] ?? {}, window, document, clock,
  );
  return { bridge, manifest };
}

export function AssertGameResultDelivery(gameId, source) {
  const wrapper = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  const bridgeImport = wrapper.statements.find(statement => ts.isImportDeclaration(statement)
    && statement.moduleSpecifier.text === './runtime/hubBridge' && !statement.importClause?.isTypeOnly);
  const resultImport = bridgeImport?.importClause?.namedBindings?.elements?.find(binding =>
    !binding.isTypeOnly && (binding.propertyName ?? binding.name).text === 'SendGameResult');
  assert.ok(resultImport, `${gameId} must import SendGameResult from its own bridge`);

  function FindResultCall(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)
      && node.expression.text === resultImport.name.text && node.arguments.length) return node;
    return ts.forEachChild(node, FindResultCall);
  }
  const call = FindResultCall(wrapper);
  assert.ok(call, `${gameId} must call SendGameResult with its result`);
  if (gameId === 'oculomotor-training') {
    const payload = call.arguments[0];
    assert.ok(ts.isObjectLiteralExpression(payload), 'Oculomotor must send its completed result');
    const score = payload.properties.find(field => ts.isPropertyAssignment(field) && field.name.getText(wrapper) === 'score');
    assert.equal(score?.initializer.getText(wrapper), 'BuildGameScore(completed)');
  }

  const window = new EventTarget();
  window.parent = {};
  const origin = 'https://trainerhub.cc';
  const { bridge, manifest } = LoadGameBridge(gameId, window, { referrer: origin });

  const { port1, port2 } = new MessageChannel();
  try {
    const envelope = { schema: 'trainerhub.game/v1', gameId, version: manifest.version, sessionNonce: 'a'.repeat(64) };
    bridge.InstallHubBridge();
    window.dispatchEvent(Object.assign(new Event('message'), {
      source: window.parent, origin, ports: [port2], data: { ...envelope, type: 'init' },
    }));
    const ready = receiveMessageOnPort(port1)?.message;
    assert.equal(ready?.type, 'ready', `${gameId} must connect to the private port`);
    const config = { rounds: 1 };
    const score = { schema: 'rehab-trainer.game-score/v1', gameId, summary: { hits: 1 }, rounds: [{ hit: 1 }] };
    if (gameId === 'oculomotor-training') bridge.SendGameResult({ config, score });
    else bridge.SendGameResult(config, score.summary, score.rounds);
    assert.deepEqual(receiveMessageOnPort(port1)?.message, {
      ...envelope, sequence: ready.sequence + 1, type: 'result', payload: { config, score },
    }, `${gameId} must send the complete result on the negotiated port`);
  } finally {
    port1.close();
    port2.close();
  }
}

function ReadEscapeControls(gameId, component) {
  const path = component + '.tsx';
  const source = readFileSync(new URL(`../apps/rehabtrainerhub/games/${gameId}/${path}`, import.meta.url), 'utf8');
  const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const declarations = new Map();
  let registrationEffect, retryLayout, resumeButton, retryButton, prompt;
  function Visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name) declarations.set(node.name.text, node);
    if (ts.isVariableDeclaration(node)) declarations.set(node.name.getText(tree), node.initializer);
    if (ts.isCallExpression(node)) {
      const name = node.expression.getText(tree);
      if ((name === 'useLayoutEffect' || name === 'useEffect') && node.arguments[0].getText(tree).includes('RegisterGameEscape(')) {
        registrationEffect = node;
      }
      if (name === 'useLayoutEffect' && node.arguments[0].getText(tree).includes("saveState === 'error'")) {
        retryLayout = node.arguments[0];
      }
    }
    if (ts.isJsxOpeningElement(node)) {
      const attributes = Object.fromEntries(node.attributes.properties.map(attr => [attr.name?.text, attr.initializer]));
      if (node.tagName.getText(tree) === 'button') {
        if (attributes.id?.text === 'resume') resumeButton = attributes;
        if (attributes.className?.text?.includes('score-retry-button')) retryButton = attributes;
      }
      if (attributes.role?.text === 'status') {
        const element = node.parent;
        const expression = ts.isBinaryExpression(element.parent) ? element.parent : element;
        if (/confirm(?:ing)?Exit/.test(expression.getText(tree))) prompt = expression;
      }
    }
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(registrationEffect && retryLayout && resumeButton && retryButton && prompt,
    'The component must wire Escape, its status message, Continue and Retry');
  const click = resumeButton.onClick.expression;
  const resume = ts.isIdentifier(click) ? declarations.get(click.text) : click;
  const pause = declarations.get('pause').arguments[0];
  const compile = node => ts.transpileModule('(' + node.getText(tree) + ')', { fileName: path,
    compilerOptions: { ...compilerOptions, jsx: ts.JsxEmit.React, jsxFactory: 'createElement' } }).outputText;
  return {
    register: compile(registrationEffect.arguments[0]), deps: compile(registrationEffect.arguments[1]),
    pause: compile(pause), resume: compile(resume), prompt: compile(prompt), retryLayout: compile(retryLayout),
    resumeRef: resumeButton.ref?.expression.text, retryRef: retryButton.ref.expression.text,
    retry: compile(retryButton.onClick.expression),
  };
}

function OpenEscapeSession(gameId, window, document, clock, mode) {
  const { bridge, manifest } = LoadGameBridge(gameId, window, document, clock);
  const messages = [];
  const port = Object.assign(new EventTarget(), {
    start() {}, postMessage: message => messages.push(message),
  });
  const header = { schema: 'trainerhub.game/v1', sessionNonce: 'a'.repeat(64) };
  const receive = data => port.onmessage({ data: { ...header, ...data } });
  const take = () => messages.splice(0).map(({ type, payload }) => [type, payload]);
  bridge.InstallHubBridge();
  window.dispatchEvent(Object.assign(new Event('message'), {
    source: window.parent, origin: document.referrer, ports: [port],
    data: { ...header, type: 'init', gameId, version: manifest.version, escapeCommand: true, mode },
  }));
  assert.deepEqual(take(), [['ready', { escapeCommand: true }]]);
  return { bridge, receive, take };
}

export function AssertGameEscape(gameId, component, { nonPlay, play = ['running'], controls }) {
  const code = ReadEscapeControls(gameId, component);
  let now = 0;
  const clock = { now: () => now };
  const window = Object.assign(new EventTarget(), { parent: {} });
  const document = { referrer: 'https://trainerhub.cc', activeElement: null };
  const { bridge, receive, take } = OpenEscapeSession(gameId, window, document, clock, 'hub');
  const key = (delay, repeat = false) => {
    now += delay;
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape', repeat });
    window.dispatchEvent(event);
    assert.ok(event.defaultPrevented, 'Escape must reach the package keyboard handler');
  };
  const forward = (delay, requestId) => {
    now += delay;
    receive({ type: 'escape', requestId });
    assert.deepEqual(take(), [['escape-ack', { requestId }]]);
  };

  const button = () => ({ focus() { document.activeElement = this; } });
  const resume = button();
  const retry = button();
  let exits = 0;
  const scope = {
    ...controls, document, performance: clock, ...bridge, createElement, en: true,
    confirmingExit: false, confirmExit: false, phaseRef: { current: 'menu' }, focusRetry: { current: false },
    [code.retryRef]: { current: null },
    pauseDialog: { current: { querySelector: selector => selector === '#resume' ? resume : null, close() {} } },
    root: { current: { querySelector: selector => selector === '[data-stage]' ? { dataset: { stage: scope.stage } } : null } },
    DisposeAudioFeedback() {}, PrepareAudioFeedback() {}, StopMidiMusic() {},
    setPhase(value) { scope.phase = value; scope.phaseRef.current = value; },
    setConfirmingExit(value) { scope.confirmingExit = value; },
    setConfirmExit(value) { scope.confirmExit = value; },
    exit() { exits++; },
  };
  if (code.resumeRef) scope[code.resumeRef] = { current: resume };
  scope.pause = runInNewContext(code.pause, scope);
  const prompt = () => /Press Esc again/i.test(renderToStaticMarkup(runInNewContext(code.prompt, scope)));
  let previousDeps, unregister;
  const render = () => {
    const snapshot = { ...scope };
    const deps = runInNewContext(code.deps, snapshot);
    if (previousDeps && deps.every((dep, i) => dep === previousDeps[i])) return;
    unregister?.();
    unregister = runInNewContext(code.register, snapshot)();
    previousDeps = deps;
  };
  const screen = (phase, stage) => { scope.setPhase(phase); scope.stage = stage; render(); };
  for (const entry of ['menu', 'rules', 'confirm', ...nonPlay]) {
    const [phase, stage] = Array.isArray(entry) ? entry : [entry];
    screen(phase, stage);
    const before = exits;
    key(500);
    assert.equal(exits, before + 1, 'Escape exits ' + [phase, stage].filter(Boolean).join(' / '));
  }

  const beforePlay = exits;
  let requestId = 0;
  for (const stage of play) {
    screen('running', stage);
    key(500, true);
    assert.equal(scope.phase, 'running', 'Holding Escape cannot pause play');
    forward(0, ++requestId);
    render();
    assert.equal(scope.phase, 'paused', stage);
    assert.equal(prompt(), false);
    document.activeElement = null;
    forward(499, ++requestId);
    receive({ type: 'escape', requestId });
    assert.deepEqual(take(), [], 'A duplicate forwarded press is ignored');
    assert.equal(prompt(), false, '499 ms is still guarded');
    key(1);
    render();
    assert.equal(prompt(), true, '500 ms opens the exit prompt');
    assert.equal(document.activeElement, resume, 'The exit prompt must move focus back to Continue');
    runInNewContext(code.resume, scope)();
    render();
    assert.equal(scope.phase, 'running');
    assert.equal(prompt(), false, 'Continue clears the exit prompt');
  }
  assert.equal(exits, beforePlay);
  key(500);
  render();
  assert.equal(scope.phase, 'paused');
  key(500);
  render();
  assert.equal(prompt(), true);
  key(499);
  assert.equal(exits, beforePlay);
  key(1);
  assert.equal(exits, beforePlay + 1, 'Confirmed exit');

  screen('results');
  bridge.SendGameResult({}, {}, []);
  assert.equal(take()[0][0], 'result');
  const beforeSave = exits;
  key(500);
  receive({ type: 'saved', state: 'saving' });
  assert.equal(exits, beforeSave);
  document.activeElement = null;
  receive({ type: 'saved', state: 'error' });
  scope[code.retryRef].current = retry;
  scope.saveState = 'error';
  runInNewContext(code.retryLayout, scope)();
  assert.equal(document.activeElement, retry, 'A failed pending save focuses the newly mounted Retry');
  document.activeElement = null;
  key(500);
  assert.equal(document.activeElement, retry, 'Escape on a failed result focuses Retry');
  assert.equal(exits, beforeSave);
  runInNewContext(code.retry, scope)();
  assert.deepEqual(take(), [['retry', {}]]);
  key(500);
  assert.equal(exits, beforeSave);
  receive({ type: 'saved', state: 'saved' });
  assert.equal(exits, beforeSave + 1, 'The pending exit completes once the retry succeeds');
  key(500);
  assert.equal(exits, beforeSave + 2, 'Escape on an already saved result exits immediately');
  unregister();

  const standalone = OpenEscapeSession(gameId, window, document, clock, 'standalone');
  const close = runInNewContext(code.register, { ...scope, ...standalone.bridge })();
  standalone.bridge.SendGameResult({}, {}, []);
  assert.equal(standalone.take()[0][0], 'result');
  key(500);
  assert.equal(exits, beforeSave + 3, 'A standalone result exits without a Hub save receipt');
  close();
}
