import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { parseArgs } from 'node:util';
import { isMainThread, MessageChannel, Worker, workerData } from 'node:worker_threads';
import { AcceptGameMessage, IsGameResult } from '../../packages/ui/src/selfContainedGame.js';
import { CreateRawCoordinateRecorder, ValidateRawCoordinateCsv } from '../../packages/ui/src/rawCoordinateRecorder.js';
import { NormalizeAggregateResult } from '../../apps/usergamerunner/runtime/gameBridge-1.0.0.js';
import { HandleRequest } from '../../apps/usergamerunner/functions/[[path]].js';
import { OfficialGameCatalogKey } from '../../apps/usergamerunner/functions/_lib/officialCatalog.js';
import { PackageKey, ReleaseKey } from '../../apps/usergamerunner/functions/_lib/release.js';
import { CreateMemoryBucket } from '../../apps/rehabtrainerhub/functions/_lib/rawDataTestFixtures.mjs';
import { BuildOfficialGameRelease } from '../publish-official-game.mjs';
import { browserApiHandlers, CreateBrowserDatabase } from '../r2-browser-fixtures.mjs';

const { values } = parseArgs({ options: { quick: { type: 'boolean', default: false }, 'cpu-scale': { type: 'string', default: '1' } } });
const cpuScale = Number(values['cpu-scale']);
assert.ok(Number.isFinite(cpuScale) && cpuScale > 0, '--cpu-scale requires a finite positive number.');
const root = resolve(import.meta.dirname, '../..');
const gameId = 'gesture-battler';
const sessionNonce = 'ac8cf04a-33cd-4411-90e7-fd4066575103';
const settings = { difficulty: 'normal', hand: 'any', holdMs: 800, strictness: 85, targetCount: 10,
  audio: true, volume: 0.7, countdown: 3, hints: true, language: 'en' };
const rows = [];

async function Measure(layer, operation, fullCount, run, options = {}) {
  const count = values.quick ? Math.max(3, Math.ceil(fullCount / 25)) : fullCount;
  const warmup = Math.max(1, Math.min(500, Math.ceil(count / 10)));
  const samples = [];
  for (let index = 0; index < warmup + count; index++) {
    const prepared = options.prepare?.(index);
    const input = prepared instanceof Promise ? await prepared : prepared;
    const start = performance.now();
    const output = run(input);
    const result = options.async ? await output : output;
    const elapsed = (performance.now() - start) * 1000;
    options.check?.(result);
    if (index >= warmup) samples.push(elapsed);
  }
  samples.sort((a, b) => a - b);
  const mean = samples.reduce((sum, sample) => sum + sample, 0) / count;
  const percentile = fraction => samples[Math.ceil(count * fraction) - 1];
  const measuredUs = { mean, p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99) };
  const reportedUs = Object.fromEntries(Object.entries(measuredUs).map(([key, time]) => [key, time * cpuScale]));
  const halfRttUs = options.rtt ? reportedUs.mean / 2 : null;
  const frameUs = halfRttUs ?? reportedUs.mean;
  rows.push({ layer, operation, count, warmup, measuredOpsPerSecond: 1e6 / mean, measuredUs, reportedUs,
    halfRttUs, jsonBytes: options.jsonBytes ?? null,
    budgetPercent: options.perFrame ? { hand66ms: frameUs / 660, render16ms7: frameUs / 167 } : null });
}

function GameMessage(type, payload) {
  return { schema: 'trainerhub.game/v1', gameId, version: '2.1.2', sessionNonce, sequence: 1, type, payload };
}

function GameResult(count) {
  const rounds = Array.from({ length: count }, (_, index) => ({
    cast: index + 1, gesture: index % 5, target: (index + Number(index % 8 === 0)) % 5,
    similarity: 80 + index % 21, holdMs: 650 + index % 301, hit: Number(index % 8 !== 0),
    enemyHp: 9 - index % 10, combo: index % 8,
  }));
  return { config: settings, score: { schema: 'rehab-trainer.game-score/v1', gameId,
    summary: { casts: count, hits: count - Math.ceil(count / 8), misses: Math.ceil(count / 8), maxCombo: 7,
      targets: 5, minHoldMs: 650, maxHoldMs: 950, meanHoldMs: 800, durationMs: count * 1000, strictness: 85 }, rounds } };
}

function Landmarks(count, offset) {
  return Array.from({ length: count }, (_, index) => ({
    x: (216 + offset + index * 9) / 1000, y: (692 - offset - index * 8) / 1000, z: -(index + 1) / 1000,
  }));
}

