import type { ReactNode } from 'react';
import { ErrandFor, PlaceFor } from './data/day';
import { PlacePicture } from './PlacePicture';
import { useT } from './i18n/useT';
import type { Action, Session } from './session';
import type { Settings } from './settings';

/** The sun moves along the day with every place. It follows the position only and never points at an errand. */
function DayPath({ index, total }: { index: number; total: number }) {
  const at = (step: number) => {
    const share = step / (total - 1);
    return [16 + share * 268, 34 - Math.sin(share * Math.PI) * 20];
  };
  const [x, y] = at(index);
  return <svg className="day-path" viewBox="0 0 300 48" aria-hidden="true" focusable="false">
    {Array.from({ length: total }, (_, step) => <circle key={step} className={step < index ? 'day-step is-past' : 'day-step'} cx={at(step)[0]} cy={at(step)[1]} r="3.5" />)}
    <circle className="day-sun" cx={x} cy={y} r="10" />
  </svg>;
}

function PlaceCard({ place, title, part, children }: { place: string; title: string; part?: string; children?: ReactNode }) {
  return <figure className="place-card" data-part={part ?? 'morning'}>
    <PlacePicture key={place} name={place} />
    {children}
    <figcaption className="place-title">{title}</figcaption>
  </figure>;
}

export function StageView({ session, settings, onAction }: {
  session: Session; settings: Settings; onAction: (action: Action) => void;
}) {
  const { lang, copy } = useT();
  const { stage, index } = session;

  if (stage === 'ready') return <section className="stage-panel ready-panel">
    <h2 id="stage-title" tabIndex={-1}>{copy.readyTitle}</h2>
    <p>{copy.readyHelp}</p>
    <div className="stage-actions"><button type="button" className="play-button" onClick={() => onAction({ type: 'start' })}>{copy.begin}</button></div>
  </section>;

  if (stage === 'learn' || stage === 'match') {
    const errand = ErrandFor(stage === 'learn' ? session.errands[index] : session.queue[0]);
    const place = PlaceFor(errand.place);
    const last = index + 1 === session.errands.length;
    const showPair = stage === 'learn' || session.missed;
    return <div className="stage">
      <PlaceCard place={place.key} title={place[lang].title} />
      <section className="stage-panel">
        <p className="stage-step">{stage === 'learn' ? copy.learnStep(index + 1, session.errands.length) : copy.matchStep(session.queue.length)}</p>
        {stage === 'match' && session.missed && <p className="missed-note">{copy.matchMissed}</p>}
        <div className={showPair ? 'errand-note' : 'errand-question'}>
          <h2 id="stage-title" tabIndex={-1}>{showPair ? errand[lang].learn : copy.matchAsk(place[lang].title)}</h2>
        </div>
        {stage === 'learn' && <p className="stage-help">{copy.learnHelp}</p>}
        {showPair ? <div className="stage-actions">
          <button type="button" className="play-button" onClick={() => onAction({ type: 'next' })}>{stage === 'match' ? copy.matchNext : last ? copy.learnDone : copy.learnNext}</button>
          {stage === 'learn' && index > 0 && <button type="button" className="quiet-button" onClick={() => onAction({ type: 'back' })}>{copy.learnBack}</button>}
        </div> : <div className="stage-actions">
          {session.list.filter(id => session.errands.includes(id)).map(id =>
            <button type="button" key={id} className="play-button play-button-plain" onClick={() => onAction({ type: 'match', value: id })}>{ErrandFor(id)[lang].label}</button>)}
        </div>}
      </section>
    </div>;
  }

  const place = PlaceFor(session.scenes[index]);
  const words = place[lang];
  const visit = session.visits[index];
  const share = index / (session.scenes.length - 1);
  const picked = visit.picked === null ? null : ErrandFor(visit.picked)[lang].label;
  return <div className="stage">
    <PlaceCard place={place.key} title={words.title} part={share < .34 ? 'morning' : share < .67 ? 'noon' : 'evening'}>
      <DayPath index={index} total={session.scenes.length} />
    </PlaceCard>
    {stage === 'list' ? <section className="stage-panel">
      <h2 id="stage-title" tabIndex={-1}>{copy.listTitle}</h2>
      <p>{copy.listHelp}</p>
      <div className="errand-list" role="group" aria-labelledby="stage-title">
        {session.list.map(id => <button type="button" key={id} className="errand-option" aria-pressed={visit.picked === id} onClick={() => onAction({ type: 'pick', value: id })}>
          <span>{ErrandFor(id)[lang].label}</span>{visit.picked === id && <small>{copy.listPicked}</small>}
        </button>)}
      </div>
      <div className="stage-actions">
        {picked !== null && <button type="button" className="play-button play-button-plain" onClick={() => onAction({ type: 'clear' })}>{copy.listClear}</button>}
        <button type="button" className="play-button play-button-plain" onClick={() => onAction({ type: 'close' })}>{picked === null ? copy.listClose : copy.listKeep}</button>
      </div>
    </section> : stage === 'look' ? <section className="stage-panel">
      <h2 id="stage-title" tabIndex={-1}>{copy.lookTitle}</h2>
      <ul className="errand-reminder">{session.errands.map(id => <li key={id}>{ErrandFor(id)[lang].learn}</li>)}</ul>
      <div className="stage-actions"><button type="button" className="play-button" onClick={() => onAction({ type: 'close' })}>{copy.lookClose}</button></div>
    </section> : <section className="stage-panel">
      <h2 id="stage-title" tabIndex={-1}>{words.sentence}</h2>
      <fieldset className="scene-choices"><legend>{words.ask}</legend>
        {words.choices.map((choice, value) => <label className="scene-choice" key={value}>
          <input type="radio" name={`scene-${index}`} value={value} checked={visit.choice === value} onChange={() => onAction({ type: 'choose', value })} />
          <span>{choice}</span>
        </label>)}
      </fieldset>
      <div className="scene-status" role="status">
        {session.nudge && <p>{copy.chooseFirst}</p>}
        {picked !== null && <p>{copy.noted(picked)}</p>}
      </div>
      <div className="stage-actions pair-actions">
        <button type="button" id="do-errand" className="play-button play-button-plain errand-button" onClick={() => onAction({ type: 'open' })}>{copy.doErrand}</button>
        <button type="button" className="play-button" onClick={() => onAction({ type: 'next' })}>{index + 1 === session.scenes.length ? copy.finish : copy.next}</button>
      </div>
      {settings.lookAgain && <button type="button" id="look-again" className="quiet-button" onClick={() => onAction({ type: 'look' })}>{copy.look}</button>}
    </section>}
  </div>;
}
