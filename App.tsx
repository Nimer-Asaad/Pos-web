import { Cairo_400Regular } from '@expo-google-fonts/cairo/400Regular';
import { Cairo_500Medium } from '@expo-google-fonts/cairo/500Medium';
import { Cairo_600SemiBold } from '@expo-google-fonts/cairo/600SemiBold';
import { Cairo_700Bold } from '@expo-google-fonts/cairo/700Bold';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, View, type ViewStyle } from 'react-native';

import { Shell } from '@/app/Shell';
import { useSettings } from '@/core/settings';
import { useTheme } from '@/core/theme';
import { trNow } from '@/core/i18n';
import { openDb } from '@/data/db';
import { ErrorState, Loading } from '@/ui/basic';
import { OverlayHost } from '@/ui/overlay';

export default function App() {
  const [fontsReady, fontError] = useFonts({
    Cairo_400Regular, Cairo_500Medium, Cairo_600SemiBold, Cairo_700Bold,
    MaterialIcons: require('./assets/MaterialIcons.otf'),
  });
  const [settingsReady, setSettingsReady] = useState(false);
  const [data, setData] = useState<'loading' | 'ready' | 'failed'>('loading');
  const lang = useSettings((s) => s.lang);
  const theme = useTheme();
  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    void useSettings.getState().load().finally(() => setSettingsReady(true));
  }, []);
  useEffect(() => {
    if (data !== 'loading') return;
    openDb().then(() => setData('ready'), () => setData('failed'));
  }, [data]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.documentElement.dir = dir;
    document.documentElement.lang = lang;
    document.title = 'POS System';
  }, [dir, lang]);

  const root = Platform.OS === 'web' ? { dir } : { style: { direction: dir } as ViewStyle };
  if (!settingsReady || (!fontsReady && !fontError)) return <View style={{ flex: 1, backgroundColor: theme.scaffold }} />;
  return (
    <View {...root} style={[{ flex: 1, backgroundColor: theme.scaffold }, root.style]}>
      {data === 'ready' ? <Shell /> : data === 'loading' ? <Loading /> : (
        <ErrorState message={trNow('تعذر فتح البيانات. تأكد من الاتصال وحاول مرة ثانية.', 'Could not open the data. Check the connection and try again.')} onRetry={() => setData('loading')} />
      )}
      <OverlayHost />
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
    </View>
  );
}
