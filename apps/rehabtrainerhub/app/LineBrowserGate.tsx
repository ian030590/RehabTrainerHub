'use client';

import { useState, type ReactNode } from 'react';
import { BuildHubTrainingHref } from '@rehab-trainer/hub-modules/catalog';
import { GetHubUiCopy } from './i18n';
import { useHubLanguage } from './i18n/HubLanguage';
import { ExternalBrowserUrl } from './openExternally';
import { PracticeDialog } from './progress/PracticeDialog';
import { siteUrls } from './siteUrls';

type Needs = 'camera' | 'microphone' | 'camera-and-microphone';
type Activity = { id: string; title: string; requirement?: string };

const IsNeeded = (requirement?: string): requirement is Needs =>
  requirement === 'camera' || requirement === 'microphone' || requirement === 'camera-and-microphone';

/** LINE's own browser names itself " Line/version" in the user agent. */
const IsLineBrowser = () => typeof navigator !== 'undefined' && / Line\//.test(navigator.userAgent);

/** Returns the activity itself, except in LINE when it needs the camera or microphone. */
export function WithLineNotice(activity: ReactNode, { id, title, requirement }: Activity, onClose: () => void) {
  return IsNeeded(requirement) && IsLineBrowser()
    ? <LineBrowserGate key={id} id={id} title={title} requirement={requirement} onClose={onClose}>{activity}</LineBrowserGate>
    : activity;
}

function LineBrowserGate({ id, title, requirement, onClose, children }: {
  id: string; title: string; requirement: Needs; onClose: () => void; children: ReactNode;
}) {
  const { language } = useHubLanguage();
  const copy = GetHubUiCopy(language).lineBrowser;
  const [stay, setStay] = useState(false);
  if (stay) return <>{children}</>;
  const address = ExternalBrowserUrl(new URL(BuildHubTrainingHref({ catalogId: id }), siteUrls.hub).href);

  return (
    <PracticeDialog open onClose={onClose} onFocusLost={() => {}} title={copy.title[requirement]} titleId="line-browser-title">
      <p className="practice-dialog-intro">{copy.body[requirement].replace('{title}', title)}</p>
      <div className="practice-dialog-actions">
        <div>
          <a className="admin-button admin-button-primary" href={address}>{copy.open}</a>
          <button className="admin-button admin-button-secondary" onClick={() => setStay(true)} type="button">{copy.stay}</button>
        </div>
        <p className="line-browser-hint">{copy.hint}</p>
      </div>
    </PracticeDialog>
  );
}
