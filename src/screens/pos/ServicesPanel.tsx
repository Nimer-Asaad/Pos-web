import { useState } from 'react';
import { ScrollView } from 'react-native';

import { fmtTime } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney, parseMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { M } from '@/design/tokens';
import { db, useQuery } from '@/data/db';
import { openDrawer, serviceMargin, serviceTypeOf, todayServices, type PlatformType } from '@/domain/services';
import { AppCard, Button, Col, ListItem, Row, Txt } from '@/ui/basic';
import { Chip, Field, Segmented } from '@/ui/forms';
import { snack } from '@/ui/overlay';
import type { ServiceLine } from './cart';
import { ProfitBox } from './ProfitBox';
import { TelelinkForm } from './TelelinkForm';

const providers = { websites: ['telelink', 'platform', 'fawry', 'farahnet'], palpay: ['electricity', 'mada', 'other'] } as const;
type Category = keyof typeof providers;

const labels: Record<string, [string, string]> = {
  telelink: ['تيليلينك', 'Telelink'], platform: ['المنصة الإلكترونية', 'E-Platform'], fawry: ['فوري', 'Fawry'], farahnet: ['فرح نت', 'FarahNet'],
  electricity: ['كهرباء', 'Electricity'], mada: ['مدى', 'Mada'], other: ['خدمة أخرى', 'Other Service'],
};
const platformLabels: Record<PlatformType, [string, string]> = { balance: ['رصيد', 'Balance'], bundle: ['حزم', 'Bundles'], roaming: ['تجوال', 'Roaming'] };

