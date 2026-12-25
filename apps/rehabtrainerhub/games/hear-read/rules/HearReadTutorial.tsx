import { useEffect, useRef, type ReactNode } from 'react';
import { useT } from '../i18n/useT';
import { StartTour } from '../runtime/tour';
import { GetTutorialSteps } from './tutorialSteps';

// A modal dialog would otherwise focus its first button, which is Back.
export function FocusStart(dialog: ParentNode | null) {
  (dialog?.querySelector<HTMLElement>('#start:not(:disabled)') ?? dialog?.querySelector<HTMLElement>('[data-sound-focus]'))?.focus();
}

export function HearReadTutorial({ ready, title, mode, summaryItems, children, canStart, onStep, onContinue, onStart, onBack }: {
  ready: boolean; mode: 'listen' | 'picture'; title: string; children?: ReactNode; canStart: boolean; summaryItems: { label: string; value: string }[];
  onStep: (index: number) => void; onContinue: () => void; onStart: () => void; onBack: () => void;
}) {
  const { lang, copy } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ready) {
      dialog.current?.showModal();
      FocusStart(dialog.current);
      return;
    }
    return StartTour(GetTutorialSteps(lang, mode), { lang, onBack, onStep, onEvent: event => {
      if (event === 'tour_skip' || event === 'tour_done') onContinue();
    } });
  }, [lang, mode, ready, onContinue, onBack, onStep]);

  // Hearing the test word, or switching to pictures, enables Start and moves focus to it.
  useEffect(() => {
    if (ready && canStart) FocusStart(dialog.current);
  }, [ready, canStart]);

  return ready ? <dialog ref={dialog} className="game-settings-dialog" aria-labelledby="confirm-title" onCancel={event => event.preventDefault()}>
    <section className="training-config training-confirmation">
      <header className="training-config-header"><h2 id="confirm-title">{title}</h2></header>
      <div className="training-config-body"><section className="training-setting">
        <h3>{lang === 'en' ? 'Confirm settings' : '確認設定'}</h3>
        <div className="training-config-summary">{summaryItems.map(item =>
          <p className="training-config-summary-item" key={item.label}><strong>{item.label}{lang === 'en' ? ': ' : '：'}</strong>{item.value}</p>)}</div>
      </section>{children}</div>
      <footer className="config-actions"><div className="training-config-navigation-buttons">
        <button className="btn btn-ghost" type="button" onClick={onBack}>{copy.backSettings}</button>
        <button className="btn btn-primary" type="button" id="start" disabled={!canStart} onClick={onStart}>{copy.start}</button>
      </div></footer>
    </section>
  </dialog> : null;
}
