import { useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useSettings } from '@/core/settings';
import { useTheme } from '@/core/theme';
import { hasServer, isOnline, onOnline } from '@/data/api';
import { C, radius, space } from '@/design/tokens';
import { useNewOrders } from '@/screens/orders/orders';
import { Button, Col, Icon, Row, StatusBadge, Tap, Txt, type IconName } from '@/ui/basic';
import { RadioTile } from '@/ui/forms';
import { AlertDialog, showDialog } from '@/ui/overlay';

function LanguageDialog({ close }: { close: () => void }) {
  const { t, lang } = useT();
  const setLang = useSettings((s) => s.setLang);
  return (
    <AlertDialog title={t('language')} actions={<Button kind="text" label={t('cancel')} onPress={close} />}>
      <RadioTile title={t('arabic')} selected={lang === 'ar'} onPress={() => { setLang('ar'); close(); }} />
      <RadioTile title={t('english')} selected={lang === 'en'} onPress={() => { setLang('en'); close(); }} />
    </AlertDialog>
  );
}

function HeaderIcon({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Tap label={label} onPress={onPress} style={{ padding: 8, borderRadius: radius.sm, backgroundColor: theme.dark ? C.darkSurface : C.gray100 }}>
      <Icon name={icon} size={20} color={theme.dark ? C.darkTextPrimary : C.textSecondary} />
    </Tap>
  );
}

function Connection() {
  const { tr } = useT();
  const online = useSyncExternalStore(onOnline, isOnline, isOnline);
  if (!hasServer) return <StatusBadge kind="info" label={tr('هذا الجهاز فقط', 'This device only')} icon="save" />;
  return online ? <StatusBadge kind="success" label={tr('متصل', 'Online')} icon="check_circle" /> : <StatusBadge kind="error" label={tr('غير متصل', 'Offline')} icon="cloud_off_rounded" />;
}

/** Shows from every screen, only while an order from the public shop waits. */
function OrdersWaiting({ onPress }: { onPress: () => void }) {
  const { tr } = useT();
  const count = useNewOrders();
  if (!count) return null;
  const label = tr(`طلبات جديدة: ${count}`, `New orders: ${count}`);
  return <Tap testID="orders-waiting" label={label} onPress={onPress} style={{ borderRadius: radius.md }}><StatusBadge kind="error" label={label} icon="shopping_cart" /></Tap>;
}

export function Header({ onMenu, onOrders }: { onMenu?: () => void; onOrders: () => void }) {
  const theme = useTheme();
  const { t, tr } = useT();
  const { themeMode, setThemeMode } = useSettings();
  return (
    <Row style={{ paddingHorizontal: space.md, paddingVertical: space.sm, backgroundColor: theme.dark ? C.darkCard : C.white, borderBottomWidth: 1, borderBottomColor: theme.border }}>
      {onMenu ? <View style={{ marginEnd: 8 }}><HeaderIcon icon="menu" label={tr('القائمة', 'Menu')} onPress={onMenu} /></View> : null}
      <Col flex={1} gap={2} style={{ minWidth: 0 }}>
        <Txt v="h3" color={theme.heading} lines={1}>{tr('نظام نقطة البيع', 'POS System')}</Txt>
        <Txt v="caption" color={theme.sub} lines={1}>{tr('إدارة متكاملة للمبيعات والمخزون', 'Complete Sales & Inventory Management')}</Txt>
      </Col>
      <Row style={{ marginStart: 16 }} gap={8}>
        <OrdersWaiting onPress={onOrders} />
        {onMenu ? null : <Connection />}
        {onMenu ? null : <StatusBadge kind="info" label={tr('المتجر الرئيسي', 'Main Store')} icon="store" />}
        <View style={{ width: 0 }} />
        <HeaderIcon icon="language" label={t('language')} onPress={() => void showDialog((close) => <LanguageDialog close={() => close()} />)} />
        <HeaderIcon icon={theme.dark ? 'light_mode' : 'dark_mode'} label={t('theme')} onPress={() => setThemeMode(themeMode === 'light' ? 'dark' : 'light')} />
      </Row>
    </Row>
  );
}
