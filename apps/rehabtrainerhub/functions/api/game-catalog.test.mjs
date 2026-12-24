import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { onRequestGet } from './games.js';
import { officialGameReleases } from '../_lib/officialGames.js';
import { onRequestPost } from './official-game-sessions.js';
import { onRequest as launch } from '../../../usergamerunner/functions/[[path]].js';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function Fixture(gameId = 'drawing-defense', version = '2.0.3', catalogFields = {}) {
  const metadata = { schemaVersion: 1, gameId, trainer: 'motor', category: 'upper-limb',
    author: 'Game author', preview: 'preview.webp', copy: {
      'zh-TW': { title: '畫畫塔防', description: '上肢動作練習。' },
      en: { title: 'Drawing defense', description: 'Upper-limb practice.' },
    } };
  if (gameId === 'driving-rehab') Object.assign(metadata, { trainer: 'vision', category: 'vision', copy: {"zh-TW": {"title": "\u99d5\u99db\u6ce8\u610f\u529b\u6a21\u64ec\u7df4\u7fd2", "description": "\u5728\u9001\u8ca8\u4efb\u52d9\u4e2d\u56de\u61c9\u7a81\u767c\u4e8b\u4ef6\uff1b\u7d00\u9304\u50c5\u53cd\u6620\u7576\u6b21\u64cd\u4f5c\uff0c\u4e0d\u5224\u5b9a\u99d5\u99db\u80fd\u529b\u3002"}, "en": {"title": "Driving Attention Simulation Practice", "description": "Respond to hazards during a delivery route; records reflect only the current activity and do not determine driving ability."}} });
  if (gameId === 'reading-training') Object.assign(metadata, { trainer: 'vision', category: 'vision', copy: {
    'zh-TW': { title: '閱讀訓練（RSVP）', description: '使用快速連續視覺呈現練習閱讀速度與文章理解。' },
    en: { title: 'Reading Training (RSVP)', description: 'Use rapid serial visual presentation to practise reading speed and comprehension.' },
  } });
  if (gameId === 'gabor-patching') Object.assign(metadata, { trainer: 'vision', category: 'vision', copy: {
    'zh-TW': { title: '蓋伯斑塊練習', description: '尋找逐漸浮現的蓋伯斑塊。' },
    en: { title: 'Gabor Patching', description: 'Find emerging Gabor patches.' },
  } });
  if (gameId === 'moving-card') Object.assign(metadata, { trainer: 'vision', category: 'vision', copy: {
    'zh-TW': { title: '移動卡片訓練', description: '在移動卡片中尋找目標，練習視覺搜尋與動態專注。' },
    en: { title: 'Moving Card Training', description: 'Find targets among moving cards to practise visual search and dynamic attention.' },
  } });
  if (gameId === 'hart-chart') Object.assign(metadata, JSON.parse(readFileSync(new URL('../../games/hart-chart/public/game.json', import.meta.url), 'utf8')));
  const bytes = Buffer.from(JSON.stringify({ ...metadata, ...catalogFields }));
  const manifest = { schemaVersion: 1, status: 'approved', gameId, version,
    name: 'Drawing defense', runtime: { name: 'native', major: 1 }, presentation: 'game', entry: 'index.html',
    contentSha256: 'a'.repeat(64), capabilities: ['pointer'], approvedAt: '2026-10-08T00:00:00Z',
    files: ['index.html', 'game.json', 'preview.webp'].map(path => ({ path, size: path === 'game.json' ? bytes.length : 1,
      sha256: path === 'game.json' ? sha256(bytes) : 'b'.repeat(64) })) };
  const objects = new Map([
    [`official-games/${gameId}/current.json`, Buffer.from(JSON.stringify({ schemaVersion: 1,
      gameId, currentVersion: version, releases: { [version]: { contentSha256: manifest.contentSha256 } } }))],
    [`releases/${gameId}/${version}/release.json`, Buffer.from(JSON.stringify(manifest))],
    [`releases/${gameId}/${version}/files/game.json`, bytes],
  ]);
  const old = { id: 'old-game', slug: gameId, title: 'Obsolete title', summary: 'Old shell',
    trainer: 'brain', category: 'higher-cognition', developer_display_name: 'Old author',
    release_id: 'old-release', version: '1.0.0', capabilities_json: '[]' };
  if (gameId === 'hart-chart') Object.assign(old, { id: 'official-hart-chart', title: '哈特圖訓練', trainer: 'vision', category: 'general',
    release_id: 'rel-hart-chart-1.0.0', content_sha256: '1761ad2a1b1de91bf24501cc39e2a1f2388fcc00014ed58921fbad120763d53c',
    capabilities_json: '["audio","fullscreen","keyboard","pointer"]' });
  if (gameId === 'moving-card') Object.assign(old, { id: 'official-moving-card', title: '移動卡片訓練',
    trainer: 'vision', category: 'general', release_id: 'rel-moving-card-1.0.0',
    content_sha256: '35083a8dfe0b9297cf642cd8066e9123237d48e2cf1eae3f68b763e2f27bf246' });
  if (gameId === 'motor-cortex-rehab') Object.assign(old, { id: 'official-motor-cortex-rehab',
    title: '手部目標追蹤練習', trainer: 'motor', category: 'general',
    release_id: 'rel-motor-cortex-rehab-1.0.0',
    content_sha256: '636a44cd63c03476890ee127096dbfb38ed084af9985d97544ba1170b22f315d',
    capabilities_json: '["audio","fullscreen","keyboard","pointer"]' });
  const env = { REHAB_DB: { prepare: () => ({ all: async () => ({ results: [old,
    { ...old, id: 'another-game', slug: 'another-game', title: 'Another game' },
  ] }) }) }, GAME_RELEASE_BUCKET: { get: async key => {
    const source = objects.get(key);
    return source ? { size: source.length, text: async () => source.toString('utf8'),
      arrayBuffer: async () => source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength) } : null;
  } } };
  return { env, metadata, manifest, objects };
}
async function List(fixture) {
  const response = await onRequestGet({ request: new Request('https://trainerhub.cc/api/games'), env: fixture.env });
  assert.equal(response.status, 200);
  return (await response.json()).games;
}

