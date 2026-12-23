import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { setTimeout as Delay } from 'node:timers/promises';
import { guestLobbyHistoryKey } from '../apps/rehabtrainerhub/app/lobbyActivityHistory.js';

const output = resolve(process.env.HUB_OUTPUT_ROOT || join(import.meta.dirname, '../apps/rehabtrainerhub/out'));
const browserPath = [process.env.BRAVE_BIN, 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/usr/bin/brave-browser', '/usr/bin/brave',
].find(path => path && existsSync(path));
assert.ok(browserPath, 'Install Brave or set BRAVE_BIN for the local lobby browser check.');
assert.ok(existsSync(join(output, 'index.html')), 'Build the Hub first with npm run build:hub.');

const artifacts = await mkdtemp(join(tmpdir(), 'lobby-recommendations-'));
const user = { id: 'lobby-browser-fixture', displayName: 'Local player fixture', role: 'patient', profileCompleted: true };
const token = Buffer.from(JSON.stringify({ sub: user.id })).toString('base64url') + '.fixture';
const guestHistory = [
  { gameId: 'hex-schulte', playedAt: '2026-10-05T10:00:00.000Z' },
  { gameId: 'hart-chart', playedAt: '2026-10-04T10:00:00.000Z' },
  { gameId: 'hart-chart', playedAt: '2026-10-03T10:00:00.000Z' },
  { gameId: 'hex-schulte', playedAt: '2026-10-02T10:00:00.000Z' },
  { gameId: 'hart-chart', playedAt: '2026-10-01T10:00:00.000Z' },
  { gameId: 'exploratory-saccade', playedAt: '2026-09-30T10:00:00.000Z' },
];
const guestOnlyActivity = { gameId: 'tongue-catch', playedAt: guestHistory[0].playedAt };
const playCounts = [
  { gameId: 'hex-schulte', count: 2, lastPlayedAt: guestHistory[0].playedAt },
  { gameId: 'hart-chart', count: 3, lastPlayedAt: guestHistory[1].playedAt },
  { gameId: 'exploratory-saccade', count: 1, lastPlayedAt: guestHistory.at(-1).playedAt },
];
const mimeTypes = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.txt': 'text/plain', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
};
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = resolve(output, `.${pathname.endsWith('/') ? `${pathname}index.html` : pathname}`);
    assert.ok(file.startsWith(output + sep), 'Static path must stay in the Hub build.');
    const bytes = await readFile(file);
    response.writeHead(200, { 'Content-Type': mimeTypes[extname(file)] || 'application/octet-stream' }).end(bytes);
  } catch {
    response.writeHead(404).end();
  }
});

const grid = '.module-grid';
const cards = `${grid} [data-runtime-id]`;
const continueRow = '.lobby-continue';
const search = '#module-search-input';
const iframe = '.hub-game-overlay-host dialog[open] iframe';
const keyCodes = { Tab: 9, Enter: 13, Escape: 27 };
const pending = new Map();
const launched = [];
let origin, browser, ws, session, serial = 0;
let browserExit, requestError;
let browserStderr = '';
let signedIn = false;
let progressRequests = 0;

function Send(method, params = {}, sessionId = session) {
  return new Promise((done, reject) => {
    const id = ++serial;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error([`CDP timeout for ${method}.`, browserExit, browserStderr.trim()].filter(Boolean).join('\n')));
    }, 15000);
    pending.set(id, { done, reject, timer });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
}

async function Evaluate(expression) {
  if (requestError) throw requestError;
  const result = await Send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}

async function WaitFor(expression, description = expression) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await Evaluate(expression)) return;
    await Delay(100);
  }
  throw new Error(`Browser condition timed out: ${description}`);
}

function Fulfill(requestId, responseCode, payload, type = 'application/json') {
  const body = payload === undefined ? '' : type === 'application/json' ? JSON.stringify(payload) : payload;
  return Send('Fetch.fulfillRequest', {
    requestId, responseCode,
    responseHeaders: [
      { name: 'Content-Type', value: type },
      { name: 'Access-Control-Allow-Origin', value: origin },
      { name: 'Access-Control-Allow-Credentials', value: 'true' },
      { name: 'Access-Control-Allow-Headers', value: 'authorization, content-type' },
      { name: 'Access-Control-Allow-Methods', value: 'GET, HEAD, POST, OPTIONS' },
    ],
    body: Buffer.from(body).toString('base64'),
  });
}

