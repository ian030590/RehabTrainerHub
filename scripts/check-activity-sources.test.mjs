import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { ReadR2GameReleases } from './r2-game-releases.mjs';
import * as publicActivity from '../apps/rehabtrainerhub/games/publicActivity.js';

const app = new URL('../apps/rehabtrainerhub/app/', import.meta.url);
const Read = path => readFileSync(new URL(path, app), 'utf8');
const Data = name => JSON.parse(Read('activitySources/' + name + '.json'));

test('every official activity has a published template, mechanism, limits and traceable research', () => {
  const ids = Object.keys(ReadR2GameReleases()).sort();
  assert.deepEqual(Object.keys(Data('summary')).sort(), ids);
  assert.deepEqual(Object.keys(Data('details').games).sort(), ids);
});

test('activity sources use bilingual text, neutral labels and resolved study identifiers', () => {
  const summaries = Data('summary');
  const { references, games } = Data('details');
  assert.deepEqual(Object.keys(summaries).sort(), Object.keys(games).sort());
  assert.doesNotMatch(JSON.stringify([summaries, games, references]), /\u2014/);
  for (const [key, ref] of Object.entries(references)) {
    assert.ok(ref.pmid || ref.doi, key);
    if (ref.pmid !== null) assert.match(ref.pmid, /^[1-9]\d*$/, key);
    if (ref.doi !== null) assert.match(ref.doi, /^10\.\d{4,9}\/\S+$/i, key);
    assert.ok([ref.pmid, ref.doi].includes(key), key);
    for (const field of ['authors', 'title', 'journal']) assert.match(ref[field], /\S/, key);
    assert.ok(Number.isInteger(ref.year) && ref.year > 0, key);
    assert.ok(['task-origin', 'training-trial', 'systematic-review', 'validation', 'observational', 'game-analysis'].includes(ref.kind), key);
  }
  for (const [id, { basis, template }] of Object.entries(summaries)) {
    const { mechanism, limits, steps, findings } = games[id];
    assert.ok(['training', 'task', 'play'].includes(basis), id);
    assert.ok(Array.isArray(steps) && steps.length >= 2 && steps.length <= 4, id);
    assert.ok(Array.isArray(findings) && findings.length >= 1 && findings.length <= 3, id);
    for (const locale of ['zh-TW', 'en']) {
      for (const label of [template, mechanism, limits, ...steps, ...findings]) assert.match(label[locale], /\S/, id);
      assert.doesNotMatch(template[locale], /實證|有效|臨床|認證|推薦|evidence[- ]based|proven|clinical|recommended/i, id);
    }
    for (const { ref } of findings) assert.ok(Object.hasOwn(references, ref), id + ' missing ' + ref);
    if (findings.some(({ ref }) => references[ref].kind === 'game-analysis')) assert.equal(basis, 'play', id);
  }
  const cited = Object.values(games).flatMap(({ findings }) => findings.map(({ ref }) => ref));
  assert.deepEqual(Object.keys(references).filter(key => !cited.includes(key)), []);
});

function Load(file, dependencies, window) {
  const exports = {};
  const { outputText } = ts.transpileModule(Read(file), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } });
  new Function('exports', 'require', 'window', outputText)(exports, name => dependencies[name], window);
  return exports;
}

function Renderer() {
  let cursor = 0;
  const slots = [], effects = [];
  const react = {
    useRef(initial) { return slots[cursor++] ??= { current: initial }; },
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next; }];
    },
    useEffect(effect, deps) {
      const i = cursor++;
      const previous = slots[i];
      if (!previous || deps.some((value, j) => value !== previous.deps[j])) {
        effects.push(() => { previous?.cleanup?.(); slots[i] = { deps, cleanup: effect() }; });
      }
    },
  };
  return { react, Render(render) {
    cursor = 0;
    const tree = render();
    effects.splice(0).forEach(effect => effect());
    return tree;
  } };
}

const Jsx = (type, props) => typeof type === 'function' ? type(props) : { type, props };
const Nodes = tree => Array.isArray(tree) ? tree.flatMap(Nodes)
  : tree?.props ? [tree, ...Nodes(tree.props.children)] : [];
