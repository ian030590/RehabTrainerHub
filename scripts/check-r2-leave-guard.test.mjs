import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as gameMessages from '../packages/ui/src/selfContainedGame.js';
import * as activityHistory from '../apps/rehabtrainerhub/app/lobbyActivityHistory.js';
import * as playContext from '../apps/rehabtrainerhub/app/playContext.js';

const subjectId = '12345678-1234-4234-8234-123456789abc';
const gameId = 'drawing-defense';
const jsxRuntime = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }), Fragment: 'fragment' };

function Nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(Nodes);
  if (!tree || typeof tree !== 'object') return [];
  return [tree, ...Nodes(tree.props?.children)];
}

function CreateRenderer(attach) {
  const slots = [];
  let cursor = 0, dirty = false, pendingEffects = [], component, props, tree;
  const hooks = {
    useRef(initial) {
      const index = cursor++;
      return (slots[index] ??= { value: { current: initial } }).value;
    },
    useState(initial) {
      const index = cursor++;
      const slot = slots[index] ??= { value: typeof initial === 'function' ? initial() : initial };
      return [slot.value, next => {
        const value = typeof next === 'function' ? next(slot.value) : next;
        if (!Object.is(value, slot.value)) { slot.value = value; dirty = true; }
      }];
    },
    useCallback: callback => callback,
    useEffect(effect, dependencies) {
      const index = cursor++;
      const slot = slots[index] ??= {};
      if (!slot.dependencies || dependencies.some((value, item) => !Object.is(value, slot.dependencies[item]))) {
        slot.dependencies = dependencies;
        pendingEffects.push(() => { slot.cleanup?.(); slot.cleanup = effect(); });
      }
    },
  };
  const Render = () => {
    cursor = 0; dirty = false;
    tree = component(props);
    Nodes(tree).forEach(attach);
    const effects = pendingEffects; pendingEffects = [];
    effects.forEach(effect => effect());
  };
  return {
    hooks,
    Mount(nextComponent, nextProps) { component = nextComponent; props = nextProps; Render(); },
    async Flush() {
      for (let count = 0; count < 12; count++) {
        await new Promise(resolve => setImmediate(resolve));
        if (dirty) Render();
      }
    },
    Find(predicate) { return Nodes(tree).find(predicate); },
    Unmount() { slots.forEach(slot => slot?.cleanup?.()); },
  };
}

class LaunchTrigger {
  focusCount = 0;
  focus() { this.focusCount++; }
}

