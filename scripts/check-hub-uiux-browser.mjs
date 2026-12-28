import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const artifacts = resolve(root, '.tmp/uiux-implementation/browser');
const browserPath = process.env.BRAVE_BIN || (process.platform === 'darwin' ? '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' : 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe');
assert.ok(existsSync(browserPath), 'Install Brave or provide BRAVE_BIN for this local browser gate.');
await mkdir(artifacts, { recursive: true });
const output = resolve(process.env.HUB_OUTPUT_ROOT || resolve(root, 'apps/rehabtrainerhub/out'));
const mimeTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    const file = resolve(output, '.' + (path.endsWith('/') ? path + 'index.html' : path));
    if (!file.startsWith(output + '/')) {
      // resolve() uses backslashes on Windows.
      assert.ok(file.startsWith(output + '\\'), 'Static path must stay within build output.');
    }
    const bytes = await readFile(file);
    response.writeHead(200, { 'Content-Type': mimeTypes[extname(file)] || 'application/octet-stream' }).end(bytes);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const baseUrl = process.env.UIUX_BASE_URL || `http://127.0.0.1:${server.address().port}`;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(baseUrl).hostname), 'UI tests only run against a local fixture.');
const debugProbe = createServer();
await new Promise(done => debugProbe.listen(0, '127.0.0.1', done));
const debugPort = debugProbe.address().port;
await new Promise(done => debugProbe.close(done));
const browser = spawn(browserPath, ['--headless=new', '--no-first-run', '--disable-gpu',
  `--remote-debugging-port=${debugPort}`, `--user-data-dir=${resolve(artifacts, 'profile-' + process.pid)}`, 'about:blank'],
{ stdio: 'ignore', windowsHide: true });
const sleep = milliseconds => new Promise(done => setTimeout(done, milliseconds));
const user = { id: 'uiux-fixture', displayName: 'Browser fixture', role: 'patient', profileCompleted: true };
// The app's signed token stores its payload in the first segment.
const token = Buffer.from(JSON.stringify({ sub: user.id, name: user.displayName })).toString('base64url') + '.fixture';
const failures = [];
const results = [];
let ws, session, serial = 0;
let authenticated = false;
let releasePlan = null;
let holdPlan = false;
let holdAuthChecks = false;
let authCheckCount = 0;
const heldAuthChecks = [];
const apiCalls = [];
let progressFailed = true;
let holdProgress = false;
let releaseProgress = null;
const pending = new Map();
const send = (method, params = {}, sessionId = session) => new Promise((done, reject) => {
  const id = ++serial;
  const timer = setTimeout(() => { pending.delete(id); reject(new Error('CDP timeout: ' + method)); }, 25000);
  pending.set(id, { done, reject, timer });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});
const evaluate = async expression => {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
};
const waitFor = async expression => {
  for (let attempt = 0; attempt < 100; attempt++) { if (await evaluate(expression)) return; await sleep(100); }
  throw new Error('Browser condition timed out: ' + expression);
};
const navigate = async (path, width = 390, height = 844) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  await send('Page.navigate', { url: baseUrl + path });
  await waitFor(`document.readyState==='complete'&&!!document.querySelector('h1')`);
  await sleep(550);
};
const centerOf = selector => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw new Error('Missing click target');e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
const click = async selector => {
  const point = await centerOf(selector);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
};
const key = async (name, code, value, modifiers = 0) => {
  for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: name, code, windowsVirtualKeyCode: value, modifiers });
};
const fill = async (selector, value) => {
  await click(selector);
  await send('Input.insertText', { text: value });
};
const releaseAuthChecks = () => { holdAuthChecks = false; heldAuthChecks.splice(0).forEach(done => done()); };
const check = async (name, action) => {
  try { await action(); results.push({ name, pass: true }); console.log('PASS ' + name); }
  catch (error) {
    failures.push(name); results.push({ name, pass: false, error: String(error) }); console.error('FAIL ' + name + ': ' + error.message);
    const screenshot = await send('Page.captureScreenshot', { format: 'png' }).catch(() => null);
    if (screenshot) await writeFile(resolve(artifacts, name.replace(/[^a-z0-9]+/gi, '-') + '.png'), Buffer.from(screenshot.data, 'base64'));
  }
  finally {
    releaseAuthChecks(); user.profileCompleted = true;
    holdPlan = false; releasePlan?.(); releasePlan = null;
    holdProgress = false; releaseProgress?.(); releaseProgress = null;
  }
};

