import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { access, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { cpus, tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { crc32, gzipSync } from 'node:zlib';
import { LoadGestureCameraFixtures } from '../gesture-camera-fixtures.mjs';
import { ContentTypeForPath } from '../../apps/usergamerunner/functions/_lib/release.js';

const root = resolve(import.meta.dirname, '../..');
const hubRoot = resolve(process.env.HUB_OUTPUT_ROOT || join(root, 'apps/rehabtrainerhub/out'));
const runnerRoot = resolve(process.env.RUNNER_OUTPUT_ROOT || join(root, 'apps/usergamerunner/dist'));
const outputPath = join(root, '.tmp/bench/browser-layers.json');
const { values } = parseArgs({ options: {
  suite: { type: 'string', default: 'all' }, quick: { type: 'boolean', default: false },
  rates: { type: 'string', default: '1,4,6' },
  'hand-input': { type: 'string', default: 'both' },
  'hand-delegate': { type: 'string', default: 'CPU' },
  'suite-timeout-ms': { type: 'string', default: '600000' },
} });
assert(['a', 'b', 'c', 'all'].includes(values.suite), '--suite must be a, b, c, or all');
const handVersions = values['hand-input'] === 'both' ? ['1.0.0', '1.1.0'] : [values['hand-input']];
assert(handVersions.every(version => ['1.0.0', '1.1.0'].includes(version)), '--hand-input must be 1.0.0, 1.1.0, or both');
const handDelegate = values['hand-delegate'].toUpperCase();
assert(['CPU', 'GPU'].includes(handDelegate), '--hand-delegate must be CPU or GPU');
const suiteTimeoutMs = Number(values['suite-timeout-ms']);
assert(Number.isInteger(suiteTimeoutMs) && suiteTimeoutMs > 0 && suiteTimeoutMs <= 2147483647,
  '--suite-timeout-ms must be a positive integer within the Node timer range');
const rates = [...new Set(values.rates.split(',').map(Number))];
assert(rates.every(rate => Number.isFinite(rate) && rate >= 1), '--rates must contain CPU rates >= 1');
const suites = values.suite === 'all' ? ['a', 'b', 'c'] : [values.suite];
const options = { repetitions: values.quick ? 8 : 80, streamMs: values.quick ? 1500 : 8000,
  trackingMs: values.quick ? 2000 : 10000, targetHz: 15 };
const shutdown = new AbortController();
const cleanups = new Set();
for (const [signal, exitCode] of [['SIGINT', 130], ['SIGTERM', 143]]) {
  process.on(signal, () => StopBenchmark(new Error(signal), exitCode));
}

function ResourceScope() {
  shutdown.signal.throwIfAborted();
  const stack = new AsyncDisposableStack();
  let closing;
  // A signal during normal disposal must wait for that same cleanup to finish.
  const close = () => closing ??= stack.disposeAsync().finally(() => cleanups.delete(close));
  cleanups.add(close);
  return { defer: callback => stack.defer(callback), [Symbol.asyncDispose]: close };
}

async function StopBenchmark(reason, exitCode) {
  if (shutdown.signal.aborted) return;
  process.exitCode = exitCode;
  const deadline = setTimeout(() => {
    console.error('Benchmark cleanup exceeded 5000 ms. Exiting.');
    process.exit(exitCode);
  }, 5000);
  console.error(reason.message);
  shutdown.abort(reason);
  try {
    const results = await Promise.allSettled([...cleanups].map(close => close()));
    for (const result of results) if (result.status === 'rejected') console.error(result.reason);
  } finally {
    clearTimeout(deadline);
    process.exit(exitCode);
  }
}

async function UntilShutdown(promise) {
  const interrupted = Promise.withResolvers();
  const abort = () => interrupted.reject(shutdown.signal.reason);
  if (shutdown.signal.aborted) abort();
  else shutdown.signal.addEventListener('abort', abort, { once: true });
  try { return await Promise.race([promise, interrupted.promise]); }
  finally { shutdown.signal.removeEventListener('abort', abort); }
}

function Invocation(fn, ...args) {
  return '(' + fn.toString() + ')(' + args.map(arg => JSON.stringify(arg)).join(',') + ')';
}

function Html(script = '') {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Browser benchmark</title></head>' +
    '<body>' + script + '</body></html>';
}

function StaticPaths(directory, pathname) {
  const file = resolve(directory, '.' + decodeURIComponent(pathname));
  assert(file === directory || file.startsWith(directory + sep), 'Invalid static path');
  return [file, file + '.html', join(file, 'index.html')];
}

async function StaticFile(directory, pathname) {
  for (const file of StaticPaths(directory, pathname)) {
    try { return { file, bytes: await readFile(file, { signal: shutdown.signal }) }; } catch (error) {
      if (!['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) throw error;
    }
  }
  return null;
}

function PngFixture() {
  // A valid ancillary text chunk pads a 1x1 PNG to exactly 1 MiB without timing image encoding.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGP4/x8AAwAB//wl3FEAAAAASUVORK5CYII=', 'base64');
  const chunk = Buffer.alloc(1024 ** 2 - png.length, 0x61);
  chunk.writeUInt32BE(chunk.length - 12);
  chunk.write('tEXtpad\0', 4, 'latin1');
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  return Buffer.concat([png.subarray(0, -12), chunk, png.subarray(-12)]);
}

async function Serve(resources, directory, host, fixture) {
  const server = createServer(async (request, response) => {
    try {
      if (!['GET', 'HEAD'].includes(request.method) || !request.url.startsWith('/')) {
        response.writeHead(403).end();
        return;
      }
      const { pathname } = new URL(request.url, 'http://localhost');
      const test = fixture(pathname);
      const asset = test || await StaticFile(directory, pathname);
      if (!asset) { response.writeHead(404).end(); return; }
      const headers = { 'Content-Type': asset.type || ContentTypeForPath(asset.file),
        'Content-Length': Buffer.byteLength(asset.bytes), 'Cache-Control': 'no-store', 'X-DNS-Prefetch-Control': 'off' };
      if (pathname.startsWith('/input/')) Object.assign(headers, { 'Access-Control-Allow-Origin': '*',
        'Cross-Origin-Resource-Policy': 'cross-origin', 'Cache-Control': 'public, max-age=31536000, immutable',
        'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow, noarchive' });
      if (!test && directory === hubRoot) {
        headers['Content-Security-Policy'] = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; form-action 'self'";
      }
      response.writeHead(200, headers).end(request.method === 'HEAD' ? undefined : asset.bytes);
    } catch (error) { response.writeHead(500).end(String(error)); }
  });
  resources.defer(() => new Promise(accept => { server.close(accept); server.closeAllConnections(); }));
  server.listen({ port: 0, host: '127.0.0.1', signal: shutdown.signal });
  await once(server, 'listening', { signal: shutdown.signal });
  return 'http://' + host + ':' + server.address().port;
}

async function Connect(socketUrl) {
  const socket = new WebSocket(socketUrl);
  try { await once(socket, 'open', { signal: AbortSignal.any([shutdown.signal, AbortSignal.timeout(10000)]) }); }
  catch (error) { socket.close(); throw error; }
  const events = new EventEmitter();
  const pending = new Map();
  let sequence = 0;
  socket.addEventListener('message', event => {
    const { id, result, error, method, params, sessionId } = JSON.parse(event.data);
    if (!id) { events.emit(method, params, sessionId); return; }
    const call = pending.get(id);
    if (!call) return;
    if (error) call.reject(new Error(call.method + ': ' + error.message));
    else call.resolve(result);
  });
  socket.addEventListener('close', () => {
    for (const call of pending.values()) call.reject(new Error('Brave closed during ' + call.method));
    events.emit('disconnect');
  });
  const send = async (method, params = {}, sessionId) => {
    shutdown.signal.throwIfAborted();
    assert.equal(socket.readyState, WebSocket.OPEN, 'Brave debugger disconnected');
    const id = ++sequence;
    const call = Promise.withResolvers();
    pending.set(id, { ...call, method });
    const timer = setTimeout(() => call.reject(new Error('CDP timed out: ' + method)), 180000);
    try {
      socket.send(JSON.stringify({ id, method, params, sessionId }));
      return await UntilShutdown(call.promise);
    } finally { clearTimeout(timer); pending.delete(id); }
  };
  return { send, events, close: () => socket.close() };
}

async function Launch(resources, mode, hubOrigin, handImage) {
  const creatingProfile = mkdtemp(join(tmpdir(), 'brave-browser-layers-'));
  resources.defer(() => creatingProfile.then(path => rm(path, { recursive: true, force: true, maxRetries: 5 }), () => {}));
  const profile = await UntilShutdown(creatingProfile);
  const cameraFlags = [];
  if (handImage) {
    const { default: sharp } = await import('sharp');
    const frame = await sharp(handImage).resize(960, 720, { fit: 'contain', background: 'white' }).jpeg().toBuffer();
    const cameraFile = join(profile, 'pointing_up.mjpeg');
    await writeFile(cameraFile, Buffer.concat([frame, frame]));
    cameraFlags.push('--use-file-for-fake-video-capture=' + cameraFile);
  }
  const executable = process.env.BRAVE_BIN || '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
  const child = spawn(executable, ['--headless=new', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--disable-background-networking', '--disable-component-update', '--disable-extensions', '--disable-sync',
    // The local server rejects proxy requests. Even browser background traffic stays on loopback.
    '--proxy-server=' + hubOrigin, '--proxy-bypass-list=localhost;127.0.0.1',
    '--host-resolver-rules=EXCLUDE 127.0.0.1, MAP localhost 127.0.0.1, MAP * ~NOTFOUND',
    '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...cameraFlags, '--autoplay-policy=no-user-gesture-required',
    ...(mode === 'same-process' ? ['--disable-site-isolation-trials', '--disable-features=IsolateOrigins,site-per-process'] : []),
    '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', data => { stderr = (stderr + data).slice(-3000); });
  let spawnError;
  // A wrapper can exit while a LaunchServices helper still holds its stderr pipe.
  const exited = new Promise(accept => {
    child.once('exit', () => accept(true));
    child.on('error', error => {
      spawnError = error;
      if (!child.pid) accept(true);
    });
  });
  resources.defer(async () => {
    try {
      for (const [signal, graceMs] of [['SIGTERM', 2000], ['SIGKILL', 1000]]) {
        child.kill(signal);
        if (await Promise.race([exited, delay(graceMs, false, { ref: false })])) return;
      }
      throw new Error('Brave launcher did not exit after SIGKILL');
    } finally { child.stderr.destroy(); child.unref(); }
  });
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    shutdown.signal.throwIfAborted();
    if (spawnError) throw spawnError;
    if (child.exitCode !== null || child.signalCode) throw new Error('Brave exited: ' + (child.signalCode || child.exitCode) + ' ' + stderr);
    let portFile;
    try { portFile = await readFile(join(profile, 'DevToolsActivePort'), { encoding: 'utf8', signal: shutdown.signal }); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const [port, path] = (portFile || '').trim().split('\n');
    if (port && path) {
      const cdp = await Connect('ws://127.0.0.1:' + port + path);
      resources.defer(cdp.close);
      return cdp;
    }
    await delay(75, undefined, { signal: shutdown.signal });
  }
  throw new Error('Timed out waiting for DevToolsActivePort. ' + stderr);
}

async function WithPage(cdp, rate, run, { tracking = false } = {}) {
  const { browserContextId } = await cdp.send('Target.createBrowserContext', { disposeOnDetach: true });
  const children = new Map();
  const failure = Promise.withResolvers();
  // A child can fail configuration while its parent is still waiting for navigation.
  failure.promise.catch(() => {});
  const autoAttach = { autoAttach: true, waitForDebuggerOnStart: true, flatten: true,
    filter: [{ type: 'iframe' }, { exclude: true }] };
  let sessionId;
  const attach = ({ sessionId: childId, targetInfo, waitingForDebugger }, parentId) => {
    if (targetInfo.type !== 'iframe' || (parentId !== sessionId && !children.has(parentId))) return;
    children.set(childId, targetInfo.targetId);
    (async () => {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate }, childId);
      await cdp.send('Target.setAutoAttach', autoAttach, childId);
      if (waitingForDebugger) await cdp.send('Runtime.runIfWaitingForDebugger', {}, childId);
    })().catch(failure.reject);
  };
  const detach = ({ sessionId: childId }) => children.delete(childId);
  cdp.events.on('Target.attachedToTarget', attach).on('Target.detachedFromTarget', detach);
  try {
    const { targetId } = await cdp.send('Target.createTarget', { browserContextId, url: 'about:blank' });
    ({ sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }));
    const send = (method, params) => cdp.send(method, params, sessionId);
    await send('Emulation.setCPUThrottlingRate', { rate });
    if (!tracking) await send('Target.setAutoAttach', autoAttach);
    await send('Page.enable');
    await send('Page.setLifecycleEventsEnabled', { enabled: true });
    if (!tracking) {
      await send('Network.enable');
      await send('Network.setCacheDisabled', { cacheDisabled: true });
      await send('Network.setBypassServiceWorker', { bypass: true });
    }
    const evaluate = async expression => {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    };
    const navigate = async url => {
      const loaded = Promise.withResolvers();
      const seen = new Set();
      let expected;
      const onLoad = ({ name, loaderId }, source) => {
        if (source !== sessionId || name !== 'load') return;
        seen.add(loaderId);
        if (loaderId === expected) loaded.resolve();
      };
      const onClose = () => loaded.reject(new Error('Brave disconnected while loading ' + url));
      const timer = setTimeout(() => loaded.reject(new Error('Load timed out: ' + url)), 180000);
      cdp.events.on('Page.lifecycleEvent', onLoad).once('disconnect', onClose);
      try {
        await UntilShutdown(Promise.all([loaded.promise, send('Page.navigate', { url }).then(({ loaderId, errorText }) => {
          if (errorText) throw new Error(url + ': ' + errorText);
          expected = loaderId;
          if (seen.has(loaderId)) loaded.resolve();
        })]));
      } finally {
        clearTimeout(timer);
        cdp.events.off('Page.lifecycleEvent', onLoad).off('disconnect', onClose);
      }
    };
    return await Promise.race([failure.promise, run({ send, evaluate, navigate, sessionId, children })]);
  } finally {
    cdp.events.off('Target.attachedToTarget', attach).off('Target.detachedFromTarget', detach);
    if (!shutdown.signal.aborted) await cdp.send('Target.disposeBrowserContext', { browserContextId });
  }
}

function FrameCounter(draw) {
  let previous;
  let intervals = 0;
  let dropped = 0;
  let longestMs = null;
  let handle;
  const tick = time => {
    if (previous !== undefined) {
      const gap = time - previous;
      intervals++;
      dropped += Number(gap > 25);
      longestMs = Math.max(longestMs || 0, gap);
    }
    previous = time;
    draw?.(time);
    handle = requestAnimationFrame(tick);
  };
  handle = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(handle); return { intervals, dropped, longestMs }; };
}

function GamePage(parentOrigin) {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const context = canvas.getContext('2d');
  const draw = time => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillRect(Math.floor(time / 10) % canvas.width, 20, 10, 10);
  };
  window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== parentOrigin || event.data?.schema !== 'trainerhub.game/v1'
      || event.data.type !== 'init' || !event.ports[0]) return;
    const port = event.ports[0];
    let finishFrames;
    let latencies;
    let arrivals;
    port.onmessage = ({ data }) => {
      const received = performance.timeOrigin + performance.now();
      switch (data.op) {
        case 'ping':
          port.postMessage(data);
          break;
        case 'begin':
          latencies = [];
          arrivals = [];
          finishFrames = FrameCounter(draw);
          port.postMessage('ready');
          break;
        case 'frame':
          latencies.push(received - data.sent);
          arrivals.push(received);
          break;
        case 'end':
          port.postMessage({ latencies, arrivals, render: finishFrames() });
          break;
      }
    };
    port.postMessage({ schema: event.data.schema, type: 'ready', sessionNonce: event.data.sessionNonce });
  }, { once: true });
}

