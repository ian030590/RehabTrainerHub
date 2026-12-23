import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import postcss from 'postcss';

const stylesheets = new Map();

function CheckStyle(path, scope, selector, property, expected) {
  if (!stylesheets.has(path)) {
    const css = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
    stylesheets.set(path, postcss.parse(css));
  }
  let actual;
  stylesheets.get(path).walkRules(rule => {
    if (!rule.selectors.some(item => item.trim().replace(/\s+/g, ' ') === selector)) return;
    const conditions = [];
    for (let parent = rule.parent; parent?.type === 'atrule'; parent = parent.parent) {
      conditions.unshift('@' + parent.name + ' ' + parent.params);
    }
    if (conditions.join(' / ') !== scope) return;
    for (const item of rule.nodes) {
      if (item.type === 'decl' && item.prop === property) actual = item.value;
    }
  });
  assert.equal(actual, expected, selector + ' ' + property);
}

test("UX-655 Hub styles body font-weight", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", "body", "font-weight", "500");
});

test("UX-658 Hub styles h1 font-weight", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", "h1", "font-weight", "700");
});

test("UX-660 AuthPanel .auth-button font-size", () => {
  CheckStyle("packages/ui/src/components/AuthPanel.css", "", ".auth-button", "font-size", "calc(16px * var(--ui-font-scale, 1))");
});

test("UX-662 AuthPanel .auth-sensitive-warning margin", () => {
  CheckStyle("packages/ui/src/components/AuthPanel.css", "", ".auth-sensitive-warning", "margin", "12px 0");
});

test("UX-663 AuthPanel .auth-button padding", () => {
  CheckStyle("packages/ui/src/components/AuthPanel.css", "", ".auth-button", "padding", "calc(8px * var(--ui-font-scale, 1)) calc(14px * var(--ui-font-scale, 1))");
});

test("UX-666 AuthPanel .auth-account-dialog width", () => {
  CheckStyle("packages/ui/src/components/AuthPanel.css", "", ".auth-account-dialog", "width", "min(calc(480px * var(--ui-font-scale, 1)), 100%)");
});

test("UX-668 AuthPanel .auth-provider-mark object-fit", () => {
  CheckStyle("packages/ui/src/components/AuthPanel.css", "", ".auth-provider-mark", "object-fit", "contain");
});

test("UX-670 AuthPanel .auth-section-heading margin", () => {
  CheckStyle("packages/ui/src/components/AuthPanel.css", "", ".auth-section-heading", "margin", "22px 0 0");
});

test("UX-671 Hub styles .hub-footer-inner width", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".hub-footer-inner", "width", "min(100%, var(--page-max))");
});

test("UX-673 Hub styles .account-popover border-radius", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".account-popover", "border-radius", "var(--radius-xl)");
});

test("UX-675 Hub styles .about-site-section p:last-child color", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".about-site-section p:last-child", "color", "var(--text-subtle)");
});

test("UX-679 Hub styles .account-avatar width", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".account-avatar", "width", "32px");
});

test("UX-681 Hub styles .training-overlay width", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".training-overlay", "width", "100vw");
});

test("UX-683 Hub styles .module-card-footer button padding", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".module-card-footer button", "padding", "10px 12px");
});

test("UX-685 Hub styles .embedded-training-frame background", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".embedded-training-frame", "background", "transparent");
});

test("UX-686 Hub styles .training-loading-stage background", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".training-loading-stage", "background", "var(--background)");
});

test("UX-688 Hub styles h1 font-size", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", "h1", "font-size", "var(--type-display)");
});

test("UX-690 Hub styles .module-card h3 font-size", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".module-card h3", "font-size", "var(--type-title)");
});

test("UX-696 Hub styles .module-theme-badge border-radius", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".module-theme-badge", "border-radius", "var(--radius-pill)");
});

test("UX-698 Hub styles .lobby-guide > header > h2 + p color", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".lobby-guide > header > h2 + p", "color", "var(--text-subtle)");
});

test("UX-700 Hub styles .hub-route-transition min-width", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".hub-route-transition", "min-width", "0");
});

