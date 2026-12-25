import assert from 'node:assert/strict';
import { readFile, readdir, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '..');
const gameRoot = resolve(root, 'apps/rehabtrainerhub/games/driving-rehab');
const legacy = JSON.parse(await readFile(resolve(root, 'scripts/fixtures/driving-rehab-legacy.json'), 'utf8'));
async function LoadModule(file, stubs = {}) {
  const path = resolve(gameRoot, file);
  const module = { exports: {} };
  const source = (await readFile(path, 'utf8')).replaceAll('import.meta.url', JSON.stringify(pathToFileURL(path).href));
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('module', 'exports', 'require', output)(module, module.exports, name => {
    assert.ok(Object.hasOwn(stubs, name), `Unexpected dependency ${name} in ${file}`);
    return stubs[name];
  });
  return module.exports;
}

test('driving interruption freezes pending lane-reset timers and excludes paused time', async () => {
  const { DrivingPauseClock } = await LoadModule('timing/pauseClock.ts');
  let now = 0, nextId = 1;
  const timers = new Map(), events = [];
  const clock = new DrivingPauseClock({ now: () => now, set: (fn, delay) => { const id = nextId++; timers.set(id, { fn, due: now + delay }); return id; }, clear: id => timers.delete(id) });
  const advance = value => { now = value; for (const [id, timer] of [...timers]) if (timer.due <= now) { timers.delete(id); timer.fn(); } };
  clock.set(() => events.push('reset'), 90);
  advance(30); clock.pause(); advance(10030);
  assert.deepEqual(events, []);
  assert.equal(clock.now(), 30);
  clock.resume(); advance(10089); assert.deepEqual(events, []);
  advance(10090); assert.deepEqual(events, ['reset']);
});

