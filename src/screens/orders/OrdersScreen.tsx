import { useState } from 'react';
import { FlatList, Linking } from 'react-native';

import { fmtDateTime } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { M } from '@/design/tokens';
import { AppCard, Button, Col, Divider, EmptyState, ErrorState, Loading, Pair, Row, Screen, StatusBadge, Txt } from '@/ui/basic';
import { confirmDialog, snack } from '@/ui/overlay';
import { type Order, type OrderStatus, useOrders } from './orders';

const kinds = { new: 'warning', confirmed: 'info', delivered: 'success', cancelled: 'error' } as const;

function OrderCard({ order: o }: { order: Order }) {
  const { tr } = useT();
  const theme = useTheme();
  const setStatus = useOrders((s) => s.setStatus);
  const [busy, setBusy] = useState(false);
  const label = { new: tr('جديد', 'New'), confirmed: tr('مؤكد', 'Confirmed'), delivered: tr('تم التسليم', 'Delivered'), cancelled: tr('ملغي', 'Cancelled') }[o.status];
  const move = async (status: OrderStatus) => {
    if (status === 'cancelled' && !(await confirmDialog({ title: tr('إلغاء الطلب', 'Cancel the order'), message: tr(`إلغاء طلب ${o.name}؟`, `Cancel the order of ${o.name}?`), confirm: tr('إلغاء الطلب', 'Cancel the order'), cancel: tr('رجوع', 'Back'), color: M.red[500] }))) return;
    setBusy(true);
    try {
      await setStatus(o.id, status);
    } catch {
      snack(tr('ما انحفظ التغيير. حاول مرة ثانية.', 'The change was not saved. Try again.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AppCard>
      <Col gap={10}>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          <Txt v="mTitleMedium" weight="700" style={{ flexGrow: 1 }}>{`${tr('طلب', 'Order')} ${o.id} · ${o.name}`}</Txt>
          <StatusBadge kind={kinds[o.status]} label={label} />
        </Row>
        <Txt size={13} color={theme.sub}>{fmtDateTime(new Date(o.createdAt))}</Txt>
        <Txt selectable>{`${tr('العنوان', 'Address')}: ${o.address}`}</Txt>
        {o.note ? <Txt selectable>{`${tr('ملاحظة', 'Note')}: ${o.note}`}</Txt> : null}
        <Divider />
        {o.items.map((i) => <Pair key={i.id} label={`${i.qty} × ${i.name}`} value={formatMoney(i.price * i.qty)} />)}
        <Divider />
        <Pair bold label={tr('المجموع', 'Total')} value={formatMoney(o.total)} />
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          <Button dense kind="outlined" label={`${tr('اتصال', 'Call')} ${o.phone}`} onPress={() => void Linking.openURL(`tel:${o.phone}`)} />
          {o.status === 'new' ? <Button dense testID={`confirm-${o.id}`} label={tr('تأكيد', 'Confirm')} loading={busy} onPress={() => void move('confirmed')} /> : null}
          {o.status === 'confirmed' ? <Button dense label={tr('تم التسليم', 'Delivered')} loading={busy} onPress={() => void move('delivered')} /> : null}
          {o.status === 'new' || o.status === 'confirmed' ? <Button dense kind="text" color={M.red[500]} label={tr('إلغاء', 'Cancel')} disabled={busy} onPress={() => void move('cancelled')} /> : null}
        </Row>
      </Col>
    </AppCard>
  );
}

export function OrdersScreen() {
  const { tr } = useT();
  const { orders, failed, load } = useOrders();
  return (
    <Screen title={tr('طلبات الموقع', 'Website Orders')}>
      {failed && !orders ? <ErrorState message={tr('تعذر تحميل الطلبات.', 'Could not load the orders.')} onRetry={() => void load()} /> : !orders ? <Loading /> : !orders.length ? (
        <EmptyState icon="shopping_cart_outlined" message={tr('لا توجد طلبات بعد', 'No orders yet')} subtitle={tr('طلبات الزبائن من صفحة المنتجات بتظهر هون.', 'What customers order on the products page shows here.')} />
      ) : (
        <FlatList data={orders} keyExtractor={(o) => `${o.id}`} contentContainerStyle={{ gap: 12, padding: 16, width: '100%', maxWidth: 860, alignSelf: 'center' }} renderItem={({ item }) => <OrderCard order={item} />} />
      )}
    </Screen>
  );
}
