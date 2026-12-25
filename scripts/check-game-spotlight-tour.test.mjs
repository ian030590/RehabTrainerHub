import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { CheckGameSpotlightTour, ListGameWorkspaceIds, MapChangedGameFiles } from './lib/game-spotlight-tour.mjs';

const repoRoot = resolve(import.meta.dirname, '..');
const hookPath = resolve(repoRoot, '.claude/hooks/require-game-spotlight-tour.mjs');
const gamesPath = 'apps/rehabtrainerhub/games';
const gamePath = `${gamesPath}/demo`;
const steps = `lang === 'en'
  ? [{ target: '.start', title: 'Start', text: 'Press Space to start.', place: 'bottom' }]
  : [{ target: '.start', title: '開始', text: '按空白鍵開始。', place: 'bottom' }]`;
const tourRuntime = `export function StartTour(steps) {
  const spotlight = document.createElement('div');
  spotlight.className = 'game-tour-spotlight';
}`;
const tourCss = '.game-tour-spotlight { position: absolute; }';

function WriteFixtureFile(root, path, source) {
  const file = resolve(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, source);
}

function MakeFixture(context) {
  const root = mkdtempSync(resolve(tmpdir(), 'game-spotlight-'));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  const WriteGameFile = (path, source) => WriteFixtureFile(root, `${gamePath}/${path}`, source);
  WriteGameFile('package.json', '{}');
  return { root, WriteGameFile };
}

function AddTour(writeGameFile) {
  writeGameFile('runtime/tour.ts', tourRuntime);
  writeGameFile('rules.css', tourCss);
  writeGameFile('rules/Tutorial.tsx', `import { StartTour } from '../runtime/tour';
    StartTour(${steps});`);
}

function Git(root, ...args) {
  return execFileSync('git', args, { cwd: root, stdio: 'pipe' });
}

