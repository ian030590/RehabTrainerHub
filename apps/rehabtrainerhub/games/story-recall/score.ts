import type { Settings } from './settings';
import type { Session } from './session';

export function BuildGameScore(settings: Settings, session: Session) {
  const { rows } = session;
  if (!rows.length) throw new RangeError('No answered words');
  const grid = session.answer === 'grid';
  const story = session.way === 'story';
  const got = (phase: number, hints?: number) => rows.filter(row => row.phase === phase && row.recalled === 1 && (hints === undefined || row.hints === hints)).length;
  const summary = {
    words: session.words.length, selfReport: Number(!grid), ownStory: Number(!story),
    firstFree: grid ? got(1) : got(1, 0), firstSentence: !grid && story ? got(1, 1) : null, firstCategory: grid ? null : got(1, 2),
    firstWrong: session.wrong[0] ?? null, finalRecalled: got(2), finalWrong: session.wrong[1] ?? null,
    restSkipped: Number(session.restSkipped), fillers: session.fillers,
  };
  const config = { words: settings.words, way: settings.way, answer: settings.answer, rest: settings.rest, text: settings.text };
  return { config, score: { schema: 'rehab-trainer.game-score/v1', gameId: 'story-recall', summary, rounds: rows.map(row => ({ ...row })) } };
}
