import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '..');
const gameRoot = resolve(root, 'apps/rehabtrainerhub/games/asteroid-shield');

// Execute the game's renderer and input code with lightweight Pixi objects; keep physics out of fixtures.
async function LoadAsteroidGameplay() {
  const source = await readFile(resolve(gameRoot, 'AsteroidShieldGame.tsx'), 'utf8');
  const syntax = ts.createSourceFile('AsteroidShieldGame.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const constants = syntax.statements.filter(statement => ts.isVariableStatement(statement)
    && statement.declarationList.declarations.some(declaration => ['difficulties', 'speedLevelStep', 'defaultShieldSizePercent'].includes(declaration.name.getText(syntax))))
    .map(statement => statement.getText(syntax)).join('\n');
  const transpile = code => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  class Sprite {
    constructor({ texture, width = texture.width, height = texture.height, alpha = 1 }) {
      Object.assign(this, { texture, width, height, alpha, x: 0, y: 0, rotation: 0 });
    }
    removeFromParent() { this.removed = true; }
    destroy() { this.destroyed = true; }
  }
  const runtime = new Function('Sprite', 'Clamp', transpile(constants + '\n' + source.slice(source.indexOf('function CreateEmptyMetrics')))
    + '\nreturn { CreateEmptyMetrics, UpdateSceneLayout, GetShieldLayout, SpawnThreat, UpdateAsteroidGame, ClearAsteroidScene };')(Sprite, (value, min, max) => Math.min(max, Math.max(min, value)));
  const texture = { width: 64, height: 64 };
  const scene = { background: { tilePosition: { y: 0 } },
    ship: new Sprite({ texture: { width: 512, height: 164 } }),
    shield: new Sprite({ texture: { width: 178, height: 128 } }),
    objectsLayer: { addChild: () => {} }, textures: { normal: texture, heavy: texture, lethal: texture, energy: texture }, threats: [] };
  const app = { screen: { width: 1000, height: 700 } };
  const metricsRef = { current: runtime.CreateEmptyMetrics(10) };
  const shieldPositionRef = { current: 0.5 };
  const configRef = { current: { difficulty: 'beginner', durationSec: 30, maxHp: 10, shieldSizePercent: 95, controlMode: 'mouse' } };
  const records = [];
  const progress = [];
  const falls = [];
  const effects = [];
  const pausedRef = { current: false };
  const options = { app, sceneRef: { current: scene }, metricsRef, configRef, shieldPositionRef,
    pausedRef,
    resultRecordsRef: { current: records }, onSuccess: () => {}, onFailure: () => {}, onComplete: () => {},
    onProgress: (hp, remainingSec) => progress.push({ hp, remainingSec }), onFall: () => falls.push(metricsRef.current.elapsedMs),
    onEffect: event => effects.push(event) };
  let pointerDeclaration;
  const findPointer = node => {
    if (ts.isVariableDeclaration(node) && node.name.getText(syntax) === 'updateFromPointer') pointerDeclaration = node.getText(syntax);
    ts.forEachChild(node, findPointer);
  };
  findPointer(syntax);
  const pointer = new Function('host', 'phaseRef', 'activeControlModeRef', 'configRef', 'shieldPositionRef', 'metricsRef', 'pausedRef',
    'Clamp', transpile('const ' + pointerDeclaration) + '\nreturn updateFromPointer;')(
    { getBoundingClientRect: () => ({ left: 20, top: 40, width: app.screen.width, height: app.screen.height }) },
    { current: 'playing' }, { current: 'mouse' }, configRef, shieldPositionRef, metricsRef, pausedRef,
    (value, min, max) => Math.min(max, Math.max(min, value)));
  const layout = () => runtime.UpdateSceneLayout(app, scene, configRef.current.shieldSizePercent, shieldPositionRef.current);
  const spawn = (kind = 'normal', random = 0.5) => {
    const originalRandom = Math.random;
    Math.random = () => random;
    try {
      runtime.SpawnThreat(scene, app.screen.width, app.screen.height,
        { baseSpeed: 120, energyChance: kind === 'energy' ? 1 : 0, lethalChance: kind === 'lethal' ? 1 : 0, heavyChance: kind === 'heavy' ? 1 : 0 }, metricsRef.current);
    } finally { Math.random = originalRandom; }
    return scene.threats.at(-1);
  };
  return { ...runtime, app, scene, metricsRef, shieldPositionRef, configRef, records, progress, falls, effects, pointer, layout, spawn, pausedRef,
    tick: (deltaMS = 16, visuals = true) => runtime.UpdateAsteroidGame({ ...options, onEffect: visuals ? options.onEffect : undefined, ticker: { deltaMS } }) };
}

