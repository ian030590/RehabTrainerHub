import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as publicActivity from '../apps/rehabtrainerhub/games/publicActivity.js';
import ts from 'typescript';
import { CreateIdentityGuard } from '../packages/ui/src/auth/identityGuard.ts';
import { MergeHubGames } from '../apps/rehabtrainerhub/app/hubGames.js';
import * as guestHistory from '../apps/rehabtrainerhub/app/lobbyActivityHistory.js';
import { BuildProgressSummary, GetServerDate } from '../apps/rehabtrainerhub/functions/_lib/progress.js';
import officialGameReleases from '../packages/ui/src/officialGameReleases.json' with { type: 'json' };

const appRoot = new URL('../apps/rehabtrainerhub/app/', import.meta.url);
const Jsx = (type, props) => ({ type, props });
const Elements = tree => !tree || typeof tree !== 'object' ? [] : Array.isArray(tree)
  ? tree.flatMap(Elements) : [tree, ...Elements(tree.props?.children)];
const Text = tree => tree == null || typeof tree === 'boolean' ? '' : typeof tree !== 'object'
  ? String(tree) : Array.isArray(tree) ? tree.map(Text).join(' ') : Text(tree.props?.children);
const Find = (tree, predicate) => Elements(tree).find(predicate);
const Deferred = () => {
  let resolve, reject;
  const promise = new Promise((accept, fail) => { resolve = accept; reject = fail; });
  return { promise, resolve, reject };
};
async function Settle() { for (let i = 0; i < 10; i += 1) await Promise.resolve(); }

function Hooks() {
  const slots = [], effects = [];
  let cursor = 0;
  return {
    react: {
      useState(initial) {
        const index = cursor++;
        if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
        return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
      },
      useRef(initial) { return slots[cursor++] ??= { current: initial }; },
      useEffect(effect, deps) {
        const index = cursor++;
        if (!slots[index] || deps.some((value, i) => value !== slots[index].deps[i])) {
          slots[index]?.cleanup?.();
          slots[index] = { deps };
          effects.push(() => { slots[index].cleanup = effect(); });
        }
      },
      useMemo: callback => callback(), useCallback: callback => callback,
    },
    Render(component, props) { cursor = 0; return component(props); },
    Flush() { effects.splice(0).forEach(effect => effect()); },
  };
}

async function Load(file, dependencies) {
  const source = await readFile(new URL(file, appRoot), 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText;
  const loaded = { exports: {} };
  new Function('exports', 'require', 'fetch', 'console', 'window', 'document', 'Date', ...(dependencies.device ? ['navigator', 'URL', 'Blob', 'crypto'] : []), output)(loaded.exports,
    name => dependencies[name] ?? {}, dependencies.fetch, { warn() {} }, dependencies.window, dependencies.document, dependencies.Date ?? Date, ...(dependencies.device ?? []));
  return loaded.exports;
}

async function Fixture(language = 'en', modules = [], startTime = '2026-11-10T04:00:00Z') {
  const dictionary = await Load(`i18n/${language}.ts`, {});
  const copy = (dictionary.en ?? dictionary.zhTW).hubUi;
  const hooks = Hooks();
  let user = { id: 'patient-1', role: 'patient' };
  let now = Date.parse(startTime);
  class DeviceDate extends Date { constructor(...values) { super(...(values.length ? values : [now])); } }
  const stored = new Map();
  let sessionState = 'known', token, accountOpened = 0;
  const window = Object.assign(new EventTarget(), { localStorage: {
    getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key),
  } }), document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const Translate = (key, values = {}) => Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value),
    key.split('.').reduce((node, part) => node[part], copy));
  const progressRequests = [], csvRequests = [], planRequests = [], catalogRequests = [];
  // The recently played row must be tested against the merge and launch contracts it ships with.
  const { BuildHubGameCatalog } = await Load('gameCatalog.ts', {
    '@rehab-trainer/hub-modules/catalog': {
      BuildTrainingGameInstallHref: module => `/games/${module.runtimeId}/`, GetTrainingModuleCopy: (module, locale) => module.copy[locale],
      GetTrainingModuleCategoryLabel: () => '', GetTrainingModuleSubcategoryLabel: () => '',
      GetPublishedGameCategoryLabel: () => '', GetPublishedGameSubcategoryLabel: () => '',
      GetTrainingModuleTheme: () => ({}), GetTrainingThemeId: value => value ?? null,
    },
    './hubGames.js': { MergeHubGames }, './hubBrand': { hubName: 'Hub', hubLocalName: 'Hub' },
    '@rehab-trainer/ui/officialGameReleases.json': officialGameReleases,
  });
  const dependencies = {
    window, document, Date: DeviceDate,
    react: hooks.react, 'react/jsx-runtime': { jsx: Jsx, jsxs: Jsx },
    'next/link': { default: 'a' },
    '@rehab-trainer/ui/auth/identityGuard': { CreateIdentityGuard },
    '@rehab-trainer/ui/auth/authClient': {
      GetAuthToken: () => token ?? user?.id ?? null, authChangedEvent: 'auth-changed',
      FetchRehabProgress: () => { const request = Deferred(); progressRequests.push(request); return request.promise; },
    },
    '@rehab-trainer/hub-modules/catalog': { trainingCatalog: modules, BuildHubTrainingHref: publicActivity.BuildHubTrainingHref },
    '@rehab-trainer/ui/officialGameReleases.json': {},
    '../HubNavigation': { useHubAuth: () => ({ user, sessionState, openAccount: () => { accountOpened++; } }) },
    '../lobbyActivityHistory.js': guestHistory, './lobbyActivityHistory.js': guestHistory,
    '../ClearGuestHistory': { ClearGuestHistory: 'clear-history' },
    './ShareRecordDialog': { ShareRecordDialog: 'share-dialog' }, './PracticeCalendarDialog': { PracticeCalendarDialog: 'calendar-dialog' },
    '../../functions/_lib/progress.js': { BuildProgressSummary, GetServerDate }, '../../../functions/_lib/progress.js': { BuildProgressSummary, GetServerDate },
    './HubNavigation': { useHubAuth: () => ({ user }) },
    '../i18n': { GetHubUiCopy: () => copy }, './i18n': { GetHubUiCopy: () => copy },
    '../i18n/HubLanguage': { useHubLanguage: () => ({ language: language === 'en' ? 'en' : 'zh', locale: language, t: Translate }) },
    './i18n/HubLanguage': { useHubLanguage: () => ({ language: language === 'en' ? 'en' : 'zh', locale: language, t: key => key }) },
    '../siteUrls': { siteUrls: { hub: 'https://hub.example' } },
    '../publishedGames': { FetchPublishedGames: () => { const request = Deferred(); catalogRequests.push(request); return request.promise; } },
    '../GameModuleCard': { GameModuleCard: 'game-card' },
    '../gameCatalog': { BuildHubGameCatalog },
    './gameCatalog': { BuildHubGameCatalog: () => [{ id: 'reading-training', title: 'Reading' }] },
    './PracticePlanDetails': { PracticePlanDetails: 'plan-details' }, './train/GameOverlay': { GameOverlay: 'game-overlay' },
    './practicePlans': { FetchAssignedPracticePlan: () => { const request = Deferred(); planRequests.push(request); return request.promise; } },
    fetch: (url, init) => { const request = Deferred(); csvRequests.push({ ...request, url, init }); return request.promise; },
  };
  dependencies['../useNewDay'] = await Load('useNewDay.ts', dependencies).catch(() => ({}));
  dependencies['../useGuestHistory'] = await Load('useGuestHistory.ts', dependencies).catch(() => ({}));
  dependencies['./guestProgress'] = await Load('progress/guestProgress.ts', dependencies).catch(() => ({}));
  const { ProgressDashboard } = await Load('progress/ProgressDashboard.tsx', dependencies);
  const { AssignedPracticePlan } = await Load('AssignedPracticePlan.tsx', dependencies);
  let component = ProgressDashboard;
  return {
    copy, progressRequests, csvRequests, planRequests, catalogRequests,
    UsePlan() { component = AssignedPracticePlan; },
    SetNow(time) { now = Date.parse(time); },
    Return(event, visibilityState = 'visible') {
      document.visibilityState = visibilityState;
      (event === 'pageshow' ? window : document).dispatchEvent(new Event(event));
    },
    SetUser(next) { user = next; },
    SetSession(state, nextToken) { sessionState = state; token = nextToken; },
    window, stored, AccountOpened: () => accountOpened,
    Render() {
      let tree = hooks.Render(component);
      if (component === AssignedPracticePlan && typeof tree?.type === 'function') tree = hooks.Render(tree.type);
      return tree;
    },
    Flush: () => hooks.Flush(),
  };
}

