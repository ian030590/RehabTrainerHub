import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { MarkFeedbackAsked, ShouldAskFeedback } from '../apps/rehabtrainerhub/app/playEvents.js';
import { CreateSignInPrompt } from '../apps/rehabtrainerhub/app/signInPrompt.js';

const day = 24 * 60 * 60 * 1000;
const read = path => readFileSync(new URL(`../apps/rehabtrainerhub/app/${path}`, import.meta.url), 'utf8');
function Device({ blocked = false } = {}) {
  const values = new Map();
  const Guard = action => (...args) => { if (blocked) throw new Error('blocked'); return action(...args); };
  return { values, localStorage: { getItem: Guard(key => values.get(key) ?? null), setItem: Guard((key, value) => values.set(key, String(value))) } };
}

test('UX-970 the sign-in window waits for a finished guest session and then rests for seven days', () => {
  const device = Device(), prompt = CreateSignInPrompt(device);
  assert.equal(prompt.Take(0), false, 'Arriving on the site never opens it.');
  assert.equal(prompt.IsDue(0), false);
  prompt.NoteGuestFinish();
  assert.equal(prompt.IsDue(day), true);
  assert.equal(prompt.Take(day), true, 'Asking whether it is due does not use it up.');
  assert.equal(prompt.Take(day), false, 'It opens once per finished session.');
  prompt.NoteGuestFinish();
  assert.equal(prompt.IsDue(8 * day - 1), false, 'The questions may come while the window rests.');
  assert.equal(prompt.Take(8 * day - 1), false);
  prompt.NoteGuestFinish();
  assert.equal(prompt.Take(8 * day), true);
  const blocked = CreateSignInPrompt(Device({ blocked: true }));
  blocked.NoteGuestFinish(); assert.equal(blocked.Take(0), true);
  blocked.NoteGuestFinish(); assert.equal(blocked.Take(1), false, 'Blocked storage must not make it open after every game.');
});

test('the sign-in window needs a known guest and offers both answers', () => {
  const lobby = read('TrainingLobby.tsx');
  assert.match(lobby, /activeGame \|\| !isGuest \|\| sessionState !== 'known'/);
  const dialog = read('SignInPromptDialog.tsx');
  assert.match(dialog, /\{copy\.body\}<br \/>\{copy\.limit\}/);
  assert.match(dialog, /copy\.action\}/); assert.match(dialog, /copy\.later\}/);
});

test('UX-973 the sign-in title says what signing in does and the text promises only what the site shows', () => {
  for (const [language, purpose, kept, limit, progress] of [
    ['zh-TW', /^登入後，.*記下每次練習$/, /辛苦了.*練了幾天/, /剛才這次.*下一次/, /進步|改善|恢復/],
    ['en', /^Sign in to keep .*every practice$/, /Well done.*how many days/, /just finished.*next one/, /progress|improve|recover/i],
  ]) {
    const block = read(`i18n/${language}.ts`).match(/signInPrompt: \{([\s\S]*?)\n {4}\}/)[1];
    const Text = key => block.match(new RegExp(`${key}: '([^']+)'`))[1];
    assert.match(Text('title'), purpose); assert.match(Text('body'), kept); assert.match(Text('limit'), limit);
    assert.doesNotMatch(block, progress, 'The progress page counts days and sessions; it shows no change in results.');
    assert.doesNotMatch(read(`i18n/${language}.ts`), /回診|看診|就診|門診|appointment|next visit/i, 'The site never ties practice records to medical visits.');
  }
});

test('the questions after a result rest for seven days in each activity', () => {
  const device = Device();
  assert.equal(ShouldAskFeedback(device, 'stroop', 0), true);
  MarkFeedbackAsked(device, 'stroop', 0);
  assert.equal(ShouldAskFeedback(device, 'stroop', 7 * day - 1), false);
  assert.equal(ShouldAskFeedback(device, 'flanker', 1), true);
  assert.equal(ShouldAskFeedback(device, 'stroop', 7 * day), true);
  device.values.set([...device.values.keys()][0], 'broken');
  assert.equal(ShouldAskFeedback(device, 'stroop', 1), true);
  const blocked = Device({ blocked: true });
  assert.equal(ShouldAskFeedback(blocked, 'stroop', 0), false, 'Without storage it would ask after every game.');
  MarkFeedbackAsked(blocked, 'stroop', 0);
});

test('UX-971 one question shows at a time, each answer is sent at once and skipping ends it', () => {
  const Load = () => {
    const slots = [], sent = []; let cursor = 0, done = 0;
    const exports = {}, jsx = (type, props) => ({ type, props });
    const react = { useState: initial => { const index = cursor++; slots[index] ??= { value: initial };
      return [slots[index].value, next => { slots[index].value = next; }]; }, useRef: () => ({ current: null }), useEffect() {} };
    runInNewContext(ts.transpileModule(read('PlayFeedback.tsx'), { compilerOptions: { module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, { exports, require: name => ({
      react, 'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' },
      './i18n': { GetHubUiCopy: () => ({ playFeedback: { difficulty: 'D?', easy: 'Easy', right: 'Right', hard: 'Hard', playAgain: 'A?', yes: 'Yes', no: 'No', skip: 'Skip' } }) },
      './i18n/HubLanguage': { useHubLanguage: () => ({ language: 'en' }) },
    })[name] });
    const Nodes = node => Array.isArray(node) ? node.flatMap(Nodes) : !node || typeof node !== 'object' ? [] : [node, ...Nodes(node.props.children)];
    const Buttons = () => { cursor = 0; return Nodes(exports.PlayFeedback({ onAnswer: answer => sent.push({ ...answer }), onDone: () => { done++; } }))
      .filter(node => node.type === 'button'); };
    return { sent, Done: () => done, Labels: () => Buttons().map(node => node.props.children),
      Press: label => Buttons().find(node => node.props.children === label).props.onClick() };
  };
  const answered = Load();
  assert.deepEqual(answered.Labels(), ['Easy', 'Right', 'Hard', 'Skip']);
  answered.Press('Hard');
  assert.deepEqual([answered.sent, answered.Done()], [[{ difficulty: 'hard' }], 0]);
  assert.deepEqual(answered.Labels(), ['Yes', 'No', 'Skip']);
  answered.Press('Yes');
  assert.deepEqual([answered.sent, answered.Done()], [[{ difficulty: 'hard' }, { playAgain: 'yes' }], 1]);
  const skipped = Load();
  skipped.Press('Skip');
  assert.deepEqual([skipped.sent, skipped.Done()], [[], 1]);
});

test('UX-972 privacy names unfinished sessions and the two questions in both languages', () => {
  assert.match(read('i18n/zh-TW.ts'), /有沒有玩完[^']*難度[^']*想不想再玩/);
  assert.match(read('i18n/en.ts'), /whether you finished[^']*difficulty[^']*play again/);
  assert.match(read('i18n/zh-TW.ts'), /beforeStart: '開始後，遊玩情形/);
});
