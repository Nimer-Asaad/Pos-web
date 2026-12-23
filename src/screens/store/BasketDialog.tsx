import { useState } from 'react';
import { ScrollView } from 'react-native';
import { create } from 'zustand';

import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { uuid } from '@/core/uuid';
import { ApiError, call } from '@/data/api';
import { C, M, radius } from '@/design/tokens';
import { Button, Col, Divider, EmptyState, Icon, IconButton, Pair, Row, Txt } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { ResponsiveDialog, showDialog } from '@/ui/overlay';
import { ProductImage } from '@/ui/ProductImage';
import { basketLines, totalOf, useBasket, useCatalog } from './catalog';
import { Stepper } from './ProductDialog';

/** Stays filled in when the basket is closed to add something else. */
const useBuyer = create(() => ({ name: '', phone: '', address: '', note: '' }));

function Basket({ close }: { close: () => void }) {
  const { tr } = useT();
  const theme = useTheme();
  const cards = useCatalog((s) => s.cards);
  const { qty, set, clear } = useBasket();
  const buyer = useBuyer();
  const [step, setStep] = useState<'basket' | 'buyer'>('basket');
  // The same for every try at this order, so a lost answer cannot make two of it.
  const [key] = useState(uuid);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<{ id: number; total: number } | null>(null);
  const lines = basketLines(cards, qty);
  const total = totalOf(lines);
  const ready = buyer.name.trim() && buyer.phone.trim() && buyer.address.trim();

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      setPlaced((await call('order', { key, ...buyer, total, items: lines.map((l) => ({ id: l.item.id, qty: l.qty })) })) as { id: number; total: number });
      clear();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      if (status === 409) {
        await useCatalog.getState().load();
        setStep('basket');
      }
      setError(status === 409 ? tr('تغيّر سعر أو توفر منتج. راجع السلة واطلب مرة ثانية.', 'A price or product changed. Check the basket and order again.')
        : status === 400 ? tr('تأكد من الاسم والعنوان ورقم الهاتف.', 'Check the name, address and phone number.')
        : status === 429 ? tr('طلبات كثيرة. انتظر ربع ساعة وحاول مرة ثانية.', 'Too many orders. Wait 15 minutes and try again.')
        : tr('ما انبعت الطلب. تأكد من الاتصال وحاول مرة ثانية.', 'The order was not sent. Check the connection and try again.'));
    } finally {
      setBusy(false);
    }
  };

  const field = (name: 'name' | 'phone' | 'address' | 'note', label: string, more: { keyboard?: 'phone-pad'; lines?: number } = {}) => (
    <Field testID={`buyer-${name}`} label={label} value={buyer[name]} onChange={(v) => useBuyer.setState({ [name]: v })} {...more} />
  );

  if (placed) {
    return (
      <Col gap={12} flex={1} style={{ alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Icon name="check_circle" size={72} color={M.green[500]} />
        <Txt v="mTitleLarge" weight="700" center>{tr('وصلنا طلبك', 'We got your order')}</Txt>
        <Txt testID="order-number" center>{tr(`رقم الطلب ${placed.id}، والمجموع ${formatMoney(placed.total)}`, `Order number ${placed.id}, total ${formatMoney(placed.total)}`)}</Txt>
        <Txt center color={theme.sub}>{tr('رح نتصل فيك لتأكيد الطلب والتوصيل. الدفع عند الاستلام.', 'We will call you to confirm the order and delivery. You pay on delivery.')}</Txt>
        <Button label={tr('رجوع للمنتجات', 'Back to the products')} onPress={close} />
      </Col>
    );
  }

  return (
    <>
      <Row style={{ padding: 8, paddingStart: 20 }}>
        <Txt v="mTitleLarge" weight="700" style={{ flex: 1 }}>{step === 'basket' ? tr('السلة', 'Basket') : tr('معلومات التوصيل', 'Delivery details')}</Txt>
        <IconButton icon="close" label={tr('إغلاق', 'Close')} onPress={close} />
      </Row>
      <Divider />
      {!lines.length ? <EmptyState icon="shopping_cart_outlined" message={tr('السلة فارغة', 'The basket is empty')} /> : (
        <>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
            {step === 'basket' ? lines.map(({ card, item, qty: n }) => (
              <Row key={item.id} gap={12}>
                <ProductImage path={item.image ?? card.image} fit="contain" style={{ width: 64, height: 64, borderRadius: radius.sm, backgroundColor: C.white }} />
                <Col flex={1} gap={6} style={{ minWidth: 0 }}>
                  <Txt size={13} weight="600" lines={2}>{card.name}</Txt>
                  {item.choice.length ? <Txt size={12} color={theme.sub} lines={2}>{item.choice.join('، ')}</Txt> : null}
                  <Row gap={8} style={{ justifyContent: 'space-between' }}>
                    <Stepper qty={n} onChange={(next) => set(item.id, next)} />
                    <Txt weight="700" color={C.blue600}>{formatMoney(item.price * n)}</Txt>
                    <IconButton icon="delete_outline" size={20} color={M.red[500]} label={`${tr('حذف', 'Remove')} ${card.name}`} onPress={() => set(item.id, 0)} />
                  </Row>
                </Col>
              </Row>
            )) : (
              <>
                {field('name', tr('الاسم', 'Name'))}
                {field('phone', tr('رقم الهاتف', 'Phone number'), { keyboard: 'phone-pad' })}
                {field('address', tr('العنوان: المدينة والمنطقة', 'Address: city and area'))}
                {field('note', tr('ملاحظة (اختياري)', 'Note (optional)'), { lines: 2 })}
                <Txt size={13} color={theme.sub}>{tr('الدفع عند الاستلام. رح نتصل فيك لتأكيد الطلب والتوصيل.', 'You pay on delivery. We will call you to confirm the order and delivery.')}</Txt>
              </>
            )}
          </ScrollView>
          <Divider />
          <Col gap={10} style={{ padding: 16 }}>
            {error ? <Txt color={theme.error}>{error}</Txt> : null}
            <Pair bold size={16} label={tr('المجموع', 'Total')} value={formatMoney(total)} color={C.blue600} />
            {step === 'basket' ? <Button testID="basket-next" label={tr('متابعة الطلب', 'Continue')} onPress={() => { setError(null); setStep('buyer'); }} /> : (
              <Row gap={8}>
                <Button kind="outlined" label={tr('رجوع', 'Back')} disabled={busy} onPress={() => setStep('basket')} />
                <Button testID="order-send" style={{ flex: 1 }} label={tr('إرسال الطلب', 'Send the order')} loading={busy} disabled={!ready} onPress={() => void send()} />
              </Row>
            )}
          </Col>
        </>
      )}
    </>
  );
}

export const showBasket = () => showDialog((close) => <ResponsiveDialog maxWidth={520} maxHeight={680}><Basket close={() => close()} /></ResponsiveDialog>);
