import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const root = resolve(import.meta.dirname, '..');
const css = readFileSync(resolve(root, 'apps/rehabtrainerhub/app/globals.css'), 'utf8');

test('the Hub can render its existing navigation and search symbols without Google Fonts', () => {
  const fontFace = [...css.matchAll(/@font-face\s*\{([^}]+)\}/g)]
    .find(([, declarations]) => declarations.includes('Material Symbols Outlined'))?.[1];
  assert.ok(fontFace, 'Critical icons need a bundled font face when external font services are blocked.');
  const path = fontFace.match(/url\(['"]?(\/fonts\/[^)'"\s]+)/)?.[1];
  assert.ok(path, 'Icon font must be served by this site.');
  const file = resolve(root, 'apps/rehabtrainerhub/public', path.slice(1));
  assert.ok(existsSync(file), 'The font URL must resolve to a shipped file.');
  const bytes = readFileSync(file);
  assert.equal(bytes.toString('ascii', 0, 4), 'wOF2');
  assert.ok(bytes.length < 100_000, 'Only the Hub icon subset belongs in the initial UI.');
  const layout = readFileSync(resolve(root, 'apps/rehabtrainerhub/app/layout.tsx'), 'utf8');
  assert.doesNotMatch(layout, /https:\/\/fonts\.googleapis\.com[^"\n]*Material\+Symbols/,
    'The same icon face must not race an external stylesheet.');
});

test('Hub beige and dark palettes cover the same roles and meet contrast thresholds', () => {
  const palettes = [...css.matchAll(/:root(?:\[data-theme="dark"\])?\s*\{([^{}]*)\}/g)]
    .map(match => Object.fromEntries([...match[1].matchAll(/--([\w-]+): (#[a-f0-9]{6}|oklch\([^;)]+\));/g)].map(([, key, value]) => [key, value])))
    .filter(tokens => tokens.background);
  assert.equal(palettes.length, 4);
  for (const [index, tokens] of palettes.entries()) {
    assert.deepEqual(Object.keys(tokens).sort(), Object.keys(palettes[0]).sort());
    const linear = Object.fromEntries(Object.entries(tokens).map(([key, value]) => {
      const rgb = value.startsWith('#')
        ? value.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
        : ToSrgb(...value.match(/[\d.]+/g).map((v, i) => Number(v) / (i === 0 ? 100 : 1)));
      return [key, rgb];
    }));
    if (index >= 2) {
      for (const [key, rgb] of Object.entries(linear)) {
        const expected = palettes[index - 2][key].slice(1).match(/../g).map(value => parseInt(value, 16));
        const actual = rgb.map(v => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)));
        assert.deepEqual(actual, expected, key + ' OKLCH must match its hex fallback');
      }
    }
    for (const surface of ['background', 'surface', 'surface-muted', 'surface-strong']) {
      const [r, g, b] = linear[surface];
      assert.ok(r > g && g > b, surface);
      for (const [key, minimum] of [['text', 7], ['text-muted', 4.5], ['border', 3], ['border-strong', 3], ['focus', 3]]) {
        assert.ok(Contrast(linear[key], linear[surface]) >= minimum, key + ' on ' + surface);
      }
    }
    for (const surface of ['background', 'surface']) {
      const ratio = Contrast(linear['text-subtle'], linear[surface]);
      assert.ok(ratio >= 4.5 && ratio < Contrast(linear['text-muted'], linear[surface]));
    }
    const noteInk = css.match(/\.lobby-start-note\s*\{[^}]*color: var\(--([\w-]+)\)/)?.[1];
    assert.equal(noteInk, 'text-muted');
    assert.match(css, /\.lobby-guide-details summary\s*\{[^}]*min-height: 44px;[^}]*color: var\(--text-muted\)/);
    for (const surface of ['background', 'surface']) assert.ok(Contrast(linear[noteInk], linear[surface]) >= 4.5);
    if (index % 2) assert.ok(Contrast(linear.text, linear.background) >= 7);
    assert.ok(Contrast(linear['text-on-accent'], linear.primary) >= 4.5);
    for (const key of ['success', 'error', 'gold', 'warning', 'accent-blue']) assert.ok(Contrast(linear[key], linear.surface) >= 4.5, key);
  }
});

test('Hub styles exclude pure white surfaces', () => {
  for (const folder of ['apps/rehabtrainerhub/app', 'packages/ui/src']) {
    const files = readdirSync(resolve(root, folder), { recursive: true }).filter(path => path.endsWith('.css'));
    for (const path of files) {
      const source = readFileSync(resolve(root, folder, path), 'utf8');
      const surfaces = source.replace(/:root\[data-theme="dark"\]\s*\{[^}]+\}/g, block =>
        block.replace(/--(?:heading|text):\s*(?:#ffffff|oklch\(100% 0 0\));/gi, ''));
      assert.doesNotMatch(surfaces, /(?:#fff(?:fff)?\b|:\s*white\s*;|rgba?\(255[, ]+255[, ]+255|oklch\(100% 0 0\))/i, path);
    }
  }
});

test('standalone guide and prompt-copy buttons offer at least a 44px touch height', () => {
  for (const selector of ['.lobby-guide-link', '.developer-prompt-output button']) {
    const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, selectors]) => selectors.split(',').some(value => value.trim() === selector))
      .map(([, , declarations]) => declarations).join('\n');
    assert.match(rule, /(?:min-height|height):\s*(?:4[4-9]|[5-9]\d)px;/, selector);
    assert.doesNotMatch(rule, /(?:^|;)\s*(?:min-height|height):\s*(?:[0-3]?\d|4[0-3])px;/, selector);
  }
  const authCss = readFileSync(resolve(root, 'packages/ui/src/components/AuthPanel.css'), 'utf8');
  for (const selector of ['.auth-button', '.auth-link-button']) {
    const declarations = authCss.match(new RegExp(selector.replaceAll('.', '\\.') + '\\s*\\{([^}]+)\\}'))?.[1] || '';
    assert.match(declarations, /min-height:\s*44px;/, `${selector} is a standalone touch action`);
  }
});

test('Chinese developer headings use readable multi-line leading and moderate tracking', () => {
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selector]) => selector.trim() === '.developer-hero h1:lang(zh)')
    .map(([, , declarations]) => declarations).join('\n');
  assert.ok(rules, 'Chinese headings need their own metrics instead of compressed Latin display type.');
  assert.match(rules, /line-height:\s*1\.(?:[2-9]\d*|1[5-9]\d*);/);
  assert.match(rules, /letter-spacing:\s*(?:0|-(?:0\.)?0(?:0\d*|1[0-5]?))em;/);
});

function ToSrgb(lightness, chroma, hue) {
  const a = chroma * Math.cos(hue * Math.PI / 180);
  const b = chroma * Math.sin(hue * Math.PI / 180);
  const l = (lightness + .3963377774 * a + .2158037573 * b) ** 3;
  const m = (lightness - .1055613458 * a - .0638541728 * b) ** 3;
  const s = (lightness - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
    -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
}

function Contrast(first, second) {
  const luminance = color => color[0] * .2126 + color[1] * .7152 + color[2] * .0722;
  const a = luminance(first), b = luminance(second);
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}

test('the header cycles device themes and the head applies the saved choice before paint', async () => {
  const app = resolve(root, 'apps/rehabtrainerhub/app');
  for (const [file, name] of [['en', 'en'], ['zh-TW', 'zhTW']]) {
    const dictionary = (await import(`../apps/rehabtrainerhub/app/i18n/${file}.ts`))[name];
    const labels = dictionary.hubUi.navigation.themeLabels;
    assert.deepEqual(Object.keys(labels), ['system', 'light', 'dark']);
    assert.equal(new Set(Object.values(labels)).size, 3);
    assert.ok(Object.values(labels).every(label => label.trim().length > 0));
  }
  const { themeScript } = await import('../apps/rehabtrainerhub/app/hubTheme.ts');
  const layout = readFileSync(resolve(app, 'layout.tsx'), 'utf8');
  assert.match(layout, /<head>[\s\S]*?<script[^>]*themeScript[\s\S]*?<\/head>/);
  const button = readFileSync(resolve(app, 'ThemeButton.tsx'), 'utf8');
  assert.match(button, /aria-label=\{label\}/);
  assert.match(button, /'system', 'light', 'dark'/);
  assert.match(readFileSync(resolve(app, 'HubNavigation.tsx'), 'utf8'), /<ThemeButton /);
  const media = new EventTarget();
  media.matches = true;
  const window = new EventTarget();
  const document = { documentElement: { dataset: {} }, getElementById: () => ({}) };
  let stored = 'light';
  const storage = { getItem: () => stored, setItem: (_, mode) => { stored = mode; } };
  new Function('window', 'document', 'matchMedia', 'localStorage', themeScript)(window, document, () => media, storage);
  const html = document.documentElement.dataset;
  assert.equal(html.theme, 'light');
  for (const mode of ['dark', 'system']) {
    window.dispatchEvent(new CustomEvent('hub-theme-change', { detail: mode }));
    assert.equal(html.theme, 'dark');
    assert.equal(stored, mode);
  }
  media.matches = false;
  media.dispatchEvent(new Event('change'));
  assert.equal(html.theme, 'light');
  assert.equal(html.themePreference, 'system');
  storage.getItem = storage.setItem = () => { throw Error('unavailable'); };
  new Function('window', 'document', 'matchMedia', 'localStorage', themeScript)(window, document, () => media, storage);
  window.dispatchEvent(new CustomEvent('hub-theme-change', { detail: 'dark' }));
  assert.equal(html.theme, 'dark');
});

test('category labels and filled controls retain contrast in both Hub palettes', () => {
  const catalog = readFileSync(resolve(root, 'apps/rehabtrainerhub/games/catalog.ts'), 'utf8');
  assert.match(css, /\.recent-module-grid > \.module-card\s*\{[^}]*--category-fill-lift: 0%/);
  assert.match(css, /\.module-category-tag\s*\{[^}]*background: var\(--trainer-color\);[^}]*color: var\(--category-ink\)/);
  const themes = [...catalog.matchAll(/colors: \{ primary: '(#[\da-f]+)', dark: '(#[\da-f]+)'/g)];
  assert.ok(themes.length >= 4);
  const rgb = hex => hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255);
  const mix = (first, second, ratio) => first.map((v, i) => v * (1 - ratio) + second[i] * ratio);
  const linear = color => color.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  const palettes = css.split('@supports (color: oklch')[0].split(':root[data-theme="dark"]');
  for (const palette of palettes) {
    const token = name => rgb(palette.match(new RegExp('--' + name + ': (#[a-f0-9]+);'))[1]);
    const lift = Number(palette.match(/--category-lift: (\d+)%/)[1]) / 100;
    for (const [, base, emphasis] of themes) {
      const fill = rgb(base);
      const ink = palette.includes('--category-ink: var(--heading)') ? token('heading') : token('text-on-accent');
      assert.ok(Contrast(linear(fill), linear(ink)) >= 4.5, base);
      assert.ok(Contrast(linear(rgb(emphasis)), linear(ink)) >= 4.5, emphasis);
      assert.ok(Contrast(linear(token('focus')), linear(token('surface'))) >= 3);
      assert.ok(Contrast(linear(token('border-strong')), linear(token('surface'))) >= 3);
      const [r, g, b] = linear(rgb(emphasis));
      const l = Math.cbrt(.4122214708*r + .5363325363*g + .0514459929*b);
      const m = Math.cbrt(.2119034982*r + .6806995451*g + .1073969566*b);
      const v = Math.cbrt(.0883024619*r + .2817188376*g + .6299787005*b);
      const lightness = .2104542553*l + .793617785*m - .0040720468*v;
      const a = 1.9779984951*l - 2.428592205*m + .4505937099*v;
      const bAxis = .0259040371*l + .7827717662*m - .808675766*v;
      const hue = Math.atan2(bAxis, a);
      const liftedHue = Math.atan2(bAxis*(1-lift), a*(1-lift));
      assert.ok(Math.abs(liftedHue-hue)*180/Math.PI <= 12);
      const label = ToSrgb(lightness*(1-lift)+lift, Math.hypot(a,bAxis)*(1-lift), liftedHue*180/Math.PI);
      assert.ok(Contrast(label, linear(mix(token('surface'), fill, .12))) >= 4.5, emphasis);
    }
  }
  assert.match(css, /\.lobby-page\s*\{[^}]*--category-fill-lift: 0%;/);
  assert.match(css, /color-mix\(in oklab, var\(--trainer-color-dark\), var\(--heading\) var\(--category-lift\)\)/);
});

test('light Hub surfaces use low-glare cream and match the install and browser colors', () => {
  const palette = css.match(/:root\s*\{([^}]+)/)[1];
  const token = name => palette.match(new RegExp('--' + name + ': (#[a-f0-9]+);'))[1];
  assert.equal(token('background'), '#f8f3e7');
  for (const role of ['background', 'surface', 'surface-muted', 'surface-strong']) {
    const linear = token(role).slice(1).match(/../g).map(pair => ((parseInt(pair, 16) / 255 + .055) / 1.055) ** 2.4);
    assert.ok(Contrast(linear, [0, 0, 0]) * .05 - .05 <= .93, role);
  }
  const manifest = JSON.parse(readFileSync(resolve(root, 'apps/rehabtrainerhub/public/manifest.webmanifest')));
  assert.equal(manifest.background_color, token('background'));
  assert.equal(manifest.theme_color, token('surface'));
  for (const file of ['layout.tsx', 'hubTheme.ts']) {
    assert.ok(readFileSync(resolve(root, 'apps/rehabtrainerhub/app', file), 'utf8').includes(token('surface')), file);
  }
});

test('desktop filter labels wrap between words and the panel scrolls inside the viewport', () => {
  assert.match(css, /\.filter-panel\s*\{[^}]*max-height:\s*calc\(100dvh - var\(--filter-panel-top[^}]*overflow-y:\s*auto;[^}]*overscroll-behavior:\s*contain;/);
  assert.match(css, /\.filter-option > span,\s*\.filter-category-name\s*\{[^}]*hyphens: none;[^}]*overflow-wrap: normal;[^}]*word-break: normal;/);
  assert.match(css, /@container lobby-results \(min-width: 948px\)/);
});

test('phone tabs have a local filled glyph for the active route', () => {
  const source = readFileSync(resolve(root, 'apps/rehabtrainerhub/app/HubNavigation.tsx'), 'utf8');
  assert.match(source, /isActive && <svg aria-hidden="true" className="hub-nav-filled-icon"/);
  assert.match(source, /<path d=\{filledNavigationPaths\[href\]\}/);
});