test('moving-card current replaces the historical shell with the original vision category and versioned preview', async () => {
  const fixture = Fixture('moving-card', '2.0.0');
  const games = await List(fixture);
  const matches = games.filter(game => game.slug === 'moving-card');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].title, '移動卡片訓練');
  assert.equal(matches[0].trainer, 'vision'); assert.equal(matches[0].category, 'vision');
  assert.equal(matches[0].release.presentation, 'game');
  assert.equal(matches[0].release.version, '2.0.0');
  assert.equal(matches[0].release.settingsUrl, undefined);
  assert.equal(matches[0].previewUrl, 'https://trainerhubgames.rainbowh9490.workers.dev/games/moving-card/2.0.0/package/preview.webp');
  fixture.objects.set('releases/moving-card/2.0.0/files/game.json', Buffer.from('{}'));
  assert.equal((await List(fixture)).some(game => game.slug === 'moving-card'), false);
});

test('public catalog reads preview and tags from the approved game bytes instead of the old publication', async () => {
  const fixture = Fixture();
  const games = await List(fixture);
  const game = games.find(value => value.slug === 'drawing-defense');
  assert.equal(game.title, fixture.metadata.copy['zh-TW'].title);
  assert.equal(game.category, 'upper-limb');
  assert.equal(game.trainer, 'motor');
  assert.equal(game.developerName, fixture.metadata.author);
  assert.equal(game.release.version, '2.0.3');
  assert.equal(game.release.presentation, 'game');
  assert.deepEqual(game.copy, fixture.metadata.copy);
  assert.equal(game.previewUrl, 'https://trainerhubgames.rainbowh9490.workers.dev/games/drawing-defense/2.0.3/package/preview.webp');
  assert.equal(games.filter(value => value.slug === 'drawing-defense').length, 1);
  assert.ok(games.some(value => value.slug === 'another-game'));
});

test('asteroid current metadata replaces its historical shell and rejects absent or corrupted declarations', async () => {
  const fixture = Fixture('asteroid-shield', '2.0.0');
  const game = (await List(fixture)).find(value => value.slug === 'asteroid-shield');
  assert.equal(game.release.presentation, 'game');
  assert.equal(game.release.version, '2.0.0');
  assert.equal(game.category, 'upper-limb');
  assert.equal(game.previewUrl, 'https://trainerhubgames.rainbowh9490.workers.dev/games/asteroid-shield/2.0.0/package/preview.webp');
  assert.equal(game.release.settingsUrl, undefined);
  assert.equal((await List(fixture)).filter(value => value.slug === 'asteroid-shield').length, 1);
  for (const missing of [false, true]) {
    if (missing) {
      fixture.manifest.files = fixture.manifest.files.filter(file => file.path !== 'game.json');
      fixture.objects.set('releases/asteroid-shield/2.0.0/release.json', Buffer.from(JSON.stringify(fixture.manifest)));
    } else fixture.objects.set('releases/asteroid-shield/2.0.0/files/game.json', Buffer.from('{}'));
    assert.equal((await List(fixture)).some(value => value.slug === 'asteroid-shield'), false);
  }
});

test('hand tracking current replaces the same-slug historical settings shell with its own metadata', async () => {
  const fixture = Fixture('motor-cortex-rehab', '2.0.0');
  const games = await List(fixture);
  const [game] = games.filter(value => value.slug === 'motor-cortex-rehab');
  assert.equal(games.filter(value => value.slug === 'motor-cortex-rehab').length, 1);
  assert.equal(game.release.presentation, 'game');
  assert.equal(game.release.settingsUrl, undefined);
  assert.equal(game.category, 'upper-limb');
  assert.equal(game.previewUrl, 'https://trainerhubgames.rainbowh9490.workers.dev/games/motor-cortex-rehab/2.0.0/package/preview.webp');
  fixture.objects.set('releases/motor-cortex-rehab/2.0.0/files/game.json', Buffer.from('{}'));
  assert.equal((await List(fixture)).some(value => value.slug === 'motor-cortex-rehab'), false);
});

test('a revoked release, forged metadata or missing preview never enters the public game catalog', async () => {
  for (const failure of ['revoked', 'digest', 'missing-preview', 'invalid-tags']) {
    const fixture = Fixture();
    if (failure === 'revoked') fixture.manifest.status = 'revoked';
    if (failure === 'digest') fixture.objects.set('releases/drawing-defense/2.0.3/files/game.json', Buffer.from('{}'));
    if (failure === 'missing-preview') fixture.manifest.files = fixture.manifest.files.filter(file => file.path !== 'preview.webp');
    if (failure === 'invalid-tags') {
      fixture.metadata.category = 'higher-cognition';
      const bytes = Buffer.from(JSON.stringify(fixture.metadata));
      const file = fixture.manifest.files.find(value => value.path === 'game.json');
      file.size = bytes.length; file.sha256 = sha256(bytes);
      fixture.objects.set('releases/drawing-defense/2.0.3/files/game.json', bytes);
    }
    fixture.objects.set('releases/drawing-defense/2.0.3/release.json', Buffer.from(JSON.stringify(fixture.manifest)));
    const games = await List(fixture);
    assert.equal(games.some(value => value.slug === 'drawing-defense'), false, failure);
    assert.ok(games.some(value => value.slug === 'another-game'));
  }
});

