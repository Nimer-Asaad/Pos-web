import { ar, en } from './strings';
import { useSettings, type Lang } from './settings';

export type StringKey = keyof typeof ar;

export function translate(lang: Lang, key: StringKey): string {
  return (lang === 'ar' ? ar : en)[key];
}

/** `t` reads the shared strings; `tr` is for text the Flutter screens wrote inline as an Arabic/English pair. */
export function useT() {
  const lang = useSettings((s) => s.lang);
  return {
    lang,
    isAr: lang === 'ar',
    t: (key: StringKey) => translate(lang, key),
    tr: (arText: string, enText: string) => (lang === 'ar' ? arText : enText),
  };
}

/** Same as `useT().tr`, for code that runs outside a component. */
export const trNow = (arText: string, enText: string) => (useSettings.getState().lang === 'ar' ? arText : enText);
