import type { Settings } from './settings';
import type { Session } from './session';

export function BuildGameScore(settings: Settings, session: Session) {
  const { rows } = session;
  if (!rows.length) throw new RangeError('No answered questions');
  const ofPhase = (phase: number) => rows.filter(row => row.phase === phase);
  const recalled = (phase: number) => ofPhase(phase).filter(row => row.recalled === 1).length;
  const summary = {
    people: session.people.length, met: session.met, selfReport: Number(settings.mode === 'self'),
    spacedAsked: ofPhase(2).length, spacedRecalled: recalled(2), finalAsked: ofPhase(3).length, finalRecalled: recalled(3),
    restSkipped: Number(session.restSkipped), stoppedEarly: Number(session.stopped !== null), fillers: session.fillers,
  };
  const config = { people: settings.people, mode: settings.mode, rest: settings.rest, text: settings.text };
  return { config, score: { schema: 'rehab-trainer.game-score/v1', gameId: 'remember-name', summary, rounds: [...rows] } };
}
