import ts from 'typescript';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, LoadGameModule } from './brain-r2-game-checks.mjs';

const gameId = 'divided-attention';
const LoadLogic = async () => LoadGameModule(gameId, 'logic/divided.ts');

test('divided attention settings default to two minutes and reject values outside each range', async () => {
  const { defaultSettings, ValidateSettings } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { durationSec: 120, speed: 'medium', mathLevel: 'easy' });
  assert.equal(ValidateSettings(defaultSettings), true);
  for (const change of [{ durationSec: 60 }, { durationSec: 240 }, { speed: 'slow' }, { speed: 'fast' }, { mathLevel: 'harder' }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true, JSON.stringify(change));
  }
  for (const change of [{ durationSec: 30 }, { durationSec: 75 }, { durationSec: 270 }, { speed: 'turbo' }, { mathLevel: 'hard' }, { durationSec: '120' }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
});

test('the moving dot follows a smooth, repeatable path that stays inside the field', async () => {
  const { CreatePath } = await LoadLogic();
  const slow = CreatePath(7, 'slow'), fast = CreatePath(7, 'fast');
  assert.deepEqual(CreatePath(7, 'slow').at(12.5), slow.at(12.5), 'The same seed repeats the path.');
  let slowDistance = 0, fastDistance = 0;
  for (let time = 0; time < 60; time += .016) {
    for (const path of [slow, fast]) {
      const point = path.at(time);
      assert.ok(point.x >= .08 && point.x <= .92 && point.y >= .08 && point.y <= .92, JSON.stringify(point));
    }
    const [a, b] = [slow.at(time), slow.at(time + .016)];
    const [c, d] = [fast.at(time), fast.at(time + .016)];
    assert.ok(Math.hypot(b.x - a.x, b.y - a.y) < .02, 'No jumps between frames.');
    slowDistance += Math.hypot(b.x - a.x, b.y - a.y);
    fastDistance += Math.hypot(d.x - c.x, d.y - c.y);
  }
  assert.ok(fastDistance > slowDistance * 1.5, 'The fast setting covers clearly more ground.');
});

test('sums have one right answer among three different options and never go below zero', async () => {
  const { CreateProblem, CreateRandom } = await LoadLogic();
  const random = CreateRandom(11);
  for (let index = 0; index < 200; index++) {
    for (const level of ['easy', 'harder']) {
      const problem = CreateProblem(level, random);
      const value = problem.operation === '+' ? problem.a + problem.b : problem.operation === '-' ? problem.a - problem.b : problem.a * problem.b;
      assert.equal(problem.answer, value);
      assert.ok(value >= 0);
      assert.equal(problem.options.length, 3);
      assert.equal(new Set(problem.options).size, 3);
      assert.ok(problem.options.includes(value) && problem.options.every(option => option >= 0));
      if (level === 'easy') assert.ok(problem.a <= 9 && problem.b <= 9 && problem.operation !== '×');
    }
  }
  const harder = Array.from({ length: 100 }, () => CreateProblem('harder', random));
  assert.ok(harder.some(problem => problem.operation === '×') && harder.some(problem => problem.a >= 10));
});

test('tracking samples split time on the dot into stretches with and without a sum showing', async () => {
  const { TrackingLog } = await LoadLogic();
  const log = new TrackingLog();
  for (let index = 0; index < 10; index++) log.add(index < 8, false);
  for (let index = 0; index < 10; index++) log.add(index < 5, true);
  assert.deepEqual(log.percentages(), { overall: 65, alone: 80, duringMath: 50 });
  assert.deepEqual(new TrackingLog().percentages(), { overall: null, alone: null, duringMath: null });
  const window = log.window();
  log.add(true, true); log.add(false, true);
  assert.equal(log.percentSince(window), 50);
});

test('resuming shifts the movement, deadline and active answer clocks by the pause duration', async () => {
  const { ResumeRunClock } = await LoadLogic();
  const run = { start: 100, end: 60100, lastFrame: 1200, nextAt: 2000, problem: { shownAt: 1000 } };
  ResumeRunClock(run, 1200, 6200);
  assert.deepEqual(run, { start: 5100, end: 65100, lastFrame: 6200, nextAt: 7000, problem: { shownAt: 6000 } });
  assert.equal(6200 - run.problem.shownAt, 200);
  assert.equal(6200 - run.start, 1100);
});

test('the summary sets sum accuracy beside how well the dot was followed', async () => {
  const { ScoreProblem, SummarizeDivided } = await LoadLogic();
  const problem = { a: 3, b: 4, operation: '+', answer: 7, options: [6, 7, 8] };
  const rows = [ScoreProblem(1, problem, 7, 1200, 60), ScoreProblem(2, problem, 8, 1800, 40), ScoreProblem(3, problem, null, null, 30)];
  assert.deepEqual(rows[0], { problem: 1, a: 3, b: 4, operation: 0, answer: 7, chosen: 7, correct: true, rtMs: 1200, trackingPercent: 60 });
  assert.deepEqual(rows[2], { problem: 3, a: 3, b: 4, operation: 0, answer: 7, chosen: null, correct: false, rtMs: null, trackingPercent: 30 });
  assert.deepEqual(SummarizeDivided(rows, { overall: 70, alone: 80, duringMath: 50 }, 120), { durationSec: 120, trackingPercent: 70,
    trackingAlonePercent: 80, trackingDuringMathPercent: 50, trackingCostPercent: 30, problems: 3, correct: 1, accuracyPercent: 33.3, missed: 1, meanRtMs: 1500 });
  assert.deepEqual(SummarizeDivided([], { overall: null, alone: null, duringMath: null }, 60), { durationSec: 60, trackingPercent: null,
    trackingAlonePercent: null, trackingDuringMathPercent: null, trackingCostPercent: null, problems: 0, correct: 0, accuracyPercent: null, missed: 0, meanRtMs: null });
});

test('divided attention results save bounded numeric rows through the private channel', async () => {
  const logic = await LoadLogic();
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/divided': logic });
  const problem = { a: 12, b: 3, operation: '×', answer: 36, options: [33, 36, 39] };
  const score = BuildGameScore([logic.ScoreProblem(1, problem, 36, 2100, 75)], { overall: 72, alone: 75, duringMath: 70 }, 120);
  assert.deepEqual(score.rounds, [{ problem: 1, a: 12, b: 3, operation: 2, answer: 36, chosen: 36, correct: 1, rtMs: 2100, trackingPercent: 75 }]);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, { durationSec: 120, speed: 'medium', mathLevel: 'easy' }, score));
});

