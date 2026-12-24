import assert from 'node:assert/strict';
import { ReadSavedGameRecord } from './r2-browser-fixtures.mjs';
import { CheckSettingsPresentation, CheckConfirmationPresentation } from './r2-game-ui-browser.mjs';

/** Plays three pictures with real keys on desktop or real touches on phones and tablets, then checks the saved record. */
export async function CheckFindTheWord({ game, evaluate, send, until, standalone, english, touch, capture,
  sqlite, rawDataBucket, gameContext, session, getSaveAttempts, requests, errors, version, accountId }) {
  const exists = selector => game(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
  const wait = selector => until(() => exists(selector), selector);
  const text = selector => game(`document.querySelector(${JSON.stringify(selector)})?.textContent`);
  const press = async (key, code, number, modifiers = 0) => {
    const event = { key, code, windowsVirtualKeyCode: number, modifiers };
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
        element.scrollIntoView({ block: 'nearest' });
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2 };
      })()`);
      const target = gameContext.session || session;
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] }, target);
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, target);
      return;
    }
    for (let presses = 0; presses < 12; presses++) {
      if (await game(`document.activeElement === document.querySelector(${JSON.stringify(selector)})`)) {
        const ring = await game("getComputedStyle(document.activeElement).outlineStyle");
        assert.notEqual(ring, 'none', `${selector} shows its keyboard focus.`);
        await press('Enter', 'Enter', 13);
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
  const stageChanged = async title => until(async () => await text('#stage-title') !== title, `leave "${title}"`);
  const noSideScroll = async () => assert.equal(await game('document.documentElement.scrollWidth <= innerWidth'), true, 'No sideways scrolling.');
  const covered = async () => {
    assert.equal(await exists('.name-strip[data-open]'), false, 'The name stays covered before the self check.');
    assert.match(await text('.name-cover'), english ? /covered/i : /還沒翻開/);
  };

  await wait('form .btn-primary:not(:disabled)');
  await until(() => game(`document.documentElement.lang === '${english ? 'en' : 'zh-TW'}'`), 'language');
  await CheckSettingsPresentation(game);
  await capture('settings');
  await game("document.querySelector('input[name=pictureCount]:checked').focus()");
  await press('ArrowLeft', 'ArrowLeft', 37);
  await until(() => game("document.querySelector('[name=pictureCount]:checked').value === '3'"), 'three pictures');
  await game("document.querySelector('[name=sentence]').click()");
  await game("document.querySelector('form .btn-primary').click()");
  const targets = [];
  for (let step = 1; step <= 4; step++) {
    await wait('.game-tour-spotlight');
    await new Promise(resolve => setTimeout(resolve, 350));
    targets.push(await text('.game-tour h2, .game-tour h3'));
    await capture(`tutorial-${step}`);
    await game("document.querySelector('.game-tour-actions .btn-primary').click()");
  }
  assert.equal(new Set(targets).size, 4, 'The tutorial has four different steps.');
  await wait('.training-confirmation');
  await CheckConfirmationPresentation(game);
  await capture('confirmation');
  await game("document.querySelector('#start').click()");
  await wait('.word-phase-running .play-button');
  await noSideScroll();
  await covered();
  const firstTitle = await text('#stage-title');

  // Stop, look at the pause panel, continue at the same step.
  await use('#stop');
  await wait('#resume');
  await capture('paused');
  await game("document.querySelector('#resume').click()");
  await wait('.word-phase-running .play-button');
  assert.equal(await text('#stage-title'), firstTitle, 'Continue returns to the same step.');

  // Picture 1: not yet, one question with both hints and an option, sentence.
  await use('.play-button-plain');
  await stageChanged(firstTitle);
  await use('.hint-button');
  await wait('.hint-text');
  await use('.hint-button');
  await wait('[data-option]');
  await noSideScroll();
  await covered();
  await capture('gameplay');
  await use('[data-option]');
  await wait('.explanation');
  await capture('answer');
  for (let question = 0; question < 3; question++) {
    const title = await text('#stage-title');
    await use('#next-step');
    await stageChanged(title);
  }
  await covered();
  await use('.play-button');
  await wait('.name-strip[data-open]');
  await capture('check');
  await use('.check-actions button:nth-child(1)');
  await wait('.example-sentence');
  await capture('sentence');
  await use('.stage-actions .play-button');
  await until(async () => await text('#stage-title') === firstTitle, 'second picture');

  // Picture 2 is skipped. Picture 3 is played without hints and marked "not sure".
  await use('.quiet-actions .quiet-button:last-child');
  await until(async () => /3/.test((await text('.picture-progress')).slice(0, english ? 9 : 4)), 'third picture');
  await use('.play-button');
  for (let question = 0; question < 3; question++) {
    const title = await text('#stage-title');
    await use('#next-step');
    await stageChanged(title);
  }
  await use('.play-button');
  await use('.check-actions button:nth-child(2)');
  await wait('.example-sentence');
  await use('.stage-actions .play-button');

  await wait('.experiment-results');
  await until(() => game('document.fullscreenElement === null'), 'leave fullscreen');
  await noSideScroll();
  await capture('results');
  await game("document.querySelector('.score-details summary').click()");
  assert.equal(await game("document.querySelectorAll('.results-table tbody tr').length"), 3);
  assert.equal(await exists('.score-chart svg'), true);
  assert.doesNotMatch(await text('.experiment-results'), /正確率|答對|accuracy/i);
  await game("document.querySelector('.score-details').scrollIntoView()");
  await capture('details');
  if (standalone) {
    assert.equal(getSaveAttempts(), 0);
  } else {
    await wait('.score-retry-button');
    await game("document.querySelector('.score-retry-button').click()");
    await wait('.score-return-button:not(:disabled)');
    await until(() => game("!document.querySelector('.score-retry-button')"), 'retry saved the result');
    assert.ok(getSaveAttempts() >= 2);
    const records = sqlite.prepare('SELECT * FROM training_records').all();
    assert.equal(records.length, 1);
    assert.equal(records[0].user_id ?? null, accountId);
    const saved = await ReadSavedGameRecord(records[0], rawDataBucket, version);
    assert.deepEqual(saved.score.rounds.map(row => row.trial), [1, 2, 3]);
    assert.deepEqual(saved.score.rounds.map(row => row.skipped), [0, 1, 0]);
    assert.deepEqual(saved.score.rounds.map(row => row.before), [0, null, 1]);
    assert.deepEqual(saved.score.rounds.map(row => row.after), [2, null, 1]);
    assert.deepEqual(saved.score.rounds.map(row => row.hintLevel), [2, 0, 0]);
    assert.ok([0, 1].includes(saved.score.rounds[0].kind), 'The first option choice is kept.');
    assert.equal(saved.score.summary.finished, 2);
    assert.equal(saved.score.summary.skipped, 1);
  }
  assert.deepEqual(errors, []);
  assert.ok(!requests.some(url => /find-the-word.*(?:settings|score)\.json/.test(url)));
  await game("document.querySelector('.score-return-button').click()");
  await until(() => standalone ? exists('form') : evaluate("!document.querySelector('dialog iframe')"), 'return to launch source');
  console.log(`Find the Word passed with ${touch ? 'touch' : 'keys only'} during play.`);
}
