import assert from 'node:assert/strict';
import test from 'node:test';
import { Property } from './propertyTesting.mjs';
import { MergeHubGames } from '../apps/rehabtrainerhub/app/hubGames.js';
import { onRequest } from '../apps/rehabtrainerhub/functions/_middleware.js';
import releases from '../packages/ui/src/officialGameReleases.json' with { type: 'json' };
import { HandleRequest } from '../apps/usergamerunner/functions/[[path]].js';
import { IsTrafficMoveBlocked, CalculateAmbientSpawnDistance } from '../apps/rehabtrainerhub/games/driving-rehab/traffic/drivingTraffic.ts';
import { WaitForField } from '../apps/rehabtrainerhub/games/complex-search/logic/fieldSettle.ts';
import { GetCloudflareCredentials } from './cloudflare-credentials.mjs';
import { ResolveDecoderDock } from '../apps/rehabtrainerhub/games/hart-chart/runtime/decoderDock.ts';
import { GetAllowedOrigins, RequireDatabase } from '../apps/rehabtrainerhub/functions/_lib/auth.js';
import { GetSheetDetents } from '../packages/ui/src/bottomSheetMotion.ts';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { ProcessRawDataSync } from '../apps/rehabtrainerhub/functions/_lib/rawDataSync.js';
import { ProcessGameReviewIssueJobs } from '../apps/rehabtrainerhub/functions/_lib/gameReviewIssues.js';
import { onRequestGet } from '../apps/rehabtrainerhub/functions/api/education-feed.js';
import * as platform from '../packages/ui/src/gamePlatform.ts';
import { StartTour } from '../apps/rehabtrainerhub/games/asteroid-shield/runtime/tour.ts';
import { CreateSignedValue } from '../apps/rehabtrainerhub/functions/_lib/auth.js';
import { VerifyOfficialGameSession } from '../apps/rehabtrainerhub/functions/_lib/officialGames.js';

test('P03 e22e2d36 publication collisions preserve catalog objects', () =>
  Property([20, 20], ([count, offset]) => {
    const catalog = Array.from({ length: count + 1 }, (_, id) => ({ id }));
    const published = catalog.map((_, index) => ({ id: (offset + index) % catalog.length }));
    published.push({ id: catalog.length });
    const result = MergeHubGames(catalog, published);
    assert.deepEqual(result.map(game => game.id), [...catalog.keys(), catalog.length]);
    catalog.forEach((game, index) => assert.equal(result[index], game));
  }));

test('P04 2f3d9903 retired assets stop before cache lookup', () =>
  Property([65535], ([suffix]) => {
    for (const id of Object.keys(releases)) {
      let delegated = 0;
      const read = path => onRequest({
        request: new Request('https://trainerhub.cc/games/' + id + '/' + path),
        next: () => ++delegated,
      });
      const retired = read('assets/' + suffix + '/index.html');
      assert.equal(retired.status, 410);
      assert.equal(retired.headers.get('Cache-Control'), 'no-store');
      assert.equal(delegated, 0);
      assert.equal(read('index.html'), 1);
    }
    assert.ok(Object.keys(releases).length);
  }));

