import type { Settings } from './settings';

export type Row = {
  size: number; distance: number; shownSize: number; shownDistance: number;
  position: number; target: number; choice: number; correct: number;
};

export function BuildGameScore(settings: Settings, rows: readonly Row[]) {
  const correctCount = rows.filter(row => row.correct === 1).length;
  const summary = {
    correctCount, incorrectCount: rows.length - correctCount,
    accuracy: rows.length ? Math.round(correctCount * 100 / rows.length) : 0,
  };
  return { config: { ...settings },
    score: { schema: 'rehab-trainer.game-score/v1', gameId: 'visual-perception', summary, rounds: [...rows] } };
}
