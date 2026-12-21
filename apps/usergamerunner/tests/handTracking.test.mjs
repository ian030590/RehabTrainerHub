import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';
import { resolve } from 'node:path';
import test from 'node:test';
import { AcceptGameMessage } from '../../../packages/ui/src/selfContainedGame.js';
import { createHash } from 'node:crypto';
import { HandleRequest } from '../functions/[[path]].js';
import { CreateHandTrackingBroker } from '../../../packages/ui/src/handTrackingBroker.js';

test('trusted consent is cancellable and late input loading cannot restart a closed game', async () => {
  let resolveConsent;
  let resolveController;
  let requests = 0;
  let starts = 0;
  let stops = 0;
  const messages = [];
  const controller = { Start: async () => { starts++; return true; }, Stop: () => stops++ };
  const broker = CreateHandTrackingBroker({
    requestConsent: () => { requests++; return new Promise(resolve => { resolveConsent = resolve; }); },
    cancelConsent: () => resolveConsent?.(false),
    createController: () => new Promise(resolve => { resolveController = resolve; }),
    send: message => messages.push(message),
  });
  const cancelled = broker.Start();
  await broker.Start();
  assert.equal(requests, 1, 'Repeated input requests must not reopen permission prompts.');
  broker.Stop();
  await cancelled;
  assert.equal(starts, 0);
  assert.deepEqual(messages, []);
  const delayed = broker.Start();
  resolveConsent(true);
  await new Promise(resolve => setImmediate(resolve));
  broker.Stop();
  resolveController(controller);
  await delayed;
  assert.equal(starts, 0);
  assert.equal(stops, 1, 'Discard the controller loaded after exit.');
  const declined = broker.Start();
  resolveConsent(false);
  await declined;
  assert.deepEqual(messages, [{ schema: 'trainerhub.input/v1', sequence: 0, type: 'error', payload: { reason: 'permission' } }]);
});

test('only reviewed hand tracking sessions accept private input requests; rejects replay and results-phase starts', () => {
  const state = { gameId: 'gesture-battler', version: '2.0.0', sessionNonce: 'a'.repeat(64),
    sequence: -1, complete: false, capabilities: ['hand-tracking'] };
  const request = { schema: 'trainerhub.game/v1', gameId: state.gameId, version: state.version,
    sessionNonce: state.sessionNonce, sequence: 0, type: 'input-start', payload: {} };
  assert.equal(AcceptGameMessage(request, { ...state, capabilities: [] }), false);
  assert.equal(AcceptGameMessage({ ...request, payload: { model: 'https://evil.example/model' } }, { ...state }), false);
  assert.equal(AcceptGameMessage({ ...request, sessionNonce: 'b'.repeat(64) }, { ...state }), false);
  assert.equal(AcceptGameMessage(request, state), true);
  assert.equal(AcceptGameMessage(request, state), false);
  assert.equal(AcceptGameMessage({ ...request, sequence: 1 }, { ...state, complete: true }), false);
  assert.equal(AcceptGameMessage({ ...request, sequence: 1, type: 'input-stop' }, state), true);
});

test('input proxy sends only xyz landmarks and stops camera, detector and timers', async () => {
  const { CreateHandTrackingController } = await import('../runtime/handTrackingController.js');
  const fixture = CreateFixture();
  const frames = [];
  const errors = [];
  const proxy = CreateHandTrackingController(fixture.environment);
  await proxy.Start(frame => frames.push(frame), error => errors.push(error));
  fixture.Tick(100);
  assert.deepEqual(frames, [{ timestamp: 100, landmarks: Array.from({ length: 21 }, () => ({ x: 0.1, y: 0.2, z: -0.3 })) }]);
  fixture.video.currentTime++;
  fixture.detection.landmarks = [];
  fixture.Tick(200);
  assert.deepEqual(frames.at(-1), { timestamp: 200, landmarks: [] });
  proxy.Stop();
  assert.equal(fixture.stops, 1);
  assert.equal(fixture.closes, 1);
  assert.equal(fixture.callbacks.size, 0);
  assert.equal(fixture.video.srcObject, null);
  assert.deepEqual(errors, []);
});

test('late camera and model initialization are disposed after exit', async () => {
  const { CreateHandTrackingController } = await import('../runtime/handTrackingController.js');
  for (const stage of ['camera', 'model']) {
    const fixture = CreateFixture();
    let finish;
    const pending = new Promise(resolve => { finish = resolve; });
    if (stage === 'camera') fixture.environment.getUserMedia = () => pending;
    else fixture.environment.createLandmarker = () => pending;
    const proxy = CreateHandTrackingController(fixture.environment);
    const start = proxy.Start(() => assert.fail('No frame after exit'), () => assert.fail('No stale error'));
    await new Promise(resolve => setImmediate(resolve));
    proxy.Stop();
    finish(stage === 'camera' ? fixture.stream : fixture.landmarker);
    await start;
    assert.equal(fixture.stops, 1, stage);
    assert.equal(fixture.closes, stage === 'model' ? 1 : 0, stage);
    assert.equal(fixture.callbacks.size, 0);
  }
});