test("UX-701 Hub styles .training-overlay-config align-items", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".training-overlay-config", "align-items", "center");
});

test("UX-704 Hub styles .training-loading-spinner display", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".training-loading-spinner", "display", "inline-block");
});

test("UX-705 ui .tt-head gap", () => {
  CheckStyle("packages/ui/src/tour/toutour.css", "", ".tt-head", "gap", "0.75rem");
});

test("UX-706 Hub styles .training-overlay-score overflow-y", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".training-overlay-score", "overflow-y", "auto");
});

test("UX-707 asteroid-shield .training-panel width", () => {
  CheckStyle("apps/rehabtrainerhub/games/asteroid-shield/rules.css", "", ".training-panel", "width", "100%");
});

test("UX-709 gabor-patching .training-panel width", () => {
  CheckStyle("apps/rehabtrainerhub/games/gabor-patching/rules.css", "", ".training-panel", "width", "100%");
});

test("UX-711 hart-chart .hart-page width", () => {
  CheckStyle("apps/rehabtrainerhub/games/hart-chart/styles/hart-chart.css", "", ".hart-page", "width", "100%");
});

test("UX-713 Hub styles .professional-website-link margin-top", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".professional-website-link", "margin-top", "16px");
});

test("UX-714 Hub styles .developer-hero align-items", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".developer-hero", "align-items", "start");
});

test("UX-716 Hub styles .developer-hero > div > p:last-child font-size", () => {
  CheckStyle("apps/rehabtrainerhub/app/globals.css", "", ".developer-hero > div > p:last-child", "font-size", "var(--type-body)");
});

test("UX-718 TrainingScore .training-score-header gap", () => {
  CheckStyle("packages/ui/src/components/TrainingScore.css", "", ".training-score-header", "gap", "1.25rem");
});

test("UX-719 oculomotor-training .jspsych-display-element width", () => {
  CheckStyle("apps/rehabtrainerhub/games/oculomotor-training/public/reference/style.css", "", ".jspsych-display-element", "width", "100%");
});

test("UX-720 drawing-defense .game-tour width", () => {
  CheckStyle("apps/rehabtrainerhub/games/drawing-defense/runtime/tour.css", "", ".game-tour", "width", "min(calc(100vw - 16px), 30rem)");
});

test("UX-722 asteroid-shield .game-settings-dialog padding", () => {
  CheckStyle("apps/rehabtrainerhub/games/asteroid-shield/game.css", "", ".game-settings-dialog", "padding", "0");
});

test("UX-724 gesture-battler .training-config-body label margin-top", () => {
  CheckStyle("apps/rehabtrainerhub/games/gesture-battler/game.css", "", ".training-config-body label", "margin-top", "16px");
});

test("UX-725 oculomotor-training .training-direction-compass-grid display", () => {
  CheckStyle("apps/rehabtrainerhub/games/oculomotor-training/game.css", "", ".training-direction-compass-grid", "display", "grid");
});

test("UX-726 oculomotor-training .webgazer-camera-page position", () => {
  CheckStyle("apps/rehabtrainerhub/games/oculomotor-training/game.css", "", ".webgazer-camera-page", "position", "absolute");
});

test("UX-728 GameSettings .game-settings-form .material-symbols-outlined display", () => {
  CheckStyle("packages/ui/src/components/GameSettings.css", "", ".game-settings-form .material-symbols-outlined", "display", "none");
});

test("UX-753 Prefer Noto Sans TC for Hub body text", () => {
  CheckStyle('apps/rehabtrainerhub/app/globals.css', '', ':root', '--font-body',
    '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", "Microsoft JhengHei UI", Arial, sans-serif');
});

test("UX-754 Use the compact Hub mark as the browser tab icon", () => {
  const layout = readFileSync(new URL('../apps/rehabtrainerhub/app/layout.tsx', import.meta.url), 'utf8');
  assert.match(layout, /icon:\s*'\/icons\/hub-96\.png'/);
  assert.ok(layout.includes("apple: '/icons/apple-touch-icon.png'"));
});

