const feedbackKey = 'rehabtrainerhub.play-feedback.asked';
const feedbackRestMs = 7 * 24 * 60 * 60 * 1000;

/** Sends one fact about a session. It never affects play, and it still leaves when the page is closing. */
export function SendPlayEvent(runSessionToken, event) {
  void fetch('/api/play-events', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ runSessionToken, ...event }) }).catch(() => undefined);
}

function ReadAsked(device) {
  const stored = device.localStorage.getItem(feedbackKey);
  try {
    const asked = JSON.parse(stored ?? '{}');
    return asked && typeof asked === 'object' && !Array.isArray(asked) ? asked : {};
  } catch { return {}; }
}

export function ShouldAskFeedback(device, gameId, now = Date.now()) {
  try {
    const asked = ReadAsked(device);
    const elapsed = Object.hasOwn(asked, gameId) ? now - Number(asked[gameId]) : Infinity;
    return !(elapsed >= 0 && elapsed < feedbackRestMs);
  } catch { return false; }
}

export function MarkFeedbackAsked(device, gameId, now = Date.now()) {
  try { device.localStorage.setItem(feedbackKey, JSON.stringify({ ...ReadAsked(device), [gameId]: now })); }
  catch { /* Without storage the question is not shown at all. */ }
}
