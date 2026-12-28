import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';
import * as lobbyResults from '../apps/rehabtrainerhub/app/lobbyResults.js';
import { MergeHubGames } from '../apps/rehabtrainerhub/app/hubGames.js';
import { ReadCatalog } from './recommendation-pipeline.mjs';

const app = new URL('../apps/rehabtrainerhub/app/', import.meta.url);
const read = path => readFileSync(new URL(path, app), 'utf8');
const ranking = () => import('../apps/rehabtrainerhub/app/lobbyRecommendations.js');
const history = () => import('../apps/rehabtrainerhub/app/lobbyActivityHistory.js');
const activity = (gameId, day = 1) => ({ gameId, playedAt: new Date(Date.UTC(2026, 0, day)).toISOString() });
const summary = (gameId, count, day = 1) => ({ gameId, count, lastPlayedAt: activity(gameId, day).playedAt });
const catalog = (...ids) => ids.map(id => ({ id }));
const ids = games => games.map(({ id }) => id);

function Device(initial) {
  const values = new Map(initial);
  const device = new EventTarget();
  device.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key) };
  return device;
}

test('cold start preserves the merged catalog byte for byte and ignores unknown history ids', async () => {
  const { OrderLobbyGames } = await ranking();
  const official = await ReadCatalog(new URL('../apps/rehabtrainerhub/games/', import.meta.url));
  const games = MergeHubGames(catalog(...ids(official)), catalog('community-z', 'community-a', official[0].id));
  assert.ok(games.length > lobbyResults.lobbyPageSize);
  for (const history of [[], [summary('unknown', 50)]]) {
    const ordered = OrderLobbyGames(games, history, { unknown: { [games[0].id]: 1 } });
    assert.equal(ordered.games, games);
    assert.equal(JSON.stringify(ids(ordered.games)), JSON.stringify(ids(games)));
    assert.equal(ordered.cues.size, 0);
  }
});

test('played games sort by count then recency then catalog order and unplayed games keep catalog order', async () => {
  const { OrderLobbyGames } = await ranking();
  const games = catalog('rest-z', 'd', 'c', 'b', 'a', 'rest-a');
  const ordered = OrderLobbyGames(games, [
    summary('a', 5), summary('b', 2, 3), summary('c', 2, 3), summary('d', 2, 2), summary('unknown', 100),
  ], {});
  assert.deepEqual(ids(ordered.games), ['a', 'c', 'b', 'd', 'rest-z', 'rest-a']);
  assert.deepEqual([...ordered.cues], ['a', 'c', 'b', 'd'].map(id => [id, { tier: 'played' }]));
});

test('similar games use the raw threshold and highest rank-weighted score with catalog order for ties', async () => {
  const { lobbySimilarityThreshold, OrderLobbyGames } = await ranking();
  const games = catalog('below', 'tie-z', 'fourth', 'threshold', 'tie-a', 'third', 'second', 'first', 'e', 'd', 'c', 'b', 'a', 'rest');
  const ordered = OrderLobbyGames(games, ['a', 'b', 'c', 'd', 'e'].map((id, i) => summary(id, 5 - i)), {
    a: { first: 0.9, second: 0.65, below: lobbySimilarityThreshold - 0.001, 'tie-a': 0.55, 'tie-z': 0.55 },
    b: { second: 0.8 },
    c: { third: 0.9 },
    d: { fourth: 1 },
    e: { threshold: lobbySimilarityThreshold },
  });
  assert.deepEqual(ids(ordered.games), ['a', 'b', 'c', 'd', 'e', 'first', 'second', 'third', 'fourth', 'tie-z', 'tie-a', 'threshold', 'below', 'rest']);
  for (const [id, reasonGameId, score] of [
    ['first', 'a', 0.9], ['second', 'b', 0.8 * 0.85], ['third', 'c', 0.9 * 0.7],
    ['fourth', 'd', 0.6], ['threshold', 'e', 0.5 * 0.6],
  ]) assert.deepEqual(ordered.cues.get(id), { tier: 'similar', reasonGameId, score });
});

