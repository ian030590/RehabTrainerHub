import type { Settings } from './settings';
import { optionFeatures, type Row } from './session';

export function BuildGameScore(settings: Settings, rows: readonly Row[]) {
  if (rows.length !== settings.pictureCount || rows.some(row => !Number.isFinite(row.seconds) || row.seconds < 0)) {
    throw new RangeError('Incomplete session');
  }
  const count = (test: (row: Row) => boolean) => rows.filter(test).length;
  const choices = rows.flatMap(row => optionFeatures.map(feature => row[feature])).filter(value => value !== null);
  const skipped = count(row => row.skipped === 1);
  const summary = {
    shown: rows.length, finished: rows.length - skipped, skipped,
    helped: count(row => row.hintLevel > 0 || row.described === 1),
    beforeYes: count(row => row.before === 1),
    afterYes: count(row => row.after === 2), afterUnsure: count(row => row.after === 1), afterNo: count(row => row.after === 0),
    optionsAnswered: choices.length,
    optionsMatched: choices.length ? choices.filter(value => value === 1).length : null,
  };
  return { config: { ...settings }, score: { schema: 'rehab-trainer.game-score/v1', gameId: 'find-the-word', summary, rounds: [...rows] } };
}
