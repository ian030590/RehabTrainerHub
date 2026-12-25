import assert from 'node:assert/strict';
import { ReadSavedGameRecord } from './r2-browser-fixtures.mjs';
import { CheckSettingsPresentation, CheckConfirmationPresentation } from './r2-game-ui-browser.mjs';

/** Plays one set with real keys on desktop or emulated touches on phones, then checks the saved record.
    Without --listen it plays the picture version. With --listen it passes the sound test, answers two questions,
    lets speech fail and finishes with pictures. Speech is a silent fake: no sound is made or verified here.
    Saving goes to the local test server, which refuses the first try: it is a simulation, not the live Hub. */
export async function CheckHearRead({ game, evaluate, send, until, standalone, english, touch, capture,
  sqlite, rawDataBucket, gameContext, session, getSaveAttempts, requests, errors, version, accountId }) {
  const listen = process.argv.includes('--listen');
  const exists = selector => game(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
  const wait = selector => until(() => exists(selector), selector);
  const press = async (key, code, number) => {
    const event = { key, code, windowsVirtualKeyCode: number };
    const typed = key === 'Enter' ? '\r' : key.length === 1 ? key : undefined;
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
    assert.fail(`Tab does not reach ${selector}.`);
  };
  const noSideScroll = async () => assert.equal(await game('document.documentElement.scrollWidth <= innerWidth'), true, 'No sideways scrolling.');

  await wait('form .btn-primary:not(:disabled)');
  await until(() => game(`document.documentElement.lang === '${english ? 'en' : 'zh-TW'}'`), 'language');
  // A silent stand-in for the Taiwan Mandarin voice, inside the game frame only.
  await game(`(() => {
    window.__spoken = [];
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
      getVoices: () => [{ lang: 'zh-TW', name: 'Fake', localService: true }],
      cancel() {}, addEventListener() {}, removeEventListener() {},
      speak(utterance) { window.__spoken.push(utterance.text); setTimeout(() => {
        if (window.__speechFails) utterance.onerror?.({ error: 'synthesis-failed' });
        else { utterance.onstart?.(); utterance.onend?.(); }
      }, 20); },
    } });
  })()`);
  await CheckSettingsPresentation(game);
  await noSideScroll();
  await capture('settings');
  if (!listen) await game("document.querySelector('input[name=mode][value=picture]').click()");
  await game("document.querySelector('form .btn-primary').click()");
  await wait('.game-tour-spotlight');
  for (let step = 0; step < 8 && !await exists('.training-confirmation'); step++) {
    await pause();
    await game("document.querySelector('.game-tour-actions .btn-primary')?.click()");
    await pause();
  }
  await wait('.training-confirmation');
  await CheckConfirmationPresentation(game);
  if (listen) {
    await until(() => game("document.activeElement?.matches('[data-sound-focus]')"), 'focus on the sound test');
    assert.equal(await game("document.querySelector('#start').disabled"), true, 'Start waits for the sound test.');
    await capture('confirmation');
    await use('[data-sound-focus]');
    await use('.sound-actions .btn-primary');
    await wait('#start:not(:disabled)');
    assert.deepEqual(await game('window.__spoken'), ['書']);
  } else {
    await until(() => game("document.activeElement?.id === 'start'"), 'focus on Start, not on Back');
    await capture('confirmation');
  }
  await use('#start');

  await use('.start-word');
  for (let word = 1; word <= 10; word++) {
    await wait('.stage-panel #next-step');
    await noSideScroll();
    if (word === 1) await capture('study');
    await use('#next-step');
  }
  for (let question = 1; question <= 20; question++) {
    await wait('.answer');
    await noSideScroll();
    if (question === 1) {
      await capture('judge');
      await use('#stop');
      await wait('#resume');
      await game("document.querySelector('#resume').click()");
      await wait('.answer');
    }
    // Answering "same" every time is right for half of the questions.
    if (touch || question === 1) await use('.answer');
    else { await pause(); await press('f', 'KeyF', 70); }
    await wait('.verdict');
    if (question === 2) await capture('feedback');
    if (listen && question === 2) {
      await game('window.__speechFails = true');
      await use('#next-step');
      await wait('#resume');
      assert.ok(await exists('.game-interrupt-panel .btn-ghost + .btn-ghost'), 'The picture version is offered.');
      await capture('sound-failed');
      await use('.game-interrupt-panel .btn-ghost + .btn-ghost');
      await wait('.stage .word-card svg');
      assert.equal(await exists('.listen-card'), false);
    } else await use('#next-step');
  }
  await wait('.rest-panel #next-step');
  await noSideScroll();
  await capture('group-end');
  await use('#next-step');

  await wait('.experiment-results');
  await until(() => game('document.fullscreenElement === null'), 'leave fullscreen');
  const viewport = await evaluate('[innerWidth, innerHeight]');
  for (const [width, height] of [[320, 640], [390, 844], [1440, 900]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch }, session);
    await pause();
    await noSideScroll();
    const spill = await game(`(() => { const cards = [...document.querySelectorAll('.seen-words li')];
      return { cards: cards.length, over: cards.filter(card => { const box = card.getBoundingClientRect();
        return card.scrollWidth > card.clientWidth + 1 || [...card.querySelectorAll('p, p > *:not(.sr-only)')].some(text => {
          const rect = text.getBoundingClientRect(); return rect.left < box.left - 1 || rect.right > box.right + 1; }); }).length }; })()`);
    assert.ok(spill.cards >= 10);
    assert.equal(spill.over, 0, `Word card text stays inside the card at ${width}px.`);
    await capture(`results-${width}`);
  }
  await send('Emulation.setDeviceMetricsOverride', { width: viewport[0], height: viewport[1], deviceScaleFactor: 1, mobile: touch }, session);
  await game("document.querySelector('.score-details summary').click()");
  assert.equal(await game("document.querySelectorAll('.results-table tbody tr').length"), 20);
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
    assert.equal(score.summary.answered, 20);
    assert.equal(score.summary.pictureTrials, listen ? 18 : 20);
    assert.equal(score.rounds.length, 20);
  }
  assert.deepEqual(errors, []);
  assert.ok(!requests.some(url => /hear-read.*(?:settings|score)\.json/.test(url)));
  await game("document.querySelector('.score-return-button').click()");
  await until(() => standalone ? exists('form') : evaluate("!document.querySelector('dialog iframe')"), 'return to launch source');
  console.log(`Hear Read passed (${listen ? 'listening, then pictures after a simulated speech failure' : 'picture version'}) with ${touch ? 'emulated touch' : 'keys'}; speech was a silent fake; saving was ${standalone ? 'not used' : 'simulated, with one refused try'}.`);
}