test('divided attention owns its runtime, catalogue entry and results without Hub dependencies', async () => {
  await CheckGamePackaging(gameId, { component: 'DividedAttentionGame', category: 'attention', version: '1.1.5' });
});

test('divided attention private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('UX-868 routes local and forwarded Escape through the current screen and save state', async () => {
  const directory = new URL('../apps/rehabtrainerhub/games/divided-attention/', import.meta.url);
  const component = await readFile(new URL('DividedAttentionGame.tsx', directory), 'utf8');
  const tree = ts.createSourceFile('game.tsx', component, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let registration;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'RegisterGameEscape'
      && node.getText(tree).includes('confirmExit:')) registration = node.getText(tree);
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(registration, 'Game registers its screen and cleanup');
  const listeners = new Map(), output = [];
  const window = { parent: {}, dispatchEvent() {}, removeEventListener: type => listeners.delete(type),
    addEventListener(type, fn, capture) { if (type === 'keydown') assert.equal(capture, true); listeners.set(type, fn); } };
  let now = 0;
  const bridge = {};
  const source = await readFile(new URL('runtime/hubBridge.ts', directory), 'utf8');
  new Function('exports', 'require', 'window', 'document', 'performance', ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(bridge, name => name.endsWith('package.json') ? { version: '1.0.0' } :
    { AcceptHandInput: () => false, AcceptSensorInput: () => false }, window, { referrer: 'https://trainerhub.cc/' }, { now: () => now });
  bridge.InstallHubBridge();
  const envelope = { schema: 'trainerhub.game/v1', sessionNonce: 'a'.repeat(64) };
  const port = { start() {}, postMessage(message) {
    if (message.type === 'ready') assert.deepEqual(message.payload, { escapeCommand: true });
    output.push(message.type === 'escape-ack' ? message.payload.requestId : message.type);
  } };
  listeners.get('message')({ source: window.parent, origin: 'https://trainerhub.cc', ports: [port],
    data: { ...envelope, type: 'init', gameId: 'divided-attention', version: '1.0.0', escapeCommand: true } });
  assert.deepEqual(output.splice(0), ['ready']);
  const send = data => port.onmessage({ data: { ...envelope, ...data } });
  const key = (repeat = false) => listeners.get('keydown')({ key: 'Escape', repeat, preventDefault() {}, stopImmediatePropagation() {} });
  const scope = {
    RegisterGameEscape: bridge.RegisterGameEscape, phaseRef: { current: 'menu' }, pausedRef: { current: false }, confirmingExit: false,
    setConfirmingExit(value) { scope.confirmingExit = value; },
    continueRef: { current: { focus: () => output.push('continue') } }, retryRef: { current: { focus: () => output.push('retry') } },
    focusRetryOnMount: { current: false }, pause() { scope.pausedRef.current = true; output.push('pause'); },
    exit: () => output.push('exit'), runRef: { current: {} },
  };
  const render = () => new Function(...Object.keys(scope), 'return ' + registration)(...Object.values(scope));
  let unregister = render();
  for (const phase of ['menu','rules']) {
    scope.phaseRef.current = phase;
    now += 500; key();
    assert.deepEqual(output.splice(0), ['exit'], phase);
  }
  scope.phaseRef.current = 'running';
  now += 500; send({ type: 'escape', requestId: 1 });
  assert.deepEqual(output.splice(0), [1, 'pause'], 'Acknowledge before pausing');
  send({ type: 'escape', requestId: 1 });
  send({ type: 'escape', requestId: 2, sessionNonce: 'wrong' });
  send({ type: 'escape', requestId: 2, extra: true });
  assert.deepEqual(output, [], 'Only valid new requests receive an acknowledgement');
  now += 499; send({ type: 'escape', requestId: 2 });
  assert.deepEqual(output.splice(0), [2], 'Guarded commands are acknowledged');
  now++; key(true);
  assert.deepEqual(output, [], 'A held key never advances the pause panel');
  key();
  assert.equal(scope.confirmingExit, true);
  assert.deepEqual(output.splice(0), ['continue']);
  unregister(); unregister = render();
  now += 500; key();
  assert.deepEqual(output.splice(0), ['exit']);
  scope.pausedRef.current = false;
  scope.runRef.current = null;
  unregister(); unregister = render();
  now += 500; key();
  assert.deepEqual(output.splice(0), ['exit']);
  scope.phaseRef.current = 'results';
  for (const state of ['saved', 'error']) {
    bridge.SendGameResult({}, {}, []); output.length = 0;
    now += 500; key(); send({ type: 'saved', state: 'saving' });
    assert.deepEqual(output, []);
    send({ type: 'saved', state });
    assert.deepEqual(output.splice(0), [state === 'saved' ? 'exit' : 'retry']);
  }
  now += 500; key();
  assert.deepEqual(output.splice(0), ['retry'], 'A failed save keeps the result open');
  bridge.RetryGameSave(); output.length = 0;
  send({ type: 'saved', state: 'saved' });
  assert.deepEqual(output, []);
  now += 500; key();
  assert.deepEqual(output.splice(0), ['exit']);
  unregister();
  assert.equal(listeners.has('keydown'), false);
  assert.doesNotMatch(component, /event\.key\s*[!=]==?\s*['"]Escape/);
  const tour = await readFile(new URL('runtime/tour.ts', directory), 'utf8');
  assert.doesNotMatch(tour, /event\.key\s*===\s*['"]Escape/);
  assert.match(component, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(component, /role="status">\{confirmingExit && <p>/);
  assert.match(component, /Press Esc again to end the game/);
  assert.match(component, /再按一次 Esc 結束遊戲/);
  assert.match(component, /const resume = [\s\S]*?setConfirmingExit\(false\)/);
});