test('lobby pagination slices the ordered list', async () => {
  const { OrderLobbyGames } = await ranking();
  const firstPageIds = Array.from({ length: lobbyResults.lobbyPageSize }, (_, i) => `game-${i}`);
  const games = catalog(...firstPageIds, 'similar', 'played');
  const ordered = OrderLobbyGames(games, [summary('played', 1)], { similar: { played: 0.6 } });
  assert.deepEqual(ids(lobbyResults.PaginateLobbyGames(ordered.games, 1).items), ['played', 'similar', ...firstPageIds.slice(0, -2)]);
  assert.deepEqual(ids(lobbyResults.PaginateLobbyGames(ordered.games, 2).items), firstPageIds.slice(-2));
});

test('guest activity history stores only ids and times, newest first and capped at 200 events', async () => {
  const { PublishLobbyActivity, ReadGuestLobbyHistory, SummarizeGuestLobbyHistory, guestLobbyHistoryKey, lobbyActivitySavedEvent } = await history();
  const device = Device();
  const plays = Array.from({ length: 203 }, (_, i) => activity(i % 2 ? 'a' : 'b', i + 1));
  let events = 0;
  device.addEventListener(lobbyActivitySavedEvent, () => events++);
  device.localStorage.setItem(guestLobbyHistoryKey, JSON.stringify(plays.slice(0, -1).map(play => ({ ...play, score: 99, subjectId: 'private' }))));
  PublishLobbyActivity(device, 'b', plays.at(-1).playedAt, true);
  const stored = JSON.parse(device.localStorage.getItem(guestLobbyHistoryKey));
  const expected = plays.slice(-200).reverse();
  assert.deepEqual(stored, expected);
  assert.deepEqual(ReadGuestLobbyHistory(device, new Set(['a', 'b'])), expected);
  assert.deepEqual(SummarizeGuestLobbyHistory(expected), [summary('b', 100, 203), summary('a', 100, 202)]);
  assert.equal(events, 1);
});

test('old deduped guest history reads as one event per activity and keeps repeats after a save', async () => {
  const { PublishLobbyActivity, ReadGuestLobbyHistory, guestLobbyHistoryKey } = await history();
  const oldHistory = [activity('a', 2), activity('b')];
  const device = Device([[guestLobbyHistoryKey, JSON.stringify(oldHistory)]]);
  const known = new Set(['a', 'b']);
  assert.deepEqual(ReadGuestLobbyHistory(device, known), oldHistory);
  PublishLobbyActivity(device, 'a', activity('a', 3).playedAt, true);
  assert.deepEqual(ReadGuestLobbyHistory(device, known), [activity('a', 3), ...oldHistory]);
});

test('guest activity history drops malformed or unknown ids and tolerates unavailable storage', async () => {
  const { PublishLobbyActivity, ReadGuestLobbyHistory, guestLobbyHistoryKey } = await history();
  const known = new Set(['known', 'other']);
  for (const raw of ['{broken', '[null, 2, {}, {"gameId":"known","playedAt":"yesterday"}]', '{}']) {
    assert.deepEqual(ReadGuestLobbyHistory(Device([[guestLobbyHistoryKey, raw]]), known), []);
  }
  const device = Device([[guestLobbyHistoryKey, JSON.stringify([
    activity('known'), activity('missing', 5), activity('other', 2), activity('known', 4),
    { gameId: 'known', playedAt: '1' },
    { gameId: 'known', playedAt: '2026-02-30T01:00:00Z' },
  ])]]);
  assert.deepEqual(ReadGuestLobbyHistory(device, known), [activity('known', 4), activity('other', 2), activity('known')]);
  const denied = () => { throw new Error('Storage denied'); };
  for (const unavailable of [Object.defineProperty(Device(), 'localStorage', { get: denied }),
    Object.assign(Device(), { localStorage: { getItem: denied, setItem: denied } }),
    Object.assign(Device(), { localStorage: { getItem: () => null, setItem: denied } })]) {
    assert.deepEqual(ReadGuestLobbyHistory(unavailable, known), []);
    assert.doesNotThrow(() => PublishLobbyActivity(unavailable, 'known', activity('known').playedAt, true));
  }
});