function Distribution(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const at = fraction => sorted[Math.ceil(sorted.length * fraction) - 1] ?? null;
  return { n: sorted.length, p50: at(0.5), p95: at(0.95), p99: at(0.99) };
}

async function MessageTrial(runnerOrigin, config) {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.src = runnerOrigin + '/__bench/game';
  const loaded = new Promise(accept => { frame.onload = accept; });
  document.body.append(frame);
  await loaded;
  const channel = new MessageChannel();
  const port = channel.port1;
  const reply = () => new Promise(accept => { port.onmessage = event => accept(event.data); });
  const exchange = message => {
    const next = reply();
    port.postMessage(message);
    return next;
  };
  const clock = () => performance.timeOrigin + performance.now();
  const nonce = crypto.randomUUID();
  const init = { schema: 'trainerhub.game/v1', type: 'init', gameId: 'bench', version: '1.0.0', sessionNonce: nonce, language: 'en' };
  const ready = reply();
  port.start();
  const sent = clock();
  frame.contentWindow.postMessage(init, '*', [channel.port2]);
  const first = await ready;
  const handshakeMs = clock() - sent;
  if (first.sessionNonce !== nonce || first.type !== 'ready') throw new Error('Invalid port handshake');
  const points = count => Array.from({ length: count }, (_, i) => ({ x: i / count, y: 1 - i / count, z: i / 100 }));
  const input = { schema: 'trainerhub.input/v1', sessionNonce: nonce, sequence: 0, type: 'frame' };
  const hand = { ...input, payload: { timestamp: 0, landmarks: points(21) } };
  const pose = { ...input, payload: { timestamp: 0, videoWidth: 960, videoHeight: 720,
    hands: [points(21), points(21)], pose: points(4) } };
  const result = { type: 'result', rounds: Array.from({ length: 4000 }, (_, i) =>
    Object.fromEntries(Array.from({ length: 8 }, (_, j) => ['metric' + (j + 1), i * 8 + j]))) };
  const png = await (await fetch('/__bench/image.png')).blob();
  const rtt = [];
  for (const [name, payload] of Object.entries({ lifecycle: {}, hand, pose, result, png })) {
    const bytes = payload instanceof Blob ? payload.size : new TextEncoder().encode(JSON.stringify(payload)).length;
    const samples = [];
    for (let i = 0; i < config.repetitions; i++) {
      const start = clock();
      await exchange({ op: 'ping', payload });
      samples.push(clock() - start);
    }
    rtt.push({ name, bytes, ms: Distribution(samples) });
  }
  const streams = [];
  const period = 1000 / config.targetHz;
  for (const busyMs of [0, 15, 40, 80]) {
    await exchange({ op: 'begin' });
    const start = performance.now();
    let due = start;
    let count = 0;
    while (performance.now() - start < config.streamMs) {
      // Inference occupies the Hub thread before each input post. Missed 15 Hz slots are never queued.
      const busyUntil = performance.now() + busyMs;
      while (performance.now() < busyUntil) {}
      hand.sequence = count++;
      hand.payload.timestamp = performance.now();
      port.postMessage({ op: 'frame', payload: hand, sent: clock() });
      due = Math.max(due + period, performance.now());
      await new Promise(accept => setTimeout(accept, Math.max(0, due - performance.now())));
    }
    const elapsedMs = performance.now() - start;
    const { latencies, arrivals, render } = await exchange({ op: 'end' });
    if (arrivals.length !== count || !render.intervals) throw new Error('Incomplete iframe stream or rAF sample');
    const jitter = arrivals.slice(1).map((time, i) => Math.abs(time - arrivals[i] - period));
    streams.push({ busyMs, elapsedMs, sent: count, hz: count * 1000 / elapsedMs,
      latencyMs: Distribution(latencies), absoluteJitterMs: Distribution(jitter), render });
  }
  port.close();
  return { handshakeMs, rtt, streams };
}

