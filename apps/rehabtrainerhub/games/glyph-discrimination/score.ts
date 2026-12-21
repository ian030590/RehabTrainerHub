import type { Settings } from './settings.js';
import type { Trial } from './trials.js';

export function AnswerTrial(trial: Trial, chosen: string, revealedAt: number, answeredAt: number, settings: Settings) {
  if (!trial.options.includes(chosen) || !Number.isFinite(revealedAt) || !Number.isFinite(answeredAt)) {
    throw new RangeError('Invalid response');
  }
  return {
    pairId: trial.pair.id, first: trial.pair.a.codePointAt(0)!, second: trial.pair.b.codePointAt(0)!,
    answer: trial.answer.codePointAt(0)!, chosen: chosen.codePointAt(0)!, correct: Number(trial.answer === chosen),
    reactionSeconds: Math.max(0, answeredAt - revealedAt) / 1000,
    level: settings.level, glyphSize: settings.glyphSize, optionGap: settings.optionGap, feedback: Number(settings.feedback),
  };
}

export type Answer = ReturnType<typeof AnswerTrial>;

export function BuildGameScore(config: Settings, answers: Answer[]) {
  if (answers.length !== config.questionCount) throw new RangeError('Incomplete session');
  const rounds = answers.map((row, index) => ({ trial: index + 1, ...row }));
  const correctCount = answers.reduce((sum, row) => sum + row.correct, 0);
  const meanSeconds = answers.reduce((sum, row) => sum + row.reactionSeconds, 0) / answers.length;
  const summary = { accuracy: Math.round(correctCount / answers.length * 100), correctCount, questionCount: answers.length, meanSeconds };
  return { config, score: { schema: 'rehab-trainer.game-score/v1', gameId: 'glyph-discrimination', summary, rounds } };
}
