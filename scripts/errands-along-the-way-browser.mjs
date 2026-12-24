import assert from 'node:assert/strict';
import { ReadSavedGameRecord } from './r2-browser-fixtures.mjs';
import { CheckSettingsPresentation, CheckConfirmationPresentation } from './r2-game-ui-browser.mjs';

/** Plays one day with real keys on desktop or real touches on phones and tablets, then checks the saved record. */
export async function CheckErrandsAlongTheWay({ game, evaluate, send, until, standalone, english, touch, capture,
  sqlite, rawDataBucket, gameContext, session, getSaveAttempts, requests, errors, version, accountId }) {
  const exists = selector => game(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
  const wait = selector => until(() => exists(selector), selector);
  const text = selector => game(`document.querySelector(${JSON.stringify(selector)})?.textContent`);
  const press = async (key, code, number) => {
    const event = { key, code, windowsVirtualKeyCode: number };
    const typed = key === 'Enter' ? '\r' : key === ' ' ? ' ' : undefined;
    await send('Input.dispatchKeyEvent', { ...event, type: 'keyDown', text: typed, unmodifiedText: typed }, session);
    await send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' }, session);
  };
  // Tab must reach every control from wherever the last step left the focus.
  const use = async selector => {
    await wait(selector);
    // Presses that land within 350 ms of a screen change are ignored by design.
    await new Promise(resolve => setTimeout(resolve, 400));
    if (touch) {
      const point = await game(`(() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        element.scrollIntoView({ block: 'center' });
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2 };
      })()`);
      const target = gameContext.session || session;
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] }, target);
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, target);
      return;
    }
    for (let presses = 0; presses < 16; presses++) {
      if (await game(`document.activeElement === document.querySelector(${JSON.stringify(selector)})`)) {
        const radio = await game("document.activeElement.type === 'radio'");
        const ring = await game(`getComputedStyle(${radio ? "document.activeElement.closest('label')" : 'document.activeElement'}).outlineStyle`);
        assert.notEqual(ring, 'none', `${selector} shows its keyboard focus.`);
        await (radio ? press(' ', 'Space', 32) : press('Enter', 'Enter', 13));
        return;
      }
      await press('Tab', 'Tab', 9);
      // Tabbing round the end of the sandboxed frame lands a moment after the key; a second Tab sent before
      // that skips past the control. When focus never comes back, the next Tab brings it in.
      await until(() => game('document.hasFocus() && document.activeElement !== document.body'), 'focus back in the game', 1000)
        .catch(() => {});
    }
    assert.fail(`Tab does not reach ${selector} on "${await text('#stage-title')}".`);
  };
  const noSideScroll = async () => assert.equal(await game('document.documentElement.scrollWidth <= innerWidth'), true, 'No sideways scrolling.');
  // The label of an errand is part of the sentence that was learned, for example "At the market, buy eggs."
  const choose = async (selector, learned) => {
    const index = await game(`[...document.querySelectorAll(${JSON.stringify(selector)})].findIndex(item =>
      ${JSON.stringify(learned.toLowerCase())}.includes((item.querySelector('span') || item).textContent.toLowerCase())) + 1`);
    assert.ok(index > 0, `The list offers the errand in "${learned}".`);
    await use(`${selector}:nth-child(${index})`);
  };
  const day = () => text('.day-progress');
  const move = async () => {
    const before = await day();
    await use('.pair-actions .play-button:last-child');
    await until(async () => await exists('.experiment-results') || await day() !== before, `leave ${before}`);
  };

  await wait('form .btn-primary:not(:disabled)');
  await until(() => game(`document.documentElement.lang === '${english ? 'en' : 'zh-TW'}'`), 'language');
  await CheckSettingsPresentation(game);
  await capture('settings');
  await game("document.querySelector('input[name=errandCount]:checked').focus()");
  await press('ArrowRight', 'ArrowRight', 39);
  await until(() => game("document.querySelector('[name=errandCount]:checked').value === '4'"), 'four errands');
  await game("document.querySelector('[name=lookAgain]').click()");
  await game("document.querySelector('form .btn-primary').click()");
  const titles = [];
  for (let step = 1; step <= 4; step++) {
    await wait('.game-tour-spotlight');
    await new Promise(resolve => setTimeout(resolve, 350));
    titles.push(await text('.game-tour h2, .game-tour h3'));
    await capture(`tutorial-${step}`);
    await game("document.querySelector('.game-tour-actions .btn-primary').click()");
  }
  assert.equal(new Set(titles).size, 4, 'The tutorial has four different steps.');
  await wait('.training-confirmation');
  await CheckConfirmationPresentation(game);
  await capture('confirmation');
  await game("document.querySelector('#start').click()");
  await wait('.day-phase-running .errand-note');
  await noSideScroll();

  // Learn four errands and pass the check.
  const learned = {};
  for (let item = 0; item < 4; item++) {
    const sentence = await text('#stage-title');
    learned[await text('.place-title')] = sentence;
    await use('.stage-actions .play-button');
    await until(async () => await text('#stage-title') !== sentence, 'next errand');
  }
  assert.equal(Object.keys(learned).length, 4, 'Every errand has its own place.');
  for (let item = 0; item < 4; item++) {
    const question = await text('#stage-title');
    await choose('.stage-actions .play-button', learned[await text('.place-title')]);
    await until(async () => await text('#stage-title') !== question, 'next question');
  }
  await use('.ready-panel .play-button');
  await wait('.scene-choices');

  // Moving on needs a choice first, and the first choice takes the focus.
  await use('.pair-actions .play-button:last-child');
  await until(() => game("document.activeElement?.type === 'radio'"), 'focus on the first choice');
  const start = await day();
  await use('#stop');
  await wait('#resume');
  await capture('paused');
  await game("document.querySelector('#resume').click()");
  await wait('.day-phase-running .scene-choices');
  assert.equal(await day(), start, 'Continue returns to the same place.');

  // First errand right, second as another errand, third missed, fourth right.
  let cue = 0;
  for (let scene = 1; scene <= 10; scene++) {
    const place = await text('.place-title');
    await use('.scene-choice:nth-of-type(1) input');
    await until(() => exists('.scene-choice input:checked'), 'choice kept');
    if (scene === 1) {
      await capture('gameplay');
      await use('#look-again');
      await wait('.errand-reminder');
      await use('.stage-actions .play-button');
      await until(() => game("document.activeElement?.id === 'look-again'"), 'focus returns to look again');
    }
    if (learned[place]) {
      cue++;
      if (cue !== 3) {
        await use('#do-errand');
        await wait('.errand-list');
        await noSideScroll();
        if (cue === 1) await capture('list');
        const other = Object.keys(learned).find(name => name !== place);
        await choose('.errand-option', cue === 2 ? learned[other] : learned[place]);
        await wait('.scene-choices');
        await until(() => game("document.activeElement?.id === 'do-errand'"), 'focus returns to the errand button');
        assert.doesNotMatch(await text('.scene-status'), /對了|正確|錯|right|wrong|correct/i, 'A pick is noted without a verdict.');
      }
    }
    await move();
  }
  assert.equal(cue, 4, 'The day visits all four errand places.');

  await wait('.experiment-results');
  await until(() => game('document.fullscreenElement === null'), 'leave fullscreen');
  await noSideScroll();
  await capture('results');
  await game("document.querySelector('.score-details summary').click()");
  assert.equal(await game("document.querySelectorAll('.results-table tbody tr').length"), 4);
  assert.equal(await exists('.score-chart svg'), true);
  await game(`(() => { const select = document.querySelector('.score-analysis select');
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'outcome');
    select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await wait('.outcome-counts');
  const counts = await game("[...document.querySelectorAll('.outcome-count dd')].map(item => Number(item.textContent))");
  assert.equal(counts.reduce((sum, count) => sum + count, 0), 4, 'The four counts add up to every errand.');
  assert.doesNotMatch(await text('.experiment-results'), /正確率|accuracy/i);
  await game("document.querySelector('.score-details').scrollIntoView()");
  await capture('details');
  if (standalone) assert.equal(getSaveAttempts(), 0);
  else {
    await wait('.score-retry-button');
    await game("document.querySelector('.score-retry-button').click()");
    await wait('.score-return-button:not(:disabled)');
    await until(() => game("!document.querySelector('.score-retry-button')"), 'retry saved the result');
    assert.ok(getSaveAttempts() >= 2);
    const records = sqlite.prepare('SELECT * FROM training_records').all();
    assert.equal(records.length, 1);
    assert.equal(records[0].user_id ?? null, accountId);
    const { score } = await ReadSavedGameRecord(records[0], rawDataBucket, version);
    const byScene = [...score.rounds].sort((a, b) => a.scene - b.scene);
    // The errand picked at the wrong place is never undoes an earlier or later right pick.
    assert.equal(byScene[0].outcome, 3);
    assert.equal(byScene[1].outcome, 1);
    assert.ok([0, 2].includes(byScene[2].outcome));
    assert.equal(byScene[3].outcome, 3);
    assert.equal(score.summary.errands, 4);
    assert.equal(score.summary.looked, 1);
  }
  assert.deepEqual(errors, []);
  assert.ok(!requests.some(url => /errands-along-the-way.*(?:settings|score)\.json/.test(url)));
  await game("document.querySelector('.score-return-button').click()");
  await until(() => standalone ? exists('form') : evaluate("!document.querySelector('dialog iframe')"), 'return to launch source');
  console.log(`Errands Along the Way passed with ${touch ? 'touch' : 'keys only'} during play.`);
}
