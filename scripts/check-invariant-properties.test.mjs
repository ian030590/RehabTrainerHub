import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { Property, Random } from './propertyTesting.mjs';
import { Toggle, CreateLightsPuzzle, lightsConfig } from '../apps/rehabtrainerhub/games/lights-out/logic/lightsOut.ts';
import { TrainingPlanWeek } from '../apps/rehabtrainerhub/functions/_lib/trainingPlans.js';
import { RemoveGazeSamples } from '../apps/rehabtrainerhub/functions/_lib/recordSummary.js';
import { OrderLobbyGames } from '../apps/rehabtrainerhub/app/lobbyRecommendations.js';
import { CreateSensorInputBroker } from '../packages/ui/src/sensorInputBroker.js';
import { CreateRawCoordinateRecorder, rawCoordinateColumns, ValidateRawCoordinateCsv } from '../packages/ui/src/rawCoordinateRecorder.js';
import { RestoreSettings } from '../apps/rehabtrainerhub/games/hart-chart/runtime/settingsMemory.ts';
import { CreateMaze, mazeSizes } from '../apps/rehabtrainerhub/games/maze/logic/maze.ts';
import { FindLine as FindTicLine } from '../apps/rehabtrainerhub/games/tic-tac-toe/logic/ticTacToe.ts';
import { FindLine as FindConnectLine } from '../apps/rehabtrainerhub/games/connect4/logic/connect4.ts';
import { CreateSlidingPuzzle, slidingConfig } from '../apps/rehabtrainerhub/games/sliding-puzzle/logic/slidingPuzzle.ts';
import { CreateNumberGrid } from '../apps/rehabtrainerhub/games/sudoku/logic/numberGrid.ts';
import { FindPath, boardSizes } from '../apps/rehabtrainerhub/games/hex/logic/hex.ts';
import { BuildOculomotorCsvRows } from '../apps/rehabtrainerhub/games/oculomotor-training/oculomotorCsvRows.ts';
import { IsOculomotorCsvPayload } from '../packages/ui/src/oculomotorCsv.js';
import { IsGamePlatformManifest } from '../packages/ui/src/gamePlatform.ts';
import { NormalizePackagePath } from '../apps/usergamerunner/functions/_lib/release.js';

test('Lights pressing any easy cell twice restores every board', () => {
  for (let mask = 0; mask < 512; mask++) {
    const initial = Array.from({ length: 9 }, (_, i) => Boolean(mask & (1 << i)));
    for (let cell = 0; cell < 9; cell++) {
      const board = [...initial];
      Toggle(board, 3, cell);
      assert.notEqual(board[cell], initial[cell]);
      Toggle(board, 3, cell);
      assert.deepEqual(board, initial);
    }
  }
});

test('Week Monday through Sunday contains each date in a Gregorian cycle', () => {
  const day = 86400000;
  for (let time = Date.UTC(2000, 0, 1); time < Date.UTC(2400, 0, 1); time += day) {
    const date = new Date(time).toISOString().slice(0, 10);
    const { start, end } = TrainingPlanWeek(date);
    assert.equal(new Date(start).getUTCDay(), 1);
    assert.equal(Date.parse(end) - Date.parse(start), 6 * day);
    assert.ok(start <= date && date <= end);
  }
});

test('Redaction preserves omission flags on repeated nested passes', () =>
  Property([8, 65535], ([depth, value]) => {
    let tree = { gaze_samples: [value], webgazer_data: { value }, value };
    let expected = { gaze_samples_omitted: true, webgazer_data_omitted: true, value };
    for (let i = 0; i <= depth; i++) {
      tree = { children: [tree, null], gaze_samples: [] };
      expected = { children: [expected, null], gaze_samples_omitted: true };
    }
    const once = RemoveGazeSamples(tree);
    assert.deepEqual(once, expected);
    assert.deepEqual(RemoveGazeSamples(once), once);
  }));