test('an older approved self-contained version keeps game-owned fallback tags without using the old shell', async () => {
  const fixture = Fixture();
  fixture.manifest.files = fixture.manifest.files.filter(file => file.path !== 'game.json');
  fixture.objects.set('releases/drawing-defense/2.0.3/release.json', Buffer.from(JSON.stringify(fixture.manifest)));
  const game = (await List(fixture)).find(value => value.slug === 'drawing-defense');
  assert.equal(game.category, 'upper-limb');
  assert.equal(game.release.presentation, 'game');
  assert.equal(game.previewUrl, undefined);
});

test('Gabor current replaces its same-slug old shell and fails closed for invalid metadata', async () => {
  const fixture = Fixture('gabor-patching', '2.0.0');
  const games = await List(fixture);
  const matches = games.filter(game => game.slug === 'gabor-patching');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].title, '蓋伯斑塊練習');
  assert.equal(matches[0].trainer, 'vision'); assert.equal(matches[0].category, 'vision');
  assert.equal(matches[0].release.presentation, 'game');
  assert.equal(matches[0].release.settingsUrl, undefined);
  assert.equal(matches[0].previewUrl, 'https://trainerhubgames.rainbowh9490.workers.dev/games/gabor-patching/2.0.0/package/preview.webp');
  fixture.objects.set('releases/gabor-patching/2.0.0/files/game.json', Buffer.from('{}'));
  assert.equal((await List(fixture)).some(game => game.slug === 'gabor-patching'), false);
});

test('Hart current replaces its same-slug old shell and fails closed for invalid metadata', async () => {
  const fixture = Fixture('hart-chart', '2.0.0');
  const matches = (await List(fixture)).filter(game => game.slug === 'hart-chart');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].title, '哈特圖訓練');
  assert.equal(matches[0].trainer, 'vision'); assert.equal(matches[0].category, 'vision');
  assert.equal(matches[0].release.presentation, 'game');
  assert.equal(matches[0].release.settingsUrl, undefined);
  assert.equal(matches[0].previewUrl, 'https://trainerhubgames.rainbowh9490.workers.dev/games/hart-chart/2.0.0/package/preview.webp');
  fixture.objects.set('releases/hart-chart/2.0.0/files/game.json', Buffer.from('{}'));
  assert.equal((await List(fixture)).some(game => game.slug === 'hart-chart'), false);
});

test('Reading current replaces its same-slug old shell and fails closed for invalid metadata', async () => {
  const fixture = Fixture('reading-training', '2.0.0');
  const games = await List(fixture);
  const matches = games.filter(game => game.slug === 'reading-training');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].title, '閱讀訓練（RSVP）');
  assert.equal(matches[0].trainer, 'vision'); assert.equal(matches[0].category, 'vision');
  assert.equal(matches[0].release.presentation, 'game');
  assert.equal(matches[0].release.settingsUrl, undefined);
  assert.equal(matches[0].previewUrl, 'https://trainerhubgames.rainbowh9490.workers.dev/games/reading-training/2.0.0/package/preview.webp');
  fixture.objects.set('releases/reading-training/2.0.0/files/game.json', Buffer.from('{}'));
  assert.equal((await List(fixture)).some(game => game.slug === 'reading-training'), false);
});

test('Driving current replaces its same-slug old shell and fails closed for invalid metadata', async () => {
  const fixture = Fixture('driving-rehab', '2.0.0');
  const games = await List(fixture);
  const matches = games.filter(game => game.slug === 'driving-rehab');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].title, '駕駛注意力模擬練習');
  assert.equal(matches[0].trainer, 'vision'); assert.equal(matches[0].category, 'vision');
  assert.equal(matches[0].release.presentation, 'game');
  assert.equal(matches[0].release.settingsUrl, undefined);
  assert.equal(matches[0].previewUrl, 'https://trainerhubgames.rainbowh9490.workers.dev/games/driving-rehab/2.0.0/package/preview.webp');
  fixture.objects.set('releases/driving-rehab/2.0.0/files/game.json', Buffer.from('{}'));
  assert.equal((await List(fixture)).some(game => game.slug === 'driving-rehab'), false);
});

test('official catalog reads start while the third-party listing is pending', async () => {
  const fixture = Fixture();
  const pending = Promise.withResolvers();
  let reads = 0;
  fixture.env.REHAB_DB.prepare = () => ({ all: () => pending.promise });
  fixture.env.GAME_RELEASE_BUCKET.get = async () => { reads++; return null; };
  const result = List(fixture);
  const started = reads;
  pending.resolve({ results: [] });
  assert.deepEqual(await result, []);
  assert.ok(started > 0);
});

test('invalid origin skips reads and a failed D1 read returns 500 with R2 failures handled', async t => {
  const { env } = Fixture();
  let reads = 0;
  env.REHAB_DB.prepare = () => ({ all: async () => { reads++; throw Error('D1 offline'); } });
  env.GAME_RELEASE_BUCKET.get = async () => { reads++; throw Error('R2 offline'); };
  t.mock.method(console, 'error', () => {});
  const request = new Request('https://trainerhub.cc/api/games');
  env.GAME_RUNNER_ORIGIN = 'https://trainerhub.cc';
  assert.equal((await onRequestGet({ request, env })).status, 503);
  assert.equal(reads, 0);
  delete env.GAME_RUNNER_ORIGIN;
  const failed = await onRequestGet({ request, env });
  assert.equal(failed.status, 500);
  assert.equal(failed.headers.has('Server-Timing'), false);
  assert.ok(reads > 1);
});

