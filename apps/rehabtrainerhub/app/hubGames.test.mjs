import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import { MergeHubGames } from './hubGames.js';
import { IsGameTagPair } from '../games/gameTags.js';
import digitSearch from '../games/digit-search/public/game.json' with { type: 'json' };

async function ImportHubModule(path, overrides = {}) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const registry = JSON.parse(await readFile(new URL('../../../packages/ui/src/officialGameReleases.json', import.meta.url), 'utf8'));
  const dependencies = {
    '@rehab-trainer/hub-modules/catalog': {
      BuildTrainingGameInstallHref: module => `/games/${module.runtimeId}/`,
      BuildTrainingModuleImageSrc: module => `https://trainerhub.cc${module.imagePath}`,
      GetTrainingModuleCopy: (module, locale) => module.copy[locale],
      GetTrainingModuleCategoryLabel: module => module.category,
      GetTrainingModuleSubcategoryLabel: module => module.purpose,
      GetPublishedGameCategoryLabel: category => category,
      GetPublishedGameSubcategoryLabel: category => category,
      GetTrainingModuleTheme: input => ({ id: typeof input === 'string' ? input : input.purpose }),
      GetTrainingThemeId: value => ['upper-limb', 'higher-cognition', 'vision'].includes(value) ? value : null,
      IsTrainerCategoryId: value => ['motor', 'brain', 'vision'].includes(value),
    },
    '@rehab-trainer/ui/trustedRunner.json': JSON.parse(await readFile(new URL('../../../packages/ui/src/trustedRunner.json', import.meta.url))),
    './hubGames.js': { MergeHubGames }, './hubBrand': { hubName: 'Hub', hubLocalName: 'Hub' },
    '@rehab-trainer/ui/officialGameReleases.json': registry,
    '../games/gameTags.js': { IsGameTagPair },
    ...overrides,
  };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
  }).outputText)(name => { assert.ok(name in dependencies, name); return dependencies[name]; }, module, module.exports);
  return module.exports;
}

function CurrentGame(slug = 'drawing-defense', version = '2.0.3') {
  const base = `https://trainerhubgames.rainbowh9490.workers.dev/games/${slug}/`;
  return { id: slug, slug, title: 'Reviewed drawing', summary: 'Upper-limb practice.',
    trainer: 'motor', category: 'upper-limb', developerName: 'Studio', copy: {
      'zh-TW': { title: '畫畫塔防', description: '上肢動作練習。' },
      en: { title: 'Reviewed drawing', description: 'Upper-limb practice.' },
    }, previewUrl: `${base}${version}/package/preview.webp`,
    release: { id: `${slug}@${version}`, version, presentation: 'game', contentSha256: 'a'.repeat(64),
      capabilities: ['pointer'], launchUrl: `${base}${version}/`, installUrl: base } };
}

test('reviewed game metadata updates its card and filters while preserving the R2 session launch', async () => {
  const { BuildHubGameCatalog } = await ImportHubModule('./gameCatalog.ts');
  const module = { runtimeId: 'drawing-defense', trainer: 'brain', category: 'brain', purpose: 'higher-cognition',
    imagePath: '/old-preview.webp', copy: { en: { title: 'Old title', description: 'Old summary' } } };
  const [game] = BuildHubGameCatalog([module], [CurrentGame()], 'en');
  assert.equal(game.purpose, 'upper-limb');
  assert.equal(game.imageSrc, CurrentGame().previewUrl);
  assert.equal(game.title, 'Reviewed drawing');
  assert.equal(game.version, '2.0.3');
  assert.equal(game.launch.contract, 'catalog-v1');
  assert.equal(game.launch.module.runtimeId, 'drawing-defense');
  assert.equal(game.launch.module.purpose, 'upper-limb');
});

