'use client';

import { useEffect, useState } from 'react';
import { trainingCatalog } from '@rehab-trainer/hub-modules/catalog';
import { BuildHubGameCatalog } from '../gameCatalog';
import { GetHubUiCopy } from '../i18n';
import { useHubLanguage } from '../i18n/HubLanguage';
import { FetchPublishedGames, type PublishedGame } from '../publishedGames';
import { siteUrls } from '../siteUrls';
import { PracticeDialog, type PracticeDialogProps } from './PracticeDialog';
import { BuildPracticeRecordText, type PracticeRecord } from './practiceRecord';

const titleId = 'share-record-title';

export function ShareRecordDialog({ record, ...dialog }: PracticeDialogProps & { record: PracticeRecord | null }) {
  const { open } = dialog;
  const { language, locale } = useHubLanguage();
  const { practiceRecord, practiceTools: copy } = GetHubUiCopy(language);
  const [games, setGames] = useState<PublishedGame[] | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<'shareCopied' | 'shareCopyFailed' | 'shareFailed' | null>(null);

  useEffect(() => { if (open) setNotice(null); }, [open]);

  useEffect(() => {
    if (!open || games) return;
    const controller = new AbortController();
    setHasFailed(false);
    void FetchPublishedGames(controller.signal).then(
      result => { if (!controller.signal.aborted) setGames(result); },
      () => { if (!controller.signal.aborted) setHasFailed(true); },
    );
    return () => controller.abort();
  }, [open, games, attempt]);

  const ids = new Set(record?.playCounts.map(activity => activity.gameId));
  // The record only covers official activities, so a submission with the same name is a different activity.
  const releases = (games ?? []).filter(game => game.release.presentation === 'game' && ids.has(game.slug));
  const names = new Map(BuildHubGameCatalog(trainingCatalog.filter(module => ids.has(module.runtimeId)), releases, locale)
    .map(game => [game.id, game.title]));
  // One string for the preview, Share and Copy, so what is shown is what is sent.
  const text = record && (games || hasFailed)
    ? BuildPracticeRecordText(record, names, practiceRecord, locale, new URL('/', siteUrls.hub).href)
    : null;
  const hasMissingNames = hasFailed && [...ids].some(id => !names.has(id));
  const canShare = text !== null && typeof navigator.share === 'function'
    && typeof navigator.canShare === 'function' && navigator.canShare({ text });

  const share = () => {
    setNotice(null);
    // The browser only opens its share window straight from the press, so nothing is awaited first.
    navigator.share({ text: text! }).catch((error: { name?: string } | null) => {
      if (error?.name !== 'AbortError' && error?.name !== 'InvalidStateError') setNotice('shareFailed');
    });
  };
  const copyText = async () => {
    setNotice(null);
    try {
      await navigator.clipboard.writeText(text!);
      setNotice('shareCopied');
    } catch {
      setNotice('shareCopyFailed');
    }
  };

  return (
    <PracticeDialog {...dialog} title={copy.shareOpen} titleId={titleId}>
      <p className="practice-dialog-intro">{copy.shareIntro}</p>
      {hasMissingNames && (
        <div className="practice-dialog-names">
          <p role="alert">{copy.shareNamesFailed}</p>
          <button className="admin-button admin-button-secondary" onClick={() => {
            document.getElementById(titleId)?.focus();
            setHasFailed(false);
            setAttempt(value => value + 1);
          }} type="button">{copy.retry}</button>
        </div>
      )}
      {text !== null && <p className="practice-record-text">{text}</p>}
      <div className="practice-dialog-actions">
        <p role="status">{text === null ? copy.shareLoading : notice === 'shareCopied' ? copy.shareCopied : ''}</p>
        <p role="alert">{notice && notice !== 'shareCopied' ? copy[notice] : ''}</p>
        {text !== null && <div>
          {canShare && <button className="admin-button admin-button-primary" onClick={share} type="button">{copy.shareSend}</button>}
          <button className={`admin-button ${canShare ? 'admin-button-secondary' : 'admin-button-primary'}`} onClick={() => void copyText()} type="button">{copy.shareCopy}</button>
        </div>}
      </div>
    </PracticeDialog>
  );
}
