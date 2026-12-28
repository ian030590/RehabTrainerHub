import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { BuildOfficialGameRelease } from './publish-official-game.mjs';
import { HandleRequest } from '../apps/usergamerunner/functions/[[path]].js';
import { ContentTypeForPath } from '../apps/usergamerunner/functions/_lib/release.js';
import { accountApiHandlers, browserApiHandlers, CreateBrowserDatabase, ReadSavedGameRecord, VerifyRemotePreview } from './r2-browser-fixtures.mjs';
import { onRequestGet as listGames } from '../apps/rehabtrainerhub/functions/api/games.js';
import { CreateSessionForUser } from '../apps/rehabtrainerhub/functions/_lib/auth.js';

import { CheckAsteroidShield } from './asteroid-shield-browser.mjs';
import { CheckGestureBattler } from './gesture-battler-browser.mjs';
import { CheckMotorCortex } from './motor-cortex-browser.mjs';
import { PwaCacheBrowser } from './r2-pwa-cache-browser.mjs';
import { CheckOculomotor } from './oculomotor-browser.mjs';
import { LoadEyeCameraFixture } from './eye-camera-fixtures.mjs';
import { CheckGaborPatching } from './gabor-patching-browser.mjs';
import { CheckDrivingRehab } from './driving-rehab-r2-browser.mjs';
import { CheckReadingTraining } from './reading-training-browser.mjs';
import { CheckBrakeReaction } from './brake-reaction-browser.mjs';
import { CheckLineOrientation } from './line-orientation-browser.mjs';
import { CheckGlyphDiscrimination } from './glyph-discrimination-browser.mjs';
import { CheckVisualPerception } from './visual-perception-browser.mjs';
import { CheckDigitSearch } from './digit-search-browser.mjs';
import { CheckFindTheWord } from './find-the-word-browser.mjs';
import { CheckErrandsAlongTheWay } from './errands-along-the-way-browser.mjs';
import { CheckDailyMachines } from './daily-machines-browser.mjs';
import { CheckHearRead } from './hear-read-browser.mjs';
import { CheckRememberName } from './remember-name-browser.mjs';
import { CheckStoryRecall } from './story-recall-browser.mjs';
import { CheckHartChart } from './hart-chart-browser.mjs';
import { CheckMovingCard } from './moving-card-browser.mjs';
import { CheckBrainGame, brainGameSpecs } from './brain-r2-browser.mjs';
import { CheckEveryBall, microphoneFixtureScript } from './every-ball-response-browser.mjs';
import { CheckSeagullFlight } from './seagull-flight-browser.mjs';
import { CheckTongueCatch, FaceFixtureScript } from './tongue-catch-browser.mjs';
import { LoadGestureCameraFixtures } from './gesture-camera-fixtures.mjs';
import { CheckResultsPresentation } from './r2-game-results-browser.mjs';
import { CheckSettingsPresentation, CheckConfirmationPresentation } from './r2-game-ui-browser.mjs';
import { CreateGameCapture, PreviewCaptured } from './game-preview-capture.mjs';
const visionFixtures = {
  'brake-reaction': { check: CheckBrakeReaction },
  'line-orientation': { check: CheckLineOrientation, radio: 'mode' },
  'glyph-discrimination': { check: CheckGlyphDiscrimination, radio: 'level' },
  'visual-perception': { check: CheckVisualPerception, radio: 'stimulusType' },
  'digit-search': { check: CheckDigitSearch },
  'find-the-word': { check: CheckFindTheWord, radio: 'pictureCount', purpose: 'language' },
  'errands-along-the-way': { check: CheckErrandsAlongTheWay, radio: 'errandCount', purpose: 'memory' },
  'daily-machines': { check: CheckDailyMachines, radio: 'choices', purpose: 'higher-cognition' },
  'hear-read': { check: CheckHearRead, radio: 'mode', purpose: 'language' },
  'remember-name': { check: CheckRememberName, radio: 'people', purpose: 'memory' },
  'story-recall': { check: CheckStoryRecall, radio: 'words', purpose: 'memory' },
};
const gameIndex = process.argv.indexOf('--game');
const gameId = gameIndex < 0 ? 'drawing-defense' : process.argv[gameIndex + 1];
const visionFixture = Object.hasOwn(visionFixtures, gameId) ? visionFixtures[gameId] : null;
assert.ok(['hart-chart', 'driving-rehab', 'reading-training', 'gabor-patching', 'drawing-defense', 'asteroid-shield', 'gesture-battler', 'motor-cortex-rehab', 'moving-card', 'oculomotor-training', 'every-ball-response', 'tongue-catch', 'seagull-flight', ...Object.keys(visionFixtures), ...Object.keys(brainGameSpecs)].includes(gameId), 'Unknown browser game fixture');
const brainGame = Object.hasOwn(brainGameSpecs, gameId);
const specTrainer = brainGame ? (brainGameSpecs[gameId].trainer ?? 'brain') : 'brain';
const visionGame = ['hart-chart', 'driving-rehab', 'reading-training', 'gabor-patching', 'moving-card', 'oculomotor-training', 'seagull-flight'].includes(gameId) || Boolean(visionFixture && !visionFixture.purpose);
const handGame = ['gesture-battler', 'motor-cortex-rehab'].includes(gameId);
// Every Ball uses the container's pose and microphone proxies; it sits with the attention games.
const sensorGame = gameId === 'every-ball-response';
const brainPurpose = brainGame ? brainGameSpecs[gameId].purpose : sensorGame ? 'attention' : visionFixture?.purpose ?? null;
// Tongue Catch uses the container's face and tongue proxy and is the only mouth game.
const tongueGame = gameId === 'tongue-catch';
const phasePrefix = brainGame ? (brainGameSpecs[gameId].phasePrefix ?? gameId) : gameId;
const settingsPanel = visionFixture ? '.game-settings-dialog' : `.${phasePrefix}-phase-menu`;
const root = resolve(import.meta.dirname, '..');
// The Hub build embeds this origin from officialGameReleases.json; local runs swap it for the local runner.
const productionRunnerOrigin = new URL(JSON.parse(await readFile(resolve(root, 'apps/usergamerunner/package.json'), 'utf8')).homepage).origin;
const productionHub = process.argv.includes('--production-hub');
const remote = process.argv.includes('--remote') || productionHub;
const capturePreview = process.argv.includes('--capture-preview');
assert.ok(!capturePreview || !remote, 'Capture local candidates before requesting an immutable release.');
assert.ok(!capturePreview || !['--mobile', '--tablet', '--wide', '--full-hd', '--screen-3-2', '--windowed'].some(flag => process.argv.includes(flag)), 'Game previews use the desktop 16:9 viewport.');
const standalone = process.argv.includes('--standalone');
const lobby = process.argv.includes('--lobby');
const pwaCache = process.argv.includes('--pwa-cache');
assert.ok(!pwaCache || standalone, '--pwa-cache requires --standalone.');
assert.ok(!pwaCache || (!remote && handGame), '--pwa-cache uses a local gesture-battler or motor-cortex-rehab fixture.');
const sessionFailure = process.argv.includes('--session-failure');
const signedIn = process.argv.includes('--signed-in');
const localGuest = lobby && !remote && !signedIn;
const english = process.argv.includes('--english');
// --light and --dark show the run as a device set to that mode, in the page and in the sandboxed game frame.
const scheme = ['light', 'dark'].find(value => process.argv.includes('--' + value));
const schemeMedia = scheme ? { features: [{ name: 'prefers-color-scheme', value: scheme }] } : null;
// --hub-light and --hub-dark store that choice in the Hub first, so it can differ from the device's.
const hubTheme = ['light', 'dark'].find(value => process.argv.includes('--hub-' + value));
const viewportMode = process.argv.includes('--mobile') ? 'mobile' : process.argv.includes('--tablet') ? 'tablet' : 'desktop';
const movingCardScreenshots = resolve(root, '.tmp/moving-card-validation', `${standalone ? 'standalone' : 'lobby'}-${viewportMode}-${signedIn ? 'account' : 'guest'}${english ? '-en' : ''}${process.argv.includes('--wide') ? '-wide' : ''}${process.argv.includes('--windowed') ? '-windowed' : ''}`);
const rendererFailure = process.argv.includes('--renderer-failure');
const settingsMemory = process.argv.includes('--settings-memory');
const emulateTouch = viewportMode !== 'desktop' && (visionFixture || ['driving-rehab', 'ufov'].includes(gameId));
const output = resolve(process.env.HUB_OUTPUT_ROOT || resolve(root, 'apps/rehabtrainerhub/out'));
const runnerOutput = resolve(process.env.RUNNER_OUTPUT_ROOT || resolve(root, 'apps/usergamerunner/dist'));
if (handGame && !remote) {
  for (const file of ['index.js', 'worker.js']) assert.ok(existsSync(resolve(runnerOutput, 'input/hand-tracking-1.1.0', file)),
    'Build the runner hand input first; use RUNNER_OUTPUT_ROOT for a fixed browser snapshot.');
}
if (sensorGame && !remote) for (const input of ['pose-tracking-1.0.0', 'microphone-1.0.0']) assert.ok(existsSync(resolve(runnerOutput, `input/${input}/index.js`)),
  'Build the runner sensor inputs first; use RUNNER_OUTPUT_ROOT for a fixed browser snapshot.');
if (tongueGame && !remote) assert.ok(existsSync(resolve(runnerOutput, 'input/tongue-tracking-1.0.0/index.js')),
  'Build the runner tongue input first; use RUNNER_OUTPUT_ROOT for a fixed browser snapshot.');
