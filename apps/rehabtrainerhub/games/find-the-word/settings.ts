export const options = {
  pictureCount: [3, 6, 9, 12],
  featureCount: [2, 3, 5],
  hintMode: ['ask', 'options'],
} as const;

export type Settings = { pictureCount: number; featureCount: number; hintMode: 'ask' | 'options'; sentence: boolean };

export const defaultSettings: Settings = { pictureCount: 6, featureCount: 3, hintMode: 'ask', sentence: false };

export function ValidateSettings(settings: Settings) {
  return typeof settings.sentence === 'boolean' && (Object.keys(options) as (keyof typeof options)[]).every(key =>
    (options[key] as readonly (number | string)[]).includes(settings[key]));
}