function ReferenceRawCoordinateCsv(kind, csv) {
  const maximumRows = 36000;
  if (!Object.hasOwn(rawCoordinateColumns, kind) || typeof csv !== 'string' || csv.includes('\r')) return null;
  const lines = csv.split('\n', maximumRows + 3);
  if (lines.pop() !== '' || lines.shift() !== rawCoordinateColumns[kind].join(',') || lines.length < 1 || lines.length > maximumRows) return null;
  const numberPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
  let last = -Infinity;
  for (const line of lines) {
    const cells = line.split(',', rawCoordinateColumns[kind].length + 1);
    if (cells.length !== rawCoordinateColumns[kind].length || cells[0] === ''
      || cells.some(cell => cell !== '' && (!numberPattern.test(cell) || !Number.isFinite(Number(cell))))) return null;
    const time = Number(cells[0]);
    if (time < 0 || (last === -Infinity ? time !== 0 : time - last < 1000 / 30 - 0.001)) return null;
    last = time;
  }
  return lines.length;
}

test('Recorder output validates and UTF-8 bytes match the ASCII line count', () =>
  Property([65535, 10], ([seed, count]) => {
    const random = Random(seed);
    const kinds = ['head', 'pose', 'hand', 'tongue'];
    const recorder = CreateRawCoordinateRecorder(kinds);
    const point = () => ({ x: random(), y: -random(), z: random() * 1e-10 });
    for (let i = 0; i <= count; i++) {
      const landmarks = Array.from({ length: 21 }, point);
      const payload = { timestamp: 40 * i, yaw: random(), pitch: NaN, roll: -Infinity, face: true,
        landmarks, hands: [landmarks], pose: Array.from({ length: 4 }, point), mouth: point(), label: 'Tongue_Left', confidence: random() };
      for (const kind of kinds) recorder.Record(kind, { type: 'frame', payload });
    }
    const files = recorder.Files();
    assert.deepEqual(files.map(item => item.kind), kinds);
    for (const { kind, csv, rows } of files) {
      assert.equal(rows, count + 1);
      const expected = ReferenceRawCoordinateCsv(kind, csv);
      assert.equal(expected, rows);
      assert.equal(ValidateRawCoordinateCsv(kind, csv), expected);
      assert.equal(Buffer.byteLength(csv), csv.length);
    }
  }));

test('Raw coordinate CSV agrees with the reference at numeric, row and timestamp boundaries', () => {
  const header = rawCoordinateColumns.head.join(',') + '\n';
  function Check(kind, csv, expected) {
    const reference = ReferenceRawCoordinateCsv(kind, csv);
    assert.equal(reference, expected);
    assert.equal(ValidateRawCoordinateCsv(kind, csv), reference);
  }
  const overflow = 2n ** 1024n - 2n ** 970n;
  for (const cell of ['', '+.5', '1.', '-0', '001E+2', '-1e-999', '0e99999', String(overflow - 1n),
    `-${overflow - 1n}.99`, `0.${'0'.repeat(700)}1e1009`]) {
    Check('head', header + `0,${cell},,,\n`, 1);
  }
  for (const cell of ['.', '1e', 'e5', '1e999', 'NaN', 'Infinity', ' 1', '+', '1e-', '１', '1\u2028',
    String(overflow), String(overflow + 1n), `-${overflow}0e-1`, `0.${'0'.repeat(700)}2e1009`]) {
    Check('head', header + `0,${cell},,,\n`, null);
  }
  for (const row of [',,,,\n', '0,,,,,\n', '0,,,\n', '0,,,,', '0,\r,,,\n', '0,,,,\r\n', '\n', '']) {
    Check('head', header + row, null);
  }
  const file = header + '0,,,,\n';
  Check('unknown', file, null);
  Check('toString', file, null);
  Check('head', null, null);
  Check('head', 0, null);
  Check('head', file.replace('yaw', 'Yaw'), null);
  for (const times of [['0.0'], ['-0'], ['-1e-999'], ['0', '33.333'], ['0', String(1000 / 30 - 0.001)]]) {
    Check('head', header + times.map(time => time + ',,,,\n').join(''), times.length);
  }
  for (const times of [['1'], ['0', '-1'], ['0', '0'], ['0', '33.332'], ['0', '80', '40'], ['0', '1e999']]) {
    Check('head', header + times.map(time => time + ',,,,\n').join(''), null);
  }
  const full = header + Array.from({ length: 36000 }, (_, i) => (i * 40) + ',,,,\n').join('');
  Check('head', full, 36000);
  Check('head', full + (36000 * 40) + ',,,,\n', null);
});

