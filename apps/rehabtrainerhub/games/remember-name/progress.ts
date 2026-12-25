import type { Session } from './session';
import type { dictionary } from './i18n';

/** The line at the top. Once everyone is met, what is left is the people not yet finished. */
export function ProgressLabel(session: Session, copy: typeof dictionary.zh | typeof dictionary.en) {
  const { stage, met, people, memory } = session;
  if (stage === 'final') return copy.finalProgress(session.finalIndex + 1, session.order.length);
  if (stage === 'rest') return copy.restShort;
  if (stage === 'finalIntro') return '';
  if (met < people.length) return copy.metProgress(stage === 'study' ? met + 1 : met, people.length);
  const left = memory.filter(item => !item.done).length;
  return left ? copy.stillPractising(left) : '';
}