async function StartTracking(camera, preferredDelegate) {
  const devices = navigator.mediaDevices;
  const nativeMedia = devices.getUserMedia;
  const nativeFrame = window.requestAnimationFrame;
  const state = { frames: 0, landmarkFrames: 0, frameTimes: [], callbackMs: new Map(), error: null };
  window.tracking = state;
  if (camera === '640x480') {
    devices.getUserMedia = constraints => nativeMedia.call(devices, { ...constraints, video: {
      ...constraints.video, width: { exact: 640 }, height: { exact: 480 } } });
  }
  window.requestAnimationFrame = callback => nativeFrame.call(window, time => {
    const begin = performance.now();
    try { return callback(time); }
    finally { state.callbackMs.set(time, performance.now() - begin); }
  });
  try { state.controller = window.TrainerHubHandTracking.CreateController({ preferredDelegate }); }
  finally { devices.getUserMedia = nativeMedia; window.requestAnimationFrame = nativeFrame; }
  const first = Promise.withResolvers();
  const started = performance.now();
  const timer = setTimeout(() => first.reject(new Error('No hand frame within 90 s')), 90000);
  try {
    state.controller.Start(frame => {
      state.frames++;
      state.frameTimes.push(frame.timestamp);
      if (frame.landmarks.length) state.landmarkFrames++;
      if (state.frames === 1) first.resolve(performance.now() - started);
    }, reason => {
      state.error = reason;
      first.reject(new Error('Hand controller: ' + reason));
    }, 'any').catch(first.reject);
    return await first.promise;
  } finally { clearTimeout(timer); }
}

