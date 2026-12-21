import type { Settings } from './settings';
export type Row = { completionSeconds: number; targetCount: number; wrongClicks: number };

export function BuildGameScore(settings: Settings, rows: readonly Row[]) {
  if (!rows.length || rows.length !== settings.totalRounds || rows.some(row =>
    !Number.isFinite(row.completionSeconds) || row.completionSeconds < 0 || row.targetCount !== settings.targetCount ||
    !Number.isSafeInteger(row.wrongClicks) || row.wrongClicks < 0)) throw new RangeError('Incomplete search rounds');
  const summary = {
    completedRounds: rows.length,
    totalTargets: rows.reduce((sum, row) => sum + row.targetCount, 0),
    wrongClicks: rows.reduce((sum, row) => sum + row.wrongClicks, 0),
    meanCompletionSeconds: rows.reduce((sum, row) => sum + row.completionSeconds, 0) / rows.length,
  };
  return { config: { ...settings }, score: { schema: 'rehab-trainer.game-score/v1', gameId: 'digit-search', summary, rounds: [...rows] } };
}
