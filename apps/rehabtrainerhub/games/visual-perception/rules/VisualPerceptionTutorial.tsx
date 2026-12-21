import { useEffect, useRef } from 'react';
import { useT } from '../i18n/useT';
import { StartTour } from '../runtime/tour';
import { GetTutorialSteps } from './tutorialSteps';

export function VisualPerceptionTutorial({ title, ready, summaryItems, onStart, onContinue, onBack }: {
  title: string; ready: boolean; summaryItems: { label: string; value: string }[];
  onStart: () => void; onContinue: () => void; onBack: () => void;
}) {
  const { lang, copy } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ready) {
      dialog.current?.showModal();
      dialog.current?.querySelector('button')?.focus();
      return;
    }
    return StartTour(GetTutorialSteps(lang), {
      lang, onBack, onEvent: event => { if (event === 'tour_done' || event === 'tour_skip') onContinue(); },
    });
  }, [ready, lang, onContinue, onBack]);
  if (!ready) return null;
  return <dialog ref={dialog} className="training-panel" aria-labelledby="confirmation-title">
    <div className="training-config training-confirmation">
      <header className="training-config-header"><h2 id="confirmation-title">{title}</h2></header>
      <div className="training-config-body">
        <section className="training-setting"><h3>{lang === 'en' ? 'Confirm settings' : '確認設定'}</h3>
          <div className="training-config-summary">
            {summaryItems.map(item => <p className="training-config-summary-item" key={item.label}><strong>{item.label}：</strong>{item.value}</p>)}
          </div>
        </section>
      </div>
      <footer className="config-actions"><div className="training-config-navigation-buttons">
        <button type="button" className="btn btn-primary" id="start" onClick={onStart}>{copy.start}</button>
        <button type="button" className="btn btn-ghost" onClick={onBack}>{copy.backSettings}</button>
      </div></footer>
    </div>
  </dialog>;
}
