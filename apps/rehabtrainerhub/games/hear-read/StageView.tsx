import { Picture } from './Picture';
import { WordFor } from './data/words';
import { useT } from './i18n/useT';
import { Shown, type Action, type Session } from './session';
import type { Settings } from './settings';

/** The word on screen: the one being studied or the one a question is about. */
export function CurrentWord(session: Session) {
  if (session.stage === 'look') return session.lookOpen ? WordFor(session.words[session.index]) : null;
  if (session.stage === 'judge' || session.stage === 'feedback') return WordFor(session.trials[session.index].word);
  return null;
}

function Glyph({ char, visible, onShow }: { char: string; visible: boolean; onShow: () => void }) {
  const { copy } = useT();
  return <div className="glyph-slot">
    {visible ? <p className="glyph" lang="zh-TW">{char}</p>
      : <><p className="glyph-hidden">{copy.hidden}</p><button type="button" className="quiet-button" onClick={onShow}>{copy.showAgain}</button></>}
  </div>;
}

export function StageView({ session, settings, visible, onAction, onReplay, onShow }: {
  session: Session; settings: Settings; visible: boolean;
  onAction: (action: Action) => void; onReplay: () => void; onShow: () => void;
}) {
  const { lang, copy } = useT();
  const { stage, mode, index } = session;
  const listening = mode === 'listen';
  const item = CurrentWord(session);
  const nameOf = (word: typeof item) => word ? (lang === 'en' ? word.en : word.char) : '';

  if (stage === 'look' && !item) return <section className="stage-panel rest-panel">
    <h2 id="stage-title" tabIndex={-1}>{copy.lookTitle}</h2>
    <p>{copy.lookIntro(session.words.length)}</p>
    <div className="stage-actions"><button type="button" className="play-button start-word" onClick={() => onAction({ type: 'show' })}>{copy.firstWord}</button></div>
  </section>;

  if (stage === 'groupEnd' || stage === 'done') {
    const rows = session.rows.filter(row => row.group === session.group + 1);
    const lastGroup = session.group + 1 >= settings.groups;
    return <section className="stage-panel rest-panel">
      <h2 id="stage-title" tabIndex={-1}>{copy.groupDone(session.group + 1)}</h2>
      <p>{copy.groupScore(rows.filter(row => row.correct).length, rows.length)}</p>
      {session.missed.length ? <div className="missed"><h3>{copy.missedTitle}</h3>
        <ul>{session.missed.map(id => <li key={id}><Picture name={WordFor(id).picture} /><strong lang="zh-TW">{WordFor(id).char}</strong></li>)}</ul></div>
        : <p>{copy.noneMissed}</p>}
      <p className="rest-note">{copy.rest}</p>
      <div className="stage-actions"><button type="button" id="next-step" className="play-button" onClick={() => onAction({ type: 'next' })}>{lastGroup ? copy.toResults : copy.nextGroup}</button></div>
    </section>;
  }
  if (!item) return null;

  if (stage === 'look') return <div className="stage">
    <figure className="word-card">
      <Picture name={item.picture} label={nameOf(item)} />
      <Glyph char={item.char} visible={visible} onShow={onShow} />
      {lang === 'en' && <figcaption>{item.en}</figcaption>}
    </figure>
    <section className="stage-panel">
      <h2 id="stage-title" tabIndex={-1}>{copy.studyTitle}</h2>
      <div className="stage-actions">
        {listening && <div className="replay-actions"><button type="button" className="play-button play-button-plain" aria-keyshortcuts="R" onClick={onReplay}>{copy.hearAgain}</button></div>}
        <button type="button" id="next-step" className="play-button" onClick={() => onAction({ type: 'next' })}>
          {index + 1 === session.words.length ? copy.toJudge : copy.nextWord}</button>
      </div>
    </section>
  </div>;

  const trial = session.trials[index];
  if (stage === 'judge') return <div className="stage">
    <figure className={listening ? 'word-card listen-card' : 'word-card'}>
      {!listening && <Picture name={item.picture} label={nameOf(item)} />}
      <Glyph char={Shown(trial)} visible={visible} onShow={onShow} />
    </figure>
    <section className="stage-panel">
      <h2 id="stage-title" tabIndex={-1}>{listening ? copy.listenQuestion : copy.pictureQuestion}</h2>
      {listening && <div className="replay-actions"><button type="button" className="play-button play-button-plain" aria-keyshortcuts="R" onClick={onReplay}>
        <svg className="speaker" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h3l5-4v14l-5-4H4z" /><path className="wave" d="M16 8q3 4 0 8M19 5q6 7 0 14" /></svg>{copy.hearAgain}</button></div>}
      <div className="stage-actions pair-actions answer-actions">
        <button type="button" className="play-button answer" aria-keyshortcuts="F" onClick={() => onAction({ type: 'answer', value: 1 })}>{listening ? copy.same : copy.yes}</button>
        <button type="button" className="play-button answer" aria-keyshortcuts="J" onClick={() => onAction({ type: 'answer', value: 0 })}>{listening ? copy.different : copy.no}</button>
      </div>
      <p className="key-help">{listening ? copy.keys : copy.pictureKeys}</p>
    </section>
  </div>;

  const row = session.rows[session.rows.length - 1];
  const last = index + 1 === session.trials.length;
  return <div className="stage">
    <figure className="word-card">
      <Picture name={item.picture} label={nameOf(item)} />
      <div className="glyph-slot"><p className="glyph" lang="zh-TW">{item.char}</p></div>
      {lang === 'en' && <figcaption>{item.en}</figcaption>}
    </figure>
    <section className="stage-panel">
      <div className="verdict" data-correct={row.correct === 1}>
        <svg className="verdict-mark" viewBox="0 0 24 24" aria-hidden="true">{row.correct ? <path d="M5 13l5 5 9-11" /> : <path d="M6 6l12 12M18 6L6 18" />}</svg>
        <h2 id="stage-title" tabIndex={-1}>{row.correct ? copy.right : copy.wrong}</h2>
      </div>
      <p>{copy.answerWas(item.char, listening)}</p>
      {trial.kind > 0 && <p>{copy.shownWas(Shown(trial))}</p>}
      <div className="stage-actions">
        {listening && <div className="replay-actions"><button type="button" className="play-button play-button-plain" aria-keyshortcuts="R" onClick={onReplay}>{copy.hearAgain}</button></div>}
        <button type="button" id="next-step" className="play-button" onClick={() => onAction({ type: 'next' })}>{last ? copy.nextSummary : copy.next}</button>
      </div>
    </section>
  </div>;
}
