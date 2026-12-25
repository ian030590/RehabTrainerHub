export const options = {
  words: [6, 8, 10, 12],
  way: ['story', 'own'],
  answer: ['self', 'grid'],
  rest: ['on', 'skip'],
  text: ['large', 'xlarge'],
} as const;

/** The four strings remember which stories and lists were used on this device, oldest first. */
export type Settings = {
  words: number; way: 'story' | 'own'; answer: 'self' | 'grid'; rest: 'on' | 'skip'; text: 'large' | 'xlarge';
  seenZh: string; seenEn: string; listsZh: string; listsEn: string;
};

export const defaultSettings: Settings = {
  words: 8, way: 'story', answer: 'self', rest: 'on', text: 'large', seenZh: '-', seenEn: '-', listsZh: '-', listsEn: '-',
};

export function ValidateSettings(settings: Settings) {
  return (Object.keys(options) as (keyof typeof options)[]).every(key => (options[key] as readonly (number | string)[]).includes(settings[key]))
    && [settings.seenZh, settings.seenEn, settings.listsZh, settings.listsEn].every(value => /^(-|\d{1,2}(,\d{1,2}){0,23})$/.test(value));
}