test('denial, disconnect and inference failure stop tracking and provide retryable errors', async () => {
  const { CreateHandTrackingController } = await import('../runtime/handTrackingController.js');
  for (const reason of ['permission', 'disconnected', 'initialization']) {
    const fixture = CreateFixture();
    const errors = [];
    if (reason === 'permission') fixture.environment.getUserMedia = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
    const proxy = CreateHandTrackingController(fixture.environment);
    await proxy.Start(() => {}, error => errors.push(error));
    if (reason === 'disconnected') fixture.events.get('ended')();
    if (reason === 'initialization') {
      fixture.landmarker.detectForVideo = () => { throw new Error('Inference failed'); };
      fixture.Tick(100);
    }
    assert.deepEqual(errors, [reason]);
    assert.equal(fixture.callbacks.size, 0);
    if (reason !== 'permission') assert.equal(fixture.stops, 1);
  }
});

function CreateFixture() {
  const callbacks = new Map();
  const events = new Map();
  const fixture = { callbacks, events, stops: 0, closes: 0 };
  const track = { stop: () => fixture.stops++, addEventListener: (type, listener) => events.set(type, listener) };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const video = { readyState: 2, currentTime: 1, srcObject: null, play: async () => {}, pause() {} };
  const detection = { landmarks: [Array.from({ length: 21 }, () => ({ x: 0.1, y: 0.2, z: -0.3, visibility: 1, image: 'private' }))] };
  const landmarker = { detectForVideo: () => detection, close: () => fixture.closes++ };
  let nextId = 0;
  Object.assign(fixture, { stream, video, detection, landmarker,
    environment: { getUserMedia: async () => stream, createVideo: () => video,
      createLandmarker: async () => landmarker,
      requestFrame: callback => { callbacks.set(++nextId, callback); return nextId; },
      cancelFrame: id => callbacks.delete(id),
    }, Tick: timestamp => {
      const [id, callback] = [...callbacks][0]; callbacks.delete(id); callback(timestamp);
    },
  });
  return fixture;
}

test('trusted proxy selects the requested hand locally and emits only the existing xyz frame contract', async () => {
  const { CreateHandTrackingController } = await import('../runtime/handTrackingController.js');
  for (const hand of ['left', 'right']) {
    const fixture = CreateFixture();
    const left = Array.from({ length: 21 }, () => ({ x: .2, y: .3, z: 0 }));
    const right = Array.from({ length: 21 }, () => ({ x: .7, y: .4, z: 0 }));
    fixture.detection.landmarks = [left, right];
    fixture.detection.handedness = [[{ categoryName: 'Left' }], [{ categoryName: 'Right' }]];
    const frames = [];
    const proxy = CreateHandTrackingController(fixture.environment);
    await proxy.Start(frame => frames.push(frame), assert.fail, hand);
    fixture.Tick(100);
    assert.deepEqual(frames[0], { timestamp: 100, landmarks: hand === 'left' ? left : right });
    fixture.video.currentTime++;
    fixture.detection.handedness = [[{ categoryName: hand === 'left' ? 'Right' : 'Left' }]];
    fixture.detection.landmarks = [left];
    fixture.Tick(200);
    assert.deepEqual(frames[1], { timestamp: 200, landmarks: [] });
    proxy.Stop();
  }
});

const settle = () => new Promise(resolve => setImmediate(resolve));

function CreateWorkerFixture() {
  const fixture = CreateFixture();
  const messages = [];
  const frames = [];
  const bitmaps = [];
  let terminated = 0;
  const emit = data => worker.onmessage?.({ data });
  const worker = {
    postMessage(message, transfer) {
      messages.push({ message, transfer });
      if (message.type === 'init') queueMicrotask(() => emit({
        type: 'ready', delegate: message.delegate, renderer: message.delegate === 'GPU' ? 'Test renderer' : null,
      }));
    },
    terminate() { terminated++; },
  };
  Object.assign(fixture.environment, {
    assetBase: 'https://runner.example/input/hand-tracking-1.1.0/',
    createWorker: () => worker,
    captureFrame: async () => {
      const bitmap = { closes: 0, close() { this.closes++; } };
      bitmaps.push(bitmap);
      return bitmap;
    },
  });
  return { fixture, worker, frames, emit, messages, bitmaps, get terminated() { return terminated; } };
}

test('controller requests worker CPU by default and forwards explicit GPU opt-in', async context => {
  const { CreateHandTrackingController } = await import('../runtime/handTrackingController.js');
  for (const preferredDelegate of [undefined, 'GPU']) {
    const expected = preferredDelegate ?? 'CPU';
    await context.test(expected, async () => {
      const run = CreateWorkerFixture();
      if (preferredDelegate) run.fixture.environment.preferredDelegate = preferredDelegate;
      const proxy = CreateHandTrackingController(run.fixture.environment);
      assert.equal(await proxy.Start(assert.fail, assert.fail), true);
      assert.equal(run.messages[0].message.delegate, expected);
      assert.equal(proxy.GetDiagnostics().delegate, expected);
      proxy.Stop();
    });
  }
});

