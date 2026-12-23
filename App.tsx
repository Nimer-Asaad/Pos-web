import { Cairo_400Regular } from '@expo-google-fonts/cairo/400Regular';
import { Cairo_500Medium } from '@expo-google-fonts/cairo/500Medium';
import { Cairo_600SemiBold } from '@expo-google-fonts/cairo/600SemiBold';
import { Cairo_700Bold } from '@expo-google-fonts/cairo/700Bold';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, View, type ViewStyle } from 'react-native';

import { LoginScreen } from '@/app/LoginScreen';
import { useLoginPage } from '@/app/loginPage';
import { findAccount, useSession } from '@/app/session';
import { Shell } from '@/app/Shell';
import { useSettings } from '@/core/settings';
import { useTheme } from '@/core/theme';
import { trNow } from '@/core/i18n';
import { openDb } from '@/data/db';
import { StoreScreen } from '@/screens/store/StoreScreen';
import { ErrorState, Loading } from '@/ui/basic';
import { closeAllOverlays, OverlayHost } from '@/ui/overlay';

export default function App() {
  const [fontsReady, fontError] = useFonts({
    Cairo_400Regular, Cairo_500Medium, Cairo_600SemiBold, Cairo_700Bold,
    MaterialIcons: require('./assets/MaterialIcons.otf'),
  });
  const [settingsReady, setSettingsReady] = useState(false);
  const [data, setData] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const account = useSession((s) => s.account);
  const accountId = account?.id;
  const lang = useSettings((s) => s.lang);
  const theme = useTheme();
  const [loginOpen, showLogin] = useLoginPage();
  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    void useSettings.getState().load().finally(() => setSettingsReady(true));
  }, []);
  useEffect(() => {
    findAccount().catch(() => setData('failed'));
  }, [attempt]);
  useEffect(() => {
    if (!accountId) return;
    let gone = false;
    let stop = () => {};
    openDb().then((s) => {
      if (gone) return s();
      stop = s;
      setData('ready');
    }, () => {
      if (!gone) setData('failed');
    });
    return () => {
      gone = true;
      stop();
      closeAllOverlays();
      setData('loading');
    };
  }, [accountId, attempt]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.documentElement.dir = dir;
    document.documentElement.lang = lang;
    document.title = account === null && !loginOpen ? 'TopLink' : 'POS System';
  }, [dir, lang, account, loginOpen]);

  const root = Platform.OS === 'web' ? { dir } : { style: { direction: dir } as ViewStyle };
  if (!settingsReady || (!fontsReady && !fontError)) return <View style={{ flex: 1, backgroundColor: theme.scaffold }} />;
  return (
    <View {...root} style={[{ flex: 1, backgroundColor: theme.scaffold }, root.style]}>
      {account === null ? loginOpen ? <LoginScreen onBack={() => showLogin(false)} /> : <StoreScreen onSignIn={() => showLogin(true)} /> : data === 'failed' ? (
        <ErrorState
          message={trNow('تعذر فتح البيانات. تأكد من الاتصال وحاول مرة ثانية.', 'Could not open the data. Check the connection and try again.')}
          onRetry={() => { setData('loading'); setAttempt((n) => n + 1); }}
        />
      ) : data === 'ready' ? <Shell /> : <Loading />}
      <OverlayHost />
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
    </View>
  );
}