test('published catalog accepts game-owned metadata and rejects previews outside that version', async context => {
  const { FetchPublishedGames } = await ImportHubModule('./publishedGames.ts');
  let games = [CurrentGame()];
  context.mock.method(globalThis, 'fetch', async () => Response.json({ games }));
  assert.equal((await FetchPublishedGames()).length, 1);
  for (const previewUrl of ['https://evil.example/preview.webp',
    'https://trainerhubgames.rainbowh9490.workers.dev/games/drawing-defense/1.0.0/package/preview.webp',
    'https://trainerhubgames.rainbowh9490.workers.dev/games/other-game/2.0.3/package/preview.webp']) {
    games = [{ ...CurrentGame(), previewUrl }];
    assert.equal((await FetchPublishedGames()).length, 0);
  }
});

test('only the approved current release can declare offline play for a Hub card', async context => {
  const { BuildHubGameCatalog } = await ImportHubModule('./gameCatalog.ts');
  const { FetchPublishedGames } = await ImportHubModule('./publishedGames.ts');
  const release = CurrentGame();
  const module = { runtimeId: release.slug, copy: release.copy, purpose: release.category };
  context.mock.method(globalThis, 'fetch', async () => Response.json({ games: [release] }));
  for (const modules of [[], [module]]) {
    delete release.offline;
    assert.notEqual(BuildHubGameCatalog(modules, await FetchPublishedGames(), 'en')[0].offline, true);
    release.offline = true;
    assert.equal(BuildHubGameCatalog(modules, await FetchPublishedGames(), 'en')[0].offline, true);
  }
  release.offline = 'true';
  assert.deepEqual(await FetchPublishedGames(), []);
});

test('older releases load the game-owned compatibility preview on the current Hub origin', async () => {
  const { BuildHubGameCatalog } = await ImportHubModule('./gameCatalog.ts');
  const module = { runtimeId: 'drawing-defense', trainer: 'motor', category: 'motor', purpose: 'upper-limb',
    imagePath: '/assets/game-previews/drawing-defense/preview.webp',
    copy: { en: { title: 'Drawing defense', description: 'Upper-limb practice.' } } };
  const [game] = BuildHubGameCatalog([module], [], 'en');
  assert.equal(game.imageSrc, module.imagePath);
});

test('one catalog includes existing games and reviewed releases without replacing their launch contracts', () => {
  const legacy = [{ id: 'moving-card', launch: 'legacy' }, { id: 'drawing-defense', launch: 'catalog' }];
  const published = [{ id: 'drawing-defense', launch: 'release' }, { id: 'new-game', launch: 'release' }];
  const games = MergeHubGames(legacy, published);
  assert.deepEqual(games.map(game => game.id), ['moving-card', 'drawing-defense', 'new-game']);
  assert.equal(games.find(game => game.id === 'moving-card'), legacy[0]);
  assert.equal(games.find(game => game.id === 'drawing-defense'), legacy[1]);
  assert.equal(legacy.length, 2);
});

test('catalog outages preserve existing game navigation and installation entries', () => {
  const games = [{ id: 'legacy-game', installUrl: '/games/legacy-game/', launch: { module: 'original' } }];
  assert.deepEqual(MergeHubGames(games, []), games);
});

test('a published slug collision cannot replace a retained legacy game during the Hub-only stage', () => {
  const existing = { id: 'moving-card', launch: { module: 'original' }, installUrl: '/games/moving-card/' };
  const published = { id: 'moving-card', launch: { module: 'uploaded' }, installUrl: '/uploaded/' };
  const games = MergeHubGames([existing], [published]);
  assert.deepEqual(games, [existing]);
});

test('an old drawing-defense publication cannot replace the R2 current session entry', () => {
  const current = { id: 'drawing-defense', title: 'Drawing defense',
    installUrl: '/games/drawing-defense/', launch: { contract: 'catalog-v1', module: { runtimeId: 'drawing-defense' } } };
  const oldRelease = { id: 'drawing-defense', title: 'Obsolete settings shell', version: '1.0.0',
    installUrl: 'https://trainerhubgames.rainbowh9490.workers.dev/games/drawing-defense/1.0.0/',
    launch: { contract: 'package-v1', game: { release: { version: '1.0.0' } } } };
  const [game] = MergeHubGames([current], [oldRelease]);
  assert.equal(game, current);
  assert.equal(game.launch.contract, 'catalog-v1');
  assert.equal(game.installUrl, '/games/drawing-defense/');
});

