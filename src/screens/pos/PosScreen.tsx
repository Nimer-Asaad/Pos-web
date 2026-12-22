import { useCallback, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { useT } from '@/core/i18n';
import { formatMoney, parseMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { uuid } from '@/core/uuid';
import { db, useQuery } from '@/data/db';
import { bp, C, M } from '@/design/tokens';
import { customersByName } from '@/domain/customers';
import { searchProducts } from '@/domain/products';
import { openDebtByCustomer } from '@/domain/debts';
import { discountProblem } from '@/domain/sales';
import { sum } from '@/domain/util';
import { previewSaleInvoice } from '@/printing';
import { addCustomer } from '@/screens/customers/AddCustomerDialog';
import { AppCard, Button, Col, Divider, Icon, IconButton, ListItem, Row, Screen, Txt } from '@/ui/basic';
import { Field, Select, Tabs } from '@/ui/forms';
import { confirmDialog, snack } from '@/ui/overlay';
import { usePos, type ServiceLine } from './cart';
import { checkout } from './checkout';
import { showProductDetails } from './ProductDetails';
import { ProductGrid } from './ProductGrid';
import { ServicesPanel } from './ServicesPanel';
import { SideRevenueForm } from './SideRevenueForm';

function servicesHeight(width: number, height: number) {
  if (bp.isMobile(width)) return height < 700 ? 170 : height < 850 ? 200 : 220;
  return height < 700 ? 260 : height < 900 ? 300 : 340;
}

function Products({ onAddService }: { onAddService: (s: Omit<ServiceLine, 'id'>) => void }) {
  const { tr } = useT();
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const [tab, setTab] = useState(0);
  const query = usePos((s) => s.query);
  const setQuery = usePos((s) => s.setQuery);
  const add = usePos((s) => s.add);
  const products = useQuery((d) => searchProducts(d, query), [query]);
  return (
    <Col flex={1} gap={12} style={{ minHeight: 0 }}>
      <AppCard padding={0}><Tabs labels={[tr('الخدمات', 'Services'), tr('ربح جانبي', 'Side Revenue')]} index={tab} onChange={setTab} /></AppCard>
      <View style={{ height: servicesHeight(width, height) }}>{tab === 0 ? <ServicesPanel onAdd={onAddService} /> : <SideRevenueForm />}</View>
      <AppCard padding={12} style={{ paddingVertical: 4 }}>
        <Row gap={12}>
          <Icon name="search" color={theme.sub} />
          <Field bare testID="pos-search" style={{ flex: 1 }} value={query} onChange={setQuery} hint={tr('بحث عن منتج او قطعة', 'Search product or part')} />
          {query ? <IconButton icon="clear" label={tr('مسح', 'Clear')} onPress={() => setQuery('')} /> : null}
        </Row>
      </AppCard>
      <AppCard padding={12} style={{ flex: 1, minHeight: 0, marginTop: 4 }}><ProductGrid products={products} onPick={add} /></AppCard>
    </Col>
  );
}

type CartProps = { services: ServiceLine[]; setServices: (s: ServiceLine[]) => void };

function Cart({ services, setServices }: CartProps) {
  const { t, tr } = useT();
  const theme = useTheme();
  const { lines, customerId, change, setCustomer, clear } = usePos();
  const customers = useQuery((d) => customersByName(d, ''));
  const debts = useQuery(openDebtByCustomer);
  const [discountText, setDiscount] = useState('0');
  const [paidText, setPaid] = useState('0');
  const [paymentType, setPaymentType] = useState('Cash');
  const [busy, setBusy] = useState(false);
  const [lastSale, setLastSale] = useState<string | null>(null);

  const discount = parseMoney(discountText);
  const paid = parseMoney(paidText);
  const productsTotal = sum(lines, (l) => l.qty * l.product.sellPrice);
  const subtotal = productsTotal + sum(services, (s) => s.amount);
  const total = subtotal - discount;
  const problem = discountProblem(lines.map((l) => ({ ...l.product, qty: l.qty })), discount, tr);
  const short = paid < total;
  const empty = !lines.length && !services.length;
  const canCheckout = !empty && !problem && !busy && ((!short && paymentType !== 'Credit') || customerId !== null);

  const pay = async () => {
    if (productsTotal === 0 && discount > 0) return snack(tr('لا يوجد منتجات لتطبيق الخصم', 'No products to discount'));
    if (short) {
      const rest = formatMoney(total - paid);
      const ok = await confirmDialog({
        title: tr('تحويل المتبقي للديون؟', 'Move remaining to debt?'),
        message: tr(`سيتم تحويل ${rest} إلى الديون. هل تريد المتابعة؟`, `${rest} will be moved to debt. Continue?`),
        confirm: tr('تأكيد', 'Confirm'),
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      setLastSale(await db.tx((tx) => checkout(tx, { lines, services, customerId, discount, paid, paymentType })));
      clear();
      setServices([]);
      setDiscount('0');
      setPaid('0');
      setPaymentType('Cash');
      snack(tr('تمت عملية البيع - للطباعة استخدم زر الطباعة فقط', 'Sale completed - use the Print button only'));
    } catch {
      snack(tr('فشلت عملية البيع', 'Checkout failed'));
    } finally {
      setBusy(false);
    }
  };

  const newCustomer = async () => {
    const id = await addCustomer();
    if (id) setCustomer(id);
  };

  const amountRow = (label: string, value: string, size: number, color?: string) => (
    <Row style={{ justifyContent: 'space-between' }}><Txt size={size} weight={size > 14 ? '700' : '400'}>{label}</Txt><Txt size={size} weight="700" color={color}>{value}</Txt></Row>
  );

  return (
    <AppCard style={{ flex: 1, minHeight: 0 }}>
      <Row gap={8}>
        <Row flex={1} gap={8} style={{ padding: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.divider, backgroundColor: theme.card, minWidth: 0 }}>
          <Icon name="person_outline" color={C.blue600} />
          <Txt lines={1} style={{ flex: 1 }}>{customerId === null ? t('selectCustomer') : t('customer')}</Txt>
        </Row>
        <IconButton icon="person_add" label={t('addCustomer')} color="#FFFFFF" style={{ backgroundColor: C.blue600, padding: 12, borderRadius: 24 }} onPress={() => void newCustomer()} />
      </Row>
      {customers.length ? (
        <Select testID="pos-customer" style={{ marginTop: 12 }} dense label={t('customer')} value={customerId} onChange={setCustomer} options={customers.map((c) => ({ value: c.id, label: `${c.name} (${formatMoney(debts.get(c.id) ?? 0)})` }))} />
      ) : null}
      <Divider style={{ marginVertical: 16 }} />
      <ScrollView style={{ flex: 1, flexBasis: 0 }} contentContainerStyle={{ flexGrow: 1 }}>
        {empty ? (
          <Col flex={1} gap={8} style={{ alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="shopping_cart_outlined" size={48} color={theme.dark ? theme.sub : theme.divider} />
            <Txt color={theme.sub}>{tr('السلة فارغة', 'Cart is empty')}</Txt>
          </Col>
        ) : null}
        {services.map((s) => (
          <Col key={s.id}>
            <ListItem padding={0} title={<Txt v="mBodyLarge" weight="700" lines={1}>{`${formatMoney(s.amount)} ${s.providerLabel}`}</Txt>} subtitle={tr('خدمة', 'Service')} trailing={
              <Row style={{ width: 120 }}>
                <IconButton icon="close" color={M.red[500]} label={tr('إزالة الخدمة', 'Remove service')} onPress={() => setServices(services.filter((x) => x.id !== s.id))} />
                <Txt weight="700" lines={1} style={{ flex: 1, textAlign: 'auto' }}>{formatMoney(s.amount)}</Txt>
              </Row>
            } />
            <Divider />
          </Col>
        ))}
        {lines.map(({ product: p, qty }) => (
          <Col key={p.id}>
            <Row>
              <ListItem padding={0} style={{ flex: 1, minWidth: 0 }} onPress={() => void showProductDetails(p)} title={<Txt v="mBodyLarge" weight="700" lines={1}>{p.name}</Txt>} subtitle={<Txt color={theme.sub} lines={1}>{`${formatMoney(p.sellPrice)} × ${qty}`}</Txt>} />
              <IconButton icon="remove_circle_outline" color={M.red[500]} label={tr('إنقاص', 'Less')} onPress={() => change(p.id, -1)} />
              <Txt size={16} weight="700">{qty}</Txt>
              <IconButton icon="add_circle_outline" color={M.green[500]} label={tr('زيادة', 'More')} onPress={() => change(p.id, 1)} />
              <Txt weight="700" lines={1}>{formatMoney(qty * p.sellPrice)}</Txt>
            </Row>
            <Divider />
          </Col>
        ))}
      </ScrollView>
      <Divider style={{ marginVertical: 8 }} />
      <ScrollView style={{ flexGrow: 0, flexShrink: 1, flexBasis: 'auto', maxHeight: '50%' }} keyboardShouldPersistTaps="handled">
        {amountRow(`${t('total')}:`, formatMoney(subtotal), 14)}
        <Row gap={8} style={{ marginTop: 8 }}>
          <Txt>{`${t('discount')}:`}</Txt>
          <Field testID="pos-discount" money dense style={{ flex: 1 }} value={discountText} onChange={setDiscount} suffix={<Txt>₪</Txt>} />
        </Row>
        {problem ? (
          <View style={{ marginTop: 8, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: M.red[200], backgroundColor: M.red[50] }}>
            <Txt size={12} color={M.red[500]}>{problem}</Txt>
          </View>
        ) : null}
        <Divider style={{ marginVertical: 8 }} />
        {amountRow(t('total'), formatMoney(total), 18, C.blue600)}
        <Row gap={12} style={{ marginTop: 16, alignItems: 'flex-end' }}>
          <Col flex={1} gap={4}><Txt>{t('payment')}</Txt><Field testID="pos-paid" money value={paidText} onChange={setPaid} suffix={<Txt>₪</Txt>} /></Col>
          <Col flex={1} gap={4}>
            <Txt>{t('payment')}</Txt>
            <Select testID="pos-type" value={paymentType} onChange={setPaymentType} options={[{ value: 'Cash', label: t('cash') }, { value: 'Card', label: t('card') }, { value: 'Transfer', label: t('transfer') }, { value: 'Credit', label: t('credit') }]} />
          </Col>
        </Row>
        {paymentType !== 'Credit' ? (
          <Col gap={8} style={{ marginTop: 8 }}>
            {short ? <Txt size={12} weight="500" center color={M.red[500]}>{tr('سيتم تحويل المتبقي إلى الديون بعد التأكيد', 'Remaining amount will be moved to debt after confirmation')}</Txt> : null}
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt color={short ? M.red[500] : M.green[500]}>{tr('الباقي:', 'Remaining:')}</Txt>
              <Txt weight="700" color={short ? M.red[500] : M.green[500]}>{formatMoney(Math.abs(paid - total))}</Txt>
            </Row>
          </Col>
        ) : null}
        <Button testID="pos-checkout" kind="gradient" icon="check_circle_outline" label={t('checkout')} loading={busy} disabled={!canCheckout} onPress={() => void pay()} style={{ marginTop: 24 }} />
        {lastSale ? (
          <Button testID="pos-print" kind="outlined" icon="print" label={t('print')} style={{ marginTop: 12 }} onPress={() => {
            snack(tr('اضغط زر الطباعة من أعلى شاشة المعاينة', 'Press the print button at the top of preview'));
            void previewSaleInvoice(lastSale);
          }} />
        ) : null}
      </ScrollView>
    </AppCard>
  );
}

export function PosScreen() {
  const { t } = useT();
  const win = useWindowDimensions();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [services, setServices] = useState<ServiceLine[]>([]);
  const addService = useCallback((s: Omit<ServiceLine, 'id'>) => setServices((all) => [...all, { ...s, id: uuid() }]), []);
  const compact = bp.isCompact(size.width);
  const pad = compact ? 8 : 16;

  const products = <Products onAddService={addService} />;
  const cart = <Cart services={services} setServices={setServices} />;
  const content = Math.min(980, Math.max(560, size.height));
  // Tabs, services and search take about 160 besides the panel; the grid keeps two rows of cards on a phone.
  const productsHeight = Math.max(Math.min(430, Math.max(240, content * (size.width < 390 ? 0.4 : 0.44))), servicesHeight(win.width, win.height) + 160 + 300);
  const cartHeight = 560;

  return (
    <Screen title={t('pos')}>
      <View style={{ flex: 1, minHeight: 0, width: '100%', maxWidth: bp.maxContentWidth, alignSelf: 'center', paddingHorizontal: pad, paddingTop: 8, paddingBottom: pad }} onLayout={(e) => setSize(e.nativeEvent.layout)}>
        {size.width === 0 ? null : compact ? (
          <ScrollView contentContainerStyle={{ gap: 12 }}>
            <View style={{ height: productsHeight }}>{products}</View>
            <View style={{ height: cartHeight }}>{cart}</View>
          </ScrollView>
        ) : (
          <Row gap={16} style={{ flex: 1, minHeight: 0, alignItems: 'stretch' }}>
            <View style={{ flex: 7, minWidth: 0 }}>{products}</View>
            <View style={{ flex: 3, minWidth: 0 }}>{cart}</View>
          </Row>
        )}
      </View>
    </Screen>
  );
}
