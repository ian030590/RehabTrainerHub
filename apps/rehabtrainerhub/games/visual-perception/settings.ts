export const stimulusTypes = ['E', 'number', 'shape', 'vehicle'] as const;
export type StimulusType = typeof stimulusTypes[number];
export type AdaptiveParam = 'size' | 'distance';
export const adaptiveDefaults = {
  size: { initialValue: 60, step: 5, minValue: 20, maxValue: 150 },
  distance: { initialValue: 150, step: 15, minValue: 60, maxValue: 320 },
};

export interface Settings {
  stimulusType: StimulusType;
  fixationDuration: number;
  targetDuration: number;
  adaptiveParam: AdaptiveParam;
  initialValue: number;
  step: number;
  minValue: number;
  maxValue: number;
  trialCount: number;
  fullscreen: boolean;
}

export const defaultSettings: Settings = {
  stimulusType: 'E', fixationDuration: 500, targetDuration: 500,
  adaptiveParam: 'size', ...adaptiveDefaults.size, trialCount: 40, fullscreen: false,
};

export function SettingErrors(settings: Settings) {
  const bounded = (number: number) => Number.isFinite(number) && Math.abs(number) <= 1e9;
  const duration = (ms: number) => Number.isFinite(ms) && ms >= 100 && ms <= 3000;
  return {
    fixationDuration: !duration(settings.fixationDuration),
    targetDuration: !duration(settings.targetDuration),
    trialCount: !Number.isInteger(settings.trialCount) || settings.trialCount < 5 || settings.trialCount > 200,
    range: ![settings.initialValue, settings.minValue, settings.maxValue].every(bounded) || settings.minValue < 1 ||
      !(settings.minValue < settings.initialValue && settings.initialValue <= settings.maxValue),
    step: !bounded(settings.step) || settings.step <= 0,
  };
}

export function ValidateSettings(settings: Settings): boolean {
  return stimulusTypes.includes(settings.stimulusType) && ['size', 'distance'].includes(settings.adaptiveParam)
    && typeof settings.fullscreen === 'boolean' && !Object.values(SettingErrors(settings)).some(Boolean);
}
