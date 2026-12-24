'use client';

import { useEffect, useRef, useState } from 'react';
import { useBottomSheet } from '@rehab-trainer/ui/hooks/useBottomSheet';
import { GetActivitySummary, LoadActivityDetails, type ActivityDetails } from './activitySources';
import type { HubGame } from './gameCatalog';
import { GetHubUiCopy } from './i18n';
import { useHubLanguage } from './i18n/HubLanguage';
import { ShareActivityButton } from './ShareActivityButton';
import { BuildTrainingThemeStyle } from './trainingThemeStyle';

export function ActivitySourceDialog({ game, onClose }: { game: HubGame | null; onClose: () => void }) {
  const { language, locale } = useHubLanguage();
  const { activitySource: copy, lobby } = GetHubUiCopy(language);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const previousGame = useRef<HubGame | null>(null);
  const startAfterClose = useRef<string | null>(null);
  const shown = game ?? previousGame.current;
  const summary = shown && GetActivitySummary(shown);
  const [data, setData] = useState<ActivityDetails | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const details = shown && data?.games[shown.id];
  const { dialogRef, isMobile, isExpanded, toggleDetent } = useBottomSheet(!!game, onClose, { desktopModal: true });

  useEffect(() => {
    if (game) dialogRef.current?.querySelectorAll('details[open]').forEach(section => section.removeAttribute('open'));
  }, [game, dialogRef]);

  useEffect(() => {
    if (!game) return;
    previousGame.current = game;
    startAfterClose.current = null;
    const content = dialogRef.current?.querySelector('[data-bottom-sheet-content]');
    if (content) content.scrollTop = 0;
    titleRef.current?.focus({ preventScroll: true });
  }, [game, isMobile, dialogRef]);

  useEffect(() => {
    if (!game || data) return;
    let active = true;
    setFailed(false);
    void LoadActivityDetails().then(
      result => { if (active) setData(result); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [game, data, attempt]);

  return (
    <dialog
      aria-labelledby="activity-source-title"
      className="activity-source-dialog"
      data-bottom-sheet
      onClose={() => {
        // The sheet closes with an animation, then returns focus to the card. The activity opens after both.
        const id = startAfterClose.current;
        startAfterClose.current = null;
        if (id) document.querySelector<HTMLElement>(`[data-runtime-id="${id}"] .official-game-actions > :first-child`)?.click();
      }}
      ref={dialogRef}
      style={shown ? BuildTrainingThemeStyle(shown.theme) : undefined}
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
        <h2 id="activity-source-title" ref={titleRef} tabIndex={-1} onKeyDown={event => {
          if (event.key !== 'Tab' || event.shiftKey) return;
          event.preventDefault();
          dialogRef.current?.querySelector<HTMLButtonElement>(
            isMobile ? '.activity-source-handle' : '.activity-source-close',
          )?.focus();
        }}>{shown?.title}</h2>
        <button aria-label={copy.close} className="activity-source-close" onClick={onClose} type="button">
          <span className="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>
      <div className="activity-source-content" data-bottom-sheet-content>
        {shown && summary && (
          <div key={shown.id}>
            <p className="activity-source-kind">{[shown.categoryLabel, shown.subcategoryLabel].filter(Boolean).join(' · ')}</p>
            <section className="activity-source-lead">
              <h3 className="sr-only">{copy.mechanismTitle}</h3>
              {details ? <p>{details.mechanism[locale]}</p> : failed || data ? (
                <div role="alert">
                  <p>{copy.loadError}</p>
                  <button className="activity-source-retry" onClick={() => {
                    titleRef.current?.focus();
                    setData(null);
                    setAttempt(value => value + 1);
                  }} type="button">{copy.retry}</button>
                </div>
              ) : <p role="status">{copy.loading}</p>}
            </section>
            <div className="activity-source-start">
              <button aria-label={lobby.start + ': ' + shown.title} onClick={() => {
                startAfterClose.current = shown.id;
                onClose();
              }} type="button">
                {lobby.start}
                <span className="material-symbols-outlined" aria-hidden="true">play_arrow</span>
              </button>
              <ShareActivityButton id={shown.id} title={shown.title} open={!!game}>
                <p>{shown.requirement === 'none' ? lobby.deviceFree : lobby.requirements[shown.requirement]}</p>
              </ShareActivityButton>
            </div>
            <div className="activity-source-background">
              <section className="activity-source-text">
                <h3>{copy.templateTitle}</h3>
                <p className="activity-source-name">{summary.template[locale]}</p>
                <p className="activity-source-small">{copy.basisLong[summary.basis]}</p>
              </section>
              <section className="activity-source-text">
                {details && <>
                  <h3>{copy.limitsTitle}</h3>
                  <p>{details.limits[locale]}</p>
                </>}
                <p className="activity-source-small">{copy.scopeNote}</p>
              </section>
              {details && data && (
                <div className="activity-source-more">
                  <details>
                    <summary><h3>{copy.stepsTitle}</h3></summary>
                    <ol className="activity-source-steps">
                      {details.steps.map((step, index) => (
                        <li key={index}><span aria-hidden="true">{index + 1}</span>{step[locale]}</li>
                      ))}
                    </ol>
                  </details>
                  <details>
                    <summary>
                      <h3>{copy.studiesTitle}</h3>
                      <span className="activity-source-count">
                        {copy.studiesCount[details.findings.length === 1 ? 'one' : 'other'].replace('{count}', String(details.findings.length))}
                      </span>
                    </summary>
                    <ul className="activity-source-studies">
                      {details.findings.map(finding => {
                        const reference = data.references[finding.ref];
                        const href = reference.pmid
                          ? 'https://pubmed.ncbi.nlm.nih.gov/' + reference.pmid + '/'
                          : 'https://doi.org/' + reference.doi;
                        return (
                          <li key={finding.ref}>
                            <p className="activity-source-small">{copy.kinds[reference.kind]} · {reference.year}</p>
                            <p>{finding[locale]}</p>
                            <p className="activity-source-reference" lang="en">
                              <a href={href} rel="noopener noreferrer" target="_blank">
                                {reference.title}<span className="sr-only" lang={locale}>{copy.newTab}</span>
                              </a>
                              {reference.authors} · {reference.journal}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
