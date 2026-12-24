import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import postcss from 'postcss';

const read = path => postcss.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));

function Value(styles, selector, property, media) {
  let value;
  styles.walkRules(rule => {
    if (rule.selectors.includes(selector) && rule.parent.params === media) {
      rule.walkDecls(property, declaration => { value = declaration.value; });
    }
  });
  return value;
}

test('UX-862 Hub pages use responsive inset and semantic spacing tokens', () => {
  const styles = read('apps/rehabtrainerhub/app/globals.css');
  for (const [role, pixels] of Object.entries({
    inset: 40, group: 24, 'heading-caption': 8, 'label-input': 8, field: 20,
    'input-helper': 4, 'helper-submit': 24, button: 8
  })) assert.equal(Value(styles, ':root', '--space-' + role), pixels + 'px', role);
  assert.equal(Value(styles, ':root', '--space-inset', '(max-width: 767px)'), '16px');
  assert.equal(Value(styles, ':root', '--page-gutter'), 'var(--space-inset)');
  for (const [selector, property, role] of [
    ['.page-heading', 'margin-bottom', 'group'], ['.about-site-section h2', 'margin-bottom', 'heading-caption'],
    ['.admin-field', 'gap', 'label-input'], ['.developer-prompt-builder form', 'gap', 'field'],
    ['.admin-filter-actions', 'gap', 'button'], ['.hub-footer-inner', 'gap', 'group'],
    ['.filter-category-groups', 'gap', 'group']
  ]) assert.equal(Value(styles, selector, property), 'var(--space-' + role + ')', selector);
  for (const [path, selector, property, role] of [
    ['apps/rehabtrainerhub/app/admin/ActivityMap.module.css', '.workspace', 'gap', 'group'],
    ['apps/rehabtrainerhub/app/admin/GameSimilarityReview.module.css', '.columns', 'gap', 'group'],
    ['apps/rehabtrainerhub/app/practicePlans.css', '.practice-plan-manager fieldset', 'gap', 'field'],
    ['packages/ui/src/components/InstallAppPage.css', '.install-guide-grid', 'gap', 'group']
  ]) assert.equal(Value(read(path), selector, property), 'var(--space-' + role + ')', selector);
  const auth = read('packages/ui/src/components/AuthPanel.css');
  assert.match(Value(auth, '.auth-account-form > label + .auth-panel-note', 'margin-top'), /var\(--space-input-helper\)/);
  assert.match(Value(auth, '.auth-account-form .auth-dialog-actions', 'margin-top'), /var\(--space-helper-submit\)/);
});

test('UX-863 Phone lobby keeps the full search target and a single gap below the header', () => {
  const styles = read('apps/rehabtrainerhub/app/globals.css');
  assert.equal(Value(styles, ':root', '--page-top', '(max-width: 767px)'), '0px');
  const phone = '(max-width: 700px)';
  assert.equal(Value(styles, '.module-search input', 'height', phone), '44px');
  assert.equal(Value(styles, '.module-search-clear', 'height'), '44px');
  assert.equal(Value(styles, '.module-search-clear', 'top', phone), '0');
});

test('UX-875 phone cards and the results heading use less height, and card tags can wrap', () => {
  const styles = read('apps/rehabtrainerhub/app/globals.css');
  const phone = '(max-width: 767px)';
  for (const [selector, property, value, media] of [
    ['.module-card-meta', 'flex-wrap', 'wrap'],
    ['.module-card-meta > *', 'min-width', '0'],
    ['.module-card-labels > span', 'white-space', 'normal'],
    ['.module-card-labels > span', 'overflow-wrap', 'anywhere'],
    ['.module-card-source-basis', 'white-space', 'nowrap'],
    ['.module-grid .module-card-content', 'padding', '12px 16px', phone],
    ['.module-grid .module-card', 'min-height', '0', phone],
    ['.module-grid .module-card-content > p', 'margin-bottom', '12px', phone],
    ['.result-header h2', 'font-size', 'var(--type-title)', phone],
    ['.result-header p', 'font-size', 'var(--type-label)', phone],
    ['.lobby-start-note', 'flex-basis', '14rem', phone]
  ]) assert.equal(Value(styles, selector, property, media), value, selector + ' ' + property);
});

test('UX-885 cards in one row share their row heights so the Start buttons line up', () => {
  const styles = read('apps/rehabtrainerhub/app/globals.css');
  const wide = '(min-width: 740px)';
  let inside = 0;
  styles.walkAtRules('supports', rule => { if (rule.params === '(grid-template-rows: subgrid)') inside++; });
  assert.equal(inside, 1);
  for (const selector of ['.module-grid .module-card', '.module-grid .module-card-content']) {
    assert.equal(Value(styles, selector, 'grid-template-rows', wide), 'subgrid', selector);
  }
  const rows = ['.module-card-meta', 'h3', '.module-card-last-played', 'p', '.community-game-details', '.module-card-requirement',
    '.module-card-footer', '.module-card-source'].map(name => Value(styles, '.module-grid .module-card-content > ' + name, 'grid-row', wide));
  assert.deepEqual(rows, ['1', '2', '3', '4', '5', '6', '7', '8']);
});

test('UX-886 the category tint covers the whole row, including the category name', () => {
  const styles = read('apps/rehabtrainerhub/app/globals.css');
  assert.equal(Value(styles, '.filter-category-group > legend', 'float'), 'left');
});

test('UX-892 the header and footer wrap instead of overflowing when text is enlarged', () => {
  const styles = read('apps/rehabtrainerhub/app/globals.css');
  assert.equal(Value(styles, '.hub-nav', 'flex-wrap'), 'wrap');
  // A max-content column cannot shrink, so enlarged links would push the account button off the page.
  assert.equal(Value(styles, '.hub-header', 'grid-template-columns', '(min-width: 768px) and (max-width: 1279px)'), 'minmax(0, auto) minmax(0, 1fr) auto');
  assert.equal(Value(styles, '.hub-footer-inner', 'flex-wrap'), 'wrap');
  assert.equal(Value(styles, '.hub-footer-inner nav', 'flex-wrap'), 'wrap');
  // An em basis moves the links to their own row as text grows, before the statement becomes a narrow column.
  assert.equal(Value(styles, '.hub-footer-inner > span', 'flex'), '1 1 28em');
  assert.equal(Value(styles, '.account-button-label', 'max-width'), '7.5em');
});

test('UX-893 shared buttons are 44px high, and the guest line takes no extra height in a short window', () => {
  const styles = read('apps/rehabtrainerhub/app/globals.css');
  assert.equal(Value(styles, '.admin-button', 'min-height'), '44px');
  assert.equal(Value(styles, '.guest-history-bar', 'padding-block', '(max-height: 480px)'), '0');
});

test('UX-895 dark mode covers bright previews with a warm tint and changes nothing else about them', () => {
  const styles = read('apps/rehabtrainerhub/app/globals.css');
  const dark = ':root[data-theme="dark"]';
  const picture = '.module-card-visual:has(> .card-image-placeholder)::after';
  const cover = dark + ' ' + picture;
  assert.equal(Value(styles, picture, 'background'), undefined, 'Light mode shows the picture as it is.');
  // Multiplying keeps dark lines and words dark, so everything in the picture stays readable.
  for (const [property, value] of [['mix-blend-mode', 'multiply'], ['background', 'color-mix(in srgb, var(--primary) 72%, var(--heading))'], ['inset', '0'], ['pointer-events', 'none']]) {
    assert.equal(Value(styles, cover, property), value, property);
  }
});
