'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useBottomSheet } from '@rehab-trainer/ui/hooks/useBottomSheet';
import { GetHubUiCopy } from '../i18n';
import { useHubLanguage } from '../i18n/HubLanguage';

export interface PracticeDialogProps {
  open: boolean;
  onClose: () => void;
  /** Runs when the window has closed and the button that opened it is gone. */
  onFocusLost: () => void;
}

/** A sheet on phones and a centred window on desktops, with the frame of the activity explanation. */
export function PracticeDialog({ children, onClose, onClosed, onFocusLost, open, title, titleId }: PracticeDialogProps & {
  children: ReactNode; title: string; titleId: string;
  /** Runs after the closing motion, when the page can scroll again. */
  onClosed?: () => void;
}) {
  const { language } = useHubLanguage();
  const copy = GetHubUiCopy(language).practiceTools;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { dialogRef, isMobile, isExpanded, toggleDetent } = useBottomSheet(open, onClose, { desktopModal: true, startExpanded: true });

  useEffect(() => {
    if (!open) return;
    const content = dialogRef.current?.querySelector('[data-bottom-sheet-content]');
    if (content) content.scrollTop = 0;
    titleRef.current?.focus({ preventScroll: true });
  }, [open, isMobile, dialogRef]);

  return (
    <dialog
      aria-labelledby={titleId}
      className="activity-source-dialog practice-dialog"
      data-bottom-sheet
      onClose={event => {
        const dialog = event.currentTarget;
        const focused = document.activeElement;
        // At this point the hidden heading can still count as focused.
        if (!dialog.open && (!focused || focused === document.body || dialog.contains(focused))) onFocusLost();
        if (!dialog.open) onClosed?.();
      }}
      ref={dialogRef}
    >
      <div className="activity-source-controls" data-bottom-sheet-drag-region>
        <button
          aria-expanded={isExpanded}
          aria-label={copy.resize}
          className="activity-source-handle"
          data-bottom-sheet-grabber
          onClick={toggleDetent}
          type="button"
        />
        <h2 id={titleId} ref={titleRef} tabIndex={-1} onKeyDown={event => {
          if (event.key !== 'Tab' || event.shiftKey) return;
          event.preventDefault();
          dialogRef.current?.querySelector<HTMLButtonElement>(
            isMobile ? '.activity-source-handle' : '.activity-source-close',
          )?.focus();
        }}>{title}</h2>
        <button aria-label={copy.close} className="activity-source-close" onClick={onClose} type="button">
          <span className="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>
      <div className="activity-source-content practice-dialog-content" data-bottom-sheet-content>
        {children}
      </div>
    </dialog>
  );
}