test('UX-884 clearing guest history removes only that list, and asks first', async () => {
  const lobbyHistory = await history();
  const { ClearGuestLobbyHistory, guestLobbyHistoryKey, lobbyActivitySavedEvent } = lobbyHistory;
  const entries = [[guestLobbyHistoryKey, JSON.stringify([activity('a')])], ['outbox', 'pending'], ['settings', 'kept']];
  const device = Device(entries);
  let events = 0;
  device.addEventListener(lobbyActivitySavedEvent, () => events++);
  assert.equal(ClearGuestLobbyHistory(device), true);
  assert.deepEqual(entries.map(([key]) => device.localStorage.getItem(key)), [null, 'pending', 'kept']);
  assert.equal(events, 1);
  const denied = Object.assign(Device(), { localStorage: { removeItem() { throw new Error('Storage denied'); } } });
  assert.equal(ClearGuestLobbyHistory(denied), false);

  for (const language of ['zh-TW', 'en']) {
    const dictionary = {};
    new Function('exports', ts.transpileModule(read('i18n/' + language + '.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(dictionary);
    const hubUi = (dictionary.en ?? dictionary.zhTW).hubUi;
    const slots = [], effects = [], focused = [];
    let cursor = 0, hasHistory = true, works = true, clears = 0;
    const element = (type, props) => {
      if (props.ref) props.ref.current = { focus: () => focused.push(props['data-focus'] ?? props.className) };
      return { type, props };
    };
    const exports = {};
    new Function('exports', 'require', 'window', ts.transpileModule(read('ClearGuestHistory.tsx'), { compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    } }).outputText)(exports, name => ({
      react: {
        useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = value; }]; },
        useRef(current) { return slots[cursor++] ??= { current }; },
        useId: () => 'id',
        useEffect(effect, deps) {
          const i = cursor++;
          if (!slots[i] || deps.some((value, j) => value !== slots[i][j])) { slots[i] = deps; effects.push(effect); }
        },
      },
      'react/jsx-runtime': { jsx: element, jsxs: element },
      './i18n': { GetHubUiCopy: () => hubUi },
      './i18n/HubLanguage': { useHubLanguage: () => ({ language: language === 'en' ? 'en' : 'zh' }) },
      './lobbyActivityHistory.js': { ClearGuestLobbyHistory: () => { clears++; if (works) hasHistory = false; return works; } },
    })[name], {});
    const nodes = tree => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];
    const text = tree => Array.isArray(tree) ? tree.map(text).join('') : tree?.props ? text(tree.props.children) : typeof tree === 'string' ? tree : '';
    const Render = () => {
      let tree;
      do { cursor = 0; tree = exports.ClearGuestHistory({ hasHistory, note: 'Why' }); effects.splice(0).forEach(effect => effect()); } while (effects.length);
      cursor = 0;
      return exports.ClearGuestHistory({ hasHistory, note: 'Why' });
    };
    const Press = name => nodes(Render()).find(node => node.type === 'button' && text(node) === name).props.onClick();
    const copy = hubUi.clearGuest;
    assert.ok(text(Render()).includes('Why'));
    assert.deepEqual(focused, [], 'Opening the lobby does not move focus');
    Press(copy.action);
    assert.ok(text(Render()).includes(copy.confirm));
    assert.equal(clears, 0);
    assert.equal(focused.at(-1), 'cancel');
    Press(copy.no);
    Render();
    assert.equal(focused.at(-1), 'action');
    assert.equal(clears, 0);
    Press(copy.action);
    let stopped = false, prevented = false;
    nodes(Render()).find(node => node.props.role === 'group').props.onKeyDown({ key: 'Escape', stopPropagation() { stopped = true; }, preventDefault() { prevented = true; } });
    assert.ok(!text(Render()).includes(copy.confirm) && stopped && prevented, 'Escape answers the question without closing a dialog around it');
    works = false;
    Press(copy.action);
    Press(copy.yes);
    assert.equal(text(nodes(Render()).find(node => node.props.role === 'alert')), copy.failed);
    works = true;
    Press(copy.action);
    Press(copy.yes);
    const done = Render();
    assert.equal(text(nodes(done).find(node => node.props.role === 'status')), copy.done);
    assert.ok(!text(done).includes('Why'));
    assert.equal(focused.at(-1), 'status');
    hasHistory = true;
    Render();
    assert.ok(text(Render()).includes(copy.action), 'A new practice brings the control back');
    Press(copy.action);
    hasHistory = false;
    Render();
    assert.equal(Render(), null, 'Clearing in another tab closes the question');
  }
});