const progress = {
  playCounts: [{ count: 8 }, { count: 4 }], daysSinceStart: 29, rehabilitationDays: 7, startedOn: '2026-11-01', totalRehabilitationDays: 9, weekRehabilitationDays: 2, serverDate: '2026-11-10', timeZone: 'Asia/Taipei',
  dailyTasks: [{ id: 'complete-one', title: 'Complete one', current: 1, target: 1, completed: true }],
  achievements: [{ id: 'streak-7-days', title: 'Seven days', requiredDays: 7, achieved: true }], recentModules: [],
};
const Metrics = tree => Find(tree, node => node.props?.className === 'progress-metrics');
const Csv = tree => Find(tree, node => node.props?.['aria-labelledby'] === 'gaze-files-title');
const Retry = (tree, label) => Find(tree, node => node.type === 'button' && Text(node) === label);

function OfficialRelease(slug, { offline } = {}) {
  const origin = 'https://trainerhubgames.rainbowh9490.workers.dev';
  return { id: slug, slug, title: slug, summary: slug, trainer: 'vision', category: 'vision', developerName: 'Hub', offline,
    copy: Object.fromEntries(['en', 'zh-TW'].map(locale => [locale, { title: `${slug} ${locale}`, description: slug }])),
    release: { id: slug + '@1.0.0', version: '1.0.0', presentation: 'game', capabilities: [],
      launchUrl: `${origin}/games/${slug}/1.0.0/`, installUrl: `${origin}/games/${slug}/` } };
}
const localModule = slug => ({ runtimeId: slug, catalogId: 'motor:' + slug, trainer: 'motor', category: 'motor', purpose: 'hand',
  mediaPermission: 'none', imagePath: '/preview.webp', copy: { en: { title: slug, description: slug }, 'zh-TW': { title: slug, description: slug } } });
const Cards = tree => Elements(tree).filter(node => node.type === 'game-card');
const CardLinks = tree => Cards(tree).map(card => [card.props.game.id, Find(card, node => node.props?.href).props.href]);
const RecentNotice = tree => Find(tree, node => node.props?.className === 'catalog-load-notice');

async function RecentFixture(language, ids, modules = []) {
  const fixture = await Fixture(language, modules);
  fixture.Render(); fixture.Flush();
  fixture.progressRequests[0].resolve({ ...progress, recentModules: ids.map(moduleId => ({ moduleId })) }); await Settle();
  fixture.Render(); fixture.Flush();
  return fixture;
}

for (const language of ['en', 'zh-TW']) {
  test(`${language}: recently played keeps record order across new and older official activities`, async () => {
    const fixture = await RecentFixture(language, ['digit-search', 'drawing-defense', 'line-orientation'], [localModule('drawing-defense')]);
    const { copy } = fixture;
    assert.deepEqual(CardLinks(fixture.Render()), [['drawing-defense', '/train/?activity=drawing-defense']],
      'A known activity stays usable while the catalog loads.');
    const notice = RecentNotice(fixture.Render());
    assert.equal(notice?.props.role, 'status');
    assert.ok(Text(notice).includes(copy.progress.loadingRecent));
    fixture.catalogRequests[0].resolve([OfficialRelease('line-orientation'), OfficialRelease('unrelated'), OfficialRelease('digit-search')]);
    await Settle();
    assert.deepEqual(CardLinks(fixture.Render()), [
      ['digit-search', '/train/?activity=digit-search'],
      ['drawing-defense', '/train/?activity=drawing-defense'],
      ['line-orientation', '/train/?activity=line-orientation'],
    ]);
    assert.equal(RecentNotice(fixture.Render()), undefined);
    assert.ok(Cards(fixture.Render()).every(card => typeof card.props.onShowSource === 'function'));
  });

  test(`${language}: a failed catalog explains the missing activity and its retry restores the card`, async () => {
    const fixture = await RecentFixture(language, ['visual-perception']);
    const { copy } = fixture;
    assert.equal(fixture.catalogRequests.length, 1, 'A record without a local module still needs the catalog.');
    assert.ok(!Text(fixture.Render()).includes(copy.progress.noRecent), 'A pending card is not an empty history.');
    fixture.catalogRequests[0].reject(Error('offline')); await Settle();
    let tree = fixture.Render();
    assert.equal(Cards(tree).length, 0);
    assert.ok(Text(RecentNotice(tree)).includes(copy.progress.recentLoadError));
    let focused = 0;
    RecentNotice(tree).props.ref.current = { focus() { focused += 1; } };
    Retry(RecentNotice(tree), copy.progress.retry).props.onClick();
    fixture.Render(); fixture.Flush();
    assert.equal(focused, 1, 'Removing the retry button must not drop keyboard focus.');
    assert.equal(fixture.catalogRequests.length, 2);
    assert.ok(Text(RecentNotice(fixture.Render())).includes(copy.progress.loadingRecent));
    fixture.catalogRequests[1].resolve([OfficialRelease('visual-perception')]); await Settle();
    tree = fixture.Render();
    const gridFocus = [];
    Find(tree, node => node.props?.className === 'recent-module-grid').props.ref.current = { focus: options => gridFocus.push(options) };
    fixture.Flush();
    assert.deepEqual(gridFocus, [{ preventScroll: true }], 'A successful retry moves focus to the restored cards.');
    assert.deepEqual(CardLinks(tree), [['visual-perception', '/train/?activity=visual-perception']]);
  });

  test(`${language}: a withdrawn activity is explained and a same-name submission never replaces it`, async () => {
    const fixture = await RecentFixture(language, ['digit-search']);
    const { copy } = fixture;
    const submission = OfficialRelease('digit-search');
    fixture.catalogRequests[0]?.resolve([{ ...submission, copy: undefined, release: { ...submission.release, presentation: undefined } }]);
    await Settle();
    const tree = fixture.Render();
    assert.equal(Cards(tree).length, 0);
    assert.ok(RecentNotice(tree), 'The missing activity needs an explanation.');
    assert.ok(Text(RecentNotice(tree)).includes(copy.progress.recentUnavailable));
    assert.equal(Retry(RecentNotice(tree), copy.progress.retry), undefined);
    assert.ok(!Text(tree).includes(copy.progress.noRecent));
  });

  test(`${language}: each daily task progress bar is named by its own heading and reads its count`, async () => {
    const summary = BuildProgressSummary([
      { training_date: '2026-11-10', module_id: 'motor', game_id: 'a', created_at: '2026-11-10 01:00:00' },
    ], '2026-11-10');
    const fixture = await Fixture(language); fixture.Render(); fixture.Flush();
    fixture.progressRequests[0].resolve({ ...summary, recentModules: [] }); await Settle();
    const tree = fixture.Render();
    const bars = Elements(tree).filter(node => node.props?.role === 'progressbar');
    assert.equal(bars.length, 3);
    assert.deepEqual(bars.map(bar => Text(Find(tree, node => node.type === 'h3' && node.props.id && node.props.id === bar.props['aria-labelledby']))),
      Object.values(fixture.copy.progress.dailyTaskTitles));
    assert.deepEqual(bars.map(bar => [bar.props['aria-valuemin'], bar.props['aria-valuenow'], bar.props['aria-valuemax']]), [[0, 1, 1], [0, 1, 3], [0, 1, 2]]);
    assert.deepEqual(bars.map(bar => bar.props['aria-valuetext']), language === 'en'
      ? ['1 of 1 completed', '1 of 3 completed', '1 of 2 completed'] : ['已完成 1，目標 1', '已完成 1，目標 3', '已完成 1，目標 2']);
    assert.ok(bars.every(bar => bar.props['aria-label'] === undefined));
  });
}

