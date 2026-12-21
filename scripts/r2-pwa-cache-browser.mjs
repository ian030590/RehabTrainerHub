import assert from 'node:assert/strict';
import { EncodePackagePath } from '../apps/usergamerunner/functions/_lib/release.js';

const handRoot = '/input/hand-tracking-1.1.0/';
const minimumHandFrames = 5;
const transferHeader = 'x-pwa-check-transfer';

async function PlayHandGame({ game, evaluate, until }, gameId) {
  await game(`window.pwaTrackedFrames = 0;
    window.addEventListener('game:input', ({ detail }) => {
      if (detail.type === 'frame' && detail.payload.landmarks.length === 21) window.pwaTrackedFrames++;
    });
    document.querySelector('form .btn-primary').click();`);
  const click = async selector => {
    const button = `document.querySelector(${JSON.stringify(selector)})`;
    await until(() => game(`Boolean(${button})`), selector, 90000);
    await game(`${button}.click()`);
  };
  const motor = gameId === 'motor-cortex-rehab';
  const start = motor ? '.motor-tutorial-ready .btn-primary' : '.gesture-tutorial-ready .btn-primary';
  await click('.game-tour button:nth-of-type(2)');
  await click(start);
  const consent = '#camera-consent:not([hidden]) #camera-enable';
  await until(() => evaluate(`Boolean(document.querySelector('${consent}'))`), 'standalone camera consent');
  await evaluate(`document.querySelector('${consent}').click()`);
  if (motor) await click(start);
  const stage = motor ? '.motor-cortex-rehab-phase-playing .motor-cortex-hand-cursor.is-visible' : '.gesture-battler-phase-calibration';
  await until(() => game(`Boolean(document.querySelector('${stage}')) && window.pwaTrackedFrames >= ${minimumHandFrames}`),
    `${gameId} reaches hand input and accepts ${minimumHandFrames} tracked frames`, 90000);
  assert.equal(await evaluate('window.nativeCameraPermissionVerified'), true);
  return game('window.pwaTrackedFrames');
}

export class PwaCacheBrowser {
  constructor({ send, runner, standaloneUrl, manifest }) {
    this.send = send;
    this.url = new URL(standaloneUrl);
    this.workerUrl = new URL('sw.js', this.url).href;
    this.handWorkerUrl = new URL('hand-worker-1.1.0.js', this.url).href;
    this.packageBase = new URL('package/', this.url).href;
    this.packageEntry = new URL(EncodePackagePath(manifest.entry), this.packageBase);
    this.manifest = manifest;
    this.targets = new Map();
    this.childFrames = new Set();
    this.requests = new Map();
    this.launches = [];
    this.sockets = new Set();
    // Cache.addAll can start before CDP enables Network on the unpaused worker.
    runner.on('connection', socket => this.sockets.add(socket));
  }

  TrackTransfer(request, response) {
    const launch = this.launch;
    if (!launch) return;
    const transfer = { id: `${this.launches.length}-${launch.wire.length + 1}`, url: request.url, verb: request.method,
      destination: request.headers['sec-fetch-dest'], range: request.headers.range, bytes: 0, done: false };
    launch.wire.push(transfer);
    launch.lastActivity = performance.now();
    // An outer SW response and its upstream HTTP response can carry the same ID.
    response.setHeader(transferHeader, transfer.id);
    response.once('close', () => {
      transfer.done = true;
      transfer.aborted = !response.writableFinished;
      launch.lastActivity = performance.now();
    });
    return transfer;
  }

  NetworkBytes() {
    return [...this.sockets].reduce((sum, socket) => sum + socket.bytesWritten, 0);
  }

  Begin(label) {
    this.launch = { label, startBytes: this.NetworkBytes(), lastActivity: performance.now(), records: [], wire: [], result: 'FAIL' };
    this.launches.push(this.launch);
  }

  Pass(frames, errors) {
    assert.deepEqual(errors, [], 'Browser errors during PWA cache acceptance.');
    this.launch.bytes = this.NetworkBytes() - this.launch.startBytes;
    this.launch.result = `PASS (${frames} tracked frames)`;
    this.launch = null;
  }

