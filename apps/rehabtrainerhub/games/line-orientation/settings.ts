export type Settings = {
  mode: 'dark' | 'light';
  choiceCount: 2 | 3;
  angleDiff: number;
  totalQuestions: number;
};

export const defaultSettings: Settings = { mode: 'dark', choiceCount: 2, angleDiff: 25, totalQuestions: 20 };

export function ValidateSettings(settings: Settings) {
  return ['dark', 'light'].includes(settings.mode) && [2, 3].includes(settings.choiceCount)
    && Number.isInteger(settings.angleDiff) && settings.angleDiff >= 5 && settings.angleDiff <= 90
    && settings.angleDiff % 5 === 0 && [10, 20, 30].includes(settings.totalQuestions);
}

export function Difficulty(angle: number) {
  if (angle <= 15) return 0;
  if (angle <= 35) return 1;
  return angle <= 60 ? 2 : 3;
}

export function EstimatedMinutes(count: number) {
  return Math.max(1, Math.ceil(count * 5 / 60));
}