test('the visible progress date matches the server calendar day in every device time zone', async context => {
  const deviceZone = process.env.TZ;
  context.after(() => { if (deviceZone === undefined) delete process.env.TZ; else process.env.TZ = deviceZone; });
  for (const zone of ['Asia/Taipei', 'America/Los_Angeles', 'Europe/London']) {
    process.env.TZ = zone;
    for (const [language, serverDate, visible] of [
      ['en', '2026-12-31', 'December 31, 2026'], ['en', '2027-01-01', 'January 1, 2027'],
      ['zh-TW', '2026-12-31', '2026年12月31日'], ['zh-TW', '2027-01-01', '2027年1月1日'],
    ]) {
      const fixture = await Fixture(language); fixture.Render(); fixture.Flush();
      fixture.progressRequests[0].resolve({ ...progress, serverDate }); await Settle();
      const time = Find(fixture.Render(), node => node.type === 'time');
      assert.equal(time.props.dateTime, serverDate);
      assert.equal(Text(time), visible, `${zone} ${language}`);
    }
  }
});

async function DayFixture(now) {
  const fixture = await Fixture('en', [], now);
  fixture.Render(); fixture.Flush();
  fixture.progressRequests[0].resolve(progress); await Settle();
  fixture.Render(); fixture.Flush();
  return fixture;
}
// serverDate is 2026-11-10 in Asia/Taipei, so the next day starts at 16:00 UTC.
const beforeMidnight = '2026-11-10T15:59:00Z', afterMidnight = '2026-11-10T16:01:00Z';

test('returning to Progress on the same day keeps the loaded data without another request', async () => {
  const fixture = await DayFixture(beforeMidnight);
  for (const event of ['visibilitychange', 'pageshow', 'visibilitychange']) { fixture.Return(event); fixture.Render(); fixture.Flush(); }
  assert.equal(fixture.progressRequests.length, 1);
});

test('returning to Progress on a later day reloads once and shows the new tasks', async () => {
  for (const event of ['visibilitychange', 'pageshow']) {
    const fixture = await DayFixture(beforeMidnight);
    fixture.SetNow(afterMidnight);
    fixture.Return('visibilitychange', 'hidden'); fixture.Render(); fixture.Flush();
    assert.equal(fixture.progressRequests.length, 1, 'Leaving the page does not reload it.');
    for (const repeated of [event, 'visibilitychange', 'pageshow']) { fixture.Return(repeated); fixture.Render(); fixture.Flush(); }
    assert.equal(fixture.progressRequests.length, 2, event);
    assert.ok(Find(fixture.Render(), node => node.type === 'time' && node.props.dateTime === '2026-11-10'), 'The confirmed day stays until the reply.');
    fixture.progressRequests[1].resolve({ ...progress, serverDate: '2026-11-11', dailyTasks: [{ ...progress.dailyTasks[0], current: 0, completed: false }] });
    await Settle();
    const tree = fixture.Render(); fixture.Flush();
    assert.equal(Find(tree, node => node.type === 'time').props.dateTime, '2026-11-11');
    assert.equal(Find(tree, node => node.props?.role === 'progressbar').props['aria-valuenow'], 0);
    fixture.Return(event); fixture.Render(); fixture.Flush();
    assert.equal(fixture.progressRequests.length, 2);
  }
});

test('a failed new-day reload keeps the confirmed day with a retry and never repeats by itself', async () => {
  const fixture = await DayFixture(afterMidnight);
  fixture.Return('visibilitychange'); fixture.Render(); fixture.Flush();
  assert.equal(fixture.progressRequests.length, 2);
  fixture.progressRequests[1].reject(Error('offline')); await Settle();
  const tree = fixture.Render(); fixture.Flush();
  assert.equal(Find(tree, node => node.type === 'time').props.dateTime, '2026-11-10');
  fixture.Return('pageshow'); fixture.Render(); fixture.Flush();
  assert.equal(fixture.progressRequests.length, 2);
  Retry(tree, fixture.copy.progress.retry).props.onClick(); fixture.Render(); fixture.Flush();
  assert.equal(fixture.progressRequests.length, 3);
});

test('a new-day reply for the previous account is discarded after switching accounts', async () => {
  const fixture = await DayFixture(afterMidnight);
  fixture.Return('visibilitychange'); fixture.Render(); fixture.Flush();
  assert.equal(fixture.progressRequests.length, 2);
  fixture.SetUser({ id: 'patient-2', role: 'patient' }); fixture.Render(); fixture.Flush();
  fixture.progressRequests[1].resolve({ ...progress, serverDate: '2026-11-11' }); await Settle();
  assert.equal(Find(fixture.Render(), node => node.type === 'time'), undefined);
  fixture.Return('visibilitychange'); fixture.Render(); fixture.Flush();
  assert.equal(fixture.progressRequests.length, 3, 'Only the new account request is pending.');
  // Both accounts can reach midnight in the same tab, so the second one also gets its reload.
  fixture.progressRequests[2].resolve(progress); await Settle(); fixture.Render(); fixture.Flush();
  fixture.Return('visibilitychange'); fixture.Render(); fixture.Flush();
  assert.equal(fixture.progressRequests.length, 4);
});

test('recently played cards pick up the offline declaration from the published catalog', async () => {
  const fixture = await Fixture('en', [localModule('drawing-defense')]);
  fixture.Render(); fixture.Flush();
  fixture.progressRequests[0].resolve({ ...progress, recentModules: [{ moduleId: 'drawing-defense' }] });
  await Settle();
  const recentCard = () => Find(fixture.Render(), node => node.type === 'game-card').props.game;
  assert.notEqual(recentCard().offline, true);
  fixture.Flush();
  fixture.catalogRequests[0].resolve([OfficialRelease('drawing-defense', { offline: true })]);
  await Settle();
  assert.equal(recentCard().offline, true);
});

