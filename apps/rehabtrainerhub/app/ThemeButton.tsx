'use client';

import { useSyncExternalStore } from 'react';

const modes = ['system', 'light', 'dark'] as const;
type Mode = typeof modes[number];

function Subscribe(listener: () => void) {
  window.addEventListener('hub-theme-applied', listener);
  return () => window.removeEventListener('hub-theme-applied', listener);
}

function CurrentMode(): Mode {
  const mode = document.documentElement.dataset.themePreference;
  return mode === 'light' || mode === 'dark' ? mode : 'system';
}

export function ThemeButton({ labels }: { labels: Record<Mode, string> }) {
  const mode = useSyncExternalStore(Subscribe, CurrentMode, () => 'system' as const);
  const label = labels[mode];
  const next = modes[(modes.indexOf(mode) + 1) % modes.length];
  return (
    <button className="hub-theme-button" type="button" aria-label={label} title={label}
      onClick={() => window.dispatchEvent(new CustomEvent('hub-theme-change', { detail: next }))}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        {mode === 'system' && <><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor"/></>}
        {mode === 'light' && <><circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></>}
        {mode === 'dark' && <path d="M20 15A8.5 8.5 0 0 1 9 4a8.5 8.5 0 1 0 11 11Z"/>}
      </svg>
    </button>
  );
}
