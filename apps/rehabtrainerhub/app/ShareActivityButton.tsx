'use client';

import { useEffect, useState } from 'react';
import { BuildHubTrainingHref } from '@rehab-trainer/hub-modules/catalog';
import { GetHubUiCopy } from './i18n';
import { useHubLanguage } from './i18n/HubLanguage';
import { ExternalBrowserUrl } from './openExternally';
import { CanShare, Share } from './shareText';
import { siteUrls } from './siteUrls';

/** Passes on one activity: its name and public address, nothing about the person. */
export function ShareActivityButton({ id, title, open, compact }: { id: string; title: string; open?: boolean; compact?: boolean }) {
  const { language } = useHubLanguage();
  const copy = GetHubUiCopy(language).activitySource;
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);
  const url = ExternalBrowserUrl(new URL(BuildHubTrainingHref({ catalogId: id }), siteUrls.hub).href);

  useEffect(() => { if (open) setResult(null); }, [open]);

  const share = () => {
    setResult(null);
    const data = { text: title, url };
    if (CanShare(data)) {
      void Share(data).then(shared => { if (!shared) setResult('failed'); });
      return;
    }
    void (async () => {
      try {
        await navigator.clipboard.writeText(`${title}\n${url}`);
        setResult('copied');
      } catch {
        setResult('failed');
      }
    })();
  };

  const messages = <>
    <p role="status">{result === 'copied' ? copy.shareCopied : ''}</p>
    {result === 'failed' && <>
      <p role="alert">{copy.shareFailed}</p>
      <p className="activity-source-address">{url}</p>
    </>}
  </>;

  // On a card the button and the messages share the line of the source button.
  if (compact) {
    return <>
      <button aria-label={copy.shareNamed.replace('{title}', title)} className="module-card-share" onClick={share} type="button">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 15V4m0 0L8 8m4-4 4 4M5 12v7h14v-7" /></svg>
        {copy.shareShort}
      </button>
      {messages}
    </>;
  }
  return (
    <div className="activity-source-share">
      <button className="admin-button admin-button-secondary" onClick={share} type="button">{copy.share}</button>
      {messages}
    </div>
  );
}
