export const options = {
  digitSize: ['sm', 'md', 'lg'],
  digitAppearance: ['plain', 'train', 'car', 'airplane'],
  targetDistribution: ['random', 'peripheral', 'cardinal'],
} as const;

export const ranges = {
  targetDigit: [0, 9], targetCount: [1, 10], distractorCount: [1, 60], totalRounds: [1, 20],
} as const;

export type Settings = { [K in keyof typeof ranges]: number } &
  { [K in keyof typeof options]: (typeof options)[K][number] };

export const defaultSettings: Settings = {
  targetDigit: 6, targetCount: 3, distractorCount: 20, digitSize: 'md',
  digitAppearance: 'plain', targetDistribution: 'random', totalRounds: 5,
};

export function ValidateSettings(settings: Settings) {
  return (Object.keys(ranges) as (keyof typeof ranges)[]).every(key => {
    const [min, max] = ranges[key];
    return Number.isInteger(settings[key]) && settings[key] >= min && settings[key] <= max;
  }) && (Object.keys(options) as (keyof typeof options)[]).every(key =>
    options[key].some(value => value === settings[key]));
}
