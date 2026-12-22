import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export type Lang = 'ar' | 'en';
export type ThemeMode = 'system' | 'light' | 'dark';

const KEYS = { lang: 'app_locale', theme: 'app_theme_mode' } as const;

type Settings = {
  lang: Lang;
  themeMode: ThemeMode;
  load: () => Promise<void>;
  setLang: (lang: Lang) => void;
  setThemeMode: (mode: ThemeMode) => void;
};

export const useSettings = create<Settings>((set) => ({
  lang: 'ar',
  themeMode: 'system',
  load: async () => {
    const [lang, theme] = await Promise.all([AsyncStorage.getItem(KEYS.lang), AsyncStorage.getItem(KEYS.theme)]);
    set({
      lang: lang === 'en' ? 'en' : 'ar',
      themeMode: theme === 'light' || theme === 'dark' ? theme : 'system',
    });
  },
  setLang: (lang) => {
    set({ lang });
    void AsyncStorage.setItem(KEYS.lang, lang);
  },
  setThemeMode: (themeMode) => {
    set({ themeMode });
    void AsyncStorage.setItem(KEYS.theme, themeMode);
  },
}));