const Text = tree => Array.isArray(tree) ? tree.map(Text).join('')
  : tree?.props ? Text(tree.props.children) : ['string', 'number'].includes(typeof tree) ? String(tree) : '';
const Label = text => ({ en: text, 'zh-TW': '測試' });
const game = { id: 'fixture', launch: { contract: 'catalog-v1' }, title: 'Sample', imageSrc: '/sample.png',
  requirement: 'none', categoryLabel: 'Category', subcategoryLabel: 'Subcategory', theme: {} };

function Fixture(basis) {
  const summaries = { fixture: { basis, template: Label('Example task') } };
  const copy = Load('i18n/en.ts', {}).en.hubUi;
  return {
    'react/jsx-runtime': { jsx: Jsx, jsxs: Jsx },
    '@rehab-trainer/ui/components/CardImagePlaceholder': { CardImagePlaceholder: 'img' },
    './ShareActivityButton': { ShareActivityButton: 'share-activity' },
    './trainingThemeStyle': { BuildTrainingThemeStyle: () => ({ '--trainer-color': 'fixture' }) },
    './i18n': { GetHubUiCopy: () => copy },
    './i18n/HubLanguage': { useHubLanguage: () => ({ language: 'en', locale: 'en' }) },
    './activitySources': Load('activitySources/index.ts', { './summary.json': { default: summaries } }),
  };
}

const brands = /UFOV|useful field of view|有效視野|Wisconsin|威斯康辛|WCST|Connect (?:Four|4)\b|Lights Out|whack-a-mole|Simon (?:says|game|sequence|colou?r|的|燈號)|[（(]Memory[)）]|Turn Off the Lights|Tower Defen[cs]e|Memory Match/i;

test('AG-COPY-09 activity explanations do not borrow brand names', () => {
  const { games } = Data('details');
  for (const [id, { template }] of Object.entries(Data('summary'))) {
    const { mechanism, steps, findings, limits } = games[id];
    const text = JSON.stringify([template, mechanism, steps, findings, limits]).replace('to connect four of', '');
    assert.doesNotMatch(text, brands, id);
  }
});

test('AG-COPY-09 activity titles do not borrow brand names', () => {
  for (const id of Object.keys(ReadR2GameReleases())) {
    const { copy } = JSON.parse(Read(`../games/${id}/public/game.json`));
    assert.doesNotMatch(JSON.stringify(copy), brands, id);
    for (const [file, locale] of [['en', 'en'], ['zh', 'zh-TW']]) {
      const path = new URL(`../games/${id}/i18n/${file}.ts`, app);
      const title = existsSync(path) && readFileSync(path, 'utf8').match(/'game\.title': '([^']+)'/)?.[1];
      if (title) assert.equal(title, copy[locale].title, `${id} ${locale}`);
    }
  }
});

test('UX-869 official cards name only the template in one quiet line and exclude same-slug submissions', () => {
  const zh = Load('i18n/zh-TW.ts', {}).zhTW.hubUi.activitySource;
  assert.equal(zh.kinds['task-origin'], '研究方法來源');
  assert.equal(zh.kinds.observational, '實驗或觀察研究');
  assert.equal(Load('i18n/en.ts', {}).en.hubUi.activitySource.kinds.observational, 'Experimental or observational study');
  assert.equal(zh.kinds['game-analysis'], '遊戲分析');
  assert.equal(Load('i18n/en.ts', {}).en.hubUi.activitySource.kinds['game-analysis'], 'Analysis of the game');
  assert.equal(zh.limitsTitle, '和研究的差別');
  assert.equal(zh.studiesTitle, '參考的研究');
  for (const { template } of Object.values(Data('summary'))) {
    for (const name of Object.values(template)) assert.doesNotMatch(name, /[（()）]/, 'Method names carry no brackets');
  }
  for (const basis of ['training', 'task', 'play']) {
    const { GameModuleCard } = Load('GameModuleCard.tsx', Fixture(basis));
    let selected;
    const Button = item => Nodes(GameModuleCard({ game: item, language: 'en', onShowSource: value => { selected = value; } }))
      .find(node => node.props['aria-haspopup'] === 'dialog');
    const button = Button(game);
    assert.equal(button.props.className, 'module-card-source');
    assert.equal(Text(Nodes(button).find(node => node.props.className === 'module-card-source-label')), 'Modelled on: Example task');
    button.props.onClick({ currentTarget: { focus() {} } });
    assert.equal(selected, game);
    assert.equal(Button({ ...game, launch: { contract: 'package-v1' } }), undefined);
    assert.equal(Button({ ...game, id: 'missing' }), undefined);
  }
});

