import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { setTimeout as Delay } from 'node:timers/promises';

const root = resolve(import.meta.dirname, '..');
const output = resolve(process.env.HUB_OUTPUT_ROOT || resolve(root, 'apps/rehabtrainerhub/out'));
const browserPath = [process.env.BRAVE_BIN || 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/usr/bin/brave-browser', '/usr/bin/brave',
].find(path => existsSync(path));
assert.ok(browserPath, 'Install Brave or set BRAVE_BIN for the local similarity browser check.');
assert.ok(existsSync(join(output, 'admin', 'index.html')), 'Build the Hub first with npm run build:hub.');

const artifacts = await mkdtemp(join(tmpdir(), 'admin-similarity-'));
const gameFeatures = JSON.parse(await readFile(resolve(root, 'apps/rehabtrainerhub/recommendation/gameFeatures.json'), 'utf8')).games;
const gameIds = Object.keys(gameFeatures).sort();
const user = { id: 'similarity-browser-fixture', displayName: 'Local admin fixture', role: 'admin', profileCompleted: true };
const token = Buffer.from(JSON.stringify({ sub: user.id })).toString('base64url') + '.x';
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

let origin, browser, ws, session, serial = 0;
let browserExit, requestError;
let browserStderr = '';
const pending = new Map();
const panelSelector = '#admin-panel-similarity';
const pickerSelector = '#admin-similarity-game';
const keyCodes = { Tab: 9, Enter: 13, Escape: 27, Home: 36, End: 35, ArrowRight: 39, ArrowLeft: 37, ArrowDown: 40 };
const responses = {
  '/api/auth/me': { user },
  '/api/auth/session': { user, token },
  '/api/admin/overview': { summary: { patientCount: 0, recordCount: 0, trainingDays: 0, latestActivityAt: null }, patients: [] },
  '/api/admin/records': { records: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } },
  '/api/admin/game-releases': { releases: [] },
  '/api/admin/training-plans': { plan: null },
  '/api/training-plans/current': { plan: null },
  '/api/games': { games: [] },
};

