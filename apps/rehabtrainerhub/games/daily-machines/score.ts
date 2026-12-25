import type { Settings } from './settings';
import { Mastered, type Session } from './session';

export function BuildGameScore(settings: Settings, session: Session) {
  if (session.stage !== 'done') throw new RangeError('Incomplete session');
  const rounds = session.records.map((row, index) => ({ trial: index + 1, ...row }));
  const total = (key: 'errors' | 'prompts' | 'seconds') => rounds.reduce((sum, row) => sum + row[key], 0);
  const summary = { tasks: session.cards.length, steps: rounds.length, firstTry: rounds.filter(row => row.errors === 0).length,
    errors: total('errors'), prompts: total('prompts'), seconds: total('seconds'),
    mastered: Object.values(Mastered(session)).filter(Boolean).length };
  return { config: { ...settings }, score: { schema: 'rehab-trainer.game-score/v1', gameId: 'daily-machines', summary, rounds } };
}
