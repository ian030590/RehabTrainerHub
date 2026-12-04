import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import postcss from 'postcss';
import { ConcentricRadius } from './lib/concentricRadius.mjs';

test('concentric radius subtracts both insets until the half-radius floor or independence', () => {
  for (const [padding, border, expected] of [[2, 1, 13], [12, 1, 8], [32, 1, null], [33, 1, null], [2, 0, 14]]) {
    assert.equal(ConcentricRadius({ outer: 16, padding, border }), expected);
  }
});

test('nested Hub and shared controls derive their corner radii from their containers', () => {
  const hub = 'apps/rehabtrainerhub/app/globals.css';
  const score = 'packages/ui/src/components/TrainingScore.css';
  const styles = new Map();
  const rules = file => {
    if (!styles.has(file)) styles.set(file, postcss.parse(readFileSync(new URL('../' + file, import.meta.url), 'utf8')));
    return styles.get(file);
  };
  const read = (file, selector, property) => {
    let value;
    rules(file).walkRules(rule => {
      if (rule.selectors.includes(selector)) rule.walkDecls(property, decl => { value = decl.value; });
    });
    return value;
  };
  const pairs = [
    [hub, '.module-card', '.module-card-visual', 'border-top-left-radius', 0, '--radius-xl'],
    [hub, '.module-card', '.module-card-visual', 'border-top-right-radius', 0, '--radius-xl'],
    [hub, '.developer-prompt-output', '.developer-prompt-output button', 'border-radius', 9, '--prompt-radius'],
    [hub, '.catalog-load-notice', '.catalog-load-notice button', 'border-radius', 14, '--radius'],
    [hub, '.admin-tabs', '.admin-tabs button', 'border-radius', 6, '--radius-lg'],
    [score, '.training-score', '.training-score-toolbar', 'border-top-left-radius', 0, '--radius'],
    [score, '.training-score', '.training-score-toolbar', 'border-top-right-radius', 0, '--radius'],
    [score, '.training-score-secondary-grid .training-score-section', '.training-score-compact-list > div', 'border-radius', 14.4, '--radius'],
  ];
  for (const [file, outerSelector, innerSelector, property, padding, token] of pairs) {
    const declaration = read(file, innerSelector, property) ?? '';
    const inner = declaration === 'var(--notice-button-radius)' ? read(file, outerSelector, '--notice-button-radius') : declaration;
    assert.ok(inner.includes('var(' + token + ')'), innerSelector + ' must derive its radius from ' + token);
    assert.equal(read(file, outerSelector, 'border-radius'), 'var(' + token + ')');
    const outer = parseFloat(read(file, outerSelector, token) ?? read(hub, ':root', token));
    const resolveTokens = value => value.replace(/var\((--[\w-]+)\)/g, (_, name) =>
      read(file, outerSelector, name) ?? read(hub, ':root', name));
    const border = parseFloat(resolveTokens(read(file, outerSelector, 'border') ?? '0')) || 0;
    const expected = ConcentricRadius({ outer, padding, border });
    const expression = resolveTokens(inner).replace(/([\d.]+)rem/g, (_, rem) => Number(rem) * 16 + 'px');
    const terms = expression.match(/^max\(calc\(([\d.]+)px((?: - [\d.]+px)+)\), calc\(([\d.]+)px \/ ([\d.]+)\)\)$/);
    assert.ok(terms, innerSelector + ' must combine an inset radius and a proportional floor');
    const inset = terms[2].split(' - ').slice(1).reduce((sum, term) => sum + parseFloat(term), 0);
    assert.equal(Math.max(Number(terms[1]) - inset, Number(terms[3]) / Number(terms[4])), expected, innerSelector);
  }
  const grids = ['.developer-route-grid', '.developer-environment-grid', '.developer-research-grid'];
  const columns = ':is(' + grids.join(', ') + ')';
  const all = ':is(' + [...grids, '.developer-flow'].join(', ') + ')';
  assert.equal(read(hub, all, '--cell-radius'), 'max(calc(var(--grid-radius) - 1px), calc(var(--grid-radius) / 2))');
  for (const outer of [...grids, '.developer-flow']) {
    assert.equal(read(hub, outer, 'border-radius'), 'var(--grid-radius)');
    assert.match(read(hub, outer, 'border'), /^1px solid /);
  }
  for (const [selector, corner] of [
    [all + ' > :first-child', 'top-left'], [all + ' > :last-child', 'bottom-right'],
    [columns + ' > :nth-child(2)', 'top-right'], [columns + ' > :nth-last-child(2)', 'bottom-left'],
    [columns + ' > :first-child', 'top-right'], [columns + ' > :last-child', 'bottom-left'],
    ['.developer-flow > :first-child', 'bottom-left'], ['.developer-flow > :last-child', 'top-right'],
  ]) assert.equal(read(hub, selector, 'border-' + corner + '-radius'), 'var(--cell-radius)');
  const map = 'apps/rehabtrainerhub/app/admin/ActivityMap.module.css';
  const mapPadding = read(map, '.details', 'padding');
  assert.equal(read(map, '.details', 'border-radius'), 'var(--radius-lg)');
  assert.equal(mapPadding, 'clamp(12px, 2vw, 24px)');
  for (const corner of ['left', 'right']) {
    assert.equal(read(map, '.items li:last-child button', 'border-bottom-' + corner + '-radius'),
      'max(calc(var(--radius-lg) - ' + mapPadding + ' - 1px), calc(var(--radius-lg) / 2))');
  }
  const form = readFileSync(new URL('../packages/ui/src/components/GameSettingsForm.tsx', import.meta.url), 'utf8');
  for (const [element, utility] of [['header', 'rounded-t'], ['footer', 'rounded-b'], ['footer', 'first:rounded-t']]) {
    const classes = form.match(new RegExp('<' + element + ' className="([^"]+)"'))[1].split(' ');
    assert.ok(classes.includes(utility + '-[max(calc(var(--radius)-1px),calc(var(--radius)/2))]'));
  }
});

test('similarity meter exception targets the value-driven edge in neighbor result rows', () => {
  const review = readFileSync(new URL('../apps/rehabtrainerhub/app/admin/GameSimilarityReview.tsx', import.meta.url), 'utf8');
  const audit = readFileSync(new URL('./check-hub-concentric-radius-browser.mjs', import.meta.url), 'utf8');
  assert.match(review, /data-game-id=\{neighbor\.gameId\}/);
  assert.match(review, /className=\{styles\.track\} aria-hidden="true">\s*<span style=\{\{ width: `\$\{neighbor\.score \* 100\}%/);
  assert.ok(audit.includes('#admin-panel-similarity button[data-game-id] span[aria-hidden="true"] > span:only-child'));
  assert.match(audit, /if \(meterEnd === horizontal\) continue;/);
});

test('a tree guide requires a second visible border or a painted surface to qualify', async () => {
  const { HasVisibleBoundary } = await import('./check-hub-concentric-radius-browser.mjs');
  const guide = { backgroundColor: 'transparent', backgroundImage: 'none', boxShadow: 'none',
    borderLeftWidth: '1px', borderLeftColor: 'black', borderRightWidth: '1px', borderRightColor: 'rgba(0, 0, 0, 0)' };
  assert.equal(HasVisibleBoundary(guide), false);
  for (const surface of [{ borderRightColor: 'black' }, { backgroundColor: 'white' },
    { backgroundImage: 'linear-gradient(red, blue)' }, { boxShadow: '0 1px 2px black' }]) {
    assert.equal(HasVisibleBoundary({ ...guide, ...surface }), true);
  }
});
