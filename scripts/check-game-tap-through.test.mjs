import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

// These games answer when the finger goes down, and that answer can open the next screen under the finger.
const games = {
  'attention-network-task': 'AttentionNetworkGame.tsx',
  'n-back': 'NBackLetters.tsx',
  'reaction-time': 'ReactionSignal.tsx',
  'stop-signal': 'StopSignalGame.tsx',
  stroop: 'StroopGame.tsx',
};
const Read = path => readFileSync(new URL(`../apps/rehabtrainerhub/games/${path}`, import.meta.url), 'utf8');

test('a touch that answers never also clicks the screen that opens under the finger', () => {
  for (const [gameId, screen] of Object.entries(games)) {
    const { outputText } = ts.transpileModule(Read(`${gameId}/runtime/tap.ts`), { compilerOptions: { module: ts.ModuleKind.CommonJS } });
    const exports = {};
    runInNewContext(outputText, { exports });
    const Lift = target => {
      const event = new Event('touchend', { cancelable: true });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const button = new EventTarget();
    exports.KeepTapHere({ pointerType: 'touch', currentTarget: button });
    assert.equal(Lift(button), true, `${gameId}: lifting this finger sends no click`);
    assert.equal(Lift(button), false, 'Later touches are left alone.');
    exports.KeepTapHere({ pointerType: 'mouse', currentTarget: button });
    assert.equal(Lift(button), false, 'A mouse press changes nothing.');

    const source = Read(`${gameId}/${screen}`);
    const file = ts.createSourceFile(screen, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const handlers = [];
    const Visit = node => {
      if (ts.isJsxAttribute(node) && node.name.getText() === 'onPointerDown') handlers.push(node.initializer.expression);
      ts.forEachChild(node, Visit);
    };
    Visit(file);
    assert.equal(handlers.length, 1, `${gameId} has one answer control pattern`);
    // Stroop builds its handler in a named function; the others write it in place.
    const code = ts.isCallExpression(handlers[0])
      ? source.slice(source.indexOf(`const ${handlers[0].expression.getText()} =`)).split('\n').slice(0, 8).join('\n') : handlers[0].getText();
    assert.match(code, /KeepTapHere\(event\)/, gameId);
  }
});
