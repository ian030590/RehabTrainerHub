'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { GetHubUiCopy } from './i18n';
import { useHubLanguage } from './i18n/HubLanguage';
import { ClearGuestLobbyHistory } from './lobbyActivityHistory.js';

type Step = 'idle' | 'confirm' | 'done' | 'failed';

/** Shows what the guest list in this browser is used for, with a control that clears it after a question. */
export function ClearGuestHistory({ hasHistory, note }: { hasHistory: boolean; note?: string }) {
  const { language } = useHubLanguage();
  const copy = GetHubUiCopy(language).clearGuest;
  const [step, setStep] = useState<Step>('idle');
  const focusedStep = useRef<Step>('idle');
  const actionRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const questionId = useId();

  useEffect(() => {
    // A new practice, or clearing in another tab, starts over without moving focus.
    if (hasHistory ? step !== 'done' : step === 'done' || step === 'idle') return;
    focusedStep.current = 'idle';
    setStep('idle');
  }, [hasHistory, step]);

  useEffect(() => {
    if (focusedStep.current === step) return;
    focusedStep.current = step;
    (step === 'confirm' ? cancelRef : step === 'done' ? statusRef : actionRef).current?.focus();
  }, [step]);

  if (!hasHistory) {
    return step === 'done'
      ? <p className="lobby-history-note" data-focus="status" ref={statusRef} role="status" tabIndex={-1}>{copy.done}</p>
      : null;
  }
  if (step === 'confirm') {
    return (
      <div
        aria-labelledby={questionId}
        className="lobby-history-note"
        onKeyDown={event => {
          if (event.key !== 'Escape') return;
          // Inside a game window, Escape answers this question and leaves the window open.
          event.preventDefault();
          event.stopPropagation();
          setStep('idle');
        }}
        role="group"
      >
        <p id={questionId}>{copy.confirm}</p>
        <div className="lobby-history-actions">
          <button data-focus="cancel" onClick={() => setStep('idle')} ref={cancelRef} type="button">{copy.no}</button>
          <button onClick={() => setStep(ClearGuestLobbyHistory(window) ? 'done' : 'failed')} type="button">{copy.yes}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="lobby-history-note">
      {note && <p>{note}</p>}
      <button data-focus="action" onClick={() => setStep('confirm')} ref={actionRef} type="button">{copy.action}</button>
      {step === 'failed' && <p role="alert">{copy.failed}</p>}
    </div>
  );
}