function CachedFixture(t) {
  const fixture = Fixture();
  const entries = new Map();
  const cache = {
    match: t.mock.fn(key => entries.get(key.url)?.clone()),
    put: t.mock.fn((key, response) => entries.set(key.url, response)),
  };
  Object.defineProperty(globalThis, 'caches', { configurable: true, value: { default: cache } });
  t.after(() => { delete globalThis.caches; });
  const db = t.mock.method(fixture.env.REHAB_DB, 'prepare');
  const bucket = t.mock.method(fixture.env.GAME_RELEASE_BUCKET, 'get');
  const get = (headers, query = '', waitUntil) => onRequestGet({ env: fixture.env, waitUntil,
    request: new Request('https://trainerhub.cc/api/games' + query, { headers }) });
  return { ...fixture, entries, cache, db, bucket, get };
}

test('catalog hits share only the body across authorized callers for the remaining lifetime', async t => {
  const { env, entries, cache, db, bucket, get } = CachedFixture(t);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  env.AUTH_ALLOWED_ORIGINS = 'https://other.example';
  const first = await get({ Origin: 'https://trainerhub.cc', Cookie: 'secret=one', Authorization: 'Bearer private' }, '?first');
  assert.equal(entries.size, 1);
  const [key, stored] = [...entries][0];
  assert.match(key, /^https:\/\/trainerhub\.cc\//);
  assert.equal(new URL(key).search, '');
  assert.deepEqual([...cache.put.mock.calls[0].arguments[0].headers], []);
  assert.equal(stored.headers.get('Cache-Control'), 'max-age=60');
  assert.equal(stored.headers.has('Access-Control-Allow-Origin'), false);
  assert.equal(stored.headers.has('Access-Control-Allow-Credentials'), false);
  assert.equal(first.headers.get('Access-Control-Allow-Origin'), 'https://trainerhub.cc');
  db.mock.resetCalls();
  bucket.mock.resetCalls();
  now += 10501;
  const hit = await get({ Origin: 'https://other.example' }, '?second');
  assert.deepEqual(await hit.json(), await first.json());
  assert.equal(hit.headers.get('Access-Control-Allow-Origin'), env.AUTH_ALLOWED_ORIGINS);
  assert.equal(hit.headers.get('Vary'), 'Origin');
  assert.equal(hit.headers.get('Cache-Control'), 'public, max-age=49, stale-while-revalidate=300');
  assert.equal(db.mock.callCount(), 0);
  assert.equal(bucket.mock.callCount(), 0);
  cache.match.mock.resetCalls();
  assert.equal((await get({ Origin: 'https://denied.example' })).status, 403);
  env.GAME_RUNNER_ORIGIN = 'invalid';
  assert.equal((await get()).status, 503);
  assert.equal(cache.match.mock.callCount(), 0);
  delete env.GAME_RUNNER_ORIGIN;
  now += 50000;
  await get();
  assert.equal(db.mock.callCount(), 1);
  now -= 100;
  await get();
  assert.equal(db.mock.callCount(), 2);
  entries.set(key, new Response('{'));
  await get();
  assert.equal(db.mock.callCount(), 3);
  officialGameReleases['test-registry-change'] = {};
  try { await get(); } finally { delete officialGameReleases['test-registry-change']; }
  assert.equal(entries.size, 2);
  env.GAME_RUNNER_ORIGIN = 'https://runner.example';
  await get();
  assert.equal(entries.size, 3);
});

test('catalog cache fails open and excludes partial results and errors', async t => {
  const { get, db, bucket, cache, entries, env } = CachedFixture(t);
  t.mock.method(console, 'error', () => {});
  bucket.mock.mockImplementationOnce(() => { throw Error('R2 offline'); });
  assert.equal((await get()).status, 200);
  assert.equal(entries.size, 0);
  db.mock.mockImplementationOnce(() => { throw Error('D1 offline'); });
  assert.equal((await get()).status, 500);
  env.GAME_RUNNER_ORIGIN = 'invalid';
  assert.equal((await get()).status, 503);
  delete env.GAME_RUNNER_ORIGIN;
  assert.equal(cache.put.mock.callCount(), 0);
  cache.match.mock.mockImplementationOnce(() => { throw Error('cache offline'); });
  cache.put.mock.mockImplementationOnce(() => { throw Error('put offline'); });
  assert.equal((await get()).status, 200);
  const pending = Promise.withResolvers();
  cache.put.mock.mockImplementationOnce(() => pending.promise);
  const wait = t.mock.fn();
  assert.equal((await get({}, '', wait)).status, 200);
  assert.equal(wait.mock.callCount(), 1);
  pending.reject(Error('late failure'));
  await wait.mock.calls[0].arguments[0];
});

test('withdrawal refuses official session and versioned launcher while catalog remains cached', async t => {
  const { get, objects, env, entries } = CachedFixture(t);
  const fixture = AggregateFixture(['drawing-defense']);
  objects.set(aggregateKey, fixture.objects.get(aggregateKey));
  env.GAME_RELEASE_BUCKET.list = () => ({ objects: fixture.listed, truncated: false });
  const listed = await (await get()).json();
  const game = listed.games.find(value => value.id === 'drawing-defense');
  env.ANONYMOUS_RECORDS_ENABLED = '1';
  env.AUTH_SESSION_SECRET = 'local-catalog-session-test-secret';
  const prepare = env.REHAB_DB.prepare;
  env.REHAB_DB.prepare = sql => ({ ...prepare(sql), bind() { return this; }, run() {}, first() { return { count: 1 }; } });
  const session = () => onRequestPost({ env, request: new Request('https://trainerhub.cc/api/official-game-sessions', {
    method: 'POST', body: JSON.stringify({ gameId: game.id, version: game.release.version, subjectId: crypto.randomUUID() }),
  }) });
  const launcher = () => launch({ env, request: new Request(game.release.launchUrl) });
  assert.equal((await session()).status, 201);
  assert.equal((await launcher()).status, 200);
  objects.delete('releases/drawing-defense/2.0.3/release.json');
  entries.clear();
  assert.deepEqual(await (await get()).json(), listed);
  assert.deepEqual(await (await session()).json(), { error: 'Game release unavailable.' });
  assert.equal((await launcher()).status, 404);
});

const aggregateKey = 'official-catalog/v1.json';
function AggregateFixture(ids) {
  const fixture = Fixture();
  const games = {};
  const listed = [];
  for (const gameId of ids) {
    const { objects, manifest, metadata } = Fixture(gameId);
    for (const [key, bytes] of objects) fixture.objects.set(key, bytes);
    const key = `official-games/${gameId}/current.json`;
    const etag = createHash('md5').update(objects.get(key)).digest('hex');
    listed.push({ key, etag });
    const { version, contentSha256, approvedAt, presentation, capabilities } = manifest;
    const { author, trainer, category, preview, copy } = metadata;
    games[gameId] = { currentEtag: etag, entry: { version, contentSha256, approvedAt, presentation,
      capabilities, metadata: { author, trainer, category, preview, copy } } };
  }
  fixture.objects.set(aggregateKey, Buffer.from(JSON.stringify({ schemaVersion: 1, games })));
  return { ...fixture, games, listed };
}

test('registered catalog matches source response bytes with one get and one list', async t => {
  const fixture = AggregateFixture(Object.keys(officialGameReleases));
  const bucket = fixture.env.GAME_RELEASE_BUCKET;
  const response = async () => (await onRequestGet({ env: fixture.env, request: new Request('https://trainerhub.cc/api/games') })).text();
  const expected = await response();
  assert.equal(JSON.parse(expected).games.length, Object.keys(officialGameReleases).length + 1);
  bucket.list = t.mock.fn(() => ({ objects: fixture.listed, truncated: false }));
  const get = t.mock.method(bucket, 'get');
  assert.equal(await response(), expected);
  assert.deepEqual(get.mock.calls.map(call => call.arguments[0]), [aggregateKey]);
  assert.deepEqual(bucket.list.mock.calls[0].arguments, [{ prefix: 'official-games/' }]);
  assert.equal(bucket.list.mock.callCount(), 1);
});

test('verified game bytes and the official catalog index both expose declared offline play', async t => {
  const id = 'drawing-defense';
  const fixture = AggregateFixture([id]);
  const source = Fixture(id, '2.0.3', { offline: true });
  for (const [key, bytes] of source.objects) fixture.objects.set(key, bytes);
  assert.equal((await List(fixture)).find(game => game.slug === id).offline, true);

  fixture.games[id].entry.metadata.offline = true;
  fixture.objects.set(aggregateKey, Buffer.from(JSON.stringify({ schemaVersion: 1, games: fixture.games })));
  const bucket = fixture.env.GAME_RELEASE_BUCKET;
  bucket.list = () => ({ objects: fixture.listed, truncated: false });
  const get = t.mock.method(bucket, 'get');
  assert.equal((await List(fixture)).find(game => game.slug === id).offline, true);
  assert.deepEqual(get.mock.calls.map(call => call.arguments[0]), [aggregateKey]);
});

test('aggregate listing fallbacks preserve source results', async t => {
  for (const failure of ['new', 'rollback', 'absent', 'hostile', 'missing-entry', 'invalid', 'get', 'list', 'missing', 'cursor', 'repeat', 'pages']) {
    const fixture = AggregateFixture(['drawing-defense', 'moving-card']);
    const bucket = fixture.env.GAME_RELEASE_BUCKET;
    const id = 'drawing-defense';
    const key = fixture.listed[0].key;
    if (['new', 'rollback'].includes(failure)) {
      const next = Fixture(id, failure === 'new' ? '3.0.0' : '1.0.0');
      for (const [path, bytes] of next.objects) fixture.objects.set(path, bytes);
      fixture.listed[0].etag = createHash('md5').update(next.objects.get(key)).digest('hex');
    }
    if (failure === 'absent') { fixture.objects.delete(key); fixture.listed.shift(); }
    if (failure === 'hostile') fixture.games[id].entry.metadata.launchUrl = 'https://hostile.example';
    if (failure === 'missing-entry') delete fixture.games[id];
    fixture.objects.set(aggregateKey, Buffer.from(JSON.stringify({ schemaVersion: 1, games: fixture.games })));
    if (failure === 'invalid') fixture.objects.set(aggregateKey, Buffer.from('{'));
    if (failure === 'missing') fixture.objects.delete(aggregateKey);
    const expected = await List(fixture);
    const get = t.mock.method(bucket, 'get');
    if (failure === 'get') get.mock.mockImplementationOnce(() => { throw Error('offline'); });
    bucket.list = ({ cursor }) => {
      if (failure === 'list') throw Error('offline');
      if (failure === 'cursor') return { objects: [], truncated: true };
      if (failure === 'repeat') return { objects: [], truncated: true, cursor: 'same' };
      if (failure === 'pages' && !cursor) return { objects: [], truncated: true, cursor: 'next' };
      return { objects: fixture.listed, truncated: false };
    };
    assert.deepEqual(await List(fixture), expected, failure);
    const count = get.mock.callCount();
    if (['absent', 'pages'].includes(failure)) assert.equal(count, 1, failure);
    else if (['new', 'rollback', 'hostile', 'missing-entry'].includes(failure)) assert.equal(count, 4, failure);
    else assert.ok(count > 50, failure);
  }
});

test('invalid display fields fall back independently to verified source bytes', async t => {
  const fixture = AggregateFixture(['drawing-defense', 'moving-card']);
  const bucket = fixture.env.GAME_RELEASE_BUCKET;
  const expected = await List(fixture);
  bucket.list = () => ({ objects: fixture.listed, truncated: false });
  const get = t.mock.method(bucket, 'get');
  for (const mutate of [
    row => { row.currentEtag = row.currentEtag.toUpperCase(); },
    row => { row.entry.version = '../1.0.0'; },
    row => { row.entry.contentSha256 = 'a'; },
    row => { row.entry.capabilities = ['eye-tracking']; },
    row => { row.entry.capabilities = ['pointer', 'pointer']; },
    row => { row.entry.presentation = 'shell'; },
    row => { row.entry.approvedAt = 'yesterday'; },
    row => { row.entry.metadata.preview = 'https://hostile.example/x.webp'; },
    row => { row.entry.metadata.category = 'memory'; },
    row => { row.entry.metadata.author = 'a'.repeat(121); },
    row => { row.entry.metadata.offline = 'true'; },
    row => { Object.assign(row.entry.metadata, { preview: null, offline: true }); },
    row => { row.entry.metadata.copy.en.title = ''; },
    row => { row.entry.metadata.copy.en.origin = 'https://hostile.example'; },
  ]) {
    const games = structuredClone(fixture.games);
    mutate(games['drawing-defense']);
    fixture.objects.set(aggregateKey, Buffer.from(JSON.stringify({ schemaVersion: 1, games })));
    get.mock.resetCalls();
    assert.deepEqual(await List(fixture), expected);
    assert.equal(get.mock.callCount(), 4);
  }
});

test('a failed aggregate read followed by complete source reads populates the edge cache', async t => {
  const { env, get, cache, bucket } = CachedFixture(t);
  env.GAME_RELEASE_BUCKET.list = () => ({ objects: [], truncated: false });
  bucket.mock.mockImplementationOnce(() => { throw Error('aggregate unavailable'); });
  const games = (await (await get()).json()).games;
  assert.ok(games.some(game => game.slug === 'drawing-defense'));
  assert.equal(cache.put.mock.callCount(), 1);
});

test('aggregate accepts every release capability on each permitted registered game', async () => {
  const { releaseCapabilities, ValidateRelease, ReleaseValidationError } = await import('../../../usergamerunner/functions/_lib/release.js');
  const { ParseOfficialCatalog } = await import('../_lib/gameCatalog.js');
  const ids = Object.keys(officialGameReleases);
  const { games } = AggregateFixture(ids);
  const accepted = new Set();
  for (const id of ids) {
    const { manifest } = Fixture(id);
    for (const capability of releaseCapabilities) {
      manifest.capabilities = [capability];
      try { ValidateRelease(manifest, id, manifest.version); }
      catch (error) {
        if (!(error instanceof ReleaseValidationError)) throw error;
        continue;
      }
      accepted.add(capability);
      games[id].entry.capabilities = [capability];
      const source = JSON.stringify({ schemaVersion: 1, games: { [id]: games[id] } });
      assert.ok(ParseOfficialCatalog(source).has(id), id + ' ' + capability);
    }
  }
  assert.deepEqual(accepted, new Set(releaseCapabilities));
});

for (const failure of ['encoded byte limit', 'declared object size', 'unsupported schema']) {
  test('catalog falls back to sources for ' + failure, async t => {
    const fixture = AggregateFixture(['drawing-defense']);
    const expected = await List(fixture);
    const { maxOfficialCatalogBytes } = await import('../_lib/gameCatalog.js');
    const { games } = fixture;
    games['drawing-defense'].entry.metadata.author = 'Aggregate author';
    if (failure === 'encoded byte limit') games.unregistered = '界'.repeat(Math.ceil(maxOfficialCatalogBytes / 3));
    const source = JSON.stringify({ schemaVersion: failure === 'unsupported schema' ? 2 : 1, games });
    assert.ok(source.length < maxOfficialCatalogBytes);
    if (failure === 'encoded byte limit') assert.ok(Buffer.byteLength(source) > maxOfficialCatalogBytes);
    const bucket = fixture.env.GAME_RELEASE_BUCKET;
    bucket.list = () => ({ objects: fixture.listed, truncated: false });
    const readText = t.mock.fn(() => source);
    t.mock.method(bucket, 'get').mock.mockImplementationOnce(() => ({
      size: failure === 'declared object size' ? maxOfficialCatalogBytes + 1 : source.length, text: readText,
    }));
    const actual = await List(fixture);
    assert.equal(readText.mock.callCount(), failure === 'declared object size' ? 0 : 1);
    assert.deepEqual(actual, expected);
  });
}

test('missing aggregate starts all registered reads together before bounded extra reads', async () => {
  const registered = Object.keys(officialGameReleases);
  const extras = Array.from({ length: 9 }, (_, i) => `extra-game-${i}`);
  const fixture = AggregateFixture([...registered, ...extras]);
  fixture.objects.delete(aggregateKey);
  const bucket = fixture.env.GAME_RELEASE_BUCKET;
  bucket.list = () => ({ objects: fixture.listed, truncated: false });
  const get = bucket.get;
  const started = [];
  let firstCompletion;
  let activeExtras = 0;
  let peakExtras = 0;
  bucket.get = async key => {
    if (!key.endsWith('/current.json')) return get(key);
    const id = key.split('/')[1];
    started.push(id);
    const extra = extras.includes(id);
    if (extra) peakExtras = Math.max(peakExtras, ++activeExtras);
    const value = await get(key);
    firstCompletion ??= started.length;
    if (extra) activeExtras--;
    return value;
  };
  await List(fixture);
  assert.equal(firstCompletion, registered.length);
  assert.deepEqual(started, [...registered, ...extras]);
  assert.equal(peakExtras, 8);
});

test('a complete listing discovers a new official game without an aggregate', async () => {
  const fixture = AggregateFixture(['brand-new-game']);
  fixture.objects.delete(aggregateKey);
  fixture.env.GAME_RELEASE_BUCKET.list = () => ({ objects: fixture.listed, truncated: false });
  assert.ok((await List(fixture)).some(game => game.slug === 'brand-new-game'));
});

test('brand-new-game publishes, lists, opens and saves before revocation while its slug stays reserved', async t => {
  const { PublishRelease } = await import('../../../../scripts/publish-official-game.mjs');
  const { CreateRawDataEnvironment } = await import('../_lib/rawDataTestFixtures.mjs');
  const { authCookieName, CreateSessionForUser } = await import('../_lib/auth.js');
  const { onRequestPost: save } = await import('./records.js');
  const { onRequestPost: submit } = await import('./game-submissions.js');
  const gameId = 'brand-new-game';
  const { env, sqlite } = CreateRawDataEnvironment();
  t.after(() => sqlite.close());
  const fixture = Fixture(gameId);
  const { objects, manifest, metadata } = fixture;
  objects.clear();
  const files = new Map([['index.html', Buffer.from('x')], ['preview.webp', Buffer.from('p')],
    ['game.json', Buffer.from(JSON.stringify(metadata))]]);
  manifest.files = [...files].map(([path, bytes]) => ({ path, size: bytes.length, sha256: sha256(bytes) }));
  manifest.contentSha256 = sha256(JSON.stringify(manifest.files));
  const request = async (key, options) => {
    if (options?.method === 'PUT') objects.set(key, Buffer.from(options.body));
    return objects.get(key) ?? null;
  };
  request.list = async prefix => ({ keys: [...objects.keys()].filter(key => key.startsWith(prefix)) });
  await PublishRelease(manifest, files, request);
  env.GAME_RELEASE_BUCKET = fixture.env.GAME_RELEASE_BUCKET;
  env.GAME_RELEASE_BUCKET.list = async ({ prefix }) => ({
    objects: (await request.list(prefix)).keys.map(key => ({ key })), truncated: false,
  });
  const listed = (await List(fixture)).filter(game => game.slug === gameId);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].release.presentation, 'game');
  const subjectId = crypto.randomUUID();
  const post = (path, body) => new Request('https://trainerhub.cc/api/' + path, {
    method: 'POST', headers: { Origin: 'https://trainerhub.cc', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const launch = () => onRequestPost({ env, request: post('official-game-sessions', { gameId, subjectId }) });
  const response = await launch();
  assert.equal(response.status, 201);
  const session = await response.json();
  const payload = { appId: 'rehabtrainerhub', runtimeId: 'hub', subjectId, officialGameVersion: session.version,
    runSessionToken: session.token, record: { id: session.recordId, gameId, moduleId: gameId,
      score: { schema: 'rehab-trainer.game-score/v1', gameId, summary: {}, rounds: [] } } };
  const record = body => save({ env, request: post('records', body) });
  assert.equal((await record(payload)).status, 201);
  const row = sqlite.prepare('SELECT * FROM training_records WHERE id = ?');
  const original = row.get(session.recordId);
  for (const moduleId of [gameId, ' ' + gameId + ' ', gameId.toUpperCase()]) {
    for (const otherId of [null, 'other-game']) {
      assert.equal((await record({ ...payload, record: { id: session.recordId, gameId: otherId, moduleId } })).status, 400);
      assert.deepEqual(row.get(session.recordId), original);
    }
  }
  manifest.status = 'revoked';
  objects.set(`releases/${gameId}/${manifest.version}/release.json`, Buffer.from(JSON.stringify(manifest)));
  assert.equal((await launch()).status, 503);
  assert.equal((await record(payload)).status, 400);
  sqlite.prepare('INSERT INTO app_users (id, created_at, updated_at) VALUES (?, ?, ?)').run('owner', 'now', 'now');
  const token = await CreateSessionForUser(env, { id: 'owner' });
  env.GAME_QUARANTINE_BUCKET = { put: assert.fail };
  const submission = (slug = gameId) => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ slug, version: '1.0.0', title: 'Game', developerName: 'Owner',
      trainer: 'brain', category: 'attention', jsPsychVersion: 'none' })) form.set(key, value);
    return submit({ env, request: new Request('https://trainerhub.cc/api/game-submissions', { method: 'POST', body: form,
      headers: { Origin: 'https://trainerhub.cc', Cookie: authCookieName + '=' + token, 'Content-Length': '1024' } }) });
  };
  assert.equal((await submission()).status, 409);
  // Public activity names are reserved too, without a lookup in storage.
  for (const name of ['peripheral-vision', 'four-in-a-row', 'sequence-memory', 'target-click', 'light-switch-puzzle']) {
    assert.equal((await submission(name)).status, 409, name);
  }
  env.GAME_RELEASE_BUCKET = { head: async () => { throw Error('offline'); } };
  assert.equal((await submission()).status, 503);
  assert.equal((await launch()).status, 503);
  assert.equal((await record(payload)).status, 503);
  assert.deepEqual(row.get(session.recordId), original);
});