  Observe({ method, params, sessionId }) {
    if (method === 'Target.targetCreated' && params.targetInfo.type === 'service_worker') {
      void this.send('Target.attachToTarget', { targetId: params.targetInfo.targetId, flatten: true })
        .catch(error => { this.attachError = error; });
    }
    if (method === 'Target.attachedToTarget') this.targets.set(params.sessionId, params.targetInfo);
    if (method === 'Page.frameAttached') this.childFrames.add(params.frameId);
    if (method === 'Page.frameNavigated' && (params.frame.parentId || this.targets.get(sessionId)?.type === 'iframe')) {
      this.childFrames.add(params.frame.id);
    }
    if (method === 'Target.targetInfoChanged') {
      for (const [id, target] of this.targets) {
        if (target.targetId === params.targetInfo.targetId) this.targets.set(id, params.targetInfo);
      }
    }
    if (method === 'Target.detachedFromTarget') this.targets.delete(params.sessionId);
    if (!method?.startsWith('Network.')) return;
    const key = `${sessionId}:${params.requestId}`;
    const start = method === 'Network.requestWillBeSent';
    if (this.launch && (start || (method === 'Network.responseReceived' && !this.requests.has(key)))) {
      const { url, method: verb } = start ? params.request : params.response;
      if (/^https?:\/\//.test(url)) {
        const record = { url, verb, frameId: params.frameId, requestId: params.requestId,
          target: this.targets.get(sessionId)?.type, encodedDataLength: 0 };
        this.requests.set(key, record);
        this.launch.records.push(record);
      }
    }
    const record = this.requests.get(key);
    if (!record) return;
    if (this.launch) this.launch.lastActivity = performance.now();
    if (method === 'Network.responseReceived' || method === 'Network.responseReceivedExtraInfo') {
      const headers = params.response?.headers ?? params.headers ?? {};
      const entry = Object.entries(headers).find(([name]) => name.toLowerCase() === transferHeader);
      if (entry) record.transferId = entry[1];
    }
    if (method === 'Network.responseReceived') {
      const { fromServiceWorker, fromDiskCache, fromPrefetchCache, encodedDataLength, status } = params.response;
      record.status = status;
      record.fromServiceWorker = Boolean(fromServiceWorker);
      record.source = fromServiceWorker ? 'service worker' : 'network';
      if (!fromServiceWorker && (fromDiskCache || fromPrefetchCache || record.cached)) record.source = 'HTTP cache';
      record.encodedDataLength = encodedDataLength;
    }
    if (method === 'Network.requestServedFromCache') {
      record.cached = true;
      if (record.source === 'network') record.source = 'HTTP cache';
    }
    if (method === 'Network.loadingFinished') record.encodedDataLength = params.encodedDataLength;
    if (method === 'Network.loadingFailed') record.failure = params.errorText;
  }

  WorkerSession() {
    if (this.attachError) throw this.attachError;
    return [...this.targets].find(([, target]) => target.type === 'service_worker' && target.url === this.workerUrl)?.[0];
  }

  async Inventory({ evaluate, until }) {
    await until(() => evaluate(`(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      const active = registration?.active;
      return active?.state === 'activated' && active.scriptURL === ${JSON.stringify(this.workerUrl)}
        && active === navigator.serviceWorker.controller;
    })()`), 'active versioned service worker controlling the launcher', 120000);
    await until(() => this.WorkerSession(), 'CDP attached to the versioned service worker');
    const { cacheName, precacheUrls } = await evaluate('({ cacheName, precacheUrls })', { session: this.WorkerSession() });
    const cached = await evaluate(`(async () => {
      const name = ${JSON.stringify(cacheName)};
      if (!await caches.has(name)) return [];
      return (await (await caches.open(name)).keys()).map(request => request.url);
    })()`);
    const expected = new Set([
      ...precacheUrls,
      this.handWorkerUrl,
      ...this.manifest.files.map(file => this.url.pathname + 'package/' + EncodePackagePath(file.path)),
      ...['index.js', 'worker.js', 'hand_landmarker.task', 'wasm/vision_wasm_internal.wasm',
        'wasm/vision_wasm_nosimd_internal.wasm'].map(file => handRoot + file),
    ]);
    const urls = new Set(cached);
    const missing = [...expected].filter(path => !urls.has(new URL(path, this.url).href));
    assert.deepEqual(missing, [], `Missing precache entries in ${cacheName}: ${missing.join(', ')}`);
    this.cachedPaths = new Set(cached.map(url => new URL(url).pathname));
    console.log(`Verified ${precacheUrls.length} precache entries in ${cacheName}.`);
  }

