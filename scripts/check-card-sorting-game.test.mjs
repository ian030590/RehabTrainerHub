import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { AcceptsResult, CheckGameBridge, CheckGamePackaging, FakeClock, LoadGameModule } from './brain-r2-game-checks.mjs';

const gameId = 'card-sorting';
const LoadLogic = async () => LoadGameModule(gameId, 'logic/cardSorting.ts');

test('resume restarts the unanswered card clock but preserves already recorded feedback', async () => {
  const source = await readFile('apps/rehabtrainerhub/games/card-sorting/CardSortingGame.tsx', 'utf8');
  const body = source.match(/const resume = useCallback\(\(\) => \{([\s\S]*?)\n  \}, \[\]\);/)[1];
  for (const busy of [false, true]) {
    const pausedRef = { current: true }, restoreStopRef = { current: false }, busyRef = { current: busy }, shownAtRef = { current: 100 };
    let resumed = 0, state = true, confirmingExit = true;
    const pauseClockRef = { current: { resume: () => resumed++, now: () => 900 } };
    new Function('pausedRef', 'restoreStopRef', 'busyRef', 'shownAtRef', 'pauseClockRef', 'setPaused', 'setConfirmingExit', body)(
      pausedRef, restoreStopRef, busyRef, shownAtRef, pauseClockRef, value => { state = value; }, value => { confirmingExit = value; });
    assert.equal(confirmingExit, false);
    assert.equal(shownAtRef.current, busy ? 100 : 900);
    assert.equal(resumed, 1);
    assert.equal(state, false);
    assert.equal(restoreStopRef.current, true);
  }
});

test('pausing freezes elapsed time and pending timers until resumed', async () => {
  const { PauseClock } = await LoadGameModule(gameId, 'logic/pauseClock.ts');
  const clock = FakeClock();
  const pausedClock = new PauseClock(clock);
  const events = [];
  pausedClock.set(() => events.push('timer'), 1000);
  clock.advance(250);
  pausedClock.pause();
  clock.advance(5000);
  assert.equal(pausedClock.now(), 250);
  assert.deepEqual(events, []);
  pausedClock.resume();
  clock.advance(749);
  assert.deepEqual(events, []);
  clock.advance(1);
  assert.deepEqual(events, ['timer']);
  pausedClock.stop();
});


test('card sorting settings default to six categories of six and reject values outside each range', async () => {
  const { defaultSettings, ValidateSettings } = await LoadGameModule(gameId, 'settings.ts');
  assert.deepEqual(defaultSettings, { runLength: 6, categories: 6, maxCards: 72 });
  assert.equal(ValidateSettings(defaultSettings), true);
  for (const change of [{ runLength: 10 }, { categories: 3 }, { maxCards: 48 }, { maxCards: 96 }]) assert.equal(ValidateSettings({ ...defaultSettings, ...change }), true);
  for (const change of [{ runLength: 5 }, { runLength: 11 }, { categories: 2 }, { categories: 7 }, { maxCards: 24 }, { maxCards: 60 }, { maxCards: 120 },
    { runLength: '6' }, { categories: 4.5 }]) {
    assert.equal(ValidateSettings({ ...defaultSettings, ...change }), false, JSON.stringify(change));
  }
});

test('every card in the deck matches each key card on at most one feature, so each sort has a single meaning', async () => {
  const { CreateCardDeck, CreateRandom, keyCards, MatchedDimension } = await LoadLogic();
  const deck = CreateCardDeck(72, CreateRandom(3));
  assert.equal(deck.length, 72);
  assert.deepEqual(CreateCardDeck(72, CreateRandom(3)), deck, 'The same seed repeats the deck.');
  const unique = new Set(deck.map(card => `${card.color}-${card.shape}-${card.count}`));
  assert.equal(unique.size, 24, 'The 24 cards that share at most one feature with every key card.');
  for (const card of deck) {
    for (const key of keyCards) {
      const shared = ['color', 'shape', 'count'].filter(feature => card[feature] === key[feature]);
      assert.ok(shared.length <= 1, JSON.stringify(card));
      assert.equal(MatchedDimension(card, key), shared[0] ?? null);
    }
  }
  for (let index = 1; index < deck.length; index++) assert.notDeepEqual(deck[index], deck[index - 1], 'The same card never shows twice in a row.');
  for (let block = 0; block < 3; block++) assert.equal(new Set(deck.slice(block * 24, block * 24 + 24).map(card => `${card.color}-${card.shape}-${card.count}`)).size, 24);
});

