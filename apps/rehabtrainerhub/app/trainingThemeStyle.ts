import type { CSSProperties } from 'react';
import type { TrainingVisualTheme } from '@rehab-trainer/hub-modules/catalog';

export type TrainingThemeStyle = CSSProperties & Readonly<{
  '--trainer-color': string;
  '--trainer-color-dark': string;
  '--trainer-surface': string;
}>;

export function BuildTrainingThemeStyle(theme: TrainingVisualTheme): TrainingThemeStyle {
  const requestedMixRatio = theme.colors.surfaceMixRatio ?? 8;
  const surfaceMixRatio = Number.isFinite(requestedMixRatio)
    ? Math.min(100, Math.max(0, requestedMixRatio))
    : 8;
  return {
    '--trainer-color': `color-mix(in srgb, ${theme.colors.primary}, var(--text) var(--category-fill-lift))`,
    '--trainer-color-dark': `color-mix(in srgb, ${theme.colors.dark ?? theme.colors.primary}, var(--text) var(--category-fill-lift))`,
    '--trainer-surface': `color-mix(in srgb, var(--trainer-color) ${surfaceMixRatio}%, var(--surface))`,
  };
}