async function SampleTracking(duration) {
  const state = window.tracking;
  const tasks = [];
  const observer = new PerformanceObserver(list => tasks.push(...list.getEntries()));
  observer.observe({ type: 'longtask' });
  const begin = performance.now();
  const framesAtStart = state.frames;
  const landmarksAtStart = state.landmarkFrames;
  state.frameTimes.length = 0;
  state.callbackMs.clear();
  const finishFrames = FrameCounter();
  await new Promise(accept => setTimeout(accept, duration));
  const elapsedMs = performance.now() - begin;
  const render = finishFrames();
  tasks.push(...observer.takeRecords());
  observer.disconnect();
  if (state.error) throw new Error('Hand controller: ' + state.error);
  const frames = state.frames - framesAtStart;
  if (!frames || !render.intervals) throw new Error('No steady-state tracking or rAF intervals');
  const durations = tasks.filter(task => task.startTime >= begin).map(task => task.duration);
  const { width, height, frameRate } = document.querySelector('video').srcObject.getVideoTracks()[0].getSettings();
  return { actualCamera: { width, height, frameRate }, elapsedMs, frames, landmarkFrames: state.landmarkFrames - landmarksAtStart,
    hz: frames * 1000 / elapsedMs, render, detectionCallbackMs: Distribution(state.frameTimes.map(time => state.callbackMs.get(time)).filter(Number.isFinite)),
    longTasks: { count: durations.length, totalMs: durations.reduce((sum, ms) => sum + ms, 0), maxMs: Math.max(0, ...durations) } };
}