try {
  let connection;
  for (let attempt = 0; attempt < 400; attempt++) {
    try { connection = await (await fetch(`http://127.0.0.1:${debugPort}/json/version`)).json(); break; } catch { await sleep(100); }
  }
  assert.ok(connection, 'Browser debugger did not start.');
  ws = new WebSocket(connection.webSocketDebuggerUrl);
  await new Promise((done, reject) => { ws.addEventListener('open', done, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  ws.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const entry = pending.get(message.id);
      if (!entry) return;
      clearTimeout(entry.timer); pending.delete(message.id);
      message.error ? entry.reject(new Error(JSON.stringify(message.error))) : entry.done(message.result);
    }
    if (message.method === 'Fetch.requestPaused') void (async () => {
      const { requestId, request } = message.params;
      const url = new URL(request.url);
      const fulfill = (status, payload) => send('Fetch.fulfillRequest', { requestId, responseCode: status,
        responseHeaders: [{ name: 'Content-Type', value: 'application/json' },
          { name: 'Access-Control-Allow-Origin', value: new URL(baseUrl).origin },
          { name: 'Access-Control-Allow-Credentials', value: 'true' },
          { name: 'Access-Control-Allow-Methods', value: 'GET, HEAD, POST, PUT, OPTIONS' },
          { name: 'Access-Control-Allow-Headers', value: 'Authorization, Content-Type' }], body: Buffer.from(JSON.stringify(payload)).toString('base64') });
      if (url.pathname.startsWith('/api/')) {
        apiCalls.push({ path: url.pathname, method: request.method });
        if (request.method === 'OPTIONS') return fulfill(204, {});
        if (url.pathname === '/api/auth/password/login' && request.method === 'POST') {
          authenticated = true;
          return fulfill(200, { token, user });
        }
        if (!['GET', 'HEAD'].includes(request.method)) return fulfill(503, { error: 'Local read-only UI fixture' });
        if (['/api/auth/me', '/api/auth/session'].includes(url.pathname)) {
          authCheckCount++;
          if (holdAuthChecks) await new Promise(done => heldAuthChecks.push(done));
          if (url.pathname === '/api/auth/me') return fulfill(authenticated ? 200 : 401, { user });
          return fulfill(401, {});
        }
        if (url.pathname === '/api/admin/overview') return fulfill(200, { summary: { patientCount: 0, recordCount: 0, trainingDays: 0, latestActivityAt: null }, patients: [] });
        if (url.pathname === '/api/admin/game-releases') return fulfill(200, { releases: [] });
        if (url.pathname === '/api/admin/records') return fulfill(200, { records: [], pagination: { page: 1, pageSize: 20, totalPages: 1 } });
        if (url.pathname === '/api/games') return fulfill(200, { games: [] });
        if (url.pathname === '/api/training-plans/current') {
          if (!holdPlan) return fulfill(200, { plan: null });
          await new Promise(done => releasePlan = done);
          return fulfill(200, { plan: { id: 'fixture', title: 'Browser-only plan', note: '', assignedBy: null,
            items: [{ id: 'fixture-item', gameId: 'drawing-defense', weeklyTarget: 3, settings: null, completedThisWeek: 0 }],
            week: { start: '2026-11-09', end: '2026-11-16', achieved: false }, achievedWeeks: 0, currentStreak: 0, weeksToTitle: 6, titles: [] } });
        }
        if (url.pathname.includes('progress')) {
          if (holdProgress) await new Promise(done => releaseProgress = done);
          return fulfill(progressFailed ? 503 : 200, {
            serverDate: '2026-11-10', timeZone: 'Asia/Taipei', startedOn: '2026-11-09', daysSinceStart: 1,
            rehabilitationDays: 1, totalRehabilitationDays: 1, weekRehabilitationDays: 1, playCounts: [{ gameId: 'drawing-defense', count: 1 }], recentModules: [], dailyTasks: [], achievements: [] });
        }
        return fulfill(200, { records: [], cursor: null });
      }
      if (url.origin !== new URL(baseUrl).origin) return send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
      return send('Fetch.continueRequest', { requestId });
    })().catch(() => {});
  });
  const target = await send('Target.createTarget', { url: 'about:blank' }, null);
  session = (await send('Target.attachToTarget', { targetId: target.targetId, flatten: true }, null)).sessionId;
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  await send('Network.setBypassServiceWorker', { bypass: true });
  await send('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    localStorage.setItem('rehab_hub_tour_seen','1');
    if (localStorage.getItem('rehab-trainer-hub-language') === null) {
      localStorage.setItem('rehab-trainer-hub-language', 'zh');
    }
    window.__uiuxCards=[];window.__uiuxTransitions=[];
    const originalAnimate=Element.prototype.animate;
    Element.prototype.animate=function(frames,options){
      if(this.matches('.module-grid [data-runtime-id]')){
        const r=this.getBoundingClientRect();
        window.__uiuxCards.push({id:this.dataset.runtimeId,frames,options,visible:r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth});
      }
      return originalAnimate.call(this,frames,options);
    };
    if(document.startViewTransition){
      const originalTransition=document.startViewTransition.bind(document);
      document.startViewTransition=function(update){
        const record={old:[...document.querySelectorAll('[style]')].filter(e=>e.style.viewTransitionName==='hub-game-surface').map(e=>e.className)};
        window.__uiuxTransitions.push(record);
        const transition=originalTransition(async()=>{await update();record.next=[...document.querySelectorAll('[style]')].filter(e=>e.style.viewTransitionName==='hub-game-surface').map(e=>({className:e.className,containsFrame:!!e.querySelector('iframe')}));});
        transition.ready.then(()=>{record.ready=true;record.animations=document.getAnimations().map(a=>({pseudo:a.effect?.pseudoElement,name:a.animationName,playState:a.playState,duration:a.effect?.getTiming().duration}));},error=>{record.error=String(error);});
        transition.finished.then(()=>{record.finished=true;},()=>{});
        return transition;
      };
    }
  ` });

  if (process.argv.includes('--concentric-radius')) {
    const { AuditRadius } = await import('./check-hub-concentric-radius-browser.mjs');
    await AuditRadius({ navigate, evaluate, click, waitFor, authenticate: async enabled => {
      authenticated = enabled;
      progressFailed = false;
      user.role = 'admin';
      await evaluate(enabled ? `localStorage.setItem('rehabtrainerhub.auth.token', ${JSON.stringify(token)})` :
        "localStorage.removeItem('rehabtrainerhub.auth.token')");
    } });
  } else await RunUiChecks();

} finally {
  if (ws) { try { await send('Browser.close', {}, null); } catch {} ws.close(); }
  browser.kill(); server.closeAllConnections(); await new Promise(done => server.close(done));
}
assert.equal(failures.length, 0, failures.join('\n'));

async function RunUiChecks() {
  await check('local icon font survives blocked external services', async () => {
    await navigate('/');
    const loaded = await evaluate(`(async()=>{await document.fonts.ready;return [...document.fonts].some(f=>f.family.includes('Material Symbols Outlined')&&f.status==='loaded');})()`);
    assert.equal(loaded, true, 'Critical icon face must load from the app, with external requests blocked.');
    const fontReadme = await readFile(resolve(root, 'apps/rehabtrainerhub/public/fonts/README.md'), 'utf8');
    const iconNames = fontReadme.match(/icon_names=([a-z_,]+)/)?.[1].split(',');
    assert.ok(iconNames?.length, 'The local font records its exact symbol subset.');
    const glyphs = await evaluate(`(()=>{const canvas=document.createElement('canvas'),context=canvas.getContext('2d');context.font='24px "Material Symbols Outlined"';return ${JSON.stringify(iconNames)}.map(name=>({name,width:context.measureText(name).width}));})()`);
    assert.ok(glyphs.every(glyph => glyph.width >= 20 && glyph.width <= 32), `Every symbol must render as a glyph instead of its raw ligature text: ${JSON.stringify(glyphs.filter(glyph=>glyph.width<20||glyph.width>32))}`);
    assert.ok(await evaluate(`document.querySelector('.module-search>.material-symbols-outlined').getBoundingClientRect().width<=32`), 'The visible search icon uses the loaded icon font.');
    await writeFile(resolve(artifacts, 'lobby-phone-success.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  });
  await check('catalog previews contain the whole screenshot on desktop and phone', async () => {
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      await navigate('/', width, height);
      const previews = await evaluate(`(async () => {
        const cards = [...document.querySelectorAll('.module-grid article')].slice(0, 3);
        const bounds = [];
        for (const card of cards) {
          const frame = card.querySelector('.module-card-visual');
          const image = frame.querySelector('img');
          image.scrollIntoView({ block: 'center', behavior: 'instant' });
          await image.decode();
          const box = frame.getBoundingClientRect();
          const img = image.getBoundingClientRect();
          bounds.push({ id: card.dataset.runtimeId, fit: getComputedStyle(image).objectFit,
            width: img.width, height: img.height, frameWidth: box.width, frameHeight: box.height, overflow: Math.max(box.left - img.left,
              box.top - img.top, img.right - box.right, img.bottom - box.bottom) });
        }
        return bounds;
      })()`);
      assert.equal(previews.length, 3);
      for (const preview of previews) {
        assert.ok(Math.abs(preview.frameWidth * 9 / 16 - preview.frameHeight) <= 1);
        assert.ok(Math.abs(preview.width - preview.frameWidth) <= 1 && Math.abs(preview.height - preview.frameHeight) <= 1);
        assert.ok(preview.width > 0 && preview.height > 0 && preview.fit === 'contain' && preview.overflow <= 1,
          `${width}×${height} ${preview.id}: ${JSON.stringify(preview)}`);
      }
    }
  });
  await check('the safety note stays visible on repeat visits and lobby entry points fit the first screen', async () => {
    const checkSearchColumn = async () => {
      assert.ok(await evaluate(`(() => {
        const search = document.querySelector('.module-search').getBoundingClientRect();
        const row = document.querySelector('.lobby-title-row');
        const rowBounds = row.getBoundingClientRect();
        const title = document.querySelector('#lobby-title').getBoundingClientRect();
        const guide = document.querySelector('#hub-guide-button').getBoundingClientRect();
        const note = document.querySelector('p.lobby-start-note');
        const bounds = note.getBoundingClientRect();
        const lastBaseline = element => {
          const marker = document.createElement('span');
          marker.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
          element.append(marker);
          const baseline = marker.getBoundingClientRect().bottom;
          marker.remove();
          return baseline;
        };
        const sameRow = guide.top < title.bottom && guide.bottom > title.top && guide.left >= title.right - 1;
        const placed = innerWidth >= 1024
          ? Math.abs(rowBounds.top - document.querySelector('.lobby-heading').getBoundingClientRect().top) <= 2
            && Math.abs(lastBaseline(document.querySelector('.lobby-description')) - lastBaseline(note)) <= 1
            && guide.left - title.right <= 17 && guide.height >= 44
          : Math.abs(guide.right - rowBounds.right) <= 1;
        return sameRow && placed && bounds.height > 0 && bounds.top >= search.bottom
          && row.querySelectorAll('a, button').length === 1 && row.querySelector('button#hub-guide-button')
          && !document.querySelector('[aria-controls="practice-note-body"], .lobby-start-note button');
      })()`));
    };
    await navigate('/');
    await checkSearchColumn();
    assert.ok(await evaluate(`(() => {
      const filters = document.querySelector('.filter-mobile-trigger').getBoundingClientRect();
      const heading = document.querySelector('.result-header').getBoundingClientRect();
      return filters.top >= heading.top && filters.bottom <= heading.bottom;
    })()`));
    assert.ok(await evaluate(`document.querySelector('.module-grid h3').getBoundingClientRect().bottom <= innerHeight`));
    await navigate('/');
    await checkSearchColumn();
    for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]]) {
      for (const theme of ['light', 'dark']) {
        await navigate('/', width, height);
        await evaluate(`document.documentElement.dataset.theme = '${theme}'`);
        await checkSearchColumn();
        const selector = width >= 1200 ? '.module-grid .official-game-actions button' : '.module-grid h3';
        assert.ok(await evaluate(`document.querySelector('${selector}').getBoundingClientRect().bottom <= innerHeight`));
        await evaluate(`document.body.style.filter = 'blur(8px)'`);
        const shot = await send('Page.captureScreenshot', { format: 'png' });
        await writeFile(resolve(artifacts, `lobby-blur-${width}-${theme}.png`), Buffer.from(shot.data, 'base64'));
      }
    }
  });
  await check('pointer presses leave controls unoutlined and Tab restores the keyboard ring', async () => {
    await navigate('/', 1440, 900);
    const nav = '.hub-nav a[href="/progress/"]';
    const start = '.official-game-card .official-game-actions button';
    for (const selector of [nav, start]) {
      const point = await centerOf(selector);
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
      const pressed = await evaluate(`(() => {
        const control = document.querySelector(${JSON.stringify(selector)});
        return [document.documentElement.dataset.input, control.matches(':active'),
          getComputedStyle(control).outlineStyle, getComputedStyle(control, '::after').content];
      })()`);
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
      assert.deepEqual(pressed, ['pointer', true, 'none', 'none']);
      if (selector === nav) {
        await waitFor(`document.querySelector('.hub-nav a[aria-current="page"]')?.pathname === '/progress/'`);
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('.hub-nav a[aria-current="page"]'), '::after').content`), 'none');
        assert.equal(await evaluate(`getComputedStyle(document.activeElement).outlineStyle`), 'none');
        await key('Tab', 'Tab', 9);
        assert.deepEqual(await evaluate(`[document.documentElement.dataset.input,
          getComputedStyle(document.activeElement).outlineStyle, getComputedStyle(document.activeElement).outlineWidth]`),
          ['keyboard', 'solid', '3px']);
        await navigate('/', 1440, 900);
      }
    }
    await waitFor(`!!document.querySelector('.hub-game-overlay-host')`);
  });
  await check('hover expands and lifts search unless reduced motion is requested', async () => {
    await navigate('/', 1440, 900);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    const metrics = `(() => {
      const input = document.querySelector('.module-search input');
      return { width: input.offsetWidth, noteWidth: document.querySelector('.lobby-start-note').offsetWidth, shadow: getComputedStyle(input).boxShadow, translate: getComputedStyle(input.parentElement).translate };
    })()`;
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    await sleep(220);
    const rest = await evaluate(metrics);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...await centerOf('.module-search input') });
    await sleep(220);
    const hover = await evaluate(metrics);
    assert.ok(hover.width > rest.width);
    assert.equal(hover.noteWidth, rest.noteWidth);
    assert.notEqual(hover.shadow, rest.shadow);
    assert.equal(hover.translate, '0px -1px');
    try {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await waitFor(`getComputedStyle(document.querySelector('.module-search')).translate === 'none'`);
      assert.equal((await evaluate(metrics)).width, rest.width);
    } finally {
      await send('Emulation.setEmulatedMedia', { features: [] });
    }
  });
  await check('desktop filter labels wrap between words and keyboard focus stays in the panel', async () => {
    for (const [width, height] of [[1024, 768], [1280, 800], [1440, 900]]) {
      for (const language of ['en', 'zh']) {
        await evaluate(`localStorage.setItem('rehab-trainer-hub-language', '${language}')`);
        await navigate('/', width, height);
        const result = await evaluate(`(() => {
          const panel = document.querySelector('.filter-panel');
          const problems = [];
          for (const el of panel.querySelectorAll('.filter-option > span, .filter-category-name')) {
            const range = document.createRange();
            range.selectNodeContents(el);
            const lines = new Set([...range.getClientRects()].map(rect => rect.top));
            const style = getComputedStyle(el);
            if (lines.size > 2 || el.scrollWidth > el.clientWidth || style.hyphens !== 'none'
              || style.overflowWrap !== 'normal' || style.wordBreak !== 'normal') problems.push(el.textContent);
            for (const word of el.textContent.matchAll(/[A-Za-z]+(?:-[A-Za-z]+)+/g)) {
              range.setStart(el.firstChild, word.index);
              range.setEnd(el.firstChild, word.index + word[0].length);
              if (range.getClientRects().length > 1) problems.push(word[0]);
            }
          }
          return { problems, locale: document.documentElement.dataset.locale,
            fits: panel.getBoundingClientRect().bottom <= innerHeight,
            reachable: panel.scrollHeight <= panel.clientHeight || getComputedStyle(panel).overflowY === 'auto' };
        })()`);
        assert.deepEqual(result, { problems: [], locale: language === 'en' ? 'en' : 'zh-TW', fits: true, reachable: true },
          `${width}px ${language}: ${JSON.stringify(result)}`);
        const startsBelow = await evaluate(`[...document.querySelectorAll('.filter-panel input:enabled')].at(-1).getBoundingClientRect().bottom
          > document.querySelector('.filter-panel').getBoundingClientRect().bottom`);
        await evaluate(`[...document.querySelectorAll('.filter-panel input:enabled')].at(-1).focus()`);
        await waitFor(`(() => {
          const panel = document.querySelector('.filter-panel');
          const box = panel.getBoundingClientRect();
          const focus = document.activeElement.getBoundingClientRect();
          return panel.contains(document.activeElement) && (panel.scrollTop > 0 || ${!startsBelow}) && focus.top >= box.top
            && focus.bottom <= box.bottom && box.bottom <= innerHeight;
        })()`);
      }
    }
  });
  await check('OKLCH palette is active and desktop touch controls stay large', async () => {
    await navigate('/', 768, 1024);
    assert.equal(await evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--surface').trim().startsWith('oklch(')`), true);
    assert.ok(await evaluate(`(() => {
      const button = document.querySelector('#hub-guide-button');
      const box = button.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      const search = document.querySelector('.module-search').getBoundingClientRect();
      return box.width >= 44 && y + 22 <= search.top
        && [-21.9, 21.9].every(offset => document.elementFromPoint(x, y + offset) === button);
    })()`));
    await navigate('/developer/');
    assert.ok(await evaluate(`document.querySelector('.developer-prompt-output button').getBoundingClientRect().height>=44`));
  });
  await check('non-training routes share the lobby frame and heading origin', async () => {
    for (const width of [390, 768, 1024, 1440]) {
      let expected;
      for (const path of ['/', '/progress/', '/qa/', '/about/', '/privacy/', '/download/', '/developer/', '/admin/', '/404.html']) {
        await navigate(path, width, 900);
        const frame = await evaluate(`(() => {
          const main = document.querySelector('main#main-content');
          const heading = main.querySelector('h1').getBoundingClientRect();
          return [main.getBoundingClientRect().width, heading.left, heading.top].map(Math.round);
        })()`);
        expected ??= frame;
        assert.deepEqual(frame, expected, `${path} at ${width}px`);
      }
    }
  });
  await check('390px lobby has four named icon tabs and separated header actions', async () => {
    await navigate('/', 390, 844);
    assert.ok(await evaluate(`(() => {
      const nav = document.querySelector('.hub-nav');
      const tabs = [...nav.querySelectorAll('a')];
      const actions = [...document.querySelectorAll('.hub-brand, .hub-header-actions > button, .account-menu-button')]
        .map(element => element.getBoundingClientRect());
      return nav.getBoundingClientRect().height === 53 && tabs.length === 4
        && tabs.every(tab => tab.getAttribute('aria-label') && tab.clientWidth >= 44 && tab.clientHeight >= 44
          && getComputedStyle(tab.querySelector('.hub-nav-label')).display === 'none'
          && getComputedStyle(tab.querySelector('.hub-nav-icon')).fontSize === '26.25px')
        && nav.querySelector('[aria-current="page"] .hub-nav-filled-icon')?.getBoundingClientRect().width === 26.25
        && actions.every((rect, index) => rect.height >= 44 && rect.width >= 44
          && (!index || rect.left >= actions[index - 1].right + 8))
        && document.documentElement.scrollWidth <= innerWidth;
    })()`));
  });
  await check('the first Chinese card shows its whole Start button above the bottom navigation at 390px', async () => {
    await evaluate(`localStorage.setItem('rehab-trainer-hub-language', 'zh')`);
    await navigate('/', 390, 844);
    assert.equal(await evaluate('document.documentElement.dataset.locale'), 'zh-TW');
    const [start, nav] = await evaluate(`[document.querySelector('.module-grid .official-game-actions > button').getBoundingClientRect().bottom,
      document.querySelector('.hub-nav').getBoundingClientRect().top]`);
    assert.ok(start <= nav, `Start ends at ${start}px, navigation begins at ${nav}px`);
  });
  await check('theme choice survives navigation and fits the English tablet header', async () => {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    const startingLanguage = await evaluate('document.documentElement.lang');
    try {
      await navigate('/', 800, 900);
      await waitFor("document.documentElement.dataset.theme === 'dark'");
      if (await evaluate("document.documentElement.lang !== 'en'")) await click('.hub-language-toggle');
      await waitFor("document.documentElement.lang === 'en'");
      const bounds = await evaluate(`(() => {
        const brand = document.querySelector('.hub-brand');
        const logo = brand.querySelector('img').getBoundingClientRect();
        const links = [...document.querySelectorAll('.hub-nav a')].map(link => link.getBoundingClientRect());
        const button = document.querySelector('.hub-theme-button');
        const target = button.getBoundingClientRect();
        return { named: !!brand.getAttribute('aria-label') && !!button.getAttribute('aria-label'),
          logoOnly: getComputedStyle(brand.querySelector('span')).display === 'none',
          fits: logo.right <= links[0].left && links.at(-1).right <= target.left &&
            links.every(link => link.top < target.bottom && link.bottom > target.top),
          target: target.width >= 44 && target.height >= 44 };
      })()`);
      assert.deepEqual(bounds, { named: true, logoOnly: true, fits: true, target: true });
      await click('.hub-theme-button');
      await waitFor("document.documentElement.dataset.theme === 'light'");
      await navigate('/', 768, 900);
      assert.equal(await evaluate('document.documentElement.dataset.themePreference'), 'light');
      await click('.hub-theme-button');
      await waitFor("document.documentElement.dataset.themePreference === 'dark'");
      await click('.hub-theme-button');
      await waitFor("document.documentElement.dataset.themePreference === 'system'");
    } finally {
      if (await evaluate('document.documentElement.lang') !== startingLanguage) {
        await click('.hub-language-toggle');
        await waitFor(`document.documentElement.lang === ${JSON.stringify(startingLanguage)}`);
      }
      await send('Emulation.setEmulatedMedia', { features: [] });
    }
  });
  await check('Chinese developer title has no single-character final line at phone widths', async () => {
    for (const width of [320, 390]) {
      await navigate('/developer/', width);
      const lines = await evaluate(`(()=>{const title=document.querySelector('.developer-hero h1');const walker=document.createTreeWalker(title,NodeFilter.SHOW_TEXT);const lines=new Map();while(walker.nextNode()){const n=walker.currentNode;for(let i=0;i<n.length;i++){if(!n.data[i].trim())continue;const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+1);const y=Math.round(r.getBoundingClientRect().y);lines.set(y,(lines.get(y)||'')+n.data[i]);}}return [...lines.values()];})()`);
      const metrics = await evaluate(`(()=>{const e=document.querySelector('.developer-hero h1'),s=getComputedStyle(e);return{fontSize:s.fontSize,lineHeight:s.lineHeight,letterSpacing:s.letterSpacing,lang:document.documentElement.lang,innerWidth};})()`);
      assert.ok(lines.length === 1 || lines.at(-1).length > 1, `${width}px: ${lines.join(' / ')} ${JSON.stringify(metrics)}`);
      assert.ok(await evaluate(`document.documentElement.scrollWidth<=innerWidth`));
    }
    await writeFile(resolve(artifacts, 'developer-phone-success.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  });
  if (!process.argv.includes('--visual-only')) {
    await check('pending sign-in is announced, deduplicated and cancelled without reopening', async () => {
      authenticated = false;
      await navigate('/'); await click('.account-menu-button');
      const before = authCheckCount;
      holdAuthChecks = true;
      await click('.auth-panel-actions button');
      await waitFor(`!!document.querySelector('.auth-account-dialog:modal [role="status"]')`);
      assert.match(await evaluate(`document.querySelector('.auth-account-dialog [role="status"]').textContent`), /檢查登入|Checking sign-in/);
      await evaluate(`document.querySelector('.auth-panel-actions button').click();document.querySelector('.auth-panel-actions button').click()`);
      await sleep(100);
      assert.equal(authCheckCount - before, 1, 'Rapid repeated entry clicks must share the pending session check.');
      await click('.auth-account-dialog .auth-dialog-close');
      assert.equal(await evaluate(`!!document.querySelector('.auth-account-dialog:modal')`), false);
      releaseAuthChecks(); await sleep(200);
      assert.equal(await evaluate(`!!document.querySelector('.auth-account-dialog')`), false, 'An old request must not reopen the cancelled modal.');
      assert.equal(await evaluate(`document.activeElement.matches('.auth-panel-actions button')`), true);
    });
    await check('login opens inside a native modal and closes back to its trigger', async () => {
      await navigate('/'); await click('.account-menu-button'); await click('.auth-panel-actions button');
      await waitFor(`!!document.querySelector('.auth-account-dialog:modal')`);
      await waitFor(`!!document.querySelector('.auth-account-dialog form')`);
      assert.ok(await evaluate(`document.querySelector('.auth-account-dialog').contains(document.activeElement)`));
      for (let step = 0; step < 15; step++) {
        await key('Tab', 'Tab', 9);
        assert.ok(await evaluate(`document.querySelector('.auth-account-dialog').contains(document.activeElement)`), `Tab step ${step}: ${await evaluate('document.activeElement.outerHTML.slice(0,180)')}`);
      }
      for (let step = 0; step < 15; step++) {
        await key('Tab', 'Tab', 9, 8);
        assert.ok(await evaluate(`document.querySelector('.auth-account-dialog').contains(document.activeElement)`), `Shift+Tab step ${step}: ${await evaluate('document.activeElement.outerHTML.slice(0,180)')}`);
      }
      await click('.auth-account-dialog input[type="email"]');
      assert.equal(await evaluate(`document.querySelector('.account-menu-button').getAttribute('aria-expanded')`), 'true', 'Interacting with a portalled modal must not close its parent account menu.');
      const backgroundFocusBlocked = await evaluate(`(()=>{const e=document.querySelector('#module-search-input');e.focus();return document.activeElement!==e;})()`);
      assert.equal(backgroundFocusBlocked, true, 'Native modal must keep the background inert.');
      await key('Escape', 'Escape', 27); await sleep(150);
      assert.equal(await evaluate(`!!document.querySelector('.auth-account-dialog:modal')`), false);
      assert.equal(await evaluate(`document.activeElement.matches('.auth-panel-actions button')`), true);
      assert.equal(await evaluate(`document.querySelector('.account-menu-button').getAttribute('aria-expanded')`), 'true', 'Escape closes the modal while preserving the parent menu.');
    });
    await check('phone login keeps its close control visible and requires privacy consent', async () => {
      await navigate('/', 320, 568); await click('.account-menu-button'); await click('.auth-panel-actions button');
      await waitFor(`!!document.querySelector('.auth-account-dialog form')`);
      assert.equal(await evaluate(`document.querySelector('.auth-privacy-disclosure').open`), false);
      assert.equal(await evaluate(`document.querySelectorAll('.auth-privacy-disclosure li').length`), 9);
      await click('.auth-privacy-disclosure summary');
      assert.equal(await evaluate(`document.querySelector('.auth-privacy-disclosure').open`), true);
      await evaluate(`document.querySelector('.auth-dialog-body').scrollTop=100000`);
      assert.ok(await evaluate(`(()=>{const e=document.querySelector('.auth-dialog-close'),r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.width>=44&&r.height>=44&&r.top>=0&&r.bottom<=innerHeight&&e.contains(hit);})()`), 'Header close remains visible and hittable after reading the full notice.');
      await fill('.auth-account-dialog input[type="email"]', 'fixture@example.com');
      await fill('.auth-account-dialog input[type="password"]', 'fixture-password');
      assert.equal(await evaluate(`document.querySelector('.auth-account-dialog button[type="submit"]').disabled`), true);
      await click('.auth-account-dialog input[type="checkbox"]');
      assert.equal(await evaluate(`document.querySelector('.auth-account-dialog button[type="submit"]').disabled`), false);
      await writeFile(resolve(artifacts, 'auth-phone-success.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      await click('.auth-account-dialog .auth-dialog-close');
    });
    await check('optional account data opens from the menu, reports a failed save and asks before deleting', async () => {
      authenticated = true; user.profileCompleted = false;
      await evaluate(`localStorage.setItem('rehabtrainerhub.auth.token',${JSON.stringify(token)})`);
      await navigate('/');
      await waitFor(`!!document.querySelector('.account-menu-button')`);
      await click('.account-menu-button');
      await waitFor(`[...document.querySelectorAll('.auth-panel-actions button')].some(button=>button.textContent.trim()==='帳號資料'&&button.checkVisibility())`);
      assert.equal(await evaluate(`!!document.querySelector('.auth-profile-dialog')`), false, 'Signing in must not open optional questions.');
      await evaluate(`[...document.querySelectorAll('.auth-panel-actions button')].find(button=>button.textContent.trim()==='帳號資料').click()`);
      await waitFor(`!!document.querySelector('.auth-profile-dialog:modal')`);
      assert.equal(await evaluate(`document.querySelectorAll('.auth-profile-dialog :is(select,input,textarea)').length`), 2);
      assert.equal(await evaluate(`(()=>{const d=document.querySelector('.auth-profile-dialog');return d.scrollWidth<=d.clientWidth&&document.querySelector('.auth-dialog-body').scrollWidth<=document.querySelector('.auth-dialog-body').clientWidth;})()`), true);
      for (const [name, width, height] of [['phone', 390, 844], ['tablet', 820, 1180], ['desktop', 1440, 900]]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: name !== 'desktop' });
        assert.equal(await evaluate(`(()=>{const d=document.querySelector('.auth-profile-dialog'),r=d.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&d.scrollWidth<=d.clientWidth&&[...d.querySelectorAll('button,select')].every(control=>control.getBoundingClientRect().height>=44);})()`), true, name);
        await writeFile(resolve(artifacts, `account-data-${name}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      }
      await click('.auth-profile-dialog .auth-dialog-actions .auth-button-primary');
      await waitFor(`document.querySelector('.auth-profile-dialog [role="alert"]')?.textContent.includes('失敗')||document.querySelector('.auth-profile-dialog [role="alert"]')?.textContent.includes('could not be saved')`);
      assert.ok(apiCalls.some(call => call.path === '/api/auth/profile' && call.method === 'PUT'));
      assert.equal(await evaluate(`document.activeElement.matches('.auth-profile-dialog [role="alert"]')`), true);
      await click('.auth-profile-dialog .auth-button-danger');
      await waitFor(`document.querySelector('.auth-profile-dialog .auth-sensitive-warning')?.textContent.includes('無法復原')`);
      assert.equal(apiCalls.some(call => call.path === '/api/auth/account'), false, 'The first press only asks.');
      await writeFile(resolve(artifacts, 'account-delete-confirm.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      await click('.auth-profile-dialog .auth-dialog-close');
      user.profileCompleted = true;
      await navigate('/privacy/', 390, 844); await waitFor(`!!document.querySelector('.policy-page h2')`);
      assert.equal(await evaluate(`document.querySelectorAll('.policy-page h2').length`), 7);
      assert.equal(await evaluate(`document.documentElement.scrollWidth<=innerWidth`), true);
      await writeFile(resolve(artifacts, 'privacy-phone.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })).data, 'base64'));
    });
    await check('the contact form keeps the text after a failure and fits phone, tablet and desktop', async () => {
      for (const [name, width, height] of [['phone', 390, 844], ['tablet', 820, 1180], ['desktop', 1440, 900]]) {
        await navigate('/about/', width, height); await waitFor(`!!document.querySelector('.contact-form')`);
        assert.equal(await evaluate(`document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.contact-form :is(select,textarea,button,input:not(.contact-form-trap))')].every(control=>control.getBoundingClientRect().height>=44)`), true, name);
        await evaluate(`document.querySelector('#contact').scrollIntoView()`);
        await writeFile(resolve(artifacts, `contact-${name}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      }
      await fill('.contact-form input[type="email"]', 'fixture@example.com');
      await evaluate(`(()=>{const field=document.querySelector('.contact-form textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,'fixture message');field.dispatchEvent(new Event('input',{bubbles:true}));})()`);
      await click('.contact-form button');
      await waitFor(`!!document.querySelector('.contact-form [role="alert"]')`);
      assert.equal(await evaluate(`document.querySelector('.contact-form textarea').value`), 'fixture message');
      assert.equal(await evaluate(`document.activeElement.matches('.contact-form [role="alert"]')`), true);
      assert.equal(apiCalls.filter(call => call.path === '/api/contact' && call.method === 'POST').length, 1);
    });
    await check('delayed patient plan appears collapsed when available', async () => {
      holdPlan = true; authenticated = true;
      await navigate('/');
      await evaluate(`localStorage.setItem('rehabtrainerhub.auth.token',${JSON.stringify(token)});dispatchEvent(new Event('rehab-auth-changed'))`);
      for (let attempt = 0; attempt < 50 && !releasePlan; attempt++) await sleep(100);
      assert.ok(releasePlan, 'Patient plan request must be intercepted.');
      assert.equal(await evaluate("!!document.querySelector('.assigned-practice-plan')"), false);
      holdPlan = false; releasePlan(); releasePlan = null;
      await waitFor("!!document.querySelector('.assigned-practice-plan details:not([open])')");
      assert.ok(await evaluate("document.querySelector('.assigned-practice-plan summary').getBoundingClientRect().height >= 44"));
    });
    await check('failed progress has retry and never masquerades as zero', async () => {
      await navigate('/progress/'); await waitFor(`!!document.querySelector('.progress-error')`);
      assert.equal(await evaluate(`!!document.querySelector('.progress-metrics')`), false);
      const retry = await evaluate(`(()=>{const e=[...document.querySelectorAll('main button')].find(b=>/重試|重新載入|Try again|Retry/i.test(b.innerText));if(!e)return false;e.id='uiux-progress-retry';return true;})()`);
      assert.equal(retry, true); progressFailed = false; holdProgress = true; await click('#uiux-progress-retry');
      for (let attempt = 0; attempt < 50 && !releaseProgress; attempt++) await sleep(100);
      assert.ok(releaseProgress, 'Retry must issue another progress request.');
      await waitFor(`!document.querySelector('.progress-error')&&/載入|Loading/i.test(document.querySelector('.progress-state')?.innerText??'')`);
      assert.equal(await evaluate(`!!document.querySelector('.progress-metrics')`), false);
      holdProgress = false; releaseProgress(); releaseProgress = null;
      await waitFor(`!document.querySelector('.progress-error')&&document.querySelectorAll('.progress-metrics strong').length===4&&[...document.querySelectorAll('.progress-metrics strong')].every(e=>e.textContent.trim()==='1')`);
      assert.match(await evaluate(`document.querySelector('.progress-metrics').innerText`), /1/);
    });
    await check('card entry motion is bounded and disabled for reduced motion', async () => {
      authenticated = false; await evaluate(`localStorage.removeItem('rehabtrainerhub.auth.token')`);
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await navigate('/');
      assert.ok(await evaluate(`document.querySelectorAll('.module-card').length>0`));
      assert.equal(await evaluate(`document.querySelectorAll('.module-grid')[0].getAnimations({subtree:true}).filter(a=>a.playState==='running').length`), 0);
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    });
    await check('new visible cards stagger briefly while retained cards stay still', async () => {
      await navigate('/', 1440, 1200);
      const cards = await evaluate(`window.__uiuxCards`);
      await writeFile(resolve(artifacts, 'stagger-evidence.json'), JSON.stringify(cards, null, 2));
      assert.ok(cards.length >= 2, 'A desktop viewport should animate multiple newly visible cards.');
      assert.ok(cards.every(card => card.visible && card.options.duration === 160 && card.options.delay >= 0 && card.options.delay <= 96));
      assert.ok(new Set(cards.map(card => card.options.delay)).size >= 2, 'Visible siblings start in a staggered sequence.');
      assert.ok(cards.every(card => card.frames.every(frame => !Object.hasOwn(frame,'opacity'))), 'Cards remain visible and usable throughout their entry motion.');
      await evaluate(`window.__uiuxCards=[]`);
      await click('.official-game-card .official-game-actions button');
      await waitFor(`!!document.querySelector('.hub-game-transition-surface')`);
      await key('Escape', 'Escape', 27);
      await waitFor(`!document.querySelector('.hub-game-overlay-host')`);
      assert.equal(await evaluate(`window.__uiuxCards.length`), 0, 'Opening and closing training must not replay the retained grid.');
    });
    await check('card and modal share a real native transition in both directions', async () => {
      await navigate('/', 1440, 1200);
      assert.equal(await evaluate(`typeof document.startViewTransition`), 'function', 'This browser gate requires native View Transitions support.');
      await click('.official-game-card .official-game-actions button');
      await waitFor(`window.__uiuxTransitions[0]?.ready||window.__uiuxTransitions[0]?.error`);
      const opening = await evaluate(`window.__uiuxTransitions[0]`);
      await writeFile(resolve(artifacts, 'shared-opening-success.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      assert.equal(opening.ready, true, opening.error);
      assert.equal(opening.old.length, 1);
      assert.match(opening.old[0], /official-game-card/);
      assert.equal(opening.next.length, 1, 'Only one destination surface owns the shared transition name.');
      assert.match(opening.next[0].className, /hub-game-transition-surface/);
      assert.equal(opening.next[0].containsFrame, false, 'Training runtime contents stay out of the shared snapshot.');
      assert.ok(opening.animations.some(animation => /hub-game-surface/.test((animation.pseudo||'')+(animation.name||'')) && animation.playState === 'running'), 'The named transition must actually animate after ready resolves.');
      await waitFor(`window.__uiuxTransitions[0]?.finished`);
      await key('Escape', 'Escape', 27);
      await waitFor(`window.__uiuxTransitions[1]?.ready||window.__uiuxTransitions[1]?.error`);
      const closing = await evaluate(`window.__uiuxTransitions[1]`);
      await writeFile(resolve(artifacts, 'shared-transition-evidence.json'), JSON.stringify({ opening, closing }, null, 2));
      assert.equal(closing.ready, true, closing.error);
      assert.match(closing.old[0], /hub-game-transition-surface/);
      assert.equal(closing.next.length, 1); assert.match(closing.next[0].className, /official-game-card/);
      assert.ok(closing.animations.some(animation => /hub-game-surface/.test((animation.pseudo||'')+(animation.name||'')) && animation.playState === 'running'));
      await waitFor(`window.__uiuxTransitions[1]?.finished`);
      assert.equal(await evaluate(`document.querySelectorAll('[style*="view-transition-name"]').length`), 0);
    });
  }
  await writeFile(resolve(artifacts, 'results.json'), JSON.stringify(results, null, 2));
}
