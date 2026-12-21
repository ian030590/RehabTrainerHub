import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import jsxRuntime from 'react/jsx-runtime';
import ts from 'typescript';

const game = new URL('../apps/rehabtrainerhub/games/brake-reaction/', import.meta.url);
const readGame = path => readFile(new URL(path, game), 'utf8');
const tutorialFile = 'rules/BrakeReactionTutorial.tsx';

async function LoadGameFile(path, dependencies = {}, { document, window, HTMLElement } = {}) {
  const source = await readGame(path);
  const module = { exports: {} };
  const { outputText } = ts.transpileModule(source, {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  new Function('require', 'exports', 'document', 'window', 'HTMLElement', outputText)(name => {
    assert.ok(Object.hasOwn(dependencies, name), 'Unexpected dependency: ' + name);
    return dependencies[name];
  }, module.exports, document, window, HTMLElement);
  return module.exports;
}

async function RenderTutorial({ lang, showDistraction, ready, onStart, onDemo, onBack, document }) {
  const effects = [];
  const tours = [];
  const { BrakeReactionTutorial } = await LoadGameFile(tutorialFile, {
    react: { useEffect: effect => effects.push(effect), useRef: () => ({ current: null }) },
    'react/jsx-runtime': jsxRuntime,
    '../i18n/useT': { useT: () => ({ lang, copy: { start: 'Start practice', demo: 'Demo round', backSettings: 'Back to settings' } }) },
    '../runtime/tour': { StartTour: (...args) => tours.push(args) },
    './tutorialSteps': await LoadGameFile('rules/tutorialSteps.ts'),
  }, { document });
  const events = [];
  const view = BrakeReactionTutorial({
    title: 'Confirm settings', ready, showDistraction, roundCount: 6, settings: { speedKmh: 100 },
    summaryItems: [{ label: 'Speed', value: '100 km/h' }],
    onContinue: () => events.push('confirmation'), onStart, onDemo, onBack,
  });
  effects.forEach(effect => effect());
  return { markup: renderToStaticMarkup(view), view, tours, events };
}

function FindElement(tree, predicate) {
  if (!tree || typeof tree !== 'object') return;
  if (predicate(tree)) return tree;
  for (const child of [tree.props?.children].flat(Infinity)) {
    const match = FindElement(child, predicate);
    if (match) return match;
  }
}

test('the game owns a spotlight runtime and styles with no package or cross-game imports', async () => {
  const [runtime, tutorial, css, rulesCss] = await Promise.all([
    readGame('runtime/tour.ts'), readGame(tutorialFile), readGame('game.css'), readGame('rules.css'),
  ]);
  assert.doesNotMatch(runtime, /^\s*import\b/m);
  assert.match(runtime, /export function StartTour\(/);
  assert.match(tutorial, /import \{ StartTour \} from '\.\.\/runtime\/tour'/);
  assert.match(tutorial, /StartTour\(/);
  for (const selector of ['game-tour-blocker', 'game-tour-spotlight', 'game-tour']) {
    assert.match(css + rulesCss, new RegExp('\\.' + selector + '\\s*\\{'));
  }
  assert.doesNotMatch(tutorial, /className="spotlight"/);
  assert.doesNotMatch(css + rulesCss, /\.spotlight\b/);
});

test('spotlight follows layout changes and releases focus and listeners on every exit', async () => {
  const elements = new Set();
  const listeners = new Map();
  const target = { left: 100, top: 238, width: 105, height: 60, right: 205, bottom: 298 };
  const window = {
    innerWidth: 320, innerHeight: 568,
    addEventListener: (key, handler) => listeners.set(key, handler),
    removeEventListener: key => listeners.delete(key),
  };
  const document = {
    body: { append: (...children) => children.forEach(element => elements.add(element)) },
    querySelector: () => ({ getBoundingClientRect: () => target }),
    createElement: () => new Element(),
  };
  class Element {
    isConnected = true;
    style = {};
    children = [];
    setAttribute() {}
    getBoundingClientRect() { return { width: 304, height: 200 }; }
    append(...children) { this.children.push(...children); }
    focus() { document.activeElement = this; }
    remove() { elements.delete(this); }
  }
  const previous = new Element();
  previous.focus();
  const { StartTour } = await LoadGameFile('runtime/tour.ts', {}, { document, window, HTMLElement: Element });
  for (const action of ['finish', 'skip', 'escape', 'back', 'dispose']) {
    const calls = [];
    const steps = [{ target: '.car', title: 'Watch your lane', text: 'Wait for brake lights', place: 'top' }];
    const dispose = StartTour(steps, { lang: 'en', onEvent: event => calls.push(event), onBack: () => calls.push('back') });
    const [blocker, spotlight, dialog] = elements;
    assert.equal(blocker.className, 'game-tour-blocker');
    const [next, skip, back] = dialog.children.at(-1).children;
    assert.equal(document.activeElement, next);
    target.left = 110;
    target.right = 215;
    for (const event of ['resize', 'scroll', 'game:tutorial-layout']) {
      assert.equal(typeof listeners.get(event), 'function');
      listeners.get(event)();
      assert.equal(spotlight.style.left, '102px');
      assert.equal(spotlight.style.width, '121px');
    }
    dialog.onkeydown({ key: 'Tab', shiftKey: true, preventDefault() {} });
    assert.equal(document.activeElement, back);
    if (action === 'finish') next.onclick();
    if (action === 'skip') skip.onclick();
    if (action === 'escape') {
      dialog.onkeydown({ key: 'Escape', preventDefault: () => assert.fail('The bridge handles Escape') });
      assert.equal(elements.size, 3);
      dispose();
    }
    if (action === 'back') back.onclick();
    if (action === 'dispose') dispose();
    assert.equal(elements.size, 0);
    assert.equal(listeners.size, 0);
    assert.equal(document.activeElement, previous);
    assert.deepEqual(calls, { finish: ['tour_done'], skip: ['tour_skip'], escape: [], back: ['back'], dispose: [] }[action]);
  }
});

test('both languages explain brake timing, controls, rounds and pausing at real scene targets', async () => {
  for (const lang of ['zh', 'en']) for (const showDistraction of [false, true]) {
    const { markup, tours, events } = await RenderTutorial({ lang, showDistraction, ready: false });
    assert.match(markup, /<section\b[^>]*\bclass="[^"]*\bdriving\b[^"]*"[^>]*\binert=""/);
    assert.match(markup, /class="road-frame"[^>]*><canvas\b/);
    assert.match(markup, /class="drive-toolbar"/);
    assert.doesNotMatch(markup, /training-confirmation/);
    assert.equal(tours.length, 1);
    const [[steps, options]] = tours;
    assert.equal(options.lang, lang);
    for (const { target, title, text, place } of steps) {
      assert.match(target, /^[.#][\w-]+$/);
      const [prefix, ...name] = target;
      const attribute = prefix === '.' ? 'class' : 'id';
      assert.match(markup, new RegExp(attribute + '="(?:[^"]*\\s)?' + name.join('') + '(?:\\s[^"]*)?"'));
      assert.ok(title && text && ['top', 'bottom'].includes(place));
      assert.doesNotMatch(title + text, /\u2014|治療|診斷|療效|改善|therap|diagnos|treat|improve/i);
    }
    assert.equal(steps.some(step => step.target === '.messages'), showDistraction);
    assert.equal(/class="[^"]*\bmessages\b[^"]*"/.test(markup), showDistraction);
    assert.equal(markup.includes('class="answers"'), showDistraction);
    const copy = steps.map(step => step.text).join(' ');
    for (const rule of lang === 'en'
      ? [/brake lights/i, /Space/, /100 ms/, /speed/i, /six rounds/i, /Escape/, /discards/i]
      : [/煞車燈/, /空白鍵/, /100 毫秒/, /車速/, /六關/, /Esc/, /不保存/]) {
      assert.match(copy, rule);
    }
    const brakeStep = steps.find(step => step.target === '.brake-controls');
    assert.match(brakeStep.text, lang === 'en' ? /Space.*regardless of focus/ : /不論焦點.*空白鍵/);
    const messageStep = steps.find(step => step.target === '.messages');
    if (showDistraction) assert.match(messageStep.text, /Tab.*Enter/);
    const speedStep = steps.find(step => step.target === '.drive-speed');
    assert.match(speedStep.text, lang === 'en' ? /speed.+slow down/i : /車速.+減速/);
    assert.doesNotMatch(speedStep.title + speedStep.text, lang === 'en' ? /caption|cue/i : /提示/);
    assert.doesNotMatch(markup, /Brake lights in your lane|同車道煞車燈亮起/);
    for (const event of ['tour_done', 'tour_skip']) options.onEvent(event);
    assert.deepEqual(events, ['confirmation', 'confirmation']);
  }
});

test('confirmation has three actions, wraps focus in both directions and returns on Escape', async () => {
  const actions = [];
  const document = {};
  const { view, markup, tours } = await RenderTutorial({
    lang: 'en', ready: true, document,
    onStart: () => actions.push('start'), onDemo: () => actions.push('demo'), onBack: () => actions.push('back'),
  });
  assert.deepEqual(tours, []);
  assert.match(markup, /<section\b[^>]*\bclass="[^"]*\btraining-panel\b[^"]*"[^>]*\brole="dialog"/);
  const panel = FindElement(view, node => node.props?.role === 'dialog');
  const start = FindElement(panel, node => node.props?.id === 'start');
  const demo = FindElement(panel, node => node.props?.id === 'demo');
  const back = FindElement(panel, node => node.type === 'button' && node.props.children === 'Back to settings');
  for (const button of [start, demo, back]) {
    assert.equal(button?.props.type, 'button');
    button.props.onClick();
  }
  let prevented = false;
  const buttons = [start, demo, back].map(button => ({
    name: button.props.children,
    focus() { document.activeElement = this; },
  }));
  const currentTarget = { querySelectorAll: () => buttons };
  for (const shiftKey of [false, true]) {
    prevented = false;
    document.activeElement = shiftKey ? buttons[0] : buttons.at(-1);
    panel.props.onKeyDown({ key: 'Tab', shiftKey, currentTarget, preventDefault() { prevented = true; } });
    assert.ok(prevented);
    assert.equal(document.activeElement, shiftKey ? buttons.at(-1) : buttons[0]);
  }
  prevented = false;
  panel.props.onKeyDown({ key: 'Escape', preventDefault() { prevented = true; } });
  assert.equal(prevented, false);
  const window = new EventTarget();
  const bridge = await LoadGameFile('runtime/hubBridge.ts', {
    '../package.json': JSON.parse(await readGame('package.json')),
    './soundManager': { DisposeAudioFeedback() {} },
  }, { window, document });
  window.addEventListener('game:configure', () => actions.push('return to entry'));
  const unregister = bridge.RegisterGameEscape(() => 'confirm', { exit: bridge.ExitGame });
  window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' }));
  assert.deepEqual(actions, ['start', 'demo', 'back', 'return to entry']);
  unregister();
});

test('the tutorial ships in brake-reaction 1.3.3', async () => {
  const pkg = JSON.parse(await readGame('package.json'));
  assert.equal(pkg.version, '1.3.3');
});

test('brake-reaction Escape routes each screen, guards repeated presses and waits for result saving', async () => {
  const read = file => readFile(new URL('../apps/rehabtrainerhub/games/brake-reaction/' + file, import.meta.url), 'utf8');
  const source = await read('BrakeReactionGame.tsx');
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
      data: { ...header, type: 'init', gameId: 'brake-reaction', version, ...options } });
  };
  connect({ escapeCommand: true });
  const forward = requestId => port.onmessage({ data: { ...header, type: 'escape', requestId } });
  forward(1);
  assert.deepEqual(log.splice(0), [['ready', { escapeCommand: true }], ['escape-ack', { requestId: 1 }], ['exit', {}]]);
  const scope = {
    ...bridge, document, confirmingExit: false, phase: 'menu',
    setFullscreenInterrupted() {},
    onPause: () => { scope.phase = 'paused'; log.push('pause'); },
    exit: () => log.push('exit'), setConfirmingExit: value => { scope.confirmingExit = value; },
    resumeRef: { current: { focus: () => log.push('continue') } },
    retryRef: { current: { focus: () => log.push('retry') } }, focusRetryOnMount: { current: false },
  };
  const unregister = runInNewContext('(' + effect + ')()', scope);
  const key = (repeat = false) => {
    const event = new Event('keydown', { cancelable: true });
    Object.assign(event, { key: 'Escape', repeat });
    listeners.get('keydown')(event);
    assert.ok(event.defaultPrevented);
  };
  const phase = value => { scope.phase = value; };
  for (const screen of ['menu', 'rules', 'confirm', 'feedback']) {
    phase(screen); now += 500; key();
    assert.deepEqual(log.splice(0), ['exit'], screen);
  }
  phase('running');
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
  phase('results');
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
  assert.match(source, /function Resume[\s\S]*?setConfirmingExit\(false\)/);
  assert.match(source, /saveState === 'error' && focusRetryOnMount\.current[\s\S]*?retryRef\.current\?\.focus\(\)/);
  assert.doesNotMatch(await read('runtime/tour.ts'), /event\.key === 'Escape'/);
  assert.doesNotMatch(await read('rules/BrakeReactionTutorial.tsx'), /event\.key === 'Escape'/);
  assert.match(source, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(await read('i18n/en.ts'), /saving: 'Saving…'/);
  assert.match(await read('i18n/zh.ts'), /saving: '正在儲存…'/);
});
