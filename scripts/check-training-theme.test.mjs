import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const catalogPath = 'apps/rehabtrainerhub/games/catalog.ts';
const lobbyPath = 'apps/rehabtrainerhub/app/TrainingLobby.tsx';
const themeStylePath = 'apps/rehabtrainerhub/app/trainingThemeStyle.ts';

function TranspileStandaloneModule(source) {
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(output).toString('base64')}`);
}

async function ImportCatalogThemeContract() {
  const [source, gameTagsSource] = await Promise.all([
    readFile(catalogPath, 'utf8'),
    readFile('apps/rehabtrainerhub/games/gameTags.js', 'utf8'),
  ]);
  const registryStart = source.indexOf('export type ThemeIconType');
  const registryEndMarker = 'export const trainingPurposes = Object.values(trainingThemes);';
  const registryEnd = source.indexOf(registryEndMarker, registryStart) + registryEndMarker.length;
  const resolverStart = source.indexOf('export type TrainingThemeLookup');
  const resolverEnd = source.indexOf('export function GetTrainingPurpose', resolverStart);
  assert.ok(registryStart >= 0 && registryEnd > registryStart && resolverStart >= 0 && resolverEnd > resolverStart);
  return TranspileStandaloneModule([
    gameTagsSource,
    source.slice(registryStart, registryEnd),
    source.slice(resolverStart, resolverEnd),
  ].join('\n'));
}

test('theme resolver handles IDs, aliases, and absent metadata', async () => {
  const {
    defaultTrainingTheme,
    GetTrainerCategoryTheme,
    GetTrainingModuleTheme,
    GetTrainingThemeId,
    trainingPurposeIds,
    trainingPurposes,
    trainingThemes,
  } = await ImportCatalogThemeContract();

  assert.equal(GetTrainingThemeId('upper-limb'), 'upper-limb');
  assert.equal(GetTrainingThemeId('movement'), 'upper-limb');
  assert.equal(GetTrainingThemeId('general'), 'higher-cognition');
  assert.equal(GetTrainingThemeId({ purpose: 'vision' }), 'vision');
  assert.equal(GetTrainingThemeId('not-registered'), null);
  assert.equal(GetTrainingThemeId(), null);
  assert.equal(GetTrainingThemeId(null), null);
  assert.equal(GetTrainingThemeId({}), null);
  assert.equal(GetTrainingModuleTheme('not-registered'), defaultTrainingTheme);
  assert.equal(GetTrainingModuleTheme(), defaultTrainingTheme);
  assert.equal(GetTrainerCategoryTheme('motor').colors.primary, '#005eb8');
  assert.equal(GetTrainerCategoryTheme('mouth').colors.primary, '#6750a4');
  assert.equal(GetTrainerCategoryTheme('brain').colors.primary, '#7a4a24');
  assert.equal(GetTrainerCategoryTheme('vision').colors.primary, '#006c47');
  assert.equal(GetTrainerCategoryTheme('unknown'), defaultTrainingTheme);
  assert.deepEqual(
    trainingPurposes.map((theme) => theme.id),
    Object.keys(trainingThemes),
  );
  assert.deepEqual(trainingPurposeIds, Object.keys(trainingThemes));
});

test('developer game tags require compatible major and filter categories', async () => {
  const gameTags = await import(new URL(
    '../apps/rehabtrainerhub/games/gameTags.js',
    import.meta.url,
  ));

  assert.equal(gameTags.IsGameTagPair('motor', 'upper-limb'), true);
  assert.equal(gameTags.IsGameTagPair('mouth', 'oral'), true);
  assert.equal(gameTags.IsGameTagPair('brain', 'attention'), true);
  assert.equal(gameTags.IsGameTagPair('vision', 'vision'), true);
  assert.equal(gameTags.IsGameTagPair('motor', 'attention'), false);
  assert.equal(gameTags.IsGameTagPair('', 'upper-limb'), false);
  assert.equal(gameTags.IsGameTagPair('brain', ''), false);
});

test('theme style builder applies color fallbacks and bounded surface ratios', async () => {
  const { BuildTrainingThemeStyle } = await TranspileStandaloneModule(
    await readFile(themeStylePath, 'utf8'),
  );
  const baseTheme = {
    id: 'test',
    label: { 'zh-TW': '測試', en: 'Test' },
    icon: { type: 'material-symbol', value: 'science' },
    colors: { primary: '#123456' },
  };

  assert.deepEqual(BuildTrainingThemeStyle(baseTheme), {
    '--trainer-color': 'color-mix(in srgb, #123456, var(--text) var(--category-fill-lift))',
    '--trainer-color-dark': 'color-mix(in srgb, #123456, var(--text) var(--category-fill-lift))',
    '--trainer-surface': 'color-mix(in srgb, var(--trainer-color) 8%, var(--surface))',
  });
  assert.equal(
    BuildTrainingThemeStyle({ ...baseTheme, colors: { ...baseTheme.colors, surfaceMixRatio: 120 } })['--trainer-surface'],
    'color-mix(in srgb, var(--trainer-color) 100%, var(--surface))',
  );
  assert.equal(
    BuildTrainingThemeStyle({ ...baseTheme, colors: { ...baseTheme.colors, surfaceMixRatio: -4 } })['--trainer-surface'],
    'color-mix(in srgb, var(--trainer-color) 0%, var(--surface))',
  );
  assert.equal(
    BuildTrainingThemeStyle({ ...baseTheme, colors: { ...baseTheme.colors, surfaceMixRatio: Number.NaN } })['--trainer-surface'],
    'color-mix(in srgb, var(--trainer-color) 8%, var(--surface))',
  );
});

test('card metadata keeps the text badge and omits the duplicate icon', async () => {
  const source = await readFile(lobbyPath, 'utf8');
  const meta = source.slice(source.indexOf('className="module-card-meta"'), source.indexOf('<h3>{game.title}</h3>', source.indexOf('className="module-card-meta"')));
  assert.match(meta, /<TrainingThemeBadge/);
  assert.doesNotMatch(meta, /<TrainingThemeIcon/);
});

test('recent games use full-size previews and retain their launch links', () => {
  const readApp = file => readFileSync(new URL('../apps/rehabtrainerhub/app/' + file, import.meta.url), 'utf8');
  const lobby = readApp('TrainingLobby.tsx');
  const progress = readApp('progress/ProgressDashboard.tsx');
  const recent = progress.slice(progress.indexOf('{recentModules.map'), progress.indexOf('className="achievement-section"'));
  assert.match(recent, /<CompactGameCard/);
  assert.match(recent, /imageSrc=\{module.imagePath\}/);
  assert.match(recent, /href=\{BuildHubTrainingHref\(module\)\}/);
  assert.match(recent, /play_arrow/);
  assert.doesNotMatch(recent, /TrainingThemeIcon|module-(?:sub)?category-tag/);
  assert.match(progress, /className="recent-module-grid"[^>]*tabIndex=\{0\}[^>]*aria-labelledby="recent-modules-title"/);
  const card = readApp('CompactGameCard.tsx');
  assert.match(card, /<h3>\{title\}<\/h3>/);
  assert.match(card, /loading="lazy"/);
  assert.match(card, /width=\{640\}/);
  assert.match(card, /height=\{360\}/);
  assert.match(card, /imageSrc && <img/);
  const css = readApp('globals.css');
  assert.match(css, /\.module-card-visual \.card-image-placeholder\s*\{[^}]*object-fit: contain/);
  assert.match(css, /\.compact-game-card \.module-card-footer :is\(button, a\)\s*\{[^}]*width: auto/);
  assert.match(card, /className="module-card-visual"/);
  assert.match(css, /\.recent-module-grid\s*\{[^}]*grid-auto-flow: column;[^}]*overflow-x: auto;[^}]*scroll-snap-type: x mandatory;/);
  assert.match(css, /\.recent-module-grid:focus-visible\s*\{[^}]*outline: 3px solid var\(--focus\)/);
  assert.match(card, /className="module-card-footer"/);
  assert.match(lobby.slice(lobby.indexOf('{pagination.items.map')), /className="module-category-tag"/);
});
