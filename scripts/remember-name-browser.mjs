import assert from 'node:assert/strict';
import { ReadSavedGameRecord } from './r2-browser-fixtures.mjs';
import { CheckSettingsPresentation, CheckConfirmationPresentation } from './r2-game-ui-browser.mjs';

/** Plays one round of three people with real keys on desktop or emulated touches on phones, then checks the saved record.
    Add --choice for the four-name version. Saving goes to the local test server, which refuses the first try:
    it is a simulation, not the live Hub. Hiding the tab is simulated with a visibilitychange event. */
export async function CheckRememberName({ game, evaluate, send, until, standalone, english, touch, capture,
  sqlite, rawDataBucket, gameContext, session, getSaveAttempts, requests, errors, version, accountId }) {
  const choice = process.argv.includes('--choice');
  const exists = selector => game(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
  const wait = selector => until(() => exists(selector), selector);
  // Presses that land within 350 ms of a screen change are ignored by design.
  const pause = () => new Promise(resolve => setTimeout(resolve, 380));
  const press = async (key, code, number) => {
    await pause();
    const event = { key, code, windowsVirtualKeyCode: number };
    const typed = key === 'Enter' ? '\r' : key.length === 1 ? key : undefined;
    await send('Input.dispatchKeyEvent', { ...event, type: 'keyDown', text: typed, unmodifiedText: typed }, session);
    await send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' }, session);
  };
  const tap = async selector => {
    await wait(selector);
    await pause();
    const point = await game(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      element.scrollIntoView({ block: 'center' });
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2, width, height };
    })()`);
    assert.ok(point.width >= 48 && point.height >= 48, `${selector} is at least 48 px to touch.`);
    const target = gameContext.session || session;
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: point.x, y: point.y }] }, target);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, target);
  };
  const click = async selector => { await wait(selector); await pause(); await game(`document.querySelector(${JSON.stringify(selector)}).click()`); };
  // Desktop reaches the control with Tab, then presses the key the screen announces. Phones tap the same controls.
  const use = async (selector, key = 'Enter', code = 'Enter', number = 13) => {
    if (touch) return tap(selector);
    await wait(selector);
    for (let presses = 0; presses < 24; presses++) {
      if (await game(`document.activeElement === document.querySelector(${JSON.stringify(selector)})`)) {
        assert.notEqual(await game('getComputedStyle(document.activeElement).outlineStyle'), 'none', `${selector} shows its keyboard focus.`);
        await press(key, code, number);
        return;
      }
      await press('Tab', 'Tab', 9);
      await until(() => game('document.hasFocus() && document.activeElement !== document.body'), 'focus back in the game', 1000)
        .catch(() => {});
    }
    assert.fail(`Tab does not reach ${selector}.`);
  };
  const noSideScroll = async () => assert.equal(await game('document.documentElement.scrollWidth <= innerWidth'), true, 'No sideways scrolling.');
  const shown = new Set();
  const look = async name => { await noSideScroll(); if (!shown.has(name)) { shown.add(name); await capture(name); } };

  await wait('form .btn-primary:not(:disabled)');
  await until(() => game(`document.documentElement.lang === '${english ? 'en' : 'zh-TW'}'`), 'language');
  await CheckSettingsPresentation(game);
  await click('input[name=people][value="3"]');
  if (choice) await click('input[name=mode][value=choice]');
  await look('settings');
  await click('form .btn-primary');
  await wait('.game-tour-spotlight');
  await look('tour');
  for (let step = 0; step < 8 && !await exists('.training-confirmation'); step++) await click('.game-tour-actions .btn-primary');
  await wait('.training-confirmation');
  await CheckConfirmationPresentation(game);
  await until(() => game("document.activeElement?.id === 'start'"), 'focus on Start, not on Back');
  await look('confirmation');
  await use('#start');

  let asked = 0, stopped = false, hidden = false;
  for (let turn = 0; turn < 90; turn++) {
    await wait('.stage, .stage-panel, .experiment-results');
    await pause();
    const screen = await game(`(() => { const has = selector => Boolean(document.querySelector(selector));
      return has('.experiment-results') ? 'results' : has('.final-panel') ? 'finalIntro' : has('.judge-actions') ? 'judge'
        : has('.reveal-actions') || has('.choice-actions') ? 'ask' : has('.feedback-panel') ? 'feedback'
        : has('.number') ? (has('.ask-line') ? 'rest' : 'filler') : 'study'; })()`);
    if (screen === 'results') break;
    await look(screen);
    if (screen === 'ask' && !stopped) {
      stopped = true;
      const before = await game("document.querySelector('.stage .face').innerHTML");
      await click('#stop');
      await wait('#resume');
      await look('paused');
      await click('#resume');
      await wait('.stage .face');
      assert.equal(await game("document.querySelector('.stage .face').innerHTML"), before, 'Continue returns to the same question.');
    } else if (screen === 'ask' && !hidden) {
      hidden = true;
      await game(`(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
        document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; })()`);
      await wait('#resume');
      await click('#resume');
    }
    if (screen === 'study' || screen === 'feedback' || screen === 'finalIntro') await use('#next-step', ' ', 'Space', 32);
    else if (screen === 'ask') {
      if (choice) await use(`.choice-actions .answer:nth-child(${1 + asked % 4})`, String(1 + asked % 4), `Digit${1 + asked % 4}`, 49 + asked % 4);
      else await use('#next-step', ' ', 'Space', 32);
      asked++;
    } else if (screen === 'judge') await use(`.judge-actions button:nth-child(${1 + asked % 2})`, String(1 + asked % 2), `Digit${1 + asked % 2}`, 49 + asked % 2);
    else if (screen === 'filler') await use('.pair-actions button', '1', 'Digit1', 49);
    else await use('.rest-panel > .quiet-button');
  }

  await wait('.experiment-results');
  await until(() => game('document.fullscreenElement === null'), 'leave fullscreen');
  const viewport = await evaluate('[innerWidth, innerHeight]');
  for (const [width, height] of [[320, 640], [390, 844], [1440, 900]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch }, session);
    await pause();
    await noSideScroll();
    await capture(`results-${width}`);
  }
  await send('Emulation.setDeviceMetricsOverride', { width: viewport[0], height: viewport[1], deviceScaleFactor: 1, mobile: touch }, session);
  assert.equal(await game("document.querySelectorAll('.met-people li').length"), 3);
  await game("document.querySelector('.score-details summary').click()");
  const rows = await game("document.querySelectorAll('.results-table tbody tr').length");
  assert.ok(rows >= 15);
  assert.equal(await exists('.score-chart svg'), true);
  await noSideScroll();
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
    assert.equal(score.rounds.length, rows);
    assert.equal(score.summary.finalAsked, 3);
    assert.equal(score.summary.selfReport, choice ? 0 : 1);
  }
  assert.deepEqual(errors, []);
  assert.ok(!requests.some(url => /remember-name.*(?:settings|score)\.json/.test(url)));
  await game("document.querySelector('.score-return-button').click()");
  await until(() => standalone ? exists('form') : evaluate("!document.querySelector('dialog iframe')"), 'return to launch source');
  console.log(`Remember a Name passed (${choice ? 'four names' : 'self-check'}) with ${touch ? 'emulated touch' : 'keys'}; saving was ${standalone ? 'not used' : 'simulated, with one refused try'}.`);
}
