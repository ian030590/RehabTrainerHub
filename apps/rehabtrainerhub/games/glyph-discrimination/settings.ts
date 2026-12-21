export const defaultSettings = { level: 1, glyphSize: 240, optionGap: 128, questionCount: 10, shuffle: true, feedback: true };
export type Settings = typeof defaultSettings;
export const ranges = {
  glyphSize: { min: 120, max: 400, step: 10 },
  optionGap: { min: 24, max: 320, step: 8 },
  questionCount: { min: 4, max: 30, step: 1 },
};

export function ValidateSettings(settings: Settings) {
  return Number.isInteger(settings.level) && settings.level >= 1 && settings.level <= 4
    && typeof settings.shuffle === 'boolean' && typeof settings.feedback === 'boolean'
    && (Object.keys(ranges) as (keyof typeof ranges)[]).every(key => {
      const { min, max, step } = ranges[key];
      const value = settings[key];
      return Number.isInteger(value) && value >= min && value <= max && (value - min) % step === 0;
    });
}
