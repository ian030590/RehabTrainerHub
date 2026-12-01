import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { spawnSync } from 'node:child_process';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function Fixture() {
  const bytes = Buffer.from('<!doctype html><title>Game</title>');
  const files = new Map([['index.html', bytes]]);
  const entries = [{ path: 'index.html', size: bytes.length, sha256: digest(bytes), contentType: 'text/html' }];
  const manifest = { schemaVersion: 1, status: 'approved', gameId: 'drawing-defense', version: '2.0.2',
    name: 'Game', entry: 'index.html', runtime: { name: 'native', major: 1 }, presentation: 'game',
    files: entries, contentSha256: digest(JSON.stringify(entries)) };
  const old = { ...manifest, version: '2.0.1' };
  const catalog = { schemaVersion: 1, gameId: manifest.gameId, currentVersion: old.version,
    releases: { [old.version]: { contentSha256: old.contentSha256 } } };
  const pointer = 'official-games/drawing-defense/current.json';
  const objects = new Map([[pointer, Buffer.from(JSON.stringify(catalog))],
    ['releases/drawing-defense/2.0.1/release.json', Buffer.from(JSON.stringify(old))],
    ['releases/drawing-defense/2.0.1/files/index.html', bytes]]);
  const writes = [];
  const request = async (key, options = {}) => {
    if (options.method === 'PUT') { writes.push(key); objects.set(key, Buffer.from(options.body)); }
    return objects.get(key) ?? null;
  };
  return { manifest, files, catalog, pointer, objects, writes, request };
}

test('publisher verifies assets then manifest before activating current, and retains old approved versions for rollback', async () => {
  const { PublishRelease, ActivateOfficialGameVersion } = await import('./publish-official-game.mjs');
  const fixture = Fixture();
  await PublishRelease(fixture.manifest, fixture.files, fixture.request);
  assert.deepEqual(fixture.writes, ['releases/drawing-defense/2.0.2/files/index.html',
    'releases/drawing-defense/2.0.2/release.json', fixture.pointer, 'official-catalog/v1.json']);
  const catalog = JSON.parse(fixture.objects.get(fixture.pointer));
  assert.equal(catalog.currentVersion, '2.0.2');
  assert.deepEqual(Object.keys(catalog.releases), ['2.0.1', '2.0.2']);
  await ActivateOfficialGameVersion(fixture.request, 'drawing-defense', '2.0.1');
  assert.equal(JSON.parse(fixture.objects.get(fixture.pointer)).currentVersion, '2.0.1');
  const pointerBefore = fixture.objects.get(fixture.pointer);
  fixture.objects.set('releases/drawing-defense/9.0.0/release.json', Buffer.from(JSON.stringify({ ...fixture.manifest, version: '9.0.0' })));
  await assert.rejects(ActivateOfficialGameVersion(fixture.request, 'drawing-defense', '9.0.0'), /official|trusted/i);
  assert.deepEqual(fixture.objects.get(fixture.pointer), pointerBefore);
  fixture.objects.set('releases/drawing-defense/2.0.2/release.json', Buffer.from(JSON.stringify({ ...fixture.manifest, status: 'revoked' })));
  await assert.rejects(ActivateOfficialGameVersion(fixture.request, 'drawing-defense', '2.0.2'), /approved/i);
  assert.deepEqual(fixture.objects.get(fixture.pointer), pointerBefore);
});

test('upload failure, corrupted readback and immutable conflicts never change current', async () => {
  const { PublishRelease } = await import('./publish-official-game.mjs');
  for (const failure of ['upload', 'corrupt', 'conflict']) {
    const fixture = Fixture();
    const before = fixture.objects.get(fixture.pointer);
    if (failure === 'conflict') fixture.objects.set('releases/drawing-defense/2.0.2/files/index.html', Buffer.from('different'));
    const request = async (key, options = {}) => {
      if (key.endsWith('/files/index.html') && options.method === 'PUT') {
        if (failure === 'upload') throw new Error('Upload failed');
        if (failure === 'corrupt') return fixture.request(key, { ...options, body: 'corrupt' });
      }
      return fixture.request(key, options);
    };
    await assert.rejects(PublishRelease(fixture.manifest, fixture.files, request), /Upload failed|verification|immutable/i);
    assert.deepEqual(fixture.objects.get(fixture.pointer), before);
    assert.ok(!fixture.writes.includes(fixture.pointer));
  }
});