for (const language of ['en', 'zh-TW']) {
  test(`${language}: an empty CSV list omits the storage and archival notice`, async () => {
    const fixture = await Fixture(language);
    fixture.Render(); fixture.Flush();
    fixture.csvRequests[0].resolve({ ok: true, json: async () => ({ records: [], cursor: null }) });
    await Settle();
    const section = Csv(fixture.Render());
    assert.ok(section, 'The CSV section remains available.');
    assert.doesNotMatch(Text(section), /No CSV files in site storage|本站儲存區目前沒有 CSV 檔案/);
  });

  test(`${language}: confirmed progress omits the server verification note and retains the date`, async () => {
    const fixture = await Fixture(language);
    fixture.Render(); fixture.Flush();
    fixture.progressRequests[0].resolve(progress);
    await Settle();
    const tree = fixture.Render();
    assert.ok(Find(tree, node => node.type === 'time' && node.props.dateTime === progress.serverDate));
    for (const tile of Elements(Metrics(tree)).filter(node => node.type === 'article')) assert.deepEqual(tile.props.children.map(child => child.type), ['strong', 'small']);
    assert.deepEqual(Elements(Metrics(tree)).filter(node => node.type === 'strong').map(Text), ['9', '2', '7', '12']);
    for (const label of language === 'en' ? ['Days with practice', 'Days this week', 'Day streak', 'Total sessions'] : ['累計練習天數', '本週練習天數', '連續天數', '累計練習次數']) assert.ok(Text(Metrics(tree)).includes(label));
    assert.doesNotMatch(Text(tree), /progress\.serverDate/);
  });

  test(`${language}: progress failure shows unavailable data and retry instead of zero results`, async () => {
    const fixture = await Fixture(language);
    let tree = fixture.Render(); fixture.Flush();
    assert.equal(Metrics(tree), undefined, 'Unresolved data shows no numbers.');
    assert.ok(Text(tree).includes(fixture.copy.progress.loading));
    fixture.progressRequests[0].reject(Error('offline')); await Settle();
    tree = fixture.Render();
    assert.equal(Metrics(tree), undefined, 'A request error is not an empty record history.');
    assert.ok(!Text(tree).includes(fixture.copy.progress.noRecords) && !Text(tree).includes(fixture.copy.progress.loading));
    assert.equal(Elements(tree).filter(node => node.props?.role === 'progressbar').length, 0, 'Unavailable tasks have no invented zero progress.');
    assert.equal(Elements(tree).filter(node => node.props?.className === 'trophy-mark').length, 0, 'Unavailable achievements are not shown as unearned.');
    const retry = Retry(tree, fixture.copy.progress.retry);
    assert.ok(retry, 'Progress errors need a working retry.');
    retry.props.onClick(); fixture.Render(); fixture.Flush();
    assert.equal(fixture.progressRequests.length, 2);
    fixture.progressRequests[1].resolve(progress); await Settle(); tree = fixture.Render();
    assert.ok(Text(Metrics(tree)).includes('12'));
    assert.equal(Elements(tree).filter(node => node.props?.role === 'progressbar').length, 1);
  });

  test(`${language}: CSV initial failure has a retry that restores the records`, async () => {
    const fixture = await Fixture(language);
    fixture.Render(); fixture.Flush();
    fixture.csvRequests[0].reject(Error('offline')); await Settle();
    let tree = fixture.Render();
    const retry = Retry(Csv(tree), fixture.copy.progress.retry);
    assert.ok(retry, 'An initial CSV failure must offer recovery on the page.');
    retry.props.onClick(); fixture.Render(); fixture.Flush();
    assert.equal(fixture.csvRequests.length, 2);
    fixture.csvRequests[1].resolve({ ok: true, json: async () => ({ records: [{ recordId: 'record-1', uploadedAt: '2026-11-10T00:00:00Z', size: 10 }], cursor: null }) });
    await Settle(); tree = fixture.Render();
    assert.equal(Elements(Csv(tree)).filter(node => node.type === 'li').length, 1);
    assert.equal(Elements(Csv(tree)).filter(node => node.props?.role === 'alert').length, 0);
  });
}

test('a failed progress refresh preserves the previous confirmed metrics and hides them after identity changes', async () => {
  const fixture = await Fixture();
  fixture.Render(); fixture.Flush();
  fixture.progressRequests[0].resolve(progress); await Settle();
  fixture.SetUser({ id: 'patient-1', role: 'patient' });
  fixture.Render(); fixture.Flush();
  assert.ok(Text(Metrics(fixture.Render())).includes('12'), 'Confirmed values stay visible during reload.');
  fixture.progressRequests[1].reject(Error('offline')); await Settle();
  let tree = fixture.Render();
  assert.ok(Text(Metrics(tree)).includes('12'), 'A transient reload failure keeps the previous confirmed values.');
  Retry(tree, fixture.copy.progress.retry).props.onClick(); fixture.Render(); fixture.Flush();
  assert.equal(fixture.progressRequests.length, 3);
  assert.ok(Text(Metrics(fixture.Render())).includes('12'));
  fixture.SetUser({ id: 'patient-2', role: 'patient' });
  tree = fixture.Render();
  assert.ok(!Text(tree).includes('12'), 'A different identity never sees previous account metrics, even before effects run.');
});

test('a CSV download error keeps the confirmed list while retrying that download', async () => {
  const fixture = await Fixture();
  fixture.Render(); fixture.Flush();
  fixture.csvRequests[0].resolve({ ok: true, json: async () => ({ records: [{ recordId: 'record-1', uploadedAt: '2026-11-10T00:00:00Z', size: 10 }], cursor: null }) });
  await Settle();
  let tree = fixture.Render();
  Find(Csv(tree), node => node.type === 'li').props.children[2].props.onClick();
  fixture.csvRequests[1].reject(Error('offline')); await Settle(); tree = fixture.Render();
  const retry = Retry(Csv(tree), fixture.copy.progress.retry);
  assert.ok(retry);
  retry.props.onClick(); fixture.Render(); fixture.Flush();
  assert.equal(fixture.csvRequests[2].url, fixture.csvRequests[1].url, 'Retry repeats the failed download, rather than reloading the list.');
  assert.equal(Elements(Csv(fixture.Render())).filter(node => node.type === 'li').length, 1, 'Confirmed rows remain visible during reload.');
  fixture.csvRequests[2].reject(Error('offline')); await Settle();
  assert.equal(Elements(Csv(fixture.Render())).filter(node => node.type === 'li').length, 1);
});

test('a failed CSV next-page request retries the same page and preserves the existing rows', async () => {
  const fixture = await Fixture();
  fixture.Render(); fixture.Flush();
  fixture.csvRequests[0].resolve({ ok: true, json: async () => ({ records: [{ recordId: 'record-1', uploadedAt: '2026-11-10T00:00:00Z', size: 10 }], cursor: 'next-page' }) });
  await Settle(); let tree = fixture.Render();
  Find(Csv(tree), node => node.type === 'button' && Text(node) === 'Load more').props.onClick();
  fixture.csvRequests[1].reject(Error('offline')); await Settle(); tree = fixture.Render();
  Retry(Csv(tree), fixture.copy.progress.retry).props.onClick(); fixture.Render(); fixture.Flush();
  assert.equal(fixture.csvRequests[2].url, '/api/oculomotor-data?cursor=next-page');
  fixture.csvRequests[2].resolve({ ok: true, json: async () => ({ records: [{ recordId: 'record-2', uploadedAt: '2026-11-10T00:00:00Z', size: 10 }], cursor: null }) });
  await Settle();
  assert.equal(Elements(Csv(fixture.Render())).filter(node => node.type === 'li').length, 2);
});

test('a successful empty progress response still displays genuine zeros and empty history', async () => {
  const fixture = await Fixture(); fixture.Render(); fixture.Flush();
  fixture.progressRequests[0].resolve({ ...progress, playCounts: [], daysSinceStart: 0, rehabilitationDays: 0, startedOn: null, dailyTasks: [], achievements: [] });
  await Settle(); const tree = fixture.Render();
  assert.equal(Elements(Metrics(tree)).filter(node => node.type === 'strong' && Text(node) === '0').length, 2);
  assert.ok(Text(Metrics(tree)).includes(fixture.copy.progress.noRecords));
  assert.equal(Text(Find(tree, node => node.props?.href === '/')), fixture.copy.progress.chooseActivity);
});

test('the patient plan renders nothing while loading and when no plan exists', async () => {
  const fixture = await Fixture(); fixture.UsePlan();
  let tree = fixture.Render(); fixture.Flush();
  assert.equal(tree, null);
  fixture.planRequests[0].resolve(null); await Settle(); tree = fixture.Render();
  assert.equal(tree, null);
});

test('a delayed assigned plan stays collapsed until requested and a failed refresh retains its details', async () => {
  const fixture = await Fixture(); fixture.UsePlan();
  fixture.Render(); fixture.Flush();
  const item = { id: 'item-1', gameId: 'reading-training', settings: null };
  fixture.planRequests[0].resolve({ id: 'plan-1', title: 'A long assigned plan title', items: [item], week: {}, titles: [] });
  await Settle(); let tree = fixture.Render();
  const disclosure = Find(tree, node => node.type === 'details');
  assert.ok(disclosure, 'List details must not push the current game results on asynchronous arrival.');
  assert.ok(!disclosure.props.open, 'The user controls expansion.');
  const overlay = Find(tree, node => typeof node.type === 'function' && node.props?.planLaunch);
  assert.equal(overlay, undefined);
  assert.ok(Text(tree).includes('A long assigned plan title'));
  Find(tree, node => node.type === 'plan-details').props.onStart(item);
  tree = fixture.Render();
  Find(tree, node => node.type === 'game-overlay').props.onSaved();
  fixture.Render(); fixture.Flush();
  fixture.planRequests[1].reject(Error('offline')); await Settle(); tree = fixture.Render();
  assert.ok(Find(tree, node => node.type === 'plan-details'));
  assert.ok(Find(tree, node => node.type === 'game-overlay'), 'A failed progress refresh keeps the current game result mounted.');
  const alert = Find(tree, node => node.props?.role === 'alert');
  assert.ok(alert);
  assert.equal(Elements(Find(tree, node => node.type === 'details')).includes(alert), false,
    'A failed refresh must be visible outside the collapsed list.');
  assert.ok(Elements(alert).includes(Retry(tree, fixture.copy.practicePlans.retry)),
    'The visible alert must contain its retry control.');
  Retry(tree, fixture.copy.practicePlans.retry).props.onClick(); fixture.Render(); fixture.Flush();
  assert.equal(fixture.planRequests.length, 3);
});