test('worker transfers just the latest eligible frame and preserves capture time and selected xyz', async () => {
  const { CreateHandTrackingController } = await import('../runtime/handTrackingController.js');
  const run = CreateWorkerFixture();
  const { fixture, messages, frames, bitmaps, emit } = run;
  fixture.environment.preferredDelegate = 'GPU';
  const proxy = CreateHandTrackingController(fixture.environment);
  fixture.environment.createLandmarker = assert.fail;
  assert.equal(await proxy.Start(frame => frames.push(frame), assert.fail, 'right'), true);
  assert.equal(messages[0].message.hand, 'right');
  fixture.Tick(100.25);
  fixture.video.currentTime++;
  fixture.Tick(180);
  await settle();
  fixture.video.currentTime++;
  fixture.Tick(300);
  assert.equal(messages.length, 2);
  assert.deepEqual(messages[1].transfer, [bitmaps[0]]);
  assert.equal(messages[1].message.frame, bitmaps[0]);
  assert.equal(messages[1].message.timestamp, 100.25);
  const right = Array.from({ length: 21 }, () => ({ x: .1, y: .2, z: -.3 }));
  emit({ type: 'result', delegate: 'CPU', renderer: null, detection: {
    landmarks: [[], fixture.detection.landmarks[0]], handedness: [0, 1],
  } });
  await settle();
  assert.deepEqual(frames, [{ timestamp: 100.25, landmarks: right }]);
  assert.deepEqual(proxy.GetDiagnostics(), { execution: 'worker', delegate: 'CPU', renderer: null });
  fixture.Tick(315);
  await settle();
  assert.equal(bitmaps.length, 2);
  emit({ type: 'result', delegate: 'CPU', renderer: null, detection: { landmarks: [], handedness: [] } });
  await settle();
  fixture.video.currentTime++;
  fixture.Tick(355);
  await settle();
  assert.equal(bitmaps.length, 2, '66 ms minimum spacing');
  assert.deepEqual(frames.at(-1), { timestamp: 315, landmarks: [] });
  proxy.Stop();
  assert.equal(run.terminated, 1);
  assert.equal(fixture.stops, 1);
  assert.equal(fixture.callbacks.size, 0);
});

test('worker creation or initialization failure falls back to the main CPU with the same camera', async () => {
  const { CreateHandTrackingController } = await import('../runtime/handTrackingController.js');
  for (const stage of ['create', 'init']) {
    const run = CreateWorkerFixture();
    let acquisitions = 0;
    run.fixture.environment.getUserMedia = async () => { acquisitions++; return run.fixture.stream; };
    if (stage === 'create') run.fixture.environment.createWorker = () => { throw new Error('Unavailable'); };
    else run.worker.postMessage = () => queueMicrotask(() => run.emit({ type: 'error' }));
    const proxy = CreateHandTrackingController(run.fixture.environment);
    assert.equal(await proxy.Start(frame => run.frames.push(frame), assert.fail), true);
    assert.deepEqual(proxy.GetDiagnostics(), { execution: 'main', delegate: 'CPU', renderer: null });
    assert.equal(run.terminated, stage === 'init' ? 1 : 0);
    run.fixture.Tick(120);
    assert.equal(run.frames[0].landmarks.length, 21);
    assert.equal(run.frames[0].timestamp, 120);
    assert.equal(acquisitions, 1);
    assert.equal(run.fixture.stops, 0);
    assert.equal(run.fixture.video.srcObject, run.fixture.stream);
    proxy.Stop();
    assert.equal(run.fixture.stops, 1);
    assert.equal(run.fixture.closes, 1);
  }
});

test('first worker detection failure switches to main CPU on the same stream and delivers a fresh frame', async context => {
  const { CreateHandTrackingController } = await import('../runtime/handTrackingController.js');
  for (const stage of ['inference', 'crash', 'transfer']) {
    await context.test(stage, async () => {
      const run = CreateWorkerFixture();
      const { fixture, worker, bitmaps, emit, frames } = run;
      const errors = [];
      let acquisitions = 0, models = 0;
      fixture.environment.getUserMedia = async () => { acquisitions++; return fixture.stream; };
      fixture.environment.createLandmarker = async hand => {
        assert.equal(hand, 'right');
        models++;
        return fixture.landmarker;
      };
      fixture.detection.handedness = [[{ categoryName: 'Right' }]];
      const proxy = CreateHandTrackingController(fixture.environment);
      assert.equal(await proxy.Start(frame => frames.push(frame), reason => errors.push(reason), 'right'), true);
      if (stage === 'transfer') worker.postMessage = () => { throw new Error('Transfer failed'); };
      fixture.Tick(100.25);
      await settle();
      if (stage === 'inference') emit({ type: 'error' });
      if (stage === 'crash') worker.onerror({});
      await settle();
      assert.deepEqual(errors, []);
      assert.equal(models, 1);
      assert.equal(acquisitions, 1);
      assert.equal(run.terminated, 1);
      assert.equal(bitmaps[0].closes, 1);
      assert.equal(fixture.stops, 0);
      assert.equal(fixture.video.srcObject, fixture.stream);
      assert.deepEqual(proxy.GetDiagnostics(), { execution: 'main', delegate: 'CPU', renderer: null });
      fixture.video.currentTime++;
      fixture.Tick(120);
      assert.deepEqual(frames, []);
      fixture.Tick(181.75);
      assert.deepEqual(frames, [{ timestamp: 181.75, landmarks: fixture.detection.landmarks[0].map(({ x, y, z }) => ({ x, y, z })) }]);
      proxy.Stop();
      assert.equal(fixture.closes, 1);
      assert.equal(fixture.stops, 1);
      assert.equal(fixture.callbacks.size, 0);
    });
  }
});

