import { ReadR2GameReleases } from './r2-game-releases.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, relative, resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { ParseGameSettingsDefinition } from '../packages/game-settings/src/index.js';

const repositoryRoot = resolve(import.meta.dirname, '..');
const hubRoot = resolve(repositoryRoot, 'apps/rehabtrainerhub');
const gamesRoot = resolve(hubRoot, 'games');
const catalogPath = resolve(hubRoot, 'games/catalog.ts');
const registry = JSON.parse(await readFile(resolve(repositoryRoot, 'packages/ui/src/officialGameReleases.json'), 'utf8'));
const migratedGames = ReadR2GameReleases();
const expectedOfficialGameIds = Object.freeze(Object.keys(migratedGames).sort());

test('catalog and game roots retain one exact settings definition per official game', async () => {
  const catalogSource = await readFile(catalogPath, 'utf8');
  const catalogGameIds = ReadCatalogGameIds(catalogSource).sort();
  const gameDirectories = (await readdir(gamesRoot, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  assert.deepEqual(catalogGameIds.filter(id => Object.hasOwn(registry, id)), Object.keys(registry).sort());
  assert.ok(catalogGameIds.every(id => gameDirectories.includes(id)));
  assert.deepEqual(gameDirectories, expectedOfficialGameIds);
  await assert.rejects(access(resolve(gamesRoot, '_shared')), 'games/_shared directory must not exist');
  assert.doesNotMatch(catalogSource, /\/runtimes\//);
  assert.match(catalogSource, /settingsPath: `\/games\/\$\{seed\.id\}\/settings\.json`/);
  assert.match(catalogSource, /return `\/games\/\$\{encodeURIComponent\(module\.runtimeId\)\}\//);

  const fieldTypes = new Set();
  for (const gameId of gameDirectories) {
    if (Object.hasOwn(migratedGames, gameId)) {
      await assert.rejects(access(resolve(gamesRoot, gameId, 'settings.json')));
      await assert.rejects(access(resolve(gamesRoot, gameId, 'score.json')));
      continue;
    }
    const settingsPath = resolve(gamesRoot, gameId, 'settings.json');
    const definition = ParseGameSettingsDefinition(
      JSON.parse(await readFile(settingsPath, 'utf8')),
      gameId,
    );
    for (const section of definition.sections) {
      for (const field of section.fields) fieldTypes.add(field.type);
    }
  }
  // Tongue Catch took the last settings.json with it; every official game now shows its own settings form.
  assert.deepEqual([...fieldTypes], []);
});

test('the developer guide describes built-in games as self-contained R2 packages', async () => {
  for (const file of ['app/developer/DeveloperGuide.tsx', 'app/developer/developerCopy.ts']) {
    const source = await ReadHub(file);
    // settings.json and score.json now belong to third-party packages only.
    for (const stale of [/OfficialGameShell/, /必須同時擁有 settings\.json/, /owns both settings\.json/, /兩條開發路徑都需要/, /Both development paths use settings\.json/,
      /原生與內建遊戲/, /native and built-in results/, /Native submissions and built-in games use score\.json/, /Built-in games only/, /共用 Hub 結果畫面/, /shared Hub result view/]) {
      assert.doesNotMatch(source, stale, `${file} still describes built-in games with the legacy files: ${stale}`);
    }
    assert.match(source, /public\/game\.json/, `${file} names the catalog file a built-in game owns`);
  }
});

test('the settings scaffold cannot put a settings.json back into an R2 game', async () => {
  // Every official game is on R2, so running the old scaffold must write nothing.
  const scaffold = await readFile(resolve(repositoryRoot, 'scripts/scaffold-official-game-settings.mjs'), 'utf8');
  assert.match(scaffold, /const officialGameReleases = ReadR2GameReleases\(\)/);
  assert.match(scaffold, /if \(Object\.hasOwn\(officialGameReleases, gameId\)\) continue;/);
});

test('Hub builds per-game outputs and cannot restore a public trainer runtime', async () => {
  const hubPackage = JSON.parse(await readFile(resolve(hubRoot, 'package.json'), 'utf8'));
  assert.match(
    hubPackage.scripts.build,
    /build-official-game-shells\.mjs.*emit-official-game-pwas\.mjs out.*check-built-game-architecture\.mjs out/,
  );
  await assert.rejects(access(resolve(hubRoot, 'scripts/build-training-runtimes.mjs')));

  const buildSource = await readFile(resolve(hubRoot, 'scripts/build-official-game-shells.mjs'), 'utf8');
  assert.match(buildSource, /\.official-game-shells/);
  assert.doesNotMatch(
    buildSource,
    /out[\\/]runtimes|resolve\(outputRoot,\s*['"]runtimes['"]\)/,
  );

  await assert.rejects(access(resolve(hubRoot, 'training-modules')));
  await assert.rejects(access(resolve(hubRoot, 'training-runtimes')));

  const emitter = await readFile(resolve(repositoryRoot, 'scripts/emit-official-game-pwas.mjs'), 'utf8');
  assert.match(emitter, /const gamesDirectory = resolve\(outputDirectory, 'games'\)/);
  assert.match(emitter, /ParseGameSettingsDefinition\(JSON\.parse\(settingsSource\), game\.id\)/);
  assert.match(emitter, /writeFile\(resolve\(gameDirectory, 'settings\.json'\), settingsSource\)/);
  assert.match(emitter, /await rm\(shellsDirectory, \{ recursive: true, force: true \}\)/);
  assert.doesNotMatch(emitter, /resolve\(outputDirectory, 'runtimes'\)/);
});

test('root builds and reusable CI retain the architecture gate', async () => {
  const rootPackage = JSON.parse(await readFile(resolve(repositoryRoot, 'package.json'), 'utf8'));
  assert.match(rootPackage.scripts.build, /npm run test:game-architecture/);
  assert.match(rootPackage.scripts['build:cloudflare'], /npm run test:game-architecture/);
  assert.match(rootPackage.scripts['test:ci'], /npm run test:game-architecture/);
  assert.equal(
    rootPackage.scripts['test:game-architecture'],
    'npm run test:game-architecture:types && npm run test:game-architecture:tests && npm run test:game-architecture:games',
  );
  assert.equal(rootPackage.scripts['test:game-architecture:types'], 'tsc -p apps/rehabtrainerhub/tsconfig.games.json');
  assert.equal(
    rootPackage.scripts['test:game-architecture:tests'],
    'node --test scripts/check-game-directory-architecture.test.mjs scripts/check-drawing-defense-input.test.mjs scripts/check-game-tap-through.test.mjs scripts/check-game-input-layouts.test.mjs scripts/check-self-contained-game.test.mjs scripts/check-asteroid-shield-migration.test.mjs scripts/check-moving-card-migration.test.mjs scripts/check-moving-card-tutorial.test.mjs scripts/check-gesture-battler-tutorial.test.mjs scripts/check-gesture-battler-migration.test.mjs scripts/check-motor-cortex-migration.test.mjs scripts/check-motor-cortex-tutorial.test.mjs scripts/check-motor-cortex-bridge.test.mjs scripts/check-game-catalog-metadata.test.mjs scripts/publish-official-game.test.mjs scripts/check-oculomotor-migration.test.mjs scripts/check-oculomotor-tutorial.test.mjs scripts/check-gabor-patching-migration.test.mjs scripts/check-gabor-patching-tutorial.test.mjs scripts/check-reading-training-migration.test.mjs scripts/check-reading-training-tutorial.test.mjs scripts/check-r2-settings-controls.test.mjs scripts/check-r2-settings-memory.test.mjs scripts/check-driving-rehab-migration.test.mjs scripts/check-driving-pixel-view.test.mjs scripts/check-driving-rehab-tutorial.test.mjs scripts/check-codex-agent-wrapper.test.mjs scripts/check-codex-team-skills.test.mjs scripts/check-game-team-design.test.mjs scripts/check-game-spotlight-tour.test.mjs scripts/r2-layout-probe.test.mjs',
  );
  assert.equal(
    rootPackage.scripts['test:game-architecture:built'],
    'node scripts/check-built-game-architecture.mjs apps/rehabtrainerhub/out',
  );
  assert.equal(
    rootPackage.scripts['test:game-architecture:browser'],
    'node --test scripts/check-game-architecture-browser.test.mjs',
  );
});

test('game suites run as separate Node test processes without static suite imports', async () => {
  const source = await readFile(resolve(repositoryRoot, 'scripts/check-self-contained-game.test.mjs'), 'utf8');
  const tree = ts.createSourceFile('check-self-contained-game.test.mjs', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const suiteImports = tree.statements.filter(node => ts.isImportDeclaration(node)
    && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.endsWith('.test.mjs'));
  assert.deepEqual(suiteImports.map(node => node.moduleSpecifier.text), [], 'Pass suites to node --test instead of importing them into one process.');
  const { scripts } = JSON.parse(await readFile(resolve(repositoryRoot, 'package.json'), 'utf8'));
  assert.equal(scripts['test:game-architecture:games'], 'node --test scripts/check-r2-game-results.test.mjs scripts/check-r2-game-ui.test.mjs scripts/check-r2-game-fullscreen.test.mjs scripts/check-r2-sensor-host.test.mjs scripts/check-r2-game-audio.test.mjs scripts/check-r2-browser-fixtures.test.mjs scripts/check-hart-chart-migration.test.mjs scripts/check-hart-chart-tutorial.test.mjs scripts/check-brake-reaction-tutorial.test.mjs scripts/check-sart-game.test.mjs scripts/check-ufov-game.test.mjs scripts/check-every-ball-response-game.test.mjs scripts/check-every-ball-response-core.test.mjs scripts/check-tongue-catch-game.test.mjs scripts/check-seagull-flight-game.test.mjs scripts/check-seagull-flight-runtime.test.mjs scripts/check-plus-minus-game.test.mjs scripts/check-letter-memory-game.test.mjs scripts/check-keep-track-game.test.mjs scripts/check-antisaccade-game.test.mjs scripts/check-minesweeper-game.test.mjs scripts/check-whack-a-mole-game.test.mjs scripts/check-simon-says-game.test.mjs scripts/check-memory-match-game.test.mjs scripts/check-sudoku-game.test.mjs scripts/check-maze-game.test.mjs scripts/check-sliding-puzzle-game.test.mjs scripts/check-lights-out-game.test.mjs scripts/check-dots-and-boxes-game.test.mjs scripts/check-hex-game.test.mjs scripts/check-connect4-game.test.mjs scripts/check-tic-tac-toe-game.test.mjs scripts/check-reaction-time-game.test.mjs scripts/check-tower-of-london-game.test.mjs scripts/check-spatial-span-game.test.mjs scripts/check-digit-span-game.test.mjs scripts/check-number-letter-game.test.mjs scripts/check-n-back-game.test.mjs scripts/check-attention-network-task-game.test.mjs scripts/check-stop-signal-game.test.mjs scripts/check-go-nogo-game.test.mjs scripts/check-flanker-game.test.mjs scripts/check-game-chrome-contract.test.mjs scripts/check-popout-search-game.test.mjs scripts/check-complex-search-game.test.mjs scripts/check-conjunction-search-game.test.mjs scripts/check-exploratory-saccade-game.test.mjs scripts/check-stroop-game.test.mjs scripts/check-pattern-memory-game.test.mjs scripts/check-divided-attention-game.test.mjs scripts/check-time-perception-game.test.mjs scripts/check-attentional-blink-game.test.mjs scripts/check-card-sorting-game.test.mjs scripts/check-simon-task-game.test.mjs scripts/check-continuous-performance-game.test.mjs scripts/check-hex-schulte-game.test.mjs scripts/check-schulte-grid-game.test.mjs apps/rehabtrainerhub/games/brake-reaction/brake.test.mjs apps/rehabtrainerhub/games/line-orientation/orientation.test.mjs apps/rehabtrainerhub/games/glyph-discrimination/glyph.test.mjs apps/rehabtrainerhub/games/visual-perception/perception.test.mjs apps/rehabtrainerhub/games/digit-search/digit-search.test.mjs apps/rehabtrainerhub/games/find-the-word/find-the-word.test.mjs apps/rehabtrainerhub/games/hear-read/hear-read.test.mjs apps/rehabtrainerhub/games/remember-name/remember-name.test.mjs apps/rehabtrainerhub/games/story-recall/story-recall.test.mjs apps/rehabtrainerhub/games/story-recall/story-content.test.mjs apps/rehabtrainerhub/games/errands-along-the-way/errands-along-the-way.test.mjs apps/rehabtrainerhub/games/daily-machines/daily-machines.test.mjs');
});

test('CI installs root and workspace dependencies without audit or funding requests', async () => {
  for (const workflowPath of [
    '.github/workflows/ci.yml',
    '.github/workflows/deploy-cloudflare-pages.yml',
  ]) {
    const workflow = await readFile(resolve(repositoryRoot, workflowPath), 'utf8');
    const installSteps = workflow.match(/run: npm ci[^\r\n]*/g) ?? [];
    assert.ok(installSteps.length > 0, `${workflowPath} must install dependencies.`);
    assert.equal(
      installSteps.every((step) => step === 'run: npm ci --workspaces --include-workspace-root --no-audit --no-fund'),
      true,
      `${workflowPath} must install root Vite/runtime dependencies as well as workspaces.`,
    );
    assert.match(workflow, /- "scripts\/\*\*"/);
    assert.match(workflow, /- "\.github\/workflows\/\*\*"/);
  }
});

test('the CI matrix covers exactly the local eight gates, including every shard command', async () => {
  const { scripts } = JSON.parse(await readFile(resolve(repositoryRoot, 'package.json'), 'utf8'));
  const gates = scripts['test:ci'].split('&&').map(command => ReadNpmScriptName(command.trim()));
  assert.equal(gates.length, 8);
  assert.ok(gates.includes('test:recommendation'));
  const matrixScripts = await ReadCiScriptNames();
  assert.equal(matrixScripts.length, 10);
  assert.deepEqual(matrixScripts.slice(2, 5), ['test:game-architecture:types', 'test:game-architecture:tests', 'test:game-architecture:games']);
  assert.equal(new Set(matrixScripts).size, matrixScripts.length, 'matrix commands must not run twice');
  for (const script of matrixScripts) {
    assert.ok(gates.some(gate => script === gate || script.startsWith(`${gate}:`)), `${script} belongs to a test:ci gate`);
  }
  for (const gate of gates) {
    const shards = matrixScripts.filter(script => script === gate || script.startsWith(`${gate}:`));
    assert.deepEqual(
      shards.flatMap(script => ExpandScriptCommands(scripts, script)).sort(),
      ExpandScriptCommands(scripts, gate).sort(),
      `${gate}: the matrix must execute every command exactly once`,
    );
  }
  const workflow = await readFile(resolve(repositoryRoot, '.github/workflows/ci.yml'), 'utf8');
  const deploy = await readFile(resolve(repositoryRoot, '.github/workflows/deploy-cloudflare-pages.yml'), 'utf8');
  for (const trigger of ['pull_request', 'workflow_dispatch', 'workflow_call']) assert.match(workflow, new RegExp(`^  ${trigger}:`, 'm'));
  assert.doesNotMatch(workflow, /^  push:/m);
  const codePaths = [...deploy.matchAll(/^      - "([^"]+)"/gm)].map(match => match[1]);
  const reviewDocuments = ['AGENTS.md', 'CLAUDE.md', 'DESIGN.md', 'docs/uiux-decisions.md'];
  assert.deepEqual(
    [...workflow.matchAll(/^      - "([^"]+)"/gm)].map(match => match[1]).sort(),
    [...codePaths, ...reviewDocuments].sort(),
    'PR checks cover deployment code paths and the review documents',
  );
  assert.match(workflow, /if: matrix.name == 'trainer-entrypoints'\s+run: git fetch --unshallow --no-tags origin/);
  assert.match(workflow, /permissions:\s+contents: read/);
  assert.match(workflow, /concurrency:\s+group: "ci-\$\{\{ github\.workflow \}\}-\$\{\{ github\.ref \}\}"\s+cancel-in-progress: true/);
  assert.match(workflow, /fail-fast: false/);
  assert.match(workflow, /fetch-depth: 1/);
  assert.doesNotMatch(workflow, /fetch-depth: 0|test:uiux-browser|secrets\./);
  assert.match(workflow, /node-version: 26\s+cache: npm/);
  assert.match(workflow, /run: \$\{\{ matrix\.command \}\}/);
  for (const action of ['actions/checkout@v7', 'actions/setup-node@v6']) {
    assert.ok(workflow.includes(action) && deploy.includes(action), `${action} stays consistent across workflows`);
  }
});

test('CI replaces the pre-push hook and leaves Brave verification as a manual local command', async () => {
  const { scripts } = JSON.parse(await readFile(resolve(repositoryRoot, 'package.json'), 'utf8'));
  assert.equal(Object.hasOwn(scripts, 'prepare'), false);
  assert.doesNotMatch(scripts['test:cloudflare-deploy'], /check-git-hooks/);
  for (const path of ['.githooks', 'scripts/install-git-hooks.mjs', 'scripts/check-git-hooks.test.mjs']) {
    await assert.rejects(access(resolve(repositoryRoot, path)), { code: 'ENOENT' });
  }
  assert.doesNotMatch(await readFile(resolve(repositoryRoot, '.gitattributes'), 'utf8'), /\.githooks/);
  assert.equal(scripts['test:uiux-browser'], 'node scripts/run-hub-uiux-browser.mjs');
  assert.doesNotMatch(ExpandScriptCommands(scripts, 'test:ci').join('\n'), /run-hub-uiux-browser/);
});

test('CI test discovery follows npm gates and shards and ignores comments, strings and script arguments', async () => {
  const { FindCiTestFiles } = await import('./ci-test-files.mjs');
  const fixture = await mkdtemp(resolve(tmpdir(), 'ci-test-files-'));
  const files = {
    'package.json': JSON.stringify({ scripts: {
      'test:ci': 'npm run test:all',
      'test:all': 'node --test scripts/a.test.mjs "lib/**/*.test.mjs" && node --test-reporter spec --test scripts/reporter.test.mjs && npm run test:more',
      'test:more': 'node scripts/runner.mjs scripts/argument.test.mjs --test scripts/after.test.mjs',
      'test:local': 'node --test scripts/local.test.mjs',
      'test:other': 'node --test scripts/other.test.mjs',
    } }),
    'scripts/a.test.mjs': "import './b.test.mjs';\n// import './commented.test.mjs';\n/* import './block.test.mjs'; */\n"
      + "const text = \"import './string.test.mjs'\";\nconst pattern = /import('.\\/regex.test.mjs')/;\n",
    'scripts/b.test.mjs': '',
    'lib/deep/c.test.mjs': '',
    'scripts/runner.mjs': "await import('./d.test.mjs');\n",
    'scripts/d.test.mjs': '',
    'scripts/reporter.test.mjs': '',
    'scripts/argument.test.mjs': '',
    'scripts/after.test.mjs': '',
    'scripts/regex.test.mjs': '',
    'scripts/commented.test.mjs': '',
    'scripts/block.test.mjs': '',
    'scripts/string.test.mjs': '',
    'scripts/local.test.mjs': '',
    'scripts/other.test.mjs': '',
    'scripts/orphan.test.mjs': '',
  };
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(resolve(fixture, path)), { recursive: true });
    await writeFile(resolve(fixture, path), content);
  }
  const reached = FindCiTestFiles(fixture);
  for (const path of ['scripts/a.test.mjs', 'scripts/b.test.mjs', 'lib/deep/c.test.mjs', 'scripts/d.test.mjs', 'scripts/reporter.test.mjs']) {
    assert.ok(reached.has(path), `${path} runs in CI`);
  }
  for (const path of ['scripts/argument.test.mjs', 'scripts/after.test.mjs', 'scripts/regex.test.mjs', 'scripts/commented.test.mjs', 'scripts/block.test.mjs', 'scripts/string.test.mjs',
    'scripts/local.test.mjs', 'scripts/other.test.mjs', 'scripts/orphan.test.mjs']) {
    assert.equal(reached.has(path), false, `${path} does not run in the CI command`);
  }
  assert.ok(FindCiTestFiles(fixture, 'test:other').has('scripts/other.test.mjs'));
  const matrixReached = FindCiTestFiles(fixture, ['test:all', 'test:other']);
  assert.deepEqual([...matrixReached].sort(), [...reached, 'scripts/other.test.mjs'].sort());
  assert.throws(() => FindCiTestFiles(fixture, 'test:missing'), /runs a missing npm script: test:missing/);
});

test('every test file runs in the CI matrix and local aggregate except the documented optional suites', async () => {
  const { FindCiTestFiles } = await import('./ci-test-files.mjs');
  const rootPackage = JSON.parse(await readFile(resolve(repositoryRoot, 'package.json'), 'utf8'));
  // This suite requires Brave and remains opt-in (AGENTS.md, AG-CI-06).
  const localOnly = {
    'scripts/check-game-architecture-browser.test.mjs': 'test:game-architecture:browser',
  };
  const testFiles = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', '*.test.mjs'],
    { cwd: repositoryRoot, encoding: 'utf8' }).split('\0').filter(path => path && existsSync(resolve(repositoryRoot, path)));
  const reached = FindCiTestFiles(repositoryRoot, await ReadCiScriptNames());
  assert.deepEqual([...reached].sort(), [...FindCiTestFiles(repositoryRoot)].sort(), 'the CI matrix and test:ci must reach the same files');
  assert.deepEqual(
    testFiles.filter(path => !reached.has(path)).sort(),
    Object.keys(localOnly).sort(),
    'test:ci and ci.yml: run each new test file from a gate command, or import it from a suite that already runs there.',
  );
  for (const [path, script] of Object.entries(localOnly)) assert.ok(rootPackage.scripts[script].includes(path), `${script} runs ${path}`);
});

test('every R2 game has its own test suite in the CI matrix', async () => {
  const { FindCiTestFiles } = await import('./ci-test-files.mjs');
  // Games migrated before the scripts/check-<gameId>-game.test.mjs convention keep their migration suite.
  const ownSuites = {
    'brake-reaction': 'apps/rehabtrainerhub/games/brake-reaction/brake.test.mjs',
    'line-orientation': 'apps/rehabtrainerhub/games/line-orientation/orientation.test.mjs',
    'glyph-discrimination': 'apps/rehabtrainerhub/games/glyph-discrimination/glyph.test.mjs',
    'visual-perception': 'apps/rehabtrainerhub/games/visual-perception/perception.test.mjs',
    'digit-search': 'apps/rehabtrainerhub/games/digit-search/digit-search.test.mjs',
    'find-the-word': 'apps/rehabtrainerhub/games/find-the-word/find-the-word.test.mjs',
    'errands-along-the-way': 'apps/rehabtrainerhub/games/errands-along-the-way/errands-along-the-way.test.mjs',
    'daily-machines': 'apps/rehabtrainerhub/games/daily-machines/daily-machines.test.mjs',
    'hear-read': 'apps/rehabtrainerhub/games/hear-read/hear-read.test.mjs',
    'remember-name': 'apps/rehabtrainerhub/games/remember-name/remember-name.test.mjs',
    'story-recall': 'apps/rehabtrainerhub/games/story-recall/story-recall.test.mjs',
    'asteroid-shield': 'scripts/check-asteroid-shield-migration.test.mjs',
    'drawing-defense': 'scripts/check-drawing-defense-input.test.mjs',
    'driving-rehab': 'scripts/check-driving-rehab-migration.test.mjs',
    'gabor-patching': 'scripts/check-gabor-patching-migration.test.mjs',
    'gesture-battler': 'scripts/check-gesture-battler-migration.test.mjs',
    'hart-chart': 'scripts/check-hart-chart-migration.test.mjs',
    'motor-cortex-rehab': 'scripts/check-motor-cortex-migration.test.mjs',
    'moving-card': 'scripts/check-moving-card-migration.test.mjs',
    'oculomotor-training': 'scripts/check-oculomotor-migration.test.mjs',
    'reading-training': 'scripts/check-reading-training-migration.test.mjs',
  };
  const reached = FindCiTestFiles(repositoryRoot, await ReadCiScriptNames());
  const missing = expectedOfficialGameIds.filter(gameId => !reached.has(ownSuites[gameId] ?? `scripts/check-${gameId}-game.test.mjs`));
  assert.deepEqual(missing, [], 'test:ci and ci.yml: add scripts/check-<gameId>-game.test.mjs and run it from a CI gate.');
});

async function ReadCiScriptNames() {
  const workflow = await readFile(resolve(repositoryRoot, '.github/workflows/ci.yml'), 'utf8');
  const commands = [...workflow.matchAll(/^\s+command: ([^\r\n]+)/gm)].map(match => match[1]);
  assert.ok(commands.length > 0, 'ci.yml must declare matrix commands');
  return commands.map(ReadNpmScriptName);
}

function ReadNpmScriptName(command) {
  const match = command.match(/^npm run (test:[\w:-]+)$/);
  assert.ok(match, `Expected an npm test gate, got: ${command}`);
  return match[1];
}

function ExpandScriptCommands(scripts, name, parents = []) {
  assert.ok(Object.hasOwn(scripts, name), `missing npm script: ${name}`);
  assert.ok(!parents.includes(name), `cyclic npm script: ${name}`);
  return scripts[name].split('&&').flatMap(part => {
    const command = part.trim();
    const nested = command.match(/^npm run ([\w:-]+)$/);
    return nested ? ExpandScriptCommands(scripts, nested[1], [...parents, name]) : [command];
  });
}

test('browser smoke checks retain Brave support on Windows and macOS', async () => {
  const windowsBravePath = 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe';
  const macBravePath = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
  for (const scriptPath of [
    'scripts/check-browser-route-smoke.mjs',
    'scripts/check-driving-rehab-browser.mjs',
    'scripts/check-r2-game-browser.mjs',
  ]) {
    const source = await readFile(resolve(repositoryRoot, scriptPath), 'utf8');
    assert.match(source, /process\.env\.BRAVE_BIN/);
    assert.ok(source.includes(windowsBravePath), `${scriptPath} must recognize Windows Brave.`);
    assert.ok(source.includes(macBravePath), `${scriptPath} must recognize macOS Brave.`);
    assert.match(source, /\['brave',\s*'msedge'/);
  }

  const architectureBrowser = await readFile(
    resolve(repositoryRoot, 'scripts/check-game-architecture-browser.test.mjs'),
    'utf8',
  );
  assert.match(architectureBrowser, /process\.env\.BRAVE_BIN/);
  assert.ok(architectureBrowser.includes(windowsBravePath));
  assert.ok(architectureBrowser.includes(macBravePath));
});

test('unified config UI remains Tailwind with native accessible controls', async () => {
  const form = await ReadUi('components/GameSettingsForm.tsx');
  for (const fieldType of ['checkbox', 'slider']) {
    assert.match(form, new RegExp(`field\\.type === '${fieldType}'`));
  }
  assert.match(form, /type="checkbox"/);
  assert.match(form, /type="range"/);
  assert.match(form, /<select\b/);
  assert.match(form, /NormalizeGameSettingsValues\(definition, values\)/);
  assert.match(form, /var\(--(?:background|surface|primary|border|text)/);

  const button = await ReadUi('components/ui/button.tsx');
  assert.match(button, /variantClassNames/);
  assert.doesNotMatch(button, /class-variance-authority/);

  const postcss = await ReadHub('postcss.config.mjs');
  const globals = await ReadHub('app/globals.css');
  assert.match(postcss, /['"]@tailwindcss\/postcss['"]/);
  assert.match(globals, /@import "tailwindcss\/theme\.css" layer\(theme\)/);
  assert.match(globals, /@import "tailwindcss\/utilities\.css" layer\(utilities\)/);
  assert.doesNotMatch(globals, /tailwindcss\/preflight|@import\s+["']tailwindcss["']/);
});

test('legacy game pages define every token the settings form uses', async () => {
  // GameSettingsForm is written with the Hub's token names; the two legacy game pages only have the trainer theme.
  const used = new Set();
  for (const file of ['components/GameSettingsForm.tsx', 'components/ui/button.tsx']) {
    for (const match of (await ReadUi(file)).matchAll(/var\(--([a-z0-9-]+)/g)) used.add(match[1]);
  }
  const defined = new Set([...(await ReadUi('trainerTheme.ts')).matchAll(/'--([a-z0-9-]+)':/g)].map(match => match[1]));
  for (const match of (await ReadUi('components/GameSettings.css')).matchAll(/--([a-z0-9-]+):/g)) defined.add(match[1]);
  assert.deepEqual([...used].filter(name => !defined.has(name)).sort(), []);
  // These pages load no icon font, so a decorative icon would show its ligature name ("play_arrow") as text.
  assert.match(await ReadUi('components/GameSettings.css'), /\.game-settings-form \.material-symbols-outlined \{\s*display: none;/);
  assert.match(await ReadUi('components/OfficialGameShell.tsx'), /ApplyThemeTokens\(document\.documentElement, theme\)/);
});

test('legacy game pages head the settings form with the catalog name in the page language', async () => {
  // The browser tab title is Chinese only; the form heading comes from the game's own dictionaries instead.
  const catalog = await ReadHub('games/catalog.ts');
  // No legacy page is left; the check stays for any game that goes back to the shell.
  const legacyPages = [];
  for (const gameId of expectedOfficialGameIds) {
    if ((await ReadHub(`games/${gameId}/main.tsx`)).includes('<OfficialGameShell')) legacyPages.push(gameId);
  }
  assert.deepEqual(legacyPages, []);
  for (const gameId of legacyPages) {
    const titleKey = (await ReadHub(`games/${gameId}/main.tsx`)).match(/<OfficialGameShell\b[^>]*\btitleKey="([^"]+)"/)?.[1];
    assert.ok(titleKey, `${gameId} names its heading key`);
    const names = catalog.match(new RegExp(`id: '${gameId}',[\\s\\S]*?zh: \\['([^']+)'[\\s\\S]*?en: \\['([^']+)'`));
    for (const [language, expected] of [['zh', names[1]], ['en', names[2]]]) {
      const dictionary = await ReadHub(`games/${gameId}/i18n/${language}.ts`);
      assert.equal(dictionary.match(new RegExp(`"${titleKey.replaceAll('.', '\\.')}": "([^"]+)"`))?.[1], expected, `${gameId} ${language}`);
    }
  }
  assert.match(await ReadUi('components/OfficialGameShell.tsx'), /title=\{t\(titleKey\)\}/);
});

test('both official and developer overlays configure before mounting their iframe', async () => {
  const officialOverlay = await ReadHub('app/train/TrainingOverlay.tsx');
  const packageOverlay = await ReadHub('app/train/PackageGameOverlay.tsx');

  assert.equal((officialOverlay.match(/<iframe\b/g) ?? []).length, 1);
  assert.match(officialOverlay, /fetch\(BuildTrainingModuleSettingsHref\(module\)/);
  assert.match(officialOverlay, /ParseGameSettingsDefinition\(await response\.json\(\), module\.runtimeId\)/);
  assert.match(officialOverlay, /\{!configuredSettings && definition && \([\s\S]*?<GameSettingsForm/);
  assert.match(officialOverlay, /\{configuredSettings && !score && \([\s\S]*?<iframe/);
  assert.match(officialOverlay, /CreateHubGameSettingsMessage\(module\.runtimeId, sessionNonce, configuredSettings\)/);
  assert.match(officialOverlay, /IsHubTrainingConfigureMessage\(event\.data\)/);
  assert.match(officialOverlay, /setConfiguredSettings\(null\)/);
  // The settings form says why the game went back (for example a blocked camera), in the Hub's own wording.
  assert.match(officialOverlay, /setConfigureReason\(GetHubTrainingConfigureReason\(event\.data\)\)/);
  assert.match(officialOverlay, /<GameSettingsForm[\s\S]*?notice=\{configureReason\}/);
  const shell = await ReadUi('components/OfficialGameShell.tsx');
  assert.match(shell, /IsHubTrainingConfigureReason\(reason\)/);
  assert.match(shell, /<GameSettingsForm[\s\S]*?notice=\{notice\}/);
  const form = await ReadUi('components/GameSettingsForm.tsx');
  assert.match(form, /role="alert"/);
  assert.match(officialOverlay, /new URL\(BuildTrainingModuleHref\(module\), window\.location\.origin\)/);

  assert.equal((packageOverlay.match(/<iframe\b/g) ?? []).length, 1);
  assert.match(packageOverlay, /const settingsUrl = game\.release\.settingsUrl/);
  assert.match(packageOverlay, /if \(!settingsUrl\)[\s\S]*?setSettingsError\(true\)/);
  assert.match(packageOverlay, /fetch\(settingsUrl/);
  assert.match(packageOverlay, /ParseGameSettingsDefinition\(await response\.json\(\), game\.slug\)/);
  assert.match(packageOverlay, /\{!configuredSettings && definition && \([\s\S]*?<GameSettingsForm/);
  assert.match(packageOverlay, /\{configuredSettings && <>[\s\S]*?<iframe/);
  assert.match(packageOverlay, /CreateGamePlatformRunnerSettingsMessage\([\s\S]*configuredSettings/);
  assert.match(packageOverlay, /sandbox="allow-scripts"/);
  assert.doesNotMatch(GetIframeOpeningTag(packageOverlay), /allow-same-origin|allow-top-navigation/);
});

test('all official games install the verified settings receiver', async () => {
  for (const gameId of expectedOfficialGameIds) {
    const main = await readFile(resolve(gamesRoot, gameId, 'main.tsx'), 'utf8');
    if (Object.hasOwn(migratedGames, gameId)) {
      assert.match(main, /InstallHubBridge\(\)/);
      assert.doesNotMatch(main, /@rehab-trainer\/|settings\.json|score\.json/);
      continue;
    }
    assert.match(main, /InstallHostedGameSettingsReceiver\(\)/);
    assert.match(main, /<OfficialGameShell settings=\{settings\} score=\{score\}/);
    assert.match(main, /from ['"]\.\/score\.json['"]/);
    await access(resolve(gamesRoot, gameId, 'score.json'));
    assert.match(main, /<LanguageProvider dictionaries=\{dictionaries\}/);
    assert.match(main, /from ['"]\.\/settings\.json['"]/);
    await access(resolve(gamesRoot, gameId, 'i18n/zh.ts'));
    await access(resolve(gamesRoot, gameId, 'i18n/en.ts'));
  }
});

test('official games have no Toutour dependency and own their rules styles', async () => {
  const nativeRules = ['moving-card', 'oculomotor-training', 'gabor-patching', 'reading-training', 'hart-chart', 'ufov'];
  for (const gameId of expectedOfficialGameIds) {
    const main = await readFile(resolve(gamesRoot, gameId, 'main.tsx'), 'utf8');
    assert.doesNotMatch(main, /GameTour|from ['"]\.\/tour['"]/);
    await assert.rejects(access(resolve(gamesRoot, gameId, 'tour.tsx')));
    const files = await readdir(resolve(gamesRoot, gameId));
    if (files.includes('rules.css')) {
      assert.match(main, /import ['"]\.\/rules.css['"]/);
      await access(resolve(gamesRoot, gameId, 'rules.css'));
    } else if (!nativeRules.includes(gameId)) {
      await access(resolve(gamesRoot, gameId, 'public/runtime/manifest.json'));
    }
  }
  await access(resolve(hubRoot, 'app/tour/hubTour.ts'));
});

test('tutorial copies of buttons share the base button border', async () => {
  for (const gameId of expectedOfficialGameIds) {
    const rulesRoot = resolve(gamesRoot, gameId, 'rules');
    const files = await readdir(rulesRoot).catch(() => []);
    const sources = await Promise.all(files.filter((file) => file.endsWith('.tsx')).map((file) => readFile(resolve(rulesRoot, file), 'utf8')));
    if (!sources.some((source) => /<span className="btn\b/.test(source))) continue;
    const css = await readFile(resolve(gamesRoot, gameId, 'game.css'), 'utf8');
    assert.match(css, /^button, span\.btn \{[^}]*border:/m, `${gameId}: the tutorial span.btn must get the base button border.`);
  }
});

test('the retired ExpFactory shell stays out of the shared UI package', async () => {
  const uiPackage = JSON.parse(await readFile(resolve(repositoryRoot, 'packages/ui/package.json'), 'utf8'));
  assert.ok(!Object.keys(uiPackage.exports).some((path) => /ExpFactory/i.test(path)), 'packages/ui must not export the ExpFactory shell.');
  for (const file of ['components/ExpFactoryGame.tsx', 'expFactoryRuntime.ts']) {
    await assert.rejects(access(resolve(repositoryRoot, 'packages/ui/src', file)), `${file} must stay removed.`);
  }
  const rootPackage = JSON.parse(await readFile(resolve(repositoryRoot, 'package.json'), 'utf8'));
  assert.doesNotMatch(rootPackage.scripts['test:training-flow'], /check-expfactory-originals/);
  assert.match(rootPackage.scripts['test:training-flow'], /check-tour\.test\.mjs/, 'The Toutour style check must stay in a CI gate.');
});

test('transitive game imports keep engines and dictionaries within their game', async () => {
  const configPath = resolve(hubRoot, 'tsconfig.games.json');
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, hubRoot);
  for (const gameId of expectedOfficialGameIds) {
    const seen = new Set();
    async function Visit(file) {
      file = resolve(file);
      if (seen.has(file) || file.includes('node_modules')) return;
      seen.add(file);
      if (Object.hasOwn(migratedGames, gameId)) {
        assert.ok(!relative(resolve(gamesRoot, gameId), file).startsWith('..'),
          `${gameId} is a self-contained R2 package and imports code outside its folder: ${relative(repositoryRoot, file).replaceAll('\\', '/')}`);
      }
      const fromGames = relative(gamesRoot, file).replaceAll('\\', '/');
      if (!fromGames.startsWith('../') && fromGames.includes('/')) {
        assert.equal(fromGames.split('/')[0], gameId, `${gameId} imports another game: ${fromGames}`);
      }
      if (!/\.[cm]?[jt]sx?$/.test(file)) return;
      const source = await readFile(file, 'utf8');
      const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
      const imports = [];
      const assets = [];
      function Walk(node) {
        let specifier;
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) specifier = node.moduleSpecifier;
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) specifier = node.arguments[0];
        if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) specifier = node.argument.literal;
        if (specifier && ts.isStringLiteralLike(specifier)) imports.push(specifier.text);
        if (ts.isNewExpression(node) && node.expression.getText(tree) === 'URL' && node.arguments?.length === 2
          && ts.isStringLiteral(node.arguments[0]) && node.arguments[0].text.startsWith('.')
          && node.arguments[1].getText(tree) === 'import.meta.url') assets.push(node.arguments[0].text);
        ts.forEachChild(node, Walk);
      }
      Walk(tree);
      for (const asset of assets) {
        const target = resolve(dirname(file), asset);
        if (!fromGames.startsWith('../')) assert.ok(!relative(resolve(gamesRoot, gameId), target).startsWith('..'), `${gameId} imports another game's asset: ${target}`);
        await access(target);
      }
      for (const specifier of imports) {
        if (file.includes(`${resolve(repositoryRoot, 'packages/ui/src')}`)) {
          assert.doesNotMatch(specifier, /^(?:pixi\.js|jspsych|three|@jspsych\/|@mediapipe\/|@tensorflow\/)/, `Shared shell imports a game engine: ${file}`);
        }
        // Vite query imports (`?worker`, `?url`, `?raw`) still bundle the file named before the query.
        const path = specifier.replace(/\?.*$/, '');
        const target = ts.resolveModuleName(path, file, options, ts.sys).resolvedModule?.resolvedFileName
          ?? (path.startsWith('.') && ts.sys.fileExists(resolve(dirname(file), path)) ? resolve(dirname(file), path) : null);
        if (Object.hasOwn(migratedGames, gameId) && path.startsWith('.')) {
          assert.ok(target, `${gameId}: cannot resolve ${specifier} from ${relative(repositoryRoot, file).replaceAll('\\', '/')} to check its folder`);
        }
        if (target) await Visit(target);
      }
    }
    await Visit(resolve(gamesRoot, gameId, 'main.tsx'));
  }
  for (const retired of ['cognitive/ReferenceCognitiveGame.tsx', 'pixiPool.ts', 'jsPsychLifecycle.ts', 'i18n/games/vision/zh.ts']) {
    await assert.rejects(access(resolve(repositoryRoot, 'packages/ui/src', retired)));
  }
});

async function ReadHub(relativePath) {
  return readFile(resolve(hubRoot, relativePath), 'utf8');
}

test('settings getters declare the JSON value type before runtime conversion', async () => {
  const config = ts.readConfigFile(resolve(hubRoot, 'tsconfig.games.json'), ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, hubRoot);
  const program = ts.createProgram(parsed.fileNames, parsed.options);
  const checker = program.getTypeChecker();
  const definitions = new Map(await Promise.all(expectedOfficialGameIds.filter(id => !Object.hasOwn(migratedGames, id)).map(async id => [id, JSON.parse(await readFile(resolve(gamesRoot, id, 'settings.json'), 'utf8')).sections.flatMap(section => section.fields)])));
  for (const source of program.getSourceFiles()) {
    const gameId = relative(gamesRoot, source.fileName).replaceAll('\\', '/').split('/')[0];
    const fields = definitions.get(gameId);
    if (!fields) continue;
    function Visit(node) {
      if (ts.isCallExpression(node) && node.expression.getText(source) === 'GetHostedGameSetting' && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
        const key = node.arguments[0].text;
        const field = fields.find(candidate => candidate.key === key);
        assert.ok(field, `${gameId}: unknown settings key ${key}`);
        const type = checker.getTypeAtLocation(node);
        const types = type.isUnion() ? type.types : [type];
        for (const value of field.options?.map(option => option.value) ?? [field.default]) {
          const accepts = types.some(item => item.isLiteral() ? item.value === value
            : (item.flags & ts.TypeFlags.String) && typeof value === 'string'
              || (item.flags & ts.TypeFlags.Number) && typeof value === 'number'
              || (item.flags & ts.TypeFlags.BooleanLike) && typeof value === 'boolean');
          assert.ok(accepts, `${gameId}.${key}: JSON ${JSON.stringify(value)} is not ${checker.typeToString(type)}`);
        }
      }
      ts.forEachChild(node, Visit);
    }
    Visit(source);
  }
});

async function ReadUi(relativePath) {
  return readFile(resolve(repositoryRoot, 'packages/ui/src', relativePath), 'utf8');
}

function GetIframeOpeningTag(source) {
  const match = source.match(/<iframe\b[\s\S]*?\/>/);
  assert.ok(match, 'Expected one iframe opening tag.');
  return match[0];
}

function ReadCatalogGameIds(source) {
  const sourceFile = ts.createSourceFile('catalog.ts', source, ts.ScriptTarget.Latest, true);
  let seedArray = null;
  sourceFile.forEachChild((node) => {
    if (!ts.isVariableStatement(node)) return;
    for (const declaration of node.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.name.text === 'seeds') {
        seedArray = UnwrapExpression(declaration.initializer);
      }
    }
  });
  assert.ok(seedArray && ts.isArrayLiteralExpression(seedArray), 'Catalog seeds must be an array literal.');
  return seedArray.elements.map((element) => {
    const object = UnwrapExpression(element);
    assert.ok(ts.isObjectLiteralExpression(object), 'Each catalog seed must be an object literal.');
    const property = object.properties.find((candidate) => (
      ts.isPropertyAssignment(candidate)
      && ts.isIdentifier(candidate.name)
      && candidate.name.text === 'id'
    ));
    assert.ok(property && ts.isPropertyAssignment(property), 'Each catalog seed must have an id.');
    const value = UnwrapExpression(property.initializer);
    assert.ok(ts.isStringLiteral(value), 'Catalog game IDs must be string literals.');
    return value.text;
  });
}

function UnwrapExpression(node) {
  let current = node;
  while (current && (ts.isAsExpression(current)
    || ts.isSatisfiesExpression(current)
    || ts.isParenthesizedExpression(current)
    || ts.isTypeAssertionExpression(current))) {
    current = current.expression;
  }
  return current;
}