test('wheel interruption pauses once and resumes only after the calibrated wheel returns', async () => {
  const source = await readFile(resolve(gameRoot, 'three-driving-rehab.ts'), 'utf8');
  const ast = ts.createSourceFile('driving.ts', source, ts.ScriptTarget.Latest, true);
  const runtime = ast.statements.find(ts.isClassDeclaration);
  const names = ['syncInputPause', 'attachInterruptListeners'];
  const members = runtime.members.filter(node => names.includes(node.name?.getText(ast))).map(node => node.getText(ast)).join('\n');
  const compiled = ts.transpileModule(`class RuntimeHarness { ${members} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let now = 100, connected = false;
  const listeners = new Map(), shifts = [], states = [];
  const window = { addEventListener: (name, fn) => listeners.set(name, fn), dispatchEvent: event => {
    states.push(event.detail);
    if (!event.detail) listeners.get('game:pause')();
  } };
  const harnessType = new Function('window', 'document', 'navigator', 'performance', 'CustomEvent', 'FindDrivingWheelGamepad', 'ReadDrivingWheelInput', 'IsDrivingPaused', `${compiled}; return RuntimeHarness;`)(
    window, { visibilityState: 'visible' }, { getGamepads: () => [] }, { now: () => now },
    class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    () => connected ? {} : null, () => ({}), () => false);
  const game = new harnessType();
  Object.assign(game, { inputAvailable: true, manualPausedAt: null, finished: false, controlMode: 'wheel', wheelCalibration: {},
    pauseClock: { pause() {}, resume() {} }, shiftResponseClockAfterPause: value => shifts.push(value) });
  game.attachInterruptListeners();
  assert.equal(game.syncInputPause(now), true);
  assert.equal(game.manualPausedAt, 100);
  now = 5100; listeners.get('game:resume')();
  assert.equal(game.manualPausedAt, 100);
  connected = true; assert.equal(game.syncInputPause(now), false);
  assert.deepEqual(states, [false, true]);
  listeners.get('game:resume')();
  assert.deepEqual(shifts, [5000]);
  assert.equal(game.manualPausedAt, null);
});

test('overlapping hidden and manual pauses exclude each interval only once', async () => {
  const source = await readFile(resolve(gameRoot, 'three-driving-rehab.ts'), 'utf8');
  const ast = ts.createSourceFile('driving.ts', source, ts.ScriptTarget.Latest, true);
  const runtime = ast.statements.find(ts.isClassDeclaration);
  const names = ['attachInterruptListeners', 'endVisibilityPause'];
  const members = runtime.members.filter(node => names.includes(node.name?.getText(ast))).map(node => node.getText(ast)).join('\n');
  const compiled = ts.transpileModule(`class RuntimeHarness { ${members} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let now = 2100;
  const listeners = new Map(), shifts = [];
  const harnessType = new Function('window', 'document', 'performance', 'IsDrivingPaused', `${compiled}; return RuntimeHarness;`)(
    { addEventListener: (name, fn) => listeners.set(name, fn) }, { visibilityState: 'visible' }, { now: () => now }, () => false);
  const game = new harnessType();
  Object.assign(game, { manualPausedAt: 100, visibilityPausedAt: 500, inputAvailable: true, finished: false, controlMode: 'arrow',
    pauseClock: { pause() {}, resume() {} }, shiftResponseClockAfterPause: duration => shifts.push(duration) });
  game.attachInterruptListeners();
  game.endVisibilityPause(1500);
  assert.equal(game.manualPausedAt, 1100);
  listeners.get('game:resume')();
  assert.deepEqual(shifts, [1000, 1000]);
  assert.equal(game.manualPausedAt, null);
});

test('driving Stop remains above the loading overlay', async () => {
  const css = await readFile(resolve(gameRoot, 'game.css'), 'utf8');
  const source = await readFile(resolve(gameRoot, 'three-driving-rehab.ts'), 'utf8');
  const stopLayer = Number(css.match(/\.driving-training-stop\s*\{[^}]*z-index:\s*(\d+)/)?.[1]);
  const loading = source.split('private createLoadingOverlay(')[1].split('private ', 1)[0];
  const loadingLayer = Number(loading.match(/zIndex:\s*'(\d+)'/)?.[1]);
  assert.ok(stopLayer > loadingLayer);
});

test('driving retains original settings, validates enums and preserves the four control choices', async () => {
  const { defaultSettings, ValidateSettings } = await LoadModule('settings.ts');
  const fields = legacy.settings.sections.flatMap(section => section.fields);
  assert.deepEqual(defaultSettings, Object.fromEntries(fields.map(field => [field.key, field.default])));
  assert.equal(ValidateSettings(defaultSettings), true);
  for (const field of fields) {
    for (const option of field.options ?? []) assert.equal(ValidateSettings({ ...defaultSettings, [field.key]: option.value }), true);
    assert.equal(ValidateSettings({ ...defaultSettings, [field.key]: 'invalid' }), false);
  }
});

test('driving keeps numeric results, unanswered events, zero latency and unfinished outcomes', async () => {
  const { BuildGameScore } = await LoadModule('score.ts');
  const score = BuildGameScore([{ trial_type: 'three-driving-rehab', duration_ms: 80000, average_rt: 0,
    median_rt: 0, valid_event_count: 1, reaction_event_count: 1, collisions: 2, lane_deviations: 3,
    average_fps: 59, successful_avoidance_count: 1, event_count: 3, driving_events: [
      { rt_ms: 0, avoidance_success: true, valid: true, collision: false, distance_m: 12, other_vehicle_collision: false },
      { rt_ms: null, avoidance_success: false, valid: false, collision: true, distance_m: 16, other_vehicle_collision: true },
      { rt_ms: null, avoidance_success: null, valid: false, collision: false, distance_m: 20, other_vehicle_collision: false },
    ] }]);
  assert.equal(score.gameId, 'driving-rehab');
  assert.deepEqual(Object.keys(score.summary), legacy.score.summary.map(field => field.key));
  assert.deepEqual(Object.keys(score.rounds[0]), legacy.score.columns.map(field => field.key));
  assert.deepEqual(score.rounds, [
    { rt: 0, avoided: 1, responded: 1, collision: 0, distance: 12, otherCollision: 0 },
    { rt: null, avoided: 0, responded: 0, collision: 1, distance: 16, otherCollision: 1 },
    { rt: null, avoided: null, responded: 0, collision: 0, distance: 20, otherCollision: 0 },
  ]);
  assert.equal(score.summary.meanRt, 0);
  assert.ok(Object.values(BuildGameScore([]).summary).every(value => value === null));
  const { AcceptGameMessage } = await import('../packages/ui/src/selfContainedGame.js');
  assert.equal(AcceptGameMessage({ schema: 'trainerhub.game/v1', gameId: 'driving-rehab', version: '2.0.0', sessionNonce: 'a'.repeat(64), sequence: 0, type: 'result', payload: { config: { difficulty: 'medium' }, score } },
    { gameId: 'driving-rehab', version: '2.0.0', sessionNonce: 'a'.repeat(64), sequence: -1, complete: false }), true);
});

test('the driving rows are described as lane-crossing events in both languages', async () => {
  const analysis = await readFile(resolve(gameRoot, 'ScoreAnalysis.tsx'), 'utf8');
  assert.match(analysis, /Each row is one lane-crossing event\./);
  assert.match(analysis, /每列是一次車輛跨越車道的事件/);
  assert.doesNotMatch(analysis, /理解題/);
});

test('original driving physics, input calibration, timing, map and model bytes remain intact', async () => {
  for (const [file, digest] of Object.entries(legacy.hashes)) {
    const bytes = await readFile(resolve(gameRoot, file));
    const content = /\.(ts|json)$/.test(file) ? bytes.toString('utf8').replaceAll('\r\n', '\n') : bytes;
    assert.equal(createHash('sha256').update(content).digest('hex'), digest, file);
  }
});

test('the game loads as one classic script without the old model data script', async () => {
  const { default: config } = await LoadModule('vite.config.ts', {
    vite: { defineConfig: value => value }, '@vitejs/plugin-react': { default: () => ({}) },
  });
  const plugin = config.plugins[1];
  assert.equal(plugin.generateBundle, undefined, 'No vehicle-data.js is emitted.');
  const html = plugin.transformIndexHtml.handler('<script type="module" crossorigin src="./game.js"></script>');
  assert.equal(html, '<script defer src="./game.js"></script>');
  assert.equal(config.build.rollupOptions.output.format, 'iife');
});

test('the sprite atlas loads as an image allowed by img-src, never through fetch', async () => {
  const created = [];
  globalThis.Image = class {
    constructor() { created.push(this); }
    set src(value) { this.loaded = value; queueMicrotask(() => this.onload?.()); }
  };
  try {
    const { LoadSpriteAtlasImage } = await LoadModule('pixel/spriteAtlas.ts');
    const image = await LoadSpriteAtlasImage('https://runner.example/games/driving-rehab/2.1.0/package/assets/driving-sprites.png');
    assert.equal(created.length, 1);
    assert.equal(image, created[0]);
    assert.equal(image.loaded, 'https://runner.example/games/driving-rehab/2.1.0/package/assets/driving-sprites.png');
  } finally {
    delete globalThis.Image;
  }
  const source = await readFile(resolve(gameRoot, 'pixel/spriteAtlas.ts'), 'utf8');
  assert.doesNotMatch(source, /fetch\(/);
});

test('driving owns its UI and resources and is excluded from the Hub bundle', async () => {
  for (const file of (await readdir(gameRoot, { recursive: true })).filter(file => /\.(tsx?|css|js)$/.test(file) && !/^(dist|node_modules)[\\/]/.test(file))) {
    assert.doesNotMatch(await readFile(resolve(gameRoot, file), 'utf8'), /@rehab-trainer\/|packages\/ui|localStorage|SaveTrainingRecord|GetHostedGameSetting/, file);
  }
  for (const file of ['settings.json', 'score.json']) await assert.rejects(access(resolve(gameRoot, file)));
  const pkg = JSON.parse(await readFile(resolve(gameRoot, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '2.2.4');
  for (const name of ['react', 'react-dom', 'jspsych', 'tone']) assert.ok(pkg.dependencies[name], name);
  assert.ok(pkg.rehabTrainer.capabilities.includes('gamepad'));
  assert.ok(pkg.rehabTrainer.capabilities.includes('settings-storage'));
  const hub = JSON.parse(await readFile(resolve(root, 'apps/rehabtrainerhub/package.json'), 'utf8'));
  assert.equal(hub.dependencies[pkg.name], undefined);
  const registry = JSON.parse(await readFile(resolve(root, 'packages/ui/src/officialGameReleases.json'), 'utf8'));
  assert.equal(registry['driving-rehab'].origin, 'https://trainerhubgames.rainbowh9490.workers.dev');
  const metadata = JSON.parse(await readFile(resolve(gameRoot, 'public/game.json'), 'utf8'));
  assert.equal(metadata.gameId, 'driving-rehab');
  assert.equal(metadata.trainer, 'vision');
  assert.equal(metadata.category, 'vision');
  const capture = JSON.parse(await readFile(new URL('../docs/game-preview-captures.json', import.meta.url), 'utf8')).find(item => item.gameId === metadata.gameId);
  assert.equal(createHash('sha256').update(await readFile(resolve(gameRoot, 'public', metadata.preview))).digest('hex'), capture.previewSha256);
  const runtime = await readFile(resolve(gameRoot, 'three-driving-rehab.ts'), 'utf8');
  assert.doesNotMatch(runtime, /fetch\(|loader\.load\(|VITE_AI_ASSET/);
  assert.match(runtime, /driving-sprites\.png', import\.meta\.url/);
  const wheel = await readFile(resolve(gameRoot, 'input/drivingInputCapabilities.ts'), 'utf8');
  assert.match(wheel, /IsDrivingWheelCalibrationUsable/);
  const component = await readFile(resolve(gameRoot, 'DrivingRehabGame.tsx'), 'utf8');
  assert.match(component, /SendGameResult/);
  assert.match(component, /SaveGameSettings/);
  assert.match(component, /response === 'aborted'/);
  assert.match(component, /response === 'load-error'/);
});

test('reviewed gamepad capability is delegated in Hub and standalone without changing sandbox or network policy', async () => {
  const overlay = await readFile(resolve(root, 'apps/rehabtrainerhub/app/train/R2GameOverlay.tsx'), 'utf8');
  assert.match(overlay, /capabilities\?\.includes\('gamepad'\)/);
  assert.match(overlay, /gamepad \*/);
  const { RenderHandTrackingLauncher } = await import('../apps/usergamerunner/functions/_lib/handTrackingLauncher.js');
  const release = { gameId: 'driving-rehab', version: '2.0.0', capabilities: ['gamepad', 'settings-storage'] };
  assert.match(RenderHandTrackingLauncher(release, '/games/driving-rehab/2.0.0/', 'test'), /allow="fullscreen; autoplay; gamepad \*"/);
  assert.doesNotMatch(RenderHandTrackingLauncher({ ...release, capabilities: [] }, '/game/', 'test'), /gamepad \*/);
  assert.match(overlay, /sandbox="allow-scripts"/);
});

test('cancelling during refresh measurement aborts startup and never restarts a disposed scene', async () => {
  const source = await readFile(resolve(gameRoot, 'three-driving-rehab.ts'), 'utf8');
  const ast = ts.createSourceFile('driving.ts', source, ts.ScriptTarget.Latest, true);
  const trial = ast.statements.find(ts.isClassDeclaration).members.find(node => node.name?.getText(ast) === 'trial').getText(ast);
  const compiled = ts.transpileModule(`class RuntimeHarness { ${trial} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let dispose, signal, measureFinished = false, started = 0;
  const root = { style: {}, dataset: {}, setAttribute() {}, focus() {} };
  const runtimeClass = new Function('document', 'RegisterDrivingRuntimeDisposer', 'soundManager', 'MeasureDisplayRefreshRate', 'requestAnimationFrame', `const typography = {fontFamily:'system-ui'}; ${compiled}; return RuntimeHarness;`)(
    { createElement: () => root }, callback => { dispose = callback; }, { prepare() {} },
    options => { signal = options.signal; return new Promise(resolve => {
      if (!signal) { resolve({}); return; }
      signal.addEventListener('abort', () => { measureFinished = true; resolve({}); }, { once: true });
    }); }, () => { started++; });
  const runtime = new runtimeClass();
  Object.assign(runtime, { resetTrialState() { this.startupAbort = new AbortController(); },
    createLoadingOverlay: () => ({ remove() {} }), initScene() { this.renderer = {}; }, initHud() {}, initTouchControls() {}, attachInterruptListeners() {},
    renderQuality: { useReferenceVehicleModel: false }, updateVehicleVisual() {}, updateTrafficLights() {}, renderFirstFrameBeforeReveal() {},
    detachGlobalListeners() {}, cleanupRenderResources() {}, finishTrial() {}, readInput: () => ({ brake: 0 }), updateVehicleFree() {},
    attachVisibilityPauseListener() {}, attachKeyboardListeners() {}, attachGamepadListeners() {},
  });
  runtime.trial({ replaceChildren() {}, appendChild() {}, isConnected: true }, {});
  assert.ok(signal instanceof AbortSignal, 'Startup owns an abortable display measurement.');
  dispose();
  await Promise.resolve(); await Promise.resolve();
  assert.equal(signal.aborted, true);
  assert.equal(measureFinished, true);
  assert.equal(started, 0);
});

test('driving-rehab bridge binds once to the parent private port and ignores forged initialization and acknowledgements', async () => {
  const source = await readFile(resolve(gameRoot, 'runtime/hubBridge.ts'), 'utf8');
  const listeners = new Map();
  const events = [];
  const parent = {};
  const window = { parent, addEventListener: (type, handler) => listeners.set(type, handler),
    removeEventListener: type => listeners.delete(type), dispatchEvent: event => events.push(event) };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', 'window', 'document', ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(name => name.endsWith('package.json') ? { version: '2.0.0' } : { DisposeAudioFeedback() {} }, module, module.exports, window, { referrer: 'https://trainerhub.cc/' });
  module.exports.InstallHubBridge();
  const sent = [];
  const port = { postMessage: message => sent.push(message), start: () => {}, onmessage: null };
  const event = { source: parent, origin: 'https://trainerhub.cc', ports: [port], data: {
    schema: 'trainerhub.game/v1', type: 'init', gameId: 'driving-rehab', version: '2.0.0', sessionNonce: 'a'.repeat(64), language: 'en' } };
  for (const changes of [{ source: {} }, { origin: 'https://evil.example' }, { ports: [] },
    { data: { ...event.data, gameId: 'gabor-patching' } }, { data: { ...event.data, version: '1.0.0' } }, { data: { ...event.data, sessionNonce: 'invalid' } }]) {
    listeners.get('message')({ ...event, ...changes });
    assert.equal(module.exports.IsHubGame(), false);
  }
  listeners.get('message')(event);
  assert.equal(module.exports.IsHubGame(), true);
  assert.equal(module.exports.GetGameLanguage(), 'en');
  assert.equal(sent[0].type, 'ready');
  assert.equal(sent[0].gameId, 'driving-rehab');
  assert.equal(listeners.has('message'), false);
  events.length = 0;
  port.onmessage({ data: { schema: 'trainerhub.game/v1', sessionNonce: 'b'.repeat(64), type: 'saved', state: 'saved' } });
  assert.equal(events.length, 0);
  port.onmessage({ data: { schema: 'trainerhub.game/v1', sessionNonce: 'a'.repeat(64), type: 'saved', state: 'error' } });
  assert.equal(events[0].detail, 'error');
  module.exports.RetryGameSave();
  module.exports.ExitGame();
  assert.deepEqual(sent.map(message => [message.type, message.sequence]), [['ready', 0], ['retry', 1], ['exit', 2]]);
});

test('mobile touch layout for driving-rehab', async () => {
  const css = await readFile(new URL('../apps/rehabtrainerhub/games/driving-rehab/game.css', import.meta.url), 'utf8');
  assert.match(css, /label:has\(> input\[type=checkbox\]\)\s*\{[^}]*min-height: 44px/);
  assert.match(css, /\.training-config input\[type=range\]\s*\{[^}]*min-height: 44px/);
  const hud = await readFile(resolve(gameRoot, 'three-driving-rehab.ts'), 'utf8');
  assert.match(hud, /top: 'calc\(max\(12px, env\(safe-area-inset-top\)\) \+ 52px\)'/);
  assert.doesNotMatch(hud, /fontSize: '1[0-3]px'/);
});

test('UX-868 routes local and forwarded Escape through the current screen and save state', async () => {
  const directory = new URL('../apps/rehabtrainerhub/games/driving-rehab/', import.meta.url);
  const component = await readFile(new URL('DrivingRehabGame.tsx', directory), 'utf8');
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
    data: { ...envelope, type: 'init', gameId: 'driving-rehab', version: '1.0.0', escapeCommand: true } });
  assert.deepEqual(output.splice(0), ['ready']);
  const send = data => port.onmessage({ data: { ...envelope, ...data } });
  const key = (repeat = false) => listeners.get('keydown')({ key: 'Escape', repeat, preventDefault() {}, stopImmediatePropagation() {} });
  const scope = {
    RegisterGameEscape: bridge.RegisterGameEscape, phaseRef: { current: 'menu' }, pausedRef: { current: false }, confirmingExit: false,
    setConfirmingExit(value) { scope.confirmingExit = value; },
    continueRef: { current: { focus: () => output.push('continue') } }, retryRef: { current: { focus: () => output.push('retry') } },
    focusRetryOnMount: { current: false }, pause() { scope.pausedRef.current = true; output.push('pause'); },
    exit: () => output.push('exit'), rootRef: { current: { querySelector: selector => selector === '.driving-rehab-root[aria-busy="false"]' } },
  };
  const render = () => new Function(...Object.keys(scope), 'return ' + registration)(...Object.values(scope));
  let unregister = render();
  for (const phase of ['menu','rules']) {
    scope.phaseRef.current = phase;
    now += 500; key();
    assert.deepEqual(output.splice(0), ['exit'], phase);
  }
  scope.phaseRef.current = 'running';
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
  scope.rootRef.current.querySelector = () => null;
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
  assert.doesNotMatch(component, /event\.key\s*[!=]==?\s*['"]Escape/);
  const tour = await readFile(new URL('runtime/tour.ts', directory), 'utf8');
  assert.doesNotMatch(tour, /event\.key\s*===\s*['"]Escape/);
  assert.match(component, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(component, /role="status">\{confirmingExit && <p>/);
  assert.match(component, /Press Esc again to end the game/);
  assert.match(component, /再按一次 Esc 結束遊戲/);
  assert.match(component, /const resume = [\s\S]*?setConfirmingExit\(false\)/);
});
