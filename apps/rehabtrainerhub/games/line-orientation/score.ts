import type { Settings } from './settings';
import type { Answer } from './trials';

export function ResultBand(accuracy: number) {
  if (accuracy >= 90) return 3;
  if (accuracy >= 75) return 2;
  return accuracy >= 50 ? 1 : 0;
}

export function BuildGameScore(settings: Settings, answers: readonly Answer[]) {
  if (!answers.length || answers.length > settings.totalQuestions) throw new RangeError('Invalid number of answers');
  const rounds = answers.map(({ trial, chosenIndex }, index) => ({
    trial: index + 1, targetAngle: trial.target, chosenPosition: chosenIndex + 1, correctPosition: trial.correctIndex + 1,
    optionCount: trial.angles.length, correct: Number(chosenIndex === trial.correctIndex),
  }));
  const correctCount = rounds.reduce((sum, row) => sum + row.correct, 0);
  const summary = {
    answered: answers.length, correctCount, accuracy: Math.round(correctCount * 100 / answers.length),
    planned: settings.totalQuestions, angleDiff: settings.angleDiff, endedEarly: Number(answers.length < settings.totalQuestions),
  };
  return { config: { ...settings }, score: { schema: 'rehab-trainer.game-score/v1', gameId: 'line-orientation', summary, rounds } };
}