test('signed-in saves notify the lobby without reading or writing guest history', async () => {
  const { PublishLobbyActivity, lobbyActivitySavedEvent } = await history();
  let accesses = 0;
  let events = 0;
  const device = Object.defineProperty(Device(), 'localStorage', { get() { accesses++; } });
  device.addEventListener(lobbyActivitySavedEvent, () => events++);
  PublishLobbyActivity(device, 'signed-in', activity('signed-in').playedAt, false);
  assert.equal(accesses, 0);
  assert.equal(events, 1);
});

test('account play summaries require valid ids, counts and timestamps', async () => {
  const { NormalizeLobbyPlayCounts } = await history();
  assert.deepEqual(NormalizeLobbyPlayCounts(undefined), []);
  assert.deepEqual(NormalizeLobbyPlayCounts([
    null, summary('valid', 4), summary('valid', 12), summary('invalid id', 1), summary('zero', 0), summary('fraction', 1.5),
    summary('string', '2'), summary('overflow', Number.MAX_SAFE_INTEGER + 1),
    { gameId: 'bad-date', count: 1, lastPlayedAt: '2026-02-30T09:00:00Z' },
    { gameId: 'sqlite', count: 2, lastPlayedAt: '2026-01-01 01:02:03', private: 'discard' },
  ]), [summary('valid', 4), { gameId: 'sqlite', count: 2, lastPlayedAt: '2026-01-01T01:02:03.000Z' }]);
});

test('lobby ordering dictionaries explain personal ordering without regulatory claims', async () => {
  const { en } = await import('../apps/rehabtrainerhub/app/i18n/en.ts');
  const { zhTW } = await import('../apps/rehabtrainerhub/app/i18n/zh-TW.ts');
  assert.match(en.hubUi.lobby.guide.chooseBody, /not a personal assessment or practice advice/);
  assert.match(zhTW.hubUi.lobby.guide.chooseBody, /並非個人評估或練習建議/);
});

