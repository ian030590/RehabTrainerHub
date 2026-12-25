// The one entry point for spoken words. Recorded audio can replace speech synthesis here without touching the rules.
export type Spoken = 'done' | 'failed' | 'cancelled';
type Voice = { lang: string; name?: string; localService?: boolean };
// macOS character voices. Few of the forty words could be made out with the first of them, so they come last.
const characterVoice = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/;

const startTimeoutMs = 6000;
const voicesTimeoutMs = 3000;

/** Taiwan Mandarin only. Another accent never stands in. */
export function PickVoice<T extends Voice>(voices: readonly T[]): T | null {
  const taiwan = voices.filter(voice => /^(zh|cmn)([-_]Hant)?[-_]TW/i.test(voice.lang));
  const rank = (voice: T) => (characterVoice.test(voice.name ?? '') ? 2 : 0) + (voice.localService ? 0 : 1);
  return [...taiwan].sort((left, right) => rank(left) - rank(right))[0] ?? null;
}

/** Waits for the voice list, which some browsers fill after the page loads. */
export function LoadVoice(): Promise<boolean> {
  const speech = window.speechSynthesis;
  if (!speech || typeof SpeechSynthesisUtterance === 'undefined') return Promise.resolve(false);
  if (PickVoice(speech.getVoices())) return Promise.resolve(true);
  return new Promise(resolve => {
    const finish = () => {
      clearTimeout(timer);
      speech.removeEventListener('voiceschanged', changed);
      resolve(Boolean(PickVoice(speech.getVoices())));
    };
    const changed = () => { if (PickVoice(speech.getVoices())) finish(); };
    const timer = setTimeout(finish, voicesTimeoutMs);
    speech.addEventListener('voiceschanged', changed);
  });
}

// Keeps the current utterance alive until its events arrive.
let current: SpeechSynthesisUtterance | null = null;

/** Call from a tap or key press: some phones only allow the first sound that way. */
export function Speak(word: string): Promise<Spoken> {
  const speech = window.speechSynthesis;
  const voice = speech && PickVoice(speech.getVoices());
  if (!speech || !voice) return Promise.resolve('failed');
  speech.cancel();
  const utterance = new SpeechSynthesisUtterance(word);
  current = utterance;
  utterance.voice = voice;
  utterance.lang = 'zh-TW';
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(current === utterance ? 'failed' : 'cancelled'), startTimeoutMs);
    const finish = (result: Spoken) => { clearTimeout(timer); resolve(result); };
    utterance.onstart = () => clearTimeout(timer);
    utterance.onend = () => finish('done');
    utterance.onerror = event => finish(event.error === 'interrupted' || event.error === 'canceled' ? 'cancelled' : 'failed');
    speech.speak(utterance);
  });
}
