'use client';

import { useEffect, useState } from 'react';
import { BuildHubTrainingHref } from '@rehab-trainer/hub-modules/catalog';
import { GetHubUiCopy } from './i18n';
import { useHubLanguage } from './i18n/HubLanguage';
import { CanShare, Share } from './shareText';
import { siteUrls } from './siteUrls';

/** Passes on one activity: its name and public address, nothing about the person. */
export function ShareActivityButton({ id, title, open }: { id: string; title: string; open: boolean }) {
  const { language } = useHubLanguage();
  const copy = GetHubUiCopy(language).activitySource;
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);
  const url = new URL(BuildHubTrainingHref({ catalogId: id }), siteUrls.hub).href;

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

  return (
    <div className="activity-source-share">
      <button className="admin-button admin-button-secondary" onClick={share} type="button">{copy.share}</button>
      <p role="status">{result === 'copied' ? copy.shareCopied : ''}</p>
      {result === 'failed' && <>
        <p role="alert">{copy.shareFailed}</p>
        <p className="activity-source-address">{url}</p>
      </>}
    </div>
  );
}
