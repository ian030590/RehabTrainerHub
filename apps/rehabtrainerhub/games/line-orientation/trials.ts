import type { Settings } from './settings';

export type Trial = { target: number; angles: number[]; correctIndex: number };
export type Answer = { trial: Trial; chosenIndex: number };

function Wrap(angle: number) {
  return (angle % 180 + 180) % 180;
}

function Oblique(angle: number) {
  return angle >= 12 && angle <= 168 && Math.abs(angle - 90) >= 12;
}

function Separation(first: number, second: number) {
  const difference = Math.abs(first - second);
  return Math.min(difference, 180 - difference);
}

function Options(target: number, { angleDiff, choiceCount }: Settings, random?: () => number) {
  const above = Wrap(target + angleDiff);
  const below = Wrap(target - angleDiff);
  if (choiceCount === 2) {
    const valid = [above, below, below, above].filter(Oblique);
    if (!valid.length) return null;
    return [target, valid[random ? Math.floor(random() * valid.length) : 0]];
  }
  if (!Oblique(above) || !Oblique(below)) return null;
  if (Separation(above, below) >= 8) return [target, above, below];
  const shifted = Wrap(below + 12);
  if (!Oblique(shifted) || Separation(above, shifted) < 8 || Separation(target, shifted) < 15) return null;
  return [target, above, shifted];
}

function Shuffle(target: number, angles: number[], random: () => number): Trial {
  for (let end = angles.length - 1; end > 0; end--) {
    const index = Math.floor(random() * (end + 1));
    [angles[end], angles[index]] = [angles[index], angles[end]];
  }
  return { target, angles, correctIndex: angles.indexOf(target) };
}

function MakeTrial(settings: Settings, random: () => number, previous?: number) {
  for (let attempt = 0; attempt < 120; attempt++) {
    const target = 20 + Math.floor(random() * 51);
    if (previous !== undefined && Math.abs(target - previous) < 8) continue;
    const options = Options(target, settings, random);
    if (options) return Shuffle(target, options, random);
  }
  const fallback = 45;
  return Shuffle(fallback, Options(fallback, settings) ?? [fallback, Wrap(fallback + settings.angleDiff)], random);
}

export function MakeTrials(settings: Settings, random = Math.random) {
  const trials: Trial[] = [];
  while (trials.length < settings.totalQuestions) {
    trials.push(MakeTrial(settings, random, trials.at(-1)?.target));
  }
  return trials;
}

export function PreviewTrial(settings: Settings): Trial {
  const target = [40, 45, 35, 50, 30, 55, 25, 60, 65, 20, 70].find(angle => Options(angle, settings)) ?? 45;
  const [, first, second] = Options(target, settings) ?? [target, 60];
  return { target, correctIndex: 1, angles: settings.choiceCount === 3 ? [first, target, second ?? first] : [first, target] };
}

export function AnswerKey(key: string, count: number) {
  if (key === 'ArrowLeft') return 0;
  if (key === 'ArrowRight') return count - 1;
  const index = ['1', '2', '3'].indexOf(key);
  return index >= 0 && index < count ? index : null;
}

export function FeedbackDelay(correct: boolean) {
  return correct ? 720 : 1350;
}