test("UX-755 Omit separate count badges from the official and developer library headings", () => {
  const lobby = readFileSync(new URL('../apps/rehabtrainerhub/app/TrainingLobby.tsx', import.meta.url), 'utf8');
  for (const heading of lobby.matchAll(/<header[^>]*className="library-section-heading"[^>]*>([\s\S]*?)<\/header>/g)) {
    assert.doesNotMatch(heading[1], /<span[^>]*>\{[^}]*\.length\}/);
  }
  assert.match(lobby, /className="module-grid"/);
});

test("UX-756 Link to the privacy policy from the shared Hub footer", () => {
  const shell = readFileSync(new URL('../apps/rehabtrainerhub/app/HubNavigation.tsx', import.meta.url), 'utf8');
  const footer = readFileSync(new URL('../packages/ui/src/components/RehabFooter.tsx', import.meta.url), 'utf8');
  assert.match(shell, /<RehabFooter\b[^>]*privacyHref="\/privacy\/"/s);
  assert.match(footer, /<a href=\{privacyHref\}>/);
});

test("UX-776 Announce the game loading stage as a status", () => {
  const stage = readFileSync(new URL('../apps/rehabtrainerhub/app/train/TrainingLoading.tsx', import.meta.url), 'utf8');
  assert.match(stage, /role="status"/);
  assert.match(stage, /aria-live="polite"/);
});

test("UX-777 Allow user zoom up to five times with safe-area viewport coverage", () => {
  const layout = readFileSync(new URL('../apps/rehabtrainerhub/app/layout.tsx', import.meta.url), 'utf8');
  for (const setting of ['initialScale: 1', 'maximumScale: 5', 'userScalable: true', "viewportFit: 'cover'"]) {
    assert.ok(layout.includes(setting), setting);
  }
});

test("UX-778 Request native fullscreen at UFOV start", () => {
  const game = readFileSync(new URL('../apps/rehabtrainerhub/games/ufov/UfovGame.tsx', import.meta.url), 'utf8');
  assert.match(game, /await rootRef\.current\?\.requestFullscreen\?\.\(\)/);
});

test("UX-835 Distinguish temporary, setup, database and Google sign-in failure messages", () => {
  const callback = readFileSync(new URL('../apps/rehabtrainerhub/functions/api/auth/callback.js', import.meta.url), 'utf8');
  for (const kind of ['setup', 'database', 'google']) {
    assert.ok(callback.includes('if (' + kind + 'Error) copy = copies.' + kind));
  }
  assert.match(callback, /let copy = copies.fallback/);
});

test("UX-836 Animate a falling disc for 450ms and honor reduced motion", () => {
  CheckStyle('apps/rehabtrainerhub/games/connect4/game.css', '', '.c4-slot[data-drop]::after', 'animation',
    'c4-drop 450ms cubic-bezier(.5, 0, 1, 1)');
  CheckStyle('apps/rehabtrainerhub/games/connect4/game.css', '@media (prefers-reduced-motion: reduce)',
    '.c4-slot[data-drop]::after', 'animation', 'none');
});

test("UX-837 Allow 500ms off lane before the 90ms blackout and 120ms reset hold", () => {
  const driving = readFileSync(new URL('../apps/rehabtrainerhub/games/driving-rehab/three-driving-rehab.ts', import.meta.url), 'utf8');
  assert.match(driving, /readonly laneDeviationGraceMs = 500;/);
  assert.match(driving, /readonly laneResetBlackoutMs = 90;/);
  assert.match(driving, /readonly laneResetHoldMs = 120;/);
});

test("UX-838 Blend driving route turns across 14 metres", () => {
  const driving = readFileSync(new URL('../apps/rehabtrainerhub/games/driving-rehab/three-driving-rehab.ts', import.meta.url), 'utf8');
  assert.match(driving, /readonly routeTurnBlendDistance = 14;/);
});

test("UX-839 Use a 2m wide and 4.5m long player vehicle footprint", () => {
  const driving = readFileSync(new URL('../apps/rehabtrainerhub/games/driving-rehab/three-driving-rehab.ts', import.meta.url), 'utf8');
  assert.match(driving, /readonly vehicleHalfWidth = 1\.0;/);
  assert.match(driving, /readonly vehicleHalfLength = 2\.25;/);
});

