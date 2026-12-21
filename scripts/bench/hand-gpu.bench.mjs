import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { mkdir, mkdtemp, readFile, readlink, rename, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { cpus, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { handCameraFixtures, LoadGestureCameraFixtures } from '../gesture-camera-fixtures.mjs';

const root = resolve(import.meta.dirname, '../..');
const runner = resolve(process.env.RUNNER_OUTPUT_ROOT || join(root, 'apps/usergamerunner/dist'));
const inputPath = '/input/hand-tracking-1.0.0';
const outputDir = join(root, '.tmp/bench');
const { values } = parseArgs({ options: {
  rates: { type: 'string', default: '1,4,6' },
  quick: { type: 'boolean', default: false },
  headed: { type: 'boolean', default: false },
  gl: { type: 'string', default: 'default' },
  'suite-timeout-ms': { type: 'string', default: '1200000' },
} });
const rates = [...new Set(values.rates.split(',').map(Number))];
const suiteTimeoutMs = Number(values['suite-timeout-ms']);
assert(rates.every(rate => Number.isFinite(rate) && rate >= 1), '--rates must contain CPU rates >= 1');
assert(['default', 'swiftshader'].includes(values.gl), '--gl must be default or swiftshader');
assert(Number.isInteger(suiteTimeoutMs) && suiteTimeoutMs > 0 && suiteTimeoutMs <= 2147483647,
  '--suite-timeout-ms must be a positive integer within the Node timer range');

const shutdown = new AbortController();
const resources = new AsyncDisposableStack();
let closing;
function CloseResources() {
  return closing ??= resources.disposeAsync();
}

async function StopBenchmark(reason, code) {
  if (shutdown.signal.aborted) return;
  shutdown.abort(new Error(reason));
  process.exitCode = code;
  console.error(reason);
  const deadline = setTimeout(() => process.exit(code), 6500);
  try { await CloseResources(); }
  catch (error) { console.error(error.message); }
  finally { clearTimeout(deadline); process.exit(code); }
}

function WebGlInfo() {
  const canvas = new OffscreenCanvas(1, 1);
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  if (!gl) return { error: 'WebGL context unavailable' };
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const result = {
    vendor: gl.getParameter(gl.VENDOR), renderer: gl.getParameter(gl.RENDERER),
    unmaskedVendor: info ? gl.getParameter(info.UNMASKED_VENDOR_WEBGL) : null,
    unmaskedRenderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null,
  };
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return result;
}

async function LoadTaskApi() {
  const { FilesetResolver, HandLandmarker } = await import('/vision.mjs');
  const base = new URL('/input/hand-tracking-1.0.0/', self.location.href);
  const files = await FilesetResolver.forVisionTasks(new URL('wasm', base).href);
  return delegate => HandLandmarker.createFromOptions(files, {
    baseOptions: { delegate, modelAssetPath: new URL('hand_landmarker.task', base).href },
    runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
}

function Detect(task, bitmap, timestamp) {
  try {
    const detection = task.detectForVideo(bitmap, timestamp);
    const points = detection.landmarks[0] ?? [];
    if (points.length !== 0 && points.length !== 21) throw new Error('Unexpected hand landmark count');
    return { landmarks: points.map(({ x, y, z }) => {
      if (![x, y, z].every(Number.isFinite)) throw new Error('Invalid hand landmark coordinates');
      return { x, y, z };
    }), handedness: detection.handedness[0]?.[0]?.categoryName ?? null };
  } finally { bitmap.close(); }
}

function WorkerEntry() {
  let createTask;
  let task;
  self.onmessage = async ({ data }) => {
    try {
      let result;
      switch (data.op) {
        case 'probe': result = WebGlInfo(); break;
        case 'load': createTask = await LoadTaskApi(); break;
        case 'create': task = await createTask(data.delegate); break;
        case 'detect': result = Detect(task, data.bitmap, data.timestamp); break;
        default: throw new Error('Unknown worker operation ' + data.op);
      }
      self.postMessage({ result });
    } catch (error) { self.postMessage({ error: error.stack || String(error) }); }
  };
}

function OpenWorker() {
  // A classic dedicated worker can dynamically import the ESM API and use importScripts for the built WASM loader.
  const worker = new Worker('/worker.js');
  let pending;
  let failure;
  worker.onerror = event => {
    failure = new Error(event.message || 'Worker failed to load');
    pending?.reject(failure);
  };
  worker.onmessageerror = () => {
    failure = new Error('Worker reply could not be deserialized');
    pending?.reject(failure);
  };
  worker.onmessage = ({ data }) => {
    if (data.error) pending?.reject(new Error(data.error));
    else pending?.resolve(data.result);
  };
  return { close: () => worker.terminate(), request: async (op, data = {}, transfer = []) => {
    if (failure) throw failure;
    if (pending) throw new Error('Worker request already in flight');
    pending = Promise.withResolvers();
    const timeout = setTimeout(() => pending.reject(new Error('Worker timed out during ' + op)), 60000);
    try {
      worker.postMessage({ op, ...data }, transfer);
      return await pending.promise;
    } finally { clearTimeout(timeout); pending = null; }
  } };
}

async function LoadFrames(names) {
  const frames = new Map();
  for (const name of names) {
    const canvas = new OffscreenCanvas(720, 720);
    const context = canvas.getContext('2d');
    context.fillStyle = 'white';
    context.fillRect(0, 0, 720, 720);
    if (name !== 'no-hand') {
      const image = new Image();
      image.src = '/__hand-test/' + name + '.jpg';
      await image.decode();
      // The camera fixture crops the other hand out of right_hands.jpg.
      const sourceX = name === 'right_hands' ? 360 : 0;
      const width = image.naturalWidth - sourceX;
      const height = image.naturalHeight;
      const scale = Math.min(720 / width, 720 / height);
      context.drawImage(image, sourceX, 0, width, height, (720 - width * scale) / 2,
        (720 - height * scale) / 2, width * scale, height * scale);
    }
    frames.set(name, canvas);
  }
  return frames;
}

function StartGame() {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  document.body.append(canvas);
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false });
  if (!gl) throw new Error('Game load requires WebGL2');
  const program = gl.createProgram();
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  };
  compile(gl.VERTEX_SHADER, `#version 300 es
    uniform float seconds;
    out vec2 uv;
    const vec2 corners[4] = vec2[4](vec2(0,0), vec2(1,0), vec2(0,1), vec2(1,1));
    void main() {
      float id = float(gl_InstanceID);
      uv = corners[gl_VertexID];
      vec2 center = fract(vec2(id * 0.618034, id * 0.414214) + seconds * vec2(0.025, 0.04));
      gl_Position = vec4(center * 2.0 - 1.0 + (uv - 0.5) * vec2(0.05, 0.089), 0, 1);
    }`);
  compile(gl.FRAGMENT_SHADER, `#version 300 es
    precision mediump float;
    uniform sampler2D sprite;
    in vec2 uv;
    out vec4 color;
    void main() { color = texture(sprite, uv); }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const seconds = gl.getUniformLocation(program, 'seconds');
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE,
    new Uint8Array([18, 65, 110, 20, 221, 174, 91, 235, 83, 189, 216, 235, 16, 62, 101, 20]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0.08, 0.12, 0.18, 1);
  let handle;
  let error;
  let waiting;
  const ticks = [];
  const draw = () => {
    if (gl.isContextLost()) {
      error = new Error('Game WebGL context lost');
      waiting?.reject(error);
      return;
    }
    const now = performance.now();
    ticks.push(now);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(seconds, now / 1000);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 2000);
    waiting?.resolve(ticks.length - 1);
    waiting = null;
    handle = requestAnimationFrame(draw);
  };
  handle = requestAnimationFrame(draw);
  const next = () => {
    if (error) throw error;
    waiting = Promise.withResolvers();
    return waiting.promise;
  };
  return { next, stop: () => cancelAnimationFrame(handle), measure: (first, last) => {
    const gaps = ticks.slice(first + 1, last + 1).map((time, index) => time - ticks[first + index]);
    return { intervals: gaps.length, fps: gaps.length * 1000 / (ticks[last] - ticks[first]),
      over25Ms: gaps.filter(gap => gap > 25).length, longestMs: Math.max(...gaps) };
  } };
}

async function RunTrial(config) {
  const sleep = ms => new Promise(accept => setTimeout(accept, ms));
  const row = { initializedDelegate: null, fallback: 'none', mainGl: null, workerGl: null, initMs: null };
  let stage = 'renderer probes';
  let worker;
  let task;
  let game;
  let observer;
  try {
    row.mainGl = WebGlInfo();
    worker = OpenWorker();
    row.workerGl = await worker.request('probe');
    const inWorker = config.placement === 'worker';
    if (!inWorker) worker.close();
    stage = 'fixture decode';
    const frames = await LoadFrames(config.names);
    stage = 'load SDK';
    const createTask = inWorker ? await worker.request('load') : await LoadTaskApi();
    if (config.load === 'webgl') {
      stage = 'game-only baseline';
      game = StartGame();
      await game.next();
      await sleep(250);
      const first = await game.next();
      await sleep(config.baselineMs);
      row.baseline = game.measure(first, await game.next());
    }
    const submit = async (name, timestamp) => {
      const bitmap = await createImageBitmap(frames.get(name));
      if (inWorker) return worker.request('detect', { bitmap, timestamp }, [bitmap]);
      return Detect(task, bitmap, timestamp);
    };
    stage = 'create task';
    const start = performance.now();
    if (inWorker) await worker.request('create', { delegate: config.delegate });
    else task = await createTask(config.delegate);
    row.initializedDelegate = config.delegate;
    stage = 'first inference';
    await submit(config.names[0], 66);
    row.initMs = performance.now() - start;
    stage = 'steady-state inference';
    await sleep(66);
    if (!PerformanceObserver.supportedEntryTypes.includes('longtask')) throw new Error('Long Tasks API unavailable');
    const longTasks = [];
    observer = new PerformanceObserver(list => longTasks.push(...list.getEntries()));
    observer.observe({ type: 'longtask' });
    const firstTick = game ? await game.next() : null;
    const samples = [];
    const from = performance.now();
    let previousStart;
    for (const fixture of config.names) {
      for (let repeat = 0; repeat < config.framesPerFixture; repeat++) {
        if (previousStart !== undefined) await sleep(Math.max(0, previousStart + 66 - performance.now()));
        previousStart = performance.now();
        const timestamp = (samples.length + 2) * 66;
        const result = await submit(fixture, timestamp);
        const received = performance.now();
        samples.push({ fixture, timestamp, latencyMs: received - previousStart, receivedMs: received - from, ...result });
      }
    }
    const to = performance.now();
    if (game) row.game = game.measure(firstTick, await game.next());
    // Let the task containing the final synchronous detection reach PerformanceObserver.
    await sleep(0);
    longTasks.push(...observer.takeRecords());
    const durations = longTasks.filter(entry => entry.startTime < to && entry.startTime + entry.duration > from)
      .map(entry => Math.min(to, entry.startTime + entry.duration) - Math.max(from, entry.startTime));
    row.longTasks = { count: durations.length, totalMs: durations.reduce((sum, ms) => sum + ms, 0),
      maxMs: Math.max(0, ...durations) };
    const times = samples.map(frame => frame.latencyMs).sort((a, b) => a - b);
    row.detectionMs = { p50: times[Math.ceil(0.5 * times.length) - 1], p95: times[Math.ceil(0.95 * times.length) - 1] };
    row.hz = (samples.length - 1) * 1000 / (samples.at(-1).receivedMs - samples[0].receivedMs);
    row.landmarkFrames = samples.filter(frame => frame.landmarks.length).length;
    row.samples = samples;
  } catch (error) { row.error = stage + ': ' + (error.stack || String(error)); }
  finally {
    observer?.disconnect();
    game?.stop();
    worker?.close();
    try { task?.close(); } catch (error) { row.error ??= 'Close task: ' + error.message; }
  }
  return row;
}

async function LocalAssets() {
  const assets = new Map();
  const add = (path, type, bytes) => assets.set(path, { type, bytes });
  const shared = [WebGlInfo, LoadTaskApi, Detect];
  add('/worker.js', 'text/javascript', [...shared, WorkerEntry, 'WorkerEntry();'].join('\n'));
  add('/page.js', 'text/javascript', [...shared, OpenWorker, LoadFrames, StartGame, RunTrial].join('\n'));
  add('/', 'text/html; charset=utf-8', '<!doctype html><meta charset="utf-8"><title>Hand GPU benchmark</title>' +
    '<body style="margin:0"><script src="/page.js"></script></body>');
  add('/vision.mjs', 'text/javascript', await readFile(new URL(import.meta.resolve('@mediapipe/tasks-vision'))));
  for (const file of ['hand_landmarker.task', ...['vision_wasm_internal', 'vision_wasm_nosimd_internal']
    .flatMap(name => ['js', 'wasm'].map(extension => 'wasm/' + name + '.' + extension))]) {
    const path = inputPath + '/' + file;
    const type = file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream';
    add(path, type, await readFile(join(runner, path)));
  }
  for (const [path, bytes] of await LoadGestureCameraFixtures(root)) add(path, 'image/jpeg', bytes);
  return assets;
}

async function Serve() {
  const assets = await LocalAssets();
  const inputHeaders = {};
  // Use the built runner's global and hand-asset header blocks, including its CSP.
  let useBlock = false;
  for (const line of (await readFile(join(runner, '_headers'), 'utf8')).split(/\r?\n/)) {
    if (line.startsWith('/')) useBlock = ['/*', inputPath + '/*'].includes(line.trim());
    else if (useBlock && line.includes(':')) {
      const colon = line.indexOf(':');
      inputHeaders[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
    }
  }
  shutdown.signal.throwIfAborted();
  const server = createServer((request, response) => {
    const asset = assets.get(request.url);
    if (!asset || !['GET', 'HEAD'].includes(request.method)) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'Cache-Control': 'no-store', ...(request.url.startsWith('/input/') ? inputHeaders : {}),
      'Content-Type': asset.type, 'Content-Length': Buffer.byteLength(asset.bytes) })
      .end(request.method === 'HEAD' ? undefined : asset.bytes);
  });
  resources.defer(() => new Promise(accept => { server.close(accept); server.closeAllConnections(); }));
  server.listen({ host: '127.0.0.1', port: 0, signal: shutdown.signal });
  await once(server, 'listening', { signal: shutdown.signal });
  return 'http://127.0.0.1:' + server.address().port;
}

async function Connect(url) {
  const socket = new WebSocket(url);
  try { await once(socket, 'open', { signal: AbortSignal.any([shutdown.signal, AbortSignal.timeout(8000)]) }); }
  catch (error) { socket.close(); throw error; }
  const events = new EventEmitter();
  const pending = new Map();
  let sequence = 0;
  socket.addEventListener('message', ({ data }) => {
    const { id, method, params, sessionId, result, error } = JSON.parse(data);
    if (!id) { events.emit(method, params, sessionId); return; }
    const call = pending.get(id);
    if (error) call?.reject(new Error(call.method + ': ' + error.message));
    else call?.resolve(result);
  });
  socket.addEventListener('close', () => {
    for (const call of pending.values()) call.reject(new Error('Brave disconnected during ' + call.method));
  });
  const send = async (method, params = {}, sessionId, timeoutMs = 15000) => {
    assert.equal(socket.readyState, WebSocket.OPEN, 'Brave debugger disconnected');
    const id = ++sequence;
    const call = Promise.withResolvers();
    pending.set(id, { ...call, method });
    const timer = setTimeout(() => call.reject(new Error('CDP timed out during ' + method)), timeoutMs);
    try {
      socket.send(JSON.stringify({ id, params, method, sessionId }));
      return await call.promise;
    } finally { clearTimeout(timer); pending.delete(id); }
  };
  return { events, send, close: () => socket.close() };
}

async function Launch(origin) {
  const profilePath = mkdtemp(join(tmpdir(), 'brave-hand-gpu-'));
  resources.defer(async () => rm(await profilePath, { recursive: true, force: true, maxRetries: 3 }));
  const profile = await profilePath;
  shutdown.signal.throwIfAborted();
  const executable = process.env.BRAVE_BIN || '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
  const child = spawn(executable, [
    ...(values.headed ? [] : ['--headless=new']),
    ...(values.gl === 'swiftshader' ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []),
    '--no-first-run', '--no-default-browser-check', '--window-size=1440,960',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--disable-background-networking', '--disable-component-update', '--disable-extensions', '--disable-sync',
    '--proxy-server=' + origin, '--proxy-bypass-list=localhost;127.0.0.1',
    '--host-resolver-rules=EXCLUDE 127.0.0.1, MAP * ~NOTFOUND',
    '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let spawnError;
  let stderr = '';
  let cdp;
  let browserPid;
  const exited = new Promise(accept => {
    child.once('exit', () => accept(true));
    child.on('error', error => { spawnError = error; if (!child.pid) accept(true); });
  });
  child.stderr.on('data', data => { stderr = (stderr + data).slice(-2500); });
  resources.defer(async () => {
    try {
      // open -n -W -a is a launcher. Close the browser itself before terminating the wrapper.
      if (!browserPid) {
        const lock = await readlink(join(profile, 'SingletonLock')).catch(() => '');
        browserPid = Number(lock.match(/-(\d+)$/)?.[1]) || null;
      }
      if (cdp) await cdp.send('Browser.close', {}, undefined, 800).catch(() => {});
      cdp?.close();
      for (const [signal, graceMs] of [['SIGTERM', 1500], ['SIGKILL', 700]]) {
        if (browserPid && browserPid !== child.pid) {
          try { process.kill(browserPid, signal); }
          catch (error) { if (error.code !== 'ESRCH') throw error; }
        }
        child.kill(signal);
        const done = await Promise.race([exited, delay(graceMs, false, { ref: false })]);
        if (done) {
          if (!browserPid || browserPid === child.pid) return;
          try { process.kill(browserPid, 0); }
          catch (error) { if (error.code === 'ESRCH') return; throw error; }
          await delay(150);
        }
      }
      if (child.exitCode === null && !child.signalCode && child.pid) throw new Error('Brave launcher did not exit after SIGKILL');
      if (browserPid) {
        try { process.kill(browserPid, 0); }
        catch (error) { if (error.code === 'ESRCH') return; throw error; }
        throw new Error('Brave PID ' + browserPid + ' still exists after SIGKILL');
      }
    } finally { child.stderr.destroy(); child.unref(); }
  });
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    shutdown.signal.throwIfAborted();
    if (spawnError) throw spawnError;
    if (child.exitCode !== null || child.signalCode) throw new Error('Brave exited before CDP was ready. ' + stderr);
    const file = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return '';
    });
    const [port, path] = file.trim().split('\n');
    if (port && path) {
      cdp = await Connect('ws://127.0.0.1:' + port + path);
      const processes = await cdp.send('SystemInfo.getProcessInfo').catch(() => null);
      browserPid = processes?.processInfo.find(info => info.type === 'browser')?.id;
      return cdp;
    }
    await delay(75, undefined, { signal: shutdown.signal });
  }
  throw new Error('Timed out waiting for DevToolsActivePort. Check BRAVE_BIN. ' + stderr);
}

async function WithPage(cdp, origin, config) {
  const { browserContextId } = await cdp.send('Target.createBrowserContext', { disposeOnDetach: true });
  const row = { ...config, initializedDelegate: null, fallback: 'none', mainGl: null, workerGl: null,
    throttle: { page: null, workers: [] }, delegateMessages: [] };
  let session;
  const childSessions = new Set();
  const childFailure = Promise.withResolvers();
  childFailure.promise.catch(() => {});
  const autoAttach = { autoAttach: true, waitForDebuggerOnStart: true, flatten: true,
    filter: [{ type: 'worker' }, { exclude: true }] };
  const attach = ({ sessionId, targetInfo, waitingForDebugger }, parent) => {
    if (parent !== session || targetInfo.type !== 'worker') return;
    childSessions.add(sessionId);
    const state = { applied: null, target: targetInfo.type };
    row.throttle.workers.push(state);
    (async () => {
      try {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: config.rate }, sessionId);
        state.applied = config.rate;
      } catch (error) { state.error = error.message; }
      await cdp.send('Runtime.enable', {}, sessionId);
      if (waitingForDebugger) await cdp.send('Runtime.runIfWaitingForDebugger', {}, sessionId);
    })().catch(childFailure.reject);
  };
  const onConsole = ({ args }, source) => {
    if (source !== session && !childSessions.has(source)) return;
    const message = args.map(arg => arg.value ?? arg.description).join(' ');
    if (/delegate|fallback|XNNPACK/i.test(message) && row.delegateMessages.length < 20 &&
      !row.delegateMessages.includes(message)) row.delegateMessages.push(message.slice(0, 1000));
  };
  cdp.events.on('Target.attachedToTarget', attach).on('Runtime.consoleAPICalled', onConsole);
  try {
    const { targetId } = await cdp.send('Target.createTarget', { browserContextId, url: 'about:blank' });
    ({ sessionId: session } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }));
    const send = (method, params) => cdp.send(method, params, session);
    await send('Emulation.setCPUThrottlingRate', { rate: config.rate });
    row.throttle.page = config.rate;
    await send('Target.setAutoAttach', autoAttach);
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Page.bringToFront');
    const { errorText } = await send('Page.navigate', { url: origin + '/' });
    if (errorText) throw new Error('Navigation failed: ' + errorText);
    const evaluate = async (expression, timeout) => {
      const { result, exceptionDetails } = await cdp.send('Runtime.evaluate',
        { expression, returnByValue: true, awaitPromise: true }, session, timeout);
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    };
    const deadline = Date.now() + 20000;
    while (true) {
      try { if (await evaluate('typeof RunTrial === "function"')) break; }
      catch (error) {
        if (!/Execution context was destroyed|Cannot find context/i.test(error.message)) throw error;
      }
      if (Date.now() >= deadline) throw new Error('Benchmark page did not load at ' + origin);
      await delay(50, undefined, { signal: shutdown.signal });
    }
    const measured = await Promise.race([childFailure.promise, evaluate('RunTrial(' + JSON.stringify(config) + ')', 180000)]);
    Object.assign(row, measured);
    if (!row.error && !row.throttle.workers.length) row.error = 'CDP did not attach to the renderer probe worker';
  } catch (error) { row.error = error.stack || String(error); }
  finally {
    cdp.events.off('Target.attachedToTarget', attach).off('Runtime.consoleAPICalled', onConsole);
    if (!shutdown.signal.aborted) await cdp.send('Target.disposeBrowserContext', { browserContextId }, undefined, 8000);
  }
  return row;
}

async function MotorDecisions() {
  const { outputFiles } = await build({ entryPoints: [join(root, 'apps/rehabtrainerhub/games/motor-cortex-rehab/engine.ts')],
    bundle: true, format: 'esm', write: false });
  const engine = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
  const rect = { width: 1280, height: 720 };
  const target = { x: 640, y: 360, radius: 60, holdTargetMs: 1500, level: 1 };
  const enemy = { number: 1, moving: false, defeatedUntil: 0, interruptedUntil: 0 };
  return samples => {
    const metrics = engine.CreateEmptyMetrics();
    let hand = { x: 0, y: 0, visible: false, lastSeenAt: 0 };
    return samples.map(({ landmarks, timestamp }) => {
      if (landmarks.length) {
        hand = { ...engine.GetHandCursorPoint(landmarks, rect.width, rect.height), visible: true, lastSeenAt: timestamp };
      }
      return engine.BuildLaserLiveState(timestamp, 60, rect, target, hand, metrics, enemy).laserActive;
    });
  };
}

function Compare(cpu, gpu, motorDecisions) {
  const pair = { rate: cpu.rate, placement: cpu.placement, load: cpu.load, input: cpu.input };
  if (cpu.error || gpu.error) return { ...pair, unavailable: 'See trial errors' };
  const left = cpu.samples;
  const right = gpu.samples;
  assert.equal(left.length, right.length, 'CPU and GPU traces have different lengths');
  const axes = ['x', 'y', 'z'];
  const points = Array.from({ length: 21 }, (_, index) => ({
    index, mean: { x: null, y: null, z: null }, max: { x: null, y: null, z: null },
  }));
  const leftMotor = motorDecisions(left);
  const rightMotor = motorDecisions(right);
  let presence = 0;
  let bothPresent = 0;
  let knownSides = 0;
  let matchingSides = 0;
  let matchingMotor = 0;
  const mismatches = [];
  for (const [index, a] of left.entries()) {
    const b = right[index];
    assert(a.timestamp === b.timestamp && a.fixture === b.fixture, 'CPU and GPU frame identity differs');
    const samePresence = Boolean(a.landmarks.length) === Boolean(b.landmarks.length);
    const sameMotor = leftMotor[index] === rightMotor[index];
    presence += Number(samePresence);
    matchingMotor += Number(sameMotor);
    const haveSides = Boolean(a.landmarks.length && b.landmarks.length && a.handedness && b.handedness);
    const sameSide = haveSides ? a.handedness === b.handedness : null;
    knownSides += Number(haveSides);
    matchingSides += Number(sameSide);
    if (!samePresence || sameSide === false || !sameMotor) {
      mismatches.push({ index, fixture: a.fixture, samePresence, sameSide, sameMotor });
    }
    if (!a.landmarks.length || !b.landmarks.length) continue;
    bothPresent++;
    for (const point of points) {
      for (const axis of axes) {
        const delta = Math.abs(a.landmarks[point.index][axis] - b.landmarks[point.index][axis]);
        point.mean[axis] = (point.mean[axis] ?? 0) + delta;
        point.max[axis] = Math.max(point.max[axis] ?? 0, delta);
      }
    }
  }
  const mean = {};
  const max = {};
  for (const axis of axes) {
    if (bothPresent) for (const point of points) point.mean[axis] /= bothPresent;
    mean[axis] = bothPresent ? points.reduce((sum, point) => sum + point.mean[axis], 0) / points.length : null;
    max[axis] = bothPresent ? Math.max(...points.map(point => point.max[axis])) : null;
  }
  const agreement = (matches, compared) => ({ matches, compared, rate: compared ? matches / compared : null });
  return { ...pair, bothPresent, presence: agreement(presence, left.length), handedness: agreement(matchingSides, knownSides),
    motorLaser: agreement(matchingMotor, left.length), mean, max, perLandmark: points, mismatches };
}

function Matrix() {
  const groups = [];
  for (const rate of rates) {
    for (const placement of ['main', 'worker']) {
      for (const load of ['none', 'webgl']) groups.push({ rate, placement, load, input: 'hands' });
      if (rate === rates[0]) groups.push({ rate, placement, load: 'none', input: 'no-hand' });
    }
  }
  return groups;
}

function Table(title, headers, rows) {
  const line = cells => '| ' + cells.map(value => String(value ?? 'N/A').replaceAll('|', '\\|').replaceAll('\n', ' ')).join(' | ') + ' |';
  console.log('\n## ' + title + '\n');
  console.log(line(headers));
  console.log(line(headers.map(() => '---')));
  for (const row of rows) console.log(line(row));
}

function Summarize(report) {
  const number = (value, digits = 1) => Number.isFinite(value) ? value.toFixed(digits) : null;
  const group = r => [r.rate, r.placement, r.load, r.input];
  const hdr = ['CPU ×', 'Placement', 'Game', 'Input'];
  const ratio = stat => stat?.compared ? stat.matches + '/' + stat.compared + ' (' + number(100 * stat.rate) + '%)' : null;
  const axes = values => values?.x == null ? null : [values.x, values.y, values.z].map(v => number(v, 6)).join(' / ');
  const renderer = info => info?.error || (info ? [info.unmaskedVendor || info.vendor, info.unmaskedRenderer || info.renderer].join(' / ') : null);
  const workers = row => row.throttle.workers.map(w => w.error || w.applied + '×').join(', ') || 'N/A';
  const gaps = stats => stats ? stats.over25Ms + '/' + stats.intervals : null;
  console.log('# Hand landmark inference\n');
  console.log(report.browser.product + ', ' + report.cpu + ', ' + (values.headed ? 'headed' : 'headless') +
    ', GL ' + values.gl + '. Fixed fixture frames, target 15 Hz.');
  Table('Inference and main-thread long tasks', [...hdr, 'Requested', 'Initialized', 'Fallback', 'Init ms', 'Hz / 15',
    'p50 ms', 'p95 ms', 'With landmarks / frames', 'Tasks', 'Total ms', 'Max ms', 'Status'], report.rows.map(r => [
    ...group(r), r.delegate + (r.delegate === 'GPU' && r.rate > 1 ? ' (GPU unthrottled)' : ''), r.initializedDelegate,
    r.fallback, number(r.initMs), number(r.hz), number(r.detectionMs?.p50), number(r.detectionMs?.p95),
    r.samples ? r.landmarkFrames + '/' + r.samples.length : null, r.longTasks?.count,
    number(r.longTasks?.totalMs), number(r.longTasks?.maxMs), r.error?.split('\n')[0] || 'ok',
  ]));
  Table('WebGL game rendering', [...hdr, 'Delegate', 'Baseline fps', 'Baseline >25 ms / intervals', 'Baseline longest ms',
    'Concurrent fps', 'Concurrent >25 ms / intervals', 'Concurrent longest ms'], report.rows.filter(r => r.load === 'webgl').map(r => [
    ...group(r), r.delegate, number(r.baseline?.fps), gaps(r.baseline), number(r.baseline?.longestMs),
    number(r.game?.fps), gaps(r.game), number(r.game?.longestMs),
  ]));
  Table('Renderer and CDP throttle', [...hdr, 'Delegate', 'Page GL vendor / renderer', 'Worker GL vendor / renderer',
    'Page CPU ×', 'Worker CPU setting'], report.rows.map(r => [
    ...group(r), r.delegate, renderer(r.mainGl), renderer(r.workerGl), r.throttle.page, workers(r),
  ]));
  Table('CPU and GPU agreement', [...hdr, 'Both present', 'Presence', 'Handedness', 'Motor laser',
    'Mean |Δ| x / y / z', 'Max |Δ| x / y / z', 'Status'], report.agreement.map(p => [
    ...group(p), p.bothPresent, ratio(p.presence), ratio(p.handedness), ratio(p.motorLaser), axes(p.mean), axes(p.max), p.unavailable || 'ok',
  ]));
  for (const note of report.notes) console.log('\n' + note);
  console.log('\nRaw trials and differences for all 21 landmark indices: .tmp/bench/hand-gpu.json');
}

async function Main() {
  const motorDecisions = await MotorDecisions();
  const origin = await Serve();
  const cdp = await Launch(origin);
  const groups = Matrix();
  const report = { complete: false, plannedRows: groups.length * 2, timestamp: new Date().toISOString(), node: process.version, cpu: cpus()[0]?.model,
    browser: await cdp.send('Browser.getVersion'), headed: values.headed, gl: values.gl, quick: values.quick, rates,
    suiteTimeoutMs, fixtureSha256: handCameraFixtures, detectionIntervalMs: 66, targetHz: 15, rows: [], agreement: [],
    notes: [
      'Each trial uses a fresh browser context. Hand fixtures replay at 720x720 in identical blocks with identical VIDEO timestamps. The blank-only controls run at the first requested rate.',
      'Init spans task creation through the first returned inference. Subsequent latency includes ImageBitmap creation, inference and worker transfers. Hz uses the time between first and last measured completions. One frame is in flight at a time.',
      'Steady-state long tasks use the page PerformanceObserver, with durations clipped to the sampling window. Render metrics use main-thread rAF intervals with 2,000 textured sprites at 1280x720. Baseline and concurrent windows have different durations.',
      'CDP CPU slowdown does not throttle the GPU. Worker target rejections are recorded in the throttle table. Debug renderer information can be masked. SwiftShader runs GL in software.',
      'Initialized is the explicit delegate accepted by createFromOptions. The harness never retries with another delegate. The SDK has no public per-operator backend query; available native delegate log messages are in JSON.',
      'Coordinate differences use both-present frames. Handedness needs two labels. Motor laser replays the exported palm cursor and BuildLaserLiveState with an active enemy and the default firing line. It measures the firing decision.',
      'Gesture Battler classification unavailable: ExtractHandFeatures and ClassifyGesture are private to GestureBattlerGame.tsx and require calibration profiles. Fixture names identify poses. Gesture holds and game outcomes require separate verification.',
    ] };
  await mkdir(outputDir, { recursive: true });
  const pendingFile = join(outputDir, 'hand-gpu.' + process.pid + '.tmp');
  resources.defer(() => rm(pendingFile, { force: true }));
  const save = async () => {
    await writeFile(pendingFile, JSON.stringify(report, null, 2) + '\n', { signal: shutdown.signal });
    await rename(pendingFile, join(outputDir, 'hand-gpu.json'));
  };
  for (const [index, params] of groups.entries()) {
    const pair = {};
    for (const delegate of index % 2 ? ['GPU', 'CPU'] : ['CPU', 'GPU']) {
      shutdown.signal.throwIfAborted();
      const config = { ...params, delegate, names: params.input === 'hands' ? Object.keys(handCameraFixtures) : ['no-hand'],
        framesPerFixture: values.quick ? 4 : 20, baselineMs: values.quick ? 1000 : 3000 };
      console.error('Running', params.rate + 'x', params.placement, delegate, params.load, params.input);
      const row = await WithPage(cdp, origin, config);
      if (row.error) console.error(row.error);
      report.rows.push(row);
      pair[delegate] = row;
      if (pair.CPU && pair.GPU) report.agreement.push(Compare(pair.CPU, pair.GPU, motorDecisions));
      report.complete = report.rows.length === report.plannedRows;
      await save();
    }
  }
  Summarize(report);
  if (report.rows.some(row => row.error)) process.exitCode = 1;
}

for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) {
  process.on(signal, () => void StopBenchmark(signal, code));
}
const watchdog = setTimeout(() => void StopBenchmark('Hand GPU suite timed out after ' + suiteTimeoutMs + ' ms', 1), suiteTimeoutMs);
try { await Main(); }
catch (error) { if (!shutdown.signal.aborted) { console.error(error); process.exitCode = 1; } }
finally {
  try { await CloseResources(); }
  finally { clearTimeout(watchdog); }
}
