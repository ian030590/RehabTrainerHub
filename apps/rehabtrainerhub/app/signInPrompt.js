const promptedKey = 'rehabtrainerhub.sign-in-prompt.shown-at';
const restMs = 7 * 24 * 60 * 60 * 1000;

/** Decides when a guest is asked to sign in: after a finished session, at most once every seven days. */
export function CreateSignInPrompt(device) {
  let hasFinished = false;
  let lastShown = null;
  const ReadShown = () => {
    try { return Number(device.localStorage.getItem(promptedKey)) || lastShown; } catch { return lastShown; }
  };
  const IsDue = (now = Date.now()) => {
    const shown = ReadShown();
    return hasFinished && !(shown !== null && now >= shown && now - shown < restMs);
  };
  return {
    NoteGuestFinish() { hasFinished = true; },
    IsDue,
    Take(now = Date.now()) {
      const isDue = IsDue(now);
      hasFinished = false;
      if (!isDue) return false;
      lastShown = now;
      try { device.localStorage.setItem(promptedKey, String(now)); } catch { /* The value above still covers this visit. */ }
      return true;
    },
  };
}

/** Kept outside the pages, so a session finished on its own page still counts when the lobby opens. */
export const signInPrompt = CreateSignInPrompt(globalThis);
