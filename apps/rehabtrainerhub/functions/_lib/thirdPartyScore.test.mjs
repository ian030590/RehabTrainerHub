import assert from 'node:assert/strict';
import test from 'node:test';
import { ParsePublishedThirdPartyScore, ParseThirdPartyScore, ProjectThirdPartyScore } from './thirdPartyScore.js';

const definition = {
  schema: 'rehab-trainer.game-score/v1', gameId: 'sample-game',
  presentation: { primarySummaryKeys: ['accuracy'], qualitySummaryKeys: [],
    defaultRoundMetricKey: 'correct', chartType: 'bar' },
  columns: [{ key: 'correct', label: { zh: '正確', en: 'Correct' }, sources: ['correct'] }],
  summary: [{ key: 'accuracy', label: { zh: '正確率', en: 'Accuracy' }, sources: ['accuracy'], unit: '%' }],
};

test('native score projects declared numeric and Boolean results including partial runs', () => {
  const parsed = ParseThirdPartyScore(definition, 'sample-game');
  assert.deepEqual(ProjectThirdPartyScore(parsed, { accuracy: 50 }, [{ correct: true }, { correct: null }]), {
    schema: definition.schema, gameId: 'sample-game', rounds: [{ correct: 1 }, { correct: null }], summary: { accuracy: 50 },
  });
});

test('native score rejects undeclared result fields and mismatched game IDs', () => {
  assert.throws(() => ParseThirdPartyScore(definition, 'another-game'));
  assert.throws(() => ProjectThirdPartyScore(definition, { accuracy: 50, patientId: 4 }, [{ correct: 1 }]));
  assert.throws(() => ProjectThirdPartyScore(definition, { accuracy: 50 }, [{ correct: 1, extra: 2 }]));
});

test('submitted score presentation and field identifiers agree with the UI parser', async () => {
  const { ParseGameScoreDefinition } = await import('../../../../packages/ui/src/gameScore.ts');
  const fixtures = [
    { mutate: () => {}, submitted: true, ui: true, published: true },
    { mutate: score => score.presentation.primarySummaryKeys.push('accuracy'), published: true },
    { mutate: score => {
      score.summary.push({ ...score.summary[0], key: 'quality' });
      score.presentation.qualitySummaryKeys.push('quality', 'quality');
    }, published: true },
    { mutate: score => { score.columns[0].key = ['correct']; } },
    { mutate: score => { score.columns[0].sources = [true]; }, published: true },
    { mutate: score => score.columns.push({ ...score.columns[0], key: ['other'] }), ui: true, published: true },
  ];
  for (const { mutate, submitted, ui, published } of fixtures) {
    const score = structuredClone(definition);
    mutate(score);
    for (const [parse, accepted] of [
      [ParseThirdPartyScore, submitted], [ParseGameScoreDefinition, ui], [ParsePublishedThirdPartyScore, published],
    ]) {
      if (accepted) assert.equal(parse(score, definition.gameId), score);
      else assert.throws(() => parse(score, definition.gameId));
    }
  }
});
