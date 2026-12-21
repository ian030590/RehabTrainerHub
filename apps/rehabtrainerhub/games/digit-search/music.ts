import type { MidiScore, MidiMusicOptions } from './runtime/soundManager';

export const backgroundMusic: MidiScore = {
  tracks: [{ notes: [60, 67, 64, 62].map((midi, index) => ({ midi, time: index * 2, duration: .4, velocity: .13 })) }],
};
export const backgroundMusicOptions: MidiMusicOptions = { loop: true, loopEnd: 8, waveforms: ['sine'] };