test('bootstrap accepts receipt digests only after verifying the stored manifest and files', async () => {
  const { ActivateOfficialGameVersion } = await import('./publish-official-game.mjs');
  const fixture = Fixture();
  fixture.objects.delete(fixture.pointer);
  await assert.rejects(ActivateOfficialGameVersion(fixture.request, 'drawing-defense', '2.0.1'), /official|trusted/i);
  await assert.rejects(ActivateOfficialGameVersion(fixture.request, 'drawing-defense', '2.0.1', { trustedHistory: { '2.0.1': { contentSha256: 'f'.repeat(64) } } }), /digest/i);
  assert.equal(fixture.objects.has(fixture.pointer), false);
  await ActivateOfficialGameVersion(fixture.request, 'drawing-defense', '2.0.1', { trustedHistory: fixture.catalog.releases });
  assert.equal(JSON.parse(fixture.objects.get(fixture.pointer)).currentVersion, '2.0.1');
});

test('catalog rebuild verifies stored bytes, skips races and supports read-only dry runs', async () => {
  const { RebuildOfficialCatalog } = await import('./publish-official-game.mjs');
  const fixture = Fixture();
  const key = 'official-catalog/v1.json';
  const dry = await RebuildOfficialCatalog(fixture.request, { dryRun: true });
  assert.equal(dry.count, 1);
  assert.deepEqual(fixture.writes, []);
  assert.deepEqual(await RebuildOfficialCatalog(fixture.request), dry);
  const bytes = fixture.objects.get(key);
  assert.equal(dry.bytes, bytes.length);
  assert.equal(dry.sha256, digest(bytes));
  let reads = 0;
  const raced = await RebuildOfficialCatalog(async (path, options) => {
    if (path === fixture.pointer && ++reads === 2) return Buffer.from('changed');
    return fixture.request(path, options);
  });
  assert.equal(raced.count, 0);
  await assert.rejects(RebuildOfficialCatalog(async (path, options) => path === key && !options
    ? Buffer.from('corrupt') : fixture.request(path, options)), /verification/i);
});

test('verified activation survives aggregate failure and reports recovery', async t => {
  const { PublishRelease } = await import('./publish-official-game.mjs');
  const fixture = Fixture();
  const events = [];
  const warn = t.mock.method(console, 'warn', () => {});
  const result = await PublishRelease(fixture.manifest, fixture.files, async (key, options) => {
    events.push([key, options?.method ?? 'GET']);
    if (key === 'official-catalog/v1.json') throw Error('offline');
    return fixture.request(key, options);
  });
  const put = events.findIndex(([key, method]) => key === fixture.pointer && method === 'PUT');
  assert.deepEqual(events[put + 1], [fixture.pointer, 'GET']);
  assert.ok(events.findIndex(([key]) => key === 'official-catalog/v1.json') > put + 1);
  assert.equal(result.currentVersion, fixture.manifest.version);
  assert.match(warn.mock.calls[0].arguments[0], /node scripts\/publish-official-game.mjs --rebuild-catalog/);
});

test('rebuild-only CLI exits nonzero on failure and dry-run prints a digest', () => {
  for (const status of [404, 503]) {
    const fake = `globalThis.fetch = async (_, options) => new Response(null, { status: options.method ? 500 : ${status} });`;
    const result = spawnSync(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(fake),
      'scripts/publish-official-game.mjs', '--rebuild-catalog', '--dry-run'], { encoding: 'utf8',
      env: { ...process.env, CLOUDFLARE_API_TOKEN: 'fixture', CLOUDFLARE_ACCOUNT_ID: 'fixture' } });
    assert.equal(result.status, status === 404 ? 0 : 1, result.stderr);
    if (status === 404) {
      const body = '{"schemaVersion":1,"games":{}}';
      assert.deepEqual(JSON.parse(result.stdout), { count: 0, bytes: body.length, sha256: digest(body) });
    } else assert.match(result.stderr, /R2 GET failed/);
  }
});

test('a malformed built legacy entry prevents any catalog PUT and leaves source listing available', async t => {
  const { RebuildOfficialCatalog } = await import('./publish-official-game.mjs');
  const { default: legacy } = await import('../apps/rehabtrainerhub/games/drawing-defense/public/game.json', { with: { type: 'json' } });
  const { onRequestGet } = await import('../apps/rehabtrainerhub/functions/api/games.js');
  const fixture = Fixture();
  legacy.copy.en.extra = 'unexpected';
  t.after(() => { delete legacy.copy.en.extra; });
  await assert.rejects(RebuildOfficialCatalog(fixture.request), /Invalid catalog entry/);
  assert.deepEqual(fixture.writes, []);
  const response = await onRequestGet({ request: new Request('https://trainerhub.cc/api/games'), env: {
    GAME_RELEASE_BUCKET: { async get(key) {
      const bytes = await fixture.request(key);
      return bytes && { size: bytes.length, text: () => bytes.toString('utf8') };
    }, list: () => ({ objects: [{ key: fixture.pointer }], truncated: false }) },
    REHAB_DB: { prepare: () => ({ all: () => ({ results: [] }) }) },
  } });
  assert.deepEqual((await response.json()).games.map(game => game.id), ['drawing-defense']);
});