test("UX-840 Show the versioned game bridge in the HTML package example", () => {
  const guide = readFileSync(new URL('../apps/rehabtrainerhub/app/developer/DeveloperGuide.tsx', import.meta.url), 'utf8');
  assert.ok(guide.includes('/runtime/trainerhub-game-bridge-1.0.0.js'));
  assert.ok(!guide.includes('/runtime/trainerhub-game-sdk-0.1.0.js'));
});

test('UX-841 link previews show a wide picture of real activities and the logo stays square', () => {
  const seo = readFileSync(new URL('../apps/rehabtrainerhub/app/seo.ts', import.meta.url), 'utf8');
  assert.match(seo, /const seoImage = \{[^}]*width: 512,[^}]*height: 512,/);
  assert.match(seo, /logo: \{\s*'@type': 'ImageObject',\s*url: `\$\{siteUrls\.hub\}\$\{seoImage\.url\}`/);
  const [, path, width, height] = seo.match(/const shareImage = \{\s*url: '(\/[^']+\.jpg)',\s*width: (\d+),\s*height: (\d+),/) ?? [];
  assert.ok(path, 'seo.ts declares shareImage');
  assert.match(seo, /images: \[shareImage\]/);
  assert.match(seo, /card: 'summary_large_image'/);
  assert.match(seo, /images: \[shareImage\.url\]/);
  const file = readFileSync(new URL(`../apps/rehabtrainerhub/public${path}`, import.meta.url));
  assert.ok(file.length < 300_000, 'chat apps skip large pictures');
  let at = 2;
  while (file[at] === 0xff && ![0xc0, 0xc1, 0xc2].includes(file[at + 1])) at += 2 + file.readUInt16BE(at + 2);
  assert.deepEqual([file.readUInt16BE(at + 7), file.readUInt16BE(at + 5)], [Number(width), Number(height)]);
  assert.ok(width >= 1200 && Math.abs(width / height - 1.91) < 0.02, 'large previews use a 1.91 to 1 picture');
});

test('UX-824 The UFOV catalog uses its training name in both languages', () => {
  const manifest = JSON.parse(readFileSync(new URL('../apps/rehabtrainerhub/games/ufov/public/game.json', import.meta.url)));
  assert.equal(manifest.copy['zh-TW'].title, '周邊視野訓練');
  assert.equal(manifest.copy.en.title, 'Peripheral Visual Field Training');
});

test('UX-858 The Hub home link contains its 42px brand mark', () => {
  const header = readFileSync(new URL('../apps/rehabtrainerhub/app/HubNavigation.tsx', import.meta.url), 'utf8');
  const brand = header.match(/<Link className="hub-brand" href="\/"[^>]*>[\s\S]*?<\/Link>/)?.[0] ?? '';
  const [, src] = brand.match(/src="(\/[^"]+)"[^>]*width=\{42\} height=\{42\}/) ?? [];
  assert.ok(src);
  const mark = readFileSync(new URL('../apps/rehabtrainerhub/public' + src, import.meta.url));
  assert.ok(mark.length < 15 * 1024, 'The header mark must stay below 15 KiB, got ' + mark.length + ' bytes');
  assert.equal(mark.toString('ascii', 1, 4), 'PNG');
  assert.deepEqual([mark.readUInt32BE(16), mark.readUInt32BE(20)], [96, 96]);
  const layout = readFileSync(new URL('../apps/rehabtrainerhub/app/layout.tsx', import.meta.url), 'utf8');
  assert.ok(layout.includes("icon: '" + src + "'"), 'Reuse the header asset as the favicon');
});

test('UX-859 The home page renders the training lobby', () => {
  const home = readFileSync(new URL('../apps/rehabtrainerhub/app/page.tsx', import.meta.url), 'utf8');
  assert.match(home, /export default function HomePage\(\)[\s\S]*return \([\s\S]*<TrainingLobby\s*\/>/);
});