test('the rule moves from colour to shape to number after the set number of correct sorts in a row', async () => {
  const { CardSorting, keyCards } = await LoadLogic();
  const sorting = new CardSorting({ runLength: 2, categories: 4, maxCards: 48 });
  const keyFor = (card, dimension) => keyCards.findIndex(key => key[dimension] === card[dimension]);
  const card = { color: 'red', shape: 'star', count: 3 };
  assert.equal(sorting.rule, 'color');
  assert.deepEqual(sorting.sort(card, keyFor(card, 'shape')), { correct: false, perseverative: false, categoryComplete: false, finished: false });
  assert.deepEqual(sorting.sort(card, keyFor(card, 'color')), { correct: true, perseverative: false, categoryComplete: false, finished: false });
  assert.deepEqual(sorting.sort(card, keyFor(card, 'color')), { correct: true, perseverative: false, categoryComplete: true, finished: false });
  assert.equal(sorting.rule, 'shape');
  // Staying with colour after the change counts as a perseverative error; number is a plain error.
  assert.deepEqual(sorting.sort(card, keyFor(card, 'color')), { correct: false, perseverative: true, categoryComplete: false, finished: false });
  assert.deepEqual(sorting.sort(card, keyFor(card, 'count')), { correct: false, perseverative: false, categoryComplete: false, finished: false });
  sorting.sort(card, keyFor(card, 'shape'));
  sorting.sort(card, keyFor(card, 'shape'));
  assert.equal(sorting.rule, 'count');
  sorting.sort(card, keyFor(card, 'count'));
  sorting.sort(card, keyFor(card, 'count'));
  assert.equal(sorting.rule, 'color', 'After number the order starts again with colour.');
  sorting.sort(card, keyFor(card, 'color'));
  assert.deepEqual(sorting.sort(card, keyFor(card, 'color')), { correct: true, perseverative: false, categoryComplete: true, finished: true });
  assert.equal(sorting.categoriesCompleted, 4);
});

test('a card that matches no key card on the chosen pile is an error that repeats no rule', async () => {
  const { CardSorting, keyCards } = await LoadLogic();
  const sorting = new CardSorting({ runLength: 6, categories: 6, maxCards: 48 });
  const card = { color: 'red', shape: 'star', count: 3 };
  const unrelated = keyCards.findIndex(key => key.color !== card.color && key.shape !== card.shape && key.count !== card.count);
  assert.deepEqual(sorting.sort(card, unrelated), { correct: false, perseverative: false, categoryComplete: false, finished: false });
});

test('the summary counts categories, perseverative errors, cards to the first category and lapses after a long run', async () => {
  const { SummarizeSorting } = await LoadLogic();
  const row = (correct, perseverative = false, category = 1) => ({ trial: 0, rule: 0, cardColor: 0, cardShape: 0, cardCount: 1, chosen: 0,
    correct, perseverative, category, rtMs: 1000 });
  const rows = [row(false), row(true), row(true), row(true), row(true), row(true), row(true),
    row(false, true, 2), row(true, false, 2), row(true, false, 2), row(true, false, 2), row(true, false, 2), row(true, false, 2), row(false, false, 2), row(true, false, 2)];
  assert.deepEqual(SummarizeSorting(rows, { runLength: 6, categories: 6, maxCards: 72 }), {
    cardsUsed: 15, correct: 12, errors: 3, accuracyPercent: 80, categoriesCompleted: 1, perseverativeErrors: 1, nonPerseverativeErrors: 2,
    perseverativePercent: 6.7, cardsToFirstCategory: 7, failuresToMaintainSet: 1, meanRtMs: 1000 });
  assert.deepEqual(SummarizeSorting([], { runLength: 6, categories: 6, maxCards: 72 }), {
    cardsUsed: 0, correct: 0, errors: 0, accuracyPercent: null, categoriesCompleted: 0, perseverativeErrors: 0, nonPerseverativeErrors: 0,
    perseverativePercent: null, cardsToFirstCategory: null, failuresToMaintainSet: 0, meanRtMs: null });
});