async function CreateOverlay(context, { sessionGate, trigger = null, initialize = true, ...options } = {}) {
  const outbound = [], initialized = [], channels = [], records = [], requests = [], playEvents = [];
  const control = { saveGate: null, failSave: false, guestFinishes: 0, asks: false, promptDue: false };
  let sequence = 0, closed = 0;
  const storage = new Map();
  const page = Object.assign(new EventTarget(), {
    location: { origin: 'https://hub.example' }, scrollX: 0, scrollY: 0, scrollTo() {},
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
  });
  const frame = { contentWindow: { postMessage(message) { initialized.push(message); sequence = 0; } } };
  const dialog = { open: false, showModal() { this.open = true; }, close() { this.open = false; } };
  const renderer = CreateRenderer(node => {
    if (node.props?.ref) node.props.ref.current ??= node.type === 'iframe' ? frame : node.type === 'dialog' ? dialog : { focus() {} };
  });
  context.after(() => renderer.Unmount());
  const dependencies = {
    react: renderer.hooks, 'react/jsx-runtime': jsxRuntime,
    '@rehab-trainer/ui/trustedRunner.json': { default: { origin: 'https://games.example' } },
    '@rehab-trainer/ui/officialGameReleases.json': { default: { [gameId]: { origin: 'https://games.example', name: gameId } } },
    '@rehab-trainer/ui/selfContainedGame.js': gameMessages,
    '@rehab-trainer/ui/auth/authClient': {
      GetAuthToken: () => options.token ?? null, GetAuthUserIdFromToken: () => null,
      SaveRemoteTrainingRecord: async (origin, payload) => {
        records.push(payload);
        if (control.saveGate) await control.saveGate;
        if (control.failSave) throw new Error('Record save failed');
        return !control.queueSave;
      },
    },
    '@rehab-trainer/ui/storage/subjectId': { GetOrCreateSubjectIdForUser: () => subjectId, IsSubjectId: value => value === subjectId },
    '@rehab-trainer/ui/fullscreen': { ExitFullscreenIfActive: async () => {} },
    '@rehab-trainer/ui/rawCoordinateRecorder.js': { CreateRawCoordinateRecorder: () => ({ Files: () => [], Reset() {} }) },
    '../i18n/HubLanguage': { useHubLanguage: () => ({ language: 'en' }) },
    '../i18n': { GetHubUiCopy: () => ({ practicePlans: {} }) },
    '../lobbyActivityHistory.js': activityHistory,
    '../playContext.js': playContext,
    '../playEvents.js': { SendPlayEvent: (token, event) => playEvents.push([token, { ...event }]),
      ShouldAskFeedback: () => control.asks, MarkFeedbackAsked() { control.asks = false; } },
    '../signInPrompt.js': { signInPrompt: { NoteGuestFinish() { control.guestFinishes++; }, IsDue: () => control.promptDue } },
    '../PlayFeedback': { PlayFeedback: 'play-feedback' },
    '../practicePlans.css': {}, '../GuestHistoryNotice': { GuestHistoryNotice: 'guest-notice' },
  };
  for (const name of ['handTrackingBroker.js', 'handTrackingInput', 'eyeTrackingBroker.js', 'eyeTrackingInput',
    'saveOculomotorCsv', 'resultFiles.js', 'sensorInputBroker.js', 'sensorInputHost.js', 'sensorInput', 'saveRawCoordinateCsv']) {
    dependencies[`@rehab-trainer/ui/${name}`] = {};
  }
  const source = readFileSync(new URL('../apps/rehabtrainerhub/app/train/R2GameOverlay.tsx', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const exports = {};
  runInNewContext(compiled, {
    exports, require: name => {
      assert.ok(Object.hasOwn(dependencies, name), `Unexpected test import: ${name}`);
      return dependencies[name];
    },
    AbortController, Uint8Array, crypto: globalThis.crypto, window: page,
    document: { documentElement: { dataset: { theme: 'dark' } }, activeElement: trigger, addEventListener() {}, removeEventListener() {} },
    HTMLElement: LaunchTrigger, navigator: { onLine: true },
    setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    fetch: async (url, init) => {
      assert.equal(url, '/api/official-game-sessions');
      requests.push(init);
      if (sessionGate) await sessionGate;
      return { ok: true, json: async () => ({ subjectId, recordId: subjectId, token: 'session-token', version: '2.0.0',
        contentSha256: 'a'.repeat(64), capabilities: ['settings-storage'] }) };
    },
    MessageChannel: class {
      constructor() {
        this.port1 = { postMessage: message => outbound.push(message), start() {}, close() {} };
        this.port2 = {};
        channels.push(this);
      }
    },
  });
  renderer.Mount(exports.R2GameOverlay, {
    module: { runtimeId: gameId, copy: { en: { title: gameId }, 'zh-TW': { title: gameId } } },
    onClose: () => { closed++; }, ...options,
  });
  await renderer.Flush();
  const Initialize = async () => { renderer.Find(node => node.type === 'iframe').props.onLoad(); await renderer.Flush(); };
  if (initialize) await Initialize();
  const Send = async (type, payload = {}, overrides = {}) => {
    const init = initialized.at(-1);
    channels.at(-1).port1.onmessage({ data: { schema: 'trainerhub.game/v1', gameId, version: init.version,
      sessionNonce: init.sessionNonce, sequence: sequence++, type, payload, ...overrides } });
    await renderer.Flush();
  };
  return { renderer, page, control, playEvents, records, requests, outbound, initialized, Send, Initialize, Closed: () => closed,
    Result: () => Send('result', { config: {}, score: { schema: 'rehab-trainer.game-score/v1', gameId, summary: { total: 7 }, rounds: [] } }),
  };
}

function AssertProtected(overlay, expected) {
  const event = new Event('beforeunload', { cancelable: true });
  Object.defineProperty(event, 'returnValue', { value: 'unchanged', writable: true });
  overlay.page.dispatchEvent(event);
  assert.equal(event.defaultPrevented, expected, 'beforeunload defaultPrevented');
  assert.equal(getEventListeners(overlay.page, 'beforeunload').length, expected ? 1 : 0, 'beforeunload listener count');
  assert.equal(event.returnValue, expected ? '' : 'unchanged', 'beforeunload returnValue');
}

test('settings and tutorial have no leave guard before active', async context => {
  const overlay = await CreateOverlay(context);
  AssertProtected(overlay, false);
  await overlay.Send('ready');
  await overlay.Send('settings', { difficulty: 1 });
  AssertProtected(overlay, false);
  assert.equal(overlay.renderer.Find(node => node.type === 'iframe').props.sandbox, 'allow-scripts');
});

test('an accepted active message guards page unload', async context => {
  const overlay = await CreateOverlay(context);
  await overlay.Send('active', {}, { sessionNonce: 'wrong-nonce' });
  AssertProtected(overlay, false);
  await overlay.Send('active');
  AssertProtected(overlay, true);
  await overlay.Send('active');
  AssertProtected(overlay, true);
});

test('the leave guard stays installed while a result is saving', async context => {
  const overlay = await CreateOverlay(context);
  await overlay.Send('active');
  let finish;
  overlay.control.saveGate = new Promise(resolve => { finish = resolve; });
  context.after(() => finish());
  await overlay.Result();
  assert.equal(overlay.outbound.at(-1).state, 'saving');
  AssertProtected(overlay, true);
  finish();
  await overlay.renderer.Flush();
  assert.equal(overlay.outbound.at(-1).state, 'saved');
  AssertProtected(overlay, false);
});

test('Hub direct close waits for the complete save and keeps a failed result available to retry', async context => {
  for (const failSave of [false, true]) {
    const overlay = await CreateOverlay(context);
    await overlay.Send('ready');
    await overlay.Send('active');
    let finish;
    overlay.control.saveGate = new Promise(resolve => { finish = resolve; });
    overlay.control.failSave = failSave;
    await overlay.Result();
    overlay.renderer.Find(node => node.type === 'dialog').props.onCancel({ preventDefault() {} });
    await overlay.renderer.Flush();
    assert.equal(overlay.Closed(), 0);
    AssertProtected(overlay, true);
    finish();
    await overlay.renderer.Flush();
    assert.equal(overlay.outbound.at(-1).state, failSave ? 'error' : 'saved');
    assert.equal(overlay.Closed(), failSave ? 0 : 1);
    if (failSave) {
      overlay.control.failSave = false;
      await overlay.Send('retry');
      await overlay.Send('exit');
      assert.equal(overlay.Closed(), 1);
    }
  }
});

test('a failed save keeps the leave guard until retry succeeds', async context => {
  const overlay = await CreateOverlay(context);
  await overlay.Send('active');
  overlay.control.failSave = true;
  await overlay.Result();
  assert.equal(overlay.outbound.at(-1).state, 'error');
  AssertProtected(overlay, true);
  overlay.control.failSave = false;
  await overlay.Send('retry');
  assert.equal(overlay.outbound.at(-1).state, 'saved');
  assert.equal(overlay.records.length, 2);
  AssertProtected(overlay, false);
});

test('a successful save releases the leave guard', async context => {
  const overlay = await CreateOverlay(context);
  await overlay.Send('active');
  AssertProtected(overlay, true);
  await overlay.Result();
  assert.equal(overlay.outbound.at(-1).state, 'saved');
  assert.deepEqual(activityHistory.ReadGuestLobbyHistory(overlay.page, new Set([gameId])),
    [{ gameId, playedAt: overlay.records[0].record.savedAt }]);
  AssertProtected(overlay, false);
});

test('exit releases the leave guard', async context => {
  const overlay = await CreateOverlay(context);
  await overlay.Send('active');
  AssertProtected(overlay, true);
  await overlay.Send('exit');
  assert.equal(overlay.Closed(), 1);
  AssertProtected(overlay, false);
});

test('closing the overlay releases the leave guard', async context => {
  const overlay = await CreateOverlay(context);
  await overlay.Send('active');
  AssertProtected(overlay, true);
  overlay.renderer.Find(node => node.type === 'dialog').props.onCancel({ preventDefault() {} });
  await overlay.renderer.Flush();
  assert.equal(overlay.Closed(), 1);
  AssertProtected(overlay, false);
});

test('captureSettings never installs a leave guard or saves a result', async context => {
  const overlay = await CreateOverlay(context, { captureSettings() {} });
  AssertProtected(overlay, false);
  await overlay.Send('active');
  AssertProtected(overlay, false);
  await overlay.Result();
  AssertProtected(overlay, false);
  assert.equal(overlay.records.length, 0);
  await overlay.Send('exit');
  assert.equal(overlay.Closed(), 1);
  AssertProtected(overlay, false);
});

test('unmount removes the leave guard listener', async context => {
  const overlay = await CreateOverlay(context);
  await overlay.Send('active');
  AssertProtected(overlay, true);
  overlay.renderer.Unmount();
  AssertProtected(overlay, false);
});

test('error retry releases the leave guard until a new active message', async context => {
  const overlay = await CreateOverlay(context);
  await overlay.Send('active');
  AssertProtected(overlay, true);
  await overlay.Initialize();
  overlay.renderer.Find(node => node.type === 'button' && node.props.children === 'Try again').props.onClick();
  await overlay.renderer.Flush();
  AssertProtected(overlay, false);
  await overlay.Initialize();
  AssertProtected(overlay, false);
  await overlay.Send('active');
  AssertProtected(overlay, true);
});

test('Hub Escape forwards only to a ready supporting package and falls back on missing replies', async context => {
  const cancel = overlay => overlay.renderer.Find(node => node.type === 'dialog').props.onCancel({ preventDefault() {} });
  for (const stage of ['loading', 'legacy', 'failed']) {
    const overlay = await CreateOverlay(context);
    if (stage === 'legacy') await overlay.Send('ready');
    if (stage === 'failed') { await overlay.Send('ready', { escapeCommand: true }); await overlay.Initialize(); }
    cancel(overlay);
    await overlay.renderer.Flush();
    assert.equal(overlay.Closed(), 1, stage);
    assert.equal(overlay.outbound.length, 0, stage);
  }
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const overlay = await CreateOverlay(context);
  await overlay.Send('ready', { escapeCommand: true });
  cancel(overlay);
  assert.equal(overlay.initialized[0].escapeCommand, true);
  const dialog = overlay.renderer.Find(node => node.type === 'dialog');
  dialog.props.onKeyDown({ key: 'Escape', repeat: true, preventDefault() {} });
  assert.equal(overlay.outbound.length, 1, 'A held Escape has no second action.');
  const first = overlay.outbound.at(-1);
  assert.equal(first?.type, 'escape');
  await overlay.Send('escape-ack', { requestId: first.requestId });
  context.mock.timers.tick(2000);
  assert.equal(overlay.Closed(), 0);
  cancel(overlay);
  assert.ok(overlay.outbound.at(-1).requestId > first.requestId);
  await overlay.Send('escape-ack', { requestId: first.requestId });
  context.mock.timers.tick(1999);
  await overlay.renderer.Flush();
  assert.equal(overlay.Closed(), 0);
  context.mock.timers.tick(1);
  await overlay.renderer.Flush();
  assert.equal(overlay.Closed(), 1);
});

const LoadingButton = (overlay, label) => overlay.renderer.Find(node => node.type === 'button' && node.props.children === label);

test('touch users can cancel before a session arrives and the late session cannot reopen the game', async context => {
  let release;
  const trigger = new LaunchTrigger();
  const overlay = await CreateOverlay(context, { sessionGate: new Promise(resolve => { release = resolve; }), trigger, initialize: false });
  const cancel = LoadingButton(overlay, 'Back to lobby');
  assert.ok(cancel, 'Waiting must offer a visible way out, not only Escape.');
  assert.equal(cancel.props.type, 'button');
  cancel.props.onClick();
  await overlay.renderer.Flush();
  assert.equal(overlay.Closed(), 1);
  overlay.renderer.Unmount();
  assert.equal(overlay.requests[0].signal.aborted, true);
  assert.equal(trigger.focusCount, 1, 'Focus returns to the card that opened the game.');
  release();
  await overlay.renderer.Flush();
  assert.equal(overlay.renderer.Find(node => node.type === 'iframe'), undefined);
  assert.equal(overlay.records.length, 0);
});

test('cancelling before the iframe is ready closes once and saves nothing', async context => {
  const overlay = await CreateOverlay(context);
  const cancel = LoadingButton(overlay, 'Back to lobby');
  assert.ok(cancel);
  cancel.props.onClick();
  cancel.props.onClick();
  await overlay.renderer.Flush();
  assert.equal(overlay.Closed(), 1);
  assert.equal(overlay.outbound.length, 0);
  assert.equal(overlay.records.length, 0);
});

test('one Back to lobby button keeps its place from loading to error and leaves once the game is ready', async context => {
  const overlay = await CreateOverlay(context);
  const Stage = () => overlay.renderer.Find(node => node.props?.className === 'training-loading-stage').props;
  const BackIndex = () => Stage().children.findIndex(node => node?.type === 'button' && node.props.children === 'Back to lobby');
  const Announcement = role => overlay.renderer.Find(node => node.props?.role === role);
  const loadingIndex = BackIndex();
  assert.ok(loadingIndex > 0);
  assert.equal(Stage().role, undefined);
  assert.equal(Announcement('status').type, 'p', 'Only the text is announced, not the buttons.');
  await overlay.Initialize();
  assert.equal(Announcement('alert').type, 'p');
  assert.equal(BackIndex(), loadingIndex, 'React keeps the same button, so its focus survives the error.');
  assert.ok(Stage().children.indexOf(LoadingButton(overlay, 'Try again')) > loadingIndex, 'Retry is added after it, so it does not move.');
  const ready = await CreateOverlay(context);
  await ready.Send('ready');
  assert.equal(LoadingButton(ready, 'Back to lobby'), undefined);
  const capture = await CreateOverlay(context, { captureSettings() {} });
  assert.equal(LoadingButton(capture, 'Back to lobby'), undefined, 'Capture mode already shows its own Cancel.');
});

test('the loading stage anchors its text and gives its buttons a full touch target', () => {
  const css = readFileSync(new URL('../apps/rehabtrainerhub/app/practicePlans.css', import.meta.url), 'utf8');
  assert.match(css, /\.training-loading-stage \.admin-button,[^{]*\{\s*min-height: 44px;/);
  assert.match(css, /\.training-loading-stage:has\(\.admin-button\) \{[^}]*align-content: start;/);
});

test('a package exit or an unmount cancels the Hub Escape deadline', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  for (const action of ['exit', 'unmount']) {
    const overlay = await CreateOverlay(context);
    await overlay.Send('ready', { escapeCommand: true });
    overlay.renderer.Find(node => node.type === 'dialog').props.onCancel({ preventDefault() {} });
    assert.equal(overlay.outbound.at(-1)?.type, 'escape');
    if (action === 'exit') await overlay.Send('exit');
    else overlay.renderer.Unmount();
    context.mock.timers.tick(2000);
    await overlay.renderer.Flush();
    assert.equal(overlay.Closed(), action === 'exit' ? 1 : 0);
  }
});

test('a session is reported once when it starts and once when it is left unfinished', async context => {
  const left = await CreateOverlay(context);
  assert.deepEqual(left.playEvents, [], 'Settings and tutorial are not a started session.');
  await left.Send('active'); await left.Send('active');
  assert.deepEqual(left.playEvents, [['session-token', { event: 'started' }]]);
  left.page.dispatchEvent(new Event('pagehide'));
  assert.equal(left.playEvents.at(-1)[1].event, 'left', 'Closing the tab is reported too.');
  left.renderer.Unmount();
  assert.equal(left.playEvents.length, 3);
  assert.equal(Number.isInteger(left.playEvents.at(-1)[1].activeMs), true);

  const finished = await CreateOverlay(context);
  await finished.Send('active'); await finished.Result();
  finished.page.dispatchEvent(new Event('pagehide'));
  const Questions = () => finished.renderer.Find(node => node.type === 'play-feedback');
  assert.equal(Questions(), undefined, 'The result keeps the whole window.');
  finished.control.asks = true;
  await finished.Send('exit');
  assert.equal(finished.Closed(), 0, 'The questions come between the result and the lobby.');
  assert.equal(finished.renderer.Find(node => node.type === 'iframe'), undefined);
  Questions().props.onAnswer({ difficulty: 'right' });
  Questions().props.onDone(); await finished.renderer.Flush();
  assert.equal(finished.Closed(), 1);
  finished.renderer.Unmount();
  assert.deepEqual(finished.playEvents.map(([, event]) => event), [{ event: 'started' }, { event: 'finished' }, { event: 'feedback', difficulty: 'right' }]);
  assert.equal(finished.control.guestFinishes, 1);

  const firstTime = await CreateOverlay(context);
  Object.assign(firstTime.control, { asks: true, promptDue: true });
  await firstTime.Send('active'); await firstTime.Result(); await firstTime.Send('exit');
  assert.equal(firstTime.Closed(), 1, 'The sign-in window comes alone, without the questions before it.');
  assert.equal(firstTime.control.asks, true, 'Questions that were not shown do not count as asked.');

  const member = await CreateOverlay(context, { token: 'member' });
  Object.assign(member.control, { asks: true, promptDue: true });
  await member.Send('active'); await member.Result();
  assert.equal(member.control.guestFinishes, 0);
  await member.Send('exit');
  assert.equal(member.Closed(), 0, 'Members still get the questions.');
  const capture = await CreateOverlay(context, { captureSettings() {} });
  await capture.Send('active');
  assert.deepEqual(capture.playEvents, [], 'Choosing settings for a plan is not play.');
});

test('UX-889 the container tells only guests where a session is kept, and only after it is saved', async context => {
  const overlay = await CreateOverlay(context);
  const Notice = () => overlay.renderer.Find(node => node.type === 'guest-notice')?.props;
  assert.deepEqual({ ...Notice() }, { gameId, phase: 'before', savedAt: null });
  await overlay.Send('active');
  assert.equal(Notice().phase, 'active');
  overlay.control.failSave = true;
  await overlay.Result();
  assert.deepEqual([Notice().phase, Notice().savedAt], ['result', null], 'A failed save is never called saved.');
  overlay.control.failSave = false;
  await overlay.Send('retry');
  assert.equal(Notice().savedAt, overlay.records.at(-1).record.savedAt);

  const queued = await CreateOverlay(context);
  queued.control.queueSave = true;
  await queued.Result();
  assert.equal(queued.renderer.Find(node => node.type === 'guest-notice').props.savedAt, null);
  for (const options of [{ token: 'account' }, { captureSettings() {} }]) {
    const other = await CreateOverlay(context, options);
    assert.equal(other.renderer.Find(node => node.type === 'guest-notice'), undefined);
  }
});

test('UX-890 the guest notice warns before the first practice, hides during play and offers clearing afterwards', async context => {
  const copy = { beforeStart: 'Before', savedHere: 'Only here' };
  const page = Object.assign(new EventTarget(), { localStorage: (values => ({
    getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key),
  }))(new Map()) });
  const LoadApp = (file, dependencies) => {
    const exports = {};
    runInNewContext(ts.transpileModule(readFileSync(new URL('../apps/rehabtrainerhub/app/' + file, import.meta.url), 'utf8'), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { exports, window: page, require: name => dependencies[name] });
    return exports;
  };
  const renderer = CreateRenderer(() => {});
  context.after(() => renderer.Unmount());
  const history = LoadApp('useGuestHistory.ts', { react: renderer.hooks, './lobbyActivityHistory.js': activityHistory });
  const { GuestHistoryNotice } = LoadApp('GuestHistoryNotice.tsx', { react: renderer.hooks, 'react/jsx-runtime': jsxRuntime,
    './useGuestHistory': history, './ClearGuestHistory': { ClearGuestHistory: 'clear-history' },
    './i18n': { GetHubUiCopy: () => ({ clearGuest: copy }) }, './i18n/HubLanguage': { useHubLanguage: () => ({ language: 'en' }) } });
  const Show = async props => { renderer.Mount(GuestHistoryNotice, { gameId, savedAt: null, ...props }); await renderer.Flush(); };
  const Before = () => renderer.Find(node => node.type === 'p' && [node.props.children].flat().includes(copy.beforeStart));
  const Clear = () => renderer.Find(node => node.type === 'clear-history')?.props;
  await Show({ phase: 'before' });
  assert.ok(Before());
  await Show({ phase: 'active' });
  assert.equal(Before(), undefined);
  await Show({ phase: 'result' });
  assert.equal(Before(), undefined, 'Saving is not announced as something that will happen later.');
  assert.equal(Clear(), undefined);
  const savedAt = '2026-12-24T01:00:00.000Z';
  activityHistory.PublishLobbyActivity(page, gameId, savedAt, true);
  await Show({ phase: 'result', savedAt });
  assert.deepEqual({ ...Clear() }, { hasHistory: true, note: copy.savedHere });
  activityHistory.ClearGuestLobbyHistory(page);
  await renderer.Flush();
  assert.equal(Clear().hasHistory, false);
  activityHistory.PublishLobbyActivity(page, 'other', savedAt, true);
  await Show({ phase: 'before' });
  assert.equal(Before(), undefined, 'The warning is only for a browser without records.');
});
