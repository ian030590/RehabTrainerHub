import { useCallback, useRef } from 'react';
export function useFullscreenTrainingRoot<T extends HTMLElement>() {
  const fullscreenRootRef = useRef<T>(null);
  const enterTrainingFullscreen = useCallback(async () => {
    try { await fullscreenRootRef.current?.requestFullscreen?.(); } catch { /* Full viewport play is still available. */ }
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }, []);
  return { fullscreenRootRef, enterTrainingFullscreen };
}
