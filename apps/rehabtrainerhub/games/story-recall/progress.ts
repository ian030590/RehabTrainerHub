import type { Session } from './session';
import type { dictionary } from './i18n';

/** The line at the top. */
export function ProgressLabel(session: Session, copy: typeof dictionary.zh | typeof dictionary.en) {
  const { stage, index, words } = session;
  if (stage === 'recall') return copy.firstProgress(index + 1, words.length);
  if (stage === 'check') return copy.finalProgress(index + 1, words.length);
  if (stage === 'rest') return copy.restShort;
  return copy.wordsShort(words.length);
}
