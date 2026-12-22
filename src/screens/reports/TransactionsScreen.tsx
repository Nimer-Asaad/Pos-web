import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';

import { endOfDay, fmtDate, fmtTime, startOfDay } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import { alpha, C, M, radius } from '@/design/tokens';
import { profitBreakdown, transactions, type ProfitBreakdown, type Transaction } from '@/domain/reports';
import { reverse, undoReverse } from '@/domain/reversal';
import { sum } from '@/domain/util';
import { AppCard, Button, Col, Divider, Icon, Row, Screen, Txt, type IconName } from '@/ui/basic';
import { pickDate } from '@/ui/forms';
import { Grid } from '@/ui/Grid';
import { confirmDialog, snack } from '@/ui/overlay';
import { kinds } from './kinds';

function Summary({ label, value, icon, color }: { label: string; value: string; icon: IconName; color: string }) {
  const theme = useTheme();
  return (
    <AppCard style={{ height: '100%', minHeight: 84, justifyContent: 'center' }}>
      <Row gap={16}>
        <View style={{ padding: 12, borderRadius: radius.md, backgroundColor: alpha(color, 0.1) }}><Icon name={icon} color={color} /></View>
        <Col flex={1} gap={4}><Txt v="bodySmall" color={theme.sub}>{label}</Txt><Txt v="h3" color={theme.heading} lines={1}>{value}</Txt></Col>
      </Row>
    </AppCard>
  );
}

type LineStyle = { sub?: boolean; bold?: boolean; large?: boolean; color?: string };

function Breakdown({ b }: { b: ProfitBreakdown }) {
  const { tr } = useT();
  const theme = useTheme();
  const line = (ar: string, en: string, value: string, { sub, bold, large, color }: LineStyle = {}) => (
    <Row key={en} gap={8} style={{ paddingVertical: large ? 8 : 4, paddingHorizontal: sub ? 16 : 0 }}>
      <Txt v={large ? 'h4' : 'bodyMedium'} weight={bold ? '700' : '400'} color={sub ? theme.sub : theme.heading} lines={1} style={{ flex: 1 }}>{tr(ar, en)}</Txt>
      <Txt v={large ? 'h3' : 'bodyLarge'} weight={bold ? '700' : '600'} color={color ?? theme.heading}>{value}</Txt>
    </Row>
  );
  const some = (ar: string, en: string, cents: number, style: LineStyle) => (cents > 0 ? line(ar, en, formatMoney(cents), style) : null);
  const rule = <Divider style={{ marginVertical: 6 }} />;
  return (
    <AppCard padding={24}>
      <Row gap={10}><Icon name="analytics_outlined" size={20} color={theme.heading} /><Txt v="h3" color={theme.heading}>{tr('تفصيل الأرباح', 'Profit Breakdown')}</Txt></Row>
      <View style={{ height: 10 }} />{rule}
      {line('إجمالي المبيعات (قبل الخصم)', 'Total Sales (Before Discount)', formatMoney(b.salesBeforeDiscount))}
      {line('- الخصومات', '- Discounts', `-${formatMoney(b.discounts)}`, { sub: true, color: M.red[500] })}
      {line('= صافي المبيعات', '= Net Sales', formatMoney(b.netSales), { sub: true, bold: true })}
      {line('- تكلفة البضاعة', '- Cost of Goods', `-${formatMoney(b.costOfGoods)}`, { sub: true, color: M.red[500] })}
      {line('= ربح المبيعات', '= Sales Profit', formatMoney(b.salesProfit), { sub: true, bold: true, color: C.green600 })}
      {rule}
      {some('ربح الصيانة', 'Repairs Profit', b.repairsProfit, { color: M.orange[500] })}
      {some('ربح الخدمات', 'Services Profit', b.servicesProfit, { color: M.teal[500] })}
      {some('ربح تيلي لينك', 'TeleLink Profit', b.telelinkProfit, { color: M.blue[500] })}
      {some('ربح الكهرباء', 'Electricity Profit', b.electricityProfit, { color: '#FFC107' })}
      {some('الربح الجانبي', 'Side Revenue Profit', b.sideRevenue, { color: '#00BCD4' })}
      {rule}
      {line('إجمالي الربح الصافي', 'Total Net Profit', formatMoney(b.totalProfit + b.repairsProfit + b.sideRevenue), { bold: true, large: true, color: C.green600 })}
      {b.purchaseDiscounts > 0 || b.paymentDiscounts > 0 ? (
        <>
          {rule}
          {line('ربح خصومات التجار', 'Supplier Discount Profit', formatMoney(b.purchaseDiscounts + b.paymentDiscounts), { bold: true, color: M.teal[500] })}
          {some('خصم فواتير الشراء', 'Purchase Invoice Discounts', b.purchaseDiscounts, { sub: true, color: M.teal[500] })}
          {some('خصم دفعات المورد', 'Supplier Payment Discounts', b.paymentDiscounts, { sub: true, color: M.teal[500] })}
        </>
      ) : null}
    </AppCard>
  );
}

