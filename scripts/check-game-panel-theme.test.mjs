import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';

const gamesRoot = new URL('../apps/rehabtrainerhub/games/', import.meta.url);
const Read = path => readFile(new URL(path, gamesRoot), 'utf8');
const games = ['drawing-defense', 'memory-match', 'ufov', 'attention-network-task', 'attentional-blink', 'continuous-performance',
  'digit-span', 'divided-attention', 'flanker', 'hex-schulte', 'letter-memory', 'n-back', 'number-letter', 'plus-minus', 'sart',
  'schulte-grid', 'time-perception', 'antisaccade', 'card-sorting', 'go-nogo', 'keep-track', 'pattern-memory', 'reaction-time',
  'simon-says', 'simon-task', 'spatial-span', 'stop-signal', 'stroop', 'tower-of-london', 'whack-a-mole',
  'connect4', 'dots-and-boxes', 'hex', 'tic-tac-toe', 'lights-out', 'maze', 'minesweeper', 'sliding-puzzle', 'sudoku', 'complex-search', 'conjunction-search', 'popout-search',
  'brake-reaction', 'every-ball-response', 'exploratory-saccade', 'gabor-patching', 'hart-chart', 'moving-card', 'reading-training', 'asteroid-shield',
  'driving-rehab', 'gesture-battler', 'motor-cortex-rehab', 'oculomotor-training', 'seagull-flight', 'tongue-catch',
  'digit-search', 'glyph-discrimination', 'line-orientation', 'visual-perception'];
// These keep their own warm palette on :root, so the whole game turns dark.
const fullThemeGames = ['errands-along-the-way', 'find-the-word', 'daily-machines', 'hear-read', 'remember-name', 'story-recall'];
const panels = ['.game-settings-dialog', '.training-panel', '.game-tour', '.game-tour-spotlight', '.experiment-container',
  '.game-interrupt-overlay', '.game-interrupt-panel'];
// Cards a game shows between rounds or parts of the session, and the drawing tutorial's back button.
const ownPanels = { 'drawing-defense': '.drawing-tutorial-navigation', 'hex-schulte': '.hex-interlude',
  'schulte-grid': '.schulte-interlude', 'time-perception': '.time-intro',
  'complex-search': '.search-rest', 'conjunction-search': '.search-rest', 'popout-search': '.search-rest',
  // These results, and brake-reaction's paused screen, are not inside .experiment-container.
  'brake-reaction': ['.brake-reaction-phase-results', '.brake-reaction-phase-paused'], 'driving-rehab': '.experiment-results',
  'hart-chart': '.hart-qr-dialog', 'seagull-flight': '.seagull-calibration-card', 'tongue-catch': '.tongue-calibration-card',
  'gesture-battler': ['.gesture-calibration-card', '.gesture-loading-card', '.gesture-error-overlay', '.gesture-orientation-gate'],
  // Nothing is practised behind these four results, so the whole results page takes the panel colours.
  'digit-search': '.digit-search-phase-results', 'glyph-discrimination': '.glyph-phase-results',
  'line-orientation': '.line-orientation-phase-results', 'visual-perception': '.visual-perception-phase-results' };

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
    assert.deepEqual(selector.replace(dark, '$1').split(',').map(part => part.trim()).sort(),
      [...panels, ...[ownPanels[game] ?? []].flat()].sort(), `${game}: only the panels change, never the play screen`);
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

const pauseRow = { 'brake-reaction': 'config-actions', 'digit-search': 'config-actions', 'glyph-discrimination': 'config-actions',
  'line-orientation': 'pause-actions', 'visual-perception': 'config-actions' };