test('an assigned list refresh announces loading outside its collapsed details without interactive summary controls', async () => {
  const fixture = await Fixture(); fixture.UsePlan();
  fixture.Render(); fixture.Flush();
  const item = { id: 'item-1', gameId: 'reading-training', settings: null };
  fixture.planRequests[0].resolve({ id: 'plan-1', title: 'Assigned activities', items: [item], week: {}, titles: [] });
  await Settle(); let tree = fixture.Render();
  Find(tree, node => node.type === 'plan-details').props.onStart(item);
  tree = fixture.Render(); Find(tree, node => node.type === 'game-overlay').props.onSaved();
  fixture.Render(); fixture.Flush(); tree = fixture.Render();
  const details = Find(tree, node => node.type === 'details');
  const status = Find(tree, node => node.props?.role === 'status');
  assert.ok(status);
  assert.ok(!details.props.open);
  assert.equal(Elements(details).includes(status), false, 'A pending refresh must be visible while the list is collapsed.');
  assert.ok(Text(status).includes(fixture.copy.practicePlans.loading));
  const summary = Find(details, node => node.type === 'summary');
  assert.equal(Elements(summary).some(node => ['button', 'a', 'input', 'select'].includes(node.type)), false);
});

test('a failed assigned-list lookup stays in the same row and retries without guessing that no plan exists', async () => {
  const fixture = await Fixture(); fixture.UsePlan();
  fixture.Render(); fixture.Flush();
  fixture.planRequests[0].reject(Error('offline')); await Settle();
  let tree = fixture.Render();
  assert.ok(Find(tree, node => String(node.props?.className ?? '').includes('assigned-practice-plan-row')));
  assert.ok(Text(Find(tree, node => node.props?.role === 'alert')).includes(fixture.copy.practicePlans.loadError));
  Retry(tree, fixture.copy.practicePlans.retry).props.onClick(); fixture.Render(); fixture.Flush();
  assert.equal(fixture.planRequests.length, 2);
  fixture.planRequests[1].resolve(null); await Settle(); tree = fixture.Render();
  assert.equal(tree, null);
});

const Play = (gameId, playedAt) => ({ gameId, playedAt });
async function GuestFixture(language, entries, now) {
  const fixture = await Fixture(language, [], now);
  fixture.SetUser(null);
  if (entries !== undefined) fixture.stored.set(guestHistory.guestLobbyHistoryKey, typeof entries === 'string' ? entries : JSON.stringify(entries));
  fixture.Render(); fixture.Flush();
  return fixture;
}
const Values = tree => Elements(Metrics(tree)).filter(node => node.type === 'strong').map(Text);

test('UX-887 guests see the totals of this browser and nothing that belongs to an account', async () => {
  for (const language of ['en', 'zh-TW']) {
    // 2026-11-10 in Taipei. The second entry is 23:30 on the 9th there, although the UTC date is also the 9th.
    const fixture = await GuestFixture(language, [
      Play('a', '2026-11-10T03:00:00Z'), Play('b', '2026-11-09T15:30:00Z'), Play('withdrawn-game', '2026-11-08 02:00:00'),
    ]);
    const { copy } = fixture;
    let tree = fixture.Render();
    assert.deepEqual(Values(tree), ['3', '2', '3', '3'], 'Sunday the 8th belongs to the week before.');
    assert.deepEqual(Elements(Metrics(tree)).filter(node => node.type === 'small').map(Text), [copy.progress.practiceDays, copy.progress.weekDays, copy.progress.dayStreak, copy.progress.guestSessions]);
    assert.deepEqual(Elements(tree).filter(node => node.props?.role === 'progressbar').map(bar => bar.props['aria-valuenow']), [1, 1, 1]);
    for (const text of ['guestTitle', 'guestBody', 'guestSignIn']) assert.ok(Text(tree).includes(copy.progress[text]), text);
    for (const id of ['recent-modules-title', 'achievement-title', 'gaze-files-title']) {
      assert.equal(Find(tree, node => node.props?.['aria-labelledby'] === id), undefined, id);
    }
    assert.equal(fixture.progressRequests.length + fixture.csvRequests.length + fixture.catalogRequests.length, 0, 'The browser list is never sent.');
    assert.equal(Find(tree, node => node.type === 'clear-history').props.hasHistory, true);
    Retry(tree, copy.progress.signInAction).props.onClick();
    assert.equal(fixture.AccountOpened(), 1);

    guestHistory.PublishLobbyActivity(fixture.window, 'a', '2026-11-10T03:30:00Z', true);
    assert.deepEqual(Values(fixture.Render()), ['3', '2', '3', '4'], 'An open page follows a new practice.');
    guestHistory.ClearGuestLobbyHistory(fixture.window);
    tree = fixture.Render();
    assert.deepEqual(Values(tree), ['0', '0', '0', '0']);
    assert.ok(Text(tree).includes(copy.progress.noRecords) && Text(tree).includes(copy.progress.chooseActivity));
    assert.equal(Find(tree, node => node.type === 'clear-history').props.hasHistory, false);
  }
});

test('guest totals stay honest at the 200-entry limit and when the list cannot be read', async () => {
  const now = Date.parse('2026-11-10T04:00:00Z'), day = 86_400_000;
  const List = (count, spacing) => Array.from({ length: count }, (_, i) => Play('a', new Date(now - i * spacing).toISOString()));
  assert.deepEqual(Values((await GuestFixture('en', List(199, day))).Render()), ['199', '2', '199', '199']);
  assert.deepEqual(Values((await GuestFixture('en', List(200, day))).Render()), ['200+', '2', '200+', '200+'], 'The streak may be longer than the list.');
  const broken = List(200, day / 10).map((play, i) => i < 100 ? play : Play('a', new Date(Date.parse(play.playedAt) - 5 * day).toISOString()));
  const [, , streak, sessions] = Values((await GuestFixture('en', broken)).Render());
  assert.match(streak, /^\d+$/, 'A gap inside the list proves where the streak began.');
  assert.equal(sessions, '200+');
  for (const unreadable of ['{broken', '{}']) {
    const fixture = await GuestFixture('en', unreadable), tree = fixture.Render();
    assert.deepEqual(Values(tree), Array(4).fill(fixture.copy.progress.unavailableValue));
    assert.ok(Text(tree).includes(fixture.copy.progress.guestUnreadable) && !Text(tree).includes(fixture.copy.progress.noRecords));
    assert.equal(Elements(tree).filter(node => node.props?.role === 'progressbar').length, 0);
  }
});

test('a full guest list that covers only this week marks the week count as incomplete', async () => {
  const list = Array.from({ length: 200 }, (_, i) => Play('a', new Date(Date.parse('2026-11-10T03:00:00Z') - i * 60_000).toISOString()));
  assert.deepEqual(Values((await GuestFixture('en', list)).Render()).slice(0, 2), ['1+', '1+']);
});

test('UX-942 a broken streak is not the first or a large number', async () => {
  const fixture = await Fixture('en'); fixture.Render(); fixture.Flush();
  fixture.progressRequests[0].resolve({ ...progress, rehabilitationDays: 0 }); await Settle();
  const tiles = Elements(Metrics(fixture.Render())).filter(node => node.type === 'article');
  assert.deepEqual(tiles.map(tile => tile.props['data-quiet']), [undefined, undefined, true, undefined]);
  assert.equal(Text(tiles[2].props.children[0]), '0');
  const css = await readFile(new URL('globals.css', appRoot), 'utf8');
  assert.match(css, /\.progress-metrics article\[data-quiet\] strong\s*\{[^}]*font-size: var\(--type-body\)/);
});