function Card({ item, onToggle }: { item: Transaction; onToggle: () => void }) {
  const { tr, describe } = useT();
  const theme = useTheme();
  const kind = kinds[item.type];
  const undone = item.status === 'reversed';
  const [text, profit, action] = undone ? [M.grey[500], M.grey[500], M.blue[500]] : [theme.heading, C.green600, M.orange[500]];
  return (
    <AppCard style={{ opacity: undone ? 0.5 : 1 }}>
      <Row gap={16}>
        <View style={{ padding: 12, borderRadius: radius.md, backgroundColor: alpha(kind.color, 0.1) }}><Icon name={kind.icon} color={undone ? M.grey[500] : kind.color} /></View>
        <Col flex={1} gap={2} style={{ minWidth: 0 }}>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            <Txt v="bodyLarge" weight="600" color={text}>{tr(kind.ar, kind.en)}</Txt>
            <Txt v="bodySmall" color={theme.sub}>{`• ${fmtTime(new Date(item.createdAt))}`}</Txt>
            {undone ? <Row gap={4} style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.sm, backgroundColor: alpha(M.orange[500], 0.2) }}><Icon name="refresh" size={12} color={M.orange[500]} /><Txt v="bodySmall" weight="600" color={M.orange[500]}>{tr('مسترجعة', 'Reversed')}</Txt></Row> : null}
          </Row>
          {item.customerName !== null ? <Txt v="bodyMedium" color={theme.sub}>{item.customerName}</Txt> : null}
          {item.description !== null ? <Txt v="bodySmall" color={theme.sub} lines={2}>{describe(item.description)}</Txt> : null}
        </Col>
        <Col gap={4} style={{ alignItems: 'flex-end' }}>
          <Txt v="bodyLarge" weight="700" color={text}>{formatMoney(item.amount)}</Txt>
          <Row gap={4} style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: alpha(profit, 0.1) }}><Icon name="arrow_upward" size={12} color={profit} /><Txt v="bodySmall" weight="600" color={profit}>{formatMoney(item.profit)}</Txt></Row>
          <Button dense testID={`toggle-${item.type}`} kind="outlined" color={action} textColor={action} style={{ minHeight: 32, paddingVertical: 2, marginTop: 4 }} label={undone ? tr('إلغاء الاسترجاع', 'Undo Reversal') : tr('استرجاع', 'Reverse')} onPress={onToggle} />
        </Col>
      </Row>
    </AppCard>
  );
}

