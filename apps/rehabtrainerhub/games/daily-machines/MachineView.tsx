import { useState } from 'react';
import { useT } from './i18n/useT';
import { dayTimes } from './data/tasks';
import { Money, SheetLines, StepWords, TaskTitle, timeNames } from './data/words';
import { HelpLevel, Mastered, type Action, type Session } from './session';
import type { Settings } from './settings';
import { MachinePicture } from './MachinePicture';

export function MachineView({ session, settings, onAction, onHear }: {
  session: Session; settings: Settings; onAction: (type: Action['type'], value?: string) => void; onHear?: () => void;
}) {
  const { lang, copy } = useT();
  const [opened, setOpened] = useState(false);
  const card = session.cards[session.card];
  const step = card.steps[session.step];
  const level = HelpLevel(session.errors);
  const words = StepWords(card, step, lang);
  const showSheet = session.stage === 'sheet' || (session.stage === 'step' && (settings.keepSheet || opened));
  const marked = level === 4;
  const sheet = <dl className="task-sheet">{SheetLines(card, lang).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
  const chosen = session.entry ? session.entry.split(',') : [];

  return <div className={`stage stage-${session.stage}`}>
    <div className="machine">
      <header className="machine-name"><MachinePicture task={card.task} /><div><p className="machine-title">{TaskTitle(card.task, lang)}</p><p className="practice-note">{copy.practiceOnly}</p></div></header>
      {showSheet && <section className="sheet-card" aria-label={copy.sheet}><p className="sheet-title">{copy.sheet}</p>{sheet}</section>}
      {session.stage === 'step' && !settings.keepSheet && <button type="button" className="quiet-button" aria-expanded={opened} onClick={() => setOpened(!opened)}>{opened ? copy.hideSheet : copy.showSheet}</button>}
    </div>
    <div className="stage-panel">
      {session.stage === 'sheet' && <>
        <h2 id="stage-title" tabIndex={-1}>{copy.readyTitle}</h2><p>{copy.sheetHelp}</p>
        <div className="stage-actions"><button type="button" className="play-button" onClick={() => { setOpened(false); onAction('next'); }}>{copy.beginTask}</button></div>
      </>}
      {session.stage === 'cardDone' && <>
        <h2 id="stage-title" tabIndex={-1}>{copy.taskDone}</h2>
        <p>{Mastered(session)[card.task] ? copy.taskLearned : copy.taskAgain}</p>
        <div className="stage-actions"><button type="button" className="play-button" onClick={() => onAction('next')}>{session.card + 1 < session.cards.length ? copy.nextTask : copy.seeResults}</button></div>
      </>}
      {session.stage === 'step' && <>
        <p className="step-count">{copy.stepOf(session.step + 1, card.steps.length)}</p>
        <h2 id="stage-title" tabIndex={-1}>{words.ask}</h2>
        {onHear && <button type="button" className="quiet-button hear-button" onClick={onHear}>{copy.hear}</button>}
        <div role="status" className="help-region">{level > 0 && <div className="feedback">
          <p>{[words.repeat, words.hint, words.tell, words.tell][level - 1]}</p>{marked && <p>{words.show}</p>}</div>}</div>
        {step.kind === 'choose' && <div className="option-list">{step.options.map(value =>
          <button type="button" key={value} className={`option${marked && value === step.answer ? ' is-target' : ''}`} onClick={() => onAction('choose', value)}>
            {card.task === 'ticket' && step.id === 'change' ? Money(Number(value), lang) : words.option(value)}</button>)}</div>}
        {step.kind === 'keys' && <div className="keypad" role="group" aria-label={TaskTitle(card.task, lang)}>
          {step.answer.length > 1 && <p className="key-entry" aria-live="polite"><span>{copy.entered}</span> {Array.from(step.answer, (_, index) => session.entry[index] ?? '＿').join(' ')}</p>}
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map(digit =>
            <button type="button" key={digit} className={`key key-${digit}${marked && step.answer[session.entry.length] === digit ? ' is-target' : ''}`} onClick={() => onAction('key', digit)}>{digit}</button>)}
          {step.answer.length > 1 && <button type="button" className="key key-erase" disabled={!session.entry} onClick={() => onAction('erase')}>{copy.erase}</button>}
        </div>}
        {step.kind === 'slots' && <>
          <div className="slot-row" role="group" aria-label={copy.pillBox}>{dayTimes.map((time, index) => {
            const on = chosen.includes(String(index));
            const target = marked && step.answer.split(',').includes(String(index));
            return <button type="button" key={time} className={`slot${target ? ' is-target' : ''}`} aria-pressed={on} onClick={() => onAction('toggle', String(index))}>
              <span>{timeNames[lang][index]}</span><span className="slot-pill" aria-hidden="true">{on ? '●' : ''}</span></button>;
          })}</div>
          <div className="stage-actions"><button type="button" className="play-button" disabled={!chosen.length} onClick={() => onAction('submit')}>{copy.done}</button></div>
        </>}
      </>}
    </div>
  </div>;
}