test('card sorting results save bounded numeric rows through the private channel', async () => {
  const logic = await LoadLogic();
  const { BuildGameScore } = await LoadGameModule(gameId, 'score.ts', { './logic/cardSorting': logic });
  const rows = [{ trial: 1, rule: 0, cardColor: 1, cardShape: 2, cardCount: 3, chosen: 1, correct: true, perseverative: false, category: 1, rtMs: 1500 }];
  const score = BuildGameScore(rows, { runLength: 6, categories: 6, maxCards: 72 });
  assert.deepEqual(score.rounds, [{ trial: 1, rule: 0, cardColor: 1, cardShape: 2, cardCount: 3, chosen: 1, correct: 1, perseverative: 0, category: 1, rtMs: 1500 }]);
  assert.ok(Object.keys(score.summary).length <= 12);
  assert.ok(AcceptsResult(gameId, { runLength: 6, categories: 6, maxCards: 72 }, score));
});

test('card sorting owns its runtime, catalogue entry and results without Hub dependencies', async () => {
  await CheckGamePackaging(gameId, { component: 'CardSortingGame', category: 'higher-cognition', version: '1.1.3' });
});

test('card sorting private bridge accepts only its own parent and replays settings and language', async () => {
  await CheckGameBridge(gameId);
});

test('card-sorting Escape routes each screen, guards repeated presses and waits for result saving', async () => {
  const read = file => readFile(new URL('../apps/rehabtrainerhub/games/card-sorting/' + file, import.meta.url), 'utf8');
  const source = await read('CardSortingGame.tsx');
  const tree = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let effect;
  let retryEffect;
  function Visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'useLayoutEffect'
      && node.arguments[0].getText(tree).includes("saveState === 'error'")) retryEffect = node.arguments[0].getText(tree);
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'useLayoutEffect'
      && node.arguments[0].getText(tree).includes('RegisterGameEscape(')) effect = node.arguments[0].getText(tree);
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  assert.ok(effect, 'The game registers its own Escape actions.');
  const listeners = new Map();
  const log = [];
  let now = 0;
  const window = { parent: {}, dispatchEvent() {},
    addEventListener(type, handler, capture) {
      if (type === 'keydown') assert.equal(capture, true);
      listeners.set(type, handler);
    },
    removeEventListener: type => listeners.delete(type),
  };
  const document = Object.assign(new EventTarget(), { referrer: 'https://trainerhub.cc/' });
  const bridge = {};
  const { version } = JSON.parse(await read('package.json'));
  const { outputText } = ts.transpileModule(await read('runtime/hubBridge.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const header = { schema: 'trainerhub.game/v1', sessionNonce: 'a'.repeat(64) };
  const port = { start() {}, postMessage: message => log.push([message.type, { ...message.payload }]) };
  const connect = options => {
    runInNewContext(outputText, { exports: bridge, window, document, URL, Event, CustomEvent, performance: { now: () => now },
      require: name => name.endsWith('package.json') ? { version } : { DisposeAudioFeedback() {} },
    });
    bridge.InstallHubBridge();
    listeners.get('message')({ source: window.parent, origin: 'https://trainerhub.cc', ports: [port],
      data: { ...header, type: 'init', gameId: 'card-sorting', version, ...options } });
  };
  connect({ escapeCommand: true });
  const forward = requestId => port.onmessage({ data: { ...header, type: 'escape', requestId } });
  forward(1);
  assert.deepEqual(log.splice(0), [['ready', { escapeCommand: true }], ['escape-ack', { requestId: 1 }], ['exit', {}]]);
  const scope = {
    ...bridge, document, confirmingExit: false, phaseRef: { current: 'menu' }, pausedRef: { current: false },
    sortingRef: { current: {} },
    busyRef: { current: null },
    endingRef: { current: false }, setFullscreenInterrupted() {},
    pause: () => { scope.pausedRef.current = true; log.push('pause'); },
    exit: () => log.push('exit'), setConfirmingExit: value => { scope.confirmingExit = value; },
    continueRef: { current: { focus: () => log.push('continue') } },
    retryRef: { current: { focus: () => log.push('retry') } }, focusRetryOnMount: { current: false },
  };
  const unregister = runInNewContext('(' + effect + ')()', scope);
  const key = (repeat = false) => {
    const event = new Event('keydown', { cancelable: true });
    Object.assign(event, { key: 'Escape', repeat });
    listeners.get('keydown')(event);
    assert.ok(event.defaultPrevented);
  };
  const phase = value => { scope.phaseRef.current = value; };
  for (const screen of ['menu', 'rules']) {
    phase(screen); now += 500; key();
    assert.deepEqual(log.splice(0), ['exit'], screen);
  }
  phase('running');
  for (const [target, property, value] of [
    [scope.busyRef, 'current', true],
    [scope.sortingRef, 'current', null],
  ]) {
    const previous = target[property];
    target[property] = value; now += 500; key();
    assert.deepEqual(log.splice(0), ['exit'], String(value));
    target[property] = previous;
  }
  now += 500; key(true);
  assert.deepEqual(log, []);
  forward(2);
  assert.deepEqual(log.splice(0), [['escape-ack', { requestId: 2 }], 'pause']);
  now += 499; forward(3); forward(3);
  assert.deepEqual(log.splice(0), [['escape-ack', { requestId: 3 }]]);
  now++; key();
  assert.equal(scope.confirmingExit, true);
  assert.deepEqual(log.splice(0), ['continue']);
  now += 500; forward(4);
  assert.deepEqual(log.splice(0), [['escape-ack', { requestId: 4 }], 'exit']);
  phase('results'); scope.pausedRef.current = false;
  bridge.SendGameResult({}, {}, []);
  log.length = 0;
  const saved = state => port.onmessage({ data: { ...header, type: 'saved', state } });
  now += 500; forward(5); saved('saving');
  assert.deepEqual(log.splice(0), [['escape-ack', { requestId: 5 }]]);
  const retryButton = scope.retryRef.current;
  scope.retryRef.current = null;
  saved('error');
  assert.deepEqual(log, []);
  assert.equal(scope.focusRetryOnMount.current, true);
  scope.retryRef.current = retryButton;
  scope.phase = 'results';
  scope.saveState = 'error';
  runInNewContext('(' + retryEffect + ')()', scope);
  assert.deepEqual(log.splice(0), ['retry']);
  assert.equal(scope.focusRetryOnMount.current, false);
  now += 500; key();
  assert.deepEqual(log.splice(0), ['retry']);
  bridge.RetryGameSave();
  assert.deepEqual(log.splice(0), [['retry', {}]]);
  now += 500; key();
  assert.deepEqual(log, []);
  saved('saved');
  assert.deepEqual(log.splice(0), ['exit']);
  now += 500; key();
  assert.deepEqual(log.splice(0), ['exit']);
  unregister();
  assert.equal(listeners.has('keydown'), false);
  connect({ mode: 'standalone' });
  forward(1);
  assert.deepEqual(log.splice(0), [['ready', {}]], 'A legacy launcher does not negotiate forwarded Esc.');
  bridge.SendGameResult({}, {}, []);
  log.length = 0;
  const closeStandalone = bridge.RegisterGameEscape(() => 'results', { exit: () => log.push('exit') });
  key();
  assert.deepEqual(log.splice(0), ['exit'], 'A standalone result exits without a Hub save.');
  closeStandalone();
  assert.match(source, /role="status"[^\n]+Press Esc again to end the game[^\n]+再按一次 Esc 結束遊戲/);
  assert.match(source, /const resume =[\s\S]*?setConfirmingExit\(false\)/);
  assert.match(source, /saveState === 'error' && focusRetryOnMount\.current[\s\S]*?retryRef\.current\?\.focus\(\)/);
  assert.doesNotMatch(await read('runtime/tour.ts'), /event\.key === 'Escape'/);
  assert.doesNotMatch(await read('rules/SortingTutorial.tsx'), /event\.key === 'Escape'/);
  assert.match(source, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(source, /'Saving…' : '正在儲存…'/);
});