async function MeasureValidation(results) {
  for (const [type, payload] of [['ready', {}], ['settings', settings], ['input-start', { hand: 'any' }]]) {
    const message = GameMessage(type, payload);
    const state = { gameId, version: message.version, sessionNonce, sequence: 0, complete: false,
      capabilities: ['hand-tracking', 'settings-storage'] };
    await Measure('Validation', 'AcceptGameMessage / ' + type, 30000, () => AcceptGameMessage(message, state), {
      prepare: index => { message.sequence = index + 1; }, check: accepted => assert.equal(accepted, true),
    });
  }
  for (const { count, payload, iterations } of results) {
    await Measure('Validation', 'IsGameResult / ' + count + ' rounds', iterations, () => IsGameResult(payload, gameId),
      { check: accepted => assert.equal(accepted, true) });
  }
  for (const count of [50, 512]) {
    const metrics = Object.fromEntries(Array.from({ length: count }, (_, index) => ['metric' + index, index / 4]));
    const aggregate = { status: 'completed', score: 80, durationMs: 60000, trialCount: 50, metrics };
    assert.deepEqual(NormalizeAggregateResult(aggregate), aggregate);
    await Measure('Validation', 'NormalizeAggregateResult / ' + count + ' metrics', count === 50 ? 4000 : 1000,
      () => NormalizeAggregateResult(aggregate));
  }
}

async function MeasureRecorder(handFrame) {
  const recorder = CreateRawCoordinateRecorder(['hand']);
  let frameCount = 0;
  function NextFrame() {
    handFrame.payload.timestamp = frameCount * 66;
    handFrame.sequence = ++frameCount;
    return handFrame;
  }
  await Measure('Recorder', 'Record / hand frame', 30000, frame => recorder.Record('hand', frame),
    { prepare: NextFrame, perFrame: true });
  while (frameCount < 36000) recorder.Record('hand', NextFrame());
  const [file] = recorder.Files();
  assert.equal(file.rows, 36000);
  assert.equal(file.truncated, false);
  await Measure('Recorder', 'Files / 36000 frames', 150, () => recorder.Files());
  await Measure('Recorder', 'ValidateRawCoordinateCsv / 36000 rows', 100, () => ValidateRawCoordinateCsv('hand', file.csv),
    { check: count => assert.equal(count, 36000) });
  return Buffer.byteLength(file.csv);
}

async function MeasureTransport(target, messages) {
  const { port1, port2 } = new MessageChannel();
  const worker = target === 'worker' ? new Worker(new URL(import.meta.url), { workerData: port2, transferList: [port2] }) : null;
  if (!worker) port2.on('message', message => port2.postMessage(message));
  let pending;
  port1.on('message', message => pending(message));
  function Echo(message) {
    return new Promise(resolveEcho => {
      pending = resolveEcho;
      port1.postMessage(message);
    });
  }
  try {
    for (const { label, message, iterations, perFrame } of messages) {
      assert.deepEqual(await Echo(message), message);
      await Measure('Port RTT', target + ' / ' + label, iterations, () => Echo(message), { async: true, rtt: true, perFrame });
    }
  } finally {
    port1.close();
    if (worker) await worker.terminate();
    else port2.close();
  }
}

async function LoadHttpFixture() {
  const game = resolve(root, 'apps/rehabtrainerhub/games', gameId);
  const asset = 'preview.webp';
  let manifest, bytes, source;
  if (existsSync(resolve(game, 'dist'))) {
    const release = await BuildOfficialGameRelease(gameId);
    manifest = release.manifest;
    bytes = release.files.get(asset);
    source = 'local dist';
  } else {
    // A clean checkout can serve the same preview against its tracked release receipt.
    source = 'docs/releases/gesture-battler-2.1.2.json';
    manifest = JSON.parse(await readFile(resolve(root, source), 'utf8'));
    bytes = await readFile(resolve(game, 'public', asset));
  }
  assert.ok(manifest.capabilities.includes('hand-tracking') && bytes?.length);
  const { version, contentSha256 } = manifest;
  const catalog = { schemaVersion: 1, gameId, currentVersion: version, releases: { [version]: { contentSha256 } } };
  const objects = new Map([
    [OfficialGameCatalogKey(gameId), Buffer.from(JSON.stringify(catalog))],
    [ReleaseKey(gameId, version), Buffer.from(JSON.stringify(manifest))],
    [PackageKey(gameId, version, asset), bytes],
  ]);
  const bucket = { async get(key) {
    const body = objects.get(key);
    return body && { body, size: body.length, text: async () => body.toString('utf8'),
      arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.length) };
  } };
  return { version, contentSha256, asset, bytes, source, bucket };
}