function RunHook(root, command, toolName = 'Bash') {
  const result = spawnSync(process.execPath, [hookPath], {
    input: JSON.stringify({ tool_name: toolName, tool_input: { command } }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: root },
  });
  if (result.error) throw result.error;
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

const silent = { status: 0, stdout: '', stderr: '' };

test('every game workspace ships a bilingual spotlight tutorial', () => {
  const ids = ListGameWorkspaceIds(repoRoot);
  assert.ok(ids.length > 0, 'no game workspaces discovered');
  const failures = ids.flatMap(id => CheckGameSpotlightTour(repoRoot, id).map(problem => `${id} | ${problem}`));
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('paths map only to workspaces and skip generated files', context => {
  const { root } = MakeFixture(context);
  WriteFixtureFile(root, `${gamesPath}/second/package.json`, '{}');
  WriteFixtureFile(root, `${gamesPath}/unregistered/main.tsx`, '');
  const ids = ListGameWorkspaceIds(root);
  assert.deepEqual(ids, ['demo', 'second']);
  const touched = MapChangedGameFiles([
    `${gamePath}/main.tsx`,
    `./${gamePath}/main.tsx`,
    `${gamePath}/rules/Steps.ts`.replaceAll('/', '\\'),
    `${gamesPath}/second/package.json`,
    `${gamePath}/dist/bundle.css`,
    `${gamePath}/runtime/node_modules/package/index.js`,
    `${gamePath}/../catalog.ts`,
    `${gamesPath}/catalog.ts`,
    `${gamesPath}/unregistered/main.tsx`,
    'scripts/demo.ts',
  ], ids);
  assert.deepEqual(touched, new Map([
    ['demo', ['main.tsx', 'rules/Steps.ts']],
    ['second', ['package.json']],
  ]));
});

test('the checker reports missing runtime, tutorial and CSS', context => {
  const { root } = MakeFixture(context);
  const problems = CheckGameSpotlightTour(root, 'demo').join('\n');
  assert.match(problems, /runtime\/tour\.ts/);
  assert.match(problems, /rules\//);
  assert.match(problems, /\.game-tour-spotlight/);
});

test('the checker accepts a page that launches a tour with steps imported from rules', context => {
  const { root, WriteGameFile } = MakeFixture(context);
  WriteGameFile('runtime/tour.ts', tourRuntime);
  WriteGameFile('runtime/tour.css', tourCss);
  WriteGameFile('GamePage.tsx', `import { StartTour } from './runtime/tour';
    import { GetSteps } from './rules/tutorialSteps';
    StartTour(GetSteps(lang));`);
  WriteGameFile('rules/tutorialSteps.ts', `export function GetSteps(lang) { return ${steps}; }`);
  assert.deepEqual(CheckGameSpotlightTour(root, 'demo'), []);
});

test('the checker accepts bilingual title and description pairs mapped into steps', context => {
  const { root, WriteGameFile } = MakeFixture(context);
  AddTour(WriteGameFile);
  WriteGameFile('rules/Tutorial.tsx', `import { StartTour } from '../runtime/tour';
    import { GetSteps } from './tutorialSteps';
    StartTour(GetSteps(lang));`);
  WriteGameFile('rules/tutorialSteps.ts', `export function GetSteps(lang) {
    const copy = lang === 'en' ? [['Start', 'Press Space to start.']] : [['開始', '按空白鍵開始。']];
    return ['.start'].map((target, index) => ({
      target: target, title: copy[index][0], text: copy[index][1], place: 'bottom',
    }));
  }`);
  assert.deepEqual(CheckGameSpotlightTour(root, 'demo'), []);
});

test('comments, unrelated files and one-language steps cannot satisfy the checker', context => {
  const { root, WriteGameFile } = MakeFixture(context);
  AddTour(WriteGameFile);
  WriteGameFile('runtime/tour.ts', `// ${tourRuntime.split('\n')[0]}
    const spotlight = 'game-tour-spotlight';`);
  WriteGameFile('rules.css', `/* ${tourCss} */ .game-tour-spotlight-preview { color: red; }`);
  WriteGameFile('rules/Tutorial.tsx', `import { StartTour } from '../runtime/tour';
    StartTour([{target: '.start', title: '開始', text: '按 Space 開始。', place: 'bottom'}]);`);
  WriteGameFile('rules/Unrelated.ts', `export const copy = ${steps};`);
  const problems = CheckGameSpotlightTour(root, 'demo').join('\n');
  assert.match(problems, /StartTour/);
  assert.match(problems, /\.game-tour-spotlight/);
  assert.match(problems, /\ben\b/);
  assert.doesNotMatch(problems, /\bzh\b/);
});

test('an empty tutorial and an English-only tutorial report their own missing requirements', context => {
  const { root, WriteGameFile } = MakeFixture(context);
  AddTour(WriteGameFile);
  const prefix = "import { StartTour } from '../runtime/tour';";
  WriteGameFile('rules/Tutorial.tsx', `${prefix} StartTour([]);`);
  assert.match(CheckGameSpotlightTour(root, 'demo').join('\n'), /target.*title.*text/);
  WriteGameFile('rules/Tutorial.tsx', `${prefix}
    StartTour([{target: '.start', title: 'Start', text: 'Press Space to start.', place: 'bottom'}]);`);
  assert.match(CheckGameSpotlightTour(root, 'demo').join('\n'), /\bzh\b/);
});

test('the hook ignores other tools, non-commit commands and an empty Git index', context => {
  const { root } = MakeFixture(context);
  assert.deepEqual(RunHook(root, 'ls'), silent);
  assert.deepEqual(RunHook(root, 'git commit -m x', 'Read'), silent);
  Git(root, 'init', '--quiet');
  assert.deepEqual(RunHook(root, 'git commit -m x'), silent);
  Git(root, 'add', '--', gamePath);
  assert.deepEqual(RunHook(root, 'Write-Output "text; git commit -a"; git status', 'PowerShell'), silent);
  assert.deepEqual(RunHook(root, 'git log --grep "git commit"'), silent);
});

test('the hook blocks a staged game without a tour in a chained git -C commit', context => {
  const { root, WriteGameFile } = MakeFixture(context);
  Git(root, 'init', '--quiet');
  WriteGameFile('main.tsx', 'export {};');
  Git(root, 'add', '--', gamePath);
  for (const [toolName, command] of [
    ['Bash', 'git status && git -C "." commit -m x'],
    ['PowerShell', 'Get-Location; & "C:\\Program Files\\Git\\cmd\\git.exe" -C "." commit -m x'],
  ]) {
    const result = RunHook(root, command, toolName);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /demo[\s\S]*runtime\/tour\.ts[\s\S]*聚光燈/);
  }
  AddTour(WriteGameFile);
  assert.equal(RunHook(root, 'git commit -m x').status, 2, 'unstaged tutorial files cannot satisfy a staged commit');
});

test('commit --all and its short form check the tracked working-tree tour', context => {
  const { root, WriteGameFile } = MakeFixture(context);
  AddTour(WriteGameFile);
  Git(root, 'init', '--quiet');
  Git(root, 'add', '--', gamePath);
  WriteGameFile('runtime/tour.ts', 'export {};');
  assert.deepEqual(RunHook(root, 'git commit -m "--all"'), silent);
  for (const command of ['git commit --all -m x', 'git commit -am x', 'git commit -a -m x']) {
    const result = RunHook(root, command);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /StartTour/);
  }
});

test('a preceding git add checks new game files before the command stages them', context => {
  const { root, WriteGameFile } = MakeFixture(context);
  Git(root, 'init', '--quiet');
  WriteGameFile('main.tsx', 'export {};');
  const command = 'git -C "." add -- ' + gamePath + ' && git commit -m x';

  const result = RunHook(root, command);
  assert.equal(result.status, 2, JSON.stringify(result));
  assert.match(result.stderr, /demo[\s\S]*runtime\/tour\.ts/);
  assert.equal(Git(root, 'diff', '--cached', '--name-only').toString(), '');

  AddTour(WriteGameFile);
  WriteFixtureFile(root, gamesPath + '/other/package.json', '{}');
  assert.deepEqual(RunHook(root, command), silent);
  assert.match(RunHook(root, 'git add -A && git commit -m x').stderr, /other[\s\S]*runtime\/tour\.ts/);
  assert.deepEqual(RunHook(root, 'git add -A'), silent);
  assert.deepEqual(RunHook(root, 'git commit -a -m x'), silent);
});

test('a commit with selected paths checks their working-tree files', context => {
  const { root, WriteGameFile } = MakeFixture(context);
  AddTour(WriteGameFile);
  Git(root, 'init', '--quiet');
  Git(root, 'add', '--', gamePath);
  WriteGameFile('runtime/tour.ts', 'export {};');
  const path = gamePath + '/runtime/tour.ts';

  assert.deepEqual(RunHook(root, 'git commit -m "' + path + '"'), silent);
  for (const command of ['git commit -m x ' + path, 'git commit -m x -- "' + path + '"']) {
    const result = RunHook(root, command);
    assert.equal(result.status, 2, JSON.stringify(result));
    assert.match(result.stderr, /runtime\/tour\.ts.*StartTour/);
  }
});

test('the hook advises on player-facing changes and stays silent for tests or tutorial edits', context => {
  const { root, WriteGameFile } = MakeFixture(context);
  AddTour(WriteGameFile);
  Git(root, 'init', '--quiet');
  Git(root, 'add', '--', gamePath);
  Git(root, 'update-ref', 'refs/test/spotlight-base', Git(root, 'write-tree').toString().trim());
  Git(root, 'symbolic-ref', 'HEAD', 'refs/test/spotlight-base');
  WriteGameFile('tests/logic.ts', 'export {};');
  WriteGameFile('logic.test.tsx', 'export {};');
  Git(root, 'add', '--', gamePath);
  assert.deepEqual(RunHook(root, 'git commit -m x'), silent);

  WriteGameFile('public/game.json', '{}');
  Git(root, 'add', '--', `${gamePath}/public/game.json`);
  const result = RunHook(root, 'git commit -m x');
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  const output = JSON.parse(result.stdout).hookSpecificOutput;
  assert.equal(output.hookEventName, 'PreToolUse');
  assert.match(output.additionalContext, /demo[\s\S]*聚光燈[\s\S]*更新/);

  const unstagedContent = 'main.tsx';
  WriteGameFile(unstagedContent, 'export {};');
  Git(root, 'add', '--', `${gamePath}/${unstagedContent}`);
  Git(root, 'update-ref', 'refs/test/spotlight-base', Git(root, 'write-tree').toString().trim());
  WriteGameFile(unstagedContent, 'export const speed = 2;');
  assert.deepEqual(RunHook(root, 'git commit -m x'), silent);
  assert.match(RunHook(root, 'git commit -a -m x').stdout, /demo/);

  WriteGameFile('rules/Tutorial.tsx', `import { StartTour } from '../runtime/tour';
    StartTour(${steps.replace('Press Space to start.', 'Press the Space key to start.')});`);
  Git(root, 'add', '--', `${gamePath}/rules/Tutorial.tsx`);
  assert.deepEqual(RunHook(root, 'git commit -a -m x'), silent);
});

test('a Git error warns without blocking the tool call', context => {
  const { root } = MakeFixture(context);
  const result = RunHook(resolve(root, 'missing'), 'git commit -m x');
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /聚光燈[\s\S]*無法/);
});

// Positions one tour step in a fake viewport. The card keeps its natural height unless the tour limits it.
async function PlaceTourCard(gameId, { view, natural, target, others = {}, step = {} }) {
  const source = readFileSync(`apps/rehabtrainerhub/games/${gameId}/runtime/tour.ts`, 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const Box = ([x, y, width, height]) => ({ x, y, width, height, left: x, top: y, right: x + width, bottom: y + height });
  const elements = [];
  class Element {
    constructor() { this.style = {}; elements.push(this); }
    setAttribute() {}
    append(...children) { this.children = children; }
    get scrollHeight() { return this.className === 'game-tour' ? natural[1] : 0; }
    get clientHeight() { return this.className === 'game-tour' ? this.getBoundingClientRect().height : 0; }
    get offsetHeight() { return natural[1] - 160; }
    remove() {}
    focus() {}
    getBoundingClientRect() {
      const width = parseFloat(this.style.width) || Math.min(natural[0], view[0] - 16);
      const height = Math.min(natural[1], parseFloat(this.style.maxHeight) || Infinity, view[1] - 16);
      return Box([parseFloat(this.style.left) || 0, parseFloat(this.style.top) || 0, width, height]);
    }
  }
  const exports = {};
  const listeners = {};
  let lookups = 0;
  const rects = { '.target': target, ...others };
  // hart-chart keeps its placement rules in a second file of the same runtime folder.
  const Require = name => {
    const module = { exports: {} };
    const code = readFileSync(`apps/rehabtrainerhub/games/${gameId}/runtime/${name.slice(2)}.ts`, 'utf8');
    runInNewContext(ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: module.exports });
    return module.exports;
  };
  runInNewContext(outputText, {
    require: Require, exports, HTMLElement: Element,
    window: { innerWidth: view[0], innerHeight: view[1], removeEventListener() {},
      addEventListener(name, listener) { listeners[name] = listener; } },
    document: {
      body: new Element(), activeElement: null, createElement: () => new Element(),
      querySelector: selector => { lookups++; return rects[selector] ? { getBoundingClientRect: () => Box(rects[selector]) } : null; },
    },
  });
  exports.StartTour([{ target: '.target', title: 'T', text: 'x', place: 'top', ...step }],
    { lang: 'en', onEvent() {}, onBack() {}, zIndex: 10, mask: true, ring: true, block: true });
  const overlay = elements.find(element => element.className === 'game-tour');
  const card = overlay.getBoundingClientRect();
  const Scroll = part => {
    const before = lookups;
    listeners.scroll({ type: 'scroll', target: part === 'page' ? {} : part === 'card' ? overlay : overlay.children[1] });
    return lookups > before;
  };
  const Overlaps = selector => {
    const box = Box(rects[selector]);
    return card.left < box.right && card.right > box.left && card.top < box.bottom && card.bottom > box.top;
  };
  return { card, Overlaps, Scroll, text: overlay.children?.[1] };
}

test('a tall tutorial card on a small phone leaves its target visible', async () => {
  for (const gameId of ['moving-card', 'gabor-patching', 'gesture-battler', 'motor-cortex-rehab', 'simon-says']) {
    // Measured on 320 x 568: the card is taller than the room above or below the target.
    for (const [natural, target] of [[386, [88, 127, 144, 144]], [363, [160, 358, 160, 202]], [538, [2, 362, 316, 34]]]) {
      const { card, Overlaps } = await PlaceTourCard(gameId, { view: [320, 568], natural: [304, natural], target });
      assert.equal(Overlaps('.target'), false, `${gameId} ${target}`);
      assert.ok(card.top >= 8 && card.bottom <= 560, `${gameId} stays on screen`);
    }
  }
});

test('the asteroid tutorial card moves aside instead of covering the asteroid row', async () => {
  const row = [448, 80, 384, 120];
  const { Overlaps } = await PlaceTourCard('asteroid-shield', {
    view: [1280, 720], natural: [480, 248], target: [501, 445, 278, 80], others: { '.row': row }, step: { clear: '.row' },
  });
  assert.equal(Overlaps('.row'), false);
  assert.equal(Overlaps('.target'), false);
  const source = readFileSync('apps/rehabtrainerhub/games/asteroid-shield/rules/AsteroidShieldTutorial.tsx', 'utf8');
  assert.equal(source.match(/target: '\.mock-shield',\s+clear: '\.mock-asteroid-group'/g)?.length, 2);
});

test('a card that does not fit scrolls only its explanation, and reading it does not reset the position', async () => {
  for (const gameId of ['moving-card', 'gabor-patching', 'gesture-battler', 'motor-cortex-rehab', 'simon-says']) {
    const { Scroll, text } = await PlaceTourCard(gameId, { view: [320, 568], natural: [304, 489], target: [110, 110, 101, 101] });
    // The room below the target is 568 - 211 - 28 = 329, so the explanation gives up the other 160 pixels.
    assert.equal(text.style.maxHeight, '169px', `${gameId} keeps the title and buttons in view`);
    assert.equal(text.style.overflowY, 'auto');
    assert.equal(text.tabIndex, 0, `${gameId} lets the keyboard reach the explanation`);
    assert.equal(Scroll('text'), false, gameId);
    assert.equal(Scroll('card'), false, gameId);
    assert.equal(Scroll('page'), true, `${gameId} still follows the page`);
  }
});

test('scrolling inside the tutorial card never lays it out again, in any game', async () => {
  const jumps = [];
  for (const gameId of ListGameWorkspaceIds(repoRoot)) {
    const { Scroll } = await PlaceTourCard(gameId, { view: [568, 320], natural: [480, 420], target: [8, 8, 552, 60] });
    if (Scroll('card')) jumps.push(gameId);
    assert.equal(Scroll('page'), true, `${gameId} still follows the page`);
  }
  assert.deepEqual(jumps, []);
});