test('an open guest page starts the new day without another reload', async () => {
  const fixture = await GuestFixture('en', [Play('a', '2026-11-10T03:00:00Z')], beforeMidnight);
  fixture.Render(); fixture.Flush();
  assert.equal(Find(fixture.Render(), node => node.props?.role === 'progressbar').props['aria-valuenow'], 1);
  fixture.SetNow(afterMidnight);
  fixture.Return('visibilitychange');
  assert.equal(Find(fixture.Render(), node => node.props?.role === 'progressbar').props['aria-valuenow'], 0);
});

test('UX-888 Progress never shows guest totals while the session is unknown, and offers a retry when it cannot be read', async () => {
  const fixture = await GuestFixture('en', [Play('a', '2026-11-10T03:00:00Z')]);
  const { copy } = fixture;
  fixture.SetSession('checking');
  let tree = fixture.Render();
  assert.equal(Metrics(tree), undefined);
  assert.ok(Text(tree).includes(copy.progress.loading) && !Text(tree).includes(copy.progress.guestTitle));
  for (const [state, token] of [['known', 'stored-token'], ['failed', 'stored-token'], ['failed', undefined]]) {
    fixture.SetSession(state, token);
    tree = fixture.Render();
    assert.equal(Metrics(tree), undefined);
    assert.ok(Text(tree).includes(copy.progress.loadError) && !Text(tree).includes(copy.progress.guestTitle), `${state} ${token}`);
  }
  let checks = 0, focused = 0;
  fixture.window.addEventListener('auth-changed', () => checks++);
  Find(tree, node => node.props?.className === 'progress-state').props.ref.current = { focus() { focused++; } };
  Retry(tree, copy.progress.retry).props.onClick();
  assert.deepEqual([checks, focused], [1, 1]);
});

const Tools = fixture => {
  const tree = fixture.Render(), { shareOpen, calendarOpen } = fixture.copy.practiceTools;
  return {
    tree, share: Retry(tree, shareOpen), calendar: Retry(tree, calendarOpen),
    shareDialog: Find(tree, node => node.type === 'share-dialog').props,
    calendarDialog: Find(tree, node => node.type === 'calendar-dialog').props,
  };
};
const Shown = fixture => { const tools = Tools(fixture); return [tools.share, tools.calendar].map(Boolean); };

test('UX-898 Progress offers sharing and a calendar time only in the states that can use them', async () => {
  const member = await Fixture('en');
  assert.deepEqual(Shown(member), [false, false], 'Loading offers neither.');
  member.Flush();
  member.progressRequests[0].resolve({ ...progress, totalRehabilitationDays: 9, playCounts: [{ gameId: 'a', count: 8, lastPlayedAt: '2026-11-10T01:00:00Z' }] });
  await Settle();
  assert.deepEqual(Shown(member), [true, true]);
  const { scope, practiceDays, streak, sessions, startedOn } = Tools(member).shareDialog.record;
  assert.deepEqual({ scope, practiceDays, streak, sessions, startedOn }, { scope: 'account', practiceDays: 9, streak: 7, sessions: 8, startedOn: '2026-11-01' });

  const empty = await Fixture('en');
  empty.Render(); empty.Flush();
  empty.progressRequests[0].resolve({ ...progress, playCounts: [], recentModules: [] }); await Settle();
  assert.deepEqual(Shown(empty), [false, true], 'Nothing to share yet.');

  const failed = await Fixture('en');
  failed.Render(); failed.Flush();
  failed.progressRequests[0].reject(new Error('offline')); await Settle();
  assert.deepEqual(Shown(failed), [false, false]);

  assert.deepEqual(Shown(await GuestFixture('en', [])), [false, true]);
  assert.deepEqual(Shown(await GuestFixture('en', '{broken')), [false, true]);
  const guest = await GuestFixture('en', [Play('a', '2026-11-10T03:00:00Z')]);
  assert.deepEqual(Shown(guest), [true, true]);
  assert.equal(Tools(guest).shareDialog.record.scope, 'browser');
  guest.SetSession('failed');
  assert.deepEqual(Shown(guest), [false, false]);
  const full = await GuestFixture('en', Array.from({ length: 200 }, (_, i) => Play('a', new Date(Date.parse('2026-11-10T03:00:00Z') - i * 43_200_000).toISOString())));
  const { record } = Tools(full).shareDialog;
  assert.deepEqual([record.scope, record.sessions], ['full-browser', '200+']);
  assert.match(record.practiceDays, /^\d+\+$/);
});

test('a share window closes when its list is cleared or the account changes', async () => {
  const guest = await GuestFixture('en', [Play('a', '2026-11-10T03:00:00Z')]);
  Tools(guest).share.props.onClick();
  assert.equal(Tools(guest).shareDialog.open, true);
  guestHistory.ClearGuestLobbyHistory(guest.window);
  assert.equal(Tools(guest).shareDialog.open, false);
  guest.Flush();
  guestHistory.PublishLobbyActivity(guest.window, 'a', '2026-11-10T03:30:00Z', true);
  assert.equal(Tools(guest).shareDialog.open, false, 'A new practice does not open it again.');
  let focused = 0;
  Find(guest.Render(), node => node.props?.className === 'progress-state').props.ref.current = { focus() { focused++; } };
  Tools(guest).shareDialog.onFocusLost();
  assert.equal(focused, 1);

  Tools(guest).calendar.props.onClick();
  assert.equal(Tools(guest).calendarDialog.open, true);
  guest.SetUser({ id: 'patient-2', role: 'patient' });
  assert.equal(Tools(guest).calendarDialog.open, false);
});

test('a late close event from one window leaves the other window open', async () => {
  const guest = await GuestFixture('en', [Play('a', '2026-11-10T03:00:00Z')]);
  Tools(guest).share.props.onClick();
  const late = Tools(guest).shareDialog;
  late.onClose();
  Tools(guest).calendar.props.onClick();
  assert.equal(Tools(guest).calendarDialog.open, true);
  late.onClose();
  assert.equal(Tools(guest).calendarDialog.open, true);
  Tools(guest).calendarDialog.onClose();
  assert.equal(Tools(guest).calendarDialog.open, false);
});

