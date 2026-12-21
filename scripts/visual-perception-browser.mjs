import assert from 'node:assert/strict';
import { CheckConfirmationPresentation } from './r2-game-ui-browser.mjs';
import { ReadSavedGameRecord } from './r2-browser-fixtures.mjs';

export async function CheckVisualPerception({ game, evaluate, until, send, session, gameContext, touch,
  standalone, english, capture, sqlite, rawDataBucket, version, getSaveAttempts, errors }) {
  const exists = selector => game(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
  const wait = selector => until(() => exists(selector), selector);
  const click = selector => game(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const setNumber = (name, number) => game(`(() => {
    const field = document.querySelector('[name="${name}"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, '${number}');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await wait('form .btn-primary:enabled');
  assert.equal(await game('document.documentElement.lang'), english ? 'en' : 'zh-TW');
  await click('[name="stimulusType"][value="vehicle"]');
  await click('[name="adaptiveParam"][value="distance"]');
  assert.equal(await game('document.querySelector("[name=step]").value'), '15');
  await setNumber('trialCount', 4);
  await wait('form .btn-primary:disabled');
  await setNumber('trialCount', 5);
  await setNumber('fixationDuration', 100);
  await setNumber('targetDuration', 700);
  assert.equal(await game('document.documentElement.scrollWidth <= innerWidth'), true);
  assert.ok(await exists('dialog.game-settings-dialog[open]'));
  assert.equal(await exists('.game-tour-spotlight'), false);
  await capture('settings');
  await click('form .btn-primary');
  await wait('.game-tour-spotlight');
  await capture('tutorial');
  await click('.game-tour-actions button:nth-child(2)');
  await wait('.training-confirmation');
  await CheckConfirmationPresentation(game);
  await click('.training-confirmation .btn-ghost');
  await wait('dialog.game-settings-dialog[open]');
  assert.equal(await game('document.querySelector("[name=trialCount]").value'), '5');
  await click('form .btn-primary');
  await wait('.game-tour-spotlight');
  await click('.game-tour-actions button:nth-child(2)');
  await wait('#start');
  await capture('confirmation');
  await click('#start');

  for (let i = 0; i < 5; i++) {
    await wait('.target-symbol');
    const target = await game('document.querySelector(".target-symbol").dataset.symbol');
    if (!i) await capture('gameplay');
    await wait('button.response-choice');
    if (!i) {
      await click('#stop');
      await wait('#resume');
      assert.equal(await game("document.activeElement.id"), 'resume');
      await click('#resume');
      await wait('button.response-choice');
      assert.equal(await game('document.activeElement.id'), 'stop');
    }
    const selector = `.response-choice[data-symbol="${target}"]`;
    if (touch) {
      const point = await game(`(() => {const r = document.querySelector('${selector}').getBoundingClientRect();
        return {x:r.left + r.width / 2, y:r.top + r.height / 2};})()`);
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] }, gameContext.session || session);
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, gameContext.session || session);
    } else {
      await game(`document.querySelector('${selector}').focus()`);
      const key = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
      await send('Input.dispatchKeyEvent', { ...key, type: 'keyDown', text: '\r' }, session);
      await send('Input.dispatchKeyEvent', { ...key, type: 'keyUp' }, session);
    }
    await wait('[data-feedback="correct"]');
  }
  await wait('.experiment-results');
  await capture('results');
  await click('.score-details summary');
  assert.equal(await game('document.querySelectorAll(".results-table tbody tr").length'), 5);
  if (standalone) {
    assert.equal(getSaveAttempts(), 0);
  } else {
    await wait('.score-retry-button');
    await click('.score-retry-button');
    await wait('[data-save-state="saved"]');
    const records = sqlite.prepare('SELECT * FROM training_records').all();
    assert.equal(records.length, 1);
    const saved = await ReadSavedGameRecord(records[0], rawDataBucket, version);
    assert.deepEqual(saved.score.rounds.map(row => row.distance), [150,150,150,165,165]);
    assert.equal(saved.score.summary.accuracy, 100);
  }
  await click('.score-return-button');
  await until(() => standalone ? exists('form') : evaluate("!document.querySelector('dialog iframe')"), 'return to source');
  assert.deepEqual(errors, []);
}