const browserPath = process.env.BRAVE_BIN || [
  'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  ...['brave', 'msedge'],
].find(candidate => candidate.includes('/') ? existsSync(candidate) : spawnSync(candidate, ['--version'], { stdio: 'ignore', windowsHide: true }).status === 0);
assert.ok(browserPath, 'Install Brave or set BRAVE_BIN.');
assert.ok(existsSync(browserPath), 'Brave is required.');
const { manifest, files } = await BuildOfficialGameRelease(gameId);
const gameCatalog = JSON.parse(await readFile(resolve(root, 'apps/rehabtrainerhub/games', gameId, 'public/game.json'), 'utf8'));
if (remote && lobby && !standalone) await VerifyRemotePreview(manifest, gameCatalog, productionRunnerOrigin);
const handFixtures = handGame || sensorGame ? await LoadGestureCameraFixtures(root) : new Map();
if (gameId === 'oculomotor-training' && process.argv.includes('--gaze')) handFixtures.set('/__eye-test/portrait.jpg', await LoadEyeCameraFixture(root));
const facePortrait = tongueGame ? `data:image/jpeg;base64,${(await LoadEyeCameraFixture(root)).toString('base64')}` : null;
const unavailableTexture = rendererFailure ? manifest.files.find(file => file.path.startsWith('assets/ship-'))?.path : null;
assert.ok(!rendererFailure || unavailableTexture || ['driving-rehab', 'moving-card', 'gabor-patching', 'reading-training'].includes(gameId), 'Renderer failure fixture requires a supported game.');
const sqlite = new DatabaseSync(':memory:');
const migrations = resolve(root, 'apps/rehabtrainerhub/migrations');
for (const file of (await readdir(migrations)).filter(file => file.endsWith('.sql')).sort()) sqlite.exec(await readFile(resolve(migrations, file), 'utf8'));
const database = CreateBrowserDatabase(sqlite);
let revoked = false;
const catalog = { schemaVersion: 1, gameId: manifest.gameId, currentVersion: manifest.version,
  releases: { [manifest.version]: { contentSha256: manifest.contentSha256 } } };
const currentKey = `official-games/${gameId}/current.json`;
const releasePrefix = `releases/${gameId}/${manifest.version}/`;
const filesPrefix = releasePrefix + 'files/';
const currentEtag = () => createHash('md5').update(JSON.stringify(catalog)).digest('hex');
const bucket = {
  async list({ prefix }) {
    return { objects: currentKey.startsWith(prefix) ? [{ key: currentKey, etag: currentEtag() }] : [], truncated: false };
  },
  async get(key) {
    let bytes;
    if (key === currentKey) bytes = Buffer.from(JSON.stringify(catalog));
    if (key === releasePrefix + 'release.json') bytes = Buffer.from(JSON.stringify({ ...manifest, status: revoked ? 'revoked' : 'approved' }));
    if (key.startsWith(filesPrefix)) bytes = files.get(key.slice(filesPrefix.length));
    if (!bytes || (unavailableTexture && key === filesPrefix + unavailableTexture)) return null;
    return { ...(key === currentKey ? { etag: currentEtag() } : {}), size: bytes.length, body: bytes,
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      text: async () => bytes.toString('utf8'), json: async () => JSON.parse(bytes.toString('utf8')) };
  },
};
const environment = { REHAB_DB: database, GAME_RELEASE_BUCKET: bucket, ANONYMOUS_RECORDS_ENABLED: '1', AUTH_SESSION_SECRET: 'r2-browser-local-secret-abcdefghijklmnopqrstuvwxyz' };
const accountId = signedIn ? crypto.randomUUID() : null;
const guestSubjectId = '550e8400-e29b-41d4-a716-446655440000';
if (signedIn) sqlite.prepare('INSERT INTO app_users (id,display_name,created_at,updated_at) VALUES (?,?,?,?)')
  .run(accountId, 'Local browser account', new Date().toISOString(), new Date().toISOString());
const accountToken = signedIn ? await CreateSessionForUser(environment, { id: accountId }) : null;
const errors = [];
const requests = [];
const apiFailures = [];
let failFirstSave = true;
let saveAttempts = 0; let csvAttempts = 0; const csvObjects = new Map();
environment.OCULOMOTOR_DATA = {
 put: async (key,csv,options) => { if (csvObjects.has(key)) return null; csvObjects.set(key,{csv,customMetadata:options.customMetadata});return {key}; },
 get: async key => {const value=csvObjects.get(key);return value && {...value,text:async()=>value.csv};}
};
const rawCsvObjects = new Map();
environment.RAW_DATA = {
  put: async (key, csv, options) => { if (rawCsvObjects.has(key)) return null; rawCsvObjects.set(key, { csv, customMetadata: options.customMetadata }); return { key }; },
  get: async key => { const value = rawCsvObjects.get(key); return value && { ...value, text: async () => value.csv }; },
};
let sessionAttempts = 0;
let runnerOrigin;
let hubOrigin;
let browser;
let ws;
let hub;
let runner;
let cacheCheck;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)));
async function Respond(response, result, transfer) {
  response.writeHead(result.status, Object.fromEntries(result.headers));
  const body = result.body ? Buffer.from(await result.arrayBuffer()) : undefined;
  if (transfer && transfer.verb !== 'HEAD') transfer.bytes = body?.byteLength ?? 0;
  response.end(body);
}

