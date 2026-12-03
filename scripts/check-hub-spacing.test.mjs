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