test('P05 bb02a72f 2a41de41 both preview paths retain camera and referrer policies', async () => {
  for (const version of ['1.0.0', '1.1.0']) for (const method of ['GET', 'HEAD']) {
    for (const filename of ['preview', 'preview.html']) for (const status of [200, 308]) {
      const url = 'https://runner.example/input/eye-tracking-' + version + '/' + filename;
      const response = await HandleRequest({ request: new Request(url, { method }), env: {},
        next: () => new Response(null, { status, headers: { 'Referrer-Policy': 'no-referrer' } }) });
      assert.equal(response.status, status);
      assert.match(response.headers.get('Permissions-Policy'), /camera=\(self\)/);
      assert.equal(response.headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
    }
  }
});

test('P07 9e8c7413 overlapping vehicles can move apart', () =>
  Property([1000, 100, 360], ([centerX, width, degrees]) => {
    const box = { centerX, centerZ: 0, halfWidth: width + 2, halfLength: width + 3, angle: degrees * Math.PI / 180 };
    const from = { ...box, centerX: centerX + 1 };
    for (const step of [0, 0.5]) {
      assert.equal(IsTrafficMoveBlocked(from, { ...from, centerX: from.centerX + step }, box), false);
    }
    assert.equal(IsTrafficMoveBlocked(from, box, box), true);
  }));

test('P08 9e8c7413 ambient spawn respects six metre finish margin', () =>
  Property([5000, 400], ([player, horizon]) => {
    const candidate = player + horizon;
    for (const margin of [5, 6, 7]) {
      assert.equal(CalculateAmbientSpawnDistance(player, candidate + margin, horizon), margin < 6 ? null : candidate);
    }
  }));

test('P10 c0ab3d6b stable pre-entry frames and cancelled callbacks cannot finish layout', () =>
  Property([16, 1500], ([frames, width]) => {
    let tick, timeout, calls = 0;
    const cancel = WaitForField({
      request: new Promise(() => {}), entered: () => false, size: () => ({ width: width + 1, height: 600 }),
      frame: callback => { tick = callback; return 1; }, set: callback => { timeout = callback; return 2; },
      clear() {}, cancelFrame() {},
    }, () => calls++);
    for (let i = 0; i < frames + 3; i++) tick();
    assert.equal(calls, 0);
    cancel();
    tick();
    timeout();
    assert.equal(calls, 0);
  }));

test('P12 161b577f Wrangler JSON supplies the refreshed token', () =>
  Property([65535, 10], async ([id, padding]) => {
    const token = 'fake-' + id, account = 'account-' + id;
    const calls = [];
    const credentials = await GetCloudflareCredentials({ env: { CLOUDFLARE_ACCOUNT_ID: account },
      readFileImpl: async () => '', runWranglerImpl: async args => {
        calls.push(args);
        return JSON.stringify({ token: ' '.repeat(padding + 1) + token + '\n' });
      } });
    assert.deepEqual(calls, [['auth', 'token', '--json']]);
    assert.deepEqual(credentials, { account, token });
  }));

test('P14 6cd243dc explicit decoder docks and orientation defaults', () => {
  for (const portrait of [true, false]) {
    assert.equal(ResolveDecoderDock(portrait, null), portrait ? 'bottom' : 'right');
    for (const dock of ['left', 'right', 'top', 'bottom']) assert.equal(ResolveDecoderDock(portrait, dock), dock);
  }
});

test('P16 10def3f0 remote origins exclude local development origins', () =>
  Property([65535], ([host]) => {
    const local = GetAllowedOrigins({}, new Request('http://localhost:3010'));
    const remote = GetAllowedOrigins({}, new Request('https://host-' + host + '.example'));
    const development = [...local].filter(origin => ['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
    assert.ok(development.length > 1);
    for (const origin of development) assert.equal(remote.has(origin), false);
  }));

test('P17 fc11d7b3 either binding spelling returns the original database', () =>
  Property([65535], ([id]) => {
    const database = { id };
    for (const key of ['REHAB_DB', 'rehab_db']) assert.equal(RequireDatabase({ [key]: database }), database);
    assert.throws(() => RequireDatabase({}), /binding/);
  }));

test('P19 f8a93b7d sheet detents account for the safe inset', () =>
  Property([2000, 200], ([height, inset]) => {
    for (const viewport of [height, height + 300]) for (const top of [inset, inset + 24]) {
      const { large, medium } = GetSheetDetents(viewport, top);
      assert.equal(large, Math.max(0, viewport - Math.max(24, top + 12)));
      assert.ok(medium <= large);
    }
  }));


function Hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

async function Archive(id, kinds, mismatch) {
  const subjectId = '12345678-1234-4234-8234-' + String(id).padStart(12, '0');
  const recordedDate = '2026-10-24';
  const bytes = new TextEncoder().encode('score\n' + id);
  const objects = new Map(kinds.map(kind => {
    const key = kind + '/' + subjectId + '/run-' + id + '.csv';
    return [key, { key, size: bytes.length, etag: 'etag', version: '1', body: bytes,
      customMetadata: { subjectId, recordedDate }, arrayBuffer: () => bytes.buffer }];
  }));
  const bucket = {
    get: key => objects.get(key), head: key => objects.get(key), delete: key => objects.delete(key), put() {},
    list: ({ prefix }) => ({ objects: [...objects.values()].filter(item => item.key.startsWith(prefix)) }),
  };
  const paths = [];
  const summary = await ProcessRawDataSync({ RAW_DATA: bucket, OCULOMOTOR_DATA: bucket,
    PCLOUD_API_HOST: 'eapi.pcloud.com', PCLOUD_ACCESS_TOKEN: 'fixture' }, {
    log() {}, fetch: async (url, { body }) => {
      if (new URL(url).pathname !== '/checksumfile') return new Response(null, { status: 410 });
      const path = body.get('path');
      paths.push(path);
      return Response.json({ result: 0, sha256: mismatch === 'digest' ? Hash('different') : Hash(bytes),
        metadata: { name: path.split('/').at(-1), size: bytes.length + Number(mismatch === 'size'),
          fileid: 42, parentfolderid: 1, isfolder: false } });
    },
  });
  return { summary, paths, retained: objects.size };
}

test('P01 16d46aac archive reconciliation requires both verified digest and size', () =>
  Property([10000], async ([id]) => {
    for (const mismatch of ['digest', 'size', null]) {
      const { summary, paths, retained } = await Archive(id, ['guests'], mismatch);
      assert.ok(paths.length);
      assert.equal(summary.deleted, Number(!mismatch));
      assert.equal(retained, Number(Boolean(mismatch)));
    }
  }));

test('P02 5be9be6c guest and account archives have separate destinations', () =>
  Property([10000], async ([id]) => {
    const { paths, summary } = await Archive(id, ['users', 'guests'], null);
    assert.equal(summary.deleted, 2);
    assert.equal(new Set(paths).size, 2);
    assert.ok(paths.some(path => path.includes('/guest-eye/')));
    assert.ok(paths.some(path => path.includes('/eye/')));
  }));

test('P06 1407dcfb 9868baa5 Issue jobs and education feeds reject manual redirects', async t => {
  const key = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
  t.mock.method(console, 'warn', () => {});
  for (const status of [301, 302, 303, 307, 308]) {
    const redirects = [];
    const upstream = async (_, init) => {
      redirects.push(init.redirect);
      return new Response(null, { status, headers: { Location: 'https://fixture.example/' } });
    };
    const mock = t.mock.method(globalThis, 'fetch', upstream);
    const response = await onRequestGet({ request: new Request('https://trainerhub.cc/api/education-feed'), env: { BLOGGER_API_KEY: 'fixture' } });
    mock.mock.restore();
    assert.equal(response.status, 502);
    let job = { id: 'job', release_id: 'fixture', kind: 'create_issue', attempts: 1 };
    let retried = false;
    const db = { batch: statements => statements.map(() => ({ meta: { changes: 1 } })),
      prepare: sql => ({ bind() { return this; }, first() {
        if (sql.includes('RETURNING')) { const result = job; job = null; return result; }
        return { id: 'fixture', slug: 'fixture', version: '1.0.0' };
      }, run() { retried = sql.includes('last_error'); } }) };
    await ProcessGameReviewIssueJobs({ REHAB_DB: db, GITHUB_APP_ID: '1', GITHUB_APP_INSTALLATION_ID: '2',
      GITHUB_REVIEW_REPOSITORY_ID: '3', GITHUB_APP_PRIVATE_KEY: key }, { fetch: upstream });
    assert.equal(retried, true);
    assert.deepEqual(redirects, ['manual', 'manual']);
  }
});

test('P09 b737545b aggregate byte limit and paired result details', () =>
  Property([50, 500], ([extra, score]) => {
    const valid = payload => platform.IsGamePlatformResultMessage({ schema: platform.gamePlatformMessageSchema,
      type: platform.gamePlatformResultMessageType, sessionNonce: 'x'.repeat(32), sequence: 1, payload });
    const base = { status: 'completed', score };
    assert.ok(valid(base));
    assert.ok(valid({ ...base, details: {}, detailRows: [] }));
    assert.equal(valid({ ...base, details: {} }), false);
    assert.equal(valid({ ...base, detailRows: [] }), false);
    const metrics = Object.fromEntries(Array.from({ length: 240 + extra }, (_, i) => ['m' + String(i).padStart(63, '0'), 0]));
    assert.ok(Buffer.byteLength(JSON.stringify({ ...base, metrics })) > 16000);
    assert.ok(valid({ ...base, metrics, details: {}, detailRows: [] }));
    assert.equal(valid({ ...base, metrics }), false);
  }));

function ReleaseFixture(id) {
  const gameId = 'drawing-defense', version = '2.0.' + id;
  const files = [{ path: 'index.html', size: 1, sha256: Hash('x'), contentType: 'text/html; charset=utf-8' }];
  const release = { schemaVersion: 1, status: 'approved', gameId, version, name: 'Fixture', entry: 'index.html',
    runtime: { name: 'native', major: 1 }, presentation: 'game', capabilities: ['pointer'], files, contentSha256: Hash(JSON.stringify(files)) };
  const catalog = { schemaVersion: 1, gameId, currentVersion: version, releases: { [version]: { contentSha256: release.contentSha256 } } };
  const following = { ...release, version: '3.0.0', files: [{ ...files[0], sha256: Hash('y') }] };
  following.contentSha256 = Hash(JSON.stringify(following.files));
  const bucket = { get(key) {
    const value = key === 'official-games/' + gameId + '/current.json' ? catalog
      : key === 'releases/' + gameId + '/' + version + '/release.json' ? release
      : key === 'releases/' + gameId + '/3.0.0/release.json' ? following : null;
    if (!value) return null;
    const source = JSON.stringify(value);
    return { text: () => source, json: () => value, size: Buffer.byteLength(source) };
  } };
  return { release, following, catalog, env: { GAME_RELEASE_BUCKET: bucket, AUTH_SESSION_SECRET: 'fixture-secret-abcdefghijklmnopqrstuvwxyz' } };
}

test('P11 5660c037 standalone native launcher accepts both languages', () =>
  Property([1000], async ([id]) => {
    const { release, env } = ReleaseFixture(id);
    for (const lang of ['zh', 'en']) {
      const request = new Request('https://runner.example/games/drawing-defense/' + release.version + '/?lang=' + lang);
      assert.equal((await HandleRequest({ request, env })).status, 200);
    }
  }));

test('P18 0171dbfa pinned signed release survives current change and rejects withdrawal or digest mismatch', () =>
  Property([1000], async ([id]) => {
    const { release, following, catalog, env } = ReleaseFixture(id);
    const { gameId, version, contentSha256 } = release;
    const claims = { purpose: 'official-game-result', gameId, version, contentSha256, recordId: 'record-' + id, userId: null, subjectId: 'subject-' + id };
    const verify = async digest => VerifyOfficialGameSession({ record: { id: claims.recordId, gameId, moduleId: gameId },
      officialGameVersion: version, runSessionToken: await CreateSignedValue({ ...claims, contentSha256: digest }, env.AUTH_SESSION_SECRET, 3600) }, env, null, claims.subjectId);
    catalog.currentVersion = '3.0.0';
    catalog.releases['3.0.0'] = { contentSha256: following.contentSha256 };
    assert.ok(await verify(contentSha256));
    assert.equal(await verify(Hash('changed')), false);
    release.status = 'revoked';
    assert.equal(await verify(contentSha256), false);
  }));

test('P13 250dbde4 constrained tour panels dock on the roomier side', async t => {
  let panel, rect, height;
  const element = () => ({ style: {}, setAttribute() {}, append() {}, focus() {}, remove() {},
    getBoundingClientRect: () => ({ width: 100, height: panel }) });
  const window = { innerWidth: 500, get innerHeight() { return height; }, addEventListener() {}, removeEventListener() {} };
  let overlay;
  const document = { createElement: element, querySelector: () => ({ getBoundingClientRect: () => rect }),
    body: { append: (_, dialog) => { overlay = dialog; } } };
  for (const [key, value] of Object.entries({ window, document, HTMLElement: class {} })) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key]);
  }
  await Property([200, 40], ([extra, margin]) => {
    height = 350 + extra;
    panel = height - 100;
    for (const delta of [-1, 0, 1]) for (const place of ['bottom', 'top']) {
      rect = { top: 60 + margin, bottom: height - (60 + margin + delta), left: 40, width: 100, right: 140 };
      const dispose = StartTour([{ target: '#fixture', place }], { lang: 'en', zIndex: 2 });
      assert.equal(overlay.style.top, (delta > 0 || (delta === 0 && place === 'bottom') ? 92 : 8) + 'px');
      dispose();
    }
  });
});