try {
  runner = createServer((request, response) => {
    const transfer = cacheCheck?.TrackTransfer(request, response);
    void HandleRequest({ request: new Request(runnerOrigin + request.url, { method: request.method }), env: { GAME_RELEASE_BUCKET: bucket }, next: async () => {
      if (handFixtures.has(request.url)) return new Response(handFixtures.get(request.url), { headers: { 'Content-Type': 'image/jpeg' } });
      const path = resolve(runnerOutput, '.' + new URL(request.url, runnerOrigin).pathname);
      assert.ok(path.startsWith(runnerOutput + sep));
      const bytes = await readFile(path).catch(() => null);
      return bytes ? new Response(bytes, { headers: { 'Content-Type': path.endsWith('.wasm') ? 'application/wasm' : ContentTypeForPath(path), 'Access-Control-Allow-Origin': '*' } }) : new Response('Missing', { status: 404 });
    } })
      .then(result => Respond(response, result, transfer)).catch(error => { errors.push(String(error)); response.writeHead(500).end(); });
  });
  runnerOrigin = remote ? productionRunnerOrigin : await listen(runner);
  environment.GAME_RUNNER_ORIGIN = runnerOrigin;
  hub = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, hubOrigin);
      if (handFixtures.has(url.pathname)) { response.writeHead(200, { 'Content-Type': 'image/jpeg' }); response.end(handFixtures.get(url.pathname)); return; }
      if (signedIn && request.method === 'GET' && Object.hasOwn(accountApiHandlers, url.pathname)) {
        await Respond(response, await accountApiHandlers[url.pathname]({ request: new Request('https://trainerhub.cc' + url.pathname, { headers: request.headers }), env: environment }));
        return;
      }
      if (Object.hasOwn(browserApiHandlers, url.pathname) && request.method === 'POST') {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        const body = Buffer.concat(chunks);
        if (url.pathname.endsWith('sessions')) {
          sessionAttempts++;
          if (sessionFailure && sessionAttempts === 1) { response.writeHead(503).end('Retry'); return; }
        }
        if (url.pathname === '/api/oculomotor-data') { csvAttempts++; if (csvAttempts === 1) {response.writeHead(503).end('CSV retry');return;} }
        if (url.pathname === '/api/records') {
          saveAttempts++;
          if (failFirstSave) { failFirstSave = false; response.writeHead(503).end('Retry'); return; }
        }
        const headers = { ...request.headers, origin: 'https://trainerhub.cc', 'cf-connecting-ip': '127.0.0.88' };
        const apiRequest = new Request('https://trainerhub.cc' + url.pathname, { method: 'POST', headers, body });
        const result = await browserApiHandlers[url.pathname]({ request: apiRequest, env: environment });
        if (!result.ok) apiFailures.push({ path: url.pathname, status: result.status, body: await result.clone().text() });
        await Respond(response, result);
        return;
      }
      if (url.pathname.startsWith('/api/')) {
        const oldGame = { id: (visionGame || gameId === 'motor-cortex-rehab') ? `official-${gameId}` : 'old-drawing-defense', slug: gameId, title: 'Obsolete settings shell',
          summary: 'Legacy publication', trainer: brainPurpose ? specTrainer : tongueGame ? 'mouth' : visionGame ? 'vision' : 'motor', category: brainPurpose ?? (tongueGame ? 'oral' : (visionGame || gameId === 'motor-cortex-rehab') ? 'general' : 'upper-limb'), developerName: 'Sample author', updatedAt: '2026-10-08',
          release: { id: 'old-release', version: '1.0.0', contentSha256: 'a'.repeat(64), capabilities: ['pointer'],
            approvedAt: '2026-10-08', launchUrl: `${runnerOrigin}/games/${gameId}/1.0.0/`,
            installUrl: `${runnerOrigin}/games/${gameId}/1.0.0/`,
            settingsUrl: `${runnerOrigin}/games/${gameId}/1.0.0/package/settings.json` } };
        const currentGames = url.pathname === '/api/games' && (lobby || visionFixture)
          ? (await (await listGames({ request: new Request('https://trainerhub.cc/api/games'), env: environment })).json()).games : [];
        const body = url.pathname === '/api/games' ? { games: lobby ? [oldGame,
          { ...oldGame, id: 'reviewed-browser-game', slug: 'reviewed-browser-game', title: 'Reviewed game' },
          ...currentGames,
        ] : currentGames } : { records: [], error: 'Unauthorized' };
        response.writeHead(url.pathname === '/api/games' ? 200 : 401, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
        return;
      }
      const path = resolve(output, '.' + decodeURIComponent(url.pathname));
      assert.ok(path.startsWith(output));
      let source;
      let actual = path;
      try { source = await readFile(path); } catch {
        actual = url.pathname.endsWith('/') ? resolve(path, 'index.html') : path + '.html';
        source = await readFile(actual);
      }
      if (/\.(js|html)$/.test(actual)) source = Buffer.from(source.toString('utf8').replaceAll(productionRunnerOrigin, runnerOrigin));
      response.writeHead(200, { 'Content-Type': ContentTypeForPath(actual) }).end(source);
    } catch (error) { response.writeHead(404).end(String(error)); }
  });
  hubOrigin = await listen(hub);
  const debugProbe = createServer();
  const debugUrl = await listen(debugProbe);
  const debugPort = new URL(debugUrl).port;
  await new Promise(resolve => debugProbe.close(resolve));
  const profile = resolve(root, '.tmp', `r2-browser-${process.pid}-${crypto.randomUUID()}`);
  await mkdir(profile, { recursive: true });
  if (gameId === 'moving-card') await mkdir(movingCardScreenshots, { recursive: true });
  browser = spawn(browserPath, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--remote-allow-origins=*',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    ...((handGame || sensorGame || tongueGame || gameId === 'oculomotor-training') ? ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] : []),
    ...(sensorGame || tongueGame ? ['--autoplay-policy=no-user-gesture-required'] : []),
    `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  let connection;
  for (let attempt = 0; attempt < 400; attempt++) {
    try { connection = await (await fetch(debugUrl + '/json/version')).json(); break; } catch { await wait(100); }
  }
  assert.ok(connection, 'Browser debugger did not start.');
  ws = new WebSocket(connection.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  let id = 0;
  const pending = new Map();
  const contexts = [];
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const commandId = ++id;
    const timer = setTimeout(() => { pending.delete(commandId); console.error('Browser diagnostics:', JSON.stringify({errors,requests:requests.slice(-18)})); reject(new Error(`Browser command timed out: ${method} ${params.expression?.slice(0, 120) ?? ''}`)); }, 20000);
    timer.unref();
    pending.set(commandId, { resolve, reject, timer });
    ws.send(JSON.stringify({ id: commandId, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const standaloneUrl = `${runnerOrigin}/games/${gameId}/${manifest.version}/${english ? '?lang=en' : ''}`;
  if (pwaCache) cacheCheck = new PwaCacheBrowser({ send, runner, standaloneUrl, manifest });
  const eyeProbe = `if (location.pathname.startsWith('/input/eye-tracking-1.1.0/')) {
 const acquire=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
 navigator.mediaDevices.getUserMedia = async () => {
 const permitted=await acquire({video:true,audio:false});permitted.getTracks().forEach(track=>track.stop());window.nativeCameraPermissionVerified=true;
 const image=new Image(); image.src=location.origin+'/__eye-test/portrait.jpg';await image.decode();
 const canvas=document.createElement('canvas'); canvas.width=640;canvas.height=480;const context=canvas.getContext('2d');
 const draw=()=>{context.fillStyle='white';context.fillRect(0,0,640,480);context.drawImage(image,128,0,384,480);window.eyeFixtureRaf=requestAnimationFrame(draw);};draw();
 const stream=canvas.captureStream(30);window.eyeFixtureStream=stream;return stream;
 };
}`;
  const drivingProbe = `
    window.drivingNativeGamepadCheck = (() => { try { navigator.getGamepads(); return 'allowed'; } catch(error) { return error.name; } })();
    ${rendererFailure ? "const context = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function(type,...args) { if(type === '2d' && this.dataset?.drivingView === 'main' && !window.allowRendererRetry) throw new Error('Simulated canvas failure'); return context.call(this,type,...args); };" : ''}
  `;
  const pixiProbe = gameId === 'driving-rehab' ? drivingProbe : `window.__PIXI_APP_INIT__ = app => {
    window.${gameId === 'reading-training' ? 'reading' : gameId === 'gabor-patching' ? 'gabor' : gameId === 'moving-card' ? 'movingCard' : 'asteroid'}PixiApp = app;
    ${rendererFailure && ['driving-rehab', 'moving-card', 'gabor-patching', 'reading-training'].includes(gameId) ? "if (!window.allowRendererRetry) throw new Error('Simulated Pixi initialization failure');" : ''}
  };`;
  ws.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    cacheCheck?.Observe(message);
    if (message.method === 'Page.javascriptDialogOpening') {
      errors.push(`Unexpected browser dialog: ${message.params.message}`);
      void send('Page.handleJavaScriptDialog',{accept:true},message.sessionId);
    }
    if (message.id) {
      const promise = pending.get(message.id);
      clearTimeout(promise?.timer);
      pending.delete(message.id);
      if (message.error) promise?.reject(new Error(JSON.stringify(message.error))); else promise?.resolve(message.result);
    }
    if (message.method === 'Runtime.executionContextCreated') contexts.push({ ...message.params.context, session: message.sessionId });
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    if (gameId === 'driving-rehab' && message.method === 'Runtime.consoleAPICalled') {
      const text = message.params.args.map(argument => argument.value ?? argument.description ?? '').join(' ');
      if (/Couldn't load texture|Unable to load driving sprites/.test(text)) errors.push(text);
    }
    if (message.method === 'Network.requestWillBeSent') requests.push(message.params.request.url);
    if (message.method === 'Fetch.requestPaused') {
      void (async () => {
        const request = message.params.request;
        const path = new URL(request.url);
        const fixture = handFixtures.get(path.pathname);
        if (fixture) {
          await send('Fetch.fulfillRequest', { requestId: message.params.requestId, responseCode: 200,
            responseHeaders: [{ name: 'Content-Type', value: 'image/jpeg' }], body: fixture.toString('base64') }, message.sessionId);
          return;
        }
        if (localGuest && path.pathname.startsWith('/api/auth/')) {
          await send('Fetch.fulfillRequest', { requestId: message.params.requestId, responseCode: 401,
            responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: hubOrigin }, { name: 'Access-Control-Allow-Credentials', value: 'true' }],
            body: '' }, message.sessionId);
          return;
        }
        const response = await fetch(hubOrigin + path.pathname + path.search, { method: request.method,
          headers: request.headers, ...(request.postData ? { body: request.postData } : {}) });
        await send('Fetch.fulfillRequest', { requestId: message.params.requestId, responseCode: response.status,
          responseHeaders: Array.from(response.headers, ([name, value]) => ({ name, value })),
          body: Buffer.from(await response.arrayBuffer()).toString('base64') }, message.sessionId);
      })().catch(error => errors.push(String(error)));
    }
    if (message.method === 'Target.attachedToTarget') {
      void (async () => {
        const { sessionId: childSession, targetInfo, waitingForDebugger } = message.params;
        const isIframe = targetInfo.type === 'iframe';
        if (waitingForDebugger && !isIframe) await send('Runtime.runIfWaitingForDebugger', {}, childSession);
        await Promise.all([send('Runtime.enable', {}, childSession), send('Network.enable', {}, childSession),
          pwaCache && isIframe && send('Page.enable', {}, childSession)]);
        if (gameId === 'oculomotor-training' && process.argv.includes('--gaze')) await send('Fetch.enable', { patterns: [{urlPattern:'*/__eye-test/*',requestStage:'Request'}] }, childSession);
        if (schemeMedia && isIframe) await send('Emulation.setEmulatedMedia', schemeMedia, childSession);
        // UFOV reads touch support once when it mounts, so its paused iframe gets touch emulation before any script runs.
        if (emulateTouch && isIframe) {
          await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, childSession);
        }
        if (['driving-rehab', 'reading-training', 'gabor-patching', 'asteroid-shield', 'moving-card', 'oculomotor-training'].includes(gameId) && isIframe) {
          await send('Page.enable', {}, childSession);
          await send('Page.addScriptToEvaluateOnNewDocument', {
            source: gameId === 'oculomotor-training' && process.argv.includes('--gaze') ? eyeProbe : pixiProbe, runImmediately: true,
          }, childSession);
        }
        if (waitingForDebugger && isIframe) await send('Runtime.runIfWaitingForDebugger', {}, childSession);
      })().catch(error => {
        // A target can stop before its enable commands finish.
        if (!/Inspected target navigated or closed|Session with given id not found/.test(error.message)) errors.push(String(error));
      });
    }
  });
  const target = await send('Target.createTarget', { url: 'about:blank' });
  const attached = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
  const session = attached.sessionId;
  const pauseIframe = Boolean(emulateTouch) || ['driving-rehab', 'reading-training', 'gabor-patching', 'asteroid-shield', 'moving-card', 'oculomotor-training', 'ufov'].includes(gameId);
  await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: pauseIframe, flatten: true,
    ...(pwaCache ? { filter: [{ type: 'service_worker', exclude: true }, {}] } : {}),
    ...(pauseIframe ? { filter: [{ type: 'iframe' }, { exclude: true }] } : {}),
  }, session);
  await send('Runtime.enable', {}, session);
  await send('Network.enable', {}, session);
  await send('Page.enable', {}, session);
  if (schemeMedia) await send('Emulation.setEmulatedMedia', schemeMedia, session);
  if (pwaCache) await send('Target.setDiscoverTargets', { discover: true, filter: [{ type: 'service_worker' }, { exclude: true }] });
  if (handGame || sensorGame) await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    if (window === window.top && location.origin === ${JSON.stringify(standalone ? runnerOrigin : remote ? 'https://trainerhub.cc' : hubOrigin)}) {
      const fixtureImages = ${JSON.stringify(Object.fromEntries([...handFixtures].map(([path, bytes]) => [path.split('/').at(-1).replace('.jpg', ''), 'data:image/jpeg;base64,' + bytes.toString('base64')])))};
      const nativeGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async () => {
        const nativeStream = await nativeGetUserMedia({video:true,audio:false});
        nativeStream.getTracks().forEach(track=>track.stop());
        window.nativeCameraPermissionVerified=true;
        let image = new Image(); image.src = fixtureImages.pointing_up; image.fixtureName='pointing_up'; await image.decode();
        const canvas = document.createElement('canvas'); canvas.width=720;canvas.height=720;
        const context=canvas.getContext('2d');
        window.handFixtureOffset={x:0,y:0};
        const draw = () => {const sx=image.fixtureName==='right_hands'?360:0;const width=image.width-sx;const scale=Math.min(canvas.width/width,canvas.height/image.height);context.fillStyle='white';context.fillRect(0,0,canvas.width,canvas.height);context.save();const mirror=${process.argv.includes('--left')};if(mirror){context.translate(canvas.width,0);context.scale(-1,1);}context.drawImage(image,sx,0,width,image.height,(canvas.width-width*scale)/2+(mirror?-1:1)*window.handFixtureOffset.x*canvas.width,(canvas.height-image.height*scale)/2+window.handFixtureOffset.y*canvas.height,width*scale,image.height*scale);context.restore();};draw();
        window.setHandFixture = async name => {const next=new Image();next.src=fixtureImages[name];next.fixtureName=name;await next.decode();image=next;};
        const stream=canvas.captureStream(15);window.handFixtureStream=stream;
        const timer=setInterval(()=>{if(stream.getTracks().every(track=>track.readyState==='ended'))clearInterval(timer);else draw();},66);
        return stream;
      };
    }
  ` }, session);
  if (sensorGame) await send('Page.addScriptToEvaluateOnNewDocument', { source: microphoneFixtureScript }, session);
  if (tongueGame) await send('Page.addScriptToEvaluateOnNewDocument', { source: FaceFixtureScript(facePortrait) }, session);
  if (['driving-rehab', 'reading-training', 'gabor-patching', 'asteroid-shield', 'moving-card', 'oculomotor-training'].includes(gameId)) await send('Page.addScriptToEvaluateOnNewDocument', {
    source: gameId === 'oculomotor-training' && process.argv.includes('--gaze') ? eyeProbe : pixiProbe,
  }, session);
  if (remote || localGuest || (handGame && !pwaCache) || (gameId === 'oculomotor-training' && process.argv.includes('--gaze'))) await send('Fetch.enable', { patterns: [
    ...(remote ? [{ urlPattern: productionHub ? 'https://trainerhub.cc/api/*' : 'https://trainerhub.cc/*', requestStage: 'Request' }] : []),
    // The local page asks the production origin who is signed in. Answer here instead.
    ...(localGuest ? [{ urlPattern: 'https://trainerhub.cc/api/auth/*', requestStage: 'Request' }] : []),
    ...(handGame ? [{ urlPattern: '*/__hand-test/*', requestStage: 'Request' }] : []),
    ...(gameId === 'oculomotor-training' && process.argv.includes('--gaze') ? [{urlPattern:'*/__eye-test/*',requestStage:'Request'}] : []),
  ] }, session);
  // Production keeps Turnstile enabled; this fixture only submits to intercepted local APIs.
  if (productionHub) await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    if (window === window.top) {
      const widgets = new Map(); let nextWidget = 0;
      window.turnstile = {
        render: (_container, options) => { const id = String(++nextWidget); widgets.set(id, options); return id; },
        execute: id => queueMicrotask(() => widgets.get(id)?.callback('local-record-test-token')),
        remove: id => widgets.delete(id), reset: () => {},
      };
    }
  ` }, session);
  // Use a fixed eye-game display: browser chrome must not turn the windowed viewport into a false monitor measurement.
  if ((capturePreview || gameId === 'oculomotor-training') && !['--wide', '--mobile', '--tablet', '--screen-3-2'].some(flag => process.argv.includes(flag)))
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, screenWidth: 1280, screenHeight: 720, deviceScaleFactor: 1, mobile: false }, session);
  if (process.argv.includes('--wide')) await send('Emulation.setDeviceMetricsOverride', { width: 1320, height: 713, deviceScaleFactor: 1, mobile: false }, session);
  if (process.argv.includes('--full-hd')) await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, screenWidth: 1920, screenHeight: 1080, deviceScaleFactor: 1, mobile: false }, session);
  if (process.argv.includes('--screen-3-2')) await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, screenWidth: 1440, screenHeight: 960, deviceScaleFactor: 1, mobile: false }, session);
  if (process.argv.includes('--mobile')) await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, session);
  // --narrow with --mobile is the smallest phone width the panels support.
  if (process.argv.includes('--narrow')) await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: true }, session);
  if (process.argv.includes('--tablet')) await send('Emulation.setDeviceMetricsOverride', { width: 820, height: 1180, deviceScaleFactor: 1, mobile: false }, session);
  // A phone or tablet has touch in the whole page, not only in the game iframe.
  if (emulateTouch) {
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, session);
  }
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `try {
    localStorage.setItem('rehab_hub_tour_seen','1');
    ${hubTheme ? `localStorage.setItem('rehabtrainerhub.theme', ${JSON.stringify(hubTheme)});` : ''}
    localStorage.setItem('rehab-trainer-hub-language', ${JSON.stringify(english ? 'en' : 'zh')});
    localStorage.setItem('rehabtrainerhub.subject-id.v1', ${JSON.stringify(guestSubjectId)});
    ${signedIn ? `localStorage.setItem('rehabtrainerhub.auth.token', ${JSON.stringify(accountToken)});` : ''}
  } catch {}` }, session);
  cacheCheck?.Begin('1 online');
  await send('Page.navigate', { url: standalone ? standaloneUrl : (remote ? 'https://trainerhub.cc' : hubOrigin) + (lobby ? '/' : `/train/?module=${brainPurpose ? specTrainer : tongueGame ? 'mouth' : visionGame ? 'vision' : 'motor'}%3A${gameId}`) }, session);
  await send('Target.activateTarget', { targetId: target.targetId });
  const evaluate = async (expression, context) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true, ...(context ? { contextId: context.id } : {}) }, context?.session || session);
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const until = async (action, label, timeout = 20000) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      try { if (await action()) return; } catch (error) {
        if (!/Inspected target navigated or closed|Cannot find context/.test(error.message)) throw error;
      }
      await wait(100);
    }
    const bodies = [];
    for (const context of contexts.filter(context => context.auxData?.isDefault)) {
      try { bodies.push(await evaluate('document.body.innerText.slice(0,6000)', context)); } catch {}
    }
    throw new Error(`Timed out: ${label}\n${JSON.stringify(apiFailures)}\n${errors.join('\n')}\n${bodies.join('\n')}`);
  };
  let lobbyScrollState;
  const selectLobbyGame = async (minimumCatalogRequests = 1) => {
    await until(() => evaluate('Boolean(document.querySelector(".module-search input"))'), 'lobby search ready');
    await until(async () => requests.filter(url => new URL(url).pathname === '/api/games').length >= minimumCatalogRequests, 'the hydrated lobby requests its catalog');
    const title = gameCatalog.copy[english ? 'en' : 'zh-TW'].title;
    await evaluate(`(() => {const input=document.querySelector('.module-search input');input.focus();input.select();})()`);
    await send('Input.insertText', { text: title }, session);
    await until(() => evaluate(`(() => {const card=document.querySelector('.module-card[data-runtime-id=${gameId}]');return card && !card.querySelector('button').disabled && /\\/(?:games\\/${gameId}\\/${manifest.version}\\/package|assets\\/game-previews\\/${gameId})\\/preview\\.webp$/.test(card.querySelector('img')?.src);})()`), 'search finds the approved game in the paginated lobby');
  };
  if (lobby && !standalone) {
    await selectLobbyGame();
    assert.equal(await evaluate(`document.querySelectorAll(".module-card[data-runtime-id=${gameId}]").length`), 1);
    assert.match(await evaluate(`document.querySelector(".module-card[data-runtime-id=${gameId}] .module-subcategory-tag").textContent`), brainPurpose ? { attention: english ? /attention/i : /注意力/, memory: english ? /memory/i : /記憶/, vision: english ? /vision/i : /視覺/, language: english ? /language/i : /語言/, 'higher-cognition': english ? /higher cognition/i : /高階認知/ }[brainPurpose] : tongueGame ? (english ? /oral/i : /口腔/) : visionGame ? (english ? /vision/i : /視覺/) : (english ? /upper/i : /上肢動作/));
    await evaluate(`document.querySelector(".module-card[data-runtime-id=${gameId}]").scrollIntoView()`);
    await until(() => evaluate(`(() => { const image = document.querySelector(".module-card[data-runtime-id=${gameId}] img"); return image?.complete && image.naturalWidth > 0; })()`), 'game-owned preview loaded');
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.module-card[data-runtime-id=${gameId}] img')).objectFit`), 'contain', 'The Hub shows the entire gameplay screenshot, including edge controls.');
    assert.ok([`/assets/game-previews/${gameId}/preview.webp`, `/games/${gameId}/${manifest.version}/package/preview.webp`]
      .includes(new URL(await evaluate(`document.querySelector(".module-card[data-runtime-id=${gameId}] img").src`)).pathname));
    if (gameId === 'moving-card') {
      const screenshot = await send('Page.captureScreenshot', { format: 'png' }, session);
      await writeFile(resolve(movingCardScreenshots, 'lobby.png'), Buffer.from(screenshot.data, 'base64'));
    }
    lobbyScrollState = await evaluate('({top:scrollY,overflow:getComputedStyle(document.documentElement).overflowY})');
    await evaluate(`document.querySelector(".module-card[data-runtime-id=${gameId}] button").click()`);
    await until(() => sessionAttempts > 0, 'lobby selects an approved R2 session before loading settings');
  }
  if (sessionFailure && !standalone) {
    await until(() => evaluate('Boolean(document.querySelector("dialog [role=alert]"))'), 'session failure feedback');
    assert.equal(await evaluate('document.querySelectorAll("dialog iframe").length'), 0, 'Unavailable sessions must not mount an unbound game.');
    // The retry button stands after the message and the way back to the lobby.
    await evaluate('document.querySelector("dialog .training-loading-stage button:last-child").click()');
  }
  await until(() => evaluate('Boolean(document.querySelector("iframe"))'), 'Hub game iframe');
  console.log('Hub iframe ready.');
  if (!standalone) {
    // Reduced motion turns the gutter release into a one-frame width transition.
    await until(() => evaluate("document.querySelector('dialog[open]')?.getAnimations().every(animation => animation.playState !== 'running')"), 'Hub game dialog animations settled before viewport measurement');
    const layout = await evaluate(`(() => {
      const frame = document.querySelector('dialog iframe').getBoundingClientRect();
      const documentWidth = document.documentElement.clientWidth;
      return { width: innerWidth, documentWidth, overflow: getComputedStyle(document.documentElement).overflowY,
        frameLeft: frame.left, frameRight: frame.right, scrollbarWidth: innerWidth - documentWidth };
    })()`);
    assert.equal(layout.scrollbarWidth, 0, `A game overlay must not retain the lobby scrollbar: ${JSON.stringify(layout)}`);
    assert.ok(['hidden', 'clip'].includes(layout.overflow), 'The lobby must stop scrolling while the game overlay is open.');
    assert.ok(Math.abs(layout.frameLeft - (layout.documentWidth - layout.frameRight)) <= 1,
      `The game frame must be horizontally centered in the visible viewport: ${JSON.stringify(layout)}`);
    console.log(`Hub overlay viewport passed: ${JSON.stringify(layout)}`);
  }
  assert.equal(await evaluate('document.querySelector("iframe").getAttribute("sandbox")'), 'allow-scripts');
  if (!standalone) assert.equal(new URL(await evaluate('document.querySelector("iframe").src')).pathname,
    `/games/${gameId}/${manifest.version}/package/index.html`, 'Load the session-selected game directly without the legacy launcher.');
  let gameContext;
  const findGameSettings = () => until(async () => {
    for (const context of contexts.filter(context => context.auxData?.isDefault)) {
      try { if (await evaluate(`Boolean(document.querySelector("${settingsPanel} form ${gameId === 'driving-rehab' || tongueGame ? 'input' : brainGame || visionFixture ? ':is(input, select)' : 'select'}"))`, context)) { gameContext = context; return true; } } catch {}
    }
    return false;
  }, 'game-owned settings');
  await findGameSettings();
  console.log('Game settings ready.');
  if ((scheme || hubTheme) && existsSync(resolve(root, 'apps/rehabtrainerhub/games', gameId, 'runtime/theme.ts'))) {
    const expected = standalone ? scheme : hubTheme ?? scheme;
    const shown = await evaluate(`getComputedStyle(document.querySelector(".game-settings-dialog, .training-panel")).colorScheme`, gameContext);
    if (expected) assert.equal(shown, expected, 'The settings panel uses the Hub choice, or the device setting on its own.');
    console.log(`Panel theme: ${shown} (Hub ${standalone ? 'absent' : hubTheme ?? 'system'}, device ${scheme ?? 'default'}).`);
  }
  if (settingsMemory) {
    // The container (Hub page or standalone launcher) keeps confirmed settings in its own localStorage.
    const storageKey = `trainerhub.game-settings/v1:${gameId}`;
    const radioName = gameId === 'ufov' ? 'mode' : visionFixture?.radio;
    const settingSelector = tongueGame ? '[name=durationSec]' : radioName ? `[name=${radioName}]:checked` : 'select';
    const setting = `document.querySelector("${settingsPanel} form ${settingSelector}")`;
    if (gameId === 'driving-rehab') {
      await until(async () => {
        if (await evaluate(`!document.querySelector('[name=controlMode] option[value=arrow]').disabled`, gameContext)) return true;
        await evaluate(`document.querySelector('form .btn-ghost').focus()`, gameContext);
        await send('Input.dispatchKeyEvent', { type:'keyDown',key:'k',code:'KeyK',windowsVirtualKeyCode:75 }, gameContext.session || session);
        await send('Input.dispatchKeyEvent', { type:'keyUp',key:'k',code:'KeyK',windowsVirtualKeyCode:75 }, gameContext.session || session);
        return false;
      }, 'keyboard ready before remembering settings');
    }
    const chosen = await evaluate(radioName ? `(() => {
      const radio = document.querySelector('${settingsPanel} form [name=${radioName}]:not(:checked)');
      radio.click();
      return radio.value;
    })()` : tongueGame ? `(() => {
      const input = ${setting};
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, input.max);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return input.max;
    })()` : `(() => {
      const select = ${setting};
      const option = [...select.options].reverse().find(item => item.value !== select.value && !item.disabled);
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, option.value);
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return option.value;
    })()`, gameContext);
    await until(() => evaluate(`${setting}.value === ${JSON.stringify(chosen)}`, gameContext), 'setting changed');
    assert.equal(await evaluate(`localStorage.getItem(${JSON.stringify(storageKey)})`), null, 'Nothing is stored before confirming.');
    const confirmButton = `document.querySelector("${settingsPanel} .config-actions .btn-primary, ${settingsPanel} form .btn-primary")`;
    // Some games enable confirm only after their resources load.
    await until(() => evaluate(`!${confirmButton}.disabled`, gameContext), 'confirm enabled', 60000);
    await evaluate(`${confirmButton}.click()`, gameContext);
    await until(() => evaluate(`localStorage.getItem(${JSON.stringify(storageKey)}) !== null`), 'confirmed settings stored by the container');
    const stored = JSON.parse(await evaluate(`localStorage.getItem(${JSON.stringify(storageKey)})`));
    assert.ok(Object.values(stored).map(String).includes(chosen), `Stored settings include the chosen value ${chosen}: ${JSON.stringify(stored)}`);
    assert.equal(await evaluate('(() => { try { localStorage.length; return "available"; } catch { return "blocked"; } })()', gameContext), 'blocked',
      'The sandboxed game itself has no storage access.');
    const catalogRequestsBeforeReload = requests.filter(url => new URL(url).pathname === '/api/games').length;
    await send('Page.reload', { ignoreCache: true }, session);
    gameContext = null;
    await wait(500);
    if (lobby && !standalone) {
      await selectLobbyGame(catalogRequestsBeforeReload + 1);
      await until(() => evaluate(`(() => {const button=document.querySelector('.module-card[data-runtime-id=${gameId}] button');const image=document.querySelector('.module-card[data-runtime-id=${gameId}] img');return button && !button.disabled && /\\/(?:games\\/${gameId}\\/${manifest.version}\\/package|assets\\/game-previews\\/${gameId})\\/preview\\.webp$/.test(image?.src);})()`), 'approved lobby card after reload');
      await evaluate(`document.querySelector(".module-card[data-runtime-id=${gameId}] button").click()`);
    }
    await findGameSettings();
    await until(() => evaluate(`${setting}.value === ${JSON.stringify(chosen)}`, gameContext), 'saved setting restored after reload', 10000);
    console.log(`Settings memory passed (${standalone ? 'standalone launcher' : 'Hub'}): ${JSON.stringify(stored)}`);
  }
  if (!standalone && !settingsMemory) {
    assert.equal(sessionAttempts, sessionFailure ? 2 : 1, 'Select and bind the approved version before presenting settings.');
    catalog.releases['9.0.0'] = { contentSha256: manifest.contentSha256 };
    catalog.currentVersion = '9.0.0';
  }
  const game = expression => evaluate(expression, gameContext);
  const previewFolder = resolve(root, '.tmp/game-preview-captures', gameId);
  if (capturePreview) await mkdir(previewFolder, { recursive: true });
  const previewPhase = process.argv.includes('--preview-phase') ? process.argv[process.argv.indexOf('--preview-phase') + 1]
    : ({ 'gesture-battler': 'combat', 'driving-rehab': 'gameplay-moving', 'motor-cortex-rehab': 'playing-laser',
      'every-ball-response': 'playing', 'tongue-catch': 'playing', 'seagull-flight': 'playing', 'ufov': 'gameplay-direction', 'reaction-time': 'go',
      'tic-tac-toe': 'gameplay-progress', connect4: 'gameplay-progress', hex: 'gameplay-progress', 'dots-and-boxes': 'gameplay-progress',
      'memory-match': 'gameplay-progress', 'digit-span': 'answer' }[gameId] ?? 'gameplay');
  // UFOV draws its direction ring on a black field; the crop lets the ring fill the lobby card.
  const previewCrop = { ufov: { left: 208, top: 117, width: 864, height: 486 } }[gameId];
  const layoutAudit = process.argv.includes('--layout-audit') ? { gameId, viewportMode } : undefined;
  const makeCapture = folder => CreateGameCapture({ folder: capturePreview ? previewFolder : folder, send, session, frameSession: gameContext.session, game, layoutAudit,
    preview: capturePreview ? { gameId, version: manifest.version, phase: previewPhase, crop: previewCrop,
      output: resolve(root, 'apps/rehabtrainerhub/games', gameId, 'public/preview.webp') } : undefined });
  assert.equal(await game('document.fullscreenElement'), null, 'Settings must remain outside fullscreen for every R2 game.');
  await CheckSettingsPresentation(game);
  if (layoutAudit && !capturePreview) await makeCapture(profile)('settings');
  else {
    const settingsScreenshot = await send('Page.captureScreenshot', { format: 'png' }, session);
    await writeFile(resolve(profile, 'settings.png'), Buffer.from(settingsScreenshot.data, 'base64'));
  }
  const checkSpotlight = async selector => {
    const state = await game(`(() => {
      const spotlight = document.querySelector('.game-tour-spotlight');
      if (!spotlight) return null;
      const rect = element => { const { left, top, right, bottom } = element.getBoundingClientRect(); return { left, top, right, bottom }; };
      const style = getComputedStyle(spotlight);
      return { target: rect(document.querySelector(${JSON.stringify(selector)})), spotlight: rect(spotlight),
        panel: rect(document.querySelector('.game-tour')), width: innerWidth, height: innerHeight,
        shadow: style.boxShadow, outline: style.outlineStyle, pointerEvents: style.pointerEvents };
    })()`);
    assert.ok(state, 'Tutorial must leave a spotlight over the current target.');
    for (const edge of ['left', 'top']) assert.ok(state.spotlight[edge] <= state.target[edge] + 1, `${selector}: spotlight ${edge}`);
    for (const edge of ['right', 'bottom']) assert.ok(state.spotlight[edge] >= state.target[edge] - 1, `${selector}: spotlight ${edge}`);
    assert.notEqual(state.shadow, 'none', 'The area outside the target must be dimmed.');
    assert.equal(state.outline, 'solid', 'The current target must have a visible ring.');
    assert.equal(state.pointerEvents, 'none', 'The spotlight must preserve tutorial navigation.');
    assert.ok(state.panel.left >= 0 && state.panel.top >= 0 && state.panel.right <= state.width + 1 && state.panel.bottom <= state.height + 1, 'Tutorial controls must stay within the viewport.');
    return state;
  };
  if (cacheCheck) {
    await cacheCheck.Run({ evaluate, game, findGameSettings, until, session, errors });
  } else if (settingsMemory) {
    console.log('Settings memory check complete.');
  } else if (process.argv.includes('--revoke')) {
    revoked = true;
    await evaluate("window.dispatchEvent(new Event('online'))");
    await until(() => evaluate('!document.querySelector("dialog iframe") && Boolean(document.querySelector("dialog [role=alert]"))'), 'revoked game removed');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM training_records').get().count, 0);
    console.log('Revoked R2 release removed; no result saved.');
  } else if (gameId === 'driving-rehab') {
    const screenshots = resolve(root, '.tmp/driving-rehab-validation', `${standalone ? 'standalone' : 'lobby'}-${viewportMode}-${signedIn ? 'account' : 'guest'}${english ? '-en' : ''}${process.argv.includes('--windowed') ? '-windowed' : ''}`);
    await mkdir(screenshots, { recursive: true });
    const capture = makeCapture(screenshots);
    await CheckDrivingRehab({ game, evaluate, send, until, standalone, english, capture, checkSpotlight, sqlite,
      gameContext, session, getSaveAttempts: () => saveAttempts, requests, errors, version: manifest.version, accountId, guestSubjectId, rendererFailure, rawCsvObjects });
  } else if (gameId === 'seagull-flight') {
    const screenshots = resolve(root, '.tmp/seagull-flight-validation', `${standalone ? 'standalone' : 'lobby'}-${viewportMode}-${signedIn ? 'account' : 'guest'}${english ? '-en' : ''}`);
    await mkdir(screenshots, { recursive: true });
    const capture = makeCapture(screenshots);
    await CheckSeagullFlight({ game, evaluate, send, until, standalone, english, capture, checkSpotlight, sqlite,
      rawDataBucket: environment.RAW_DATA, gameContext, session, getSaveAttempts: () => saveAttempts, requests, errors, version: manifest.version, accountId, guestSubjectId, touch: viewportMode !== 'desktop' });
  } else if (tongueGame) {
    const screenshots = resolve(root, '.tmp/tongue-catch-validation', `${standalone ? 'standalone' : 'lobby'}-${viewportMode}-${signedIn ? 'account' : 'guest'}${english ? '-en' : ''}`);
    await mkdir(screenshots, { recursive: true });
    const capture = makeCapture(screenshots);
    await CheckTongueCatch({ game, evaluate, send, until, standalone, english, capture, checkSpotlight, sqlite,
      rawDataBucket: environment.RAW_DATA,
      gameContext, session, getSaveAttempts: () => saveAttempts, requests, errors, version: manifest.version, accountId, guestSubjectId });
  } else if (sensorGame) {
    const screenshots = resolve(root, '.tmp/every-ball-validation', `${standalone ? 'standalone' : 'lobby'}-${viewportMode}-${signedIn ? 'account' : 'guest'}${english ? '-en' : ''}-${process.argv.includes('--microphone') ? 'microphone' : 'camera'}`);
    await mkdir(screenshots, { recursive: true });
    const capture = makeCapture(screenshots);
    await CheckEveryBall({ game, evaluate, send, until, standalone, english, capture, checkSpotlight, sqlite,
      rawDataBucket: environment.RAW_DATA,
      gameContext, session, getSaveAttempts: () => saveAttempts, requests, errors, version: manifest.version, accountId, guestSubjectId });
  } else if (brainGame) {
    const screenshots = resolve(root, `.tmp/${gameId}-validation`, `${standalone ? 'standalone' : 'lobby'}-${viewportMode}-${signedIn ? 'account' : 'guest'}${english ? '-en' : ''}${process.argv.includes('--windowed') ? '-windowed' : ''}`);
    await mkdir(screenshots, { recursive: true });
    const capture = makeCapture(screenshots);
    await CheckBrainGame(gameId, { game, evaluate, send, until, standalone, english, capture, checkSpotlight, sqlite,
      rawDataBucket: environment.RAW_DATA,
      gameContext, session, getSaveAttempts: () => saveAttempts, requests, errors, version: manifest.version, accountId, guestSubjectId });
  } else if (visionFixture) {
    const screenshots = resolve(root, `.tmp/${gameId}-validation`, `${standalone ? 'standalone' : 'lobby'}-${viewportMode}${english ? '-en' : ''}`);
    await mkdir(screenshots, { recursive: true });
    await visionFixture.check({ checkSpotlight, game, evaluate, send, until, standalone, english, touch: viewportMode !== 'desktop', capture: makeCapture(screenshots),
      sqlite, rawDataBucket: environment.RAW_DATA, gameContext, session, getSaveAttempts: () => saveAttempts, requests, errors, version: manifest.version, accountId });
  } else if (gameId === 'hart-chart') {
    const screenshots = resolve(root, '.tmp/hart-chart-validation', `${standalone ? 'standalone' : 'lobby'}-${viewportMode}-${signedIn ? 'account' : 'guest'}${english ? '-en' : ''}${process.argv.includes('--windowed') ? '-windowed' : ''}`);
    await mkdir(screenshots, { recursive: true });
    const capture = makeCapture(screenshots);
    await CheckHartChart({ game, evaluate, send, until, standalone, english, capture, checkSpotlight, sqlite,
      rawDataBucket: environment.RAW_DATA,
      gameContext, session, getSaveAttempts: () => saveAttempts, requests, errors, version: manifest.version, accountId, guestSubjectId });
  } else if (gameId === 'reading-training') {
    const screenshots = resolve(root, '.tmp/reading-training-validation', `${standalone ? 'standalone' : 'lobby'}-${viewportMode}-${signedIn ? 'account' : 'guest'}${english ? '-en' : ''}${process.argv.includes('--windowed') ? '-windowed' : ''}`);
    await mkdir(screenshots, { recursive: true });
    const capture = makeCapture(screenshots);
    await CheckReadingTraining({ game, evaluate, send, until, standalone, english, capture, checkSpotlight, sqlite,
      rawDataBucket: environment.RAW_DATA,
      gameContext, session, getSaveAttempts: () => saveAttempts, requests, errors, version: manifest.version, accountId, guestSubjectId, rendererFailure });
  } else if (gameId === 'gabor-patching') {
    const screenshots = resolve(root, '.tmp/gabor-patching-validation', `${standalone ? 'standalone' : 'lobby'}-${viewportMode}-${signedIn ? 'account' : 'guest'}${english ? '-en' : ''}-${process.argv.includes('--hard') ? 'hard' : process.argv.includes('--medium') ? 'medium' : 'easy'}${process.argv.includes('--windowed') ? '-windowed' : ''}`);
    await mkdir(screenshots, { recursive: true });
    const capture = makeCapture(screenshots);
    await CheckGaborPatching({ game, evaluate, send, until, standalone, english, capture, checkSpotlight, sqlite,
      rawDataBucket: environment.RAW_DATA,
      gameContext, session, getSaveAttempts: () => saveAttempts, requests, errors, version: manifest.version, accountId, guestSubjectId, rendererFailure });
  } else if (gameId === 'oculomotor-training') {
    const screenshots = resolve(root, '.tmp/oculomotor-validation', `${standalone?'standalone':'lobby'}-${viewportMode}-${english?'en':'zh'}-${process.argv.includes('--gaze')?'gaze':'off'}-${process.argv.includes('--activity')?process.argv[process.argv.indexOf('--activity')+1]:'pursuit'}${process.argv.includes('--incorrect-screen-height')?'-incorrect-screen-height':''}${process.argv.includes('--screen-3-2')?'-screen-3-2':''}${process.argv.includes('--measurements-16-9')?'-measurements-16-9':''}`);
    await mkdir(screenshots,{recursive:true});
    const capture = makeCapture(screenshots);
    await CheckOculomotor({game,evaluate,send,until,standalone,english,capture,checkSpotlight,sqlite,gameContext,session,getSaveAttempts:()=>saveAttempts,getCsvAttempts:()=>csvAttempts,csvObjects,accountId,guestSubjectId,version:manifest.version,revokeRelease:()=>{revoked=true;},findEyeContext:async()=>{for(const context of contexts.filter(c=>c.auxData?.isDefault)){try{if(await evaluate("document.title==='WebGazer camera'",context))return context;}catch{}}return null;}});
  } else if (gameId === 'moving-card') {
    const screenshots = movingCardScreenshots;
    await mkdir(screenshots, { recursive: true });
    const capture = makeCapture(screenshots);
    await CheckMovingCard({ game, evaluate, send, until, standalone, english, capture, checkSpotlight, sqlite,
      rawDataBucket: environment.RAW_DATA,
      gameContext, session, getSaveAttempts: () => saveAttempts, requests, errors, version: manifest.version, accountId, guestSubjectId, rendererFailure });
  } else if (gameId === 'motor-cortex-rehab') {
    const screenshots = resolve(root, '.tmp/motor-validation', `${standalone ? 'standalone' : 'lobby'}-${viewportMode}-${signedIn ? 'account' : 'guest'}${english ? '-en' : ''}`);
    await mkdir(screenshots, { recursive: true });
    const capture = makeCapture(screenshots);
    await CheckMotorCortex({ game, evaluate, send, gameContext, session, until, standalone, english, capture, checkSpotlight, sqlite,
      getSaveAttempts: () => saveAttempts, getSessionAttempts: () => sessionAttempts, sessionFailure, requests, errors, version: manifest.version, accountId, guestSubjectId,
      revokeRelease: () => { revoked = true; } });
  } else if (gameId === 'gesture-battler') {
    const screenshots = resolve(root, '.tmp/gesture-validation', `${standalone ? 'standalone' : 'lobby'}-${viewportMode}-${signedIn ? 'account' : 'guest'}${english ? '-en' : ''}`);
    await mkdir(screenshots, { recursive: true });
    const capture = makeCapture(screenshots);
    await CheckGestureBattler({ game, evaluate, send, until, gameContext, session, standalone, english,
      rawDataBucket: environment.RAW_DATA,
      mobile: process.argv.includes('--mobile'), capture, sqlite, getSaveAttempts: () => saveAttempts,
      getSessionAttempts: () => sessionAttempts, sessionFailure, requests, errors, version: manifest.version, accountId, guestSubjectId });
  } else if (gameId === 'asteroid-shield') {
    const screenshots = resolve(root, '.tmp/asteroid-validation', `${standalone ? 'standalone' : 'lobby'}-${viewportMode}-${signedIn ? 'account' : 'guest'}${english ? '-en' : ''}`);
    await mkdir(screenshots, { recursive: true });
    const capture = makeCapture(screenshots);
    await CheckAsteroidShield({game, evaluate, send, until, gameContext, session, version: manifest.version, standalone,
      sqlite, requests, errors, saveAttempts: () => saveAttempts, sessionAttempts: () => sessionAttempts, sessionFailure, capture, accountId, guestSubjectId});
  } else {
  assert.equal(await game('document.querySelectorAll("form input[type=range]").length'), 3);
  assert.ok(await game('document.documentElement.scrollWidth <= innerWidth'), 'Settings must not overflow horizontally.');
  assert.equal(await game('Boolean(document.querySelector("[name=customGameDurationSec]"))'), false, 'Custom seconds stay hidden until custom is chosen.');
  assert.equal(await game('Boolean(document.querySelector("[name=backgroundColor]")) || Boolean(document.querySelector("[name=backgroundImage]"))'), false, 'Starfield background hides the colour and image pickers.');
  await game(`(() => { const select = document.querySelector('[name=gameDuration]'); select.value = 'custom'; select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await until(() => game('Boolean(document.querySelector("[name=customGameDurationSec]"))'), 'custom duration field');
  await game(`document.querySelector('[name=customGameDurationSec]').focus()`);
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2, commands: ['selectAll'] }, session);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2 }, session);
  const drawingDuration = capturePreview ? '30' : '5';
  await send('Input.insertText', { text: drawingDuration }, session);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab' }, session);
  await wait(150);
  assert.equal(await game('document.querySelector("[name=customGameDurationSec]").value'), drawingDuration);
  assert.equal(await game('document.querySelector("[name=gameDuration]").value'), 'custom', 'Duration selection shows that the custom value is used.');
  if (capturePreview) await game(`(() => {
    const difficulty=document.querySelector('form select');
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(difficulty,'Advanced');
    difficulty.dispatchEvent(new Event('change',{bubbles:true}));
    const speed=document.querySelector('form input[type=range]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(speed,'20');
    speed.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  await game('document.querySelector("form .btn-primary").click()');
  await until(() => game('Boolean(document.querySelector(".game-tour"))'), 'tutorial');
  const firstStep = await checkSpotlight('.mock-enemy');
  assert.ok(firstStep.spotlight.right - firstStep.spotlight.left < firstStep.width / 2, 'Enemy spotlight must not illuminate the entire screen.');
  if (firstStep.spotlight.bottom + 12 + firstStep.panel.bottom - firstStep.panel.top <= firstStep.height - 8) {
    assert.ok(firstStep.panel.top >= firstStep.spotlight.bottom, 'Enemy explanation must appear below its spotlight when space permits.');
  }
  if (layoutAudit && !capturePreview) await makeCapture(profile)('tutorial-spotlight');
  else {
    const screenshot = await send('Page.captureScreenshot', { format: 'png' }, session);
    await writeFile(resolve(profile, 'tutorial-spotlight.png'), Buffer.from(screenshot.data, 'base64'));
  }
  const originalViewport = await evaluate('[innerWidth, innerHeight]');
  await send('Emulation.setDeviceMetricsOverride', { width: originalViewport[0] - 40, height: originalViewport[1] - 40, deviceScaleFactor: 1, mobile: process.argv.includes('--mobile') }, session);
  await until(() => game(`innerWidth !== ${firstStep.width}`), 'resized tutorial viewport');
  await game('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  await checkSpotlight('.mock-enemy');
  await send('Emulation.setDeviceMetricsOverride', { width: originalViewport[0], height: originalViewport[1], deviceScaleFactor: 1, mobile: process.argv.includes('--mobile') }, session);
  await until(() => game(`innerWidth === ${firstStep.width}`), 'restored tutorial viewport');
  await game('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  await checkSpotlight('.mock-enemy');
  await game('document.querySelector(".drawing-defense-tutorial .ui-button").click()');
  await until(() => game('Boolean(document.querySelector(".drawing-defense-phase-menu"))'), 'back to settings');
  assert.equal(await game('Boolean(document.querySelector(".game-tour"))'), false, 'Tutorial must be removed when returning to settings.');
  assert.equal(await game('Boolean(document.querySelector(".game-tour-spotlight"))'), false, 'Spotlight must be removed when returning to settings.');
  await game('document.querySelector("form .btn-primary").click()');
  await until(() => game('Boolean(document.querySelector(".game-tour"))'), 'reopened tutorial');
  await checkSpotlight('.mock-enemy');
  await game('document.querySelector(".game-tour button").click()');
  await checkSpotlight('.mock-canvas-area');
  await game('document.querySelector(".game-tour button").click()');
  const defenseStep = await checkSpotlight('.mock-defense-line');
  if (defenseStep.spotlight.top - 12 - (defenseStep.panel.bottom - defenseStep.panel.top) >= 8) {
    assert.ok(defenseStep.panel.bottom <= defenseStep.spotlight.top, 'Defense explanation must appear above its spotlight when space permits.');
  }
  await game('document.querySelector(".game-tour button").click()');
  assert.equal(await game('Boolean(document.querySelector(".game-tour-spotlight"))'), false, 'Finishing the tutorial must remove its spotlight.');
  await game('document.querySelector(".drawing-defense-tutorial .ui-button").click()');
  await until(() => game('Boolean(document.querySelector(".drawing-defense-phase-menu"))'), 'settings after completing tutorial');
  await game('document.querySelector("form .btn-primary").click()');
  await until(() => game('Boolean(document.querySelector(".game-tour"))'), 'tutorial before skipping');
  await game('document.querySelector(".game-tour button:last-child").click()');
  assert.equal(await game('Boolean(document.querySelector(".game-tour-spotlight"))'), false, 'Skipping the tutorial must remove its spotlight.');
  await until(() => game('Boolean(document.querySelector(".drawing-defense-tutorial .ui-button-primary"))'), 'start button');
  assert.ok(await game(`document.querySelector('.drawing-defense-tutorial').textContent.includes('${drawingDuration}s')`));
  await CheckConfirmationPresentation(game);
  assert.equal(await game('document.fullscreenElement'), null, 'Drawing tutorial and confirmation remain windowed.');
  if (layoutAudit && !capturePreview) await makeCapture(profile)('confirmation');
  else {
    const confirmationScreenshot = await send('Page.captureScreenshot', { format: 'png' }, session);
    await writeFile(resolve(profile, 'confirmation.png'), Buffer.from(confirmationScreenshot.data, 'base64'));
  }
  await game('document.querySelector(".drawing-defense-tutorial .ui-button-primary").click()');
  await until(() => game('Boolean(document.querySelector(".drawing-defense-phase-playing canvas"))'), 'Pixi gameplay');
  console.log('Playing.');
  assert.equal(await game('document.fullscreenElement === document.querySelector(".drawing-defense")'), true, 'Native fullscreen must belong to the game root.');
  assert.equal(await game(`(() => { const stop = document.querySelector('.drawing-stop'), rect = stop.getBoundingClientRect(); return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === stop; })()`), true, 'Stop stays above the drawing input.');
  await game('document.querySelector(".drawing-stop").click()');
  await until(() => game('Boolean(document.querySelector(".game-interrupt-panel"))'), 'drawing interrupt panel');
  assert.equal(await game('document.activeElement === document.querySelector(".game-interrupt-panel .btn-primary")'), true);
  const pauseShots = resolve(root, '.tmp/drawing-defense-validation/pause');
  await mkdir(pauseShots, { recursive: true });
  await makeCapture(pauseShots)('paused');
  await wait(1200);
  assert.equal(await game('Boolean(document.querySelector(".drawing-defense-phase-playing"))'), true);
  await game("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  await until(() => game(`['Press Esc again to end the game', '再按一次 Esc 結束遊戲'].includes(document.querySelector('.game-interrupt-panel [role=status]')?.textContent)`), 'Escape confirms exit');
  assert.equal(await game(`document.activeElement === document.querySelector('.game-interrupt-panel .btn-primary')`), true);
  await makeCapture(pauseShots)('confirm-exit');
  await game(`document.querySelector('.game-interrupt-panel .btn-primary').click()`);
  await until(() => game('!document.querySelector(".game-interrupt-panel")'), 'Continue resumes play');
  assert.equal(await game('document.activeElement === document.querySelector(".drawing-stop")'), true);
  const viewport = await game('(() => { const canvas=document.querySelector("canvas").getBoundingClientRect(); return [Math.round(canvas.width),Math.round(canvas.height),innerWidth,innerHeight]; })()');
  assert.equal(viewport[0], viewport[2]);
  assert.equal(viewport[1], viewport[3]);
  if (capturePreview) await wait(12000);
  const pointerSession = gameContext.session || session;
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 150, y: 200, button: 'left', clickCount: 1 }, pointerSession);
  for (let point = 1; point <= 8; point++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 150 + point * 10, y: 200 + point * 10, button: 'left', buttons: 1 }, pointerSession);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 230, y: 280, button: 'left', clickCount: 1 }, pointerSession);
  if (process.argv.includes('--mobile')) {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 160, y: 230 }] }, pointerSession);
    for (let point = 1; point <= 8; point++) await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 160 + point * 10, y: 230 }] }, pointerSession);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, pointerSession);
  }
  await makeCapture(profile)('gameplay');
  await until(() => game('Boolean(document.querySelector(".drawing-defense-phase-results"))'), 'game-owned results');
  const resultScreenshots = resolve(root, '.tmp/drawing-validation', `${standalone ? 'standalone' : 'lobby'}-${viewportMode}`);
  await mkdir(resultScreenshots, { recursive: true });
  const captureResults = layoutAudit ? makeCapture(resultScreenshots) : async name => {
    const screenshot = await send('Page.captureScreenshot', { format: 'png' }, session);
    await writeFile(resolve(resultScreenshots, `${name}.png`), Buffer.from(screenshot.data, 'base64'));
  };
  await CheckResultsPresentation(game, { defaultMetric: 'reactionSeconds', alternateMetric: 'defeated', english, capture: captureResults });
  if (standalone) {
    assert.ok(await game(`document.body.textContent.includes(${JSON.stringify(english ? 'Local play. Results are not saved to the Hub.' : '獨立練習，成果未保存至 Hub')})`));
    await game('document.querySelector(".score-return-button").click()');
    await until(() => game('Boolean(document.querySelector(".drawing-defense-phase-menu"))'), 'standalone return to settings');
    assert.equal(await evaluate('document.fullscreenElement'), null, 'Returning to settings exits fullscreen.');
    assert.equal(saveAttempts, 0);
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log('Standalone R2 PWA passed: settings, tutorial, game, results, return to settings; no account data writes.');
  } else {
  const clientRoundCount = await game('Number(document.querySelector(".score-quality-item dd").textContent)');
  assert.ok(Number.isSafeInteger(clientRoundCount) && clientRoundCount >= 1, 'The client results must contain real recorded rounds before saving.');
  assert.equal(await game('document.querySelectorAll(".results-table tbody tr").length'), Math.min(clientRoundCount, 50));
  await until(() => game(`Boolean(Array.from(document.querySelectorAll("button")).find(button=>button.textContent.includes(${JSON.stringify(english ? 'Retry saving' : '重試保存')})))`), 'failed save feedback');
  await game(`Array.from(document.querySelectorAll("button")).find(button=>button.textContent.includes(${JSON.stringify(english ? 'Retry saving' : '重試保存')})).click()`);
  await until(() => game(`document.body.textContent.includes(${JSON.stringify(english ? 'Record saved' : '紀錄已保存')})`), 'Hub D1 save acknowledgement');
  const rows = sqlite.prepare('SELECT payload_json,summary_json,subject_id FROM training_records').all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].payload_json, rows[0].summary_json, 'Both D1 columns store the same summary without raw rounds.');
  const record = await ReadSavedGameRecord(rows[0], environment.RAW_DATA, manifest.version);
  assert.equal(record.config.durationSec, 5);
  assert.equal(record.scoreRoundCount, clientRoundCount);
  assert.equal(record.score.rounds.length, clientRoundCount, 'Every client round is retained in the verified private CSV.');
  assert.ok(saveAttempts >= 2);
  assert.equal(sessionAttempts, sessionFailure ? 2 : 1, 'Saving and retry must keep the session selected before current changed.');
  assert.equal(requests.some(url => /drawing-defense.*(?:settings|score)\.json/.test(url)), false);
  assert.equal(errors.length, 0, errors.join('\n'));
  const playSession = () => sqlite.prepare('SELECT game_id,finished_at IS NOT NULL AS finished,difficulty,play_again FROM play_sessions').get();
  assert.deepEqual({ ...playSession() }, { game_id: gameId, finished: 1, difficulty: null, play_again: null }, 'One started and finished session is recorded.');
  const pressFeedback = index => evaluate(`document.querySelectorAll('.play-feedback button')[${index}].click()`);
  // On the tablet the guest has already seen the sign-in window this week, so the questions come instead.
  const isReturningGuest = lobby && !signedIn && viewportMode === 'tablet';
  const isFirstGuest = lobby && !signedIn && !isReturningGuest;
  if (isReturningGuest) await evaluate(`localStorage.setItem('rehabtrainerhub.sign-in-prompt.shown-at', String(Date.now()))`);
  await game('document.querySelector(".score-return-button").click()');
  if (!isFirstGuest) {
  await until(() => evaluate(`!document.fullscreenElement&&document.activeElement.id==='play-feedback-question'`), 'the questions replace the closed game');
  await captureResults('play-feedback');
  assert.ok(await evaluate(`[...document.querySelectorAll('.play-feedback button')].every(button=>{const box=button.getBoundingClientRect();return box.height>=44&&button.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))&&box.left>=0&&box.right<=innerWidth&&box.bottom<=innerHeight;})`), 'Every answer is visible and can be pressed.');
  const hard = await evaluate(`(()=>{const box=document.querySelectorAll('.play-feedback button')[2].getBoundingClientRect();return{x:box.x+12,y:box.y+box.height/2};})()`);
  // The second press lands on an answer of the next question and must not count.
  for (const clickCount of [1, 2]) for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...hard, button: 'left', clickCount }, session);
  await until(() => evaluate(`document.querySelectorAll('.play-feedback button').length===3`), 'the second question');
  assert.ok(await evaluate(`document.elementFromPoint(${hard.x},${hard.y}).matches('.play-feedback button')`), 'The double press covers an answer.');
  assert.equal(await evaluate(`Boolean(document.querySelector('.practice-dialog[open]'))`), false, 'The sign-in window waits for the lobby.');
  await pressFeedback(0);
  await until(async () => playSession().difficulty === 'hard' && playSession().play_again === 'yes', 'both answers saved');
  }
  await until(() => evaluate('!document.querySelector("dialog.training-overlay")'), 'return to lobby');
  if (isFirstGuest) {
    assert.equal(playSession().difficulty, null, 'The first session goes straight to the sign-in window.');
    await until(() => evaluate(`Boolean(document.querySelector('.practice-dialog[open] #sign-in-prompt-title'))`), 'sign-in window after a finished guest session');
    await new Promise(resolve => setTimeout(resolve, 700));
    await captureResults('sign-in-prompt');
    if (english) {
      await evaluate(`document.querySelector('.practice-dialog[open] .admin-button-secondary').click()`);
      await until(() => evaluate(`!document.querySelector('.practice-dialog[open]')`), 'Not now closes the window');
    } else {
    // Signing in moves to the account button in the header, so the old scroll position no longer applies.
    lobbyScrollState = undefined;
    await evaluate(`document.querySelector('.practice-dialog[open] .admin-button-primary').click()`);
    await until(() => evaluate(`Boolean(document.querySelector('.auth-account-dialog:modal'))&&!document.querySelector('.practice-dialog[open]')`), 'sign-in opens from the window');
    await until(() => evaluate(`document.querySelector('.auth-account-dialog').contains(document.activeElement)`), 'focus is inside sign-in');
    await evaluate(`document.querySelector('.auth-account-dialog .auth-dialog-close').click()`);
    await until(() => evaluate(`!document.querySelector('.auth-account-dialog:modal')`), 'sign-in closes');
    }
    assert.notEqual(await evaluate('getComputedStyle(document.body).overflowY'), 'hidden', 'The page scrolls again after both windows.');
  } else if (lobby) {
    await new Promise(resolve => setTimeout(resolve, 900));
    assert.equal(await evaluate(`Boolean(document.querySelector('.practice-dialog[open]'))`), false, 'Members and guests asked this week do not see the sign-in window.');
  }
  assert.equal(await evaluate('document.fullscreenElement'), null, 'Returning to Hub exits fullscreen.');
  console.log(`Brave R2 game passed: settings → tutorial → Pixi (${viewport[0]}×${viewport[1]}) → results → failed save → retry → one SQL row → lobby.`);
  }
  }
  if (lobbyScrollState && !await evaluate('Boolean(document.querySelector("dialog.training-overlay"))')) {
    await until(() => evaluate('scrollY').then(top => Math.abs(top - lobbyScrollState.top) <= 1), 'lobby scroll position restored after fullscreen exit');
    const restored = await evaluate('({top:scrollY,overflow:getComputedStyle(document.documentElement).overflowY})');
    assert.equal(restored.overflow, lobbyScrollState.overflow, 'Returning to the lobby restores its scrollbar.');
    assert.ok(Math.abs(restored.top - lobbyScrollState.top) <= 1, 'Returning preserves the original lobby scroll position.');
    console.log(`Lobby scrolling restored: ${JSON.stringify(restored)}`);
  }
} catch (error) {
  if (!(error instanceof PreviewCaptured)) throw error;
  assert.deepEqual(errors, [], 'Preview capture must not conceal browser errors.');
  console.log(error.message);
} finally {
  cacheCheck?.Report();
  ws?.close();
  browser?.kill();
  hub?.closeAllConnections(); runner?.closeAllConnections();
  await Promise.all([hub, runner].filter(server => server?.listening).map(server => new Promise(resolve => server.close(resolve))));
  sqlite.close();
}