  NetworkFirst(url) {
    const { origin, pathname, search } = new URL(url, this.url);
    if (origin !== this.url.origin) return false;
    if (search) return [this.url.pathname, this.url.pathname + 'package/' + EncodePackagePath(this.manifest.entry)].includes(pathname)
      && /^\?lang=(en|zh)$/.test(search);
    return pathname === this.url.pathname || pathname === this.url.pathname + 'manifest.webmanifest';
  }

  VerifyRelaunch() {
    const { records, wire } = this.launch;
    const navigation = records.find(record => record.target === 'page' && record.verb === 'GET'
      && record.url === this.url.href && record.fromServiceWorker && record.status === 200);
    assert.ok(navigation, 'The versioned navigation must receive a successful service worker response.');
    const failures = records.filter(record => (record.failure || record.status >= 400) && this.cachedPaths.has(new URL(record.url).pathname));
    assert.deepEqual(failures, [], 'Precached assets failed to load.');
    const workerFetches = records.filter(record => record.target === 'service_worker');
    assert.ok(workerFetches.some(record => record.url === this.url.href && record.status === 200),
      'CDP must observe the online navigation fetch on the service worker target.');
    assert.deepEqual(workerFetches.filter(record => !this.NetworkFirst(record.url)), [], 'Service worker fetched a cache-first asset.');
    const redownloads = [];
    const iframeTransfers = [];
    for (const transfer of wire) {
      const url = new URL(transfer.url, this.url);
      const packageAsset = url.href.startsWith(this.packageBase);
      const platformAsset = url.pathname.startsWith('/input/') || url.pathname.startsWith('/runtime/');
      const launcherAsset = url.pathname.startsWith(this.url.pathname) && !packageAsset && url.href !== this.workerUrl;
      if (this.NetworkFirst(url) || (!platformAsset && !launcherAsset && !this.cachedPaths.has(url.pathname))) continue;
      const responses = records.filter(record => record.transferId === transfer.id && record.url === url.href && record.source === 'network');
      if (packageAsset && url.pathname !== this.packageEntry.pathname
        && responses.length && responses.every(record => this.TargetLabel(record) === 'iframe')) {
        iframeTransfers.push({ url: transfer.url, bytes: transfer.bytes });
      } else {
        redownloads.push(transfer.url);
      }
    }
    if (iframeTransfers.length) {
      console.log('These subresource requests from the opaque sandbox iframe bypass the service worker and the HTTP cache.');
      console.table(iframeTransfers);
    }
    assert.deepEqual(redownloads, [], 'Cache-first assets reached the local runner on the second launch.');
  }