test('pausing freezes objects, elapsed time and pointer input until resumed', async () => {
  const game = await LoadAsteroidGameplay();
  game.layout();
  const threat = game.spawn();
  game.tick(50);
  const before = { y: threat.y, elapsed: game.metricsRef.current.elapsedMs, shield: game.shieldPositionRef.current, records: game.records.length };
  game.pausedRef.current = true;
  for (let index = 0; index < 100; index++) game.tick(50);
  game.pointer({ clientX: 900 });
  assert.deepEqual({ y: threat.y, elapsed: game.metricsRef.current.elapsedMs, shield: game.shieldPositionRef.current, records: game.records.length }, before);
  game.pausedRef.current = false;
  game.tick(50);
  game.pointer({ clientX: 900 });
  assert.ok(threat.y > before.y);
  assert.equal(game.metricsRef.current.elapsedMs, before.elapsed + 50);
  assert.notEqual(game.shieldPositionRef.current, before.shield);
});

test('pause stops the renderer ticker and feedback immediately', async () => {
  const source = await readFile(resolve(gameRoot, 'AsteroidShieldGame.tsx'), 'utf8');
  const syntax = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let declaration;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(syntax) === 'pause') declaration = node; ts.forEachChild(node, visit); };
  visit(syntax);
  const code = ts.transpileModule(`const ${declaration.getText(syntax)};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const calls = [], pausedRef = { current: false };
  const pause = new Function('useCallback', 'pausedRef', 'phaseRef', 'appRef', 'DisposeAudioFeedback', 'setPaused', `${code}; return pause;`)(
    fn => fn, pausedRef, { current: 'playing' }, { current: { ticker: { stop: () => calls.push('ticker') } } },
    () => calls.push('audio'), value => calls.push(value));
  pause();
  assert.equal(pausedRef.current, true);
  assert.deepEqual(calls, ['ticker', 'audio', true]);
});

test('interceptions and ship damage emit positioned feedback without changing records or gameplay randomness', async () => {
  for (const kind of ['normal', 'heavy', 'lethal', 'energy']) {
    for (const shielded of [true, false]) {
      const games = await Promise.all([LoadAsteroidGameplay(), LoadAsteroidGameplay()]);
      const randomCounts = [];
      for (const [index, game] of games.entries()) {
        game.layout();
        const target = shielded ? game.scene.shield : game.scene.ship;
        const threat = game.spawn(kind);
        threat.x = shielded ? target.x : target.x - target.width / 2 + 5;
        threat.y = target.y - target.height / 2 - threat.radius - 1;
        threat.vy = 20000;
        let calls = 0;
        const random = Math.random;
        Math.random = () => { calls++; return 0.5; };
        try { game.tick(50, index === 0); } finally { Math.random = random; }
        randomCounts.push(calls);
      }
      assert.deepEqual(games[0].records, games[1].records);
      assert.deepEqual(games[0].metricsRef.current, games[1].metricsRef.current);
      assert.equal(randomCounts[0], randomCounts[1]);
      const events = games[0].effects;
      assert.deepEqual(events.map(event => event.kind), kind === 'energy' ? [] : shielded ? ['block', 'break'] : ['damage', 'break']);
      for (const event of events) {
        assert.ok(Number.isFinite(event.x) && Number.isFinite(event.y));
        assert.ok(event.size > 0);
      }
    }
  }
});

async function LoadEffectHarness(reduced = false) {
  const { AsteroidEffects } = await import('../apps/rehabtrainerhub/games/asteroid-shield/fx/AsteroidEffects.ts');
  const media = new EventTarget(); media.matches = reduced;
  const view = new EventTarget();
  view.matchMedia = () => media;
  view.getComputedStyle = () => ({ getPropertyValue: name => ({ '--primary': '#005eb8', '--primary-hover': '#00478d', '--fx-soft': '#e8f2fc', '--text-on-accent': '#ffffff', '--hud-health': '#49e78c' })[name] });
  const document = new EventTarget(); document.defaultView = view; document.hidden = false;
  const draws = []; const clears = []; const images = [];
  const context = { clearRect: (...args) => clears.push(args), drawImage: (...args) => draws.push(args),
    createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4), width, height }),
    putImageData: image => images.push(image), save() {}, restore() {}, beginPath() {}, rect() {}, clip() {} };
  document.createElement = () => ({ width: 0, height: 0, getContext: () => context });
  const canvas = { width: 1000, height: 700, ownerDocument: document, getContext: () => context };
  const effects = new AsteroidEffects(canvas);
  return { effects, media, view, document, canvas, draws, clears, images };
}

test('pixel feedback respects reduced motion at entry and immediately when the preference changes', async () => {
  const h = await LoadEffectHarness(true);
  h.effects.emit({ kind: 'block', x: 400, y: 500, size: 40 });
  h.effects.finish({ x: 500, y: 40, width: 64, height: 48 });
  h.effects.update(1 / 30);
  assert.equal(h.effects.activeCount, 0); assert.equal(h.draws.length, 0);
  h.media.matches = false; h.media.dispatchEvent(new Event('change'));
  h.effects.emit({ kind: 'break', x: 400, y: 500, size: 70 });
  h.effects.update(1 / 30);
  assert.equal(h.effects.activeCount, 1); assert.ok(h.draws.length > 0);
  h.media.matches = true; h.media.dispatchEvent(new Event('change'));
  assert.equal(h.effects.activeCount, 0);
  h.effects.dispose();
});

test('feedback is capped at eight, scales with asteroid size, protects targets and finishes within a second', async () => {
  const h = await LoadEffectHarness();
  const random = Math.random;
  Math.random = () => { throw new Error('Effects must use their own seed'); };
  try {
    for (const size of [30, 70]) h.effects.emit({ kind: 'break', x: 400, y: 500, size });
    h.effects.update(1 / 30, [{ x: 10, y: 20, width: 40, height: 60 }]);
    assert.equal(h.draws.length, 2);
    assert.ok(h.draws[1][3] > h.draws[0][3]);
    assert.ok(h.images.some(image => image.data.some((value, index) => index % 4 === 3 && value > 0)), 'Render actual pixelfx pixels');
    assert.ok(h.clears.some(rect => rect.join() === '10,20,40,60'));
    for (let i = 0; i < 30; i++) h.effects.emit({ kind: 'block', x: 400, y: 500, size: 40 });
    assert.equal(h.effects.activeCount, 8);
    for (let i = 0; i < 31; i++) h.effects.update(1 / 30);
    assert.equal(h.effects.activeCount, 0);
    const idleDraws = h.draws.length;
    h.effects.update(1 / 30); assert.equal(h.draws.length, idleDraws);
    h.effects.finish({ x: 500, y: 40, width: 64, height: 48 });
    assert.equal(h.effects.activeCount, 1);
    for (let i = 0; i < 31; i++) h.effects.update(1 / 30);
    assert.equal(h.effects.activeCount, 0);
  } finally { Math.random = random; h.effects.dispose(); }
});

test('blur, hidden documents, pause, resize and disposal discard all feedback and prevent stale playback', async () => {
  const h = await LoadEffectHarness();
  const emit = () => h.effects.emit({ kind: 'damage', x: 400, y: 500, size: 40 });
  for (const event of ['blur', 'pagehide', 'game:pause']) {
    emit(); assert.equal(h.effects.activeCount, 1);
    h.view.dispatchEvent(new Event(event));
    assert.equal(h.effects.activeCount, 0);
    emit(); assert.equal(h.effects.activeCount, 0);
    h.view.dispatchEvent(new Event('focus'));
  }
  emit(); h.document.hidden = true; h.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(h.effects.activeCount, 0); emit(); assert.equal(h.effects.activeCount, 0);
  h.document.hidden = false; h.document.dispatchEvent(new Event('visibilitychange'));
  emit(); h.effects.resize(390, 844); assert.equal(h.effects.activeCount, 0);
  assert.equal(h.canvas.width, 390); assert.equal(h.canvas.height, 844);
  emit(); h.effects.clear(); assert.equal(h.effects.activeCount, 0);
  emit(); h.document.dispatchEvent(new Event('scroll')); assert.equal(h.effects.activeCount, 0);
  emit(); h.effects.dispose(); assert.equal(h.effects.activeCount, 0);
  const clearCount = h.clears.length;
  for (const event of ['blur', 'focus', 'pagehide', 'game:pause']) h.view.dispatchEvent(new Event(event));
  h.media.dispatchEvent(new Event('change')); h.document.dispatchEvent(new Event('visibilitychange'));
  emit(); h.effects.update(1 / 30);
  assert.equal(h.effects.activeCount, 0); assert.equal(h.clears.length, clearCount);
});

test('the decorative overlay ignores input and assistive technology, stays below HUD and uses the existing ticker', async () => {
  const source = await readFile(resolve(gameRoot, 'AsteroidShieldGame.tsx'), 'utf8');
  const css = await readFile(resolve(gameRoot, 'game.css'), 'utf8');
  assert.match(source, /<canvas[^>]+className="asteroid-fx"[^>]+aria-hidden="true"/);
  assert.match(css, /\.asteroid-fx\s*\{[^}]*pointer-events:\s*none/);
  assert.match(css, /\.asteroid-fx\s*\{[^}]*image-rendering:\s*pixelated/);
  const effects = await readFile(resolve(gameRoot, 'fx/AsteroidEffects.ts'), 'utf8');
  assert.doesNotMatch(effects, /requestAnimationFrame|setInterval|Math\.random/);
  assert.match(source, /effectsRef\.current\?\.update/);
  assert.match(source, /effectsRef\.current\?\.clear/);
  const config = await readFile(resolve(gameRoot, 'vite.config.ts'), 'utf8');
  assert.match(config, /LICENSE-pixelfx\.md/);
  assert.match(config, /emitFile/);
});

test('asteroid ship spans most of the bottom edge on desktop, tablet and phone', async () => {
  const game = await LoadAsteroidGameplay();
  for (const [width, height] of [[1440, 900], [752, 485], [768, 1024], [390, 844], [844, 390]]) {
    game.app.screen = { width, height };
    game.layout();
    const ship = game.scene.ship;
    assert.ok(ship.width > width * 0.5 && ship.width <= width, `${width}x${height}: wide ship`);
    assert.ok(ship.y + ship.height / 2 <= height && ship.y + ship.height / 2 >= height * 0.95, 'Ship sits along the bottom edge.');
    assert.equal(ship.rotation, 0);
    assert.ok(game.scene.shield.y + game.scene.shield.height / 2 < ship.y - ship.height / 2);
  }
});

test('gameplay plays a falling cue once per newly spawned meteor and leaves energy rocks silent', async () => {
  for (const [roll, audible] of [[0, false], [.99, true]]) {
    const game = await LoadAsteroidGameplay();
    game.metricsRef.current.spawnTimerSec = 10;
    const random = Math.random;
    try { Math.random = () => roll; game.tick(16); } finally { Math.random = random; }
    assert.equal(game.falls.length, audible ? 1 : 0);
    game.tick(16);
    assert.equal(game.falls.length, audible ? 1 : 0, 'Animating the same falling meteor must not retrigger its sound.');
  }
});

test('live HUD reports damage, energy recovery and the same countdown used to finish training', async () => {
  const game = await LoadAsteroidGameplay();
  game.layout();
  game.tick(16);
  assert.deepEqual(game.progress.at(-1), { hp: 10, remainingSec: 30 });
  const hit = game.spawn('heavy');
  hit.x = game.scene.ship.x - game.scene.ship.width / 2 + 5;
  hit.y = game.scene.ship.y - game.scene.ship.height / 2 - hit.radius - 1;
  hit.vy = 20000;
  game.tick(50);
  assert.deepEqual(game.progress.at(-1), { hp: 7, remainingSec: 30 });
  const energy = game.spawn('energy');
  energy.x = game.scene.shield.x;
  energy.y = game.scene.shield.y - game.scene.shield.height / 2 - energy.radius - 1;
  energy.vy = 20000;
  game.metricsRef.current.elapsedMs = 1050;
  game.tick(50);
  assert.deepEqual(game.progress.at(-1), { hp: 9, remainingSec: 29 });
  game.metricsRef.current.elapsedMs = 29990;
  game.tick(50);
  assert.deepEqual(game.progress.at(-1), { hp: 9, remainingSec: 0 });
});

test('mouse and touch pointer X move the shield horizontally, ignoring Y and clamping both edges', async () => {
  const game = await LoadAsteroidGameplay();
  game.pointer({ clientX: 220, clientY: 80 }); game.layout();
  const first = { x: game.scene.shield.x, y: game.scene.shield.y };
  game.pointer({ clientX: 820, clientY: 80 }); game.layout();
  assert.ok(game.scene.shield.x > first.x);
  assert.equal(game.scene.shield.y, first.y);
  assert.equal(game.scene.shield.rotation, 0);
  game.pointer({ clientX: 820, clientY: 680 }); game.layout();
  assert.equal(game.scene.shield.x, 800);
  assert.equal(game.scene.shield.y, first.y);
  for (const clientX of [-200, 1400]) {
    game.pointer({ clientX, clientY: 200 }); game.layout();
    assert.ok(game.scene.shield.x - game.scene.shield.width / 2 >= 0);
    assert.ok(game.scene.shield.x + game.scene.shield.width / 2 <= 1000);
  }
});

test('asteroids fall vertically from the top with visibly different individual speeds', async () => {
  const game = await LoadAsteroidGameplay();
  const slow = game.spawn('normal', 0.1);
  const fast = game.spawn('normal', 0.9);
  assert.ok(slow.y < 0 && fast.y < 0);
  assert.equal(slow.vx, 0); assert.equal(fast.vx, 0);
  assert.ok(fast.vy > slow.vy * 2, 'Individual fall speed should vary substantially, even for the same type.');
  const initial = { slowY: slow.y, fastY: fast.y, slowX: slow.x, fastX: fast.x };
  game.tick(50);
  assert.equal(slow.x, initial.slowX); assert.equal(fast.x, initial.fastX);
  assert.ok(fast.y - initial.fastY > (slow.y - initial.slowY) * 2);
});

test('falling asteroids animate their glow and trail, and dispose all visuals on exit', async () => {
  const game = await LoadAsteroidGameplay();
  for (const kind of ['normal', 'heavy', 'lethal']) {
    const threat = game.spawn(kind);
    threat.y = 100;
    const before = { width: threat.sprite.width, alpha: threat.sprite.alpha, rotation: threat.sprite.rotation };
    game.tick(50);
    assert.notEqual(threat.sprite.width, before.width, `${kind}: pulsing animation`);
    assert.notEqual(threat.sprite.alpha, before.alpha, `${kind}: animated glow`);
    assert.ok(threat.trail.length > 0, `${kind}: visible falling trail`);
    assert.ok(threat.trail.every(sprite => sprite.y < threat.y && sprite.alpha > 0));
    if (kind !== 'normal') assert.notEqual(threat.sprite.rotation, before.rotation);
  }
  const visuals = game.scene.threats.flatMap(threat => [threat.sprite, ...threat.trail]);
  game.ClearAsteroidScene(game.scene);
  assert.ok(visuals.every(sprite => sprite.destroyed));
});

test('horizontal shield and wide ship collisions preserve interception, damage, energy and missed outcomes', async () => {
  for (const [kind, target, expected] of [['normal', 'shield', 'shielded'], ['heavy', 'ship-left', 'hit'],
    ['normal', 'ship-right', 'hit'], ['lethal', 'ship-right', 'hit'], ['energy', 'shield', 'collected'],
    ['energy', 'ship-left', 'collected'], ['normal', 'outside', 'missed']]) {
    const game = await LoadAsteroidGameplay();
    const { ship, shield } = game.scene;
    game.layout();
    const threat = game.spawn(kind);
    threat.x = target === 'shield' ? shield.x : target === 'ship-left' ? ship.x - ship.width / 2 + 5
      : target === 'ship-right' ? ship.x + ship.width / 2 - 5 : 10;
    threat.y = target === 'shield' ? shield.y - shield.height / 2 - threat.radius - 1 : ship.y - ship.height / 2 - threat.radius - 1;
    threat.vy = 20000; // A long tick must still intercept at the shield/ship, rather than skip it.
    const visuals = [threat.sprite, ...(threat.trail ?? [])];
    game.metricsRef.current.hp = 5;
    game.tick(50);
    assert.equal(game.records[0]?.Outcome, expected, `${kind}/${target}`);
    assert.ok(visuals.every(sprite => sprite.destroyed));
    assert.equal(game.scene.threats.length, 0);
    if (expected === 'shielded') assert.equal(game.metricsRef.current.blocked, 1);
    if (expected === 'collected') assert.equal(game.metricsRef.current.hp, 7);
    if (expected === 'hit') assert.equal(game.metricsRef.current.hp, kind === 'lethal' ? 0 : kind === 'heavy' ? 2 : 4);
  }
});

test('asteroid settings preserve the old defaults, presets, boundaries and runtime conversion', async () => {
  const { defaultSettings, BuildRuntimeConfig } = await import('../apps/rehabtrainerhub/games/asteroid-shield/settings.ts');
  assert.deepEqual(defaultSettings, { difficulty: 'medium', durationSec: 90, sensitivity: 5, soundEnabled: true });
  assert.deepEqual(BuildRuntimeConfig(defaultSettings), {
    difficulty: 'intermediate', durationSec: 90, maxHp: 10, shieldSizePercent: 95, controlMode: 'mouse',
  });
  for (const [difficulty, runtimeDifficulty] of [['easy', 'beginner'], ['medium', 'intermediate'], ['hard', 'advanced']]) {
    for (const [durationSec, sensitivity] of [[30, 1], [120, 7], [300, 10]]) {
      const settings = { difficulty, durationSec, sensitivity, soundEnabled: false };
      const runtime = BuildRuntimeConfig(settings);
      assert.equal(runtime.difficulty, runtimeDifficulty);
      assert.equal(runtime.durationSec, durationSec);
      assert.equal(runtime.shieldSizePercent, 70 + sensitivity * 5);
      assert.deepEqual(BuildRuntimeConfig(JSON.parse(JSON.stringify(settings))), runtime);
    }
  }
  for (const patch of [{ difficulty: 'wrong' }, { durationSec: 29 }, { durationSec: 301 },
    { durationSec: 31 }, { durationSec: Infinity }, { sensitivity: 0 }, { sensitivity: 11 },
    { sensitivity: 1.5 }, { soundEnabled: 'false' }]) {
    assert.throws(() => BuildRuntimeConfig({ ...defaultSettings, ...patch }), JSON.stringify(patch));
  }
});

test('asteroid release owns UI, dependencies, metadata and the captured gameplay preview', async () => {
  const files = await readdir(gameRoot, { recursive: true });
  for (const file of files.filter(file => /\.(?:tsx?|css|js)$/.test(file) && !/^(?:dist|node_modules)[\\/]/.test(file))) {
    const source = await readFile(resolve(gameRoot, file), 'utf8');
    assert.doesNotMatch(source, /@rehab-trainer\/|packages\/ui|SaveTrainingSessionRecord|GetHostedGameSetting/, file);
  }
  for (const file of ['settings.json', 'score.json']) await assert.rejects(access(resolve(gameRoot, file)));
  const pkg = JSON.parse(await readFile(resolve(gameRoot, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '2.1.6');
  for (const dependency of ['react', 'react-dom', 'pixi.js', 'jspsych']) assert.ok(pkg.dependencies[dependency]);
  const hub = JSON.parse(await readFile(resolve(root, 'apps/rehabtrainerhub/package.json'), 'utf8'));
  assert.equal(hub.dependencies[pkg.name], undefined);
  const metadata = JSON.parse(await readFile(resolve(gameRoot, 'public/game.json'), 'utf8'));
  assert.equal(metadata.gameId, 'asteroid-shield');
  assert.equal(metadata.trainer, 'motor');
  assert.equal(metadata.category, 'upper-limb');
  assert.equal(metadata.copy['zh-TW'].title, '小行星護盾防衛');
  const preview = await readFile(resolve(gameRoot, 'public', metadata.preview));
  const capture = JSON.parse(await readFile(new URL('../docs/game-preview-captures.json', import.meta.url), 'utf8')).find(item => item.gameId === metadata.gameId);
  assert.equal(createHash('sha256').update(preview).digest('hex'), capture.previewSha256);
  const catalog = await readFile(resolve(gameRoot, '../catalog.ts'), 'utf8');
  assert.match(catalog, /asteroidShieldCatalog\.category/);
  assert.match(catalog, /asteroidShieldCatalog\.preview/);
});

test('asteroid outcomes keep every old score column and all object rows using numeric codes', async () => {
  const { BuildGameScore } = await import('../apps/rehabtrainerhub/games/asteroid-shield/settings.ts');
  const record = { Total_Duration_Seconds: 30, Objects_Spawned: 12, Objects_Blocked: 3,
    Ship_Hits: 2, Energy_Collected: 1, Final_HP: 5, Score: 90, Final_Speed_Level: 2, Game_Result: 'Defeat',
    Object_Records: Array.from({ length: 12 }, (_, index) => ({ Object_Number: index + 1,
      Type: ['normal', 'heavy', 'lethal', 'energy'][index % 4],
      Outcome: ['shielded', 'hit', 'collected', 'missed'][index % 4],
      Spawn_Time_Seconds: index, Response_Time_Seconds: index === 11 ? null : 1.5,
      Damage: index % 3, HP_After: 5, Score_After: 90, Speed_Level: 2, Control_Source: 'mouse' })),
  };
  const score = BuildGameScore(record);
  assert.equal(score.gameId, 'asteroid-shield');
  assert.deepEqual(score.summary, { duration: 30, spawned: 12, blocked: 3, hits: 2,
    energy: 1, hp: 5, score: 90, speedLevel: 2, victory: 0 });
  assert.equal(score.rounds.length, 12, 'Do not truncate the old last-ten-row table into saved results.');
  assert.deepEqual(score.rounds[11], { object: 12, type: 3, outcome: 3, spawnedAt: 11,
    elapsed: null, damage: 2, hp: 5, score: 90, speedLevel: 2, controlSource: 0 });
  const { AcceptGameMessage } = await import('../packages/ui/src/selfContainedGame.js');
  const state = { gameId: score.gameId, version: '2.0.0', sessionNonce: 'a'.repeat(64), sequence: -1, complete: false };
  assert.equal(AcceptGameMessage({ schema: 'trainerhub.game/v1', gameId: state.gameId, version: state.version,
    sessionNonce: state.sessionNonce, sequence: 0, type: 'result',
    payload: { config: { difficulty: 'medium', durationSec: 30, sensitivity: 5, soundEnabled: true }, score } }, state), true);
});

test('asteroid result analysis retains selectable metrics and excludes missing outcomes from statistics', async () => {
  const { CalculateScoreStatistics } = await import('../apps/rehabtrainerhub/games/asteroid-shield/scoreStatistics.ts');
  assert.deepEqual(CalculateScoreStatistics([1, 2, null, 3, 4]), {
    observations: 4, mean: 2.5, median: 2.5, sampleSd: Math.sqrt(5 / 3), minimum: 1, maximum: 4,
  });
  assert.deepEqual(CalculateScoreStatistics([null]), {
    observations: 0, mean: null, median: null, sampleSd: null, minimum: null, maximum: null,
  });
  assert.equal(CalculateScoreStatistics([2]).sampleSd, null);
});

test('asteroid preserves success/victory, raises damage/defeat into the midrange and retains mute', async () => {
  const frequencies = [];
  let contexts = 0;
  class Context {
    constructor() { contexts++; }
    destination = {}; transport = { stop() {}, cancel() {} };
    now = () => 1;
    resume = async () => {};
    close = async () => {}; dispose() {}
  }
  class PolySynth {
    connect() { return this; }
    triggerAttackRelease(frequency) { frequencies.push(frequency); }
    dispose() {}
  }
  class Limiter { connect() { return this; } dispose() {} }
  const module = { exports: {} };
  new Function('require', 'module', 'exports', ts.transpileModule(await readFile(resolve(gameRoot, 'runtime/soundManager.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(name => name.endsWith('classes.js') ? { Context, PolySynth, Limiter, Synth: class {} } : { setContext() {} }, module, module.exports);
  const sound = module.exports;
  const source = { current: { pluginAPI: { audioContext: () => { throw new Error('jsPsych owns its context'); } } } };
  sound.SetSoundEnabled(false);
  sound.PrepareAudioFeedback(source); sound.PlaySuccessSound(source);
  assert.deepEqual(frequencies, []);
  sound.SetSoundEnabled(true);
  sound.PrepareAudioFeedback(source);
  sound.PlaySuccessSound(source); sound.PlayFailureSound(source);
  sound.PlayGameEndSound('Victory', source); sound.PlayGameEndSound('Defeat', source);
  assert.deepEqual(frequencies, [523.25, 659.25, 783.99, 987.77, 739.99, 554.37,
    523.25, 659.25, 783.99, 1046.5, 880, 659.25, 440]);
  assert.equal(contexts, 1, 'Reuse the game-owned Tone context without borrowing jsPsych audio.');
  sound.SetSoundEnabled(false); sound.PlayFailureSound(source);
  assert.equal(frequencies.length, 13);
});

test('asteroid bridge binds once to the parent private port and ignores forged initialization and acknowledgements', async () => {
  const source = await readFile(resolve(gameRoot, 'runtime/hubBridge.ts'), 'utf8');
  const listeners = new Map();
  const events = [];
  const parent = {};
  const window = { parent, addEventListener: (type, handler) => listeners.set(type, handler),
    removeEventListener: type => listeners.delete(type), dispatchEvent: event => events.push(event) };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', 'window', 'document', ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(name => name.endsWith('package.json') ? { version: '2.0.1' } : { DisposeAudioFeedback() {} }, module, module.exports, window, { referrer: 'https://trainerhub.cc/' });
  module.exports.InstallHubBridge();
  assert.equal(module.exports.GetGameLanguage(), null);
  const sent = [];
  const port = { postMessage: message => sent.push(message), start: () => {}, onmessage: null };
  const event = { source: parent, origin: 'https://trainerhub.cc', ports: [port], data: {
    schema: 'trainerhub.game/v1', type: 'init', gameId: 'asteroid-shield', version: '2.0.1', sessionNonce: 'a'.repeat(64), language: 'en' } };
  for (const changes of [{ source: {} }, { origin: 'https://evil.example' }, { ports: [] },
    { data: { ...event.data, version: '1.0.0' } }, { data: { ...event.data, sessionNonce: 'invalid' } }]) {
    listeners.get('message')({ ...event, ...changes });
    assert.equal(module.exports.IsHubGame(), false);
  }
  listeners.get('message')(event);
  assert.equal(module.exports.IsHubGame(), true);
  assert.equal(module.exports.GetGameLanguage(), 'en', 'Retain init language for a provider that mounts later.');
  assert.equal(sent[0].type, 'ready');
  assert.equal(sent[0].gameId, 'asteroid-shield');
  assert.equal(listeners.has('message'), false);
  events.length = 0;
  port.onmessage({ data: { schema: 'trainerhub.game/v1', sessionNonce: 'b'.repeat(64), type: 'saved', state: 'saved' } });
  assert.equal(events.length, 0);
  port.onmessage({ data: { schema: 'trainerhub.game/v1', sessionNonce: 'a'.repeat(64), type: 'saved', state: 'error' } });
  assert.equal(events[0].detail, 'error');
  module.exports.RetryGameSave();
  module.exports.ExitGame();
  assert.deepEqual(sent.map(message => [message.type, message.sequence]), [['ready', 0], ['retry', 1], ['exit', 2]]);
});

test('mobile touch layout for asteroid-shield', async () => {
  const css = await readFile(new URL('../apps/rehabtrainerhub/games/asteroid-shield/game.css', import.meta.url), 'utf8');
  assert.match(css, /label:has\(> input\[type=checkbox\]\)\s*\{[^}]*min-height: 44px/);
  assert.match(css, /\.training-config input\[type=range\]\s*\{[^}]*min-height: 44px/);
});

test('spotlight panel clears asteroid images in a short desktop viewport', async context => {
  const { StartTour } = await import('../apps/rehabtrainerhub/games/asteroid-shield/runtime/tour.ts');
  const target = { left: 200, right: 536, width: 336, top: 80, bottom: 192 };
  let panel;
  const document = {
    createElement: () => ({
      style: {}, setAttribute() {}, append() {}, focus() {},
      getBoundingClientRect: () => ({ width: 480, height: 248 }),
    }),
    querySelector: () => ({ getBoundingClientRect: () => target }),
    body: { append(spotlight, overlay) { panel = overlay; } },
  };
  globalThis.document = document;
  globalThis.window = { innerWidth: 736, innerHeight: 455, addEventListener() {} };
  context.after(() => { delete globalThis.window; delete globalThis.document; });
  StartTour([{ target: '.mock-asteroid-group', place: 'bottom' }], { lang: 'en' });
  const top = parseFloat(panel.style.top);
  const left = parseFloat(panel.style.left);
  assert.ok(top >= 176 || top + 248 <= target.top, `panel overlaps asteroid images at top ${top}`);
  assert.ok(top >= 8 && top + 248 <= 455 - 8);
  assert.ok(left >= 8 && left + 480 <= 736 - 8);
});

test('asteroid-shield Escape routes each screen, guards repeated presses and waits for result saving', async () => {
  const read = file => readFile(new URL('../apps/rehabtrainerhub/games/asteroid-shield/' + file, import.meta.url), 'utf8');
  const source = await read('AsteroidShieldGame.tsx');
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
      data: { ...header, type: 'init', gameId: 'asteroid-shield', version, ...options } });
  };
  connect({ escapeCommand: true });
  const forward = requestId => port.onmessage({ data: { ...header, type: 'escape', requestId } });
  forward(1);
  assert.deepEqual(log.splice(0), [['ready', { escapeCommand: true }], ['escape-ack', { requestId: 1 }], ['exit', {}]]);
  const scope = {
    ...bridge, document, confirmingExit: false, phaseRef: { current: 'menu' }, pausedRef: { current: false },
    setFullscreenInterrupted() {},
    pause: () => { scope.pausedRef.current = true; log.push('pause'); },
    exitGame: () => log.push('exit'), setConfirmingExit: value => { scope.confirmingExit = value; },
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
  for (const screen of ['menu', 'rules', 'initializing']) {
    phase(screen); now += 500; key();
    assert.deepEqual(log.splice(0), ['exit'], screen);
  }
  phase('playing');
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
  assert.doesNotMatch(await read('rules/AsteroidShieldTutorial.tsx'), /event\.key === 'Escape'/);
  assert.match(source, /ref=\{retryRef\}[^>]*score-retry-button/);
  assert.match(source, /'Saving…' : '正在儲存…'/);
});

test('exiting during Asteroid Shield startup cancels a late fullscreen request', async () => {
  const source = await readFile(resolve(gameRoot, 'AsteroidShieldGame.tsx'), 'utf8');
  const tree = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations = [];
  function Visit(node) {
    if (ts.isVariableDeclaration(node) && ['startGame', 'exitGame'].includes(node.name.getText(tree))) {
      declarations.push('const ' + node.getText(tree) + ';');
    }
    ts.forEachChild(node, Visit);
  }
  Visit(tree);
  let resolveFullscreen;
  const fullscreen = new Promise(resolve => { resolveFullscreen = resolve; });
  const calls = [];
  const document = { fullscreenElement: null, exitFullscreen: async () => calls.push('leave fullscreen') };
  const scope = { useCallback: fn => fn, rendererReady: true, mountedRef: { current: true }, startGeneration: { current: 0 },
    phaseRef: { current: 'rules' }, settingsRef: { current: {} }, pausedRef: {}, jsPsychRef: {}, effectsRef: {}, appRef: {},
    jsPsychLifecycleRef: { current: { start: () => calls.push('start'), abort() {} } },
    beginPlaying() {}, enterTrainingFullscreen: () => fullscreen, SetSoundEnabled() {}, PrepareAudioFeedback() {},
    setPaused() {}, setConfirmingExit() {}, onExit: () => calls.push('exit'), document,
  };
  const [start, exit] = runInNewContext(declarations.join('\n') + '\n[startGame, exitGame]', scope);
  const pending = start();
  exit();
  document.fullscreenElement = {};
  resolveFullscreen();
  await pending;
  assert.deepEqual(calls, ['exit', 'leave fullscreen']);
});
