import type { Settings } from './settings';
import { PlaceOf, Rows, type Session } from './session';

export function BuildGameScore(settings: Settings, session: Session) {
  if (session.stage !== 'done' || session.errands.length !== settings.errandCount || session.visits.length !== settings.sceneCount) {
    throw new RangeError('Incomplete session');
  }
  const rounds = Rows(session);
  const errandPlaces = session.errands.map(PlaceOf);
  const others = session.visits.filter(visit => !errandPlaces.includes(visit.place));
  const count = (outcome: number) => rounds.filter(row => row.outcome === outcome).length;
  const summary = {
    errands: rounds.length, rightPlace: count(3), earlyOrLate: count(2), swapped: count(1), missed: count(0),
    scenes: session.visits.length, otherScenes: others.length,
    otherOpened: others.reduce((sum, visit) => sum + visit.opened, 0),
    otherPicks: others.filter(visit => visit.picked !== null).length,
    looked: session.visits.reduce((sum, visit) => sum + visit.looked, 0),
    relearned: session.relearned,
  };
  return { config: { ...settings }, score: { schema: 'rehab-trainer.game-score/v1', gameId: 'errands-along-the-way', summary, rounds } };
}
