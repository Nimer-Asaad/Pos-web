import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { create } from 'zustand';

import { startOfDay } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney, moneyInput, roundHalfAway } from '@/core/money';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import type { Row as DbRow } from '@/data/schema';
import { alpha, C, M } from '@/design/tokens';
import { dailyInventory, inventoryProviders, saveDailyInventory, serviceTotals } from '@/domain/services';
import { AppCard, Button, Col, Divider, IconButton, Row, Screen, Txt } from '@/ui/basic';
import { Field, pickDate } from '@/ui/forms';
import { snack } from '@/ui/overlay';

const useDay = create(() => ({ day: startOfDay(new Date()) }));
/** Here a comma separates thousands. */
const amount = (text: string) => roundHalfAway((Number(text.replace(/,/g, '')) || 0) * 100);
const plain = (cents: number) => (cents / 100).toFixed(2);

type Props = { provider: string; label: string; day: Date; saved?: DbRow<'serviceDailyInventory'>; sales: number; profit: number };

function ProviderCard({ provider, label, day, saved, sales, profit }: Props) {
  const { tr } = useT();
  const theme = useTheme();
  const [opening, setOpening] = useState(moneyInput(saved?.openingBalanceCents ?? 0));
  const [closing, setClosing] = useState(moneyInput(saved?.closingBalanceCents ?? 0));
  const [notes, setNotes] = useState(saved?.notes ?? '');
  const expected = amount(opening) - sales;
  const difference = amount(closing) - expected;
  const isSaved = saved !== undefined && saved.openingBalanceCents === amount(opening) && saved.closingBalanceCents === amount(closing);

  const save = async () => {
    try {
      await db.tx((tx) => saveDailyInventory(tx, { day, provider, opening: amount(opening), closing: amount(closing), notes }));
      snack(tr(`تم حفظ جرد ${label}`, `Inventory saved for ${label}`));
    } catch (e) {
      snack(tr(`خطأ في الحفظ: ${String(e)}`, `Save error: ${String(e)}`));
    }
  };

  const box = (title: string, color: string, value: string | { testID: string; text: string; onChange: (v: string) => void }, textColor?: string) => (
    <Col flex={1} gap={4} style={{ padding: 8, borderRadius: 8, borderWidth: 1, borderColor: theme.dark ? theme.border : 'rgba(0,0,0,0.12)', backgroundColor: alpha(color, 0.15) }}>
      <Txt size={12} weight="700" color={theme.sub}>{title}</Txt>
      {typeof value === 'string' ? <Txt size={16} weight="700" color={textColor}>{value}</Txt> : <Field bare dense money testID={value.testID} value={value.text} onChange={value.onChange} />}
    </Col>
  );
  const tone = difference === 0 ? M.grey[500] : difference < 0 ? C.red500 : M.blue[500];
  return (
    <AppCard>
      <Row gap={8}>
        <Txt v="mTitleMedium" weight="700" lines={1} style={{ flex: 1 }}>{label}</Txt>
        <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4, borderWidth: 1, borderColor: C.green500, backgroundColor: alpha(C.green500, 0.1) }}>
          <Txt weight="700" color={C.green500}>{`${tr('الربح', 'Profit')}: ${formatMoney(profit)}`}</Txt>
        </View>
      </Row>
      <Divider style={{ marginVertical: 8 }} />
      <Col gap={8}>
        <Row gap={8} style={{ alignItems: 'stretch' }}>
          {box(tr('الرصيد الافتتاحي', 'Opening Balance'), M.blue[300], { testID: `opening-${provider}`, text: opening, onChange: setOpening })}
          {box(tr('المبيعات', 'Sales'), M.orange[300], formatMoney(sales))}
        </Row>
        <Row gap={8} style={{ alignItems: 'stretch' }}>
          {box(tr('المتوقع إغلاقه', 'Expected Closing'), M.purple[300], plain(expected))}
          {box(tr('الرصيد الحالي', 'Current Balance'), M.green[300], { testID: `closing-${provider}`, text: closing, onChange: setClosing })}
        </Row>
        <Row>{box(tr('الفرق (عجز / زيادة)', 'Difference (Deficit / Surplus)'), tone, plain(difference), difference === 0 ? undefined : tone)}</Row>
        <Field dense label={tr('ملاحظات', 'Notes')} value={notes} onChange={setNotes} />
      </Col>
      <Button testID={`inventory-save-${provider}`} style={{ marginTop: 16 }} icon="save" color={isSaved ? M.grey[500] : C.blue600} label={tr('حفظ الجرد', 'Save Inventory')} onPress={() => void save()} />
    </AppCard>
  );
}

export function DailyInventoryScreen() {
  const { tr } = useT();
  const { day } = useDay();
  const [width, setWidth] = useState(0);
  const saved = useQuery((d) => dailyInventory(d, day), [day]);
  const totals = useQuery((d) => serviceTotals(d, day), [day]);
  const perRow = Math.max(1, Math.ceil(width / (450 + 16)));
  const pick = async () => {
    const picked = await pickDate({ initial: day, first: new Date(2024, 0, 1), last: new Date() });
    if (picked) useDay.setState({ day: startOfDay(picked) });
  };
  return (
    <Screen title={tr('جرد الخدمات اليومي', 'Daily Services Inventory')} actions={<IconButton icon="calendar_today" label={tr('اختيار التاريخ', 'Select date')} onPress={() => void pick()} />}>
      <ScrollView onLayout={(e) => setWidth(e.nativeEvent.layout.width - 32)} contentContainerStyle={{ padding: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
        {width > 0 ? Object.entries(inventoryProviders).map(([provider, [ar, en]]) => (
          <View key={provider} style={{ width: (width - 16 * (perRow - 1)) / perRow }}>
            <ProviderCard key={day.getTime()} provider={provider} label={tr(ar, en)} day={day} saved={saved.find((r) => r.provider === provider)} {...(totals.get(provider) ?? { sales: 0, profit: 0 })} />
          </View>
        )) : null}
      </ScrollView>
    </Screen>
  );
}
