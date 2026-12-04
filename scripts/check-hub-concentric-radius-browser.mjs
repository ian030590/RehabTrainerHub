import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { ConcentricRadius } from './lib/concentricRadius.mjs';

export function HasVisibleBoundary(style) {
  const clear = color => color === 'rgba(0, 0, 0, 0)' || color === 'transparent';
  if (!clear(style.backgroundColor) || style.backgroundImage !== 'none' || style.boxShadow !== 'none') return true;
  return ['Top', 'Right', 'Bottom', 'Left'].filter(side =>
    parseFloat(style['border' + side + 'Width']) > 0 && !clear(style['border' + side + 'Color'])).length >= 2;
}

function InspectCorners(radius, hasVisibleBoundary) {
  const name = el => el.localName + (el.id ? '#' + el.id : '') + Array.from(el.classList).map(c => '.' + c).join('');
  const styles = new Map();
  const visible = Array.from(document.querySelectorAll('body *')).filter(el => el instanceof HTMLElement && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  for (const el of visible) styles.set(el, getComputedStyle(el));
  const violations = [];
  for (const el of visible) {
    const style = styles.get(el);
    if (!hasVisibleBoundary(style)) continue;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    let outer = el.parentElement;
    while (outer) {
      const parent = styles.get(outer);
      if (!parent) break;
      const box = outer.getBoundingClientRect();
      if (!hasVisibleBoundary(parent)) { outer = outer.parentElement; continue; }
      if (rect.left < box.left - 0.5 || rect.right > box.right + 0.5 || rect.top < box.top - 0.5 || rect.bottom > box.bottom + 0.5) break;
      // Multi-select chips keep one shape as labels wrap into different rows in the filter sheet.
      if (innerWidth < 1024 && outer.matches('.filter-category-group') && el.matches('.filter-option')) break;
      // The similarity score determines the fill's trailing gap; the track has no padding there.
      const meterEnd = el.parentElement === outer && el.style.width.endsWith('%') &&
        el.matches('#admin-panel-similarity button[data-game-id] span[aria-hidden="true"] > span:only-child')
        ? (parent.direction === 'rtl' ? 'Left' : 'Right') : null;
      for (const vertical of ['Top', 'Bottom']) for (const horizontal of ['Left', 'Right']) {
        if (meterEnd === horizontal) continue;
        const key = 'border' + vertical + horizontal + 'Radius';
        if ((parent[key] === '50%' && Math.abs(box.width - box.height) < 0.5) ||
          (style[key] === '50%' && Math.abs(rect.width - rect.height) < 0.5)) continue;
        const outerRadius = Math.min(parseFloat(parent[key]), box.height / 2, box.width / 2);
        const actual = Math.min(parseFloat(style[key]), rect.height / 2, rect.width / 2);
        const sides = [vertical, horizontal];
        const inset = sides.map(side => Math.abs(rect[side.toLowerCase()] - box[side.toLowerCase()]));
        const borders = sides.map(side => parseFloat(parent['border' + side + 'Width']));
        const padding = inset.map((distance, i) => Math.max(0, distance - borders[i]));
        if (!outerRadius || Math.max(...padding) >= 2 * outerRadius) continue;
        const axis = inset[0] >= inset[1] ? 0 : 1;
        const expected = radius({ outer: outerRadius, padding: padding[axis], border: borders[axis] });
        if (Math.abs(actual - expected) > 0.5) violations.push({ gameId: el.closest('[data-game-id]')?.dataset.gameId, outer: name(outer), inner: name(el), corner: vertical + horizontal, outerRadius, padding, borders, actual, expected });
      }
      break;
    }
  }
  return violations;
}

export async function AuditRadius({ navigate, evaluate, click, waitFor, authenticate }) {
  const failures = [];
  await navigate('/', 1440);
  for (const width of [1440, 768, 390]) for (const theme of ['light', 'dark']) {
    const inspect = async page => {
      await evaluate(`document.documentElement.dataset.theme = '${theme}'`);
      const rows = await evaluate(`(${InspectCorners})(${ConcentricRadius}, ${HasVisibleBoundary})`);
      for (const row of rows) console.error(page, width, theme, JSON.stringify(row));
      failures.push(...rows);
    };
    await authenticate(false);
    await navigate('/', width);
    await inspect('lobby');
    if (await evaluate("!!document.querySelector('.filter-mobile-trigger')?.checkVisibility()")) {
      await click('.filter-mobile-trigger');
      await waitFor("!!document.querySelector('.filter-panel:modal')");
      await inspect('filter sheet');
      await click('.filter-sheet-close');
    }
    await click('.account-menu-button');
    await click('.auth-panel-actions button');
    await waitFor("!!document.querySelector('.auth-account-dialog form')");
    await inspect('auth');
    await click('.auth-account-dialog .auth-dialog-close');
    await navigate('/', width);
    await click('.official-game-card .official-game-actions button');
    await waitFor("!!document.querySelector('.hub-game-transition-surface')");
    await inspect('training overlay');
    if (!await evaluate("!!document.querySelector('.game-settings-form')")) {
      console.log('Training settings form unavailable in the local Hub fixture', width, theme);
    }
    await authenticate(true);
    for (const page of ['/progress/', '/download/', '/developer/', '/admin/']) {
      await navigate(page, width);
      if (page === '/admin/') {
        await waitFor("!!document.querySelector('#admin-tab-overview')");
        for (const id of await evaluate("Array.from(document.querySelectorAll('.admin-tabs [role=tab]'), tab => tab.id)")) {
          await click('#' + id);
          await inspect(page + id);
        }
      } else await inspect(page);
    }
  }
  assert.equal(failures.length, 0, 'Concentric corner violations');
}

if (import.meta.main) {
  const result = spawnSync(process.execPath, [resolve(import.meta.dirname, 'check-hub-uiux-browser.mjs'), '--concentric-radius'], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