test('UX-870 the explanation keeps scope visible through loading and retry, then shows limits before studies', async () => {
  const { react, Render } = Renderer();
  const deps = Fixture('task');
  const requests = [];
  deps['./activitySources'].LoadActivityDetails = () => {
    const request = Promise.withResolvers();
    requests.push(request);
    return request.promise;
  };
  const { ActivitySourceDialog } = Load('ActivitySourceDialog.tsx', {
    ...deps, react, './ShareActivityButton': { ShareActivityButton: 'share-activity' }, '@rehab-trainer/ui/hooks/useBottomSheet': { useBottomSheet: () => ({ dialogRef: {} }) },
  });
  let titleFocus = 0;
  const Show = item => Render(() => {
    const tree = ActivitySourceDialog({ game: item, onClose() {} });
    Nodes(tree).find(node => node.type === 'h2').props.ref.current = { focus() { titleFocus++; } };
    return tree;
  });
  const scope = deps['./i18n'].GetHubUiCopy().activitySource.scopeNote;
  Show(null);
  assert.equal(requests.length, 0);
  const loading = Show(game);
  const content = Nodes(loading).find(node => node.props['data-bottom-sheet-content']);
  const tools = Nodes(loading).find(node => node.props['data-bottom-sheet-drag-region']);
  assert.ok(!Nodes(content).includes(tools), 'Dragging the handle must work even when the content is scrolled');
  assert.equal(Nodes(tools).filter(node => node.type === 'button').length, 2);
  assert.ok(Nodes(tools).some(node => node.type === 'h2'), 'The title stays in view while the text scrolls');
  assert.ok(Nodes(loading).some(node => node.props.role === 'status'));
  assert.ok(Text(loading).includes(scope));
  requests[0].reject(new Error('offline'));
  await new Promise(resolve => setImmediate(resolve));
  const failed = Show(game);
  assert.ok(Text(failed).includes(scope));
  assert.ok(Nodes(failed).some(node => node.props.role === 'alert'));
  const beforeRetry = titleFocus;
  Nodes(failed).find(node => node.type === 'button' && Text(node) === 'Try again').props.onClick();
  assert.equal(titleFocus, beforeRetry + 1);
  Show(game);
  requests[1].resolve({
    games: { fixture: { mechanism: Label('Mechanism'), steps: [Label('First'), Label('Second')], limits: Label('Limits here'),
      findings: [{ ref: 'a', ...Label('Finding A') }, { ref: 'b', ...Label('Finding B') }] } },
    references: { a: { kind: 'task-origin', year: 2001, pmid: '123', title: 'Citation A' },
      b: { kind: 'validation', year: 2002, doi: '10.0000/fixture', title: 'Citation B' } },
  });
  await new Promise(resolve => setImmediate(resolve));
  const ready = Show(game);
  assert.ok(Text(ready).includes(scope));
  assert.ok(Text(ready).includes('Mechanism'));
  assert.ok(Text(ready).includes('Example task'));
  assert.ok(Text(ready).includes('Subcategory'));
  const sections = Nodes(ready).filter(node => node.type === 'details');
  assert.equal(sections.length, 2);
  assert.ok(sections.every(node => !node.props.open && !Text(node).includes(scope)));
  assert.ok(!Nodes(ready).some(node => node.type === 'header'), 'A header in a dialog is announced as a second page banner');
  assert.ok(Nodes(sections[0]).some(node => node.type === 'ol' && /First.*Second/.test(Text(node))));
  assert.ok(sections.every(node => !Text(node).includes('Limits here')));
  assert.match(Text(ready), /How this activity differs.*Limits here.*How one round works.*Studies referenced/);
  assert.match(Text(sections[1]), /Source of the method.*2001.*Finding A.*Citation A.*Measurement study.*2002.*Finding B.*Citation B/);
  assert.equal(Text(Nodes(sections[1]).find(node => node.type === 'summary')), 'Studies referenced2 studies');
  assert.deepEqual(Nodes(ready).filter(node => node.type === 'a').map(node => node.props.href),
    ['https://pubmed.ncbi.nlm.nih.gov/123/', 'https://doi.org/10.0000/fixture']);
  Show(null);
  assert.ok(Text(Show(game)).includes('Mechanism'));
  assert.equal(requests.length, 2);
});