async function HandleRequest({ requestId, request, networkId }) {
  const url = new URL(request.url);
  const { pathname } = url;
  if (pathname.startsWith('/api/')) {
    if (request.method === 'OPTIONS') return Fulfill(requestId, 204);
    if (pathname === '/api/official-game-sessions' && request.method === 'POST') {
      const postData = request.postData ?? (await Send('Network.getRequestPostData', { requestId: networkId })).postData;
      const { gameId, subjectId } = JSON.parse(postData);
      launched.push(gameId);
      return Fulfill(requestId, 200, { subjectId, version: '1.0.0', token: 'local-session-fixture',
        recordId: '00000000-0000-4000-8000-000000000000', contentSha256: '0'.repeat(64) });
    }
    if (request.method !== 'GET') return Fulfill(requestId, 405);
    if (pathname === '/api/games') return Fulfill(requestId, 200, { games: [] });
    if (pathname === '/api/auth/me') return Fulfill(requestId, signedIn ? 200 : 401, { user });
    if (pathname === '/api/auth/session') return Fulfill(requestId, signedIn ? 200 : 401, { user, token });
    if (pathname === '/api/training-plans/current') return Fulfill(requestId, 200, { plan: {
      id: 'fixture', title: 'Assigned activities', note: '', assignedBy: null,
      items: [{ id: 'item', gameId: 'hart-chart', weeklyTarget: 1, settings: null, completedThisWeek: 0 }],
      week: { start: '2026-10-05', end: '2026-10-11', achieved: false }, achievedWeeks: 0, currentStreak: 0,
      weeksToTitle: 6, titles: [],
    } });
    if (pathname === '/api/progress') {
      const auth = Object.entries(request.headers).find(([name]) => name.toLowerCase() === 'authorization')?.[1];
      assert.ok(signedIn, 'Guest ordering uses device storage.');
      assert.equal(auth, `Bearer ${token}`);
      progressRequests++;
      return Fulfill(requestId, 200, {
        serverDate: '2026-10-05', daysSinceStart: 1, rehabilitationDays: 1, dailyTasks: [], achievements: [],
        recentModules: playCounts.map(play => ({ moduleId: play.gameId, playedAt: play.lastPlayedAt })),
        playCounts,
      });
    }
    return Fulfill(requestId, 404);
  }
  if (/^\/games\/[a-z0-9-]+\/1\.0\.0\/package\/index\.html$/.test(pathname)) {
    return Fulfill(requestId, 200, '<!doctype html><title>Local activity fixture</title>', 'text/html');
  }
  if (url.origin !== origin) return Send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
  return Send('Fetch.continueRequest', { requestId });
}

function OnMessage(event) {
  const message = JSON.parse(event.data);
  const entry = pending.get(message.id);
  if (entry) {
    clearTimeout(entry.timer);
    pending.delete(message.id);
    if (message.error) entry.reject(new Error(JSON.stringify(message.error)));
    else entry.done(message.result);
  }
  if (message.method === 'Fetch.requestPaused') {
    void HandleRequest(message.params).catch(error => {
      // A paused request that the browser cancels before the reply needs no answer.
      if (!error.message.includes('Invalid InterceptionId')) requestError = error;
    });
  }
}

async function WaitForDebugger(port) {
  for (let attempt = 0; attempt < 100 && !browserExit; attempt++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return (await response.json()).webSocketDebuggerUrl;
    } catch {
      // The debugger socket becomes available after Brave starts.
    }
    await Delay(100);
  }
  throw new Error(['Brave debugger did not start.', browserExit, browserStderr.trim()].filter(Boolean).join('\n'));
}

async function Key(key, modifiers = 0) {
  const input = { key, code: key, windowsVirtualKeyCode: keyCodes[key], modifiers };
  const down = key === 'Enter' ? { type: 'keyDown', text: '\r', unmodifiedText: '\r' } : { type: 'rawKeyDown' };
  await Send('Input.dispatchKeyEvent', { ...input, ...down });
  await Send('Input.dispatchKeyEvent', { ...input, type: 'keyUp' });
}

async function Click(selector, touch) {
  const point = await Evaluate(`(() => {
    const button = document.querySelector(${JSON.stringify(selector)});
    button.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = button.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  })()`);
  if (touch) {
    await Send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await Send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    for (const type of ['mousePressed', 'mouseReleased']) {
      await Send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
    }
  }
}