test('Stop during worker handoff releases the camera and disposes the late CPU detector', async context => {
  const { CreateHandTrackingController } = await import('../runtime/handTrackingController.js');
  for (const stage of ['capture', 'detection']) {
    await context.test(stage, async () => {
      const run = CreateWorkerFixture();
      const { fixture } = run;
      const capture = Promise.withResolvers(), loading = Promise.withResolvers();
      const bitmap = { closes: 0, close() { this.closes++; } };
      const frames = [], errors = [];
      let models = 0;
      if (stage === 'capture') fixture.environment.captureFrame = () => capture.promise;
      fixture.environment.createLandmarker = () => { models++; return loading.promise; };
      const proxy = CreateHandTrackingController(fixture.environment);
      await proxy.Start(frame => frames.push(frame), reason => errors.push(reason));
      fixture.Tick(100);
      await settle();
      if (stage === 'capture') run.worker.onerror({});
      else run.emit({ type: 'error' });
      assert.equal(models, 1);
      assert.equal(run.terminated, 1);
      assert.equal(fixture.stops, 0);
      assert.equal(fixture.callbacks.size, 0);
      capture.resolve(bitmap);
      await settle();
      assert.equal(run.messages.length, stage === 'capture' ? 1 : 2, 'A late capture cannot post to the retired worker');
      assert.equal(stage === 'capture' ? bitmap.closes : run.bitmaps[0].closes, 1);
      proxy.Stop();
      loading.resolve(fixture.landmarker);
      await settle();
      assert.deepEqual(frames, []);
      assert.deepEqual(errors, []);
      assert.equal(fixture.stops, 1);
      assert.equal(fixture.closes, 1);
      assert.equal(fixture.video.srcObject, null);
      assert.equal(fixture.callbacks.size, 0);
      assert.equal(proxy.GetDiagnostics(), null);
    });
  }
});

test('failure to initialize the main detector during handoff reports one initialization error', async () => {
  const { CreateHandTrackingController } = await import('../runtime/handTrackingController.js');
  const run = CreateWorkerFixture();
  const errors = [];
  let attempts = 0;
  run.fixture.environment.createLandmarker = async () => { attempts++; throw new Error('Model unavailable'); };
  const proxy = CreateHandTrackingController(run.fixture.environment);
  await proxy.Start(assert.fail, reason => errors.push(reason));
  run.fixture.Tick(100);
  await settle();
  run.emit({ type: 'error' });
  await settle();
  assert.equal(attempts, 1);
  assert.equal(run.terminated, 1);
  assert.deepEqual(errors, ['initialization']);
  assert.equal(run.fixture.stops, 1);
  assert.equal(run.fixture.callbacks.size, 0);
});

test('exit during worker initialization or frame capture releases resources and suppresses stale callbacks', async () => {
  const { CreateHandTrackingController } = await import('../runtime/handTrackingController.js');
  for (const stage of ['init', 'capture', 'detect']) {
    const run = CreateWorkerFixture();
    const { fixture, worker } = run;
    const pending = Promise.withResolvers();
    const bitmap = { closes: 0, close() { this.closes++; } };
    if (stage === 'init') worker.postMessage = () => {};
    if (stage === 'capture') fixture.environment.captureFrame = () => pending.promise;
    const proxy = CreateHandTrackingController(fixture.environment);
    const start = proxy.Start(assert.fail, assert.fail);
    await settle();
    if (stage !== 'init') {
      assert.equal(await start, true);
      fixture.Tick(123);
      await settle();
    }
    proxy.Stop();
    pending.resolve(bitmap);
    run.emit({ type: 'result', detection: fixture.detection });
    await settle();
    assert.equal(await start, stage !== 'init');
    assert.equal(run.terminated, 1);
    assert.equal(bitmap.closes, stage === 'capture' ? 1 : 0);
    assert.equal(fixture.stops, 1);
    assert.equal(fixture.callbacks.size, 0);
    assert.equal(fixture.closes, 0, 'Cancellation must not start main-thread fallback');
  }
});