async function Durations(page) {
  const { metrics } = await page.send('Performance.getMetrics');
  const metric = name => {
    const entry = metrics.find(item => item.name === name);
    assert(entry, 'Missing CDP metric ' + name);
    return entry.value * 1000;
  };
  return { script: metric('ScriptDuration'), task: metric('TaskDuration') };
}

async function ObserveHandWorkers(cdp, page, resources) {
  const workers = new Map();
  const log = { attached: 0, errors: [] };
  const on = (method, listener) => {
    cdp.events.on(method, listener);
    resources.defer(() => cdp.events.off(method, listener));
  };
  const record = (session, message) => {
    log.errors.push({ target: workers.get(session) ?? 'page', message: message.slice(0, 1000) });
    if (log.errors.length > 20) log.errors.shift();
  };
  on('Target.attachedToTarget', ({ sessionId, targetInfo, waitingForDebugger }, parent) => {
    if (parent !== page.sessionId || targetInfo.type !== 'worker') return;
    workers.set(sessionId, targetInfo.url || targetInfo.targetId);
    log.attached++;
    const send = method => cdp.send(method, {}, sessionId).catch(error => record(sessionId, error.message));
    if (waitingForDebugger) send('Runtime.runIfWaitingForDebugger');
    send('Runtime.enable');
    send('Log.enable');
  });
  on('Runtime.consoleAPICalled', ({ type, args }, session) => {
    if (workers.has(session) && ['warning', 'error', 'assert'].includes(type)) {
      record(session, type + ': ' + args.map(arg => arg.description ?? arg.value ?? arg.type).join(' '));
    }
  });
  on('Runtime.exceptionThrown', ({ exceptionDetails }, session) => {
    if (workers.has(session)) record(session, exceptionDetails.exception?.description || exceptionDetails.text);
  });
  on('Log.entryAdded', ({ entry }, session) => {
    if ((workers.has(session) || session === page.sessionId) && ['warning', 'error'].includes(entry.level)) {
      record(session, [entry.level, entry.url, entry.text].filter(Boolean).join(' '));
    }
  });
  await page.send('Log.enable');
  await page.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true,
    filter: [{ type: 'worker' }, { exclude: true }] });
  return log;
}