  async Run(browser) {
    const { evaluate, session, findGameSettings, until, errors } = browser;
    await this.Inventory(browser);
    this.Pass(await PlayHandGame(browser, this.manifest.gameId), errors);

    this.Begin('2 online');
    await this.send('Page.navigate', { url: 'about:blank' }, session);
    await until(() => evaluate("location.href === 'about:blank'"), 'previous launcher closed');
    const navigation = await this.send('Page.navigate', { url: this.url.href }, session);
    assert.ok(navigation.loaderId && !navigation.errorText, JSON.stringify(navigation));
    await until(() => evaluate(`location.href === ${JSON.stringify(this.url.href)}
      && document.querySelector('#game-frame')?.getAttribute('sandbox') === 'allow-scripts'`), 'fresh versioned launcher');
    await findGameSettings();
    const frames = await PlayHandGame(browser, this.manifest.gameId);
    // Brave may omit loadingFinished for HTTP-cache hits and page-to-worker handoffs.
    await until(() => this.launch.wire.every(transfer => transfer.done) && performance.now() - this.launch.lastActivity >= 300,
      'runner HTTP responses completed and CDP network events settled');
    this.VerifyRelaunch();

    const worker = this.WorkerSession();
    assert.ok(worker, 'Check the hand worker against the active release service worker.');
    const clients = await evaluate(`(async () => {
      const controlled = new Set((await self.clients.matchAll({ type: 'all' })).map(client => client.id));
      const visible = await self.clients.matchAll({ type: 'all', includeUncontrolled: true });
      return visible.map(client => ({ url: client.url, type: client.type, controlled: controlled.has(client.id) }));
    })()`, { session: worker });
    console.log('Second-launch clients visible to the release service worker:', clients);
    assert.ok(clients.some(client => client.type === 'worker' && client.url === this.handWorkerUrl && client.controlled),
      'The hand worker must be controlled by the versioned standalone service worker.');
    this.Pass(frames, errors);
  }

  TargetLabel(record) {
    if (record.target === 'service_worker') return 'sw';
    if (record.target === 'page' && this.childFrames.has(record.frameId)) return 'iframe';
    return record.target ?? 'unobserved';
  }

  ReportWarmTransfers({ records, wire }) {
    console.log('Second online launch, local runner response body bytes per request.');
    console.table(wire.map(transfer => {
      const matches = records.filter(record => record.transferId === transfer.id);
      const upstream = matches.find(record => record.source === 'network');
      const headersOnly = matches.find(record => !record.source);
      const forwarded = matches.find(record => record.fromServiceWorker);
      const url = new URL(transfer.url, this.url).href;
      const starts = records.filter(record => record.url === url && record.verb === transfer.verb && !record.source);
      const onlyStart = starts.length === 1 && wire.filter(hit => hit.url === transfer.url && hit.verb === transfer.verb).length === 1;
      let target = 'unobserved';
      if (upstream) target = this.TargetLabel(upstream);
      else if (headersOnly) target = this.TargetLabel(headersOnly) + ' (headers only)';
      else if (onlyStart) target = this.TargetLabel(starts[0]) + ' (start only)';
      const bytes = transfer.done && !transfer.aborted ? transfer.bytes : 'incomplete';
      return { url: transfer.url, bytes, target,
        fromServiceWorker: upstream?.fromServiceWorker ?? 'unobserved', 'SW forwarded to': forwarded ? this.TargetLabel(forwarded) : '',
        destination: transfer.destination ?? '', range: transfer.range ?? '' };
    }));
    const documents = records.filter(record => record.url === this.packageEntry.href && record.status);
    console.log('Second-launch package document:', documents.map(record => ({
      target: this.TargetLabel(record), status: record.status, source: record.source, fromServiceWorker: record.fromServiceWorker,
    })));
  }

  Report() {
    if (!this.launches.length) return;
    const warm = this.launches[1];
    if (warm) this.ReportWarmTransfers(warm);
    const failed = this.launches.find(launch => launch.result.startsWith('FAIL'));
    if (failed) {
      const { records, wire } = failed;
      console.error('Unfinished runner transfers:', wire.filter(transfer => !transfer.done || transfer.aborted));
      console.error('Failed CDP requests:', records.filter(record => record.failure || record.status >= 400));
    }
    console.log('Local runner HTTP bytes include headers. Hand frames use a simulated camera.');
    console.table(this.launches.map(launch => ({
      launch: launch.label,
      'network bytes': launch.bytes ?? this.NetworkBytes() - launch.startBytes,
      'CDP network bytes': launch.records.reduce((sum, record) => sum + (record.source === 'network' ? record.encodedDataLength : 0), 0),
      'SW-served count': launch.records.filter(record => record.fromServiceWorker).length,
      result: launch.result,
    })));
  }
}
