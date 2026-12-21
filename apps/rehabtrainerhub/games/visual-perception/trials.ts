import type { AdaptiveParam, Settings, StimulusType } from './settings';

export const targetPools: Record<StimulusType, string[]> = {
  E: ['right', 'down', 'left', 'up'],
  number: ['2','3','4','5','6','7','8','9'],
  shape: ['circle', 'square', 'triangle', 'heart', 'diamond'],
  vehicle: ['car', 'airplane', 'train', 'boat'],
};
const vehicleFoils = ['truck', 'helicopter', 'bus', 'speedboat'];
const diagonal = Math.sqrt(3) / 2;
export const positions = [[-1,0], [1,0], [-.5,-diagonal], [.5,-diagonal], [-.5,diagonal], [.5,diagonal]] as const;
export const feedbackDuration = 700;

export interface Trial {
  target: string;
  choices: [string, string];
  position: number;
}

export function MakeTrial(type: StimulusType, random = Math.random): Trial {
  const pool = targetPools[type];
  const index = Math.floor(random() * pool.length);
  const target = pool[index];
  let foil: string;
  if (type === 'vehicle') {
    foil = vehicleFoils[index];
  } else {
    const foils = pool.filter(symbol => symbol !== target);
    foil = foils[Math.floor(random() * foils.length)];
  }
  const position = Math.floor(random() * positions.length);
  return { target, position, choices: random() < .5 ? [target, foil] : [foil, target] };
}

export function ScoreChoice(trial: Trial, side: 0 | 1) {
  return trial.choices[side] === trial.target;
}

export function SymbolsFor(type: StimulusType): string[] {
  return type === 'vehicle' ? [...targetPools.vehicle, ...vehicleFoils] : targetPools[type];
}

export function SymbolCode(type: StimulusType, symbol: string): number {
  return SymbolsFor(type).indexOf(symbol);
}

export function AdvanceLevel(settings: Settings, value: number, streak: number, correct: boolean) {
  if (correct && streak < 2) return { value, streak: streak + 1 };
  const increase = (settings.adaptiveParam === 'distance') === correct;
  const next = value + (increase ? settings.step : -settings.step);
  return { value: Math.max(settings.minValue, Math.min(settings.maxValue, next)), streak: 0 };
}

export function Dimensions(axis: AdaptiveParam, value: number) {
  return { size: axis === 'size' ? value : 60, distance: axis === 'distance' ? value : 150 };
}

export function FitTarget(size: number, distance: number, width: number, height: number, vehicle: boolean) {
  const visibleSize = Math.max(0, size);
  const horizontal = Math.abs(distance) + visibleSize * (vehicle ? .625 : .5);
  const vertical = Math.abs(distance) * diagonal + visibleSize / 2;
  const scale = Math.min(1, (width / 2) / (horizontal || 1), (height / 2) / (vertical || 1));
  return { size: visibleSize * scale, distance: distance * scale };
}
