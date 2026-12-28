'use client';

import { ClearGuestHistory } from './ClearGuestHistory';
import { GetHubUiCopy } from './i18n';
import { useHubLanguage } from './i18n/HubLanguage';
import { useGuestHistory } from './useGuestHistory';

export type PracticePhase = 'before' | 'active' | 'result';

/** Tells a guest, outside the game, what this browser keeps. Nothing is shown during play. */
export function GuestHistoryNotice({ gameId, phase, savedAt }: { gameId: string; phase: PracticePhase; savedAt: string | null }) {
  const { language } = useHubLanguage();
  const copy = GetHubUiCopy(language).clearGuest;
  const { status, history } = useGuestHistory();
  if (phase === 'before') {
    return status === 'ready' && history.length === 0
      ? <div className="guest-history-bar"><p>{copy.beforeStart} <a href="/privacy/" target="_blank" rel="noopener">{copy.privacyLink}</a></p></div>
      : null;
  }
  if (phase !== 'result' || !savedAt) return null;
  // Another tab may have cleared the list, and blocked storage never kept this session.
  const isListed = history.some(entry => entry.gameId === gameId && entry.playedAt === savedAt);
  return <div className="guest-history-bar"><ClearGuestHistory hasHistory={isListed} note={copy.savedHere} /></div>;
}
