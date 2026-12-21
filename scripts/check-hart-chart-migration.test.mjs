import assert from 'node:assert/strict';
import { readFile, access, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { createHash } from 'node:crypto';
import { AcceptGameMessage } from '../packages/ui/src/selfContainedGame.js';

const root = resolve(import.meta.dirname, '..');
const gameRoot = resolve(root, 'apps/rehabtrainerhub/games/hart-chart');

test('Hart clock excludes time spent paused while preserving elapsed time across resumes', async () => {
  const { HartClock } = await Load('logic/pauseClock.ts');
  let now = 1000;
  const clock = new HartClock(() => now);
  clock.start();
  now = 1250; clock.pause();
  now = 11250; assert.equal(clock.elapsed(), 250);
  clock.resume();
  now = 11500; assert.equal(clock.elapsed(), 500);
  clock.pause(); now = 13500; clock.resume();
  now = 13600; assert.equal(clock.elapsed(), 600);
});

test('Hart Stop remains above the decoder while it is being dragged', async () => {
  const css = await readFile(resolve(gameRoot, 'styles/hart-chart.css'), 'utf8');
  const layer = selector => Number(css.match(new RegExp(`\\.${selector}\\s*\\{[^}]*z-index:\\s*(\\d+)`))?.[1]);
  assert.ok(layer('hart-topbar') > layer('hart-decoder-panel-dragging'));
});
async function Load(path) {
  const module = { exports: {} };
  new Function('module', 'exports', ts.transpileModule(await readFile(resolve(gameRoot, path), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(module, module.exports);
  return module.exports;
}

test('Hart settings preserve both original defaults, every size and the decoder count boundaries', async () => {
  const { defaultSettings, ValidateSettings, ChartScale } = await Load('settings.ts');
  // The decoder text choice was added in 2.0.4; English letters stay the default.
  assert.deepEqual(defaultSettings, { rounds: 10, chartSize: 'medium', characterSet: 'english' });
  const original = JSON.parse(await readFile(resolve(root, 'scripts/fixtures/hart-chart/settings.json'), 'utf8'));
  for (const field of original.sections.flatMap(section => section.fields)) assert.equal(defaultSettings[field.key], field.default, field.key);
  for (const characterSet of ['english', 'chinese']) for (const chartSize of ['small', 'medium', 'large']) for (const rounds of [5, 10, 15, 20, 25, 30]) {
    assert.equal(ValidateSettings({ chartSize, rounds, characterSet }), true);
    assert.equal(ChartScale(chartSize), { small: .75, medium: 1, large: 1.25 }[chartSize]);
  }
  for (const settings of [{ rounds: 0 }, { rounds: 31 }, { rounds: 6 }, { rounds: '10' }, { rounds: NaN }, { chartSize: 'huge' },
    { characterSet: 'klingon' }, { characterSet: undefined }, { characterSet: 1 }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...settings }), false);
  }
});

test('Chinese charts are seeded, hold every phrase character, and decode the exact requested count', async () => {
  const { CreateHartChineseChart, CreateHartChineseDecoder, chinesePhrases } = await Load('logic/hartChineseChart.ts');
  const han = /^\p{Script=Han}$/u;
  assert.ok(chinesePhrases.length >= 10);
  for (const words of chinesePhrases) {
    assert.ok(words.every(word => [...word].every(char => han.test(char))), words.join('/'));
    assert.doesNotMatch(words.join(''), /治療|診斷|療效|改善|復健|病/, 'Phrases stay within everyday practice wording.');
  }
  for (const seed of [0, 1, 42, 12345678]) {
    const chart = CreateHartChineseChart(seed);
    assert.equal(chart.length, 100);
    assert.deepEqual(CreateHartChineseChart(seed), chart);
    assert.deepEqual(chart.map(cell => [cell.row, cell.col]), Array.from({ length: 100 }, (_, index) => [Math.floor(index / 10) + 1, index % 10 + 1]));
    assert.ok(chart.every(cell => han.test(cell.char)), 'Every cell holds one Chinese character.');
    for (let index = 1; index < 100; index++) {
      if (index % 10) assert.notEqual(chart[index].char, chart[index - 1].char, `seed ${seed}: identical neighbours in a row`);
    }
    for (const count of [5, 10, 30]) {
      const decoder = CreateHartChineseDecoder(chart, seed, count);
      const fields = decoder.tokens.filter(token => token.coordinate);
      assert.equal(fields.length, count);
      for (const token of fields) assert.equal(chart.find(cell => cell.row === token.coordinate.row && cell.col === token.coordinate.col).char, token.char);
      const words = chinesePhrases.find(phrase => decoder.phrase.startsWith(phrase.join('')));
      assert.ok(words, decoder.phrase);
      for (const char of words.join('')) assert.ok(chart.some(cell => cell.char === char), `${char} is on the chart`);
      // Spaces mark word boundaries so the decoder can keep each word on one line.
      const text = decoder.tokens.map(token => token.char).join('');
      assert.equal(text.split(' ').slice(0, words.length).join(' '), words.join(' '));
    }
  }
});

test('original seeded chart, decoder coordinates, exact requested count and zoom remain usable', async () => {
  const source = (await readFile(resolve(gameRoot, 'logic/hartChart.ts'), 'utf8')).replace(/\r\n/g, '\n');
  assert.equal(createHash('sha256').update(source).digest('hex'), 'd76e529b7e6e4d657b292f0dd3b846f7c2201cd2e59af17767215ca11130e736');
  const { CreateHartChart, CreateHartDecoder, ClampHartScale } = await Load('logic/hartChart.ts');
  for (const seed of [1, 42, 12345678]) {
    const chart = CreateHartChart(seed);
    assert.equal(chart.length, 100);
    assert.deepEqual(CreateHartChart(seed), chart);
    for (const count of [5, 10, 30]) {
      const decoder = CreateHartDecoder(chart, seed, count);
      assert.equal(decoder.tokens.filter(token => token.coordinate).length, count);
      for (const token of decoder.tokens.filter(token => token.coordinate)) {
        assert.equal(chart.find(cell => cell.row === token.coordinate.row && cell.col === token.coordinate.col).char, token.char);
      }
    }
  }
  assert.equal(ClampHartScale(0), .65); assert.equal(ClampHartScale(2), 1.45);
});

test('Hart numeric results preserve all five original summary and round values without phrase or identity data', async () => {
  const { BuildGameScore } = await Load('score.ts');
  const score = BuildGameScore({ durationMs: 2500, targetCount: 10, attempts: 12, accuracy: 83, hintsUsed: true });
  assert.deepEqual(score.summary, { durationMs: 2500, targets: 10, attempts: 12, accuracy: 83, hints: 1 });
  assert.deepEqual(score.rounds, [score.summary]);
  const original = JSON.parse(await readFile(resolve(root, 'scripts/fixtures/hart-chart/score.json'), 'utf8'));
  assert.deepEqual(Object.keys(score.summary).sort(), original.summary.map(field => field.key).sort());
  assert.deepEqual(Object.keys(score.rounds[0]).sort(), original.columns.map(field => field.key).sort());
  const state = { gameId: 'hart-chart', version: '2.0.0', sessionNonce: 'a'.repeat(64), sequence: -1, complete: false };
  const message = { schema: 'trainerhub.game/v1', ...state, sequence: 0, type: 'result', payload: { config: { rounds: 10, chartSize: 'medium', characterSet: 'chinese' }, score } };
  delete message.complete;
  assert.equal(AcceptGameMessage(message, state), true);
  assert.equal(AcceptGameMessage(message, state), false);
  const empty = BuildGameScore(null);
  assert.deepEqual(empty.rounds, []);
  assert.ok(Object.values(empty.summary).every(value => value === null));
});

test('Hart owns its runtime, catalogue, settings and full results and is excluded from Hub bundles', async () => {
  const pkg = JSON.parse(await readFile(resolve(gameRoot, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '2.2.3');
  for (const name of ['react', 'react-dom', 'jspsych', 'qrcode']) assert.ok(pkg.dependencies[name], name);
  assert.ok(pkg.rehabTrainer.capabilities.includes('settings-storage'));
  for (const file of await readdir(gameRoot, { recursive: true })) {
    if (!/\.(tsx?|css)$/.test(file) || /^(dist|node_modules)[\\/]/.test(file)) continue;
    assert.doesNotMatch(await readFile(resolve(gameRoot, file), 'utf8'), /@rehab-trainer\/|localStorage|SaveTrainingRecord|react-router-dom/, file);
  }
  for (const name of ['settings.json', 'score.json']) await assert.rejects(access(resolve(gameRoot, name)));
  const registry = JSON.parse(await readFile(resolve(root, 'packages/ui/src/officialGameReleases.json'), 'utf8'));
  assert.equal(registry['hart-chart'].origin, 'https://trainerhubgames.rainbowh9490.workers.dev');
  const hub = JSON.parse(await readFile(resolve(root, 'apps/rehabtrainerhub/package.json'), 'utf8'));
  assert.equal(hub.dependencies[pkg.name], undefined);
  const metadata = JSON.parse(await readFile(resolve(gameRoot, 'public/game.json'), 'utf8'));
  assert.equal(metadata.trainer, 'vision'); assert.equal(metadata.category, 'vision');
  const capture = JSON.parse(await readFile(new URL('../docs/game-preview-captures.json', import.meta.url), 'utf8')).find(item => item.gameId === metadata.gameId);
  assert.equal(createHash('sha256').update(await readFile(resolve(gameRoot, 'public', metadata.preview))).digest('hex'), capture.previewSha256);
});

test('Hart private bridge rejects forged initialization and replays settings and language from the valid parent only', async () => {
  const listeners = new Map(), events = [], sent = [], parent = {};
  const window = { parent, addEventListener: (name, listener) => listeners.set(name, listener),
    removeEventListener: name => listeners.delete(name), dispatchEvent: event => events.push(event) };
  const module = { exports: {} };
  const document = { referrer: 'https://trainerhub.cc/', fullscreenElement: null };
  new Function('require','module','exports','window','document', ts.transpileModule(await readFile(resolve(gameRoot,'runtime/hubBridge.ts'),'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(name => name.endsWith('package.json') ? { version: '2.0.0' } : { DisposeAudioFeedback() {} }, module, module.exports, window, document);
  const api = module.exports;
  api.InstallHubBridge();
  const port = { start() {}, postMessage: message => sent.push(message) };
  const event = { source: parent, origin: 'https://trainerhub.cc', ports: [port], data: {
    schema: 'trainerhub.game/v1', type: 'init', gameId: 'hart-chart', version: '2.0.0', sessionNonce: 'a'.repeat(64),
    language: 'en', settings: { rounds: 5, chartSize: 'small' } } };
  for (const change of [{ source: {} }, { origin: 'https://evil.example' }, { ports: [] },
    { data: { ...event.data, gameId: 'other' } }, { data: { ...event.data, version: '1.0.0' } },
    { data: { ...event.data, sessionNonce: 'bad' } }]) {
    listeners.get('message')({ ...event, ...change }); assert.equal(api.IsHubGame(), false);
  }
  listeners.get('message')(event);
  assert.equal(api.IsHubGame(), true); assert.equal(api.GetGameLanguage(), 'en');
  let restored; api.OnSavedSettings(settings => { restored = settings; });
  assert.deepEqual(restored, { rounds: 5, chartSize: 'small' });
  const count = events.length;
  port.onmessage({ data: { schema: 'trainerhub.game/v1', sessionNonce: 'b'.repeat(64), type: 'saved', state: 'saved' } });
  assert.equal(events.length, count);
  api.SaveGameSettings(restored);
  port.onmessage({ data: { ...event.data, type: 'saved', state: 'error' } });
  api.RetryGameSave(); await api.ExitGame();
  assert.deepEqual(sent.map(message => [message.type, message.sequence]), [['ready',0],['settings',1],['retry',2],['exit',3]]);
});

async function LoadFunction(file, name, context) {
  const source = await readFile(resolve(gameRoot, file), 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  const visit = node => {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) expression = node.initializer.getText(ast);
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) expression = node.getText(ast).replace('export ', '');
    ts.forEachChild(node, visit);
  };
  visit(ast); assert.ok(expression, name);
  const js = ts.transpileModule(`const action = ${expression};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(context), `${js}; return action;`)(...Object.values(context));
}

test('Hart keeps the taught chart when starting after fullscreen, and cancels a late start without activity or results', async () => {
  for (const cancelled of [false,true]) {
    let resolveFullscreen;
    const pendingFullscreen = new Promise(resolve => { resolveFullscreen = resolve; });
    const actions = [];
    const context = { phaseRef: { current: 'rules' }, tourFinished: true, settings: {}, ValidateSettings: () => true,
      generationRef: { current: 0 }, fullscreenRootRef: { current: { requestFullscreen: () => pendingFullscreen } },
      PrepareAudioFeedback() {},
      document: { fullscreenElement: {}, exitFullscreen: async () => actions.push('exit-fullscreen') },
      resetChart: () => actions.push('reset'), setDecoderOpen() {}, setShowHints() {},
      SendGameEvent: type => actions.push(type), setPhase: phase => actions.push(phase) };
    const start = await LoadFunction('HartChartPage.tsx','startTraining', context);
    const pending = start(); assert.deepEqual(actions, []);
    if (cancelled) { context.generationRef.current++; context.phaseRef.current = 'menu'; }
    resolveFullscreen(); await pending;
    assert.deepEqual(actions, cancelled ? ['exit-fullscreen'] : ['active','playing']);
  }
});

test('Hart exit waits for fullscreen cleanup before returning to Hub or standalone settings', async () => {
  for (const embedded of [true,false]) {
    let resolveFullscreen;
    const actions = [];
    const context = { document: { fullscreenElement: {}, exitFullscreen: () => new Promise(resolve => { resolveFullscreen = resolve; }) },
      port: embedded ? {} : null, DisposeAudioFeedback() {}, SendGameEvent: type => actions.push(type), window: { dispatchEvent: event => actions.push(event.type) }, Event };
    const exit = await LoadFunction('runtime/hubBridge.ts','ExitGame',context);
    const pending = exit(); assert.deepEqual(actions, []);
    resolveFullscreen(); await pending;
    assert.deepEqual(actions,[embedded ? 'exit' : 'game:configure']);
  }
});

test('mobile touch layout for hart-chart', async () => {
  const css = await readFile(new URL('../apps/rehabtrainerhub/games/hart-chart/styles/hart-chart.css', import.meta.url), 'utf8');
  assert.match(css, /\.hart-back-button\s*\{[^}]*min-width: 44px/);
  assert.match(css, /\.hart-back-button\s*\{[^}]*white-space: nowrap/);
  assert.match(css, /\.hart-tool-button\s*\{[^}]*min-height: 44px/);
  assert.match(css, /\.hart-scale-control input\s*\{[^}]*min-height: 44px/);
  assert.match(css, /\.hart-code-input\s*\{[^}]*min-height: 44px/);
  assert.doesNotMatch(css, /\.hart-code-input\s*\{[^}]*min-width:\s*44px/);
  assert.match(css, /--hart-cell-min: 28px/);
  assert.match(css, /--hart-cell-gap: 3px/);
  assert.match(css, /--hart-cell-gap: 2px/);
});

test('UX-868 routes local and forwarded Escape through the current screen and save state', async () => {
  const directory = new URL('../apps/rehabtrainerhub/games/hart-chart/', import.meta.url);
  const component = await readFile(new URL('HartChartPage.tsx', directory), 'utf8');
  const tree = ts.createSourceFile('game.tsx', component, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let registration, displayRegistration;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'RegisterGameEscape'
      && node.arguments[0].getText(tree).includes("'display'")) displayRegistration = node.getText(tree);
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
    data: { ...envelope, type: 'init', gameId: 'hart-chart', version: '1.0.0', escapeCommand: true } });
  assert.deepEqual(output.splice(0), ['ready']);
  const send = data => port.onmessage({ data: { ...envelope, ...data } });
  const key = (repeat = false) => listeners.get('keydown')({ key: 'Escape', repeat, preventDefault() {}, stopImmediatePropagation() {} });
  const scope = {
    RegisterGameEscape: bridge.RegisterGameEscape, phaseRef: { current: 'menu' }, pausedRef: { current: false }, confirmingExit: false,
    setConfirmingExit(value) { scope.confirmingExit = value; },
    continueRef: { current: { focus: () => output.push('continue') } }, retryRef: { current: { focus: () => output.push('retry') } },
    focusRetryOnMount: { current: false }, pause() { scope.pausedRef.current = true; output.push('pause'); },
    exitTraining: () => output.push('exit'), qrOpen: false,
  };
  const render = () => new Function(...Object.keys(scope), 'return ' + registration)(...Object.values(scope));
  let unregister = render();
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
  scope.qrOpen = true;
  unregister(); unregister = render();
  now += 500; key();
  assert.deepEqual(output.splice(0), ['exit']);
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
  assert.ok(displayRegistration, 'The shared chart has its own keyboard exit');
  const leaveDisplay = () => output.push('leave display');
  const removeDisplay = new Function('RegisterGameEscape', 'ExitGame', 'return ' + displayRegistration)(bridge.RegisterGameEscape, leaveDisplay);
  now += 500; key();
  assert.deepEqual(output.splice(0), ['leave display']);
  now += 500; send({ type: 'escape', requestId: 3 });
  assert.deepEqual(output.splice(0), [3, 'leave display']);
  removeDisplay();
  assert.doesNotMatch(component, /event\.key\s*[!=]==?\s*['"]Escape/);
  const tour = await readFile(new URL('runtime/tour.ts', directory), 'utf8');
  assert.doesNotMatch(tour, /event\.key\s*===\s*['"]Escape/);
  assert.match(component, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(component, /role="status">\{confirmingExit && <p>/);
  assert.match(component, /Press Esc again to end the game/);
  assert.match(component, /再按一次 Esc 結束遊戲/);
  assert.match(component, /const resume = [\s\S]*?setConfirmingExit\(false\)/);
});
