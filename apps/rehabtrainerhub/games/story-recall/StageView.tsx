import { useState, type KeyboardEvent } from 'react';
import { useT } from './i18n/useT';
import type { Sentence, Word } from './data/stories';
import type { Action, Session } from './session';

/** A sentence cut at its two words, so each can be marked or blanked. */
function Cut(sentence: Sentence, mark: (word: Word) => React.ReactNode) {
  const found = sentence.words.map(word => ({ word, at: sentence.text.indexOf(word.text) })).sort((a, b) => a.at - b.at);
  let from = 0;
  return <>{found.map(({ word, at }) => {
    const before = sentence.text.slice(from, at);
    from = at + word.text.length;
    return <span key={word.text}>{before}{mark(word)}</span>;
  })}{sentence.text.slice(from)}</>;
}

// Arrow keys move between the tiles of the grid; space and Enter already press a button.
function MoveInGrid(event: KeyboardEvent<HTMLDivElement>) {
  const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
  if (!step) return;
  const tiles = [...event.currentTarget.querySelectorAll('button')];
  const next = tiles[tiles.indexOf(event.target as HTMLButtonElement) + step];
  if (next) { event.preventDefault(); next.focus(); }
}

export function StageView({ session, onAction }: { session: Session; onAction: (action: Action) => void }) {
  const { copy } = useT();
  const [picture, setPicture] = useState<Word | null>(null);
  const [opening, setOpening] = useState(false);
  const { stage, way, words, index, hints, revealed, picked } = session;
  const story = way === 'story';
  const Button = (label: string, action: Action, plain = false, keys?: string, id?: string) =>
    <button type="button" id={id} className={plain ? 'play-button play-button-plain' : 'play-button'} aria-keyshortcuts={keys} onClick={() => onAction(action)}>{label}</button>;
  const Title = (text: string) => <h2 id="stage-title" tabIndex={-1}>{text}</h2>;

  if (stage === 'study') return <section className="stage-panel study-panel">
    {Title(story ? copy.studyStory : copy.studyOwn)}
    <p>{story ? copy.studyStoryHelp : copy.studyOwnHelp}</p>
    {story ? <div className="story-card">
      {session.sentences.map(sentence => <p key={sentence.text}>{Cut(sentence, word => <strong className="target">{word.text}</strong>)}</p>)}
    </div> : <ol className="story-card word-cards">{words.map(word => <li key={word.text}><strong className="target">{word.text}</strong></li>)}</ol>}
    <p className="picture-help">{copy.pictureHelp}</p>
    <div className="chips">{words.map(word => <button type="button" className="chip" key={word.text} aria-pressed={picture?.text === word.text}
      onClick={() => setPicture(picture?.text === word.text ? null : word)}>{word.text}</button>)}</div>
    <p className="picture-line" role="status">{picture?.picture}</p>
    {!story && (opening ? <p className="opening">{session.opening}</p>
      : <button type="button" className="quiet-button" onClick={() => setOpening(true)}>{copy.showOpening}</button>)}
    <div className="stage-actions study-actions">{Button(copy.remember, { type: 'next' }, false, 'Space', 'next-step')}</div>
  </section>;

  if (stage === 'rest') return <section className="stage-panel rest-panel">
    {Title(copy.restTitle)}
    <p>{copy.restNote}</p>
    <p className="number">{session.number}</p>
    <div className="stage-actions pair-actions">
      {Button(copy.odd, { type: 'filler', value: 1 }, true, '1')}
      {Button(copy.even, { type: 'filler', value: 0 }, true, '2')}
    </div>
    {session.restOver && <p role="status">{copy.restOver}</p>}
    <button type="button" className="quiet-button" onClick={() => onAction({ type: 'skipRest' })}>{copy.skipRest}</button>
  </section>;

  if (stage === 'finalIntro') return <section className="stage-panel rest-panel final-panel">
    {Title(copy.finalTitle)}
    <p>{session.answer === 'self' ? copy.finalSelf : copy.finalGrid}</p>
    <div className="stage-actions">{Button(session.answer === 'self' ? copy.reveal : copy.finalStartGrid, { type: 'next' }, false, 'Space', 'next-step')}</div>
  </section>;

  if (stage === 'pick') return <section className="stage-panel pick-panel">
    {Title(story ? copy.pickStory : copy.pickOwn)}
    <div className="word-grid" onKeyDown={MoveInGrid}>{session.grid.map((word, at) => <button type="button" className="tile" key={word}
      aria-pressed={picked.includes(at)} onClick={() => onAction({ type: 'toggle', value: at })}>
      <span aria-hidden="true" className="tick">{picked.includes(at) ? '✓' : ''}</span>{word}</button>)}</div>
    <div className="stage-actions pick-actions"><p>{copy.pickCount(picked.length)}</p>{Button(copy.submit, { type: 'submit' }, false, undefined, 'next-step')}</div>
  </section>;

  if (stage === 'done') return null;
  const word = words[index];
  const sentence = session.sentences[Math.floor(index / 2)];
  return <section className="stage-panel recall-panel">
    {Title(revealed ? copy.judgeTitle(index + 1) : copy.recallTitle(index + 1))}
    {revealed ? <>
      <p className="answer-word">{word.text}</p>
      <p>{stage === 'check' ? copy.checkHelp : copy.judgeHelp}</p>
      <div className="stage-actions pair-actions judge-actions">
        {Button(copy.got, { type: 'judge', value: 1 }, true, '1')}
        {Button(copy.missed, { type: 'judge', value: 0 }, true, '2')}
      </div>
    </> : <>
      <p>{story ? copy.recallStory : copy.recallOwn}</p>
      {story && hints >= 1 && <div className="hint-card"><p className="hint-label">{copy.sentenceHint}</p>
        <p>{Cut(sentence, item => <span className={item.text === word.text ? 'blank asked' : 'blank'}>{item.text === word.text ? copy.blankAsked : copy.blankOther}</span>)}</p></div>}
      {hints === 2 && <p className="hint-card">{copy.categoryHint(word.category)}</p>}
      <div className="stage-actions recall-actions">
        {Button(copy.reveal, { type: 'reveal' }, false, 'Space', 'next-step')}
        {hints < 2 && Button(hints ? copy.hintMore : copy.hint, { type: 'hint' }, true)}
      </div>
    </>}
  </section>;
}
