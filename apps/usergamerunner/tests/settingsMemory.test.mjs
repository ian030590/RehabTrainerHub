import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { HandleRequest } from '../functions/[[path]].js';
import { ValidateRelease } from '../functions/_lib/release.js';

// Standalone official games keep each game's last settings in the runner origin's localStorage.
// The game itself stays in an opaque sandbox and only receives them on its private channel.
const bytes = Buffer.from('<!doctype html><title>Reading</title>');
const files = [{ path: 'index.html', size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }];
const release = (overrides = {}) => ({ schemaVersion: 1, status: 'approved', gameId: 'reading-training', version: '2.0.1',
  name: 'Reading', entry: 'index.html', runtime: { name: 'native', major: 1 }, presentation: 'game',
  capabilities: ['audio', 'fullscreen', 'keyboard', 'pointer', 'touch', 'settings-storage'], files,
  contentSha256: createHash('sha256').update(JSON.stringify(files)).digest('hex'), ...overrides });

test('settings storage is an official-game capability only', () => {
  assert.doesNotThrow(() => ValidateRelease(release(), 'reading-training', '2.0.1'));
  const thirdParty = release({ presentation: undefined, runtime: { name: 'native', major: 1 } });
  delete thirdParty.presentation;
  assert.throws(() => ValidateRelease(thirdParty, 'reading-training', '2.0.1'));
});

