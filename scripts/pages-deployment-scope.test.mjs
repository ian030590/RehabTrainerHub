import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const gamePath = 'apps/rehabtrainerhub/games/drawing-defense';
test('R2 content and version metadata skip Pages while platform and legacy games deploy', async () => {
  const { NeedsPagesDeployment } = await import('./pages-deployment-scope.mjs');
  const before = { packages: { [gamePath]: { version: '2.0.2', dependencies: { 'pixi.js': '8' } }, root: { version: '1' } } };
  const after = structuredClone(before);
  after.packages[gamePath].version = '2.0.3';
  const packages = { before: { version: '2.0.2', name: 'game' }, after: { version: '2.0.3', name: 'game' } };
  const readJson = (revision, path) => path === 'package-lock.json' ? ({ before, after })[revision] : packages[revision];
  const migratedIds = ['drawing-defense'];
  const check = paths => NeedsPagesDeployment(paths, { migratedIds, readJson });
  assert.equal(check([`${gamePath}/runtime/tour.ts`, `${gamePath}/package.json`, 'package-lock.json', 'docs/releases/new.json']), false);
  for (const path of ['apps/rehabtrainerhub/games/stroop/StroopGame.tsx', 'apps/rehabtrainerhub/app/page.tsx',
    'apps/rehabtrainerhub/recommendation/taxonomy.json', 'apps/rehabtrainerhub/recommendation/gameFeatures.json',
    'apps/rehabtrainerhub/recommendation/generated/featureIndex.json',
    'apps/usergamerunner/functions/_lib/release.js', 'packages/ui/src/officialGameReleases.json', 'scripts/publish-official-game.mjs',
    '.github/workflows/deploy-cloudflare-pages.yml', 'package.json']) assert.equal(check([path]), true, path);
  after.packages[gamePath].dependencies['pixi.js'] = '9';
  assert.equal(check(['package-lock.json']), true);
  packages.after.name = 'renamed';
  assert.equal(check([`${gamePath}/package.json`]), true);
  assert.equal(NeedsPagesDeployment(['package-lock.json'], { migratedIds, readJson: () => { throw new Error('Missing'); } }), true);
});

test('Cloudflare build excludes migrated R2 bundles and workflow gates deployment by scope', async () => {
  const result = spawnSync(process.execPath, ['scripts/build-apps.mjs', '--cloudflare-pages', '--dry-run'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /--filter=!@rehab-trainer\/game-drawing-defense/);
  const workflow = await readFile(new URL('../.github/workflows/deploy-cloudflare-pages.yml', import.meta.url), 'utf8');
  assert.match(workflow, /needs: \[verify, deployment_scope, build\]/);
  assert.match(workflow, /verify:\s+uses: \.\/\.github\/workflows\/ci\.yml/);
  assert.match(workflow, /needs\.deployment_scope\.outputs\.pages_required == 'true'/);
});

test('new official game content uses package metadata at the pushed revision', async () => {
  const { NeedsPagesDeployment } = await import('./pages-deployment-scope.mjs');
  const path = 'apps/rehabtrainerhub/games/brand-new-game';
  const readJson = (revision, file) => {
    assert.equal(revision, 'after');
    assert.equal(file, path + '/package.json');
    return { rehabTrainer: { capabilities: ['pointer'] } };
  };
  assert.equal(NeedsPagesDeployment([path + '/game.ts'], { migratedIds: [], readJson }), false);
  assert.equal(NeedsPagesDeployment([path + '/game.ts'], { migratedIds: [], readJson: () => { throw Error('missing'); } }), true);
});

test('the build inventory includes marked workspaces outside the frozen registry', async t => {
  const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { ReadR2GameReleases, HasR2GameMetadata } = await import('./r2-game-releases.mjs');
  const registry = JSON.parse(await readFile(new URL('../packages/ui/src/officialGameReleases.json', import.meta.url)));
  assert.equal(Object.keys(registry).length, 56);
  for (const id of Object.keys(registry)) {
    const pkg = JSON.parse(await readFile(new URL('../apps/rehabtrainerhub/games/' + id + '/package.json', import.meta.url)));
    assert.ok(HasR2GameMetadata(pkg), id);
  }
  const root = mkdtempSync(join(tmpdir(), 'r2-games-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [id, pkg] of [['brand-new-game', { rehabTrainer: { capabilities: [] } }], ['legacy-game', {}]]) {
    const directory = join(root, 'apps/rehabtrainerhub/games', id);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'package.json'), JSON.stringify(pkg));
  }
  assert.deepEqual(Object.keys(ReadR2GameReleases(root)), [...Object.keys(registry), 'brand-new-game']);
});