async function CheckCardKeyboard(selector) {
  const order = await Evaluate(`(() => {
    const cards = [...document.querySelectorAll('${selector} .module-card')].slice(0, 3);
    const controls = cards.flatMap(card => [...card.querySelectorAll('button, a')].map(action => ({
      source: action.matches('.module-card-source'),
      title: card.querySelector('h3').textContent,
      name: action.getAttribute('aria-label') || action.textContent,
      height: action.getBoundingClientRect().height,
    })));
    cards[0].querySelector('button, a').focus();
    return controls;
  })()`);
  assert.ok(order.length >= 6);
  for (const reverse of [false, true]) {
    for (let step = 1; step < order.length; step++) {
      const index = reverse ? order.length - 1 - step : step;
      const expected = order[index];
      assert.ok(expected.name.includes(expected.title) && expected.height >= 44, expected.name);
      await Key('Tab', reverse ? 8 : 0);
      const focus = await Evaluate(`(() => {
        const action = document.activeElement;
        const style = getComputedStyle(action);
        return { index: [...document.querySelectorAll('${selector} .module-card :is(button, a)')].indexOf(action),
          visible: action.matches(':focus-visible'), outline: style.outlineStyle,
          size: parseFloat(style.outlineWidth), color: style.outlineColor };
      })()`);
      assert.equal(focus.index, index, 'Tab must reach ' + expected.name);
      assert.ok(focus.visible && focus.outline === 'solid' && focus.size >= 3
        && !['transparent', 'rgba(0, 0, 0, 0)'].includes(focus.color), expected.name);
    }
  }
  const source = selector + ' .module-card-source';
  if (!await Evaluate(`!!document.querySelector('${source}')`)) return;
  await Evaluate(`document.querySelector('${source}').focus()`);
  for (const close of ['escape', 'button']) {
    await Key('Enter');
    await WaitFor("document.activeElement.id === 'activity-source-title'");
    await WaitFor("document.querySelectorAll('.activity-source-dialog:modal details').length === 2");
    assert.equal(await Evaluate("document.querySelectorAll('.activity-source-dialog details[open]').length"), 0);
    await Evaluate("document.querySelector('.activity-source-dialog summary').focus()");
    await Key('Enter');
    await WaitFor("!!document.querySelector('.activity-source-dialog details[open]')");
    if (close === 'escape') await Key('Escape');
    else {
      await Evaluate("document.querySelector('.activity-source-close').focus()");
      await Key('Enter');
    }
    await WaitFor(`document.activeElement === document.querySelector('${source}')`, 'return focus to the source button');
  }
}

async function CheckRecentScroller(selector) {
  const row = await Evaluate(`(() => {
    const list = document.querySelector(${JSON.stringify(selector)});
    return { overflow: list.scrollWidth > list.clientWidth, pageFits: document.documentElement.scrollWidth <= innerWidth,
      tops: [...list.children].map(card => card.getBoundingClientRect().top) };
  })()`);
  assert.ok(row.overflow && row.pageFits);
  assert.equal(row.tops.length, 3);
  assert.equal(new Set(row.tops).size, 1);
}