test('official games with settings storage open in the official launcher without camera access', async () => {
  let official = true;
  const manifest = release();
  const catalog = { schemaVersion: 1, gameId: manifest.gameId, currentVersion: manifest.version,
    releases: { [manifest.version]: { contentSha256: manifest.contentSha256 } } };
  const bucket = { get: async key => {
    const source = key.startsWith('official-games/') ? (official ? JSON.stringify(catalog) : null)
      : key.endsWith('/release.json') ? JSON.stringify(manifest) : null;
    return source ? { size: Buffer.byteLength(source), text: async () => source } : null;
  } };
  const Read = path => HandleRequest({ request: new Request('https://runner.example/games/reading-training/2.0.1/' + path),
    env: { GAME_RELEASE_BUCKET: bucket } });
  const launcher = await Read('?lang=en');
  assert.equal(launcher.status, 200);
  assert.match(launcher.headers.get('permissions-policy'), /camera=\(\)/);
  assert.doesNotMatch(launcher.headers.get('content-security-policy'), /wasm-unsafe-eval|'self' 'wasm/);
  const html = await launcher.text();
  assert.match(html, /mode:'standalone'/);
  assert.match(html, /sandbox="allow-scripts"/);
  assert.doesNotMatch(html, /allow-same-origin|\/input\/(hand|eye)-tracking/);
  official = false;
  assert.equal((await Read('')).status, 404, 'Only the approved official release opens this launcher.');
});

async function CreateLauncher(manifest = release()) {
  const output = await build({ entryPoints: [resolve(import.meta.dirname, '../functions/_lib/handTrackingLauncher.js')],
    bundle: true, keepNames: true, format: 'esm', platform: 'neutral', write: false });
  const { RenderHandTrackingLauncher } = await import('data:text/javascript;base64,' + Buffer.from(output.outputFiles[0].text).toString('base64'));
  const html = RenderHandTrackingLauncher(manifest, `/games/${manifest.gameId}/${manifest.version}/`, 'test-nonce');
  const inline = html.match(/<script nonce="test-nonce">([\s\S]*?)<\/script>/)[1];
  const key = 'trainerhub.game-settings/v1:reading-training';
  const stored = new Map([[key, JSON.stringify({ passage: 2, contrast: 60 })]]);
  const localStorage = { getItem: name => stored.get(name) ?? null, setItem: (name, value) => stored.set(name, value) };
  const events = new Map();
  const posted = [];
  const frame = { addEventListener: (type, listener) => events.set(type, listener),
    contentWindow: { postMessage: (message, _origin, ports) => posted.push({ message, port: ports[0] }) } };
  const elements = new Map([['game-frame', frame], ['camera-consent', {}], ['camera-enable', {}], ['camera-cancel', {}], ['runner-error', {}]]);
  let ready;
  // Messages are rebuilt inside the launcher's realm, as a browser's structured clone would do.
  const channel = `class MessageChannel { constructor() {
    const pair = [{}, {}];
    pair.forEach((port, index) => Object.assign(port, { start() {}, close() {},
      postMessage: data => pair[1 - index].onmessage?.({ data: JSON.parse(JSON.stringify(data)) }) }));
    [this.port1, this.port2] = pair;
  } }
`;
  const keys = new Map(), timers = new Map();
  let reloads = 0;
  runInNewContext(channel + inline, {
    document: { addEventListener: (_type, listener) => { ready = listener; }, getElementById: id => elements.get(id), activeElement: null },
    TrainerHubEyeTracking: { CreateBroker: () => ({ Stop() {} }), AcceptGameMessage: () => false },
    crypto, Uint8Array, URLSearchParams, Blob, TextEncoder, location: { search: '', reload: () => { reloads++; } },
    navigator: {}, window: { addEventListener: (type, callback) => keys.set(type, callback), localStorage, top: null },
    setTimeout(fn, delay) { assert.equal(delay, 2000); timers.set(fn, fn); return fn; }, clearTimeout: id => timers.delete(id), setInterval: () => 0, clearInterval() {},
  });
  ready();
  events.get('load')();
  assert.equal(posted.length, 1);
  const { message, port } = posted[0];
  assert.equal(message.mode, 'standalone');
  assert.equal(message.escapeCommand, true);
  const replies = [];
  port.onmessage = ({ data }) => replies.push(data);
  const send = (sequence, type, payload) => port.postMessage({ schema: 'trainerhub.game/v1', gameId: manifest.gameId,
    version: manifest.version, sessionNonce: message.sessionNonce, sequence, type, payload });
  const press = (repeat = false, defaultPrevented = false) => keys.get('keydown')({ key: 'Escape', repeat, defaultPrevented, preventDefault() {} });
  return { send, press, replies, key, stored, timers, message, reloads: () => reloads };
}

test('production-bundled launcher hands saved settings to the game and keeps confirmed settings', async () => {
  const { message, key, stored, replies, send } = await CreateLauncher();
  assert.deepEqual(JSON.parse(JSON.stringify(message.settings)), { passage: 2, contrast: 60 });
  send(0, 'ready', {});
  send(1, 'settings', { passage: 3, wordsPerMinute: 300, crowding: 200, contrast: 80 });
  send(2, 'settings', { authToken: 'secret' });
  send(3, 'exit', {});
  assert.deepEqual(JSON.parse(stored.get(key)), { passage: 3, wordsPerMinute: 300, crowding: 200, contrast: 80 });
  assert.equal(replies.at(-1)?.type, 'configure', 'Standalone exit returns to the game settings.');
});

test('standalone Escape uses the package response or returns to entry on timeout', async () => {
  const { send, press, timers, replies, reloads } = await CreateLauncher();
  send(0, 'ready', { escapeCommand: true });
  press(true); press(false, true);
  assert.equal(replies.length, 0);
  press(false);
  assert.equal(replies.at(-1).type, 'escape');
  send(5, 'escape-ack', { requestId: replies.at(-1).requestId });
  assert.equal(timers.size, 0);
  press(false);
  send(6, 'exit', {});
  assert.equal(replies.at(-1).type, 'configure');
  assert.equal(timers.size, 0);
  press(false);
  assert.equal(timers.size, 1);
  [...timers.values()][0]();
  assert.equal(reloads(), 1);
});

test('legacy packages fall back immediately and pinned eye runtimes can negotiate upgraded games', async () => {
  const legacy = await CreateLauncher();
  legacy.send(0, 'ready', {});
  legacy.press();
  assert.equal(legacy.replies.length, 0);
  assert.equal(legacy.reloads(), 1);

  const eye = await CreateLauncher(release({ gameId: 'oculomotor-training', capabilities: ['eye-tracking', 'settings-storage'] }));
  eye.send(0, 'ready', { escapeCommand: true });
  eye.press();
  assert.equal(eye.replies[0]?.type, 'escape');
  eye.send(1, 'escape-ack', { requestId: eye.replies[0].requestId });
  assert.equal(eye.timers.size, 0);
});