for (const runtimeId of ['hart-chart', 'driving-rehab', 'reading-training', 'gabor-patching', 'asteroid-shield', 'gesture-battler', 'motor-cortex-rehab', 'moving-card', 'oculomotor-training']) {
test(`${runtimeId} current metadata preserves its session entry despite a same-slug old settings shell`, async () => {
  const { BuildHubGameCatalog } = await ImportHubModule('./gameCatalog.ts');
  const purpose = ['hart-chart', 'driving-rehab', 'reading-training', 'gabor-patching','moving-card','oculomotor-training'].includes(runtimeId) ? 'vision' : 'upper-limb';
  const module = { runtimeId, trainer: purpose === 'vision' ? 'vision' : 'motor', category: purpose === 'vision' ? 'vision' : 'motor', purpose,
    imagePath: `/assets/game-previews/${runtimeId}/preview.webp`,
    copy: { en: { title: runtimeId, description: 'Upper-limb practice.' } } };
  const published = { ...CurrentGame(), id: runtimeId, slug: runtimeId, title: runtimeId, category: purpose, trainer: module.trainer,
    previewUrl: `https://trainerhubgames.rainbowh9490.workers.dev/games/${runtimeId}/2.0.0/package/preview.webp`,
    release: { ...CurrentGame().release, version: '2.0.0' } };
  const [game] = BuildHubGameCatalog([module], [published], 'en');
  assert.equal(game.launch.contract, 'catalog-v1');
  assert.equal(game.launch.module.runtimeId, runtimeId);
  assert.equal(game.imageSrc, published.previewUrl);
  assert.equal(game.purpose, purpose);
  assert.deepEqual(MergeHubGames([game], [{ id: runtimeId, launch: { contract: 'package-v1' } }]), [game]);
});
}

test('the lobby presents one result grid and one launch entry while retaining its mobile controls', async () => {
  const source = await readFile(new URL('./TrainingLobby.tsx', import.meta.url), 'utf8');
  assert.equal((source.match(/className="module-grid"/g) ?? []).length, 1);
  assert.doesNotMatch(source, /Official library|Developer library|officialLibrary|developerLibrary/);
  assert.match(source, /<GameOverlay /);
  assert.match(source, /aria-expanded=\{isMobileFilterOpen\}/);
  assert.match(source, /aria-controls="filter-panel"/);
});

test('a new official release launches through R2 with or without a local module', async () => {
  const { BuildHubGameCatalog } = await ImportHubModule('./gameCatalog.ts');
  const game = JSON.parse(JSON.stringify(CurrentGame()).replaceAll('drawing-defense', 'brand-new-game'));
  for (const modules of [[], [{ runtimeId: game.slug, copy: game.copy }]]) {
    const [entry] = BuildHubGameCatalog(modules, [game], 'zh-TW');
    assert.equal(entry.launch.contract, 'official-r2');
    assert.equal(entry.title, game.copy['zh-TW'].title);
    assert.equal(entry.imageSrc, game.previewUrl);
  }
});

const visionCurrent = {
  ...CurrentGame(digitSearch.gameId, '1.0.0'),
  title: digitSearch.copy.en.title, summary: digitSearch.copy.en.description,
  copy: digitSearch.copy, trainer: digitSearch.trainer, category: digitSearch.category,
};
const visionSeed = { catalogId: 'vision:digit-search', runtimeId: digitSearch.gameId, copy: digitSearch.copy };
const sameSlugPackage = { ...visionCurrent, id: 'submission', release: { ...visionCurrent.release,
  presentation: undefined, settingsUrl: visionCurrent.release.launchUrl + 'package/settings.json' } };
const otherPackage = { ...sameSlugPackage, slug: 'other-package' };

