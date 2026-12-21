import type { ReactNode } from 'react';
import { useT } from './i18n/useT';
import type { Trial } from './trials';

export function Line({ angle, strokeWidth = 7 }: { angle: number; strokeWidth?: number }) {
  return <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false" data-angle={angle}>
    <line x1="26" y1="100" x2="174" y2="100" transform={`rotate(${-angle} 100 100)`}
      stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" />
  </svg>;
}

export function LineBoard({ trial, index = 0, count = 0, mode, stop, choice, onAnswer, preview = false }: {
  trial: Trial; index?: number; count?: number; mode: 'dark' | 'light'; stop?: ReactNode; choice?: number;
  onAnswer?: (index: number) => void; preview?: boolean;
}) {
  const { copy: t, lang } = useT();
  const positions = trial.angles.length === 3 ? [t.left, t.middle, t.right] : [t.left, t.right];
  const feedback = choice !== undefined;
  const correct = choice === trial.correctIndex;
  const message = correct ? t.correct : lang === 'en' ? t.incorrect + '. ' + t.answer + ': ' + positions[trial.correctIndex]
    : t.incorrect + '，' + t.answer + positions[trial.correctIndex];
  return <section className={`line-board stimulus-${mode}${preview ? ' compact' : ''}`} data-round={index + 1} aria-label={t.preview}>
    {count > 0 && <header className="trial-top">
      <p>{t.progress} <b>{index + 1}</b> / {count}</p>
      <progress aria-label={t.progress} value={index + Number(feedback)} max={count} />
      {stop}
    </header>}
    <div className="line-task" data-choices={trial.angles.length}>
      <p className="match-instruction">{t.match}</p>
      <div className="target-line"><Line angle={trial.target} strokeWidth={preview ? 6 : 7} /></div>
      <div className="candidate-lines">{trial.angles.map((angle, i) => {
        const verdict = feedback && (i === trial.correctIndex ? 'correct' : i === choice ? 'incorrect' : 'muted');
        return <button key={i} type="button" className="candidate" data-choice={i} data-verdict={verdict || undefined}
          aria-label={lang === 'en' ? positions[i] + ' line' : positions[i] + '線條'} disabled={!onAnswer || feedback}
          onClick={() => onAnswer?.(i)}>
          <Line angle={angle} strokeWidth={preview ? 6 : 7} />
          {(verdict === 'correct' || verdict === 'incorrect') &&
            <span className="verdict-icon" data-chosen={i === choice} aria-hidden="true">{verdict === 'correct' ? '✓' : '×'}</span>}
        </button>;
      })}</div>
      {!preview && <p className="key-hint">{trial.angles.length === 2 ? t.keyTwo : t.keyThree}</p>}
      <p className={feedback ? 'sr-only answer-feedback' : 'sr-only'} aria-live="polite" aria-atomic="true">{feedback ? message : ''}</p>
    </div>
  </section>;
}