function Send(method, params = {}, sessionId = session) {
  return new Promise((done, reject) => {
    const id = ++serial;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP timeout for ${method}`));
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

async function WaitFor(expression) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await Evaluate(expression)) return;
    await Delay(100);
  }
  throw new Error(`Browser condition timed out: ${expression}`);
}

function Fulfill(requestId, responseCode, payload) {
  return Send('Fetch.fulfillRequest', {
    requestId, responseCode,
    responseHeaders: [
      { name: 'Content-Type', value: 'application/json' },
      { name: 'Access-Control-Allow-Origin', value: origin },
      { name: 'Access-Control-Allow-Credentials', value: 'true' },
      { name: 'Access-Control-Allow-Headers', value: 'authorization, content-type' },
      { name: 'Access-Control-Allow-Methods', value: 'GET, HEAD, OPTIONS' },
    ],
    body: payload === undefined ? '' : Buffer.from(JSON.stringify(payload)).toString('base64'),
  });
}

async function HandleRequest({ requestId, request }) {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) {
    const { method, headers } = request;
    if (method === 'OPTIONS') {
      const preflight = Object.keys(headers).some(header => header.toLowerCase() === 'access-control-request-method');
      return url.pathname === '/api/admin/training-plans' && !preflight
        ? Fulfill(requestId, 200, { enabled: true })
        : Fulfill(requestId, 204);
    }
    if (method !== 'GET' && method !== 'HEAD') return Fulfill(requestId, 405, { error: 'Read-only local fixture' });
    if (Object.hasOwn(responses, url.pathname)) return Fulfill(requestId, 200, responses[url.pathname]);
    return Fulfill(requestId, 404, { error: 'No local fixture for this endpoint' });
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
    void HandleRequest(message.params).catch(error => { requestError = error; });
  }
}

async function WaitForDebugger(port) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (browserExit) break;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return (await response.json()).webSocketDebuggerUrl;
    } catch {
      // Brave is still starting.
    }
    await Delay(100);
  }
  throw new Error(['Brave debugger did not start.', browserExit, browserStderr.trim()].filter(Boolean).join('\n'));
}

async function Key(key) {
  const input = { key, code: key, windowsVirtualKeyCode: keyCodes[key] };
  const down = key === 'Enter' ? { type: 'keyDown', text: '\r' } : { type: 'rawKeyDown' };
  await Send('Input.dispatchKeyEvent', { ...input, ...down });
  await Send('Input.dispatchKeyEvent', { ...input, type: 'keyUp' });
}

async function TabTo(id, limit) {
  for (let step = 0; step < limit; step++) {
    await Key('Tab');
    if (await Evaluate('document.activeElement.id') === id) return;
  }
  assert.fail(`Tab did not reach ${id}.`);
}

async function CheckFocus(id) {
  const focus = await Evaluate(`(() => {
    const element = document.activeElement;
    const style = getComputedStyle(element);
    return { id: element.id, outline: style.outlineStyle, width: parseFloat(style.outlineWidth),
      offset: parseFloat(style.outlineOffset), color: style.outlineColor };
  })()`);
  assert.equal(focus.id, id);
  assert.ok(focus.outline === 'solid' && focus.width >= 3 && focus.offset >= 3
    && !['transparent', 'rgba(0, 0, 0, 0)'].includes(focus.color), `Visible focus outline for ${id}: ${JSON.stringify(focus)}`);
}

async function CheckLayout(width, height) {
  await Evaluate(`(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await Promise.allSettled(document.getAnimations().map(animation => animation.finished));
  })()`);
  const layout = await Evaluate(`(() => {
    const panel = document.querySelector('${panelSelector}');
    const controls = document.querySelectorAll('[role="tablist"] button, ${panelSelector} button, ${panelSelector} select, ${panelSelector} summary');
    return { viewport: [innerWidth, innerHeight], pageWidth: document.documentElement.scrollWidth,
      wide: [panel, ...panel.querySelectorAll('*')].filter(element => {
        const rect = element.getBoundingClientRect();
        return rect.width > innerWidth || (rect.width > 0 && (rect.left < -0.5 || rect.right > innerWidth + 0.5));
      }).map(element => element.tagName + ' ' + element.id),
      short: [...controls].filter(element => {
        const rect = element.getBoundingClientRect();
        return rect.height < 44 || rect.width < 44;
      }).map(element => element.id || element.textContent.trim()),
      alert: panel.querySelector('[role="alert"], .admin-alert-error')?.textContent ?? null,
    };
  })()`);
  assert.deepEqual(layout.viewport, [width, height]);
  assert.ok(layout.pageWidth <= width, `Page scroll width ${layout.pageWidth} exceeds ${width}px.`);
  assert.deepEqual(layout.wide, [], 'Similarity panel items fit the viewport.');
  assert.deepEqual(layout.short, [], 'Tab and panel controls are at least 44 by 44px.');
  assert.equal(layout.alert, null);
}

async function ChooseNeighbor(mobile) {
  const { gameId, x, y } = await Evaluate(`(() => {
    const button = document.querySelector('${panelSelector} button[data-game-id]');
    if (!button) throw new Error('No neighbor button to activate.');
    button.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = button.getBoundingClientRect();
    return { gameId: button.dataset.gameId, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  })()`);
  if (mobile) {
    await Send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await Send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    for (const type of ['mousePressed', 'mouseReleased']) {
      await Send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    }
  }
  return gameId;
}

async function Click(selector, touch) {
  const point = await Evaluate(`(() => {
    const target = document.querySelector(${JSON.stringify(selector)});
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = target.getBoundingClientRect();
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

const marker = '[data-map-marker]';
const dot = '[data-map-dot]';
const chip = 'input[data-map-filter]';
const readout = '[data-map-readout]';
const reviewDetails = `${panelSelector} details[data-review-details]`;
const Summary = name => `${panelSelector} details[data-review-details="${name}"] > summary`;
const picker = `document.querySelector('${pickerSelector}')`;

function ActivityName(id) {
  return Evaluate(`[...${picker}.options].find(option => option.value === ${JSON.stringify(id)}).text.replace('（草稿）', '').trim()`);
}

async function CheckReviewSync(id) {
  await WaitFor(`${picker}.value === ${JSON.stringify(id)}`);
  const status = gameFeatures[id].reviewStatus === 'confirmed' ? '已確認' : '草稿';
  assert.ok(await Evaluate(`[...document.querySelectorAll('${panelSelector} dt')].some(label =>
    label.textContent === '審閱狀態' && label.nextElementSibling.textContent === ${JSON.stringify(status)})`));
  for (const [tag, level] of Object.entries(gameFeatures[id].functionTags)) {
    if (level !== 2) continue;
    assert.ok(await Evaluate(`document.querySelector('${panelSelector}').innerText.includes(${JSON.stringify(gameFeatures[id].evidence[tag])})`),
      `The visible tag summary shows the evidence for ${id} ${tag}.`);
  }
}

async function CheckMapSelection(id) {
  await CheckReviewSync(id);
  await WaitFor(`document.querySelector('${marker}[aria-pressed="true"]')?.dataset.mapMarker === ${JSON.stringify(id)}`);
  assert.equal(await Evaluate(`document.querySelectorAll('${marker}[aria-pressed="true"]').length`), 1);
  assert.equal(await Evaluate(`document.querySelectorAll('[data-map-line]').length`), 3);
  const name = await ActivityName(id);
  assert.ok(await Evaluate(`[...document.querySelectorAll('${panelSelector} [role="status"]')]
    .some(node => node.textContent.includes(${JSON.stringify(name)}))`), 'The selected name is announced.');
}

async function CheckReviewDetails(width, height, mobile) {
  assert.deepEqual(await Evaluate(`[...document.querySelectorAll('${reviewDetails}')].map(node => [node.dataset.reviewDetails, node.open])`),
    [['tags', false], ['demands', false], ['setups', false], ['map', false]]);
  assert.equal(await Evaluate(`document.querySelector('${marker}')`), null, 'The closed map is not mounted.');
  for (const name of ['tags', 'demands', 'setups']) {
    await Click(Summary(name), mobile);
    await WaitFor(`document.querySelector('${panelSelector} details[data-review-details="${name}"]').open`);
  }
  await CheckLayout(width, height);
}

async function CheckColumns(mobile) {
  const boxes = await Evaluate(`(() => {
    const Heading = text => [...document.querySelectorAll('${panelSelector} h3')].find(node => node.textContent.trim() === text);
    const Box = node => { const { left, right, top, bottom } = node.getBoundingClientRect(); return { left, right, top, bottom }; };
    return { summary: Box(Heading('活動標籤').closest('section')), neighbors: Box(Heading('相似度最高的活動').parentElement),
      setups: Box(document.querySelector('${panelSelector} details[data-review-details="setups"]')) };
  })()`);
  if (mobile) assert.ok(boxes.neighbors.top >= boxes.setups.bottom, 'The tag column comes first on phones.');
  else assert.ok(boxes.neighbors.left >= boxes.summary.right, 'The neighbor column sits to the right on desktop.');
}

async function CheckActivityMap(width, height, mobile) {
  const current = await Evaluate(`${picker}.value`);
  await Click(Summary('map'), mobile);
  await WaitFor(`!!document.querySelector('${marker}')`);
  assert.ok(await Evaluate(`!!document.querySelector('${panelSelector} button[data-game-id]')`), 'The neighbor list stays visible.');
  assert.equal(await Evaluate(`document.querySelector('[data-map-details], [data-map-neighbor], [data-map-list-item]')`), null);
  await CheckMapSelection(current);
  await CheckLayout(width, height);

  const layout = await Evaluate(`(() => {
    const markers = [...document.querySelectorAll('${marker}')];
    const shapes = [...document.querySelectorAll('${dot} path')];
    const drawingById = new Map(shapes.map(shape => [shape.parentElement.dataset.mapDot, shape.parentElement.getScreenCTM()]));
    const section = shapes[0].closest('section');
    const sectionStyle = getComputedStyle(section);
    return { first: markers[0].dataset.mapMarker, last: markers.at(-1).dataset.mapMarker,
      ids: markers.map(button => button.dataset.mapMarker).sort(),
      contentWidth: section.clientWidth - parseFloat(sectionStyle.paddingLeft) - parseFloat(sectionStyle.paddingRight),
      svgWidth: shapes[0].ownerSVGElement.getBoundingClientRect().width,
      readoutHeight: document.querySelector('${readout}').getBoundingClientRect().height,
      smallestGlyph: Math.min(...shapes.map(shape => {
        const { width, height } = shape.getBoundingClientRect();
        return Math.min(width, height);
      })),
      aligned: markers.every(button => {
        const { left, top, width, height } = button.getBoundingClientRect();
        const drawing = drawingById.get(button.dataset.mapMarker);
        return drawing && Math.hypot(drawing.e - left - width / 2, drawing.f - top - height / 2) <= 1;
      }),
      targets: markers.every(button => {
        const { width, height } = button.getBoundingClientRect();
        return width >= 44 && height >= 44 && button.getAttribute('aria-label');
      }), tabStops: markers.filter(button => button.tabIndex === 0).map(button => button.dataset.mapMarker) };
  })()`);
  assert.ok(layout.ids.length > 0 && layout.targets);
  assert.deepEqual(layout.ids, gameIds);
  assert.ok(layout.aligned, 'SVG marker centers must match their hit targets.');
  assert.deepEqual(layout.tabStops, [current], 'The roving tab stop starts on the selected activity.');
  if (mobile) {
    assert.ok(Math.abs(layout.svgWidth - layout.contentWidth) <= 1, `SVG width ${layout.svgWidth}px does not fill ${layout.contentWidth}px of content.`);
    assert.ok(layout.smallestGlyph >= 12, `Smallest marker glyph is ${layout.smallestGlyph}px.`);
  }
  const CheckReadout = async (id, selectedId) => {
    const text = `${id === selectedId ? '已選' : '預覽'}：${await ActivityName(id)}`;
    await WaitFor(`document.querySelector('${readout}').textContent.trim() === ${JSON.stringify(text)}`);
    const height = await Evaluate(`document.querySelector('${readout}').getBoundingClientRect().height`);
    assert.equal(height, layout.readoutHeight, 'The readout keeps one fixed height.');
  };
  await CheckReadout(current, current);

  await Evaluate(`Array.from(document.querySelectorAll('${chip}')).at(-1).focus()`);
  await Key('Tab');
  assert.equal(await Evaluate('document.activeElement.dataset.mapMarker'), current);
  assert.ok(await Evaluate(`document.activeElement.matches(':focus-visible') && parseFloat(getComputedStyle(document.activeElement).outlineWidth) >= 3`));
  await Key('End');
  assert.equal(await Evaluate('document.activeElement.dataset.mapMarker'), layout.last);
  await Key('Home');
  const arrow = await Evaluate(`(() => {
    const center = document.activeElement.getBoundingClientRect();
    return [...document.querySelectorAll('${marker}')].some(button => button.getBoundingClientRect().left > center.left) ? 'ArrowRight' : 'ArrowLeft';
  })()`);
  await Key(arrow);
  const selected = await Evaluate('document.activeElement.dataset.mapMarker');
  assert.ok(selected && selected !== layout.first, 'An arrow key moves focus to a different marker.');
  assert.equal(await Evaluate(`${picker}.value`), current, 'Moving focus does not change the selection.');
  await CheckReadout(selected, current);
  await Key('Enter');
  await CheckMapSelection(selected);
  await CheckReadout(selected, selected);
  assert.equal(await Evaluate('document.activeElement.dataset.mapMarker'), selected, 'Focus stays on the marker.');

  if (mobile) {
    await Click(`${marker}[data-map-marker="${layout.first}"]`, true);
    await CheckMapSelection(layout.first);
  }

  const filter = await Evaluate(`document.querySelector('${chip}').dataset.mapFilter`);
  const filterSelector = `${chip}[data-map-filter="${filter}"]`;
  await Click(filterSelector, mobile);
  await WaitFor(`!document.querySelector('${filterSelector}').checked &&
    [...document.querySelectorAll('${dot}[data-category="${filter}"]')].every(node => node.dataset.dimmed === 'true')`);

  // A selection made in the picker reaches the map.
  await Evaluate(`(() => {
    const select = ${picker};
    select.value = ${JSON.stringify(current)};
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await CheckMapSelection(current);
  assert.ok(await Evaluate(`[...document.querySelectorAll('${reviewDetails}')].every(node => node.open)`),
    'Expanded details stay open when the activity changes.');
  await CheckLayout(width, height);

  await Click(Summary('map'), mobile);
  await WaitFor(`!document.querySelector('${marker}')`);
}

async function CheckDraftButton(mobile) {
  const button = '[data-review-next-draft]';
  const order = await Evaluate(`[...${picker}.options].map(option => option.value)`);
  const drafts = order.filter(id => gameFeatures[id].reviewStatus === 'draft');
  const current = await Evaluate(`${picker}.value`);
  if (!drafts.some(id => id !== current)) {
    assert.equal(await Evaluate(`document.querySelector('${button}')`), null);
    return;
  }
  const index = drafts.indexOf(current);
  const label = at => at < 0 ? `查看待確認草稿（${drafts.length}）` : `下一項草稿（目前第 ${at + 1}／${drafts.length} 項）`;
  assert.equal(await Evaluate(`document.querySelector('${button}').textContent.trim()`), label(index));
  await Click(button, mobile);
  const next = (index + 1) % drafts.length;
  await WaitFor(`${picker}.value === ${JSON.stringify(drafts[next])} && document.activeElement === ${picker}`);
  assert.equal(await Evaluate(`document.querySelector('${button}')?.textContent.trim() ?? null`),
    drafts.length > 1 ? label(next) : null);
}

async function CheckViewport({ width, height, mobile }) {
  await Send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  await Send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: 1 });
  const navigation = await Send('Page.navigate', { url: `${origin}/admin/?viewport=${width}` });
  assert.ok(!navigation.errorText, navigation.errorText);
  await WaitFor(`document.readyState === 'complete' && !!document.querySelector('#admin-panel-plans')`);
  await TabTo('admin-tab-overview', 30);
  await Key('ArrowLeft');
  await WaitFor(`document.activeElement.id === 'admin-tab-similarity'`);
  await Key('Enter');
  assert.equal(await Evaluate(`document.querySelector('#admin-tab-similarity').getAttribute('aria-selected')`), 'true');
  assert.equal(await Evaluate(`document.querySelector('${panelSelector}').hidden`), false);
  await CheckFocus('admin-tab-similarity');
  await CheckLayout(width, height);

  const options = await Evaluate(`[...${picker}.options].map(option => option.value)`);
  assert.deepEqual(options.toSorted(), gameIds);
  assert.equal(await Evaluate(`${picker}.labels[0].querySelector('span').textContent`), '選擇活動');
  await TabTo('admin-similarity-game', 3);
  await CheckFocus('admin-similarity-game');
  const initial = await Evaluate(`${picker}.value`);
  assert.equal(initial, options[0]);
  await Key('ArrowDown');
  if (await Evaluate(`${picker}.matches(':open')`)) {
    // The native desktop popup ignores CDP navigation keys.
    await Key('Escape');
    await WaitFor(`!${picker}.matches(':open')`);
    const key = await Evaluate(`${picker}.options[1].text[0]`);
    await Send('Input.dispatchKeyEvent', { type: 'keyDown', key, text: key });
    await Send('Input.dispatchKeyEvent', { type: 'keyUp', key });
  }
  await WaitFor(`${picker}.value === ${JSON.stringify(options[1])}`);
  await CheckFocus('admin-similarity-game');
  await CheckLayout(width, height);

  const neighbor = await ChooseNeighbor(mobile);
  assert.notEqual(neighbor, options[1]);
  assert.ok(gameIds.includes(neighbor));
  await WaitFor(`${picker}.value === ${JSON.stringify(neighbor)} && document.activeElement === ${picker}`);
  assert.equal(await Evaluate('document.documentElement.dataset.input'), 'pointer');
  assert.equal(await Evaluate(`getComputedStyle(${picker}).outlineStyle`), 'none');
  const status = gameFeatures[neighbor].reviewStatus === 'confirmed' ? '已確認' : '草稿';
  assert.ok(await Evaluate(`[...document.querySelectorAll('${panelSelector} dt')].some(label =>
    label.textContent === '審閱狀態' && label.nextElementSibling.textContent === ${JSON.stringify(status)})`));
  await CheckLayout(width, height);
  await CheckColumns(mobile);
  await CheckReviewDetails(width, height, mobile);
  await Evaluate(`${picker}.focus()`);
  for (const name of ['tags', 'demands', 'setups']) {
    await Key('Tab');
    assert.ok(await Evaluate(`document.activeElement.matches('${panelSelector} details[data-review-details="${name}"] > summary')`),
      `Keyboard order reaches the ${name} details.`);
  }
  await Key('Tab');
  assert.ok(await Evaluate(`document.activeElement.matches('${panelSelector} button[data-game-id]')`));
  const keyboardNeighbor = await Evaluate('document.activeElement.dataset.gameId');
  assert.notEqual(keyboardNeighbor, neighbor);
  await Key('Enter');
  await WaitFor(`${picker}.value === ${JSON.stringify(keyboardNeighbor)} && document.activeElement === ${picker}`);
  assert.equal(await Evaluate('document.documentElement.dataset.input'), 'keyboard');
  await CheckFocus('admin-similarity-game');
  await CheckActivityMap(width, height, mobile);
  await CheckDraftButton(mobile);
}

async function Screenshot(name) {
  const path = join(artifacts, `${name}.png`);
  const { data } = await Send('Page.captureScreenshot', { format: 'png' });
  await writeFile(path, Buffer.from(data, 'base64'));
  console.log(`Screenshot: ${path}`);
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
  await new Promise((done, reject) => {
    ws.addEventListener('open', done, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  ws.addEventListener('message', OnMessage);
  const target = await Send('Target.createTarget', { url: 'about:blank' }, null);
  session = (await Send('Target.attachToTarget', { targetId: target.targetId, flatten: true }, null)).sessionId;
  await Send('Page.enable');
  await Send('Runtime.enable');
  await Send('Network.enable');
  await Send('Network.setBypassServiceWorker', { bypass: true });
  await Send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await Send('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] });
  await Send('Page.addScriptToEvaluateOnNewDocument', { source: `
    if (location.origin === ${JSON.stringify(origin)}) {
      localStorage.setItem('rehabtrainerhub.auth.token', ${JSON.stringify(token)});
      localStorage.setItem('rehab_hub_tour_seen', '1');
    }
  ` });

  for (const viewport of [{ width: 360, height: 740, mobile: true }, { width: 1280, height: 800, mobile: false }]) {
    const name = `${viewport.width}x${viewport.height}`;
    try {
      await CheckViewport(viewport);
      await Screenshot(name);
      console.log(`PASS ${name} with ${gameIds.length} catalog options.`);
    } catch (error) {
      process.exitCode = 1;
      console.error(`FAIL ${name}: ${error.message}`);
      await Screenshot(`${name}-failure`).catch(screenshotError => console.error(screenshotError.message));
    }
  }
} finally {
  if (ws?.readyState === WebSocket.OPEN) await Send('Browser.close', {}, null).catch(() => {});
  ws?.close();
  browser?.kill();
  server.closeAllConnections();
  await new Promise(done => server.close(done));
}
