import { useMemo } from 'react';
import { FlatList, View } from 'react-native';
import { create } from 'zustand';

import { addDays, fmtDateTime } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { useQuery } from '@/data/db';
import { alpha, C, M } from '@/design/tokens';
import { invoiceNumbers, recentSales, type SaleWithCustomer } from '@/domain/sales';
import { sum } from '@/domain/util';
import { AppCard, Col, Icon, Row, Screen, Txt, type IconName } from '@/ui/basic';
import { DateFilter } from '@/ui/DateFilter';
import { PaymentBadge, paymentColor, showSale } from './SaleDetails';

const useFilter = create<{ date: Date | null }>(() => ({ date: null }));

function Figure({ icon, label, value, color }: { icon: IconName; label: string; value: string; color: string }) {
  return (
    <Row gap={16} flex={1} style={{ padding: 16, minWidth: 0 }}>
      <View style={{ padding: 12, borderRadius: 12, backgroundColor: alpha(color, 0.1) }}><Icon name={icon} color={color} /></View>
      <Col flex={1} gap={4}><Txt size={12} color={M.grey[600]}>{label}</Txt><Txt size={20} weight="700" lines={1}>{value}</Txt></Col>
    </Row>
  );
}

export function SalesInvoicesScreen() {
  const { tr, word, isAr } = useT();
  const theme = useTheme();
  const { date } = useFilter();
  // The day is picked out of the last 100 sales, as in the original.
  const sales = useQuery((d) => {
    const recent = recentSales(d, 100);
    if (!date) return recent;
    const [from, to] = [date.getTime(), addDays(date, 1).getTime()];
    return recent.filter(({ sale }) => sale.createdAt >= from && sale.createdAt < to);
  }, [date]);
  const numbers = useMemo(() => invoiceNumbers(sales.map((s) => s.sale)), [sales]);

  const small = (icon: IconName, text: string) => <Row gap={4}><Icon name={icon} size={14} color={M.grey[600]} /><Txt size={12} color={M.grey[600]}>{text}</Txt></Row>;
  const card = ({ sale, customer }: SaleWithCustomer) => {
    const number = numbers.get(sale.id)!;
    return (
      <AppCard onPress={() => void showSale(sale.id, number)}>
        <Row gap={16}>
          <View style={{ padding: 12, borderRadius: 8, backgroundColor: alpha(C.blue600, 0.1) }}><Icon name="receipt" color={C.blue600} /></View>
          <Col flex={1} gap={4} style={{ minWidth: 0 }}>
            <Txt size={15} weight="700">{`${tr('فاتورة', 'Invoice')} #${number}`}</Txt>
            {small('access_time', fmtDateTime(new Date(sale.createdAt)))}
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              {small('person', customer?.name ?? tr('بدون عميل', 'No customer'))}
              {customer?.phone ? small('phone', customer.phone) : null}
            </Row>
          </Col>
          <Col gap={4} style={{ alignItems: 'flex-end' }}>
            <Txt size={16} weight="700">{formatMoney(sale.total)}</Txt>
            <PaymentBadge label={word(sale.paymentType)} color={paymentColor(sale.paymentType)} />
          </Col>
          <Icon name={isAr ? 'chevron_left' : 'chevron_right'} color={M.grey[400]} />
        </Row>
      </AppCard>
    );
  };

  return (
    <Screen title={tr('فواتير المبيعات', 'Sales Invoices')}>
      <Col flex={1} gap={16} style={{ width: '100%', maxWidth: 1200, alignSelf: 'center', padding: 16, minHeight: 0 }}>
        <AppCard>
          <Row>
            <Figure icon="receipt_long" color={C.blue600} label={tr('عدد الفواتير', 'Invoice Count')} value={`${sales.length}`} />
            <View style={{ width: 1, height: 60, backgroundColor: theme.border }} />
            <Figure icon="account_balance_wallet" color={C.green600} label={tr('الإجمالي', 'Total')} value={formatMoney(sum(sales, (s) => s.sale.total))} />
          </Row>
        </AppCard>
        <DateFilter date={date} onChange={(d) => useFilter.setState({ date: d })} />
        <Row gap={8}><Icon name="list_alt" size={20} color={C.blue600} /><Txt v="mTitleMedium" weight="700">{tr('قائمة الفواتير', 'Invoices List')}</Txt></Row>
        {sales.length ? (
          <FlatList style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }} data={sales} keyExtractor={(s) => s.sale.id} renderItem={({ item }) => card(item)} />
        ) : (
          <AppCard style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
            <Icon name="receipt_long_outlined" size={64} color={M.grey[300]} />
            <Txt size={16} color={M.grey[500]}>{tr('لا توجد فواتير', 'No invoices found')}</Txt>
          </AppCard>
        )}
      </Col>
    </Screen>
  );
}
