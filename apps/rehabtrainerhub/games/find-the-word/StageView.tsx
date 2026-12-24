import { Picture } from './Picture';
import { demoObject, objects, type PictureObject } from './data/objects';
import { useT } from './i18n/useT';
import { FeaturesFor, HighestHint, OptionsOpen, type Action, type Session } from './session';
import type { Settings } from './settings';

export function ObjectFor(card: number): PictureObject {
  return card === demoObject.id ? demoObject : objects.find(item => item.id === card)!;
}

export function StageView({ session, settings, onAction }: {
  session: Session; settings: Settings; onAction: (action: Action) => void;
}) {
  const { lang, copy } = useT();
  const { stage, draft, hint, choice } = session;
  const trial = session.trials[session.index];
  const item = ObjectFor(trial.id);
  const words = item[lang];
  const last = session.index + 1 === session.trials.length;

  if (stage === 'rest') return <section className="stage-panel rest-panel">
    <h2 id="stage-title" tabIndex={-1}>{copy.restTitle(session.index + 1)}</h2>
    <p>{copy.restHelp}</p>
    <div className="stage-actions"><button type="button" className="play-button" onClick={() => onAction({ type: 'next' })}>{copy.next}</button></div>
  </section>;

  const revealed = stage === 'check' || stage === 'sentence' || stage === 'done';
  const features = FeaturesFor(settings.featureCount);
  const feature = features[session.feature];
  const optionsOpen = stage === 'feature' && OptionsOpen(feature, hint, settings);
  const highestHint = HighestHint(feature, settings);
  const optionCopy = feature === 'mine' ? null : words[feature];
  const matchFirst = feature === 'mine' || trial.matchFirst[feature];

  return <div className="stage">
    <figure className="word-card">
      <Picture name={item.key} label={revealed ? words.names[0] : copy.pictureLabel} />
      <figcaption className="name-strip" data-open={revealed || undefined}>
        {revealed ? <>
          <strong>{words.names[0]}</strong>
          {words.names.length > 1 && <span>{copy.alias(words.names.slice(1).join(lang === 'en' ? ', ' : '、'))}</span>}
        </> : <span className="name-cover">{copy.nameHidden}</span>}
      </figcaption>
    </figure>
    <section className="stage-panel">
      {stage === 'first' && <>
        <h2 id="stage-title" tabIndex={-1}>{copy.firstTitle}</h2>
        <p>{copy.firstHelp}</p>
        <div className="stage-actions pair-actions">
          <button type="button" className="play-button" onClick={() => onAction({ type: 'first', value: 1 })}>{copy.thought}</button>
          <button type="button" className="play-button play-button-plain" onClick={() => onAction({ type: 'first', value: 0 })}>{copy.notYet}</button>
        </div>
      </>}
      {stage === 'feature' && <>
        <p className="feature-step">{copy.featureStep(session.feature + 1, features.length)}</p>
        <h2 id="stage-title" tabIndex={-1}>{copy.questions[feature]}</h2>
        <p>{feature === 'mine' ? copy.mineAsk : copy.featureAsk}</p>
        <div className="hint-space" role="status">
          {hint > 0 && <p className="hint-text">{optionCopy?.hint ?? words.mine}</p>}
        </div>
        {optionsOpen && optionCopy && <div className="options" role="group" aria-labelledby="options-title">
          <p id="options-title">{copy.optionsTitle}</p>
          {[matchFirst, !matchFirst].map(isMatch => {
            const chosen = choice === Number(isMatch);
            return <button type="button" key={String(isMatch)} data-option="" className="option"
              data-mark={choice === null ? undefined : isMatch ? 'match' : chosen ? 'chosen' : 'other'}
              disabled={choice !== null} onClick={() => onAction({ type: 'choose', value: Number(isMatch) })}>
              <span>{isMatch ? optionCopy.match : optionCopy.other}</span>
              {choice !== null && (isMatch || chosen) && <small>{[isMatch && copy.matchTag, chosen && copy.chosenTag].filter(Boolean).join(lang === 'en' ? ', ' : '，')}</small>}
            </button>;
          })}
        </div>}
        <div role="status">{choice !== null && optionCopy && <p className="explanation">{(choice === 1 ? copy.matched : copy.notMatched) + (lang === 'en' ? ' ' : '') + optionCopy.why}</p>}</div>
        <div className="stage-actions">
          {hint < highestHint && choice === null && <button type="button" className="play-button play-button-plain hint-button" onClick={() => onAction({ type: 'hint' })}>
            {hint === 0 ? copy.hint : copy.moreHint}</button>}
          <button type="button" id="next-step" className="play-button" onClick={() => onAction({ type: 'next' })}>
            {session.feature + 1 === features.length ? copy.toSecond : copy.nextFeature}</button>
        </div>
      </>}
      {stage === 'second' && <>
        <h2 id="stage-title" tabIndex={-1}>{copy.secondTitle}</h2>
        <p>{copy.secondHelp}</p>
        <div className="stage-actions"><button type="button" className="play-button" onClick={() => onAction({ type: 'reveal' })}>{copy.reveal}</button></div>
      </>}
      {(stage === 'check' || stage === 'done') && <>
        <h2 id="stage-title" tabIndex={-1}>{copy.checkTitle}</h2>
        <p>{copy.checkHelp}</p>
        <div className="stage-actions check-actions">
          {([[2, copy.yes], [1, copy.unsure], [0, copy.no]] as const).map(([value, label]) =>
            <button type="button" key={value} className="play-button play-button-plain" onClick={() => onAction({ type: 'check', value })}>{label}</button>)}
        </div>
      </>}
      {stage === 'sentence' && <>
        <h2 id="stage-title" tabIndex={-1}>{copy.sentenceTitle(words.names[0])}</h2>
        <p>{copy.sentenceAsk}</p>
        <details className="example-sentence" key={trial.id}><summary>{copy.example}</summary><p>{words.sentence}</p></details>
        <div className="stage-actions"><button type="button" className="play-button" onClick={() => onAction({ type: 'next' })}>{last ? copy.toResults : copy.next}</button></div>
      </>}
      {!revealed && <div className="quiet-actions">
        {draft.described === 1 ? <p role="status">{words.describe}</p>
          : <button type="button" className="quiet-button" onClick={() => onAction({ type: 'describe' })}>{copy.describe}</button>}
        <button type="button" className="quiet-button" onClick={() => onAction({ type: 'skip' })}>{copy.skip}</button>
      </div>}
    </section>
  </div>;
}