async function TrackingTrial(cdp, page, runnerOrigin, camera, handInput, preferredDelegate) {
  await using listeners = ResourceScope();
  const workerLog = await ObserveHandWorkers(cdp, page, listeners);
  let trialError;
  try {
    await page.navigate(runnerOrigin + '/__bench/tracking/' + handInput);
    await page.send('Performance.enable');
    const firstFrameMs = await page.evaluate(Invocation(StartTracking, camera, preferredDelegate));
    const before = await Durations(page);
    const sample = await page.evaluate(Invocation(SampleTracking, options.trackingMs));
    const after = await Durations(page);
    const diagnostics = handInput === '1.0.0' ? { execution: 'main', delegate: 'CPU', renderer: null }
      : await page.evaluate('window.tracking.controller.GetDiagnostics()');
    const softwareGl = diagnostics.renderer ? /swiftshader|llvmpipe|softpipe|software|WARP/i.test(diagnostics.renderer) : null;
    return { ...diagnostics, softwareGl, firstFrameMs, ...sample, scriptMs: after.script - before.script, taskMs: after.task - before.task };
  } catch (error) {
    const diagnostics = await page.evaluate(`({
      controller: window.tracking?.controller?.GetDiagnostics?.() ?? null,
      animationCallbacks: window.tracking?.callbackMs.size,
      frames: window.tracking?.frames,
      videoReadyState: document.querySelector('video')?.readyState,
      videoTime: document.querySelector('video')?.currentTime
    })`).catch(error => ({ unavailable: error.message }));
    trialError = new Error(error.message + '\nDiagnostics ' + JSON.stringify(diagnostics) +
      '\nWorker log ' + JSON.stringify(workerLog), { cause: error });
    throw trialError;
  } finally {
    await page.evaluate('window.tracking?.controller?.Stop()').catch(error => {
      if (!trialError) throw error;
      trialError.message += '\nController cleanup: ' + error.message;
    });
  }
}

function ObserveLoad() {
  const entries = [];
  const observers = ['largest-contentful-paint', 'longtask'].map(type => {
    const observer = new PerformanceObserver(list => entries.push(...list.getEntries()));
    observer.observe({ type, buffered: true });
    return observer;
  });
  window.finishLoad = () => {
    for (const observer of observers) { entries.push(...observer.takeRecords()); observer.disconnect(); }
    const nav = performance.getEntriesByType('navigation')[0];
    const lcp = entries.filter(entry => entry.entryType === 'largest-contentful-paint').at(-1);
    return { fcpMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
      lcpMs: lcp?.startTime ?? null, dclMs: nav.domContentLoadedEventEnd, loadMs: nav.loadEventEnd,
      observedMs: performance.now(), blockingMs: entries.filter(entry => entry.entryType === 'longtask')
        .reduce((sum, entry) => sum + Math.max(0, entry.duration - 50), 0) };
  };
}

async function LoadTrial(cdp, page, hubOrigin, rate) {
  const requests = new Map();
  const listeners = [];
  let active = 0;
  let changed = performance.now();
  const on = (method, handler) => {
    const listener = (params, session) => { if (session === page.sessionId) handler(params); };
    cdp.events.on(method, listener);
    listeners.push(() => cdp.events.off(method, listener));
  };
  on('Network.requestWillBeSent', ({ requestId, request, type }) => {
    if (new URL(request.url).origin !== hubOrigin) return;
    if (!requests.has(requestId)) active++;
    requests.set(requestId, { url: request.url, type });
    changed = performance.now();
  });
  on('Network.responseReceived', ({ requestId, type, response }) => {
    const entry = requests.get(requestId);
    if (entry) Object.assign(entry, { type, status: response.status, mimeType: response.mimeType });
  });
  const finish = (requestId, result) => {
    const entry = requests.get(requestId);
    if (!entry) return;
    Object.assign(entry, result);
    active--;
    changed = performance.now();
  };
  on('Network.loadingFinished', ({ requestId, encodedDataLength }) => finish(requestId, { encodedDataLength }));
  on('Network.loadingFailed', ({ requestId, errorText }) => finish(requestId, { errorText }));
  const network = rate === 4 ? { latency: 400, downloadThroughput: 50000, uploadThroughput: 50000 } : null;
  try {
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: Invocation(ObserveLoad) });
    if (network) await page.send('Network.emulateNetworkConditions', { offline: false, ...network });
    await page.navigate(hubOrigin + '/');
    // Lazy chunks and the final paint can arrive after load. Use the same quiet window for both profiles.
    const loaded = performance.now();
    while (active || performance.now() - Math.max(loaded, changed) < 1500) {
      shutdown.signal.throwIfAborted();
      if (performance.now() - loaded > 180000) throw new Error('Hub network did not settle within 180 s of load');
      await delay(100, undefined, { signal: shutdown.signal });
    }
    const timing = await page.evaluate('window.finishLoad()');
    const transfers = [...requests.values()];
    assert(transfers.some(item => item.type === 'Document' && item.status === 200), 'Hub document did not return HTTP 200');
    const bytes = list => list.reduce((sum, item) => sum + (item.encodedDataLength ?? 0), 0);
    const js = transfers.filter(item => item.encodedDataLength !== undefined && item.status === 200 &&
      (item.mimeType?.includes('javascript') || item.type === 'Script'));
    let jsGzipBytes = 0;
    for (const item of js) {
      const asset = await StaticFile(hubRoot, new URL(item.url).pathname);
      assert(asset, 'Missing local JS body: ' + item.url);
      jsGzipBytes += gzipSync(asset.bytes).length;
    }
    return { ...timing, network, requests: transfers.length, transferredBytes: bytes(transfers), jsBytes: bytes(js),
      jsGzipBytes, failedRequests: transfers.filter(item => item.errorText || item.status >= 400).length, transfers };
  } finally { for (const off of listeners) off(); }
}

