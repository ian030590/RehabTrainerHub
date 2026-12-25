import type { Settings } from './settings';
import type { Row } from './session';

export function BuildGameScore(settings: Settings, rows: readonly Row[]) {
  if (!rows.length) throw new RangeError('No answered questions');
  const count = (test: (row: Row) => boolean) => rows.filter(test).length;
  const ofKind = (kind: number) => ({ shown: count(row => row.kind === kind), wrong: count(row => row.kind === kind && !row.correct) });
  const [same, meaning, sound, shape] = [0, 1, 2, 3].map(ofKind);
  const summary = {
    answered: rows.length, correct: count(row => row.correct === 1),
    sameShown: same.shown, sameWrong: same.wrong, meaningShown: meaning.shown, meaningWrong: meaning.wrong,
    soundShown: sound.shown, soundWrong: sound.wrong, shapeShown: shape.shown, shapeWrong: shape.wrong,
    pictureTrials: count(row => row.picture === 1), finalDisplayMs: rows[rows.length - 1].shownMs,
  };
  const config = { groups: settings.groups, display: settings.display, mode: settings.mode };
  return { config, score: { schema: 'rehab-trainer.game-score/v1', gameId: 'hear-read', summary, rounds: [...rows] } };
}
