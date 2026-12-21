import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MessageChannel, receiveMessageOnPort } from 'node:worker_threads';
import ts from 'typescript';

export function AssertGameResultDelivery(gameId, source) {
  const wrapper = ts.createSourceFile('game.tsx', source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  const bridgeImport = wrapper.statements.find(statement => ts.isImportDeclaration(statement)
    && statement.moduleSpecifier.text === './runtime/hubBridge' && !statement.importClause?.isTypeOnly);
  const resultImport = bridgeImport?.importClause?.namedBindings?.elements?.find(binding =>
    !binding.isTypeOnly && (binding.propertyName ?? binding.name).text === 'SendGameResult');
  assert.ok(resultImport, `${gameId} must import SendGameResult from its own bridge`);

  function FindResultCall(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)
      && node.expression.text === resultImport.name.text && node.arguments.length) return node;
    return ts.forEachChild(node, FindResultCall);
  }
  const call = FindResultCall(wrapper);
  assert.ok(call, `${gameId} must call SendGameResult with its result`);
  if (gameId === 'oculomotor-training') {
    const payload = call.arguments[0];
    assert.ok(ts.isObjectLiteralExpression(payload), 'Oculomotor must send its completed result');
    const score = payload.properties.find(field => ts.isPropertyAssignment(field) && field.name.getText(wrapper) === 'score');
    assert.equal(score?.initializer.getText(wrapper), 'BuildGameScore(completed)');
  }

  const root = new URL(`../apps/rehabtrainerhub/games/${gameId}/`, import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  const bridgeSource = readFileSync(new URL('runtime/hubBridge.ts', root), 'utf8');
  const { outputText } = ts.transpileModule(bridgeSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const bridge = {};
  const window = new EventTarget();
  window.parent = {};
  const origin = 'https://trainerhub.cc';
  new Function('exports', 'require', 'window', 'document', outputText)(
    bridge, name => name === '../package.json' ? manifest : {}, window, { referrer: origin },
  );

  const { port1, port2 } = new MessageChannel();
  try {
    const envelope = { schema: 'trainerhub.game/v1', gameId, version: manifest.version, sessionNonce: 'a'.repeat(64) };
    bridge.InstallHubBridge();
    window.dispatchEvent(Object.assign(new Event('message'), {
      source: window.parent, origin, ports: [port2], data: { ...envelope, type: 'init' },
    }));
    const ready = receiveMessageOnPort(port1)?.message;
    assert.equal(ready?.type, 'ready', `${gameId} must connect to the private port`);
    const config = { rounds: 1 };
    const score = { schema: 'rehab-trainer.game-score/v1', gameId, summary: { hits: 1 }, rounds: [{ hit: 1 }] };
    if (gameId === 'oculomotor-training') bridge.SendGameResult({ config, score });
    else bridge.SendGameResult(config, score.summary, score.rounds);
    assert.deepEqual(receiveMessageOnPort(port1)?.message, {
      ...envelope, sequence: ready.sequence + 1, type: 'result', payload: { config, score },
    }, `${gameId} must send the complete result on the negotiated port`);
  } finally {
    port1.close();
    port2.close();
  }
}