test('first publication rejects an occupied slug before any object write', async () => {
  const { PublishRelease } = await import('./publish-official-game.mjs');
  const fixture = Fixture();
  fixture.manifest.gameId = 'brand-new-game';
  const key = 'releases/brand-new-game/1.0.0/release.json';
  fixture.objects.set(key, Buffer.from('{}'));
  for (const failure of ['third-party', 'missing-object', 'malformed', 'offline', 'cursor-loop']) {
    fixture.request.list = async (prefix, cursor) => {
      assert.equal(prefix, 'releases/brand-new-game/');
      if (!cursor || failure === 'cursor-loop') return { keys: [], cursor: 'next' };
      if (failure === 'offline') throw Error('offline');
      return { keys: [key] };
    };
    if (failure === 'missing-object') fixture.objects.delete(key);
    if (failure === 'malformed') fixture.objects.set(key, Buffer.from('{'));
    await assert.rejects(PublishRelease(fixture.manifest, fixture.files, fixture.request));
    assert.deepEqual(fixture.writes, [], failure);
  }
});

test('R2 HTTP listing accepts a short terminal page and refuses uncertain first publications before PUT', async t => {
  const { CreateR2Request, PublishRelease } = await import('./publish-official-game.mjs');
  t.mock.property(process, 'env', { ...process.env, CLOUDFLARE_ACCOUNT_ID: 'fixture', CLOUDFLARE_API_TOKEN: 'fixture' });
  const request = await CreateR2Request();
  const fixture = Fixture();
  const gameId = 'brand-new-game';
  fixture.manifest.gameId = gameId;
  const prefix = 'releases/' + gameId + '/';
  const manifestKey = prefix + '1.0.0/release.json';
  let pages;
  const cursors = [];
  const limits = [];
  const puts = [];
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    if (options.method === 'PUT') puts.push(url.pathname);
    if (url.pathname.endsWith('/objects')) {
      assert.equal(url.searchParams.get('prefix'), prefix);
      cursors.push(url.searchParams.get('cursor'));
      limits.push(url.searchParams.get('per_page'));
      return pages.shift();
    }
    if (url.pathname.endsWith('/' + manifestKey)) return Response.json({ presentation: 'package' });
    return new Response(null, { status: 404 });
  });
  pages = [Response.json({ success: true, result: [] })];
  assert.deepEqual(await request.list(prefix), { keys: [], cursor: null });
  assert.deepEqual(limits, ['1000']);
  for (const [responses, expected, error] of [
    [[Response.json({ success: true, result: [], result_info: { cursor: 'next', is_truncated: true, per_page: 20 } }),
      Response.json({ success: true, result: [{ key: manifestKey }] })], [null, 'next'], /slug already in use/],
    [[new Response(null, { status: 503 })], [null], /Unable to list/],
    [[Response.json({ success: true, result: Array(1000).fill({ key: prefix + 'file' }) })], [null], /Invalid release listing/],
    ...[null, {}, { is_truncated: 1 }, { is_truncated: true }].map(info => [
      [Response.json({ success: true, result: [], result_info: info })], [null], /listing/]),
  ]) {
    pages = responses;
    cursors.length = 0;
    await assert.rejects(PublishRelease(fixture.manifest, fixture.files, request), error);
    assert.deepEqual(cursors, expected);
    assert.deepEqual(puts, []);
  }
  assert.ok(limits.every(limit => limit === '1000'));
});

test('direct first activation refuses an occupied slug before any PUT', async () => {
  const { ActivateOfficialGameVersion } = await import('./publish-official-game.mjs');
  const { manifest, files, objects, writes, request } = Fixture();
  const gameId = 'brand-new-game';
  const prefix = 'releases/' + gameId + '/';
  objects.set(prefix + '1.0.0/release.json', Buffer.from('{}'));
  objects.set(prefix + manifest.version + '/release.json', Buffer.from(JSON.stringify({ ...manifest, gameId })));
  for (const [path, bytes] of files) objects.set(prefix + manifest.version + '/files/' + path, bytes);
  request.list = async prefix => ({ keys: [...objects.keys()].filter(key => key.startsWith(prefix)) });
  const trustedHistory = { [manifest.version]: { contentSha256: manifest.contentSha256 } };
  await assert.rejects(ActivateOfficialGameVersion(request, gameId, manifest.version, { trustedHistory }), /Game slug already in use/);
  assert.deepEqual(writes, []);
});
