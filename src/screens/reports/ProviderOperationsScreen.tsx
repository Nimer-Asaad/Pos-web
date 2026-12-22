import { useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';

import { addDays, endOfDay, fmtDate, fmtDateTime, sameDay, startOfDay } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { useQuery } from '@/data/db';
import { alpha, C } from '@/design/tokens';
import { operationsOf, type OperationGroup } from '@/domain/reports';
import { sum } from '@/domain/util';
import { AppCard, Button, Col, EmptyState, Icon, IconButton, Row, Screen, Tap, Txt, type IconName } from '@/ui/basic';
import { pickDate } from '@/ui/forms';
import { kinds } from './kinds';

const groups: Record<OperationGroup, { ar: string; en: string; icon: IconName }> = {
  telelink: { ar: 'تيلي لينك', en: 'TeleLink', icon: 'phone_android' },
  platform: { ar: 'المنصة', en: 'Platform', icon: 'language' },
  farahnet: { ar: 'فرح نت', en: 'FarahNet', icon: 'wifi' },
  fawry: { ar: 'فوري', en: 'Fawry', icon: 'flash_on' },
  sales: { ar: 'مبيعات عادية', en: 'Normal Sales', icon: 'receipt_long' },
};

export function ProviderOperationsScreen() {
  const { tr, isAr, describe } = useT();
  const theme = useTheme();
  const [group, setGroup] = useState<OperationGroup>('telelink');
  const [day, setDay] = useState(() => new Date());
  const items = useQuery((d) => operationsOf(d, { from: startOfDay(day).getTime(), to: endOfDay(day).getTime() }, group), [group, day]);
  const isToday = sameDay(day, new Date());
  const { icon, ...name } = groups[group];

  const choose = async () => {
    const picked = await pickDate({ initial: day, first: new Date(2020, 0, 1), last: new Date() });
    if (picked) setDay(picked);
  };

  return (
    <Screen title={tr('عمليات المزودات', 'Providers Operations')}>
      <Col flex={1} gap={16} style={{ width: '100%', maxWidth: 1400, alignSelf: 'center', padding: 24, minHeight: 0 }}>
        <AppCard>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {(Object.keys(groups) as OperationGroup[]).map((key) => {
              const on = key === group;
              const color = on ? '#FFFFFF' : theme.text;
              return (
                <Tap key={key} testID={`ops-${key}`} role="radio" checked={on} label={tr(groups[key].ar, groups[key].en)} onPress={() => setGroup(key)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: on ? C.blue600 : theme.divider, backgroundColor: on ? C.blue600 : undefined }}>
                  <Row gap={8}><Icon name={groups[key].icon} size={18} color={color} /><Txt weight="700" color={color}>{tr(groups[key].ar, groups[key].en)}</Txt></Row>
                </Tap>
              );
            })}
          </ScrollView>
          <Row gap={8} style={{ marginTop: 16, flexWrap: 'wrap' }}>
            <IconButton icon={isAr ? 'chevron_right' : 'chevron_left'} label={tr('اليوم السابق', 'Previous day')} onPress={() => setDay((d) => addDays(d, -1))} />
            <AppCard padding={10} onPress={() => void choose()}><Row gap={10}><Icon name="calendar_today" size={18} /><Txt weight="700">{fmtDate(day)}</Txt></Row></AppCard>
            <IconButton icon={isAr ? 'chevron_left' : 'chevron_right'} label={tr('اليوم التالي', 'Next day')} disabled={isToday} onPress={() => setDay((d) => addDays(d, 1))} />
            <Button dense kind="outlined" label={tr('اليوم', 'Today')} disabled={isToday} onPress={() => setDay(new Date())} />
          </Row>
        </AppCard>
        {items.length ? (
          <>
            <AppCard>
              <Row gap={10}>
                <Icon name={icon} color={C.blue600} />
                <Txt v="mTitleMedium" weight="700" style={{ flex: 1 }}>{tr(name.ar, name.en)}</Txt>
                <Txt v="mTitleMedium" weight="700" color={C.blue600}>{`${tr('المجموع', 'Total')}: ${formatMoney(sum(items, (x) => x.amount))}`}</Txt>
              </Row>
            </AppCard>
            <FlatList style={{ flex: 1 }} contentContainerStyle={{ gap: 10 }} data={items} keyExtractor={(x) => `${x.type}-${x.id}`} renderItem={({ item: x }) => (
              <AppCard>
                <Row gap={16}>
                  <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(kinds[x.type].color, 0.15) }}><Icon name={kinds[x.type].icon} color={kinds[x.type].color} /></View>
                  <Col flex={1} style={{ minWidth: 0 }}>
                    <Txt v="mBodyLarge" weight="700">{x.customerName?.trim() ? x.customerName : tr('بدون اسم', 'No Name')}</Txt>
                    <Txt color={theme.sub} style={{ marginTop: 4 }}>{fmtDateTime(new Date(x.createdAt))}</Txt>
                    {x.description?.trim() ? <Txt color={theme.sub} lines={1}>{describe(x.description)}</Txt> : null}
                  </Col>
                  <Txt v="mTitleMedium" weight="700" color={C.blue600}>{formatMoney(x.amount)}</Txt>
                </Row>
              </AppCard>
            )} />
          </>
        ) : <EmptyState message={tr('لا توجد عمليات', 'No operations found')} subtitle={tr('ما في حركات بهذا اليوم لهذا النوع.', 'No records for this date and selected type.')} />}
      </Col>
    </Screen>
  );
}
