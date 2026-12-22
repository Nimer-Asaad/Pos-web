import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export type Lang = 'ar' | 'en';
export type ThemeMode = 'system' | 'light' | 'dark';

const KEYS = { lang: 'app_locale', theme: 'app_theme_mode', cost: 'inventory_cost_password' } as const;

/** The settings screen shows this code to anyone, so it protects nothing by itself; see issue 25. */
export const recoveryCode = process.env.EXPO_PUBLIC_COST_RECOVERY_CODE || '0000';

type Settings = {
  lang: Lang;
  themeMode: ThemeMode;
  /** Null until the shop chooses one: no password is written in this code. */
  costPassword: string | null;
  load: () => Promise<void>;
  setLang: (lang: Lang) => void;
  setThemeMode: (mode: ThemeMode) => void;
  /** False when it is empty. */
  setCostPassword: (password: string) => boolean;
};

export const useSettings = create<Settings>((set) => ({
  lang: 'ar',
  themeMode: 'system',
  costPassword: null,
  load: async () => {
    const [lang, theme, costPassword] = await Promise.all([AsyncStorage.getItem(KEYS.lang), AsyncStorage.getItem(KEYS.theme), AsyncStorage.getItem(KEYS.cost)]);
    set({
      lang: lang === 'en' ? 'en' : 'ar',
      themeMode: theme === 'light' || theme === 'dark' ? theme : 'system',
      costPassword,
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
  setCostPassword: (password) => {
    const costPassword = password.trim();
    if (!costPassword) return false;
    set({ costPassword });
    void AsyncStorage.setItem(KEYS.cost, costPassword);
    return true;
  },
}));
