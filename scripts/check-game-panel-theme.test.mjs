import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';

const gamesRoot = new URL('../apps/rehabtrainerhub/games/', import.meta.url);
const Read = path => readFile(new URL(path, gamesRoot), 'utf8');
const games = ['drawing-defense', 'memory-match', 'ufov'];
const panels = ['.game-settings-dialog', '.training-panel', '.game-tour', '.game-tour-spotlight', '.experiment-container',
  '.game-interrupt-overlay', '.game-interrupt-panel'];

function ParseColor(value, tokens) {
  const mix = /^color-mix\(in srgb, (.+?) (\d+)%, (.+)\)$/.exec(value);
  if (mix) {
    const [first, second] = [ParseColor(mix[1], tokens), ParseColor(mix[3], tokens)];
    return first.map((channel, index) => channel * mix[2] / 100 + second[index] * (1 - mix[2] / 100));
  }
  const reference = /^var\((--[\w-]+)\)$/.exec(value);
  if (reference) return ParseColor(tokens[reference[1]], tokens);
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  assert.ok(hex, `unsupported colour: ${value}`);
  return [0, 2, 4].map(offset => parseInt(hex[1].slice(offset, offset + 2), 16));
}

function Contrast(first, second) {
  const Luminance = color => color.map(channel => channel / 255)
    .map(channel => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const [low, high] = [Luminance(first), Luminance(second)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

async function ReadThemes(game) {
  const source = (await Read(`${game}/theme.css`)).replace(/\/\*[\s\S]*?\*\//g, '');
  const dark = /:root\[data-theme="dark"\] :is\(([^()]*)\)/;
  const rules = [...source.matchAll(/([^{}@]+)\{([^{}]*)\}/g)];
  assert.equal(rules.length, 2, `${game}: one light and one dark block`);
  return rules.map(([, selector, body], index) => {
    if (index) assert.match(selector, dark, `${game}: dark follows the chosen theme`);
    assert.deepEqual(selector.replace(dark, '$1').split(',').map(part => part.trim()).filter(part => part !== '.drawing-tutorial-navigation'),
      panels, `${game}: only the panels change, never the play screen`);
    const tokens = Object.fromEntries(body.split(';').map(line => line.split(':').map(part => part.trim()))
      .filter(([name]) => name));
    assert.equal(tokens['color-scheme'], index ? 'dark' : 'light', `${game}: native controls follow`);
    return tokens;
  });
}

test('UX-910 the panels use a warm low-glare palette with a readable dark mode', async () => {
  for (const game of games) {
    const main = await Read(`${game}/main.tsx`);
    assert.ok(main.indexOf("'./theme.css'") > main.indexOf("'./results.css'"), `${game}: theme.css comes last`);
    const themes = await ReadThemes(game);
    for (const [index, tokens] of themes.entries()) {
      const mode = `${game} ${index ? 'dark' : 'light'}`;
      const Color = name => ParseColor(tokens[name], tokens);
      const Check = (fore, back, minimum) => assert.ok(Contrast(Color(fore), Color(back)) >= minimum,
        `${mode}: ${fore} on ${back} is ${Contrast(Color(fore), Color(back)).toFixed(2)}, needs ${minimum}`);
      for (const back of ['--background', '--surface']) {
        const [red, green, blue] = Color(back);
        assert.ok(red < 255 && red >= green && green >= blue, `${mode}: ${back} is warm, not white, gray or green`);
        for (const fore of ['--text', '--heading', '--text-muted', '--primary', '--error', '--success']) Check(fore, back, 4.5);
        for (const fore of ['--border', '--border-strong']) Check(fore, back, 3);
      }
      for (const fore of ['--text', '--heading', '--text-muted', '--primary']) Check(fore, '--primary-soft', 4.5);
      for (const back of ['--primary', '--primary-hover']) Check('--text-on-accent', back, 4.5);
    }
  }
});

test('the drawing tutorial back button takes the panel surface', async () => {
  const tutorial = await Read('drawing-defense/rules/DrawingDefenseTutorial.tsx');
  assert.doesNotMatch(tutorial, /rgba\(255,255,255,0\.9\)/);
  assert.match(await Read('drawing-defense/theme.css'), /\.drawing-tutorial-navigation/);
});

test('UX-911 the two activities carry their descriptive Chinese names everywhere players see them', async () => {
  const registry = JSON.parse(await readFile(new URL('../packages/ui/src/officialGameReleases.json', import.meta.url), 'utf8'));
  for (const [game, title, key] of [['drawing-defense', '畫圖守城', 'training.drawing.title'], ['memory-match', '翻牌配對', 'game.title']]) {
    assert.equal(registry[game].name, title);
    assert.equal(JSON.parse(await Read(`${game}/public/game.json`)).copy['zh-TW'].title, title);
    assert.match(await Read(`${game}/index.html`), new RegExp(`<title>${title}</title>`));
    assert.match(await Read(`${game}/i18n/zh.ts`), new RegExp(`${key.replaceAll('.', '\\.')}.{1,4}${title}`));
  }
});

test('UX-912 a short window gets a wider instruction panel so it clears the ufov answers', async () => {
  assert.match(await Read('ufov/game.css'),
    /@media \(max-height: 480px\) and \(min-width: 640px\) \{\s*\.game-tour \{ width: min\(calc\(100% - 16px\), 44rem\); \}/);
});

const shared = /flex: 1 1 0; min-width: max-content;[^}]*white-space: nowrap;/;

test('UX-930 phone panels keep a button group on one line and wrap only when it cannot fit', async () => {
  for (const game of games) {
    const css = await Promise.all(['rules.css', 'results.css', 'game.css'].map(file => Read(`${game}/${file}`)));
    const [rules, results, base] = css;
    assert.doesNotMatch(rules, /\.training-config-navigation-buttons \{[^}]*flex-direction: column/, game);
    assert.doesNotMatch(results, /\.score-actions[^{}]*\{[^}]*(flex-direction: column|width: 100%)/, game);
    assert.doesNotMatch(base, /\.game-interrupt-panel button \{[^}]*width: 100%/, game);
    for (const [source, selector] of [[rules, '\\.training-config-navigation-buttons \\.config-start-btn'],
      [results, '\\.score-actions button'], [base, '\\.game-interrupt-panel button']]) {
      assert.match(source, new RegExp(`${selector} \\{ ${shared.source}`), `${game}: ${selector}`);
    }
    assert.match(base, /\.game-interrupt-panel > :not\(button\) \{ flex: 0 0 100%; \}/, game);
  }
});

test('UX-931 the ufov settings show one activity card per line on a phone', async () => {
  assert.match(await Read('ufov/rules.css'), /@media \(max-width: 639px\) \{[\s\S]*?\.ufov-options-subtestId \{ grid-template-columns: minmax\(0, 1fr\); \}/);
});

test('UX-932 the ufov settings scroll area shows a brown ring, and only for focus', async () => {
  assert.match(await Read('ufov/rules.css'), /\.ufov-phase-menu \.training-config-body:focus-visible \{ outline: 2px solid var\(--primary\); outline-offset: -2px; \}/);
});

test('UX-933 the ufov settings window opens on its title, which draws no ring', async () => {
  const game = await Read('ufov/UfovGame.tsx');
  assert.match(game, /<h2 id="ufov-settings-title" ref=\{settingsTitleRef\} tabIndex=\{-1\}>/);
  assert.match(game, /dialogRef\.current\?\.showModal\(\);\s*\/\/[^\n]*\n\s*settingsTitleRef\.current\?\.focus\(\);/);
  assert.match(await Read('ufov/rules.css'), /#ufov-settings-title:focus \{ outline: none; \}/);
});

test('UX-934 a game takes the Hub theme and follows the device when opened on its own', async () => {
  const overlay = await readFile(new URL('../apps/rehabtrainerhub/app/train/R2GameOverlay.tsx', import.meta.url), 'utf8');
  assert.match(overlay, /sessionNonce: nonce, language, theme: document\.documentElement\.dataset\.theme, escapeCommand: true/);
  const sources = await Promise.all(games.map(game => Read(`${game}/runtime/theme.ts`)));
  assert.equal(new Set(sources).size, 1, 'the three copies match');
  for (const game of games) {
    const bridge = await Read(`${game}/runtime/hubBridge.ts`);
    assert.match(bridge, /window\.dispatchEvent\(new CustomEvent\('game:theme', \{ detail: message\.theme \}\)\);/, game);
    const main = await Read(`${game}/main.tsx`);
    assert.ok(main.indexOf('InstallPanelTheme();') > 0 && main.indexOf('InstallPanelTheme();') < main.indexOf('InstallHubBridge();'), game);
  }
  const Start = deviceDark => {
    const window = new EventTarget();
    const media = Object.assign(new EventTarget(), { matches: deviceDark });
    window.matchMedia = () => media;
    const document = { documentElement: { dataset: {} } };
    const code = stripTypeScriptTypes(sources[0]).replace('export function', 'function');
    new Function('window', 'document', `${code}\nInstallPanelTheme();`)(window, document);
    return {
      theme: () => document.documentElement.dataset.theme,
      hub: detail => window.dispatchEvent(new CustomEvent('game:theme', { detail })),
      device: dark => { media.matches = dark; media.dispatchEvent(new Event('change')); },
    };
  };
  const alone = Start(true);
  assert.equal(alone.theme(), 'dark');
  alone.hub(undefined);
  assert.equal(alone.theme(), 'dark', 'an older or standalone host names no theme');
  alone.device(false);
  assert.equal(alone.theme(), 'light');
  const inHub = Start(true);
  inHub.hub('light');
  assert.equal(inHub.theme(), 'light', 'the Hub choice wins over a dark device');
  inHub.device(true);
  assert.equal(inHub.theme(), 'light', 'a later device change does not undo it');
  const odd = Start(false);
  odd.hub('purple');
  assert.equal(odd.theme(), 'light', 'unknown values are ignored');
});
