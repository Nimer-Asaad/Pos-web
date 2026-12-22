import { useState } from 'react';
import { ScrollView } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { gradients, radius } from '@/design/tokens';
import { AppCard, Button, Col, GradientBox, Icon, Txt } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { signIn } from './session';

export function LoginScreen() {
  const { t, tr } = useT();
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy || !email.trim() || !password) return;
    setBusy(true);
    setError(null);
    const result = await signIn(email, password);
    // When it works this screen is already gone.
    if (result === 'ok') return;
    setBusy(false);
    setError(result === 'wrong' ? tr('البريد أو كلمة المرور غير صحيحة', 'Wrong email or password') : tr('تعذر الاتصال. حاول مرة ثانية.', 'Could not connect. Try again.'));
  };

  return (
    <GradientBox colors={theme.dark ? gradients.appBackgroundDark : gradients.appBackground} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 16 }} keyboardShouldPersistTaps="handled">
        <AppCard padding={24} style={{ width: '100%', maxWidth: 400 }}>
          <Col gap={16}>
            <Col gap={12} style={{ alignItems: 'center' }}>
              <GradientBox colors={gradients.primary} style={{ padding: 16, borderRadius: radius.md }}><Icon name="point_of_sale" size={32} color="#FFFFFF" /></GradientBox>
              <Txt v="h3" color={theme.heading} center>{t('appTitle')}</Txt>
            </Col>
            <Field testID="login-email" label={tr('البريد الإلكتروني', 'Email')} keyboard="email-address" value={email} onChange={setEmail} onSubmit={() => void submit()} />
            <Field testID="login-password" secure label={tr('كلمة المرور', 'Password')} value={password} onChange={setPassword} onSubmit={() => void submit()} />
            {error ? <Txt color={theme.error} center>{error}</Txt> : null}
            <Button testID="login-submit" kind="gradient" label={tr('تسجيل الدخول', 'Sign in')} loading={busy} disabled={!email.trim() || !password} onPress={() => void submit()} />
          </Col>
        </AppCard>
      </ScrollView>
    </GradientBox>
  );
}