test('worker failures after an empty successful result report initialization and release the session', async () => {
  const { CreateHandTrackingController } = await import('../runtime/handTrackingController.js');
  for (const stage of ['invalid', 'transfer', 'crash', 'inference', 'ended']) {
    const run = CreateWorkerFixture();
    const proxy = CreateHandTrackingController(run.fixture.environment);
    const errors = [];
    await proxy.Start(frame => run.frames.push(frame), reason => errors.push(reason));
    run.fixture.Tick(100);
    await settle();
    run.emit({ type: 'result', detection: { landmarks: [], handedness: [] } });
    assert.deepEqual(run.frames, [{ timestamp: 100, landmarks: [] }]);
    if (stage === 'transfer') run.worker.postMessage = () => { throw new Error('DataCloneError'); };
    run.fixture.video.currentTime++;
    run.fixture.Tick(180);
    await settle();
    if (stage === 'inference') run.emit({ type: 'error' });
    if (stage === 'invalid') run.emit({ type: 'result', detection: { landmarks: [Array(21).fill({ x: NaN, y: 0, z: 0 })] } });
    if (stage === 'crash') run.worker.onerror({});
    if (stage === 'ended') run.fixture.events.get('ended')();
    await settle();
    assert.deepEqual(errors, [stage === 'ended' ? 'disconnected' : 'initialization']);
    assert.equal(run.terminated, 1);
    if (stage === 'transfer') assert.equal(run.bitmaps[1].closes, 1);
    assert.equal(run.fixture.stops, 1);
    assert.equal(run.fixture.callbacks.size, 0);
  }
});

test('GPU opt-in tries GPU, retries only its first detection on CPU, and closes every transferred frame', async () => {
  const { InstallHandTrackingWorker } = await import('../runtime/handTrackingWorker.js');
  for (const failure of ['create', 'first', 'later']) {
    const delegates = [], times = [], messages = [], closed = [];
    const scope = { postMessage: message => messages.push(message) };
    const createDetector = async (_base, _hand, delegate) => {
      delegates.push(delegate);
      if (failure === 'create' && delegate === 'GPU') throw new Error('GPU creation failed');
      return { renderer: delegate === 'GPU' ? 'test GL' : null, landmarker: {
        close: () => closed.push(delegate),
        detectForVideo: (_frame, timestamp) => {
          times.push(timestamp);
          if (delegate === 'GPU' && (failure === 'first' || (failure === 'later' && times.length === 2))) throw new Error('GPU failed');
          return { landmarks: [], handedness: [], worldLandmarks: ['unused'] };
        },
      } };
    };
    InstallHandTrackingWorker(scope, createDetector);
    await scope.onmessage({ data: { type: 'init', hand: 'any', delegate: 'GPU', assetBase: 'https://runner.example/input/hand-tracking-1.1.0/' } });
    assert.equal(messages[0].delegate, failure === 'create' ? 'CPU' : 'GPU');
    const frame = { closes: 0, close() { this.closes++; } };
    for (let index = 0; index < 2; index++) {
      await scope.onmessage({ data: { type: 'detect', timestamp: 100, frame } });
    }
    assert.equal(frame.closes, 2);
    assert.ok(times.at(-1) > times[0]);
    if (failure === 'later') {
      assert.deepEqual(delegates, ['GPU']);
      assert.equal(messages.at(-1).type, 'error');
    } else {
      assert.deepEqual(delegates, ['GPU', 'CPU']);
      const status = messages.findLast(message => message.delegate);
      assert.equal(status.delegate, 'CPU');
      assert.equal(status.renderer, null);
      assert.deepEqual(messages.at(-1).detection, { landmarks: [], handedness: [] });
      if (failure === 'first') assert.deepEqual(closed, ['GPU']);
    }
  }
});

test('private hand selection rejects arbitrary input options and survives consent forwarding', async () => {
  const state = { gameId: 'motor-cortex-rehab', version: '2.0.0', sessionNonce: 'a'.repeat(64),
    sequence: -1, complete: false, capabilities: ['hand-tracking'] };
  const message = { schema: 'trainerhub.game/v1', gameId: state.gameId, version: state.version,
    sessionNonce: state.sessionNonce, sequence: 0, type: 'input-start', payload: { hand: 'left' } };
  assert.equal(AcceptGameMessage(message, { ...state }), true);
  for (const payload of [{ hand: 'other' }, { hand: 'left', model: 'remote' }, { camera: true }, { hand: 'left', preferredDelegate: 'GPU' }, { delegate: 'GPU' }]) {
    assert.equal(AcceptGameMessage({ ...message, payload }, { ...state }), false);
  }
  assert.equal(AcceptGameMessage({ ...message, type: 'input-stop' }, { ...state }), false);
  let selected;
  const broker = CreateHandTrackingBroker({ requestConsent: async () => true, cancelConsent() {}, send() {},
    createController: async () => ({ Start: async (_frame, _error, hand) => { selected = hand; return true; }, Stop() {} }) });
  await broker.Start('left');
  assert.equal(selected, 'left');
  broker.Stop();
});

