import { useEffect, useRef } from 'react';
import { useT } from '../i18n/useT';
import { StartTour } from '../runtime/tour';
import { GetTutorialSteps } from './tutorialSteps';

export function LineOrientationTutorial({ ready, settings, summaryItems, onContinue, onBack, onStart, error }: {
  ready: boolean; settings: { choiceCount: number }; summaryItems: { label: string; value: string }[];
  onContinue: () => void; onBack: () => void; onStart: () => void; error?: boolean;
}) {
  const { lang, copy } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ready) {
      dialog.current?.showModal();
      return;
    }
    return StartTour(GetTutorialSteps(lang, settings.choiceCount), { lang, onEvent: onContinue, onBack });
  }, [ready, settings.choiceCount, lang, onContinue, onBack]);

  return ready && <dialog className="confirmation-dialog training-panel" ref={dialog} aria-labelledby="confirmation-title">
    <div className="training-config training-confirmation">
      <header className="training-config-header"><h2 id="confirmation-title">{lang === 'en' ? 'Ready to start?' : '準備開始練習'}</h2></header>
      <div className="training-config-body">
        <section className="training-setting"><h3>{lang === 'en' ? 'Confirm settings' : '確認設定'}</h3>
          <div className="training-config-summary">
            {summaryItems.map(item => <p className="training-config-summary-item" key={item.label}><strong>{item.label}</strong> {item.value}</p>)}
          </div>
          {error && <p role="alert">{copy.loadingError}</p>}
        </section>
      </div>
      <footer className="config-actions"><div className="training-config-navigation-buttons">
        <button className="btn btn-ghost" type="button" onClick={onBack}>{copy.backSettings}</button>
        <button className="btn btn-primary" id="start" type="button" onClick={onStart} autoFocus>{copy.start}</button>
      </div></footer>
    </div>
  </dialog>;
}
