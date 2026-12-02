/**
 * Canonical trainer design tokens shared by CSS, React, and PixiJS.
 * Keep visual values here instead of duplicating them in app-level styles.
 */
const colorTokens = {
  bg: '#EFE7DA',
  bgPanel: '#E9DFCF',
  bgCard: '#F5EEE2',
  bgCardHover: '#E9DFCF',
  accent: '#005EB8',
  accentDark: '#00478D',
  accentHover: '#005DB6',
  success: '#005EB8',
  error: '#BA1A1A',
  warning: '#D29922',
  textPrimary: '#302920',
  textSecondary: '#514535',
  textMuted: '#5E5243',
  border: '#81705C',
  borderHover: '#5E5243',
  calibrationBox: '#005EB8',
} as const;

export const cssColors = colorTokens;

export const pixiColors = Object.fromEntries(
  Object.entries(colorTokens).map(([key, value]) => [key, CssHexToNumber(value)]),
) as { readonly [K in keyof typeof colorTokens]: number };

export const typography = {
  fontFamily: "'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', 'Microsoft JhengHei UI', Arial, sans-serif",
  fontSizeXS: 12,
  fontSizeS: 14,
  fontSizeM: 16,
  fontSizeL: 18,
  fontSizeXL: 24,
  fontSize2XL: 32,
  fontSize3XL: 48,
} as const;

export const spacing = {
  paddingS: 8,
  paddingM: 16,
  paddingL: 24,
  paddingXL: 48,
} as const;

export const radii = {
  radiusS: 8,
  radiusM: 8,
  radiusL: 16,
  radiusXL: 24,
} as const;

export const transitions = {
  fast: '150ms ease',
  normal: '300ms ease',
  slow: '500ms ease',
} as const;

export const shadows = {
  ambient: '0 4px 20px rgba(0, 94, 184, 0.08)',
  card: '0 2px 8px rgba(0, 0, 0, 0.02)',
  floating: '0 8px 24px rgba(15, 23, 42, 0.12)',
  elevated: '0 20px 48px rgba(26, 28, 30, 0.18)',
  modal: '0 24px 60px rgba(15, 23, 42, 0.3)',
} as const;

const cssVariables = {
  '--bg': cssColors.bg,
  '--bg-panel': cssColors.bgPanel,
  '--bg-card': cssColors.bgCard,
  '--bg-card-hover': cssColors.bgCardHover,
  '--accent': cssColors.accent,
  '--accent-dark': cssColors.accentDark,
  '--accent-hover': cssColors.accentHover,
  '--text-on-accent': '#FAF0DC',
  '--success': cssColors.success,
  '--error': cssColors.error,
  '--error-hover': '#93000A',
  '--warning': cssColors.warning,
  '--text-primary': cssColors.textPrimary,
  '--text-secondary': cssColors.textSecondary,
  '--text-muted': cssColors.textMuted,
  '--border': cssColors.border,
  '--border-hover': cssColors.borderHover,
  '--bg-elevated': cssColors.bgCard,
  '--bg-overlay': 'rgba(239, 231, 218, 0.85)',
  '--bg-overlay-dark': 'rgba(15, 23, 42, 0.58)',
  '--bg-accent-soft': 'rgba(0, 94, 184, 0.08)',
  '--bg-accent-soft-hover': 'rgba(0, 94, 184, 0.12)',
  '--font-family': typography.fontFamily,
  '--ui-font-size': '18px',
  // Increased to 1.25 for better readability for elderly users (was 1)
  '--ui-font-scale': '1.25',
  '--ui-font-weight': '500',
  '--ui-font-medium-weight': '700',
  '--ui-font-heading-weight': '800',
  '--fw-regular': '500',
  '--fw-medium': '600',
  '--fw-bold': '700',
  '--radius-s': `${radii.radiusS}px`,
  '--radius-m': `${radii.radiusM}px`,
  '--radius-l': `${radii.radiusL}px`,
  '--radius-xl': `${radii.radiusXL}px`,
  '--transition-fast': transitions.fast,
  '--transition-normal': transitions.normal,
  '--transition-slow': transitions.slow,
  '--shadow-ambient': shadows.ambient,
  '--shadow-card': shadows.card,
  '--shadow-floating': shadows.floating,
  '--shadow-elevated': shadows.elevated,
  '--shadow-modal': shadows.modal,
  '--theme-dark-bg': '#211C18',
  '--theme-dark-bg-panel': '#302922',
  '--theme-dark-bg-card': '#2A241E',
  '--theme-dark-bg-card-hover': '#383027',
  '--theme-dark-accent': '#9CCBFF',
  '--theme-dark-accent-dark': '#CDE2FF',
  '--theme-dark-accent-hover': '#B5D6FF',
  '--theme-dark-success': '#9CCBFF',
  '--theme-dark-error': '#FFB4AB',
  '--theme-dark-warning': '#F2C46D',
  '--theme-dark-text-on-accent': '#071421',
  '--theme-dark-text-primary': '#DED1BB',
  '--theme-dark-text-secondary': '#C2B49F',
  '--theme-dark-text-muted': '#C2B49F',
  '--theme-dark-border': '#9D8973',
  '--theme-dark-border-hover': '#B49E85',
  '--theme-dark-bg-elevated': 'rgba(42, 36, 30, 0.96)',
  '--theme-dark-bg-overlay': 'rgba(0, 0, 0, 0.48)',
  '--theme-dark-bg-accent-soft': 'rgba(156, 203, 255, 0.14)',
  '--theme-dark-logo-filter': 'brightness(1.22) contrast(1.1) saturate(1.06)',
  '--theme-dark-shadow-card': '0 2px 12px rgba(0, 0, 0, 0.24)',
  '--theme-dark-shadow-floating': '0 16px 34px rgba(0, 0, 0, 0.36)',
  '--theme-contrast-bg': '#000000',
  '--theme-contrast-bg-card-hover': '#151515',
  '--theme-contrast-accent': '#FFFF00',
  '--theme-contrast-accent-dark': '#FFFFFF',
  '--theme-contrast-text-on-accent': '#000000',
  '--theme-contrast-text-primary': '#FFFFFF',
  '--theme-contrast-text-muted': '#FFFF66',
  '--theme-contrast-border': '#FFFFFF',
  '--theme-contrast-bg-overlay': 'rgba(0, 0, 0, 0.76)',
  '--theme-contrast-bg-accent-soft': 'rgba(255, 255, 0, 0.18)',
  '--theme-contrast-logo-filter': 'grayscale(1) brightness(0) invert(1)',
} as const;

export type TrainerThemeOverrides = Partial<Record<keyof typeof cssVariables, string>>;

export function ApplyThemeTokens(
  root: HTMLElement = document.documentElement,
  overrides: TrainerThemeOverrides = {},
): void {
  for (const [name, value] of Object.entries({ ...cssVariables, ...overrides })) {
    root.style.setProperty(name, value);
  }
}

function CssHexToNumber(hex: string): number {
  return Number.parseInt(hex.slice(1), 16);
}