async function Dialog(file, name, language, { props = {}, navigator = {}, published = [], modules = [] } = {}) {
  const dictionary = await Load(`i18n/${language}.ts`, {});
  const copy = (dictionary.en ?? dictionary.zhTW).hubUi;
  const hooks = Hooks(), catalog = [], files = [], focused = [];
  let uuid = 0;
  const dependencies = {
    react: hooks.react, 'react/jsx-runtime': { jsx: Jsx, jsxs: Jsx, Fragment: 'fragment' },
    '../i18n': { GetHubUiCopy: () => copy }, '../i18n/HubLanguage': { useHubLanguage: () => ({ language: language === 'en' ? 'en' : 'zh', locale: language }) },
    '../siteUrls': { siteUrls: { hub: 'https://hub.example' } }, './PracticeDialog': { PracticeDialog: 'practice-dialog' },
    '@rehab-trainer/hub-modules/catalog': { trainingCatalog: modules },
    '../publishedGames': { FetchPublishedGames: () => { const request = Deferred(); catalog.push(request); return request.promise; } },
    '../gameCatalog': { BuildHubGameCatalog: (local, releases, locale) => [...local.map(item => ({ id: item.runtimeId, title: item.copy[locale].title })), ...releases.map(item => ({ id: item.slug, title: item.copy[locale].title }))] },
    '../lobbyActivityHistory.js': guestHistory, '../../functions/_lib/progress.js': { BuildProgressSummary, GetServerDate },
    window: { setTimeout() {} },
    document: { getElementById: id => ({ focus: () => focused.push(id) }), body: { append() {} },
      createElement: () => ({ click() { files.push({ name: this.download, text: this.href }); }, remove() {} }) },
    device: [navigator, class extends URL { static createObjectURL(blob) { return blob.parts.join(''); } static revokeObjectURL() {} },
      class { constructor(parts, { type }) { this.parts = [...parts]; files.type = type; } }, { randomUUID: () => 'id-' + ++uuid }],
  };
  dependencies['../shareText'] = await Load('shareText.ts', dependencies);
  dependencies['../openExternally'] = await Load('openExternally.ts', dependencies);
  dependencies['./practiceRecord'] = await Load('progress/practiceRecord.ts', dependencies);
  dependencies['./practiceCalendar'] = await Load('progress/practiceCalendar.ts', dependencies);
  const component = (await Load(file, dependencies))[name];
  const Render = () => hooks.Render(component, { open: true, onClose() {}, onFocusLost() {}, ...props });
  Render(); hooks.Flush();
  if (published) { catalog[0]?.resolve(published); await Settle(); }
  const Reopen = () => { for (const open of [false, true]) { hooks.Render(component, { open, onClose() {}, onFocusLost() {}, ...props }); hooks.Flush(); } };
  return { copy: copy.practiceTools, Render, Reopen, Flush: () => hooks.Flush(), catalog, files, focused, Notice: role => Elements(Render()).filter(node => node.props?.role === role).map(Text).join('') };
}
const sharedRecord = { scope: 'browser', startedOn: '2026-11-09', serverDate: '2026-11-10', timeZone: 'Asia/Taipei', practiceDays: 2, streak: 2, sessions: 3,
  playCounts: [{ gameId: 'digit-search', count: 2, lastPlayedAt: '2026-11-10T01:00:00Z' }, { gameId: 'drawing-defense', count: 1, lastPlayedAt: '2026-11-09T01:00:00Z' }] };
const ShareDialog = (language, options) => Dialog('progress/ShareRecordDialog.tsx', 'ShareRecordDialog', language,
  { props: { record: sharedRecord }, modules: [localModule('drawing-defense')], published: [OfficialRelease('digit-search')], ...options });
const Preview = tree => Text(Find(tree, node => node.props?.className === 'practice-record-text'));

test('the shared, copied and previewed text are the same, and sharing starts inside the press', async () => {
  for (const language of ['en', 'zh-TW']) {
    const sent = [], copied = [];
    const fixture = await ShareDialog(language, { navigator: {
      canShare: () => true, share: data => { sent.push(data); return Promise.resolve(); }, clipboard: { writeText: async text => { copied.push(text); } },
    } });
    const tree = fixture.Render(), text = Preview(tree);
    assert.ok(text.includes('digit-search ' + language) && text.includes('https://hub.example/'));
    Retry(tree, fixture.copy.shareSend).props.onClick();
    assert.deepEqual(sent, [{ text }], 'Nothing is awaited first, and only text is passed.');
    await Settle();
    assert.equal(fixture.Notice('status') + fixture.Notice('alert'), '', 'A finished share does not prove delivery.');
    Retry(tree, fixture.copy.shareCopy).props.onClick(); await Settle();
    assert.deepEqual(copied, [text]);
    assert.equal(fixture.Notice('status'), fixture.copy.shareCopied);
  }
});

test('a cancelled share says nothing, a failed one points to Copy, and no share support leaves only Copy', async () => {
  for (const [name, message] of [['AbortError', ''], ['InvalidStateError', ''], ['NotAllowedError', 'shareFailed'], ['DataError', 'shareFailed']]) {
    const fixture = await ShareDialog('en', { navigator: { canShare: () => true, share: () => Promise.reject(Object.assign(new Error(), { name })) } });
    Retry(fixture.Render(), fixture.copy.shareSend).props.onClick(); await Settle();
    assert.equal(fixture.Notice('alert'), fixture.copy[message] ?? '', name);
  }
  for (const navigator of [{}, { share() {} }, { share() {}, canShare: () => false }]) {
    const fixture = await ShareDialog('en', { navigator });
    assert.equal(Retry(fixture.Render(), fixture.copy.shareSend), undefined);
    Retry(fixture.Render(), fixture.copy.shareCopy).props.onClick(); await Settle();
    assert.equal(fixture.Notice('alert'), fixture.copy.shareCopyFailed, 'A missing clipboard is explained too.');
  }
});

test('the share window waits for activity names, and offers a retry when some cannot be loaded', async () => {
  const fixture = await ShareDialog('en', { published: null });
  assert.equal(fixture.Notice('status'), fixture.copy.shareLoading);
  assert.equal(Preview(fixture.Render()), '');
  assert.equal(Elements(fixture.Render()).filter(node => node.type === 'button').length, 0);
  fixture.catalog[0].reject(new Error('offline')); await Settle();
  assert.equal(fixture.Notice('alert'), fixture.copy.shareNamesFailed);
  assert.match(Preview(fixture.Render()), /drawing-defense: 1 session.*\nActivities without an available name: 2 sessions/);
  Retry(fixture.Render(), fixture.copy.retry).props.onClick();
  assert.equal(fixture.focused.length, 1, 'The button goes away, so focus moves to the heading.');
  fixture.Render(); fixture.Flush();
  assert.equal(fixture.Notice('status'), fixture.copy.shareLoading);
  fixture.catalog[1].resolve([OfficialRelease('digit-search')]); await Settle();
  assert.equal(fixture.Notice('alert'), '');
  assert.match(Preview(fixture.Render()), /digit-search en: 2 sessions/);
});

const CalendarDialog = (language, options) => Dialog('progress/PracticeCalendarDialog.tsx', 'PracticeCalendarDialog', language, options);
test('UX-899 the calendar form starts empty, names what is missing and then makes a new file', async () => {
  for (const language of ['en', 'zh-TW']) {
    const fixture = await CalendarDialog(language), { copy } = fixture;
    const Boxes = () => Elements(fixture.Render()).filter(node => node.props?.type === 'checkbox');
    const Time = () => Find(fixture.Render(), node => node.props?.type === 'time');
    const Submit = () => Find(fixture.Render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} });
    const Described = node => (node.props['aria-describedby'] ?? '').split(' ').filter(Boolean)
      .map(id => Text(Find(fixture.Render(), item => item.props?.id === id))).join('');
    const Days = () => Find(fixture.Render(), node => node.type === 'fieldset');
    assert.deepEqual(Boxes().map(box => box.props['aria-label']), ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].map(day => copy.weekdayNames[day]));
    assert.ok(Boxes().every(box => !box.props.checked) && Time().props.value === '');
    const focus = [];
    Boxes()[0].props.ref.current = { focus: () => focus.push('day') };
    Time().props.ref.current = { focus: () => focus.push('time') };
    Submit();
    assert.deepEqual([Described(Days()), Described(Time()), Time().props['aria-invalid']], [copy.calendarNoDay, copy.calendarNoTime, true]);
    Boxes()[2].props.onChange();
    assert.equal(Described(Days()), '', 'A message goes away once its field is filled.');
    Submit();
    assert.deepEqual([focus, fixture.files.length], [['day', 'time'], 0]);
    Time().props.onChange({ target: { value: '19:05' } });
    Submit(); Submit();
    assert.equal(fixture.Notice('status'), copy.calendarDone);
    assert.deepEqual([fixture.files.length, fixture.files[0].name, fixture.files.type], [2, 'practice-time.ics', 'text/calendar;charset=utf-8']);
    const [first, second] = fixture.files.map(file => file.text.replaceAll('\r\n ', ''));
    assert.match(first, /RRULE:FREQ=WEEKLY;BYDAY=WE\r\n/);
    assert.ok(first.includes('SUMMARY:' + copy.calendarEventTitle) && first.includes('DURATION:PT30M') && first.includes('https://hub.example/'));
    assert.notEqual(first.match(/UID:.*/)[0], second.match(/UID:.*/)[0], 'A second file must not replace the first event.');
  }
});

