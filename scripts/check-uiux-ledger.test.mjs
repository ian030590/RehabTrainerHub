import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { ReadR2GameReleases } from './r2-game-releases.mjs';

const root = new URL('../', import.meta.url);
const Read = path => readFileSync(new URL(path, root), 'utf8');

function TestNames(path, source) {
  const names = new Set();
  const arrays = new Map();
  function Visit(node) {
    if (ts.isVariableDeclaration(node) && node.initializer && ts.isArrayLiteralExpression(node.initializer)) {
      arrays.set(node.name.getText(), node.initializer);
    }
    if (ts.isCallExpression(node) && node.expression.getText() === 'test' &&
        node.arguments.length) {
      const title = node.arguments[0];
      if (ts.isStringLiteralLike(title)) names.add(title.text);
      if (ts.isTemplateExpression(title) && title.templateSpans.length === 1) {
        let loop = node.parent;
        while (loop && !ts.isForOfStatement(loop)) loop = loop.parent;
        const span = title.templateSpans[0];
        const items = loop && (ts.isArrayLiteralExpression(loop.expression) ? loop.expression : arrays.get(loop.expression.getText()));
        if (items) {
          const binding = loop.initializer.declarations?.[0]?.name;
          const variable = span.expression.getText();
          const index = binding && ts.isArrayBindingPattern(binding)
            ? binding.elements.findIndex(element => element.getText() === variable) : -1;
          for (const item of items.elements) {
            const field = ts.isPropertyAccessExpression(span.expression) && span.expression.expression.getText() === binding?.getText()
              && ts.isObjectLiteralExpression(item) && item.properties.find(property => property.name?.getText() === span.expression.name.text);
            const value = field ? field.initializer : binding?.getText() === variable ? item
              : ts.isArrayLiteralExpression(item) ? item.elements[index] : undefined;
            if (value && ts.isStringLiteralLike(value)) names.add(title.head.text + value.text + span.literal.text);
          }
        }
      }
    }
    ts.forEachChild(node, Visit);
  }
  Visit(ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true));
  return names;
}

const ledgerPath = 'docs/uiux-decisions.md';

function IsReviewedCommit(hash, reviewed, changedPaths) {
  return reviewed.has(hash) || changedPaths().includes(ledgerPath);
}

test('Design history accepts a citation or a ledger update in the same commit', () => {
  const reviewed = new Set(['a1234567']);
  assert.ok(IsReviewedCommit('a1234567', reviewed, () => ['DESIGN.md']));
  assert.ok(IsReviewedCommit('b1234567', reviewed, () => ['DESIGN.md', ledgerPath]));
  assert.equal(IsReviewedCommit('c1234567', reviewed, () => ['DESIGN.md']), false);
});

test('UX-000 UI decision ledger resolves test names and indexes every UX-ID test', () => {
  const ledger = Read(ledgerPath);
  const rows = ledger.split('\n').filter(line => line.startsWith('| UX-'));
  assert.ok(rows.length);
  const Git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(Git(['rev-parse', '--is-shallow-repository']), 'false', 'Shallow clone: fetch full Git history with git fetch --unshallow before running the ledger guard');
  const commits = new Set(Git(['rev-list', 'HEAD']).split('\n').map(hash => hash.slice(0, 8)));
  const reviewed = new Set();
  function CheckCommit(hash) {
    assert.match(hash, /^[0-9a-f]{8}$/);
    assert.ok(commits.has(hash), 'Unknown history commit ' + hash);
    reviewed.add(hash);
  }
  const targets = new Set();
  const ids = new Set();
  const files = new Map();
  function CheckEvidence(id, evidence) {
    const [, path, name] = /^`([^`]+)` (.+)$/.exec(evidence) ?? [];
    assert.ok(path && name, id);
    if (!files.has(path)) files.set(path, TestNames(path, Read(path)));
    assert.ok(files.get(path).has(name), id + ' missing ' + name);
    if (/^UX-\d+/.test(name)) assert.ok(name.startsWith(id + ' '), id);
    targets.add(path + '\n' + name);
  }
  for (const row of rows) {
    const [id, area, decision, source, status, evidence] = row.slice(1, -1).split('|').map(cell => cell.trim());
    assert.match(id, /^UX-\d{3,}$/);
    assert.ok(!ids.has(id), id);
    ids.add(id);
    assert.ok(area && decision && source);
    if (id === 'UX-000') {
      assert.match(source, /^Working tree based on [a-f0-9]{8}$/);
      CheckCommit(source.slice(-8));
    } else {
      for (const citation of source.split(', ')) {
        const match = /^([a-f0-9]{8}) \d{4}-\d{2}-\d{2}$/.exec(citation);
        assert.ok(match, id + ' malformed source: ' + citation);
        CheckCommit(match[1]);
      }
    }
    if (status !== 'active') {
      assert.match(status, /^superseded by UX-\d+ at [a-f0-9]{8}$/);
      assert.ok(commits.has(status.slice(-8)), id + ' unknown replacement commit');
      continue;
    }
    if (evidence.startsWith('manual: ')) {
      assert.ok(evidence.slice(8).trim());
      continue;
    }
    CheckEvidence(id, evidence);
  }
  const escapeTable = ledger.split('## UX-868 game tests\n')[1]?.split('\n## ')[0];
  assert.ok(escapeTable, 'Missing UX-868 game tests');
  const games = [];
  for (const line of escapeTable.split('\n').filter(line => line.startsWith('| `'))) {
    const [, game, evidence] = line.slice(2, -2).match(/^`([a-z0-9-]+)` \| (.+)$/) ?? [];
    assert.ok(game && evidence, line);
    games.push(game);
    CheckEvidence('UX-868', evidence);
  }
  assert.deepEqual(games.sort(), Object.keys(ReadR2GameReleases()).sort(), 'One Escape test per official game');
  for (const match of ledger.matchAll(/superseded by (UX-\d+) at/g)) assert.ok(ids.has(match[1]), match[1]);
  const appendix = ledger.split('## Reviewed commits without a new decision')[1] ?? '';
  for (const line of appendix.split('\n').filter(line => line.startsWith('| ') && !/^\| (?:Commit|---)/.test(line))) {
    const [, hash, reason] = line.split('|').map(value => value.trim());
    assert.ok(reason, hash);
    assert.ok(!reviewed.has(hash), 'Commit already reviewed: ' + hash);
    CheckCommit(hash);
  }
  const history = Git(['log', '--full-history', '--format=%H', '--',
    'apps/rehabtrainerhub/app/globals.css', 'DESIGN.md']);
  const missing = history.split('\n').filter(hash => !IsReviewedCommit(hash.slice(0, 8), reviewed,
    () => Git(['show', '--diff-merges=first-parent', '--name-only', '--format=', hash]).split('\n')));
  assert.deepEqual(missing, [], 'Unreviewed stylesheet or design history: ' + missing.join(', '));
  const paths = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z', '*.test.*'], { cwd: root, encoding: 'utf8' });
  for (const path of paths.split('\0').filter(Boolean)) {
    const source = Read(path);
    if (!/UX-\d/.test(source)) continue;
    for (const name of TestNames(path, source)) {
      if (/^UX-\d+/.test(name)) assert.ok(targets.has(path + '\n' + name), name);
    }
  }
});