test('UX-882 the explanation says how the activity works, then offers one Start that uses the card after closing', async () => {
  const { react, Render } = Renderer();
  const deps = Fixture('task');
  const request = Promise.withResolvers();
  deps['./activitySources'].LoadActivityDetails = () => request.promise;
  let expanded = 0, closed = 0;
  const { ActivitySourceDialog } = Load('ActivitySourceDialog.tsx', {
    ...deps, react, './ShareActivityButton': { ShareActivityButton: 'share-activity' }, '@rehab-trainer/ui/hooks/useBottomSheet': { useBottomSheet: () => ({ dialogRef: {}, toggleDetent: () => expanded++ }) },
  });
  const Show = item => Render(() => {
    const tree = ActivitySourceDialog({ game: item, onClose: () => closed++ });
    Nodes(tree).find(node => node.type === 'h2').props.ref.current = { focus() {} };
    return tree;
  });
  const Start = tree => Nodes(tree).filter(node => node.type === 'button' && /Start training/.test(Text(node)));
  assert.equal(Start(Show({ ...game, requirement: 'camera' })).length, 1, 'Start is ready before the details load');
  request.resolve({
    games: { fixture: { mechanism: Label('Mechanism'), steps: [Label('First'), Label('Second')], limits: Label('Limits here'), findings: [{ ref: 'a', ...Label('Finding A') }] } },
    references: { a: { kind: 'task-origin', year: 2001, pmid: '123', title: 'Citation A' } },
  });
  await new Promise(resolve => setImmediate(resolve));
  const ready = Show({ ...game, requirement: 'camera' });
  assert.match(Text(ready), /Sample.*How this activity works.*Mechanism.*Start training.*Camera required.*Modelled on.*Example task.*Limits here.*How one round works/);
  assert.match(Text(ready), /Studies referenced1 study/);
  assert.match(Text(Show(game)), /Start training.*No camera or microphone needed/);

  const clicks = [], previous = globalThis.document;
  globalThis.document = { querySelector: selector => ({ click: () => clicks.push(selector) }) };
  try {
    const dialog = Show(game);
    dialog.props.onClose();
    assert.deepEqual(clicks, [], 'Closing without Start does not begin');
    Start(dialog)[0].props.onClick();
    assert.equal(closed, 1);
    assert.deepEqual(clicks, [], 'The activity waits until the window has closed and focus is back on the card');
    Show(null).props.onClose();
    assert.equal(clicks.length, 1);
    assert.match(clicks[0], /data-runtime-id="fixture"/);
    dialog.props.onClose();
    assert.equal(clicks.length, 1);
  } finally { globalThis.document = previous; }

  const css = Read('globals.css');
  const sticky = [...css.matchAll(/@media ([^{]+)\{\s*([^{}]*\.activity-source-start)\s*\{[^}]*position: sticky;\s*top: 0;/g)].map(match => match[1] + match[2]);
  assert.equal(sticky.length, 2);
  assert.ok(sticky.every(rule => rule.includes('(min-height: 481px)')));
  assert.ok(sticky.some(rule => rule.includes('(min-width: 1024px)')));
  assert.ok(sticky.some(rule => rule.includes('(max-width: 1023px)') && rule.includes('[data-sheet-detent="large"]')));
});

test('UX-871 desktop sheets opt into modal opening while filters remain inline', () => {
  for (const desktopModal of [true, false]) {
    const { react, Render } = Renderer();
    const { useBottomSheet } = Load('../../../packages/ui/src/hooks/useBottomSheet.ts', { react }, {
      matchMedia: () => ({ matches: false, addEventListener() {} }),
    });
    let dismissed = 0, opened = 0;
    const dialog = Object.assign(new EventTarget(), { open: false, showModal() { opened++; this.open = true; },
      close() { this.open = false; this.dispatchEvent(new Event('close')); } });
    const Show = open => Render(() => {
      const sheet = useBottomSheet(open, () => dismissed++, desktopModal ? { desktopModal } : undefined);
      sheet.dialogRef.current = dialog;
    });
    Show(false);
    assert.equal(dialog.open, !desktopModal);
    assert.equal(dismissed, desktopModal ? 0 : 1);
    Show(true);
    assert.equal(opened, desktopModal ? 1 : 0);
    assert.ok(dialog.open);
    if (desktopModal) {
      const escape = new Event('cancel', { cancelable: true });
      dialog.dispatchEvent(escape);
      assert.ok(escape.defaultPrevented);
      assert.equal(dismissed, 1, 'Update React state before the native dialog restores focus');
      Show(false);
      assert.equal(dialog.open, false);
      assert.equal(dismissed, 1);
    }
  }
});

test('UX-881 the filter sheet opens at full height while other sheets open at half height', t => {
  assert.match(Read('TrainingLobby.tsx'), /useBottomSheet\(isMobileFilterOpen, dismissFilters, \{ startExpanded: true \}\)/);
  const saved = ['document', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame'].map(name => [name, globalThis[name]]);
  t.after(() => saved.forEach(([name, value]) => { globalThis[name] = value; }));
  Object.assign(globalThis, {
    document: { body: { style: {} }, activeElement: null }, getComputedStyle: () => ({ getPropertyValue: () => '0' }),
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
  });
  for (const [options, detent] of [[{ startExpanded: true }, 'large'], [undefined, 'medium']]) {
    const { react, Render } = Renderer();
    const { useBottomSheet } = Load('../../../packages/ui/src/hooks/useBottomSheet.ts', {
      react, '../bottomSheetMotion': Load('../../../packages/ui/src/bottomSheetMotion.ts', {}),
    }, { innerHeight: 844, scrollX: 0, scrollY: 0, scrollTo() {}, addEventListener() {}, removeEventListener() {},
      matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    const dialog = Object.assign(new EventTarget(), { open: false, dataset: {}, style: { setProperty() {}, removeProperty() {} },
      querySelector: () => null, closest: () => null, showModal() { this.open = true; }, close() { this.open = false; } });
    let sheet;
    const Show = open => Render(() => { sheet = useBottomSheet(open, () => {}, options); sheet.dialogRef.current = dialog; });
    Show(false); Show(false); Show(true); Show(true);
    assert.equal(dialog.dataset.sheetDetent, detent);
    assert.equal(sheet.isExpanded, detent === 'large');
    sheet.toggleDetent(); Show(true);
    assert.equal(dialog.dataset.sheetDetent, detent === 'large' ? 'medium' : 'large');
  }
});

test('UX-903 five activities have descriptive public names that collide with no game code', () => {
  const { publicActivityNames: names, PublicActivityName, ActivityIdFromName, BuildHubTrainingHref } = publicActivity;
  assert.deepEqual(names, { ufov: 'peripheral-vision', connect4: 'four-in-a-row', 'simon-says': 'sequence-memory',
    'whack-a-mole': 'target-click', 'lights-out': 'light-switch-puzzle' });
  const ids = Object.keys(ReadR2GameReleases());
  for (const id of Object.keys(names)) assert.ok(ids.includes(id), id);
  assert.equal(new Set(ids.map(PublicActivityName)).size, ids.length);
  for (const name of Object.values(names)) assert.ok(!ids.includes(name), name);
  for (const id of ids) assert.equal(ActivityIdFromName(PublicActivityName(id)), id);
  assert.equal(BuildHubTrainingHref({ catalogId: 'brain:ufov' }), '/train/?activity=peripheral-vision');
  assert.equal(BuildHubTrainingHref({ catalogId: 'digit-search' }), '/train/?activity=digit-search');
});

test('UX-904 the explanation window shares only the activity name and its public address', async () => {
  const zh = Load('i18n/zh-TW.ts', {}).zhTW.hubUi.activitySource;
  const url = 'https://hub.example/train/?activity=peripheral-vision&openExternalBrowser=1';
  const Button = (navigator, compact) => {
    const { react, Render } = Renderer();
    const exports = {};
    const { outputText } = ts.transpileModule(Read('ShareActivityButton.tsx'), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } });
    const shareExports = {};
    new Function('exports', 'navigator', ts.transpileModule(Read('shareText.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(shareExports, navigator);
    const dependencies = { react, 'react/jsx-runtime': Fixture('task')['react/jsx-runtime'], './shareText': shareExports,
      '@rehab-trainer/hub-modules/catalog': publicActivity, './siteUrls': { siteUrls: { hub: 'https://hub.example' } },
      './openExternally': External(),
      './i18n': { GetHubUiCopy: () => ({ activitySource: zh }) }, './i18n/HubLanguage': { useHubLanguage: () => ({ language: 'zh' }) } };
    new Function('exports', 'require', 'navigator', outputText)(exports, name => dependencies[name], navigator);
    const Show = () => Render(() => exports.ShareActivityButton({ id: 'ufov', title: '周邊視野', open: true, compact, children: 'note' }));
    const Role = role => Text(Nodes(Show()).find(node => node.props.role === role) ?? '');
    const Press = async () => {
      Nodes(Show()).find(node => node.type === 'button').props.onClick();
      await new Promise(resolve => setImmediate(resolve));
    };
    return { Show, Role, Press };
  };
  const shared = [], copied = [];
  const Fail = name => () => Promise.reject(Object.assign(new Error(), { name }));

  const system = Button({ canShare: () => true, share: async data => { shared.push(data); } });
  assert.equal(Text(Nodes(system.Show()).find(node => node.type === 'button')), zh.share);
  await system.Press();
  assert.deepEqual(shared, [{ text: '周邊視野', url }]);
  assert.equal(system.Role('status') + system.Role('alert'), '');
  assert.match(Text(system.Show()), /^分享這個活動\s*note/, 'The requirement comes before the messages.');

  const onCard = Nodes(Button({}, true).Show()).find(node => node.type === 'button');
  assert.equal(onCard.props.className, 'module-card-share');
  assert.equal(onCard.props['aria-label'], '分享遊戲：周邊視野');
  assert.equal(Text(Nodes(onCard).find(node => node.props.className === 'lobby-link-label')), '分享遊戲');
  assert.ok(!Text(Button({}, true).Show()).includes('note'));

  const cancelled = Button({ canShare: () => true, share: Fail('AbortError') });
  await cancelled.Press();
  assert.equal(cancelled.Role('alert'), '');

  const copy = Button({ clipboard: { writeText: async text => { copied.push(text); } } });
  await copy.Press();
  assert.deepEqual(copied, ['周邊視野\n' + url]);
  assert.equal(copy.Role('status'), zh.shareCopied);

  for (const navigator of [{}, { clipboard: { writeText: Fail('NotAllowedError') } }, { canShare: () => true, share: Fail('NotAllowedError') }]) {
    const failed = Button(navigator);
    await failed.Press();
    assert.equal(failed.Role('alert'), zh.shareFailed);
    assert.ok(Text(failed.Show()).includes(url), 'The address stays on screen to select by hand.');
  }
});

const Transpile = file => ts.transpileModule(Read(file), { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const Run = (file, dependencies, globals = {}) => {
  const exports = {};
  new Function('exports', 'require', ...Object.keys(globals), Transpile(file))(exports, name => dependencies[name], ...Object.values(globals));
  return exports;
};
const External = () => Run('openExternally.ts', {});
const Element = (type, props) => ({ type, props });

test('UX-905 official cards offer one Share at the end of the actions, and submissions do not', () => {
  const { GameModuleCard } = Load('GameModuleCard.tsx', Fixture('task'));
  const start = { type: 'button', props: { id: 'start' } };
  const Card = item => Nodes(GameModuleCard({ game: item, language: 'en', children: start, onShowSource() {} }));
  const Actions = item => Card(item).find(node => node.props.className === 'module-card-footer official-game-actions');
  const [first, share] = Actions(game).props.children.filter(Boolean);
  assert.equal(first, start);
  assert.deepEqual([share.type, share.props.id, share.props.title, share.props.compact], ['share-activity', game.id, game.title, true]);
  assert.equal(Card(game).filter(node => node.type === 'share-activity').length, 1);
  assert.equal(Card(game).some(node => node.type === 'a'), false, 'Cards no longer link to an install page.');
  const submitted = { ...game, id: 'missing', launch: { contract: 'package-v1' } };
  assert.deepEqual(Actions(submitted).props.children.filter(Boolean), [start]);
  assert.equal(Card(submitted).some(node => node.props.className === 'module-card-more'), false);
});

test('UX-913 Start and Share sit in one wrapping row, with the requirement below it', () => {
  const { react, Render } = Renderer();
  const { ActivitySourceDialog } = Load('ActivitySourceDialog.tsx', {
    ...Fixture('task'), react, './ShareActivityButton': { ShareActivityButton: 'share-activity' }, '@rehab-trainer/ui/hooks/useBottomSheet': { useBottomSheet: () => ({ dialogRef: {} }) },
  });
  const tree = Render(() => ActivitySourceDialog({ game: { ...game, requirement: 'camera' }, onClose() {} }));
  const row = Nodes(tree).find(node => node.props.className === 'activity-source-start');
  const [start, share] = row.props.children;
  assert.equal(start.type, 'button');
  assert.equal(share.type, 'share-activity');
  assert.equal(Text(share.props.children), 'Camera required');

  const css = Read('globals.css');
  const Rule = selector => css.match(new RegExp('(?:^|\\n)\\s*' + selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}'))?.[1] ?? '';
  assert.match(Rule('.activity-source-start'), /display: flex;[\s\S]*flex-wrap: wrap;/);
  assert.match(Rule('.activity-source-start > p'), /flex-basis: 100%;/);
  assert.match(Rule('.activity-source-start > p:empty'), /margin-top: calc\(-1 \* var\(--space-button\)\);/);
  assert.doesNotMatch(css, /\.activity-source-share\b/);
  // An address to copy makes the row tall. It scrolls with the text then, and comes into view.
  assert.equal(css.match(/\.activity-source-content > div > \.activity-source-start:has\(\[role="alert"\]\) \{ position: static; \}/g)?.length, 1);
  assert.match(Read('ShareActivityButton.tsx'), /<p className="activity-source-address" ref=\{Reveal\}>/);
});

test('UX-906 shared addresses ask LINE to open them in the phone browser', () => {
  const { ExternalBrowserUrl } = External();
  assert.equal(ExternalBrowserUrl('https://hub.example/'), 'https://hub.example/?openExternalBrowser=1');
  assert.equal(ExternalBrowserUrl('https://hub.example/train/?activity=ufov'), 'https://hub.example/train/?activity=ufov&openExternalBrowser=1');
  assert.match(Read('progress/ShareRecordDialog.tsx'), /ExternalBrowserUrl\(new URL\('\/', siteUrls\.hub\)\.href\)/);
});

test('UX-907 the LINE parameter leaves the address bar without a new history entry', () => {
  const Drop = href => {
    const calls = [];
    const window = { location: new URL(href), history: { length: 1, state: null, replaceState: (...args) => calls.push(args[2]) } };
    Run('openExternally.ts', {}, { window }).DropExternalBrowserParameter();
    return calls;
  };
  assert.deepEqual(Drop('https://hub.example/train/?activity=ufov&openExternalBrowser=1#top'), ['/train/?activity=ufov#top']);
  assert.deepEqual(Drop('https://hub.example/?openExternalBrowser=1'), ['/']);
  assert.deepEqual(Drop('https://hub.example/?activity=ufov'), []);
  assert.match(Read('layout.tsx'), /<ExternalBrowserParameter \/>/);
});

test('UX-908 LINE is told before an activity that needs the camera or microphone, and no other activity changes', () => {
  const zh = Load('i18n/zh-TW.ts', {}).zhTW.hubUi.lineBrowser;
  const line = 'Mozilla/5.0 (iPhone) Mobile/15E148 Safari Line/13.1.0';
  const Gate = userAgent => {
    const { react, Render } = Renderer();
    const exports = Run('LineBrowserGate.tsx', { react, 'react/jsx-runtime': { jsx: Element, jsxs: Element, Fragment: 'fragment' },
      '@rehab-trainer/hub-modules/catalog': publicActivity, './openExternally': External(), './siteUrls': { siteUrls: { hub: 'https://hub.example' } },
      './progress/PracticeDialog': { PracticeDialog: 'practice-dialog' },
      './i18n': { GetHubUiCopy: () => ({ lineBrowser: zh }) }, './i18n/HubLanguage': { useHubLanguage: () => ({ language: 'zh' }) },
    }, { navigator: { userAgent } });
    return { ...exports, Render };
  };
  const activity = requirement => ({ id: 'ufov', title: '周邊視野', requirement });
  for (const userAgent of ['Mozilla/5.0 Safari', 'Mozilla/5.0 Online/1', line]) {
    const { WithLineNotice } = Gate(userAgent);
    for (const requirement of ['none', 'camera-optional', undefined]) assert.equal(WithLineNotice('game', activity(requirement), () => {}), 'game');
    if (userAgent !== line) assert.equal(WithLineNotice('game', activity('camera'), () => {}), 'game');
  }
  for (const [requirement, title] of [['camera', zh.title.camera], ['microphone', zh.title.microphone], ['camera-and-microphone', zh.title['camera-and-microphone']]]) {
    const { WithLineNotice, Render } = Gate(line);
    const wrapped = WithLineNotice('game', activity(requirement), () => {});
    const Show = () => Render(() => wrapped.type(wrapped.props));
    const notice = Show();
    assert.equal(notice.type, 'practice-dialog');
    assert.equal(notice.props.title, title);
    const open = Nodes(notice).find(node => node.type === 'a');
    assert.equal(open.props.href, 'https://hub.example/train/?activity=peripheral-vision&openExternalBrowser=1');
    assert.equal(Text(open), zh.open);
    Nodes(notice).find(node => node.type === 'button' && Text(node) === zh.stay).props.onClick();
    assert.match(JSON.stringify(Show()), /game/);
    assert.notEqual(Show().type, 'practice-dialog');
  }
  assert.equal(zh.title.camera, 'LINE 裡的瀏覽器不能使用攝影機');
  // Only the camera was tried in LINE, so the others do not state it as fact.
  for (const key of ['microphone', 'camera-and-microphone']) assert.match(zh.title[key], /可能無法/);
  const window = Gate(line);
  const shown = window.WithLineNotice('game', activity('camera'), () => {});
  assert.ok(Text(window.Render(() => shown.type(shown.props))).includes(zh.hint), 'A way on when the button does nothing.');
  // On phones the sheet is as tall as its text, so the buttons stay near the thumb.
  assert.match(Read('globals.css'), /\.practice-dialog\[data-bottom-sheet\]:modal:has\(\.line-browser-hint\) \{ height: auto; max-height: calc\(100dvh - var\(--sheet-safe-top\) - 10px\); \}/);
  // The window colours its links, which would hide the label on the filled button.
  assert.match(Read('globals.css'), /\.practice-dialog-actions a\.admin-button-primary \{ color: var\(--surface\); text-decoration: none; \}/);
  // The lobby and the plan open activities through GameOverlay; Progress and shared links arrive at /train/.
  for (const file of ['train/GameOverlay.tsx', 'train/EmbeddedTraining.tsx']) assert.match(Read(file), /WithLineNotice\(/, file);
});