async function CheckViewport({ width, height, mobile, columns, account }) {
  signedIn = account;
  progressRequests = 0;
  launched.length = 0;
  await Send('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 });
  await Send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: 1 });
  const { identifier } = await Send('Page.addScriptToEvaluateOnNewDocument', { source: `
    if (location.origin === ${JSON.stringify(origin)}) {
      localStorage.setItem(${JSON.stringify(guestLobbyHistoryKey)}, ${JSON.stringify(JSON.stringify(account ? [guestOnlyActivity] : guestHistory))});
      if (${account}) localStorage.setItem('rehabtrainerhub.auth.token', ${JSON.stringify(token)});
      else localStorage.removeItem('rehabtrainerhub.auth.token');
      localStorage.setItem('rehab_hub_tour_seen', '1');
      localStorage.setItem('rehab-trainer-hub-language', ${JSON.stringify(account ? 'en' : 'zh')});
    }
  ` });
  try {
    await Send('Page.navigate', { url: `${origin}/?fixture=${width}-${Number(account)}` });
    await WaitFor(`document.querySelector('${cards}')?.dataset.runtimeId === 'hart-chart'`);
    await Evaluate(`(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await Promise.allSettled(document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime))
        .map(animation => animation.finished));
    })()`);
    if (width <= 600) {
      if (account) await WaitFor("!!document.querySelector('.assigned-practice-plan details:not([open])')");
      assert.ok(await Evaluate(`(() => {
        const first = document.querySelector('.module-grid article');
        const preview = first.querySelector('.module-card-visual').getBoundingClientRect();
        const title = first.querySelector('h3').getBoundingClientRect();
        const help = document.querySelector('.lobby-first-visit');
        const plan = document.querySelector('.assigned-practice-plan');
        if (plan) {
          const rect = plan.getBoundingClientRect();
          const gutter = parseFloat(getComputedStyle(document.querySelector('.lobby-page')).paddingLeft);
          if (Math.abs(rect.left - gutter) > 1 || rect.height > 46) return false;
        }
        return help.querySelectorAll('button, a').length === 1 && help.querySelector('button#hub-guide-button')
          && scrollY === 0 && preview.height > 0 && preview.top >= 0 && title.bottom <= innerHeight
          && document.querySelector('.lobby-start-note').getBoundingClientRect().height > 0;
      })()`), 'The initial viewport includes the first catalog preview and title.');
    }
    const layout = await Evaluate(`(() => {
      const gameGrid = document.querySelector('${grid}');
      const gridStyle = getComputedStyle(gameGrid);
      return { width: innerWidth, height: innerHeight, pageWidth: document.documentElement.scrollWidth,
        hasSeparateSection: !!document.querySelector('#lobby-continue-title'),
        columns: gridStyle.gridTemplateColumns.split(' ').length,
        gridWidth: gameGrid.clientWidth - parseFloat(gridStyle.paddingLeft) - parseFloat(gridStyle.paddingRight),
        cardWidths: [...gameGrid.children].map(card => card.getBoundingClientRect().width),
        items: [...document.querySelectorAll('${cards}')].map(card => {
          const actions = card.querySelector('.official-game-actions');
          actions.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
          const bounds = actions.getBoundingClientRect();
          return { id: card.dataset.runtimeId, title: card.querySelector('h3').textContent,
            hasOrderCue: !!card.querySelector('.module-card-order-cue'),
            targets: [...actions.querySelectorAll('button, a')].map(target => {
              const { width, height, left, right, top, bottom } = target.getBoundingClientRect();
              return { tag: target.tagName, href: target.getAttribute('href'), name: target.getAttribute('aria-label'),
                width, height, insideFooter: left >= bounds.left && right <= bounds.right,
                insideViewport: left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight };
            }) };
        }) };
    })()`);
    assert.deepEqual([layout.width, layout.height], [width, height]);
    assert.ok(layout.pageWidth <= layout.width, `Page scroll width ${layout.pageWidth} exceeds ${layout.width}px.`);
    const minimumWidth = (layout.gridWidth - 24 * (columns - 1)) / columns;
    for (const cardWidth of layout.cardWidths) {
      assert.ok(cardWidth >= minimumWidth - 0.5, `Card width ${cardWidth}px falls below the ${minimumWidth}px minimum.`);
    }
    assert.equal(layout.hasSeparateSection, false);
    assert.equal(layout.columns, columns);
    assert.deepEqual(layout.items.slice(0, 4).map(item => item.id), [
      'hart-chart', 'hex-schulte', 'exploratory-saccade', 'schulte-grid',
    ]);
    const [hartChart, hexSchulte, exploratorySaccade, schulteGrid] = layout.items;
    for (const item of layout.items) {
      assert.equal(item.hasOrderCue, false, `${item.id} should omit the order cue.`);
      assert.deepEqual(item.targets.map(target => [target.tag, target.href]), [
        ['BUTTON', null], ['A', `/games/${item.id}/`],
      ], `${item.id} should have Start and Install in the footer.`);
      for (const target of item.targets) {
        assert.ok(target.name?.includes(item.title), `${item.id} action should name the activity.`);
        assert.ok(target.width >= 44 && target.height >= 44, `${target.name} is ${target.width}x${target.height}.`);
        assert.ok(target.insideFooter && target.insideViewport, `${target.name} should fit the footer and viewport.`);
      }
    }
    assert.equal(progressRequests, account ? 1 : 0);
    const firstButton = `${cards}[data-runtime-id="${hartChart.id}"] .official-game-actions > button`;
    await Click(firstButton, mobile);
    await WaitFor(`!!document.querySelector('${iframe}')`);
    assert.match(new URL(await Evaluate(`document.querySelector('${iframe}').src`)).pathname, /^\/games\/hart-chart\//);
    await Key('Escape');
    await WaitFor(`!document.querySelector('.hub-game-overlay-host')`);
    await WaitFor(`document.activeElement === document.querySelector('${firstButton}')`, 'focus returns to the catalog card');
    await CheckCardKeyboard(grid);

    const selected = schulteGrid;
    const cardButton = `${cards}[data-runtime-id="${selected.id}"] .official-game-actions > button`;
    if (mobile) await Click(cardButton, true);
    else {
      await Evaluate(`document.querySelector(${JSON.stringify(cardButton)}).focus()`);
      await Key('Enter');
    }
    await WaitFor(`!!document.querySelector('${iframe}')`, `${selected.id} overlay via ${mobile ? 'touch' : 'Enter'}`);
    const source = await Evaluate(`document.querySelector('${iframe}').src`);
    assert.match(new URL(source).pathname, new RegExp(`^/games/${selected.id}/`));
    await Key('Escape');
    await WaitFor(`!document.querySelector('.hub-game-overlay-host')`);

    await Evaluate(`document.querySelector('${search}').focus()`);
    await Send('Input.insertText', { text: account ? 'Schulte' : '舒爾特' });
    const expectedMatches = [hexSchulte.id, schulteGrid.id];
    await WaitFor(`JSON.stringify([...document.querySelectorAll('${cards}')].map(card => card.dataset.runtimeId))
      === ${JSON.stringify(JSON.stringify(expectedMatches))}`, 'search results retain the relative order of the Schulte cards');
    assert.ok(await Evaluate(`!document.querySelector('${continueRow}')`));
    await Click(cardButton, mobile);
    await WaitFor(`!!document.querySelector('${iframe}')`, `${selected.id} overlay from the matching catalog card`);
    assert.equal(await Evaluate(`document.querySelector('${iframe}').src`), source);
    assert.deepEqual(launched, [hartChart.id, selected.id, selected.id]);
    await Key('Escape');
    await WaitFor(`!document.querySelector('.hub-game-overlay-host')`);
    if (account && width <= 600) {
      await Send('Page.navigate', { url: origin + '/progress/' });
      await WaitFor("document.querySelectorAll('.recent-module-grid .module-card').length === 3");
      await CheckRecentScroller('.recent-module-grid');
      await CheckCardKeyboard('.recent-module-grid');
    }
  } finally {
    await Send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
}

try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = `http://127.0.0.1:${server.address().port}`;
  const debugProbe = createServer();
  debugProbe.listen(0, '127.0.0.1');
  await once(debugProbe, 'listening');
  const debugPort = debugProbe.address().port;
  await new Promise(done => debugProbe.close(done));
  browser = spawn(browserPath, ['--headless=new', '--no-first-run', '--disable-gpu',
    `--remote-debugging-port=${debugPort}`, `--user-data-dir=${join(artifacts, 'profile')}`, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  browser.stderr.on('data', chunk => { browserStderr = (browserStderr + chunk).slice(-4000); });
  browser.once('error', error => { browserExit = error.message; });
  browser.once('exit', (code, signal) => { browserExit = `Brave exited with ${code ?? signal}.`; });

  ws = new WebSocket(await WaitForDebugger(debugPort));
  await once(ws, 'open');
  ws.addEventListener('message', OnMessage);
  const target = await Send('Target.createTarget', { url: 'about:blank' }, null);
  session = (await Send('Target.attachToTarget', { targetId: target.targetId, flatten: true }, null)).sessionId;
  await Send('Page.enable');
  await Send('Runtime.enable');
  await Send('Network.enable');
  await Send('Network.setBypassServiceWorker', { bypass: true });
  await Send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await Send('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] });

  const sizes = [
    { width: 360, height: 780, mobile: true, columns: 1 },
    { width: 430, height: 932, mobile: true, columns: 1 },
    { width: 600, height: 900, mobile: true, columns: 1 },
    { width: 390, height: 844, mobile: true, columns: 1 },
    { width: 820, height: 1180, mobile: true, columns: 2 },
    { width: 1440, height: 900, mobile: false, columns: 3 },
  ];
  for (const viewport of [false, true].flatMap(account => sizes.map(size => ({ ...size, account })))) {
    const name = `${viewport.account ? 'signed-in' : 'guest'}-${viewport.width}x${viewport.height}`;
    try {
      await CheckViewport(viewport);
      console.log(`PASS ${name}`);
    } catch (error) {
      process.exitCode = 1;
      console.error(`FAIL ${name}: ${error.message}`);
      const path = join(artifacts, `${name}-failure.png`);
      const screenshot = await Send('Page.captureScreenshot', { format: 'png' }).catch(() => null);
      if (screenshot) {
        await writeFile(path, Buffer.from(screenshot.data, 'base64'));
        console.error(`Screenshot: ${path}`);
      }
    }
  }
} finally {
  if (ws?.readyState === WebSocket.OPEN) await Send('Browser.close', {}, null).catch(() => {});
  ws?.close();
  browser?.kill();
  server.closeAllConnections();
  await new Promise(done => server.close(done));
}
