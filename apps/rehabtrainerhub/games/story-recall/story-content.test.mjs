import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function Load(name, cache = new Map()) {
  if (cache.has(name)) return cache.get(name);
  const source = readFileSync(new URL(`data/${name}.ts`, import.meta.url), 'utf8');
  const module = { exports: {} };
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  new Function('module', 'exports', 'require', outputText)(module, module.exports,
    id => id.startsWith('./') ? Load(id.slice(2), cache) : require(id));
  cache.set(name, module.exports);
  return module.exports;
}
const { stories } = Load('stories');
const { wordLists } = Load('lists');
const languages = ['zh-TW', 'en'];
const counts = (text, part) => text.toLowerCase().split(part.toLowerCase()).length - 1;

/** A hint leaks when it shares a Chinese character with the answer, or repeats an English word of it. */
function Leaks(language, hint, answer) {
  if (language === 'zh-TW') return [...answer].some(character => hint.includes(character));
  return answer.toLowerCase().split(' ').some(part => new RegExp(`\\b${part.replace(/(es|s)$/, '')}(es|s)?\\b`, 'i').test(hint));
}

function CheckWords(language, words, where) {
  const texts = words.map(word => word.text.toLowerCase());
  assert.equal(new Set(texts).size, texts.length, `${where}: repeated word`);
  for (const word of words) {
    assert.ok(word.text && word.category && word.picture, `${where}: ${word.text} is incomplete`);
    for (const other of words) assert.ok(!Leaks(language, word.category, other.text), `${where}: hint "${word.category}" gives away ${other.text}`);
    for (const other of words) if (other !== word) assert.ok(!other.text.includes(word.text), `${where}: ${word.text} sits inside ${other.text}`);
  }
}

for (const language of languages) {
  test(`${language}: twelve stories of six sentences with two words each`, () => {
    assert.equal(stories[language].length, 12);
    assert.equal(new Set(stories[language].map(story => story.id)).size, 12);
    for (const story of stories[language]) {
      assert.equal(story.sentences.length, 6, story.id);
      const words = story.sentences.flatMap(sentence => sentence.words);
      CheckWords(language, words, `${language} ${story.id}`);
      const whole = story.sentences.map(sentence => sentence.text).join(' ');
      for (const sentence of story.sentences) {
        assert.equal(sentence.words.length, 2);
        const [first, second] = sentence.words.map(word => sentence.text.indexOf(word.text));
        assert.ok(first >= 0 && second > first, `${story.id}: words missing or out of order in "${sentence.text}"`);
      }
      for (const word of words) {
        assert.equal(counts(whole, word.text), 1, `${language} ${story.id}: ${word.text} must appear once`);
        if (language === 'en') assert.match(whole, new RegExp(`\\b${word.text}\\b`), `${story.id}: ${word.text} is only part of a word`);
        assert.ok(!story.title.toLowerCase().includes(word.text.toLowerCase()), `${story.id}: title gives away ${word.text}`);
      }
    }
  });

  test(`${language}: twelve word sets of twelve words`, () => {
    assert.equal(wordLists[language].length, 12);
    assert.equal(new Set(wordLists[language].map(list => list.id)).size, 12);
    for (const list of wordLists[language]) {
      assert.equal(list.words.length, 12, list.id);
      CheckWords(language, list.words, `${language} ${list.id}`);
      for (const word of list.words) assert.ok(!list.opening.toLowerCase().includes(word.text.toLowerCase()), `${list.id}: opening gives away ${word.text}`);
    }
  });

  test(`${language}: no dash punctuation in any text`, () => {
    assert.doesNotMatch(JSON.stringify([stories[language], wordLists[language]]), /[\u2013\u2014\u2015\u2500]/);
  });
}
