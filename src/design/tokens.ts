// Values copied one to one from the Flutter app (lib/design, lib/core/constants).
export const C = {
  white: '#FFFFFF', black: '#000000', transparent: 'transparent',
  blue50: '#EFF6FF', blue100: '#DBEAFE', blue600: '#2563EB', blue700: '#1D4ED8',
  indigo50: '#EEF2FF', indigo100: '#E0E7FF', indigo600: '#4F46E5',
  purple50: '#F5F3FF', purple100: '#EDE9FE', purple600: '#7C3AED', purple700: '#6D28D9',
  green50: '#F0FDF4', green500: '#22C55E', green600: '#16A34A', emerald500: '#10B981',
  yellow50: '#FEFCE8', yellow500: '#EAB308', yellow600: '#CA8A04',
  red50: '#FEF2F2', red500: '#EF4444', red600: '#DC2626',
  gray50: '#F9FAFB', gray100: '#F3F4F6', gray200: '#E5E7EB', gray300: '#D1D5DB', gray400: '#9CA3AF',
  gray500: '#6B7280', gray600: '#4B5563', gray700: '#374151', gray800: '#1F2937', gray900: '#111827',
  borderLight: '#DBEAFE', textPrimary: '#111827', textSecondary: '#6B7280',
  darkSurface: '#1F2937', darkCard: '#111827', darkBackground: '#0F172A', darkInner: '#0B1220',
  darkBorder: '#374151', darkTextPrimary: '#FFFFFF', darkTextSecondary: 'rgba(255,255,255,0.7)',
} as const;

/** Flutter's Material palette (Colors.xxx), used directly by some screens. */
export const M = {
  grey: { 50: '#FAFAFA', 100: '#F5F5F5', 200: '#EEEEEE', 300: '#E0E0E0', 400: '#BDBDBD', 500: '#9E9E9E', 600: '#757575', 700: '#616161', 800: '#424242', 900: '#212121' },
  red: { 50: '#FFEBEE', 100: '#FFCDD2', 200: '#EF9A9A', 300: '#E57373', 400: '#EF5350', 500: '#F44336', 600: '#E53935', 700: '#D32F2F', 800: '#C62828', 900: '#B71C1C' },
  orange: { 50: '#FFF3E0', 100: '#FFE0B2', 200: '#FFCC80', 300: '#FFB74D', 400: '#FFA726', 500: '#FF9800', 600: '#FB8C00', 700: '#F57C00', 800: '#EF6C00', 900: '#E65100' },
  green: { 50: '#E8F5E9', 100: '#C8E6C9', 200: '#A5D6A7', 300: '#81C784', 400: '#66BB6A', 500: '#4CAF50', 600: '#43A047', 700: '#388E3C', 800: '#2E7D32', 900: '#1B5E20' },
  blue: { 50: '#E3F2FD', 100: '#BBDEFB', 200: '#90CAF9', 300: '#64B5F6', 400: '#42A5F5', 500: '#2196F3', 600: '#1E88E5', 700: '#1976D2', 800: '#1565C0', 900: '#0D47A1' },
  purple: { 50: '#F3E5F5', 100: '#E1BEE7', 200: '#CE93D8', 300: '#BA68C8', 400: '#AB47BC', 500: '#9C27B0', 600: '#8E24AA', 700: '#7B1FA2', 800: '#6A1B9A', 900: '#4A148C' },
  teal: { 50: '#E0F2F1', 100: '#B2DFDB', 200: '#80CBC4', 300: '#4DB6AC', 400: '#26A69A', 500: '#009688', 600: '#00897B', 700: '#00796B', 800: '#00695C', 900: '#004D40' },
  cyan: { 50: '#E0F7FA', 100: '#B2EBF2', 200: '#80DEEA', 300: '#4DD0E1', 400: '#26C6DA', 500: '#00BCD4', 600: '#00ACC1', 700: '#0097A7', 800: '#00838F', 900: '#006064' },
  amber: { 50: '#FFF8E1', 100: '#FFECB3', 200: '#FFE082', 300: '#FFD54F', 400: '#FFCA28', 500: '#FFC107', 600: '#FFB300', 700: '#FFA000', 800: '#FF8F00', 900: '#FF6F00' },
  indigo: { 50: '#E8EAF6', 100: '#C5CAE9', 200: '#9FA8DA', 300: '#7986CB', 400: '#5C6BC0', 500: '#3F51B5', 600: '#3949AB', 700: '#303F9F', 800: '#283593', 900: '#1A237E' },
  pink: { 50: '#FCE4EC', 100: '#F8BBD0', 200: '#F48FB1', 300: '#F06292', 400: '#EC407A', 500: '#E91E63', 600: '#D81B60', 700: '#C2185B', 800: '#AD1457', 900: '#880E4F' },
} as const;

export const gradients = {
  appBackground: [C.blue50, C.indigo50, C.purple50],
  appBackgroundDark: [C.darkBackground, '#1A1F2E', C.darkCard],
  primary: [C.blue600, C.purple600],
  success: [C.green500, C.emerald500],
  warning: [C.yellow500, C.yellow600],
  danger: [C.red500, C.red600],
} as const;

export const radius = { xs: 8, sm: 12, md: 14, lg: 16, xl: 20 } as const;
export const space = { xs: 6, sm: 10, md: 16, lg: 24, xl: 32, xxl: 40 } as const;

type W = '400' | '500' | '600' | '700';
type Style = { size: number; weight: W; height: number };
const s = (size: number, weight: W = '400', height = 1.43): Style => ({ size, weight, height });

export const textStyles = {
  // AppTextStyles
  h1: s(32, '700'), h2: s(24, '700'), h3: s(20, '600'), h4: s(18, '600'),
  bodyLarge: s(16, '400', 1.5), bodyMedium: s(14, '400', 1.5), bodySmall: s(12, '400', 1.4),
  labelLarge: s(14, '500'), labelMedium: s(12, '500'), labelSmall: s(11, '500'),
  caption: s(12, '400', 1.3), overline: s(10, '600'), button: s(14, '600'),
  // Material 3 text theme
  mHeadlineMedium: s(28, '400', 1.29), mHeadlineSmall: s(24, '400', 1.33),
  mTitleLarge: s(22, '400', 1.27), mTitleMedium: s(16, '500', 1.5), mTitleSmall: s(14, '500', 1.43),
  mBodyLarge: s(16, '400', 1.5), mBodyMedium: s(14, '400', 1.43), mBodySmall: s(12, '400', 1.33),
  mLabelLarge: s(14, '500', 1.43), mLabelMedium: s(12, '500', 1.33), mLabelSmall: s(11, '500', 1.45),
} as const;
export type TextVariant = keyof typeof textStyles;

export const bp = {
  mobile: 600, tablet: 900, desktop: 1200, largeDesktop: 1600, compact: 1100,
  sidebarCollapsed: 80, maxContentWidth: 1400,
  isMobile: (w: number) => w < 600,
  isTablet: (w: number) => w >= 600 && w < 1200,
  isDesktop: (w: number) => w >= 1200,
  isCompact: (w: number) => w < 1100,
  gridColumns: (w: number) => (w < 600 ? 1 : w < 900 ? 2 : w < 1200 ? 3 : w < 1600 ? 4 : 6),
  spacing: (w: number) => (w < 600 ? 8 : w < 900 ? 12 : w < 1200 ? 16 : 24),
  padding: (w: number) => (w < 600 ? 12 : w < 900 ? 16 : w < 1200 ? 20 : 24),
};

/** `Color.withOpacity` for #RRGGBB colors. */
export function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