test('partial listings never populate the edge cache', async t => {
  const { env, get, cache } = CachedFixture(t);
  env.GAME_RELEASE_BUCKET.list = ({ cursor }) => {
    if (cursor) throw Error('offline');
    return { objects: [{ key: 'official-games/partial/current.json' }], truncated: true, cursor: 'next' };
  };
  const { games } = await (await get()).json();
  assert.ok(games.some(game => game.slug === 'drawing-defense'));
  assert.ok(!games.some(game => game.slug === 'partial'));
  assert.equal(cache.put.mock.callCount(), 0);
});

test('complete listing appends at most 500 sorted extra current pointers', async () => {
  const extras = Array.from({ length: 502 }, (_, i) => 'extra-' + String(501 - i).padStart(3, '0'));
  const fixture = AggregateFixture(['drawing-defense', ...extras]);
  fixture.env.GAME_RELEASE_BUCKET.list = () => ({
    objects: [...fixture.listed, { key: 'official-games/ignored/releases/current.json' },
      { key: 'official-games/bad slug/current.json' }, { key: 'other/ignored/current.json' }],
    truncated: false,
  });
  const official = (await List(fixture)).filter(game => game.release.presentation === 'game').map(game => game.slug);
  assert.deepEqual(official, ['drawing-defense', ...extras.sort().slice(0, 500)]);
});