test('only trusted official hand launchers receive camera permission; game packages stay opaque and offline', async () => {
  const bytes = Buffer.from('<!doctype html><title>Gesture</title>');
  const files = [{ path: 'index.html', size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }];
  const release = { schemaVersion: 1, status: 'approved', gameId: 'gesture-battler', version: '2.0.0',
    name: 'Gesture battle', entry: 'index.html', runtime: { name: 'native', major: 1 }, presentation: 'game',
    capabilities: ['hand-tracking'], files, contentSha256: createHash('sha256').update(JSON.stringify(files)).digest('hex') };
  let official = true;
  const catalog = { schemaVersion: 1, gameId: release.gameId, currentVersion: release.version,
    releases: { [release.version]: { contentSha256: release.contentSha256 } } };
  const bucket = { get: async key => {
    const source = key.startsWith('official-games/') ? (official ? JSON.stringify(catalog) : null)
      : key.endsWith('/release.json') ? JSON.stringify(release) : null;
    if (source) return { size: Buffer.byteLength(source), text: async () => source };
    if (key.endsWith('/files/index.html')) return { size: bytes.length, body: bytes,
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
    return null;
  } };
  const Read = (path, method = 'GET') => HandleRequest({ request: new Request('https://runner.example/games/gesture-battler/2.0.0/' + path, { method }),
    env: { GAME_RELEASE_BUCKET: bucket } });
  const launcher = await Read('');
  assert.equal(launcher.status, 200);
  assert.match(launcher.headers.get('permissions-policy'), /camera=\(self\)/);
  assert.match(launcher.headers.get('content-security-policy'), /wasm-unsafe-eval/);
  assert.doesNotMatch(launcher.headers.get('content-security-policy'), /'unsafe-eval'/);
  const html = await launcher.text();
  assert.ok(html.includes('/input/hand-tracking-1.1.0/index.js'));
  const handWorkerFile = 'hand-worker-1.1.0.js';
  const scopedWorker = '/games/gesture-battler/2.0.0/' + handWorkerFile;
  const worker = await Read(handWorkerFile);
  assert.equal(worker.status, 200, 'The approved hand worker entry is available inside the release scope.');
  assert.match(worker.headers.get('content-type'), /^text\/javascript/);
  assert.equal(worker.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.match(worker.headers.get('content-security-policy'), /script-src 'self' 'wasm-unsafe-eval'/);
  assert.match(worker.headers.get('content-security-policy'), /worker-src 'none'/);
  const imports = [];
  runInNewContext(await worker.text(), { importScripts: url => imports.push(url) });
  assert.deepEqual(imports, ['/input/hand-tracking-1.1.0/worker.js']);
  const head = await Read(handWorkerFile, 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal((await Read(handWorkerFile, 'POST')).status, 405);
  for (const path of ['../9.9.9/', '../../unknown/2.0.0/']) assert.equal((await Read(path + handWorkerFile)).status, 404);
  const inputTag = html.match(/<script\b[^>]*\bsrc="\/input\/hand-tracking-1\.1\.0\/index\.js"[^>]*>/)?.[0];
  assert.ok(inputTag?.includes(`data-worker-url="${scopedWorker}"`));
  assert.match(launcher.headers.get('content-security-policy'), /worker-src 'self'(?:;|$)/);
  assert.match(html, /sandbox="allow-scripts"/);
  assert.doesNotMatch(html, /allow-same-origin|allow="camera/);
  assert.equal((await Read('?lang=en')).status, 200, 'Official standalone input supports a selected language.');
  assert.equal((await Read('?lang=fr')).status, 400);
  assert.equal((await Read('?lang=en&lang=zh')).status, 400);
  const workerEvents = new Map();
  const workerSource = await (await Read('sw.js')).text();
  let precached;
  let installation;
  new Function('self', 'caches', 'fetch', workerSource)(
    { location: { origin: 'https://runner.example' }, addEventListener: (type, listener) => workerEvents.set(type, listener), skipWaiting() {} },
    { open: async () => ({ match: async () => new Response('cached launcher'), addAll: async urls => { precached = urls; } }) },
    async () => { throw new Error('Offline'); },
  );
  workerEvents.get('install')({ waitUntil: promise => { installation = promise; } });
  await installation;
  assert.ok(precached.includes(scopedWorker));
  assert.deepEqual(precached.filter(path => path.startsWith('/input/')), [
    'index.js', 'worker.js', 'hand_landmarker.task', 'wasm/vision_wasm_internal.js', 'wasm/vision_wasm_internal.wasm',
    'wasm/vision_wasm_nosimd_internal.js', 'wasm/vision_wasm_nosimd_internal.wasm',
  ].map(path => '/input/hand-tracking-1.1.0/' + path));
  let offline;
  workerEvents.get('fetch')({ request: new Request('https://runner.example/games/gesture-battler/2.0.0/?lang=en'), respondWith: promise => { offline = promise; } });
  assert.ok(offline, 'The language-specific standalone entry must work offline.');
  assert.equal(await (await offline).text(), 'cached launcher');
  const game = await Read('package/index.html');
  assert.equal(game.status, 200);
  assert.match(game.headers.get('permissions-policy'), /camera=\(\)/);
  assert.match(game.headers.get('content-security-policy'), /connect-src 'none'/);
  assert.doesNotMatch(game.headers.get('content-security-policy'), /wasm-unsafe-eval/);
  official = false;
  assert.equal((await Read('')).status, 404);
  assert.equal((await Read(handWorkerFile)).status, 404);
  official = true;
  release.status = 'revoked';
  assert.equal((await Read(handWorkerFile)).status, 404);
  release.status = 'approved';
  release.capabilities = [];
  assert.equal((await Read(handWorkerFile)).status, 404);
  assert.ok(!(await (await Read('sw.js')).text()).includes(scopedWorker));
});

test('production-bundled hand launcher starts its opaque game without acquiring camera input', async () => {
  const output = await build({ entryPoints: [resolve(import.meta.dirname, '../functions/_lib/handTrackingLauncher.js')],
    bundle: true, keepNames: true, format: 'esm', platform: 'neutral', write: false });
  const { RenderHandTrackingLauncher } = await import('data:text/javascript;base64,' + Buffer.from(output.outputFiles[0].text).toString('base64'));
  const html = RenderHandTrackingLauncher({ gameId: 'gesture-battler', version: '2.0.0', capabilities: ['hand-tracking'] }, '/games/gesture-battler/2.0.0/', 'test-nonce');
  const inline = html.match(/<script nonce="test-nonce">([\s\S]*?)<\/script>/)[1];
  const events = new Map();
  const frame = { addEventListener: (type, listener) => events.set(type, listener) };
  const elements = new Map([['game-frame', frame], ['camera-consent', {}], ['camera-enable', {}], ['camera-cancel', {}]]);
  let ready;
  let brokerCount = 0;
  let cameraCount = 0;
  runInNewContext(inline, {
    document: { addEventListener: (type, listener) => { assert.equal(type, 'DOMContentLoaded'); ready = listener; }, getElementById: id => elements.get(id) },
    TrainerHubHandTracking: { CreateBroker: () => { brokerCount++; return { Start() {}, Stop() {} }; }, CreateController: () => { cameraCount++; } },
    crypto, Uint8Array, URLSearchParams, location: { search: '?lang=en' },
    navigator: {}, window: { addEventListener() {} }, setInterval: () => 0,
  });
  ready();
  assert.equal(brokerCount, 1, 'The published browser runtime supplies the broker');
  assert.equal(cameraCount, 0, 'Loading settings does not start the camera');
  assert.equal(frame.src, '/games/gesture-battler/2.0.0/package/index.html');
  assert.ok(events.has('load'), 'The strict game receives its private channel on load');
});

test('hand launcher names the selected official game and escapes its title', async () => {
  const { RenderHandTrackingLauncher } = await import('../functions/_lib/handTrackingLauncher.js');
  const html = RenderHandTrackingLauncher({ gameId: 'motor-cortex-rehab', version: '2.0.0', name: 'Hand <target>', capabilities: ['hand-tracking'] }, '/games/motor-cortex-rehab/2.0.0/', 'test-nonce');
  assert.match(html, /<title>Hand &lt;target&gt;｜居家訓練網<\/title>/);
  assert.match(html, /title="Hand &lt;target&gt;"/);
  assert.doesNotMatch(html, /<title>手勢指令對戰/);
});

test('standalone game fills the viewport and leaves installation to the browser', async () => {
  const { RenderHandTrackingLauncher } = await import('../functions/_lib/handTrackingLauncher.js');
  for (const capabilities of [[], ['pose-tracking']]) {
    const html = RenderHandTrackingLauncher({ gameId: 'sample', version: '1', capabilities }, '/', 'nonce');
    assert.doesNotMatch(html, /install-(?:bar|button|dismiss)|beforeinstallprompt/i);
    assert.match(html, /html,body,iframe\s*\{[^}]*width:100%;height:100%/);
    assert.match(html, /body\s*\{[^}]*height:100dvh/);
    assert.match(html, /#game-shell\s*\{[^}]*position:fixed;inset:0/);
    assert.match(html, /#game-shell iframe\s*\{[^}]*position:absolute;inset:0/);
    assert.doesNotMatch(html, /grid-template-rows/);
  }
});

test('Hub loads the current hand controller from the runner with anonymous CORS', async () => {
  const { LoadHandTrackingInput } = await import('../../../packages/ui/src/handTrackingInput.ts');
  const harness = { createElement: () => ({}), head: { append(script) {
    assert.equal(script.src, 'https://runner.example/input/hand-tracking-1.1.0/index.js');
    assert.equal(script.crossOrigin, 'anonymous');
    script.onload();
  } } };
  const controller = { CreateController() {} };
  const previous = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window: { TrainerHubHandTracking: controller }, document: harness });
  try { assert.equal(await LoadHandTrackingInput('https://runner.example'), controller); }
  finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});

test('hand entry chooses a direct classic worker in the launcher and a runner import bootstrap in the Hub', async () => {
  const { outputFiles } = await build({ entryPoints: [resolve(import.meta.dirname, '../runtime/handTrackingEntry.ts')],
    bundle: true, format: 'iife', globalName: 'TrainerHubHandTracking', write: false });
  const base = 'https://runner.example/input/hand-tracking-1.1.0/';
  const workerUrl = '/games/gesture-battler/2.0.0/hand-worker-1.1.0.js';
  for (const origin of ['https://runner.example', 'https://hub.example']) {
    const fixture = CreateFixture();
    const options = origin === 'https://runner.example' ? undefined : { preferredDelegate: 'GPU' };
    let initDelegate, script, bootstrap, revoked;
    class WorkerUrl extends URL {
      static createObjectURL(blob) { bootstrap = blob; return 'blob:' + origin + '/test'; }
      static revokeObjectURL(url) { revoked = url; }
    }
    class TestWorker {
      constructor(url, options) { script = String(url); assert.equal(options?.type ?? 'classic', 'classic'); }
      postMessage(init) {
        assert.equal(init.assetBase, base);
        initDelegate = init.delegate;
        queueMicrotask(() => this.onmessage({ data: { type: 'ready', delegate: init.delegate, renderer: null } }));
      }
      terminate() {}
    }
    const scope = {
      document: { currentScript: { src: base + 'index.js', dataset: origin === 'https://runner.example' ? { workerUrl } : {} },
        createElement: () => fixture.video, body: { append() {} } },
      location: { origin }, navigator: { mediaDevices: { getUserMedia: fixture.environment.getUserMedia } },
      Worker: TestWorker, URL: WorkerUrl, Blob, createImageBitmap() {},
      requestAnimationFrame: fixture.environment.requestFrame, cancelAnimationFrame: fixture.environment.cancelFrame,
      TextDecoder, TextEncoder,
    };
    scope.self = scope.window = scope;
    runInNewContext(outputFiles[0].text, scope);
    const proxy = scope.TrainerHubHandTracking.CreateController(options);
    assert.equal(await proxy.Start(assert.fail, assert.fail), true);
    assert.equal(initDelegate, options?.preferredDelegate ?? 'CPU');
    if (origin === 'https://runner.example') {
      assert.equal(new URL(script, origin).href, origin + workerUrl);
      assert.equal(bootstrap, undefined);
    } else {
      assert.equal(script, 'blob:' + origin + '/test');
      let imported;
      runInNewContext(await bootstrap.text(), { importScripts: url => { imported = url; } });
      assert.equal(imported, base + 'worker.js');
      assert.equal(revoked, script);
    }
    proxy.Stop();
    assert.equal(fixture.stops, 1);
  }
});

test('classic worker entry passes versioned assets and delegate options to the MediaPipe test double', async context => {
  const { outputFiles } = await build({
    entryPoints: [resolve(import.meta.dirname, '../runtime/handTrackingWorkerEntry.ts')], bundle: true, format: 'iife', write: false,
    plugins: [{ name: 'test-detector', setup(builder) {
      builder.onResolve({ filter: /^@mediapipe\/tasks-vision$/ }, () => ({ path: 'vision', namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
        contents: 'export const { FilesetResolver, HandLandmarker } = self;',
      }));
    } }],
  });
  const assetBase = 'https://runner.example/input/hand-tracking-1.1.0/';
  const scenarios = [
    { label: 'default CPU without OffscreenCanvas', hand: 'any', delegates: ['CPU'] },
    { label: 'explicit CPU with WebGL available', hand: 'any', requested: 'CPU', webgl: true, delegates: ['CPU'] },
    { label: 'GPU opt-in with WebGL', hand: 'left', requested: 'GPU', webgl: true, delegates: ['GPU'] },
    { label: 'GPU opt-in falls back to CPU without WebGL', hand: 'right', requested: 'GPU', webgl: false, delegates: ['GPU', 'CPU'] },
  ];
  for (const { label, hand, requested, webgl, delegates } of scenarios) {
    await context.test(label, async () => {
      const messages = [], created = [];
      let frameCloses = 0, canvases = 0;
      const gl = { getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 99 }), getParameter: key => key === 99 ? 'SwiftShader' : 'masked' };
      class Canvas {
        constructor() { canvases++; }
        getContext(type) { return webgl && type === 'webgl2' ? gl : null; }
      }
      const scope = { postMessage: message => messages.push(message),
        FilesetResolver: { forVisionTasks(path) { assert.equal(path, assetBase + 'wasm'); return 'vision'; } },
        HandLandmarker: { createFromOptions(vision, options) {
          const { delegate, modelAssetPath } = options.baseOptions;
          created.push(delegate);
          assert.equal(vision, 'vision');
          assert.equal(modelAssetPath, assetBase + 'hand_landmarker.task');
          assert.equal(Object.hasOwn(options, 'canvas'), delegate === 'GPU');
          assert.equal(options.runningMode, 'VIDEO');
          assert.equal(options.numHands, hand === 'any' ? 1 : 2);
          for (const field of ['minHandDetectionConfidence', 'minHandPresenceConfidence', 'minTrackingConfidence']) assert.equal(options[field], 0.5);
          return { close() {}, detectForVideo: () => ({ landmarks: [[{ x: 1, y: 2, z: 3, visibility: .9 }]], handedness: [[{ categoryName: 'Right' }]] }) };
        } },
      };
      if (webgl !== undefined) scope.OffscreenCanvas = Canvas;
      scope.self = scope;
      runInNewContext(outputFiles[0].text, scope);
      const init = { type: 'init', assetBase, hand };
      if (requested) init.delegate = requested;
      await scope.onmessage({ data: init });
      assert.deepEqual(created, delegates);
      assert.equal(canvases, requested === 'GPU' ? 1 : 0);
      await scope.onmessage({ data: { type: 'detect', timestamp: 123, frame: { close() { frameCloses++; } } } });
      const active = delegates.at(-1);
      assert.deepEqual(JSON.parse(JSON.stringify(messages)), [
        { type: 'ready', delegate: active, renderer: active === 'GPU' ? 'SwiftShader' : null },
        { type: 'result', detection: { landmarks: [[{ x: 1, y: 2, z: 3 }]], handedness: [1] } },
      ]);
      assert.equal(frameCloses, 1);
    });
  }
});
