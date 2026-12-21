import { useEffect, useRef } from 'react';
import { useT } from '../i18n/useT';
import { StartTour } from '../runtime/tour';
import { GetTutorialSteps } from './tutorialSteps';
import type { Settings } from '../settings';

type Props = {
  title: string; ready: boolean; settings: Settings; summaryItems: { label: string; value: string }[];
  onStart: () => void; onBack: () => void; onContinue: () => void;
};

export function DigitSearchTutorial({ title, ready, settings, summaryItems, onStart, onBack, onContinue }: Props) {
  const { lang, copy } = useT();
  const start = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (ready) {
      start.current?.focus();
      return;
    }
    return StartTour(GetTutorialSteps(lang, settings.targetDigit), { lang, onEvent: onContinue, onBack });
  }, [ready, settings.targetDigit, lang, onBack, onContinue]);
  if (!ready) return null;
  return <section className="training-panel confirmation-layer" role="dialog" aria-modal="true" aria-label={title}
    onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const buttons = event.currentTarget.querySelectorAll('button');
      event.preventDefault();
      (document.activeElement === buttons[0] ? buttons[1] : buttons[0]).focus();
    }}>
    <div className="training-config training-confirmation">
      <header className="training-config-header"><h2>{title}</h2></header>
      <div className="training-config-body">
        <section className="training-setting"><h3>{lang === 'en' ? 'Confirm settings' : '確認設定'}</h3>
          <div className="training-config-summary">{summaryItems.map(item =>
            <p className="training-config-summary-item" key={item.label}><strong>{item.label} </strong>{item.value}</p>)}</div>
        </section>
      </div>
      <footer className="config-actions"><div className="training-config-navigation-buttons">
        <button type="button" className="btn btn-ghost" onClick={onBack}>{copy.backSettings}</button>
        <button type="button" className="btn btn-primary" id="start" ref={start} onClick={onStart}>{copy.start}</button>
      </div></footer>
    </div>
  </section>;
}