async function LoadDrivingFunctions() {
  const root = new URL('../apps/rehabtrainerhub/games/driving-rehab/', import.meta.url);
  const parse = async file => ts.createSourceFile(file, await readFile(new URL(file, root), 'utf8'), ts.ScriptTarget.Latest, true);
  const runtime = await parse('three-driving-rehab.ts');
  const renderer = await parse('pixel/pixelRenderer.ts');
  const methods = runtime.statements.find(node => ts.isClassDeclaration(node) && node.name?.text === 'ThreeDrivingRehabPlugin').members
    .filter(node => ['getPixelBudget', 'getTrafficActorCollisionBox'].includes(node.name?.text));
  const sizing = renderer.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'CalculatePixelCanvasSize');
  const source = 'class Driving { ' + methods.map(node => node.getText(runtime)).join('\n') + '}\n' + sizing.getText(renderer).replace('export ', '');
  return new Function(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText +
    '\nreturn { runtime: new Driving(), size: CalculatePixelCanvasSize };')();
}

const driving = LoadDrivingFunctions();
test('P15 91efe09a vehicle kind selects collision dimensions independently of scale', async () => {
  const { runtime } = await driving;
  await Property([2000, 2000, 360], ([x, z, heading]) => {
    for (const kind of ['scooter', 'car']) {
      const box = runtime.getTrafficActorCollisionBox({ x, z, heading, kind, group: { scale: { x: 1, z: 1 } } });
      assert.deepEqual(box, { centerX: x, centerZ: z, angle: heading,
        halfWidth: kind === 'scooter' ? 0.55 : 1, halfLength: kind === 'scooter' ? 0.95 : 2.25 });
    }
  });
});

test('P20 2fd315ca low quality uses the Full HD pixel budget at each DPR', async () => {
  const { runtime, size } = await driving;
  runtime.renderQuality = { level: 'low' };
  for (let ratio = 1; ratio <= 4; ratio++) {
    assert.deepEqual(size(1920 / ratio, 1080 / ratio, ratio, runtime.getPixelBudget()), { width: 480, height: 270 });
  }
});
