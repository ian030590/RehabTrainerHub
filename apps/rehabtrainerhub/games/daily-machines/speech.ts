// Speech is an extra: every word is on screen. Only a Taiwan Mandarin or an English voice reads, never another accent.
// Character voices are hard to understand, so they read only when a device has nothing else.
const unclear = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/;

export function VoiceFor<T extends { lang: string; name?: string; localService?: boolean }>(voices: readonly T[], lang: 'zh' | 'en') {
  const wanted = lang === 'zh' ? /^zh-tw\b/i : /^en\b/i;
  const rank = (voice: T) => (unclear.test(voice.name ?? '') ? 2 : 0) + (voice.localService === false ? 1 : 0);
  return voices.filter(voice => wanted.test(voice.lang.replace('_', '-'))).sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

export const Spoken = (text: string, lang: 'zh' | 'en') => text.replace(/\n/g, lang === 'zh' ? '' : ' ');
