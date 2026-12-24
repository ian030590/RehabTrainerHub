import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const repositoryRoot = resolve(import.meta.dirname, '..');
const gameRoot = resolve(repositoryRoot, 'apps/rehabtrainerhub/games/drawing-defense');

test('interrupt copy explains the session and previously sent samples in both languages', async () => {
  const source = await readFile(resolve(gameRoot, 'DrawingTowerDefenseGame.tsx'), 'utf8');
  const zh = '結束後不會保存這次紀錄；已送出的畫作樣本不受影響。';
  const en = 'Ending the activity will not save this session. Drawing samples already sent are not affected.';
  for (const text of [zh, en, `全螢幕已結束；${zh}`, `Fullscreen ended. ${en}`]) {
    assert.ok(source.includes(text), text);
  }
});

test('pause cancels unfinished drawing and freezes ticker and audio', async () => {
  const source = await readFile(resolve(gameRoot, 'DrawingTowerDefenseGame.tsx'), 'utf8');
  const syntax = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let declaration;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(syntax) === 'pause') declaration = node; ts.forEachChild(node, visit); };
  visit(syntax);
  assert.ok(declaration, 'the running game exposes a pause handler');
  const code = ts.transpileModule(`const ${declaration.getText(syntax)};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const calls = [];
  const pausedRef = { current: false };
  const pause = new Function('useCallback', 'phaseRef', 'pausedRef', 'setConfirmingExit', 'setFullscreenInterrupted', 'clearDrawingInput', 'appRef', 'DisposeAudioFeedback', 'setPaused', `${code}; return pause;`)(
    fn => fn, { current: 'playing' }, pausedRef, () => {}, () => {}, () => calls.push('clear drawing'),
    { current: { ticker: { stop: () => calls.push('stop ticker') } } }, () => calls.push('stop audio'), value => calls.push(value));
  pause();
  assert.equal(pausedRef.current, true);
  assert.deepEqual(calls, ['clear drawing', 'stop ticker', 'stop audio', true]);
  pause();
  assert.equal(calls.length, 4, 'repeated pause cannot repeat cleanup or change the drawing');
});

test('drawing defense keeps the pointer surface over a full-size Pixi stage', async () => {
  const css = await readFile(resolve(gameRoot, 'rules.css'), 'utf8');
  const source = await readFile(resolve(gameRoot, 'DrawingTowerDefenseGame.tsx'), 'utf8');

  const rootRule = ReadCssRule(css, '.drawing-defense');
  assert.equal(rootRule.position, 'fixed');
  assert.equal(rootRule.inset, '0');
  assert.equal(rootRule.width, '100vw');
  assert.equal(rootRule.height, '100dvh');

  const stageRule = ReadCssRule(css, '.drawing-defense-stage,\n.drawing-defense-input');
  assert.equal(stageRule.position, 'absolute');
  assert.equal(stageRule.inset, '0');
  assert.equal(stageRule.width, '100%');
  assert.equal(stageRule.height, '100%');

  const inputRule = ReadCssRule(css, '.drawing-defense-input');
  assert.equal(inputRule.zIndex, '1');
  assert.equal(inputRule.pointerEvents, 'auto');
  assert.equal(inputRule.touchAction, 'none');

  const canvasRule = ReadCssRule(css, '.drawing-defense-canvas');
  assert.equal(canvasRule.display, 'block');
  assert.equal(canvasRule.width, '100%');
  assert.equal(canvasRule.height, '100%');

  assert.match(source, /ref=\{overlayRef\}[\s\S]*className="drawing-defense-input"/);
  assert.match(source, /overlay\.addEventListener\('pointerdown'/);
  assert.match(source, /overlay\.addEventListener\('pointermove'/);
  assert.match(source, /resizeTo:\s*host/);
});

test('CSS rule parsing supports Windows and macOS line endings', () => {
  for (const lineEnding of ['\r\n', '\n']) {
    const selector = ['.drawing-defense-stage,', '.drawing-defense-input'].join(lineEnding);
    const css = [
      selector,
      '{',
      '  position: absolute;',
      '  inset: 0;',
      '}',
    ].join(lineEnding);

    const rule = ReadCssRule(css, selector);
    assert.equal(rule.position, 'absolute');
    assert.equal(rule.inset, '0');
  }
});

function ReadCssRule(css, selector) {
  const normalizedCss = NormalizeLineEndings(css);
  const normalizedSelector = NormalizeLineEndings(selector);
  const escapedSelector = normalizedSelector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matches = [...normalizedCss.matchAll(new RegExp(`(?:^|\\n)\\s*${escapedSelector}\\s*\\{([\\s\\S]*?)\\}`, 'g'))];
  const match = matches.at(-1);
  assert.ok(match, `Missing CSS rule for ${selector}`);

  return Object.fromEntries(
    match[1]
      .split(';')
      .map((declaration) => declaration.trim())
      .filter(Boolean)
      .map((declaration) => {
        const separator = declaration.indexOf(':');
        assert.ok(separator > 0, `Invalid CSS declaration: ${declaration}`);
        const property = declaration.slice(0, separator).trim().replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
        return [property, declaration.slice(separator + 1).trim()];
      }),
  );
}

function NormalizeLineEndings(value) {
  return value.replace(/\r\n?/g, '\n');
}

test('UX-868 routes local and forwarded Escape through the current screen and save state', async t => {
  const directory = new URL('../apps/rehabtrainerhub/games/drawing-defense/', import.meta.url);
  const component = await readFile(new URL('DrawingTowerDefenseGame.tsx', directory), 'utf8');
  const tree = ts.createSourceFile('game.tsx', component, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let registration;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'RegisterGameEscape'
      && node.getText(tree).includes('confirmExit:')) registration = node.getText(tree);
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(registration, 'Game registers its screen and cleanup');
  const listeners = new Map(), output = [];
  const window = { parent: {}, dispatchEvent() {}, removeEventListener: type => listeners.delete(type),
    addEventListener(type, fn, capture) { if (type === 'keydown') assert.equal(capture, true); listeners.set(type, fn); } };
  let now = 0;
  const bridge = {};
  const source = await readFile(new URL('runtime/hubBridge.ts', directory), 'utf8');
  new Function('exports', 'require', 'window', 'document', 'performance', ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(bridge, name => name.endsWith('package.json') ? { version: '1.0.0' } :
    { AcceptHandInput: () => false, AcceptSensorInput: () => false }, window, { referrer: 'https://trainerhub.cc/' }, { now: () => now });
  bridge.InstallHubBridge();
  const envelope = { schema: 'trainerhub.game/v1', sessionNonce: 'a'.repeat(64) };
  const port = { start() {}, postMessage(message) {
    if (message.type === 'ready') assert.deepEqual(message.payload, { escapeCommand: true });
    output.push(message.type === 'escape-ack' ? message.payload.requestId : message.type);
  } };
  listeners.get('message')({ source: window.parent, origin: 'https://trainerhub.cc', ports: [port],
    data: { ...envelope, type: 'init', gameId: 'drawing-defense', version: '1.0.0', escapeCommand: true } });
  assert.deepEqual(output.splice(0), ['ready']);
  const send = data => port.onmessage({ data: { ...envelope, ...data } });
  const key = (repeat = false) => listeners.get('keydown')({ key: 'Escape', repeat, preventDefault() {}, stopImmediatePropagation() {} });
  const scope = {
    RegisterGameEscape: bridge.RegisterGameEscape, phaseRef: { current: 'menu' }, pausedRef: { current: false }, confirmingExit: false,
    setConfirmingExit(value) { scope.confirmingExit = value; },
    continueRef: { current: { focus: () => output.push('continue') } }, retryRef: { current: { focus: () => output.push('retry') } },
    focusRetryOnMount: { current: false }, pause() { scope.pausedRef.current = true; output.push('pause'); },
    exitGame: () => output.push('exit'),
  };
  const render = () => new Function(...Object.keys(scope), 'return ' + registration)(...Object.values(scope));
  let unregister = render();
  await t.test('the Escape listener preserves Ctrl+A and Command+A in settings', () => {
    for (const modifier of ['ctrlKey', 'metaKey']) {
      const event = Object.assign(new Event('keydown', { bubbles: true, cancelable: true }), {
        key: 'a', code: 'KeyA', [modifier]: true,
      });
      const events = new EventTarget();
      let received = false;
      events.addEventListener('keydown', listeners.get('keydown'), { capture: true });
      events.addEventListener('keydown', () => { received = true; });
      assert.equal(events.dispatchEvent(event), true, 'the browser can run its editing command');
      assert.equal(event.cancelBubble, false, 'the key can propagate');
      assert.equal(received, true, 'later listeners receive the key');
      assert.deepEqual(output, [], 'editing does not trigger an Escape action');
    }
  });
  for (const phase of ['menu','rules']) {
    scope.phaseRef.current = phase;
    now += 500; key();
    assert.deepEqual(output.splice(0), ['exit'], phase);
  }
  scope.phaseRef.current = 'playing';
  now += 500; send({ type: 'escape', requestId: 1 });
  assert.deepEqual(output.splice(0), [1, 'pause'], 'Acknowledge before pausing');
  send({ type: 'escape', requestId: 1 });
  send({ type: 'escape', requestId: 2, sessionNonce: 'wrong' });
  send({ type: 'escape', requestId: 2, extra: true });
  assert.deepEqual(output, [], 'Only valid new requests receive an acknowledgement');
  now += 499; send({ type: 'escape', requestId: 2 });
  assert.deepEqual(output.splice(0), [2], 'Guarded commands are acknowledged');
  now++; key(true);
  assert.deepEqual(output, [], 'A held key never advances the pause panel');
  key();
  assert.equal(scope.confirmingExit, true);
  assert.deepEqual(output.splice(0), ['continue']);
  unregister(); unregister = render();
  now += 500; key();
  assert.deepEqual(output.splice(0), ['exit']);
  scope.pausedRef.current = false;

  scope.phaseRef.current = 'results';
  for (const state of ['saved', 'error']) {
    bridge.SendGameResult({}, {}, []); output.length = 0;
    now += 500; key(); send({ type: 'saved', state: 'saving' });
    assert.deepEqual(output, []);
    send({ type: 'saved', state });
    assert.deepEqual(output.splice(0), [state === 'saved' ? 'exit' : 'retry']);
  }
  now += 500; key();
  assert.deepEqual(output.splice(0), ['retry'], 'A failed save keeps the result open');
  bridge.RetryGameSave(); output.length = 0;
  send({ type: 'saved', state: 'saved' });
  assert.deepEqual(output, []);
  now += 500; key();
  assert.deepEqual(output.splice(0), ['exit']);
  unregister();
  assert.equal(listeners.has('keydown'), false);
  assert.doesNotMatch(component, /event\.key\s*[!=]==?\s*['"]Escape/);
  const tour = await readFile(new URL('runtime/tour.ts', directory), 'utf8');
  assert.doesNotMatch(tour, /event\.key\s*===\s*['"]Escape/);
  assert.match(component, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(component, /role="status">\{confirmingExit && <p>/);
  assert.match(component, /Press Esc again to end the game/);
  assert.match(component, /再按一次 Esc 結束遊戲/);
  assert.match(component, /const resume = [\s\S]*?setConfirmingExit\(false\)/);
});

test('rebuilding the Pixi app drops the layers it destroys, so the next app never clears a destroyed one', async () => {
  const source = await readFile(resolve(gameRoot, 'DrawingTowerDefenseGame.tsx'), 'utf8');
  const syntax = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let effect;
  const visit = node => {
    if (ts.isCallExpression(node) && node.expression.getText(syntax) === 'useEffect'
      && node.arguments[0].getText(syntax).includes('new Application()')) effect = node.arguments[0].getText(syntax);
    ts.forEachChild(node, visit);
  };
  visit(syntax);
  assert.ok(effect, 'the game creates its Pixi app in an effect');
  const code = ts.transpileModule(`const effect = ${effect};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

  const refs = { backgroundLayerRef: { current: null }, drawingLayerRef: { current: null }, enemiesRef: { current: [] }, appRef: { current: null } };
  const seenAtDestroy = [];
  class Application {
    canvas = {};
    ticker = { add: () => {} };
    async init() {}
    destroy() { seenAtDestroy.push([refs.backgroundLayerRef.current, refs.drawingLayerRef.current, refs.enemiesRef.current.length]); }
  }
  const drawLayout = () => { refs.backgroundLayerRef.current = {}; refs.drawingLayerRef.current = {}; };
  const names = ['Application', 'pixiHostRef', 'drawLayout', 'window', ...Object.keys(refs)];
  const values = [Application, { current: { appendChild: () => {} } }, drawLayout,
    { devicePixelRatio: 1, addEventListener: () => {}, removeEventListener: () => {} }, ...Object.values(refs)];
  const cleanup = new Function(...names, `${code}; return effect();`)(...values);
  await new Promise(resolve => setImmediate(resolve));
  refs.enemiesRef.current = [{}];
  cleanup();
  assert.deepEqual(seenAtDestroy, [[null, null, 0]]);
});

test('the language sent at start is replayed to a provider that mounts after it', async () => {
  const bridge = await readFile(resolve(gameRoot, 'runtime/hubBridge.ts'), 'utf8');
  const provider = await readFile(resolve(gameRoot, 'i18n/useT.tsx'), 'utf8');
  assert.match(bridge, /gameLanguage = message\.language === 'en' \? 'en' : 'zh';/);
  assert.match(bridge, /export function GetGameLanguage\(\) \{ return gameLanguage; \}/);
  assert.match(provider, /addEventListener\('game:language', change\);[\s\S]*const initializedLanguage = GetGameLanguage\(\);\s*if \(initializedLanguage\) setLang\(initializedLanguage\);/);
});