export function TransactionsScreen() {
  const { tr } = useT();
  const theme = useTheme();
  const [day, setDay] = useState(() => new Date());
  const period = useMemo(() => ({ from: startOfDay(day).getTime(), to: endOfDay(day).getTime() }), [day]);
  const items = useQuery((d) => transactions(d, period), [period]);
  const breakdown = useQuery((d) => profitBreakdown(d, period), [period]);
  const counted = items.filter((x) => x.status === 'normal');

  const toggle = async (x: Transaction) => {
    const undo = x.status === 'reversed';
    const ok = await confirmDialog(undo ? {
      title: tr('إلغاء الاسترجاع', 'Undo Reversal'), confirm: tr('تأكيد', 'Confirm'), color: M.blue[500],
      message: tr('هل تريد إلغاء استرجاع هذه العملية؟ سيتم إعادة حالتها وحساباتها السابقة.', 'Do you want to undo this reversal? The transaction state and linked balances will be restored.'),
    } : {
      title: tr('تأكيد الاسترجاع', 'Confirm Reversal'), confirm: tr('تأكيد', 'Confirm'), color: M.orange[500],
      message: tr('هل أنت متأكد من استرجاع هذه العملية؟ سيتم خصم أرباحها من التقارير.', 'Are you sure you want to reverse this transaction? Its profits will be deducted from reports.'),
    });
    if (!ok) return;
    const done = await db.tx((tx) => (undo ? undoReverse : reverse)(tx, x.id, x.type)).catch(() => false);
    if (done) snack(undo ? tr('تم إلغاء الاسترجاع بنجاح', 'Reversal undone successfully') : tr('تم استرجاع العملية بنجاح', 'Transaction reversed successfully'), { color: M.green[500] });
    else snack(undo ? tr('فشل إلغاء الاسترجاع', 'Failed to undo reversal') : tr('فشل استرجاع العملية', 'Failed to reverse transaction'), { color: M.red[500] });
  };

  const choose = async () => {
    const picked = await pickDate({ initial: day, first: new Date(2020, 0, 1), last: new Date() });
    if (picked) setDay(picked);
  };

  const head = (
    <Col gap={16} style={{ paddingBottom: 8 }}>
      <Row gap={16}>
        <Col flex={1} gap={4}><Txt v="h2" color={theme.heading}>{tr('جميع المعاملات', 'All Transactions')}</Txt><Txt v="bodyMedium" color={theme.sub}>{tr('عرض جميع العمليات والمبيعات', 'View all operations and sales')}</Txt></Col>
        <AppCard padding={12} onPress={() => void choose()}>
          <Row gap={8}><Icon name="calendar_today" size={20} color={theme.heading} /><Txt v="bodyLarge" weight="600" color={theme.heading}>{fmtDate(day)}</Txt><Icon name="arrow_drop_down" color={theme.heading} /></Row>
        </AppCard>
      </Row>
      <Grid columns={(w) => (w < 600 ? 1 : w < 900 ? 2 : 3)}>
        <Summary label={tr('إجمالي المعاملات', 'Total Transactions')} value={`${items.length}`} icon="receipt_long" color={M.blue[500]} />
        <Summary label={tr('إجمالي الإيرادات', 'Total Revenue')} value={formatMoney(sum(counted, (x) => x.amount))} icon="attach_money" color={M.green[500]} />
        <Summary label={tr('إجمالي الأرباح', 'Total Profit')} value={formatMoney(sum(counted, (x) => x.profit))} icon="trending_up" color="#FFC107" />
      </Grid>
      <Breakdown b={breakdown} />
    </Col>
  );

  return (
    <Screen title={tr('سجل المعاملات', 'Transactions History')}>
      <FlatList
        data={items} keyExtractor={(x) => `${x.type}-${x.id}`} renderItem={({ item }) => <Card item={item} onToggle={() => void toggle(item)} />}
        contentContainerStyle={{ width: '100%', maxWidth: 1400, alignSelf: 'center', padding: 24, gap: 10 }} ListHeaderComponent={head}
        ListEmptyComponent={
          <Col gap={6} style={{ alignItems: 'center' }}>
            <Icon name="inbox_outlined" size={64} color={theme.sub} />
            <Txt v="bodyLarge" color={theme.sub}>{tr('لا توجد معاملات', 'No transactions')}</Txt>
            <Txt v="bodyMedium" color={theme.sub}>{tr('لا توجد معاملات في هذا التاريخ', 'No transactions on this date')}</Txt>
          </Col>
        }
      />
    </Screen>
  );
}
