import type { CSSProperties } from 'react';
import { Glyph } from './Glyph';
import { useT } from './i18n/useT';
import type { Settings } from './settings';
import type { Answer } from './score';
import type { Trial } from './trials';

export type Stage = 'cue' | 'options' | 'feedback';

export function TrialView({ trial, stage, answer, settings, isLast, onReveal, onAnswer, onNext }: {
  trial: Trial; stage: Stage; answer: Answer | null; settings: Settings; isLast: boolean;
  onReveal: () => void; onAnswer: (glyph: string) => void; onNext: () => void;
}) {
  const { copy } = useT();
  const style = { '--glyph': settings.glyphSize + 'px', '--gap': settings.optionGap + 'px' } as CSSProperties;
  if (stage === 'cue') return <section className="cue-stage" style={style}>
    <div className="cue-glyph"><Glyph char={trial.answer} /></div>
    <button type="button" className="stimulus-action" id="reveal" onClick={onReveal}>{copy.reveal}</button>
  </section>;
  return <section className="choice-stage" style={style}>
    <p className="choice-prompt">{copy.choose}</p>
    <div className="glyph-options">{trial.options.map(char => {
      const selected = answer?.chosen === char.codePointAt(0);
      const mark = answer ? (char === trial.answer ? 'correct' : selected ? 'incorrect' : 'other') : undefined;
      return <button type="button" key={char} data-glyph={char} data-mark={mark} aria-label={copy.option + ' ' + char}
        disabled={!!answer} onClick={() => onAnswer(char)}>
        <Glyph char={char} level={settings.level} hints={char === trial.pair.a ? trial.pair.hintA : trial.pair.hintB} />
      </button>;
    })}</div>
    {answer ? <div className="answer-feedback">
      <p role="status" className={answer.correct ? 'correct-text' : 'incorrect-text'}>{answer.correct ? copy.correct : copy.wrong(trial.answer)}</p>
      <button type="button" id="next-question" className="stimulus-action" onClick={onNext}>{isLast ? copy.results : copy.next}</button>
    </div> : <div className="feedback-space" aria-hidden="true" />}
  </section>;
}
