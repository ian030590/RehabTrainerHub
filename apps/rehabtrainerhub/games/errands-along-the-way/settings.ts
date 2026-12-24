export const options = {
  errandCount: [2, 3, 4],
  sceneCount: [10, 12],
} as const;

export type Settings = { errandCount: number; sceneCount: number; lookAgain: boolean };

export const defaultSettings: Settings = { errandCount: 3, sceneCount: 10, lookAgain: false };

export function ValidateSettings(settings: Settings) {
  return typeof settings.lookAgain === 'boolean' && (Object.keys(options) as (keyof typeof options)[]).every(key =>
    (options[key] as readonly number[]).includes(settings[key]));
}