test('Raw coordinate CSV agrees with the reference on seeded cell and delimiter mutations', () => {
  const random = Random(8675309);
  const pick = items => items[Math.floor(random() * items.length)];
  const header = rawCoordinateColumns.head.join(',') + '\n';
  const tokens = ['0', '-.45', '+1.', '3E-2', '1e308', '1.7976931348623158e308', '0e9999', ''];
  const alphabet = '00123456789+-.Ee,\n\r x';
  for (let i = 0; i < 4096; i++) {
    const time = pick(['40', '34', '1E2']);
    const cells = [time, pick(tokens), pick(tokens), pick(tokens), pick(tokens)];
    const cell = Math.floor(random() * cells.length);
    const value = cells[cell];
    const at = Math.floor(random() * (value.length + 1));
    const remove = Math.floor(random() * 3);
    const insert = Array.from({ length: Math.floor(random() * 4) }, () => pick(alphabet)).join('');
    cells[cell] = value.slice(0, at) + insert + value.slice(at + remove);
    const csv = header + '0,,,,\n' + cells.join(',') + '\n';
    assert.equal(ValidateRawCoordinateCsv('head', csv), ReferenceRawCoordinateCsv('head', csv), JSON.stringify(csv));
  }
});

test('Raw coordinate CSV validation scans without splitting the input into arrays', t => {
  const csv = rawCoordinateColumns.head.join(',') + '\n0,1,2,3,1\n';
  const expected = ReferenceRawCoordinateCsv('head', csv);
  const split = t.mock.method(String.prototype, 'split');
  const actual = ValidateRawCoordinateCsv('head', csv);
  split.mock.restore();
  assert.equal(actual, expected);
  assert.equal(split.mock.callCount(), 0);
});

test('Lobby ordering conserves the objects in every tier', () =>
  Property([20, 65535], ([count, seed]) => {
    const random = Random(seed);
    const games = Array.from({ length: count + 3 }, (_, i) => ({ id: 'game-' + i }));
    const played = games.filter((_, i) => i === 0 || (i >= 3 && random() < 0.5))
      .map(({ id }) => ({ gameId: id, count: 1 + Math.floor(random() * 5), lastPlayedAt: '2026-01-01' }));
    const result = OrderLobbyGames(games, played, { 'game-0': { 'game-1': 1 } });
    assert.equal(result.games.length, games.length);
    assert.deepEqual(new Set(result.games), new Set(games));
    assert.equal(result.cues.get('game-1').tier, 'similar');
  }));

test('Sensor stop suppresses stale frames and asynchronous readiness', () =>
  Property([12], async ([frames]) => {
    const entered = Promise.withResolvers(), started = Promise.withResolvers();
    const sent = [];
    const broker = CreateSensorInputBroker({ send: message => sent.push(message.type), requestConsent: () => true,
      createController: () => ({ Start(frame) { entered.resolve(frame); return started.promise; }, Stop() {} }) });
    const pending = broker.Start('pose');
    const frame = await entered.promise;
    frame({});
    broker.Stop();
    for (let i = 0; i <= frames; i++) frame({});
    started.resolve(true);
    await pending;
    assert.deepEqual(sent, ['frame']);
  }));

