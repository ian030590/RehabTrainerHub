export const options = {
  people: [3, 4, 6, 8],
  mode: ['self', 'choice'],
  rest: ['on', 'skip'],
  text: ['large', 'xlarge'],
} as const;

export type Settings = { people: number; mode: 'self' | 'choice'; rest: 'on' | 'skip'; text: 'large' | 'xlarge' };

export const defaultSettings: Settings = { people: 4, mode: 'self', rest: 'on', text: 'large' };

export function ValidateSettings(settings: Settings) {
  return (Object.keys(options) as (keyof Settings)[]).every(key => (options[key] as readonly (number | string)[]).includes(settings[key]));
}