function Table(title, columns, rows) {
  if (!rows.length) return;
  const format = x => {
    if (x === null || x === undefined) return 'N/A';
    if (typeof x === 'number' && !Number.isInteger(x)) return x.toFixed(2);
    return String(x).replaceAll('|', '\\|').replaceAll('\n', ' ');
  };
  const line = cells => '| ' + cells.map(format).join(' | ') + ' |';
  console.log('\n### ' + title + '\n\n' + [line(columns), line(columns.map(() => '---')), ...rows.map(line)].join('\n'));
}

function Summarize(report) {
  console.log('# Brave browser layers\n\n' + report.cpu + ' · ' + report.browser + ' · ' +
    (values.quick ? 'quick' : 'full') + ' · times in ms');
  Table('A1. Port handshake', ['Requested', 'Observed', 'CPU ×', 'First reply ms'],
    report.a.map(r => [r.mode, r.observed, r.rate, r.handshakeMs]));
  Table('A2. Echo round trip', ['Requested', 'Observed', 'CPU ×', 'Payload', 'Bytes', 'Samples', 'p50', 'p95', 'p99'],
    report.a.flatMap(r => r.rtt.map(p => [r.mode, r.observed, r.rate, p.name, p.bytes, p.ms.n, p.ms.p50, p.ms.p95, p.ms.p99])));
  Table('A3. 15 Hz input stream', ['Requested', 'Observed', 'CPU ×', 'Busy ms/input', 'Inputs', 'Hz', 'One-way p50', 'p95', 'p99',
    'Jitter p50', 'p95', 'p99', 'rAF gaps >25 ms', 'rAF gaps', 'Longest ms'], report.a.flatMap(r => r.streams.map(s =>
    [r.mode, r.observed, r.rate, s.busyMs, s.sent, s.hz, s.latencyMs.p50, s.latencyMs.p95, s.latencyMs.p99,
      s.absoluteJitterMs.p50, s.absoluteJitterMs.p95, s.absoluteJitterMs.p99, s.render.dropped, s.render.intervals, s.render.longestMs])));
  Table('B. MediaPipe hand input, pointing_up camera fixture', ['Input', 'Execution', 'Requested delegate', 'Active delegate', 'Worker WebGL renderer', 'Software GL detected', 'Page CPU ×', 'Camera request', 'Actual', 'First frame ms', 'Hz / target 15',
    'Frames', 'With landmarks', 'Callback p50', 'p95', 'Long tasks', 'Total ms', 'Max ms', 'Script ms', 'Task ms',
    'rAF gaps >25 ms', 'rAF gaps', 'Longest ms'], report.b.map(r => [r.handInput, r.execution, r.preferredDelegate, r.delegate, r.renderer, r.softwareGl, r.rate, r.camera, r.actualCamera.width + 'x' + r.actualCamera.height,
    r.firstFrameMs, r.hz, r.frames, r.landmarkFrames, r.detectionCallbackMs.p50, r.detectionCallbackMs.p95,
    r.longTasks.count, r.longTasks.totalMs, r.longTasks.maxMs, r.scriptMs, r.taskMs, r.render.dropped, r.render.intervals, r.render.longestMs]));
  Table('C. Local Hub home page, cold cache', ['CPU ×', 'Network', 'FCP ms', 'LCP ms', 'Blocking ms', 'DCL ms', 'Load ms',
    'Observed ms', 'Transferred B', 'JS B', 'JS gzip B', 'Requests', 'Failed/HTTP errors'], report.c.map(r => [r.rate,
    r.network ? '400 ms / 400 kbps duplex' : 'Unthrottled', r.fcpMs, r.lcpMs, r.blockingMs, r.dclMs, r.loadMs,
    r.observedMs, r.transferredBytes, r.jsBytes, r.jsGzipBytes, r.requests, r.failedRequests]));
  Table('Failed trials', ['Trial', 'Error'], report.errors.map(row => [row.trial, row.error]));
  for (const note of report.notes) console.log('\n' + note);
}

