import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const sourcePath = resolve(import.meta.dirname, '../apps/rehabtrainerhub/app/HubNavigation.tsx');
const source = ts.createSourceFile(sourcePath, readFileSync(sourcePath, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const routeHrefs = ['/', '/progress/', '/qa/', '/download/'];

function FindNodes(predicate, root = source) {
  const matches = [];
  function Visit(node) {
    if (predicate(node)) matches.push(node);
    ts.forEachChild(node, Visit);
  }
  Visit(root);
  return matches;
}

test('Hub has one four-route navigation map with an accessible current page', () => {
  const declaration = FindNodes((node) => ts.isVariableDeclaration(node) && node.name.getText(source) === 'navigationHrefs');
  assert.equal(declaration.length, 1);
  const routes = declaration[0].initializer;
  const array = ts.isAsExpression(routes) ? routes.expression : routes;
  assert.ok(ts.isArrayLiteralExpression(array));
  assert.deepEqual(array.elements.map((element) => element.text), routeHrefs);

  const [icons] = FindNodes(node => ts.isVariableDeclaration(node) && node.name.getText(source) === 'navigationIcons');
  assert.deepEqual(icons.initializer.expression.elements.map(element => element.text), ['home', 'monitoring', 'menu_book', 'download']);

  const navs = FindNodes((node) => ts.isJsxOpeningElement(node)
    && node.tagName.getText(source) === 'nav'
    && node.attributes.properties.some((attribute) => ts.isJsxAttribute(attribute)
      && attribute.name.getText(source) === 'className'
      && attribute.initializer?.getText(source).includes('hub-nav')));
  assert.equal(navs.length, 1, 'Hub should render one navigation landmark at every viewport');
  const nav = navs[0].parent;
  assert.equal(FindNodes((node) => ts.isIdentifier(node) && node.text === 'navigationHrefs', nav).length, 1);
  const links = FindNodes((node) => ts.isJsxOpeningElement(node) && node.tagName.getText(source) === 'Link', nav);
  assert.equal(links.length, 1, 'All main routes should use the same Link template');
  const current = links[0].attributes.properties.find((attribute) => ts.isJsxAttribute(attribute)
    && attribute.name.getText(source) === 'aria-current');
  assert.ok(current, 'Active route must expose aria-current');
  const currentValue = current.initializer?.expression;
  assert.ok(ts.isConditionalExpression(currentValue), 'Only the active route should expose aria-current');
  assert.equal(currentValue.condition.getText(source), 'isActive');
  assert.equal(currentValue.whenTrue.text, 'page');
  assert.equal(currentValue.whenFalse.getText(source), 'undefined');

  const skipLinks = FindNodes((node) => ts.isJsxOpeningElement(node)
    && node.tagName.getText(source) === 'a'
    && node.attributes.properties.some((attribute) => ts.isJsxAttribute(attribute)
      && attribute.name.getText(source) === 'href'
      && attribute.initializer?.text === '#main-content'));
  assert.equal(skipLinks.length, 1, 'Hub should have one skip link to main content');
  assert.ok(skipLinks[0].pos < nav.pos, 'Skip link should precede navigation in keyboard order');
});

function AccountMenu(language, user = null) {
  const slots = [], listeners = new Map();
  let cursor = 0, effects = [], tree;
  const react = {
    createContext: value => ({ Provider: 'provider', value }), useContext: context => context.value, Fragment: 'fragment',
    useState(initial) {
      const slot = slots[cursor++] ??= { value: initial };
      return [slot.value, next => { slot.value = typeof next === 'function' ? next(slot.value) : next; }];
    },
    useRef(initial) { return (slots[cursor++] ??= { value: { current: initial } }).value; },
    useCallback(callback) { return (slots[cursor++] ??= { value: callback }).value; },
    useEffect(effect, dependencies) {
      const slot = slots[cursor++] ??= {};
      if (slot.dependencies?.every((value, index) => Object.is(value, dependencies[index]))) return;
      slot.dependencies = dependencies;
      effects.push(() => { slot.cleanup?.(); slot.cleanup = effect(); });
    },
  };
  class Element {
    constructor(parent) { this.parent = parent; }
    contains(other) { for (let item = other; item; item = item.parent) if (item === this) return true; return false; }
    closest() { return this.isDialog ? this : null; }
    focus() { document.activeElement = this; }
  }
  const body = new Element(), menu = new Element(body), trigger = new Element(menu), inside = new Element(menu), outside = new Element(body);
  const document = { activeElement: body, addEventListener: (name, listener) => listeners.set(name, listener),
    removeEventListener: name => listeners.delete(name) };
  const LoadTs = (path, require) => {
    const loaded = { exports: {} };
    const code = ts.transpileModule(readFileSync(resolve(import.meta.dirname, '../apps/rehabtrainerhub/app', path), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    new Function('exports', 'require', 'document', 'window', 'Element', 'process', code)(
      loaded.exports, require, document, { addEventListener() {}, removeEventListener() {} }, Element, { env: {} });
    return loaded.exports;
  };
  const dictionary = Object.values(LoadTs(`i18n/${language === 'zh' ? 'zh-TW' : 'en'}.ts`, () => ({})))[0];
  const jsx = (type, props) => ({ type, props });
  const { HubShell } = LoadTs('HubNavigation.tsx', name => ({
    react, 'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' }, 'next/navigation': { usePathname: () => '/' },
    './i18n': { GetHubUiCopy: () => dictionary.hubUi },
    './i18n/HubLanguage': { HubLanguageProvider: 'language', useHubLanguage: () => ({ language, locale: language, setLanguage() {} }) },
    './tour/hubTour': { useHubTourAutoStart() {} }, './siteUrls': { siteUrls: { hub: 'https://hub.example' } },
    '@rehab-trainer/ui/components/AuthPanel': { AuthPanel: 'auth-panel' },
    '@rehab-trainer/ui/auth/identityGuard': { NextIdentityEpoch: epoch => epoch, NextSessionState: state => state },
    '@rehab-trainer/ui/storage/subjectId': { GetOrCreateSubjectId() {} },
    '@rehab-trainer/ui/auth/authClient': { StartRemoteTrainingRecordRetries() {}, ConfigureRemoteTrainingRecordVerification() {} },
  })[name] ?? {});
  const renderContent = HubShell({ children: null }).props.children.type;
  const All = node => Array.isArray(node) ? node.flatMap(All)
    : node && typeof node === 'object' ? [node, ...All(node.props?.children)] : [];
  const Find = predicate => All(tree).find(predicate);
  const Button = () => Find(node => node.props?.['aria-controls'] === 'hub-account-panel');
  const Render = () => {
    cursor = 0; tree = renderContent({ children: null });
    Find(node => node.props?.className === 'account-menu').props.ref.current = menu;
    if (Button().props.ref) Button().props.ref.current = trigger;
    effects.splice(0).forEach(effect => effect());
  };
  Render();
  if (user) { Find(node => node.type === 'auth-panel').props.onAuthChange(user); Render(); }
  return {
    copy: dictionary.hubUi.navigation, Button, document, trigger, inside, outside, Element, menu,
    Open() { Button().props.onClick(); Render(); },
    Escape(target, defaultPrevented = false) { listeners.get('keydown')?.({ key: 'Escape', target, defaultPrevented }); Render(); },
    IsOpen: () => Button().props['aria-expanded'],
  };
}

for (const language of ['zh', 'en']) {
  test(`${language}: the guest account button name starts with its visible sign-in label`, () => {
    const { Button, copy } = AccountMenu(language);
    const name = Button().props['aria-label'];
    assert.ok(name.startsWith(copy.signIn), `Voice control needs "${copy.signIn}" at the start of "${name}".`);
    assert.ok(name.includes(copy.accountMenu), 'The name still says what the button opens.');
    const signedIn = AccountMenu(language, { id: 'player', displayName: 'Player' });
    assert.equal(signedIn.Button().props['aria-label'], `Player (${copy.accountMenu})`);
  });
}

test('Escape returns focus from inside the account menu to its button', () => {
  const account = AccountMenu('zh');
  account.Open();
  account.inside.focus();
  account.Escape(account.inside);
  assert.equal(account.IsOpen(), false);
  assert.equal(account.document.activeElement, account.trigger);
});

test('Escape leaves focus alone after Tab has moved it out of the account menu', () => {
  const account = AccountMenu('zh');
  account.Open();
  account.outside.focus();
  account.Escape(account.outside);
  assert.equal(account.IsOpen(), false);
  assert.equal(account.document.activeElement, account.outside);
});

test('the first Escape in the sign-in dialog keeps the account menu open and its focus', () => {
  const account = AccountMenu('zh');
  account.Open();
  const dialog = new account.Element(account.menu);
  dialog.isDialog = true;
  dialog.focus();
  account.Escape(dialog);
  account.Escape(account.inside, true);
  assert.equal(account.IsOpen(), true);
  assert.equal(account.document.activeElement, dialog);
});