test('catalog timing measures overlapping backend reads and cache body access', async t => {
  const { env, entries, cache, get } = CachedFixture(t);
  let now = 0;
  t.mock.method(Date, 'now', () => now);
  const query = Promise.withResolvers();
  const aggregate = Promise.withResolvers();
  const body = Promise.withResolvers();
  const page = Promise.withResolvers();
  const listingStarted = Promise.withResolvers();
  cache.match.mock.mockImplementationOnce(() => { now = 2; });
  env.REHAB_DB.prepare = () => ({ all: () => query.promise });
  env.GAME_RELEASE_BUCKET.get = () => aggregate.promise;
  env.GAME_RELEASE_BUCKET.list = ({ cursor }) => {
    if (cursor) return page.promise;
    listingStarted.resolve();
    return { objects: [], truncated: true, cursor: 'private' };
  };
  const result = get();
  await listingStarted.promise;
  now = 5;
  aggregate.resolve({ size: 29, text: () => body.promise });
  await new Promise(resolve => setImmediate(resolve));
  now = 9;
  body.resolve('{"schemaVersion":1,"games":{}}');
  await new Promise(resolve => setImmediate(resolve));
  now = 15;
  page.resolve({ objects: [], truncated: false });
  await new Promise(resolve => setImmediate(resolve));
  now = 21;
  query.resolve({ results: [], meta: { duration: 1.5, served_by_region: 'APAC' } });
  const miss = await result;
  assert.deepEqual(miss.headers.get('Server-Timing')?.split(/, */).sort(), [
    'match;dur=2', 'r2get;dur=3', 'r2text;dur=4', 'r2list;dur=13;desc="2"',
    'games;dur=13', 'total;dur=21', 'd1;dur=19', 'd1sql;dur=1.5;desc="APAC"',
  ].sort());
  assert.equal(await miss.text(), '{"games":[]}');
  const stored = [...entries.values()][0];
  assert.equal(await stored.clone().text(), '{"builtAt":21,"games":[]}');
  assert.equal(stored.headers.has('Server-Timing'), false);
  cache.match.mock.mockImplementationOnce(() => ({ status: 200, json() { now += 7; return stored.json(); } }));
  const hit = await get();
  assert.equal(hit.headers.get('Server-Timing'), 'match;dur=7;desc="hit"');
  assert.equal(await hit.text(), '{"games":[]}');
});

test('catalog timing omits failed reads and filters D1 metadata', async t => {
  const { env } = Fixture();
  t.mock.method(Date, 'now', () => 10);
  env.GAME_RELEASE_BUCKET.get = async key => { if (key === aggregateKey) throw Error('private'); return null; };
  env.GAME_RELEASE_BUCKET.list = async () => { throw Error('private'); };
  for (const meta of [undefined, null, { duration: Infinity }, { duration: -1 }, { duration: '9' },
    { duration: 0, served_by_region: 'US", private' }, { duration: 0, served_by_region: ['US'] }]) {
    env.REHAB_DB.prepare = () => ({ all: async () => ({ results: [], meta }) });
    const response = await onRequestGet({ env, request: new Request('https://trainerhub.cc/api/games') });
    const expected = ['games;dur=0', 'd1;dur=0', 'total;dur=0'];
    if (meta?.duration === 0) expected.push('d1sql;dur=0');
    assert.deepEqual(response.headers.get('Server-Timing')?.split(/, */).sort(), expected.sort());
  }
});