test('Maze reciprocal passages form one spanning tree at every configured size', () =>
  Property([65535], ([seed]) => {
    for (const size of Object.values(mazeSizes)) {
      const { cells } = CreateMaze(size, Random(seed));
      const seen = new Set([0]);
      let passages = 0;
      for (const index of seen) {
        const row = Math.floor(index / size), col = index % size;
        for (const [side, opposite, dr, dc] of [['top', 'bottom', -1, 0], ['bottom', 'top', 1, 0],
          ['left', 'right', 0, -1], ['right', 'left', 0, 1]]) {
          if (cells[index][side]) continue;
          assert.ok(row + dr >= 0 && row + dr < size && col + dc >= 0 && col + dc < size);
          const neighbor = index + dr * size + dc;
          assert.equal(cells[neighbor][opposite], false);
          seen.add(neighbor);
          passages++;
        }
      }
      assert.equal(seen.size, size * size);
      assert.equal(passages, 2 * (size * size - 1));
    }
  }));

test('Clock pause and resume freeze elapsed time across repeated calls', async () => {
  const source = await readFile(new URL('../apps/rehabtrainerhub/games/hart-chart/logic/pauseClock.ts', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const { HartClock } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
  await Property([1000, 5000], ([play, pause]) => {
    let now = 10;
    const clock = new HartClock(() => now);
    clock.start();
    for (let cycle = 1; cycle <= 3; cycle++) {
      now += play + 1;
      clock.pause();
      now += pause + 1;
      clock.pause();
      assert.equal(clock.elapsed(), cycle * (play + 1));
      clock.resume();
      clock.resume();
      assert.equal(clock.elapsed(), cycle * (play + 1));
    }
  });
});

test('Settings restore only default keys with matching types', () =>
  Property([65535], ([id]) => {
    const saved = JSON.parse('{"__proto__":{},"constructor":0}');
    Object.assign(saved, { ['unknown' + id]: id, size: id, flag: 1 });
    assert.deepEqual(RestoreSettings(saved, { size: 1, flag: false }, () => true), { size: id, flag: false });
  }));

test('Tic exhaustive three-by-three boards agree with the eight winning lines', () => {
  const lines = ['012', '345', '678', '036', '147', '258', '048', '246'].map(line => [...line].map(Number));
  for (let state = 0; state < 3 ** 9; state++) {
    const board = Array.from({ length: 9 }, (_, i) => [null, 'X', 'O'][Math.floor(state / 3 ** i) % 3]);
    for (const mark of ['X', 'O']) {
      const winners = lines.filter(line => line.every(i => board[i] === mark));
      const actual = FindTicLine(board, 3, 3, mark);
      if (winners.length) assert.ok(winners.some(line => line.every(i => actual?.includes(i))));
      else assert.equal(actual, null);
    }
  }
});

test('Connect four agrees with contiguous runs along rows, columns and diagonals', () =>
  Property([65535], ([seed]) => {
    const random = Random(seed);
    const board = Array.from({ length: 42 }, () => ['P', 'A', null][Math.floor(random() * 3)]);
    for (const mark of ['A', 'P']) {
      const groups = new Map();
      board.forEach((cell, i) => {
        const row = Math.floor(i / 7), col = i % 7;
        for (const key of ['r' + row, 'c' + col, 'd' + (row - col), 'a' + (row + col)]) {
          groups.set(key, (groups.get(key) ?? '') + (cell ?? '.'));
        }
      });
      assert.equal(Boolean(FindConnectLine(board, mark)), [...groups.values()].some(line => line.includes(mark.repeat(4))));
    }
  }));

test('Sliding puzzle permutations satisfy the independent parity criterion', () =>
  Property([65535], ([seed]) => {
    for (const { size, shuffles } of Object.values(slidingConfig)) {
      const board = CreateSlidingPuzzle(size, shuffles, Random(seed));
      assert.deepEqual([...board].sort((a, b) => a - b), [...Array(size * size).keys()]);
      const tiles = board.filter(Boolean);
      const inversions = tiles.reduce((sum, tile, i) => sum + tiles.slice(i + 1).filter(next => next < tile).length, 0);
      const blankFromBottom = size - Math.floor(board.indexOf(0) / size);
      assert.equal(size % 2 ? inversions % 2 : (inversions + blankFromBottom) % 2, size % 2 ? 0 : 1);
    }
  }));

test('Sudoku puzzles have fifty blanks and admit an independent valid completion', () =>
  Property([65535], ([seed]) => {
    const { values, givens } = CreateNumberGrid('hard', Random(seed));
    assert.equal(values.length, 81);
    assert.equal(values.filter(n => n === 0).length, 50);
    assert.deepEqual(givens, values.map(Boolean));
    const rows = Array(9).fill(0), columns = Array(9).fill(0), boxes = Array(9).fill(0);
    const blanks = [];
    for (const [index, digit] of values.entries()) {
      const row = Math.floor(index / 9), col = index % 9, box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
      if (!digit) { blanks.push([row, col, box]); continue; }
      assert.ok(Number.isInteger(digit) && digit >= 1 && digit <= 9);
      const bit = 1 << digit;
      assert.equal((rows[row] | columns[col] | boxes[box]) & bit, 0);
      rows[row] |= bit;
      columns[col] |= bit;
      boxes[box] |= bit;
    }
    function Complete(remaining) {
      if (!remaining.length) return true;
      const options = remaining.map(([r, c, b]) => 1022 & ~(rows[r] | columns[c] | boxes[b]));
      const countBits = mask => mask.toString(2).replaceAll('0', '').length;
      const best = options.reduce((best, mask, i) => countBits(mask) < countBits(options[best]) ? i : best, 0);
      const [r, c, b] = remaining[best];
      const rest = remaining.filter((_, i) => i !== best);
      for (let choices = options[best]; choices; choices &= choices - 1) {
        const bit = choices & -choices;
        rows[r] |= bit;
        columns[c] |= bit;
        boxes[b] |= bit;
        if (Complete(rest)) return true;
        rows[r] ^= bit;
        columns[c] ^= bit;
        boxes[b] ^= bit;
      }
      return false;
    }
    assert.ok(Complete(blanks));
  }));

test('Hex full boards have one winner on exhaustive small boards and all supported sizes', async () => {
  const check = (board, size) => assert.notEqual(Boolean(FindPath(board, size, 'P')), Boolean(FindPath(board, size, 'A')));
  for (const size of [1, 2, 3]) for (let mask = 0; mask < 2 ** (size * size); mask++) {
    check(Array.from({ length: size * size }, (_, i) => mask & (1 << i) ? 'P' : 'A'), size);
  }
  await Property([65535], ([seed]) => {
    const random = Random(seed);
    for (const size of Object.values(boardSizes)) check(Array.from({ length: size * size }, () => random() < 0.5 ? 'P' : 'A'), size);
  });
});

test('Scrambled Lights Out boards have a solution by first-row enumeration', () =>
  Property([65535], ([seed]) => {
    for (const { size, shuffles } of Object.values(lightsConfig)) {
      const board = CreateLightsPuzzle(size, shuffles, Random(seed));
      const rows = Array.from({ length: size }, (_, r) => board.slice(r * size, (r + 1) * size)
        .reduce((mask, lit, c) => mask | (Number(lit) << c), 0));
      const mask = (1 << size) - 1;
      let solved = false;
      for (let first = 0; first <= mask; first++) {
        let above = 0, presses = first;
        for (const row of rows) {
          const next = (row ^ above ^ presses ^ (presses << 1) ^ (presses >> 1)) & mask;
          above = presses;
          presses = next;
        }
        if (presses === 0) { solved = true; break; }
      }
      assert.ok(board.includes(true));
      assert.ok(solved);
    }
  }));

test('Oculomotor CSV rows validate for paired valid and missing gaze samples', () =>
  Property([1000, 1000], ([x, y]) => {
    const records = [false, true].map((valid, i) => ({ sample_index: i + 1, trial_time_ms: 17.2 * i,
      delta_t_ms: 17, device_timestamp_us: 17000 * i, gaze_valid: Number(valid), gaze_x_px: valid ? x : '',
      gaze_y_px: valid ? y : '', stimulus_x_px: x, stimulus_y_px: y, distance_error_px: valid ? 0 : '',
      distance_error_deg: valid ? 0 : '', is_within_threshold: Number(valid), phase: 'movement', direction: 'rightUp' }));
    assert.ok(IsOculomotorCsvPayload({ metadata: { eye_tracking_source: 'webgazer' }, records: BuildOculomotorCsvRows(records) }));
  }));


test('Paths in bridge manifests and runner packages accept the same spellings', () =>
  Property([65535, 255], ([id, length]) => {
    const file = 'f-' + id + '.png';
    const manifest = { schemaVersion: 1, id: 'fixture', version: '1.0.0', title: 'Fixture',
      entry: 'index.html', capabilities: [], jsPsychVersion: '8.2.3' };
    for (const path of [file, 'assets/' + file, 'x'.repeat(length + 1), 'x'.repeat(256), 'x'.repeat(257),
      '', '/x', './x', 'a//x', 'x/', 'a b', 'a?b', 'a#b', 'a%b', 'x\\y', 'é']) {
      const accepted = IsGamePlatformManifest({ ...manifest, files: ['index.html', path] });
      const normalized = NormalizePackagePath(path);
      assert.equal(accepted, normalized !== null);
      if (accepted) assert.equal(normalized, path);
    }
    assert.equal(NormalizePackagePath(file), file);
  }));

test('Byte limit truncates the recorder at the last whole row that fits', () => {
  const recorder = CreateRawCoordinateRecorder(['pose']);
  const points = Array.from({ length: 21 }, () => ({ x: 1 / 3, y: -1 / 7, z: 1e-100 }));
  const frame = { timestamp: 0, hands: [points, points], pose: points.slice(0, 4) };
  for (let i = 0; i < 15000; i++) {
    frame.timestamp = i * 40;
    recorder.Record('pose', { type: 'frame', payload: frame });
  }
  const [{ csv, rows, truncated }] = recorder.Files();
  assert.ok(truncated && rows < 15000);
  const size = Buffer.byteLength(csv);
  const last = csv.trimEnd().split('\n').at(-1);
  const next = String(rows * 40) + last.slice(last.indexOf(',')) + '\n';
  assert.ok(size <= 20 * 1024 * 1024 && size + Buffer.byteLength(next) > 20 * 1024 * 1024);
});

test('outbox retries keep the queued owner across verification and in-flight account changes', async t => {
  const { registerHooks } = await import('node:module');
  const hooks = registerHooks({ resolve(specifier, context, next) {
    if (context.parentURL?.includes('/packages/ui/src/') && specifier.startsWith('.') && !specifier.endsWith('.ts')) {
      return next(specifier + '.ts', context);
    }
    return next(specifier, context);
  } });
  t.after(() => hooks.deregister());
  const auth = await import('../packages/ui/src/auth/authClient.ts');
  auth.ConfigureRemoteTrainingRecordVerification({ enabled: true, siteKey: 'test' });
  const storage = new Map();
  const rows = new Map();
  const request = result => {
    const event = { result };
    queueMicrotask(() => event.onsuccess());
    return event;
  };
  const database = { close() {}, transaction() {
    const tx = { objectStore: () => ({
      getAll: () => request([...rows.values()]),
      delete(key) { rows.delete(key); queueMicrotask(() => tx.oncomplete()); },
    }) };
    return tx;
  } };
  const tokens = Object.fromEntries(['A', 'B'].map(sub => [sub, Buffer.from(JSON.stringify({ sub })).toString('base64url') + '.fixture']));
  const signIn = user => user ? storage.set(auth.authTokenKey, tokens[user]) : storage.delete(auth.authTokenKey);
  let verify;
  let callback;
  const browser = { indexedDB: { open: () => request(database) }, dispatchEvent() {}, setTimeout, clearTimeout,
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key) },
    turnstile: { render(_, options) { callback = options.callback; return 'widget'; },
      execute() { verify(); callback('verified'); }, remove() {} },
  };
  const priorWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const priorDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  t.after(() => {
    if (priorWindow) Object.defineProperty(globalThis, 'window', priorWindow);
    else delete globalThis.window;
    if (priorDocument) Object.defineProperty(globalThis, 'document', priorDocument);
    else delete globalThis.document;
    auth.ConfigureRemoteTrainingRecordVerification({ enabled: false });
  });
  globalThis.window = browser;
  globalThis.document = { createElement: () => ({ style: {}, remove() {} }), body: { appendChild() {} } };
  const guestSubject = crypto.randomUUID();
  storage.set('rehabtrainerhub.subject-id.v1', guestSubject);
  const cases = [];
  const random = Random(Number(process.env.PROPERTY_SEED ?? 8675309));
  for (const owner of ['A', 'B', null, undefined]) {
    for (const signedIn of ['A', 'B', null]) {
      for (const outcome of [201, 400, 401, 429, 500, 'network', 'switch']) {
        for (const switchInFlight of [false, true]) cases.push({ owner, signedIn, outcome, switchInFlight, order: random() });
      }
    }
  }
  let respond;
  t.mock.method(globalThis, 'fetch', (...args) => respond(...args));
  for (const scenario of cases.sort((a, b) => a.order - b.order)) {
    const { owner, signedIn, outcome, switchInFlight } = scenario;
    const other = signedIn === 'A' ? 'B' : 'A';
    const subjectId = crypto.randomUUID();
    const eligible = owner == null || owner === signedIn;
    rows.clear();
    for (const [key, userId] of [['blocked', other], ['target', owner], ['tail', null]]) {
      rows.set(key, { key, createdAt: new Date().toISOString(), subjectId, payload: { record: { id: key } },
        ...(userId === undefined ? {} : { userId }) });
    }
    const expectedStore = structuredClone(rows);
    signIn(signedIn);
    let challenges = 0;
    verify = () => { if (++challenges === 1 && eligible && outcome === 'switch') signIn(other); };
    const sends = [];
    respond = async (_, init) => {
      const { record, subjectId: subject } = JSON.parse(init.body);
      const bearer = init.headers.Authorization ?? null;
      sends.push([record.id, bearer, subject, storage.get(auth.authTokenKey) ?? null]);
      if (record.id !== 'target') return new Response(null, { status: 201 });
      if (switchInFlight) signIn(other);
      if (outcome === 'network') throw TypeError('offline');
      return new Response(null, { status: outcome === 'switch' ? 201 : outcome });
    };
    await auth.FlushPendingRemoteTrainingRecords();
    const sent = eligible && !(owner != null && outcome === 'switch');
    const reachedTail = !(sent && outcome === 'network');
    const expectedIds = [...(sent ? ['target'] : []), ...(reachedTail ? ['tail'] : [])];
    const context = JSON.stringify(scenario);
    assert.deepEqual(sends.map(([id]) => id), expectedIds, context);
    assert.equal(challenges, Number(eligible) + Number(reachedTail), context);
    for (const [id, bearer, subject, activeToken] of sends) {
      const account = id === 'target' && owner != null;
      assert.equal(bearer, account ? 'Bearer ' + tokens[owner] : null, context);
      if (account) assert.equal(activeToken, tokens[owner], context);
      assert.equal(subject, account ? subjectId : guestSubject, context);
    }
    const discarded = sent && ([201, 400, 'switch'].includes(outcome) || (owner == null && outcome === 401));
    if (discarded) expectedStore.delete('target');
    if (reachedTail) expectedStore.delete('tail');
    const switched = (eligible && outcome === 'switch') || (sent && switchInFlight);
    const expired = sent && owner != null && outcome === 401;
    assert.deepEqual({
      storedToken: storage.get(auth.authTokenKey),
      records: rows,
    }, {
      storedToken: switched ? tokens[other] : expired ? undefined : tokens[signedIn],
      records: expectedStore,
    }, context);

    signIn(other);
    verify = () => {};
    const retained = [...rows.values()];
    const nextBatch = retained.filter(row => row.userId == null || row.userId === other);
    const retried = [];
    respond = async (_, init) => {
      const { record } = JSON.parse(init.body);
      retried.push([record.id, init.headers.Authorization]);
      return new Response(null, { status: 201 });
    };
    await auth.FlushPendingRemoteTrainingRecords();
    assert.deepEqual(retried, nextBatch.map(row =>
      [row.key, row.userId == null ? undefined : 'Bearer ' + tokens[other]]), context);
    assert.deepEqual([...rows.keys()], retained.filter(row => !nextBatch.includes(row)).map(row => row.key), context);
  }
  auth.ConfigureRemoteTrainingRecordVerification({ enabled: false });
  const events = new EventTarget();
  browser.addEventListener = events.addEventListener.bind(events);
  browser.removeEventListener = events.removeEventListener.bind(events);
  browser.dispatchEvent = events.dispatchEvent.bind(events);
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const queue = (key, userId) => rows.set(key, {
    key, userId, createdAt: new Date().toISOString(), subjectId: crypto.randomUUID(), payload: { record: { id: key } },
  });
  for (const path of ['password', 'popup', 'restore']) {
    rows.clear();
    queue('mine', 'A');
    signIn(null);
    const sends = [];
    respond = async (_, init) => { sends.push(init.headers.Authorization); return new Response(null, { status: 201 }); };
    if (path === 'password') auth.SetAuthToken(tokens.A);
    if (path === 'popup') auth.SetAuthToken(tokens.A, true, { id: 'A' });
    if (path === 'restore') auth.SetAuthToken(tokens.A, false);
    await settle();
    assert.deepEqual(sends, ['Bearer ' + tokens.A], path);
    assert.equal(rows.size, 0, path);
  }

  signIn(null);
  const stop = auth.StartRemoteTrainingRecordRetries();
  await settle();
  const storageEvent = user => {
    signIn(user);
    browser.dispatchEvent(Object.assign(new Event('storage'), { key: auth.authTokenKey, newValue: tokens[user] ?? null }));
  };
  queue('waiting', 'A');
  const sends = [];
  respond = async (_, init) => {
    sends.push(JSON.parse(init.body).record.id);
    return new Response(null, { status: 201 });
  };
  storageEvent('B');
  await settle();
  assert.deepEqual(sends, []);
  storageEvent('A');
  await settle();
  assert.deepEqual(sends, ['waiting']);

  signIn('B');
  queue('waiting', 'A');
  queue('busy', 'B');
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  respond = async (_, init) => {
    const id = JSON.parse(init.body).record.id;
    sends.push(id);
    if (id === 'busy') { started.resolve(); await release.promise; }
    return new Response(null, { status: id === 'busy' ? 201 : 401 });
  };
  const running = auth.FlushPendingRemoteTrainingRecords();
  await started.promise;
  auth.SetAuthToken(tokens.A, false);
  release.resolve();
  await running;
  await settle();
  assert.deepEqual(sends, ['waiting', 'busy', 'waiting']);
  assert.equal(auth.GetAuthToken(), null);
  assert.deepEqual([...rows.keys()], ['waiting']);
  stop();
});