test('UX-930 phone panels keep a button group on one line and wrap only when it cannot fit', async () => {
  for (const game of games) {
    const css = await Promise.all(['rules.css', 'results.css', 'game.css'].map(file => Read(`${game}/${file}`)));
    const [rules, results, base] = css;
    assert.doesNotMatch(rules, /\.training-config-navigation-buttons \{[^}]*flex-direction: column/, game);
    assert.doesNotMatch(results, /\.score-actions[^{}]*\{[^}]*(flex-direction: column|width: 100%)/, game);
    assert.doesNotMatch(base, /\.game-interrupt-panel button \{[^}]*width: 100%/, game);
    for (const [source, selector] of [[rules, '\\.training-config-navigation-buttons \\.config-start-btn'],
      [results, '\\.score-actions button'], [base, `\\.game-interrupt-panel ${pauseRow[game] ? `\\.${pauseRow[game]} ` : ''}button`]]) {
      assert.match(source, new RegExp(`${selector} \\{ ${shared.source}`), `${game}: ${selector}`);
    }
    // These keep their pause buttons in their own row, so nothing else shares their line.
    if (!pauseRow[game]) assert.match(base, /\.game-interrupt-panel > :not\(button\) \{ flex: 0 0 100%; \}/, game);
  }
  // A phone tutorial card keeps its three buttons on one line. The first three games of UX-910 are not part of that change.
  // brake-reaction's card already has 12px of padding on a phone.
  for (const game of games.slice(3).filter(name => name !== 'brake-reaction')) {
    assert.match(await Read(`${game}/game.css`), /@media \(max-width: 639px\) \{ \.game-tour \{ padding: 16px; \} \}/, game);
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
  const following = [...games, ...fullThemeGames];
  // These three already keep their canvas colours in runtime/theme.ts.
  const ownThemeModule = ['gabor-patching', 'moving-card', 'reading-training'];
  const sources = await Promise.all(following.map(game => Read(`${game}/runtime/${ownThemeModule.includes(game) ? 'panelTheme' : 'theme'}.ts`)));
  assert.equal(new Set(sources).size, 1, 'every copy matches');
  for (const game of following) {
    const bridge = await Read(`${game}/runtime/hubBridge.ts`);
    assert.match(bridge, /window\.dispatchEvent\(new CustomEvent\('game:theme', \{ detail: message\.theme \}\)\);/, game);
    const main = await Read(`${game}/main.tsx`);
    assert.ok(main.indexOf('InstallPanelTheme();') > 0 && main.indexOf('InstallPanelTheme();') < main.indexOf('InstallHubBridge();'), game);
  }
  for (const game of fullThemeGames) {
    const css = await Read(`${game}/game.css`);
    assert.doesNotMatch(css, /prefers-color-scheme/, game);
    assert.match(css, /:root \{\s*color-scheme: light;/, game);
    assert.match(css, /:root\[data-theme="dark"\] \{\s*color-scheme: dark;/, game);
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

test('the stop-signal rest card shows its shapes in the colours of the play screen', async () => {
  const css = await Read('stop-signal/game.css');
  assert.match(css, /--shape-ink: var\(--heading\);[\s\S]*?\.stop-signal-guide-shape \{[^}]*fill: var\(--shape-ink\);/);
  assert.match(css, /\.stop-signal-rest \.stop-signal-guide \{[^}]*background: var\(--game-background\);/);
});

test('the between-part cards keep the last result 24px apart from what comes next', async () => {
  for (const [game, card] of [['spatial-span', 'spatial-span-intro'], ['tower-of-london', 'tower-intro']]) {
    assert.match(await Read(`${game}/game.css`), new RegExp(`\\.${card} \\.training-config-summary-item \\{ margin-bottom: 24px; \\}`), game);
  }
});

test('the search rest card takes the panel text colour and keeps its buttons on one line on a phone', async () => {
  for (const game of ['complex-search', 'conjunction-search', 'popout-search']) {
    const css = await Read(`${game}/game.css`);
    assert.match(css, /\.search-rest \{[^}]*background: var\(--surface\); color: var\(--text\);/, game);
    assert.match(css, /@media \(max-width: 639px\) \{\s*\.search-rest \{ flex-direction: row; flex-wrap: wrap; align-content: safe center; column-gap: 8px; \}\s*\.search-rest > :not\(button\) \{ flex: 0 0 100%; \}\s*\.search-rest button \{ flex: 1 1 0; min-width: max-content; white-space: nowrap; min-height: 48px; \}\s*\}/, game);
  }
});

test('the gesture and tongue cards take the panel text colour', async () => {
  assert.match(await Read('gesture-battler/game.css'), /\.gesture-loading-card \{[^}]*color: var\(--text\);/);
  assert.match(await Read('tongue-catch/game.css'), /\.tongue-calibration-card \{[^}]*color: var\(--text\);/);
  assert.match(await Read('hart-chart/styles/hart-chart.css'), /\.hart-qr-dialog \{[^}]*background: var\(--surface\);[^}]*color: var\(--text\);/);
});

test('the brake-reaction panels take the panel text colour and its feedback card has a surface', async () => {
  const css = await Read('brake-reaction/game.css');
  assert.match(css, /\.training-panel, \.brake-reaction-phase-results, \.brake-reaction-phase-paused \{ color: var\(--text\); \}/);
  assert.match(css, /\.training-panel\.round-feedback \{ background: var\(--surface\); \}/);
});

test('line-orientation keeps its two pause buttons side by side at every width', async () => {
  const css = await Read('line-orientation/game.css');
  assert.match(css, /^\.pause-actions \{ display: flex; flex-wrap: wrap; gap: 8px; margin-top: 24px; \}$/m);
  assert.match(css, /^\.pause-actions button \{ flex: 1 1 0; min-width: max-content; \}$/m);
});

test('line-orientation results follow the theme while its fields keep their own colours', async () => {
  const css = await Read('line-orientation/game.css');
  assert.doesNotMatch(css, /\.experiment-results\[data-mode/);
  assert.match(css, /^\.stimulus-dark \{\s*--field: #0a0a0a;/m);
  assert.match(css, /^\.stimulus-light \{\s*--field: #fff;/m);
});

test('the three sensor results pages take the panel text colour', async () => {
  for (const game of ['gesture-battler', 'motor-cortex-rehab', 'seagull-flight']) {
    assert.match(await Read(`${game}/game.css`), /^\.experiment-container \{ color: var\(--text\); \}$/m, game);
  }
});

test('the four board activities that call your pieces blue draw them blue', async () => {
  const pieces = { connect4: ['.c4-slot[data-mark="P"]::after, .c4-disc-icon[data-mark="P"]'], hex: ['.hx-edge-icon', '.hx-edge-player', '.hx-cell[data-mark="P"] .hx-face', '.hx-stone-icon[data-mark="P"]'],
    'dots-and-boxes': ['.db-box[data-owner="P"] .db-box-mark', '.db-line[data-owner="P"] .db-stroke', '.db-mark-icon[data-owner="P"]'], maze: ['.mz-player::before'] };
  for (const [game, selectors] of Object.entries(pieces)) {
    assert.match(await Read(`${game}/rules/tutorialSteps.ts`), /藍色/, `${game} text`);
    const css = await Read(`${game}/game.css`);
    assert.match(css, /--player: #005eb8;/, game);
    for (const selector of selectors) {
      const rule = css.slice(css.indexOf(`\n${selector} {`)).match(/\{[^}]*\}/)[0];
      assert.ok(css.includes(`\n${selector} {`) && rule.includes('var(--player)') && !rule.includes('var(--primary'), `${game} ${selector}`);
    }
  }
});