test('the calendar form takes an optional routine, says where it goes and forgets it', async () => {
  for (const language of ['en', 'zh-TW']) {
    const fixture = await CalendarDialog(language), { copy } = fixture;
    const Field = type => Find(fixture.Render(), node => node.props?.type === type);
    const Cue = () => Find(fixture.Render(), node => node.props?.id === 'practice-cue-input');
    assert.deepEqual([Cue().props.type, Cue().props.value, Cue().props.maxLength], ['text', '', 60]);
    assert.equal(Text(Find(fixture.Render(), node => node.props?.htmlFor === 'practice-cue-input')), copy.calendarCue);
    assert.equal(Text(Find(fixture.Render(), node => node.props?.id === Cue().props['aria-describedby'])), copy.calendarCueNote);
    Field('checkbox').props.onChange();
    Field('time').props.onChange({ target: { value: '19:05' } });
    Cue().props.onChange({ target: { value: 'breakfast' } });
    Find(fixture.Render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} });
    assert.ok(fixture.files[0].text.replaceAll('\r\n ', '').includes('DESCRIPTION:' + copy.calendarCueLine + 'breakfast\\n'));
    fixture.Reopen();
    assert.equal(Cue().props.value, '');
  }
});

test('a calendar result stays in the scrolling text, comes into view, and goes away when a choice changes', async () => {
  const fixture = await CalendarDialog('en'), { copy } = fixture;
  const Field = type => Find(fixture.Render(), node => node.props?.type === type);
  const Submit = () => Find(fixture.Render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  const Result = () => Find(fixture.Render(), node => node.props?.className === 'practice-dialog-result');
  Field('checkbox').props.onChange();
  Field('time').props.onChange({ target: { value: '19:05' } });
  let shown = 0;
  Result().props.ref.current = { scrollIntoView: options => { assert.deepEqual(options, { block: 'nearest' }); shown++; } };
  for (const changeField of [() => Field('time').props.onChange({ target: { value: '08:00' } }), () => Elements(fixture.Render()).filter(node => node.props?.type === 'checkbox')[1].props.onChange()]) {
    Submit(); fixture.Render(); fixture.Flush();
    assert.equal(Text(Result()).trim(), copy.calendarDone);
    changeField(); fixture.Render(); fixture.Flush();
    assert.equal(fixture.Notice('status') + fixture.Notice('alert'), '', 'The old file does not hold the new choice.');
  }
  assert.equal(shown, 2);
  const actions = Find(fixture.Render(), node => node.props?.className === 'practice-dialog-actions');
  assert.equal(Elements(actions).filter(node => node.props?.role).length, 0, 'The fixed row holds only the button.');
});

test('the calendar window explains the iPhone Home Screen case instead of showing the form', async () => {
  const fixture = await CalendarDialog('en', { navigator: { standalone: true } });
  assert.ok(Text(fixture.Render()).includes(fixture.copy.calendarHomeScreen));
  assert.equal(Find(fixture.Render(), node => node.type === 'form'), undefined);
});

test('a closed practice window hands focus on when the button that opened it is gone', async () => {
  const body = {}, heading = {}, opener = {};
  const page = { body, activeElement: body };
  const { PracticeDialog } = await Load('progress/PracticeDialog.tsx', {
    react: Hooks().react, 'react/jsx-runtime': { jsx: Jsx, jsxs: Jsx }, document: page,
    '../i18n': { GetHubUiCopy: () => ({ practiceTools: {} }) }, '../i18n/HubLanguage': { useHubLanguage: () => ({ language: 'en' }) },
    '@rehab-trainer/ui/hooks/useBottomSheet': { useBottomSheet: () => ({ dialogRef: {} }) },
  });
  let lost = 0;
  const { onClose } = PracticeDialog({ open: false, onClose() {}, onFocusLost() { lost++; }, title: '', titleId: 'title' }).props;
  const Close = (activeElement, open = false) => {
    lost = 0;
    page.activeElement = activeElement;
    onClose({ currentTarget: { open, contains: element => element === heading } });
    return lost;
  };
  // The browser still reports the hidden heading as focused when the close event runs.
  assert.deepEqual([Close(heading), Close(body), Close(null)], [1, 1, 1]);
  assert.equal(Close(opener), 0, 'The browser has already returned focus.');
  assert.equal(Close(heading, true), 0, 'A layout change closes and opens the window again.');
});

test('a practice window keeps its title beside the close button, above the scrolling text', async () => {
  const focused = [];
  const dialogRef = { current: { querySelector: selector => ({ focus: () => focused.push(selector) }) } };
  let isMobile = true;
  const { PracticeDialog } = await Load('progress/PracticeDialog.tsx', {
    react: Hooks().react, 'react/jsx-runtime': { jsx: Jsx, jsxs: Jsx }, document: {},
    '../i18n': { GetHubUiCopy: () => ({ practiceTools: {} }) }, '../i18n/HubLanguage': { useHubLanguage: () => ({ language: 'en' }) },
    '@rehab-trainer/ui/hooks/useBottomSheet': { useBottomSheet: () => ({ dialogRef, isMobile }) },
  });
  const Window = () => PracticeDialog({ open: false, onClose() {}, onFocusLost() {}, title: 'Record', titleId: 'title' });
  const Part = name => Find(Window(), node => String(node.props?.className ?? '').split(' ').includes(name));
  const Title = tree => Find(tree, node => node.type === 'h2');
  assert.equal(Text(Title(Part('activity-source-controls'))), 'Record');
  assert.equal(Title(Part('activity-source-content')), undefined);
  // The title sits after the handle, so Tab from it has to reach the first control of the window.
  for (isMobile of [true, false]) Title(Window()).props.onKeyDown({ key: 'Tab', preventDefault() {} });
  assert.deepEqual(focused, ['.activity-source-handle', '.activity-source-close']);
});

const Primary = tree => Elements(tree).filter(node => String(node.props?.className ?? '').includes('admin-button-primary'));
const HomeLinks = tree => Elements(tree).filter(node => node.props?.href === '/');
const Row = tree => Find(tree, node => node.props?.className === 'progress-actions');

test('UX-901 guests read the totals, the next step and the daily tasks before the explanation', async () => {
  for (const language of ['en', 'zh-TW']) {
    for (const entries of [[Play('a', '2026-11-10T03:00:00Z')], []]) {
      const fixture = await GuestFixture(language, entries);
      const { copy } = fixture, tree = fixture.Render(), nodes = Elements(tree);
      const At = (name, predicate) => { const index = nodes.findIndex(predicate); assert.notEqual(index, -1, name); return index; };
      const order = [
        At('title', node => node.props?.id === 'guest-progress-title'),
        At('totals', node => node.props?.className === 'progress-metrics'),
        At('actions', node => node.props?.className === 'progress-actions'),
        At('daily tasks', node => node.props?.['aria-labelledby'] === 'daily-title'),
        At('explanation', node => node.type === 'p' && Text(node) === copy.progress.guestBody),
        At('sign-in note', node => node.type === 'p' && Text(node) === copy.progress.guestSignIn),
        At('sign-in button', node => node.type === 'button' && Text(node) === copy.progress.signInAction),
        At('clear', node => node.type === 'clear-history'),
      ];
      assert.deepEqual(order, [...order].sort((a, b) => a - b));
      // One primary button leads back to the activities, and nothing else on the page repeats it.
      assert.deepEqual(Primary(tree).map(node => [node.props.href, Text(node)]), [['/', copy.progress.chooseActivity]]);
      assert.equal(Elements(Row(tree))[1], Primary(tree)[0], 'It comes first in the row.');
      assert.equal(HomeLinks(tree).length, 1);
    }
  }

  // Members get the same row, and it is absent while loading or after a failure.
  const member = await Fixture('en');
  assert.equal(Row(member.Render()), undefined, 'Loading');
  member.Flush();
  member.progressRequests[0].resolve(progress); await Settle();
  assert.equal(Primary(Row(member.Render())).length, 1);

  const guest = await GuestFixture('en', []);
  guest.SetSession('checking');
  assert.equal(Row(guest.Render()), undefined);
  guest.SetSession('failed');
  assert.equal(Row(guest.Render()), undefined);
});