async function RunSuite(suite, report) {
  const handFixtures = suite === 'b' ? await LoadGestureCameraFixtures(root) : new Map();
  if (suite === 'b') {
    for (const version of handVersions) await access(join(runnerRoot, 'input/hand-tracking-' + version, 'index.js'));
    if (handVersions.includes('1.1.0')) await access(join(runnerRoot, 'input/hand-tracking-1.1.0/worker.js'));
  }
  if (suite === 'c') await access(join(hubRoot, 'index.html'));
  await using hubServer = ResourceScope();
  await using runnerServer = ResourceScope();
  const html = source => ({ type: 'text/html; charset=utf-8', bytes: Html(source) });
  const hubOrigin = await Serve(hubServer, hubRoot, '127.0.0.1', path => {
    if (path === '/__bench/hub') return html('<script>' + Distribution + '</script>');
    if (path === '/__bench/image.png') return { type: 'image/png', bytes: PngFixture() };
  });
  const runnerOrigin = await Serve(runnerServer, runnerRoot, 'localhost', path => {
    if (path === '/__bench/game') return html('<script>' + FrameCounter + '\n' + Invocation(GamePage, hubOrigin) + '</script>');
    const version = handVersions.find(value => path === '/__bench/tracking/' + value);
    if (version) return html('<script>' + FrameCounter + '\n' + Distribution +
      '</script><script src="/input/hand-tracking-' + version + '/index.js"></script>');
  });
  const trial = async (params, measure) => {
    const label = [suite.toUpperCase(), ...Object.values(params)].join(' ');
    console.error('Running ' + label);
    try { report[suite].push({ ...params, ...await measure() }); }
    catch (error) {
      shutdown.signal.throwIfAborted();
      report.errors.push({ trial: label, error: error.message });
      console.error(label + ': ' + error.message);
    }
  };
  for (const mode of (suite === 'a' ? ['default', 'same-process'] : ['default'])) {
    await using browser = ResourceScope();
    const cdp = await Launch(browser, mode, hubOrigin, handFixtures.get('/__hand-test/pointing_up.jpg'));
    const version = await cdp.send('Browser.getVersion');
    report.browser = version.product;
    report.userAgent = version.userAgent;
    for (const rate of rates) {
      if (suite === 'a') await trial({ mode, rate }, () => WithPage(cdp, rate, async page => {
        await page.navigate(hubOrigin + '/__bench/hub');
        const data = await page.evaluate(Invocation(MessageTrial, runnerOrigin, options));
        // This fixture has exactly one iframe. A distinct attached iframe target identifies an OOPIF.
        return { ...data, observed: page.children.size ? 'OOPIF' : 'same-process', iframeTargets: [...page.children.values()] };
      }));
      if (suite === 'b') {
        for (const camera of ['960x720 ideal', '640x480']) {
          for (const handInput of handVersions) {
            const preferredDelegate = handInput === '1.0.0' ? 'CPU' : handDelegate;
            await trial({ rate, camera, handInput, preferredDelegate }, () => WithPage(cdp, rate,
              page => TrackingTrial(cdp, page, runnerOrigin, camera, handInput, preferredDelegate), { tracking: true }));
          }
        }
      }
      if (suite === 'c' && [1, 4].includes(rate)) {
        await trial({ rate }, () => WithPage(cdp, rate, page => LoadTrial(cdp, page, hubOrigin, rate)));
      }
    }
  }
}

async function Main() {
  const report = { timestamp: new Date().toISOString(), cpu: cpus()[0]?.model, node: process.version, browser: null,
    quick: values.quick, suites, rates, suiteTimeoutMs, options, a: [], b: [], c: [], errors: [], notes: [] };
  if (suites.includes('a')) report.notes.push('A echoes the payload on both legs. Bytes are UTF-8 JSON or Blob length. ' +
    'One-way time starts at post after the busy interval. Jitter is absolute deviation from 66.67 ms between arrivals.');
  if (suites.includes('b')) report.notes.push('B uses fresh contexts and a native file-backed fake camera looping the verified pointing_up image. ' +
    'Callback time measures synchronous work in the page rAF that captured each reported frame. ' +
    'CDP throttling and task metrics target the page. Worker CPU time is unmeasured.');
  if (suites.includes('c')) report.notes.push('C serves uncompressed static files and restricts requests to local content. ' +
    'Bytes and request counts cover local HTTP. Gzip is the sum of individually compressed JS bodies. ' +
    'Blocking sums long-task time above 50 ms from navigation through 1.5 s of network quiet after load.');
  for (const suite of suites) {
    const watchdog = setTimeout(() => StopBenchmark(
      new Error('Suite ' + suite.toUpperCase() + ' timed out after ' + suiteTimeoutMs + ' ms'), 1), suiteTimeoutMs);
    try { await RunSuite(suite, report); }
    finally { clearTimeout(watchdog); }
    shutdown.signal.throwIfAborted();
  }
  await mkdir(join(root, '.tmp/bench'), { recursive: true });
  await writeFile(outputPath, JSON.stringify(report, null, 2) + '\n');
  Summarize(report);
  if (report.errors.length) process.exitCode = 1;
}

try { await Main(); } catch (error) {
  if (!shutdown.signal.aborted) { console.error(error); process.exitCode = 1; }
}
