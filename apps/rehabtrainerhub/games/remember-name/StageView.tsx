import { Face } from './Face';
import { NameOf } from './names';
import { useT } from './i18n/useT';
import type { Action, Session } from './session';

export function StageView({ session, onAction }: { session: Session; onAction: (action: Action) => void }) {
  const { lang, copy } = useT();
  const { stage, mode, current, revealed, met, people } = session;
  const person = people[current];
  const Button = (label: string, action: Action, plain = false, keys?: string, id?: string) =>
    <button type="button" id={id} className={plain ? 'play-button play-button-plain' : 'play-button'} aria-keyshortcuts={keys} onClick={() => onAction(action)}>{label}</button>;

  if (stage === 'filler' || stage === 'rest') return <section className="stage-panel rest-panel">
    <h2 id="stage-title" tabIndex={-1}>{stage === 'rest' ? copy.restTitle : copy.fillerTitle}</h2>
    <p>{stage === 'rest' ? copy.restNote : copy.fillerNote}</p>
    {stage === 'rest' && <p className="ask-line">{copy.fillerTitle}</p>}
    <p className="number">{session.number}</p>
    <div className="stage-actions pair-actions">
      {Button(copy.odd, { type: 'filler', value: 1 }, true, '1')}
      {Button(copy.even, { type: 'filler', value: 0 }, true, '2')}
    </div>
    {stage === 'rest' && <>{session.restOver && <p role="status">{copy.restOver}</p>}
      <button type="button" className="quiet-button" onClick={() => onAction({ type: 'skipRest' })}>{copy.skipRest}</button></>}
  </section>;

  if (stage === 'finalIntro') return <section className="stage-panel rest-panel final-panel">
    <h2 id="stage-title" tabIndex={-1}>{copy.finalTitle}</h2>
    <p>{mode === 'self' ? copy.finalIntroSelf(met) : copy.finalIntroChoice(met)}</p>
    <div className="stage-actions">
      {Button(copy.finalStart, { type: 'next' }, false, 'Space', 'next-step')}
      {session.stopped && Button(copy.finalBack, { type: 'back' }, true)}
    </div>
  </section>;
  if (stage === 'done' || !person) return null;

  const name = NameOf(lang, person.name);
  const card = (named: boolean) => <figure className="face-card">
    <Face id={person.face} />
    {named && <figcaption className="person-name">{name}</figcaption>}
  </figure>;

  if (stage === 'study') return <div className="stage">
    {card(true)}
    <section className="stage-panel">
      <h2 id="stage-title" tabIndex={-1}>{copy.studyTitle}</h2>
      <p>{copy.studyHelp}</p>
      <div className="stage-actions">{Button(copy.remember, { type: 'next' }, false, 'Space', 'next-step')}</div>
    </section>
  </div>;

  if (stage === 'feedback') {
    const right = session.rows.at(-1)!.recalled === 1;
    return <div className="stage">
      {card(true)}
      <section className="stage-panel feedback-panel">
        <h2 id="stage-title" tabIndex={-1}>{right ? copy.right : `${copy.notYet}${lang === 'en' ? ' ' : ''}${name}`}</h2>
        {!right && <p>{copy.soon}</p>}
        <div className="stage-actions">{Button(copy.next, { type: 'next' }, false, 'Space', 'next-step')}</div>
      </section>
    </div>;
  }

  return <div className="stage">
    {card(revealed)}
    <section className="stage-panel">
      <h2 id="stage-title" tabIndex={-1}>{revealed ? copy.judgeTitle : copy.askTitle}</h2>
      {mode === 'choice' ? <>
        <p>{copy.askChoiceHelp}</p>
        <div className="stage-actions pair-actions choice-actions">
          {session.choices.map((choice, index) => <button type="button" className="play-button answer" key={choice}
            aria-keyshortcuts={String(index + 1)} onClick={() => onAction({ type: 'pick', value: choice })}>{NameOf(lang, choice)}</button>)}
          <button type="button" className="quiet-button unsure" onClick={() => onAction({ type: 'pick', value: -1 })}>{copy.dontKnow}</button>
        </div>
      </> : revealed ? <div className="stage-actions pair-actions judge-actions">
        {Button(copy.got, { type: 'judge', value: 1 }, true, '1')}
        {Button(copy.missed, { type: 'judge', value: 0 }, true, '2')}
      </div> : <>
        <p>{copy.askSelfHelp}</p>
        <div className="stage-actions reveal-actions">{Button(copy.reveal, { type: 'reveal' }, false, 'Space', 'next-step')}</div>
      </>}
    </section>
  </div>;
}
