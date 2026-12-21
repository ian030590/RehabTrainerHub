import { pairs, type Pair } from './data/glyphs.js';
import { ValidateSettings, type Settings } from './settings.js';

export interface Trial { pair: Pair; answer: string; options: [string, string] }

export function CreateTrials(settings: Settings, random = Math.random): Trial[] {
  if (!ValidateSettings(settings)) throw new RangeError('Invalid practice settings');
  const pool = [...pairs];
  if (settings.shuffle) {
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
  }
  return pool.slice(0, settings.questionCount).map(pair => {
    const [answer, other] = random() < 0.5 ? [pair.a, pair.b] : [pair.b, pair.a];
    return { pair, answer, options: random() < 0.5 ? [answer, other] : [other, answer] };
  });
}

export function StrokeStyle(level: number, hints: number[], strokeNumber: number) {
  const highlighted = hints.includes(strokeNumber);
  const widths: Record<number, number> = { 2: 92, 3: 44 };
  return { red: highlighted && level === 1, width: highlighted ? widths[level] ?? 0 : 0 };
}
