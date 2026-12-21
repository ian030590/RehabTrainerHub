import assert from 'node:assert/strict';
import { ReadSavedGameRecord } from './r2-browser-fixtures.mjs';
import { CheckConfirmationPresentation } from './r2-game-ui-browser.mjs';

export async function CheckLineOrientation({ game, evaluate, send, until, standalone, english, touch, capture, checkSpotlight,
  sqlite, rawDataBucket, gameContext, session, getSaveAttempts, errors, version }) {
  const exists = selector => game('Boolean(document.querySelector(' + JSON.stringify(selector) + '))');
  const waitFor = selector => until(() => exists(selector), selector);
  const click = async selector => {
    await waitFor(selector);
    await game('document.querySelector(' + JSON.stringify(selector) + ').click()');
  };
  await waitFor('#confirm-settings:not(:disabled)');
  await click('#count-10');
  await click('#choices-3');
  await capture('settings');
  await click('#confirm-settings');
  await waitFor('.game-tour');
  await checkSpotlight('.target-line');
  await capture('tutorial');
  await click('.game-tour-actions button:nth-child(2)');
  await waitFor('.training-confirmation');
  await CheckConfirmationPresentation(game);
  await capture('confirmation');
  await click('#start');
  await waitFor('.line-orientation-phase-playing #stop');
  await click('#stop');
  await waitFor('#resume');
  assert.equal(await game('document.activeElement.id'), 'resume');
  await click('.pause-actions .btn-ghost');
  await waitFor('#confirm-settings');
  assert.equal(await game("document.querySelector('#count-10').checked && document.querySelector('#choices-3').checked"), true);
  assert.equal(getSaveAttempts(), 0, 'Finishing with zero answers never sends a result.');
  await click('#confirm-settings');
  await click('.game-tour-actions button:nth-child(2)');
  await click('#start');
  if (standalone) {
    await click('.line-orientation-phase-playing [data-choice="1"]:not(:disabled)');
    await waitFor('[data-round="2"] [data-choice]:not(:disabled)');
    await click('#stop');
    await click('.pause-actions .btn-ghost');
    await waitFor('.experiment-results');
    assert.match(await game("document.querySelector('.score-complete').textContent"), /1 \/ 10/);
    await click('button.replay');
    await waitFor('.training-confirmation');
    await click('#start');
  }
  await click('.line-orientation-phase-playing #stop:not(:disabled)');
  await click('#resume');
  await waitFor('.line-orientation-phase-playing #stop');
  assert.equal(await game('document.documentElement.scrollWidth <= innerWidth'), true);
  await until(() => game("document.fullscreenElement === document.querySelector('#game')"), 'gameplay fullscreen');
  await capture('gameplay');
  for (let index = 0; index < 10; index++) {
    await waitFor('[data-round="' + (index + 1) + '"] button[data-choice]:not(:disabled)');
    const match = await game(`(() => {
      const angle = document.querySelector('.target-line [data-angle]').dataset.angle;
      return [...document.querySelectorAll('button[data-choice]')].findIndex(button => button.querySelector('[data-angle]').dataset.angle === angle);
    })()`);
    const choice = index === 1 ? (match + 1) % 3 : match;
    if (touch) {
      const point = await game(`(() => { const r = document.querySelector('[data-choice="${choice}"]').getBoundingClientRect(); return { x: r.x+r.width/2, y: r.y+r.height/2 }; })()`);
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] }, gameContext.session || session);
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, gameContext.session || session);
    } else {
      const key = { key: String(choice + 1), code: 'Digit' + (choice + 1), windowsVirtualKeyCode: 49 + choice };
      await send('Input.dispatchKeyEvent', { ...key, type: 'keyDown' }, gameContext.session || session);
      await send('Input.dispatchKeyEvent', { ...key, type: 'keyUp' }, gameContext.session || session);
    }
    await waitFor('.answer-feedback');
  }
  await waitFor('.experiment-results');
  await until(() => game('document.fullscreenElement === null'), 'fullscreen released at results');
  await capture('results');
  await click('.score-details summary');
  assert.equal(await game("document.querySelectorAll('.results-table tbody tr').length"), 10);
  if (standalone) assert.equal(getSaveAttempts(), 0);
  else {
    await click('.score-retry-button');
    await until(() => game("document.querySelector('.score-save-status').textContent === " +
      JSON.stringify(english ? 'Record saved' : '當次紀錄已保存')), 'saved after retry');
    assert.ok(getSaveAttempts() >= 2);
    const records = sqlite.prepare('SELECT * FROM training_records').all();
    assert.equal(records.length, 1);
    const saved = await ReadSavedGameRecord(records[0], rawDataBucket, version);
    assert.equal(saved.score.summary.accuracy, 90);
    assert.equal(saved.score.rounds.length, 10);
  }
  assert.deepEqual(errors, []);
  await click('.score-return-button');
  await until(() => standalone ? exists('#confirm-settings') : evaluate("!document.querySelector('dialog iframe')"), 'return to source');
}
