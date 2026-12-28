'use client';

import { useEffect, useRef, useState } from 'react';
import { GetHubUiCopy } from './i18n';
import { useHubLanguage } from './i18n/HubLanguage';
import type { FeedbackAnswer } from './playEvents.js';

/** Two optional questions between a result and the lobby. Games can stay fullscreen until they close, so it waits for that. */
export function PlayFeedback({ onAnswer, onDone }: { onAnswer: (answer: FeedbackAnswer) => void; onDone: () => void }) {
  const { language } = useHubLanguage();
  const copy = GetHubUiCopy(language).playFeedback;
  const [isSecond, setIsSecond] = useState(false);
  const questionRef = useRef<HTMLHeadingElement>(null);

  // The game or the pressed button is gone, so focus moves to the question.
  useEffect(() => { questionRef.current?.focus(); }, [isSecond]);

  const rate = (difficulty: 'easy' | 'right' | 'hard') => { onAnswer({ difficulty }); setIsSecond(true); };
  const finish = (playAgain: 'yes' | 'no') => { onAnswer({ playAgain }); onDone(); };
  return (
    // The second press of a double tap would answer the question that just appeared.
    <section className="play-feedback" aria-labelledby="play-feedback-question"
      onClickCapture={event => { if (event.detail > 1) event.stopPropagation(); }}>
      <h2 id="play-feedback-question" ref={questionRef} tabIndex={-1}>{isSecond ? copy.playAgain : copy.difficulty}</h2>
      <div>
        {isSecond ? <>
          <button className="admin-button admin-button-secondary" type="button" onClick={() => finish('yes')}>{copy.yes}</button>
          <button className="admin-button admin-button-secondary" type="button" onClick={() => finish('no')}>{copy.no}</button>
        </> : <>
          <button className="admin-button admin-button-secondary" type="button" onClick={() => rate('easy')}>{copy.easy}</button>
          <button className="admin-button admin-button-secondary" type="button" onClick={() => rate('right')}>{copy.right}</button>
          <button className="admin-button admin-button-secondary" type="button" onClick={() => rate('hard')}>{copy.hard}</button>
        </>}
      </div>
      <button className="play-feedback-skip" type="button" onClick={onDone}>{copy.skip}</button>
    </section>
  );
}