export function ServicesPanel({ onAdd }: { onAdd: (s: Omit<ServiceLine, 'id'>) => void }) {
  const { tr } = useT();
  const theme = useTheme();
  const [category, setCategory] = useState<Category>('websites');
  const [provider, setProvider] = useState<string>('telelink');
  const [platform, setPlatform] = useState<PlatformType>('balance');
  const [search, setSearch] = useState('');
  const [customName, setCustomName] = useState('');
  const [amountText, setAmount] = useState('');
  const [customer, setCustomer] = useState('');
  const [notes, setNotes] = useState('');
  const recent = useQuery((d) => todayServices(d, 10));

  const label = (p: string) => (labels[p] ? tr(...labels[p]) : p);
  const q = search.trim().toLowerCase();
  const shown = providers[category].filter((p) => label(p).toLowerCase().includes(q) || p.includes(q));
  const margin = serviceMargin(parseMoney(amountText), serviceTypeOf(category, provider, platform));

  const added = () => snack(tr('تمت إضافة الخدمة للسلة', 'Service added to cart'), { ms: 2000 });

  const submit = () => {
    if (!margin) return snack(tr('يجب إدخال مبلغ صحيح', 'Must enter valid amount'));
    const name = provider === 'other' ? customName.trim() : provider === 'platform' ? `${label(provider)} - ${tr(...platformLabels[platform])}` : label(provider);
    if (!name) return snack(tr('يجب إدخال اسم الخدمة', 'Must enter service name'));
    onAdd({ category, provider, providerLabel: name, amount: parseMoney(amountText), profit: margin.profit, notes: notes || null, customerName: customer.trim() || null });
    setAmount('');
    setNotes('');
    setCustomer('');
    setCustomName('');
    if (margin.warning) snack(margin.loss ? tr('العملية خسارة، التكلفة أعلى من المبلغ', margin.warning) : tr('الربح قليل جداً (أقل من شيكل)', margin.warning), { color: margin.loss ? M.red[500] : M.orange[500], ms: 3000 });
    else added();
  };

  const openCash = async () => {
    try {
      await db.tx((tx) => openDrawer(tx, notes || null));
      snack(tr('تم فتح الكاش', 'Cash drawer opened'), { ms: 2000 });
    } catch (e) {
      snack(`${tr('خطأ', 'Error')}: ${String(e)}`);
    }
  };

  return (
    <AppCard padding={0} style={{ flex: 1, marginHorizontal: 16, marginTop: 8, marginBottom: 16 }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }} gap={8}>
          <Txt v="mTitleLarge" weight="700">{tr('الخدمات والصندوق', 'Services and Drawer')}</Txt>
          <Button kind="outlined" dense icon="money_off" label={tr('فتح الكاش', 'Open Drawer')} onPress={() => void openCash()} />
        </Row>
        <Segmented
          value={category}
          onChange={(c) => { setCategory(c); setProvider(providers[c][0]); }}
          options={[{ value: 'websites', label: tr('مواقع إلكترونية', 'Websites') }, { value: 'palpay', label: tr('بال باي', 'PAL Payment') }]}
        />
        <Field dense label={tr('بحث عن خدمة', 'Search for service')} value={search} onChange={setSearch} />
        <Col gap={8}>
          <Txt v="labelMedium">{tr('الخدمة', 'Service')}</Txt>
          {shown.length ? (
            <Row gap={10} style={{ flexWrap: 'wrap' }}>{shown.map((p) => <Chip key={p} label={label(p)} selected={p === provider} onPress={() => setProvider(p)} />)}</Row>
          ) : <Txt color={theme.sub}>{tr('لا توجد نتائج', 'No results')}</Txt>}
        </Col>
        {provider === 'other' ? <Field dense label={tr('اسم الخدمة', 'Service Name')} value={customName} onChange={setCustomName} /> : null}
        {provider === 'platform' ? (
          <Col gap={8}>
            <Txt v="labelMedium">{tr('نوع شحن المنصة', 'Platform Charge Type')}</Txt>
            <Segmented value={platform} onChange={setPlatform} options={[
              { value: 'balance', label: tr('رصيد 3%', 'Balance 3%') }, { value: 'bundle', label: tr('حزم 3.26%', 'Bundles 3.26%') }, { value: 'roaming', label: tr('تجوال 4.39%', 'Roaming 4.39%') },
            ]} />
          </Col>
        ) : null}
        {provider === 'telelink' ? <TelelinkForm onAdd={onAdd} /> : (
          <Col gap={16}>
            <Field testID="service-amount" money dense label={tr('المبلغ (₪)', 'Amount (₪)')} value={amountText} onChange={setAmount} />
            {margin ? (
              <ProfitBox
                title={tr('معلومات الربح', 'Profit Info')}
                tone={margin.loss ? M.red[500] : margin.low ? M.orange[500] : M.green[500]}
                lines={[
                  { label: tr('التكلفة', 'Cost'), value: formatMoney(parseMoney(amountText) - margin.profit), color: M.grey[500] },
                  { label: tr('الربح المتوقع', 'Expected Profit'), value: formatMoney(margin.profit), color: margin.loss ? M.red[500] : margin.low ? M.orange[500] : M.green[500], strong: true },
                  { label: tr('نسبة الربح', 'Profit %'), value: `${margin.percent.toFixed(2)}%`, color: M.cyan[500], strong: true },
                ]}
              />
            ) : null}
            <Field dense label={tr('اسم العميل (اختياري)', 'Customer Name (Optional)')} value={customer} onChange={setCustomer} />
            <Field dense lines={2} label={tr('ملاحظات (اختيارية)', 'Notes (Optional)')} value={notes} onChange={setNotes} />
            <Button testID="service-add" icon="check" label={tr('إضافة للسلة', 'Add to Cart')} onPress={submit} />
          </Col>
        )}
        <Col gap={10}>
          <Txt v="mTitleSmall" weight="700">{tr('آخر العمليات', 'Recent Transactions')}</Txt>
          <ScrollView style={{ height: 120 }} nestedScrollEnabled contentContainerStyle={{ flexGrow: 1 }}>
            {recent.length ? recent.map((t) => (
              <ListItem
                key={t.id}
                dense
                padding={0}
                title={<Txt v="labelMedium">{`${t.category} • ${t.provider === 'electricity' || t.provider === 'mada' ? t.provider : t.serviceType} • ${t.providerLabel ?? label(t.provider)}`}</Txt>}
                subtitle={<Txt v="labelSmall" lines={1}>{t.customerName ?? tr('بدون عميل', 'No customer')}</Txt>}
                trailing={
                  <Col style={{ alignItems: 'flex-end' }}>
                    <Txt v="labelMedium" weight="700">{formatMoney(t.amountCents)}</Txt>
                    <Row>
                      {(t.profitCents ?? 0) > 0 ? <Txt v="labelSmall" size={10} color={M.green[500]}>{`(${formatMoney(t.profitCents!)}) `}</Txt> : null}
                      <Txt v="labelSmall">{fmtTime(new Date(t.createdAt))}</Txt>
                    </Row>
                  </Col>
                }
              />
            )) : (
              <Col flex={1} style={{ alignItems: 'center', justifyContent: 'center' }}><Txt color={theme.sub}>{tr('لا توجد عمليات اليوم', 'No transactions today')}</Txt></Col>
            )}
          </ScrollView>
        </Col>
        <Button kind="text" style={{ alignSelf: 'center' }} label={tr('عرض الكل', 'View All')} onPress={() => snack(tr('سيتم إضافة صفحة التفاصيل قريباً', 'Details page coming soon'))} />
      </ScrollView>
    </AppCard>
  );
}
