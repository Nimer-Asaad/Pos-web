import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { addDays, endOfDay, startOfDay } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney, roundHalfAway } from '@/core/money';
import { useQuery } from '@/data/db';
import { alpha, C, M } from '@/design/tokens';
import { allProfits, inMaintenance, profitBreakdown, repairsProfit, salesSummary, sideRevenueProfit, topParts, withdrawnCapital } from '@/domain/reports';
import type { Period } from '@/domain/util';
import { AppCard, Col, Divider, Icon, Row, Screen, Txt, type IconName } from '@/ui/basic';
import { pickDateRange, Select } from '@/ui/forms';
import { Grid } from '@/ui/Grid';

type Filter = 'today' | 'last7' | 'thisMonth' | 'custom';

function period(filter: Filter, custom: [Date, Date] | null): Period {
  const now = new Date();
  const [from, to] = filter === 'last7' ? [addDays(now, -6), now]
    : filter === 'thisMonth' ? [new Date(now.getFullYear(), now.getMonth(), 1), now]
    : filter === 'custom' && custom ? custom : [now, now];
  return { from: startOfDay(from).getTime(), to: endOfDay(to).getTime() };
}

function Stat({ title, value, icon, color }: { title: string; value: string; icon: IconName; color: string }) {
  return (
    <AppCard style={{ height: '100%', justifyContent: 'space-between' }}>
      <View style={{ alignSelf: 'flex-start', padding: 8, borderRadius: 8, backgroundColor: alpha(color, 0.1) }}><Icon name={icon} color={color} /></View>
      <Col gap={4}><Txt v="mHeadlineSmall" weight="700" lines={1}>{value}</Txt><Txt color={M.grey[600]}>{title}</Txt></Col>
    </AppCard>
  );
}

export function ReportsScreen() {
  const { t, tr } = useT();
  const [filter, setFilter] = useState<Filter>('today');
  const [custom, setCustom] = useState<[Date, Date] | null>(null);
  const [width, setWidth] = useState(0);
  const data = useQuery((d) => {
    const p = period(filter, custom);
    return {
      sales: salesSummary(d, p), profit: profitBreakdown(d, p).totalProfit, repairs: repairsProfit(d, p), side: sideRevenueProfit(d, p),
      all: allProfits(d, p), devices: inMaintenance(d), capital: withdrawnCapital(d, p), parts: topParts(d, p).slice(0, 5),
    };
  }, [filter, custom]);

  const change = async (next: Filter) => {
    if (next === 'custom') {
      const range = await pickDateRange({ initialRange: custom ?? undefined, first: new Date(2020, 0, 1), last: new Date() });
      if (!range) return;
      setCustom(range);
    }
    setFilter(next);
  };

  const { sales } = data;
  const payment = (label: string, amount: number, color: string) => (
    <Row gap={12} style={{ paddingVertical: 8 }}>
      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color }} />
      <Txt style={{ flex: 1 }}>{label}</Txt>
      <Txt weight="700">{formatMoney(amount)}</Txt>
    </Row>
  );
  const wide = width >= 900;
  return (
    <Screen title={t('reports')}>
      <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 1400, alignSelf: 'center', padding: 24, gap: 24 }}>
        <Row gap={16} style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Col><Txt v="mHeadlineSmall">{t('reportsAndStats')}</Txt><Txt color={M.grey[600]}>{t('overview')}</Txt></Col>
          <Select<Filter> testID="reports-filter" style={{ minWidth: 180 }} value={filter} onChange={(f) => void change(f)} options={[
            { value: 'today', label: t('today') }, { value: 'last7', label: t('last7Days') }, { value: 'thisMonth', label: t('thisMonth') }, { value: 'custom', label: t('customRange') },
          ]} />
        </Row>
        <Grid columns={(w) => (w < 800 ? 1 : w < 1200 ? 2 : 4)} ratio={width < 800 ? 2.4 : 1.6}>
          <Stat title={t('totalSales')} value={formatMoney(sales.total)} icon="attach_money" color={C.blue600} />
          <Stat title={t('estimatedProfit')} value={formatMoney(data.profit)} icon="trending_up" color={M.green[500]} />
          <Stat title={tr('أرباح الصيانة', 'Repair Profit')} value={formatMoney(data.repairs)} icon="build_circle" color={M.orange[500]} />
          <Stat title={tr('الربح الجانبي', 'Side Revenue Profit')} value={formatMoney(data.side)} icon="account_balance_wallet" color={M.teal[500]} />
          <Stat title={tr('جميع الأرباح', 'All Profits')} value={formatMoney(data.all)} icon="account_balance_wallet" color="#3F51B5" />
          <Stat title={tr('جميع الأرباح ÷ 3', 'All Profits / 3')} value={formatMoney(roundHalfAway(data.all / 3))} icon="pie_chart_outline" color="#673AB7" />
          <Stat title={tr('عدد أجهزة الصيانة', 'Maintenance Devices')} value={`${data.devices}`} icon="build" color={M.purple[500]} />
          <Stat title={tr('رأس مال القطع المسحوبة', 'Withdrawn Parts Capital')} value={formatMoney(data.capital)} icon="store" color={M.teal[500]} />
          <Stat title={t('invoiceCount')} value={`${sales.count}`} icon="receipt" color={M.orange[500]} />
        </Grid>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'flex-start' : 'stretch', gap: wide ? 24 : 16 }}>
          <AppCard style={wide ? { flex: 3 } : undefined}>
            <Txt v="mTitleMedium" style={{ marginBottom: 16 }}>{t('salesDetails')}</Txt>
            {payment(`${t('cash')} (Cash)`, sales.cash, M.green[500])}
            {payment(`${t('card')} (Card)`, sales.card, M.blue[500])}
            {payment(`${t('transfer')} (Transfer)`, sales.transfer, M.purple[500])}
            {payment(`${t('credit')} (Credit)`, sales.credit, M.orange[500])}
          </AppCard>
          <AppCard style={wide ? { flex: 2 } : undefined}>
            <Txt v="mTitleMedium" style={{ marginBottom: 16 }}>{t('topRepairParts')}</Txt>
            {data.parts.length ? data.parts.map((p, i) => (
              <View key={p.productId}>
                {i ? <Divider /> : null}
                <Row gap={16} style={{ minHeight: 56 }}>
                  <Txt v="mBodyLarge" lines={2} style={{ flex: 1 }}>{p.name}</Txt>
                  <View style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: alpha(C.blue600, 0.1) }}><Txt>{`${p.qty}`}</Txt></View>
                </Row>
              </View>
            )) : <Txt center>{tr('لا توجد بيانات', 'No data')}</Txt>}
          </AppCard>
        </View>
      </ScrollView>
    </Screen>
  );
}
