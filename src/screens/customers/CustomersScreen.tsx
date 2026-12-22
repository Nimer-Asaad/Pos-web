import { FlatList, useWindowDimensions, View } from 'react-native';
import { create } from 'zustand';

import { fmtDate, fmtDateTime } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { useQuery } from '@/data/db';
import type { Customer } from '@/data/schema';
import { alpha, bp, C, M } from '@/design/tokens';
import { customerHistory, customersByName, customerStats, type HistoryEntry } from '@/domain/customers';
import { PaymentBadge, paymentColor, showSale } from '@/screens/sales/SaleDetails';
import { AppCard, Button, Col, Divider, Icon, IconButton, ListItem, Row, Screen, Tap, Txt, type IconName } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { addCustomer } from './AddCustomerDialog';

const useSelection = create<{ query: string; id: string | null }>(() => ({ query: '', id: null }));
const shortId = (id: string) => id.slice(0, 8);

function StatCard({ title, subtitle, value, icon, color }: { title: string; subtitle: string; value: string; icon: IconName; color: string }) {
  const { dark } = useTheme();
  return (
    <View style={{ flexGrow: 1, flexBasis: 0, minWidth: 130, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: dark ? M.grey[700] : M.grey[200], backgroundColor: dark ? M.grey[800] : '#FFFFFF' }}>
      <View style={{ alignSelf: 'flex-start', padding: 8, borderRadius: 8, marginBottom: 12, backgroundColor: alpha(color, 0.1) }}><Icon name={icon} size={20} color={color} /></View>
      <Txt size={12} color={M.grey[dark ? 400 : 600]}>{title}</Txt>
      <Txt size={10} color={M.grey[400]}>{subtitle}</Txt>
      <Txt size={20} weight="700" lines={1} style={{ marginTop: 4 }}>{value}</Txt>
    </View>
  );
}

