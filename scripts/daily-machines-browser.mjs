import assert from 'node:assert/strict';
import { ReadSavedGameRecord } from './r2-browser-fixtures.mjs';
import { CheckSettingsPresentation, CheckConfirmationPresentation } from './r2-game-ui-browser.mjs';

/** Does all three tasks with real keys on desktop or emulated touches on phones, then checks the saved record.
    Saving goes to the local test server, which refuses the first try: it is a simulation, not the live Hub. */
export async function CheckDailyMachines({ game, evaluate, send, until, standalone, english, touch, capture,
  sqlite, rawDataBucket, gameContext, session, getSaveAttempts, requests, errors, version, accountId }) {
  const exists = selector => game(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
  const wait = selector => until(() => exists(selector), selector);
  const text = selector => game(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`);
  const press = async (key, code, number) => {
    const event = { key, code, windowsVirtualKeyCode: number };
    const typed = key === 'Enter' ? '\r' : /^[ 0-9]$/.test(key) ? key : undefined;
    await send('Input.dispatchKeyEvent', { ...event, type: 'keyDown', text: typed, unmodifiedText: typed }, session);
    await send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' }, session);
  };
  // Presses that land within 350 ms of a screen change are ignored by design.
  const pause = () => new Promise(resolve => setTimeout(resolve, 380));
  const use = async selector => {
    await wait(selector);
    await pause();
    if (touch) {
      const point = await game(`(() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        element.scrollIntoView({ block: 'center' });
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2, width, height };
      })()`);
      assert.ok(point.width >= 44 && point.height >= 44, `${selector} is at least 44 px to touch.`);
      const target = gameContext.session || session;
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: point.x, y: point.y }] }, target);
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, target);
      return;
    }
    for (let presses = 0; presses < 24; presses++) {
      if (await game(`document.activeElement === document.querySelector(${JSON.stringify(selector)})`)) {
        assert.notEqual(await game('getComputedStyle(document.activeElement).outlineStyle'), 'none', `${selector} shows its keyboard focus.`);
        await press('Enter', 'Enter', 13);
        return;
      }
      await press('Tab', 'Tab', 9);
      await until(() => game('document.hasFocus() && document.activeElement !== document.body'), 'focus back in the game', 1000)
        .catch(() => {});
    }
    assert.fail(`Tab does not reach ${selector} on "${await text('#stage-title')}".`);
  };
  const noSideScroll = async () => assert.equal(await game('document.documentElement.scrollWidth <= innerWidth'), true, 'No sideways scrolling.');
  const where = () => game("`${document.querySelector('.machine-title')?.textContent}|${document.querySelector('.step-count')?.textContent}|${document.querySelector('#stage-title')?.className}`");
  let hints = 0;
  // Presses until this step is left. Wrong presses bring hints and, in the end, outline the right control.
  const finishStep = async () => {
    const start = await where();
    for (let turn = 0; turn < 60; turn++) {
      await pause();
      if (await where() !== start) return;
      if (await text('.help-region')) hints++;
      if (await exists('.slot')) {
        const wrong = await game(`(() => { const slots = [...document.querySelectorAll('.slot')];
          if (!slots.some(slot => slot.classList.contains('is-target'))) return 0;
          return slots.findIndex(slot => (slot.getAttribute('aria-pressed') === 'true') !== slot.classList.contains('is-target')) + 1; })()`);
        if (wrong) await use(`.slot:nth-child(${wrong})`);
        else {
          if (!await exists('.slot[aria-pressed=true]')) await use('.slot:nth-child(1)');
          await use('.stage-actions .play-button');
        }
      } else if (await exists('.keypad')) {
        const digit = await game("document.querySelector('.key.is-target')?.textContent ?? null") ?? String(turn % 10);
        // A real keyboard may type the number instead of pressing the key on screen.
        if (touch) await use(`.key-${digit}`);
        else await press(digit, `Digit${digit}`, 48 + Number(digit));
      } else {
        const target = await game("[...document.querySelectorAll('.option')].findIndex(option => option.classList.contains('is-target')) + 1");
        const count = await game("document.querySelectorAll('.option').length");
        await use(`.option:nth-child(${target || turn % count + 1})`);
      }
    }
    assert.fail(`The step "${start}" never ends.`);
  };

  await wait('form .btn-primary:not(:disabled)');
  await until(() => game(`document.documentElement.lang === '${english ? 'en' : 'zh-TW'}'`), 'language');
  await CheckSettingsPresentation(game);
  await noSideScroll();
  await capture('settings');
  await game("document.querySelector('form .btn-primary').click()");
  for (let step = 1; step <= 4; step++) {
    await wait('.game-tour-spotlight');
    await pause();
    await capture(`tutorial-${step}`);
    await game("document.querySelector('.game-tour-actions .btn-primary').click()");
  }
  await wait('.training-confirmation');
  await CheckConfirmationPresentation(game);
  await until(() => game("document.activeElement?.id === 'start'"), 'focus on Start, not on Back');
  await capture('confirmation');
  await game("document.querySelector('#start').click()");

  for (let task = 1; task <= 3; task++) {
    await wait('.stage-sheet .play-button');
    await noSideScroll();
    await use('.stage-sheet .play-button');
    await wait('.stage-step');
    if (task === 1) {
      // The first question asks for the station on the sheet, so any other choice is wrong.
      const wrong = await game(`[...document.querySelectorAll('.option')].findIndex(option =>
        option.textContent !== document.querySelector('.task-sheet dd').textContent) + 1`);
      await use(`.option:nth-child(${wrong})`);
      await wait('.feedback');
      await capture('hint');
      await use('#stop');
      await wait('#resume');
      await game("document.querySelector('#resume').click()");
      await wait('.stage-step .option');
    }
    for (let step = 0; step < 6 && await exists('.stage-step'); step++) {
      await noSideScroll();
      await finishStep();
    }
    await wait('.stage-cardDone');
    await capture(`task-${task}-done`);
    await use('.stage-cardDone .play-button');
  }
  assert.ok(hints > 0);

  await wait('.experiment-results');
  await until(() => game('document.fullscreenElement === null'), 'leave fullscreen');
  await noSideScroll();
  await capture('results');
  await game("document.querySelector('.score-details summary').click()");
  assert.ok(await game("document.querySelectorAll('.results-table tbody tr').length") > 0);
  assert.equal(await exists('.score-chart svg'), true);
  await noSideScroll();
  await capture('details');
  if (standalone) assert.equal(getSaveAttempts(), 0);
  else {
    await wait('.score-retry-button');
    await capture('save-failed');
    await game("document.querySelector('.score-retry-button').click()");
    await wait('.score-return-button:not(:disabled)');
    await until(() => game("!document.querySelector('.score-retry-button')"), 'retry saved the result');
    assert.ok(getSaveAttempts() >= 2);
    const records = sqlite.prepare('SELECT * FROM training_records').all();
    assert.equal(records.length, 1);
    assert.equal(records[0].user_id ?? null, accountId);
    const { score } = await ReadSavedGameRecord(records[0], rawDataBucket, version);
    assert.equal(score.summary.steps, 11);
    assert.ok(score.summary.errors > 0);
    assert.equal(score.rounds.length, 11);
  }
  assert.deepEqual(errors, []);
  assert.ok(!requests.some(url => /daily-machines.*(?:settings|score)\.json/.test(url)));
  await game("document.querySelector('.score-return-button').click()");
  await until(() => standalone ? exists('form') : evaluate("!document.querySelector('dialog iframe')"), 'return to launch source');
  console.log(`Daily Machines passed with ${touch ? 'emulated touch' : 'keys only'} during play; saving was ${standalone ? 'not used' : 'simulated, with one refused try'}.`);
}