async function MeasureHttp(result, fixture) {
  const { version, asset, bytes, bucket } = fixture;
  const base = 'http://localhost/games/' + gameId + '/' + version + '/';
  for (const [operation, path] of [['Runner / launcher HTML', ''], ['Runner / ' + asset, 'package/' + asset]]) {
    const context = { request: new Request(base + path), env: { GAME_RELEASE_BUCKET: bucket } };
    const response = await HandleRequest(context);
    assert.equal(response.status, 200);
    if (path) assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
    else assert.match(await response.text(), /<html\b/i);
    await Measure('HTTP', operation, 500, () => HandleRequest(context),
      { async: true, check: response => assert.equal(response.status, 200) });
  }

  const sqlite = new DatabaseSync(':memory:');
  try {
    const migrations = resolve(root, 'apps/rehabtrainerhub/migrations');
    for (const file of (await readdir(migrations)).filter(file => file.endsWith('.sql')).sort()) {
      sqlite.exec(await readFile(resolve(migrations, file), 'utf8'));
    }
    const env = { REHAB_DB: CreateBrowserDatabase(sqlite), GAME_RELEASE_BUCKET: bucket, RAW_DATA: CreateMemoryBucket(),
      AUTH_SESSION_SECRET: crypto.randomUUID(), ANONYMOUS_RECORDS_ENABLED: '1' };
    async function PrepareSave(index) {
      const subjectId = crypto.randomUUID();
      const headers = { 'Content-Type': 'application/json', Origin: 'http://localhost', 'CF-Connecting-IP': '127.0.0.' + (index + 1) };
      const post = (path, body) => new Request('http://localhost' + path, { method: 'POST', headers, body: JSON.stringify(body) });
      const path = '/api/official-game-sessions';
      const session = await browserApiHandlers[path]({ request: post(path, { subjectId, gameId, version }), env });
      assert.equal(session.status, 201);
      const { token, recordId } = await session.json();
      return { env, request: post('/api/records', { appId: 'rehabtrainerhub', runtimeId: 'hub', subjectId,
        officialGameVersion: version, runSessionToken: token, record: { id: recordId, moduleId: gameId, gameId, ...result } }) };
    }
    await Measure('HTTP', 'Hub / fresh 50-round save', 150, browserApiHandlers['/api/records'],
      { prepare: PrepareSave, async: true, check: response => assert.equal(response.status, 201) });
    const { count, warmup } = rows.at(-1);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS total FROM training_records').get().total, count + warmup);
  } finally {
    sqlite.close();
  }
}

function PrintTable(report) {
  console.log([report.mode, process.version, report.cpu, process.platform + '/' + process.arch].join(', '));
  console.log(cpuScale === 1 ? 'Measured times (µs).' : 'Naive low-end time estimate (measured µs × ' + cpuScale + '). Ops/s are measured.');
  console.log('Budget is mean time as % of 66 ms / 16.7 ms. Hand port budgets use mean RTT/2.');
  console.log('');
  console.log('| Layer | Operation | n | JSON B | Measured ops/s | Mean µs | p50 µs | p95 µs | p99 µs | RTT/2 µs | Budget % |');
  console.log('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const row of rows) {
    const { mean, p50, p95, p99 } = row.reportedUs;
    const budget = row.budgetPercent;
    console.log('| ' + [row.layer, row.operation, row.count, row.jsonBytes ?? '', row.measuredOpsPerSecond.toFixed(1),
      ...[mean, p50, p95, p99].map(time => time.toFixed(2)), row.halfRttUs?.toFixed(2) ?? '',
      budget ? budget.hand66ms.toFixed(3) + ' / ' + budget.render16ms7.toFixed(3) : ''].join(' | ') + ' |');
  }
}

async function Main() {
  const fixture = await LoadHttpFixture();
  const handFrame = { schema: 'trainerhub.input/v1', sequence: 1, type: 'frame', sessionNonce,
    payload: { timestamp: 66, landmarks: Landmarks(21, 0) } };
  const poseFrame = { ...handFrame, payload: { timestamp: 66, videoWidth: 640, videoHeight: 480,
    hands: [Landmarks(21, 0), Landmarks(21, 300)], pose: Landmarks(4, 150) } };
  const results = [[50, 2000], [500, 500], [4000, 150]].map(([count, iterations]) => ({ count, iterations, payload: GameResult(count) }));
  await MeasureValidation(results);
  const clones = [['hand frame', handFrame, 5000, true], ['pose frame', poseFrame, 3000, true],
    ...results.map(({ count, payload, iterations }) => [count + '-round result', payload, iterations, false])];
  for (const [label, payload, iterations, perFrame] of clones) {
    await Measure('Clone', label, iterations, () => structuredClone(payload), { perFrame, jsonBytes: Buffer.byteLength(JSON.stringify(payload)) });
  }
  const csvBytes = await MeasureRecorder(structuredClone(handFrame));
  const messages = [
    { label: 'ready', message: GameMessage('ready', {}), iterations: 4000 },
    { label: 'hand frame', message: handFrame, iterations: 3000, perFrame: true },
    { label: '4000-round result', message: GameMessage('result', results.at(-1).payload), iterations: 150 },
  ];
  for (const target of ['same thread', 'worker']) await MeasureTransport(target, messages);
  await MeasureHttp(results[0].payload, fixture);
  const report = { mode: values.quick ? 'quick' : 'full', node: process.version, cpu: cpus()[0]?.model,
    platform: process.platform, arch: process.arch, cpuScale, reportedTimes: cpuScale === 1 ? 'measured' : 'naive scaled estimate',
    csvBytes, gameId, version: fixture.version, releaseSource: fixture.source, contentSha256: fixture.contentSha256,
    asset: fixture.asset, assetBytes: fixture.bytes.length, rows };
  const directory = resolve(root, '.tmp/bench');
  await mkdir(directory, { recursive: true });
  await writeFile(resolve(directory, 'message-layers.json'), JSON.stringify(report, null, 2) + '\n');
  PrintTable(report);
}

if (isMainThread) await Main();
else workerData.on('message', message => workerData.postMessage(message));