function History({ customerId }: { customerId: string }) {
  const { tr, word } = useT();
  const theme = useTheme();
  const history = useQuery((d) => customerHistory(d, customerId), [customerId]);
  if (!history.length) {
    return (
      <Col flex={1} gap={16} style={{ alignItems: 'center', justifyContent: 'center', padding: 32 }}>
        <Icon name="receipt_long_outlined" size={48} color={M.grey[300]} />
        <Txt size={16} color={M.grey[500]}>لا توجد مبيعات</Txt>
      </Col>
    );
  }
  const head = ['رقم الفاتورة / Invoice #', 'التاريخ / Date', 'الإجمالي / Total', 'النوع / Type'];
  const row = (h: HistoryEntry) => {
    const back = h.type === 'return';
    return (
      <Tap label={h.saleId ?? h.id} onPress={!back && h.saleId ? () => void showSale(h.saleId!, shortId(h.saleId!)) : undefined}>
        <Row style={{ padding: 12 }}>
          <Txt size={13} weight="500" style={{ flex: 1 }}>{h.saleId ? `#${shortId(h.saleId)}` : '- '}</Txt>
          <Txt size={12} color={M.grey[600]} style={{ flex: 1 }}>{fmtDateTime(new Date(h.createdAt))}</Txt>
          <Txt size={13} weight="700" style={{ flex: 1, textAlign: 'right' }}>{`${back ? '-' : ''}${formatMoney(h.amount)}`}</Txt>
          <View style={{ flex: 1, alignItems: 'center' }}><PaymentBadge label={back ? tr('مرتجع', 'Return') : word(h.paymentType)} color={back ? M.orange[500] : paymentColor(h.paymentType)} /></View>
        </Row>
      </Tap>
    );
  };
  return (
    <View style={{ flex: 1, minHeight: 0, borderRadius: 12, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
      <Row style={{ padding: 12, backgroundColor: theme.fill }}>
        {head.map((h, i) => <Txt key={h} size={12} weight="700" color={theme.sub} style={{ flex: 1, ...(i === 2 ? { textAlign: 'right' } : i === 3 ? { textAlign: 'center' } : null) }}>{h}</Txt>)}
      </Row>
      <FlatList data={history} keyExtractor={(h) => h.id} ItemSeparatorComponent={Divider} renderItem={({ item }) => row(item)} />
    </View>
  );
}

function Details({ customer, onBack }: { customer: Customer; onBack?: () => void }) {
  const theme = useTheme();
  const { tr, isAr } = useT();
  const stats = useQuery((d) => customerStats(d, customer.id), [customer.id]);
  return (
    <Col flex={1} style={{ minHeight: 0 }}>
      <Row gap={8}>
        {onBack ? <IconButton icon={isAr ? 'arrow_forward' : 'arrow_back'} label={tr('رجوع', 'Back')} onPress={onBack} /> : null}
        <Col gap={4} flex={1}>
          <Txt v="mHeadlineSmall" weight="700">{customer.name}</Txt>
          <Row gap={4}><Icon name="phone" size={14} color={theme.sub} /><Txt color={theme.sub}>{customer.phone ?? '-'}</Txt></Row>
        </Col>
      </Row>
      <Row gap={12} style={{ marginVertical: 24, alignItems: 'stretch', flexWrap: 'wrap' }}>
        <StatCard title="إجمالي المشتريات" subtitle="Total Purchases" value={formatMoney(stats.totalPurchases)} icon="shopping_cart" color={C.blue600} />
        <StatCard title="عدد الفواتير" subtitle="Invoice Count" value={`${stats.salesCount}`} icon="receipt_long" color={C.green600} />
        <StatCard title="آخر شراء" subtitle="Last Purchase" value={stats.lastPurchase ? fmtDate(new Date(stats.lastPurchase)) : '-'} icon="calendar_today" color={C.purple600} />
      </Row>
      <Row gap={8} style={{ marginBottom: 12 }}><Icon name="history" size={20} color={C.blue600} /><Txt v="mTitleMedium" weight="700">سجل المبيعات / Sales History</Txt></Row>
      <History customerId={customer.id} />
    </Col>
  );
}

export function CustomersScreen() {
  const { t } = useT();
  const theme = useTheme();
  const narrow = !bp.isDesktop(useWindowDimensions().width);
  const { query, id } = useSelection();
  const customers = useQuery((d) => customersByName(d, query), [query]);
  const selected = customers.find((c) => c.id === id);
  const select = (next: string | null) => useSelection.setState({ id: next });

  const list = (
    <Col gap={16} style={{ flex: 3, minWidth: 0, minHeight: 0 }}>
      <AppCard padding={12}>
        <Row gap={12} style={{ flexWrap: 'wrap' }}>
          <Field testID="customers-search" icon="search" hint={t('search')} style={{ flex: 1, minWidth: 140 }} value={query} onChange={(q) => useSelection.setState({ query: q })} />
          <Button testID="customer-add" kind="gradient" icon="person_add" label={t('addCustomer')} onPress={() => void addCustomer().then((added) => { if (added) select(added); })} />
        </Row>
      </AppCard>
      <AppCard padding={0} style={{ flex: 1, minHeight: 0 }}>
        {customers.length ? (
          <FlatList data={customers} extraData={id} keyExtractor={(c) => c.id} ItemSeparatorComponent={Divider} renderItem={({ item: c }) => {
            const on = c.id === id;
            return (
              <ListItem
                onPress={() => select(c.id)}
                style={{ backgroundColor: on ? alpha(C.blue600, 0.05) : undefined }}
                leading={<View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.blue600 : theme.fill }}><Txt weight="700" color={on ? '#FFFFFF' : theme.sub}>{[...c.name][0]?.toUpperCase()}</Txt></View>}
                title={<Txt v="mBodyLarge" weight={on ? '700' : '400'}>{c.name}</Txt>}
                subtitle={c.phone ?? '-'}
              />
            );
          }} />
        ) : <Col flex={1} style={{ alignItems: 'center', justifyContent: 'center' }}><Txt>لا يوجد زبائن</Txt></Col>}
      </AppCard>
    </Col>
  );

  return (
    <Screen title={t('customers')}>
      <Row gap={24} style={{ flex: 1, minHeight: 0, alignItems: 'stretch', width: '100%', maxWidth: 1400, alignSelf: 'center', padding: narrow ? 12 : 24 }}>
        {narrow && selected ? null : list}
        {narrow && !selected ? null : (
          <AppCard style={{ flex: 4, minWidth: 0, minHeight: 0 }}>
            {selected ? <Details key={selected.id} customer={selected} onBack={narrow ? () => select(null) : undefined} /> : (
              <Col flex={1} gap={16} style={{ alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="person_outline" size={64} color={theme.sub} />
                <Txt color={theme.sub}>{t('selectCustomer')}</Txt>
              </Col>
            )}
          </AppCard>
        )}
      </Row>
    </Screen>
  );
}
