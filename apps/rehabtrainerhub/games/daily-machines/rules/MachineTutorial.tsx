import { useEffect, useRef } from 'react';
import { useT } from '../i18n/useT';
import { StartTour } from '../runtime/tour';
import { GetTutorialSteps } from './tutorialSteps';

export function MachineTutorial({ ready, title, summaryItems, onStep, onContinue, onStart, onBack }: {
  ready: boolean; title: string; summaryItems: { label: string; value: string }[];
  onStep: (index: number) => void; onContinue: () => void; onStart: () => void; onBack: () => void;
}) {
  const { lang, copy } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ready) {
      dialog.current?.showModal();
      // React's autoFocus writes no attribute, so showModal would pick the first button, Back.
      dialog.current?.querySelector<HTMLButtonElement>('#start')?.focus();
      return;
    }
    return StartTour(GetTutorialSteps(lang), { lang, onBack, onStep, onEvent: event => {
      if (event === 'tour_skip' || event === 'tour_done') onContinue();
    } });
  }, [lang, ready, onContinue, onBack, onStep]);

  return ready ? <dialog ref={dialog} className="game-settings-dialog" aria-labelledby="confirm-title" onCancel={event => event.preventDefault()}>
    <section className="training-config training-confirmation">
      <header className="training-config-header"><h2 id="confirm-title">{title}</h2></header>
      <div className="training-config-body"><section className="training-setting">
        <h3>{lang === 'en' ? 'Confirm settings' : '確認設定'}</h3>
        <div className="training-config-summary">{summaryItems.map(item =>
          <p className="training-config-summary-item" key={item.label}><strong>{item.label}{lang === 'en' ? ': ' : '：'}</strong>{item.value}</p>)}</div>
      </section></div>
      <footer className="config-actions"><div className="training-config-navigation-buttons">
        <button className="btn btn-ghost" type="button" onClick={onBack}>{copy.backSettings}</button>
        <button className="btn btn-primary" type="button" id="start" onClick={onStart}>{copy.start}</button>
      </div></footer>
    </section>
  </dialog> : null;
}
