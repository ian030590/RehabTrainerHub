import assert from 'node:assert/strict';
import { ReadSavedGameRecord } from './r2-browser-fixtures.mjs';
import { CheckConfirmationPresentation } from './r2-game-ui-browser.mjs';

export async function CheckDigitSearch({ game, evaluate, send, until, standalone, english, touch, capture, checkSpotlight,
  sqlite, rawDataBucket, gameContext, session, getSaveAttempts, requests, errors, version, accountId }) {
  const exists = selector => game(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
  const waitFor = selector => until(() => exists(selector), selector);
  const click = selector => game(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const waitEnabled = () => waitFor('form .btn-primary:not(:disabled)');
  const advance = async (walkTour = false) => {
    await click('form .btn-primary');
    await waitFor('.game-tour');
    if (walkTour) {
      for (const target of ['.fixation-dot', '.example-digit', '.search-start']) {
        await checkSpotlight(target);
        await click('.game-tour-actions button:first-child');
      }
    } else await click('.game-tour-actions button:nth-child(2)');
    await waitFor('.training-confirmation');
  };
  await waitEnabled();
  assert.equal(await game("document.querySelector('form h2').textContent"), english ? 'Digit Search' : '視覺搜尋訓練');
  await capture('settings');
  await advance(true);
  await click('.training-confirmation .btn-ghost');
  await waitEnabled();
  await game(`(() => {
    const input = document.querySelector('[name="totalRounds"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '2');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await advance();
  await CheckConfirmationPresentation(game);
  await capture('confirmation');
  await click('#start');
  for (let round = 1; round <= 2; round++) {
    await waitFor('.search-start');
    if (round === 1) {
      const available = await game('document.fullscreenEnabled');
      assert.equal(await exists('.fullscreen'), available);
      if (available) {
        await click('.fullscreen');
        await until(() => game('document.fullscreenElement?.id === "game"'), 'enter fullscreen');
        await click('.fullscreen');
        await until(() => game('document.fullscreenElement === null'), 'exit fullscreen');
      }
    }
    await click('.search-start');
    await waitFor('.digit-search-phase-playing .digit-item');
    assert.equal(await game('document.querySelectorAll(".digit-item").length'), 23);
    if (round === 1) {
      await capture('gameplay');
      const sound = '.board-controls button[aria-pressed]';
      await click(sound);
      assert.equal(await game(`document.querySelector(${JSON.stringify(sound)}).getAttribute('aria-pressed')`), 'false');
      await click(sound);
      await click('#stop');
      await waitFor('#resume');
      await click('#resume');
      await waitFor('.digit-search-phase-playing .digit-item');
    }
    const selectDigit = async selector => {
      if (touch) {
        const point = await game(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] }, gameContext.session || session);
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, gameContext.session || session);
      } else {
        await game(`document.querySelector(${JSON.stringify(selector)}).focus()`);
        const key = { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 };
        await send('Input.dispatchKeyEvent', { type: 'keyDown', ...key }, session);
        await send('Input.dispatchKeyEvent', { type: 'keyUp', ...key }, session);
      }
    };
    await selectDigit('.digit-item:not([data-value="6"])');
    for (let n = 0; n < 3; n++) await selectDigit('.digit-item[data-value="6"][aria-pressed="false"]');
    await waitFor('.round-feedback');
    assert.equal(await game("document.querySelector('[data-errors]').textContent.trim()"), english ? '1' : '1 次');
    await click('#rest');
    await waitFor('#rest-continue');
    await click('#rest-continue');
  }
  await waitFor('.experiment-results');
  await capture('results');
  await click('.score-details summary');
  assert.equal(await game('document.querySelectorAll(".results-table tbody tr").length'), 2);
  assert.equal(await game('document.querySelector(".score-analysis select").value'), 'completionSeconds');
  if (standalone) assert.equal(getSaveAttempts(), 0);
  else {
    await waitFor('.score-retry-button');
    await click('.score-retry-button');
    await until(() => game(`document.querySelector('.score-save-status').textContent === ${JSON.stringify(english ? 'Record saved' : '當次紀錄已保存')}`), 'saved after retry');
    assert.ok(getSaveAttempts() >= 2);
    const records = sqlite.prepare('SELECT * FROM training_records').all();
    assert.equal(records.length, 1);
    assert.equal(records[0].user_id ?? null, accountId);
    const record = await ReadSavedGameRecord(records[0], rawDataBucket, version);
    assert.equal(record.score.summary.wrongClicks, 2);
    assert.ok(record.score.rounds.every(row => row.targetCount === 3 && row.completionSeconds > 0));
  }
  assert.deepEqual(errors, []);
  assert.ok(!requests.some(url => /digit-search.*(?:settings|score)\.json/.test(url)));
  await click('.score-return-button');
  await until(() => standalone ? exists('form') : evaluate("!document.querySelector('dialog iframe')"), 'return to source');
}
