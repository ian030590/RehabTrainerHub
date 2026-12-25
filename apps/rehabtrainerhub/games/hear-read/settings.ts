export const options = {
  groups: [1, 2, 4],
  display: ['auto', 'fixed', 'untimed'],
  mode: ['listen', 'picture'],
} as const;

// The last five fields are remembered progress, not choices shown on screen.
export type Settings = {
  groups: number; display: 'auto' | 'fixed' | 'untimed'; mode: 'listen' | 'picture';
  nextGroup: number; level: number; misses: number; tiers: string; carried: string;
};

// Display timing and its steps are this site's design values. No study supports these numbers.
export const startMs = 2000;
export const stepMs = 40;
export const floorMs = 500;
export const fixedMs = 3000;
export const passRatio = .85;
export const groupsBeforeSlower = 3;
export const topLevel = Math.ceil((startMs - floorMs) / stepMs);

export const defaultSettings: Settings = {
  groups: 1, display: 'auto', mode: 'listen', nextGroup: 0, level: 0, misses: 0, tiers: '0'.repeat(40), carried: 'none',
};

export function CarriedWords(carried: string) {
  return carried === 'none' ? [] : carried.split(',').map(Number);
}

const Within = (value: number, top: number) => Number.isInteger(value) && value >= 0 && value <= top;

export function ValidateSettings(settings: Settings) {
  return (Object.keys(options) as (keyof typeof options)[]).every(key => (options[key] as readonly (number | string)[]).includes(settings[key]))
    && Within(settings.nextGroup, 3) && Within(settings.level, topLevel) && Within(settings.misses, groupsBeforeSlower - 1)
    && /^[0-2]{40}$/.test(settings.tiers)
    && /^(none|\d{1,2}(,\d{1,2}){0,9})$/.test(settings.carried)
    && CarriedWords(settings.carried).every(id => id >= 1 && id <= 40);
}
