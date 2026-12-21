import assert from 'node:assert/strict';
import { ReadSavedGameRecord } from './r2-browser-fixtures.mjs';
import { CheckSettingsPresentation, CheckConfirmationPresentation } from './r2-game-ui-browser.mjs';

export async function CheckGlyphDiscrimination({ game, evaluate, send, until, standalone, english, touch, capture,
  sqlite, rawDataBucket, gameContext, session, getSaveAttempts, requests, errors, version, accountId }) {
  const exists = selector => game(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
  const wait = selector => until(() => exists(selector), selector);
  const click = selector => game(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const key = async (key, code, number) => {
    const event = { key, code, windowsVirtualKeyCode: number };
    const text = key === 'Enter' ? '\r' : undefined;
    await send('Input.dispatchKeyEvent', { ...event, type: 'keyDown', text, unmodifiedText: text }, session);
    await send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' }, session);
  };
  const choose = async char => {
    const selector = '[data-glyph="' + char + '"]';
    if (!touch) {
      await game(`document.querySelector(${JSON.stringify(selector)}).focus()`);
      assert.equal(await game('document.activeElement.dataset.glyph'), char, 'The chosen glyph must have keyboard focus.');
      await key('Enter', 'Enter', 13);
      return;
    }
    const point = await game(`(() => {
      const { x, y, width, height } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    })()`);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] }, gameContext.session || session);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, gameContext.session || session);
  };

  await wait('form .btn-primary:not(:disabled)');
  await until(() => game(`document.documentElement.lang === '${english ? 'en' : 'zh-TW'}'`), 'language');
  await CheckSettingsPresentation(game);
  await capture('settings');
  await game("document.querySelector('input[name=questionCount]').focus()");
  await key('Home', 'Home', 36);
  await until(() => game("document.querySelector('[name=questionCount]').value === '4'"), 'four questions');
  await click('input[name=shuffle]');
  await click('form .btn-primary');
  await wait('.game-tour-spotlight');
  await capture('tutorial');
  await click('.game-tour-actions button:nth-child(2)');
  await wait('.training-confirmation');
  await CheckConfirmationPresentation(game);
  await capture('confirmation');
  await click('#start');
  await wait('.glyph-phase-playing #reveal');
  await click('#stop');
  await wait('#resume');
  await click('#resume');
  await wait('.glyph-phase-playing #reveal');
  assert.equal(await game("document.activeElement.id"), 'stop');
  for (let index = 0; index < 4; index++) {
    await wait('.glyph-phase-playing #reveal');
    const target = await game("document.querySelector('.cue-glyph svg').getAttribute('aria-label')");
    await click('#reveal');
    await wait('.glyph-phase-playing .glyph-options button:enabled');
    assert.equal(await game('document.documentElement.scrollWidth <= innerWidth'), true);
    if (index === 0) await capture('gameplay');
    const options = await game("Array.from(document.querySelectorAll('[data-glyph]'), b => b.dataset.glyph)");
    await choose(index === 1 ? options.find(glyph => glyph !== target) : target);
    await wait('#next-question');
    assert.equal(await game("document.querySelector('.answer-feedback p').className"), index === 1 ? 'incorrect-text' : 'correct-text');
    await click('#next-question');
  }
  await wait('.experiment-results');
  await until(() => game('document.fullscreenElement === null'), 'leave fullscreen');
  await click('.score-details summary');
  assert.equal(await game("document.querySelectorAll('.results-table tbody tr').length"), 4);
  assert.equal(await game("document.querySelector('.score-key-metric dd').textContent"), '75%');
  assert.equal(await exists('.score-chart svg'), true);
  await capture('results');
  if (standalone) {
    assert.equal(getSaveAttempts(), 0);
  } else {
    await wait('.score-retry-button');
    await click('.score-retry-button');
    await wait('.score-return-button:not(:disabled)');
    assert.ok(getSaveAttempts() >= 2);
    const records = sqlite.prepare('SELECT * FROM training_records').all();
    assert.equal(records.length, 1);
    assert.equal(records[0].user_id ?? null, accountId);
    const saved = await ReadSavedGameRecord(records[0], rawDataBucket, version);
    assert.equal(saved.score.summary.correctCount, 3);
    assert.deepEqual(saved.score.rounds.map(row => row.pairId), [1, 2, 3, 4]);
    assert.ok(saved.score.rounds.every(row => row.reactionSeconds >= 0));
  }
  assert.deepEqual(errors, []);
  assert.ok(!requests.some(url => /glyph-discrimination.*(?:settings|score)\.json/.test(url)));
  await click('.score-return-button');
  await until(() => standalone ? exists('form') : evaluate("!document.querySelector('dialog iframe')"), 'return to launch source');
}
