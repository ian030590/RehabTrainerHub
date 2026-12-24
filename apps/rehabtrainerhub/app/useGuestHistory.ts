import { useEffect, useState } from 'react';
import { guestLobbyHistoryKey, lobbyActivitySavedEvent, ReadGuestHistoryState, type GuestHistoryState } from './lobbyActivityHistory.js';

type GuestHistory = GuestHistoryState | { status: 'loading'; history: GuestHistoryState['history'] };

/** Follows the guest list of this browser, including changes made in another tab. */
export function useGuestHistory(): GuestHistory {
  const [state, setState] = useState<GuestHistory>({ status: 'loading', history: [] });
  useEffect(() => {
    const refresh = () => setState(ReadGuestHistoryState(window));
    const onStorage = (event: StorageEvent) => {
      if (event.key === guestLobbyHistoryKey || event.key === null) refresh();
    };
    refresh();
    window.addEventListener(lobbyActivitySavedEvent, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(lobbyActivitySavedEvent, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return state;
}