test('lobby cards keep their personal order and launch action during search and purpose filtering', async () => {
  const { en } = await import('../apps/rehabtrainerhub/app/i18n/en.ts');
  const theme = { icon: { type: 'symbol', value: 'info' }, label: { en: 'Attention' } };
  const games = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, title: `${id === 'b' ? 'Other' : 'Activity'} ${id}`, summary: '', imageSrc: '/preview.png', theme,
    categoryLabel: 'Cognition', subcategoryLabel: 'Attention', purpose: id === 'b' ? null : 'attention', requirement: 'none',
    launch: { contract: 'catalog-v1', module: { runtimeId: id, href: `/train/?game=${i}` } } }));
  let playCounts = [summary('a', 2), summary('d', 3)];
  let hook = 0;
  const state = [];
  const overlay = () => {};
  const dependencies = {
    'react/jsx-runtime': jsx,
    react: { useState: initial => {
      const position = hook++;
      if (!(position in state)) state[position] = initial;
      return [state[position], update => { state[position] = typeof update === 'function' ? update(state[position]) : update; }];
    }, useEffect: () => {}, useCallback: fn => fn, useMemo: fn => fn(), useRef: current => ({ current }) },
    'react-dom': { flushSync: fn => fn() },
    './train/GameOverlay': { GameOverlay: overlay },
    './gameCatalog': { BuildHubGameCatalog: () => games },
    '@rehab-trainer/hub-modules/catalog': { trainingCatalog: [], trainingPurposes: [{ id: 'attention' }],
      trainingThemes: { attention: theme }, trainerCategoryTags: [{ id: 'cognition', label: { en: 'Cognition' } }],
      categorySubcategories: { cognition: ['attention'] }, GetTrainerCategoryTheme: () => theme },
    '@rehab-trainer/ui/hooks/useBottomSheet': { useBottomSheet: () => ({}) },
    './i18n': { GetHubUiCopy: () => en.hubUi },
    './i18n/HubLanguage': { useHubLanguage: () => ({ language: 'en', locale: 'en', t: key => key }) },
    './ShareActivityButton': { ShareActivityButton: 'share-activity' },
    './trainingThemeStyle': { BuildTrainingThemeStyle: () => ({}) },
    './lobbyResults.js': lobbyResults,
    './lobbyRecommendations.js': await ranking(),
    './useLobbyActivityHistory': { useLobbyActivityHistory: () => ({ playCounts, isGuest: false }) },
    './useNewDay': { useNewDay() {} }, './HubNavigation': { useHubAuth: () => ({ sessionState: 'checking', openAccount() {} }) },
    './SignInPromptDialog': { SignInPromptDialog: 'sign-in-prompt' }, './signInPrompt.js': { signInPrompt: { Take: () => false } },
    './hubMotion': { TransitionGameSurface: (_element, update) => update() },
    '../recommendation/generated/lobbySimilarity.json': { a: { b: 0.9, c: 0.8 } },
  };
  const { outputText } = ts.transpileModule(read('TrainingLobby.tsx'), { compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } });
  const exports = {};
  new Function('exports', 'require', 'document', outputText)(exports, name => dependencies[name] ?? {}, { querySelector: () => null });

  function Find(predicate) {
    hook = 0;
    const visit = node => {
      if (Array.isArray(node)) return node.map(visit).find(Boolean);
      if (!node?.props) return undefined;
      return predicate(node) ? node : visit(node.props.children);
    };
    return visit(exports.TrainingLobby())?.props;
  }

  const cards = () => Find(node => node.props.className === 'module-grid').children;
  const continueRow = () => Find(node => node.props.className === 'lobby-continue');
  const cue = () => Find(node => node.props.className === 'module-card-order-cue');
  const cardIds = () => cards().map(card => card.props.game.id);
  const ToggleCategory = () => Find(node => node.type === 'label' && node.props.className === 'filter-category-header')
    .children.find(node => node.type === 'input').props.onChange();
  const click = { currentTarget: { closest: () => null } };
  assert.deepEqual(cardIds(), ['d', 'a', 'b', 'c']);
  assert.equal(continueRow(), undefined);
  assert.ok(Find(node => node.type === 'p' && node.props.children === en.hubUi.lobby.guide.chooseBody));
  assert.equal(cue(), undefined);
  Find(node => node.type === 'button' && node.props['aria-label'] === en.hubUi.lobby.start + ': Activity d').onClick(click);
  assert.equal(Find(node => node.type === overlay).game, games[3]);
  assert.equal(Find(node => node.props.className === 'lobby-recommendations'), undefined);

  const search = () => Find(node => node.props.id === 'module-search-input');
  search().onChange({ target: { value: 'Activity' } });
  assert.equal(continueRow(), undefined);
  assert.deepEqual(cardIds(), ['d', 'a', 'c']);
  assert.equal(cue(), undefined);
  Find(node => node.type === 'button' && node.props['aria-label'] === `${en.hubUi.lobby.start}: ${games[2].title}`).onClick(click);
  assert.equal(Find(node => node.type === overlay).game, games[2]);

  search().onChange({ target: { value: '' } });
  ToggleCategory();
  assert.equal(continueRow(), undefined);
  assert.deepEqual(cardIds(), ['d', 'a', 'c']);
  ToggleCategory();
  playCounts = [];
  assert.equal(continueRow(), undefined);
  assert.equal(cue(), undefined);
  assert.deepEqual(cardIds(), ids(games));

  for (let i = 4; i < 15; i++) games.push({ ...games[0], id: 'extra-' + i });
  playCounts = [summary('extra-14', 5), summary('a', 2)];
  assert.equal(cardIds().length, 12);
  assert.deepEqual(cardIds().slice(0, 2), ['extra-14', 'a']);
  assert.equal(continueRow(), undefined);
});
