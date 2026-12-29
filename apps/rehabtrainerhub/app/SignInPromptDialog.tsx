'use client';

import { useRef } from 'react';
import { GetHubUiCopy } from './i18n';
import { useHubLanguage } from './i18n/HubLanguage';
import { PracticeDialog } from './progress/PracticeDialog';

/** Tells a guest, after a finished session, what an account adds. Playing never needs one. */
export function SignInPromptDialog({ open, onClose, onSignIn, onFocusLost }: {
  open: boolean; onClose: () => void; onSignIn: () => void; onFocusLost: () => void;
}) {
  const { language } = useHubLanguage();
  const copy = GetHubUiCopy(language).signInPrompt;
  const wantsSignIn = useRef(false);
  return (
    <PracticeDialog onClose={onClose} onClosed={() => {
      // Two modal windows must not overlap: the sheet restores page scrolling only when it has closed.
      if (wantsSignIn.current) onSignIn();
      wantsSignIn.current = false;
    }} onFocusLost={onFocusLost} open={open} title={copy.title} titleId="sign-in-prompt-title">
      <p className="practice-dialog-intro">{copy.body}<br />{copy.limit}</p>
      <div className="practice-dialog-actions">
        <div>
          <button className="admin-button admin-button-secondary" onClick={onClose} type="button">{copy.later}</button>
          <button className="admin-button admin-button-primary" onClick={() => { wantsSignIn.current = true; onClose(); }} type="button">{copy.action}</button>
        </div>
      </div>
    </PracticeDialog>
  );
}