test('a post-freeze seed is hidden until the official current is available', async () => {
  const { BuildHubGameCatalog } = await ImportHubModule('./gameCatalog.ts');
  assert.deepEqual(BuildHubGameCatalog([visionSeed], [], 'en'), []);
  const [entry] = BuildHubGameCatalog([visionSeed], [visionCurrent], 'en');
  assert.equal(entry.launch.contract, 'official-r2');
  assert.equal(entry.version, visionCurrent.release.version);
});

test('a same-slug package cannot occupy a seeded official entry, including after withdrawal', async context => {
  const { BuildHubGameCatalog } = await ImportHubModule('./gameCatalog.ts');
  const { FetchPublishedGames } = await ImportHubModule('./publishedGames.ts');
  let games;
  context.mock.method(globalThis, 'fetch', async () => Response.json({ games }));
  for (games of [[sameSlugPackage, visionCurrent], [visionCurrent, sameSlugPackage]]) {
    const entries = BuildHubGameCatalog([visionSeed], await FetchPublishedGames(), 'en');
    assert.deepEqual(entries.map(game => [game.id, game.launch.contract]), [['digit-search', 'official-r2']]);
  }
  games = [sameSlugPackage, otherPackage];
  const remaining = BuildHubGameCatalog([visionSeed], await FetchPublishedGames(), 'en');
  assert.deepEqual(remaining.map(game => [game.id, game.launch.contract]), [['other-package', 'package-v1']]);
});

test('an unseeded official current owns its slug in either API response order', async () => {
  const { BuildHubGameCatalog } = await ImportHubModule('./gameCatalog.ts');
  for (const releases of [[sameSlugPackage, visionCurrent], [visionCurrent, sameSlugPackage]]) {
    assert.deepEqual(BuildHubGameCatalog([], releases, 'en').map(game => game.launch.contract), ['official-r2']);
  }
});

test('unavailable post-freeze deep links show the missing activity after release lookup', async () => {
  for (const key of [visionSeed.catalogId, visionSeed.runtimeId]) {
    const { EmbeddedTraining } = await ImportHubModule('./train/EmbeddedTraining.tsx', {
      '@rehab-trainer/hub-modules/catalog': { trainingCatalog: [visionSeed] },
      react: { useState: () => [{ key }, () => {}], useEffect() {}, useCallback: callback => callback },
      'react/jsx-runtime': { jsx: type => type, jsxs: type => type },
      'next/navigation': { useRouter: () => ({}), useSearchParams: () => new URLSearchParams({ module: key }) },
      'next/link': 'link', '../i18n': { GetHubUiCopy: () => ({ embeddedTraining: {} }) },
      '../i18n/HubLanguage': { useHubLanguage: () => ({ language: 'en' }) },
      '../publishedGames': {}, './TrainingOverlay': { TrainingOverlay: 'legacy' }, './R2GameOverlay': { R2GameOverlay: 'official' },
    });
    assert.equal(EmbeddedTraining(), 'main', key);
  }
});

test('dynamic official launch URLs use the fixed runner and exact release path', async context => {
  const { FetchPublishedGames } = await ImportHubModule('./publishedGames.ts');
  const game = JSON.parse(JSON.stringify(CurrentGame()).replaceAll('drawing-defense', 'brand-new-game'));
  context.mock.method(globalThis, 'fetch', async () => Response.json({ games: [game] }));
  assert.equal((await FetchPublishedGames()).length, 1);
  delete game.previewUrl;
  const url = new URL(game.release.launchUrl);
  for (const launchUrl of ['https://example.org' + url.pathname, url.origin + '/games/another/2.0.3/']) {
    game.release.launchUrl = launchUrl;
    assert.equal((await FetchPublishedGames()).length, 0);
  }
});

test('official catalog rejects an invalid slug even with matching runner URLs', async context => {
  const { FetchPublishedGames } = await ImportHubModule('./publishedGames.ts');
  const game = JSON.parse(JSON.stringify(CurrentGame()).replaceAll('drawing-defense', 'Bad-Game'));
  context.mock.method(globalThis, 'fetch', async () => Response.json({ games: [game] }));
  assert.deepEqual(await FetchPublishedGames(), []);
});
