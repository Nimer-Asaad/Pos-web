import { useColorScheme } from 'react-native';

import { C } from '@/design/tokens';
import { useSettings } from './settings';

const light = {
  dark: false,
  scaffold: C.blue50 as string,
  card: 'rgba(255,255,255,0.8)',
  dialog: '#FFFFFF',
  text: C.gray800 as string,
  heading: C.textPrimary as string,
  sub: C.textSecondary as string,
  border: C.gray200 as string,
  inputFill: 'rgba(255,255,255,0.85)',
  inputBorder: C.borderLight as string,
  outline: C.blue600 as string,
  outlineText: C.blue600 as string,
  divider: C.borderLight as string,
  /** Filled boxes and table heads (Flutter's surfaceContainer). */
  fill: C.gray100 as string,
  error: '#EF4444',
};

const dark: typeof light = {
  dark: true,
  scaffold: C.darkBackground,
  card: C.darkCard,
  dialog: C.darkCard,
  text: C.darkTextPrimary,
  heading: C.darkTextPrimary,
  sub: C.darkTextSecondary,
  border: C.darkBorder,
  inputFill: C.darkInner,
  inputBorder: C.darkBorder,
  outline: C.darkBorder,
  outlineText: '#FFFFFF',
  divider: 'rgba(255,255,255,0.06)',
  fill: C.darkInner,
  error: '#F87171',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  const mode = useSettings((s) => s.themeMode);
  const system = useColorScheme();
  return (mode === 'system' ? system === 'dark' : mode === 'dark') ? dark : light;
}
