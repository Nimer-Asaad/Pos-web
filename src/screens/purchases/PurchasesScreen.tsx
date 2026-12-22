import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { create } from 'zustand';

import { addDays, fmtDate, fmtDateTime } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import { alpha, C, M } from '@/design/tokens';
import { listSuppliers, purchasesList, type LedgerEntry } from '@/domain/suppliers';
import { sum } from '@/domain/util';
import { AppCard, Button, Col, Icon, IconButton, Row, Screen, Txt, type IconName } from '@/ui/basic';
import { DataTable } from '@/ui/DataTable';
import { Field, pickDateRange } from '@/ui/forms';
import { snack } from '@/ui/overlay';
import { newPurchase } from './NewPurchase';
import { showPurchase } from './PurchaseDetails';
import { addSupplierPayment, showSupplierPayment } from './SupplierPayment';

const none = { supplier: '', range: null };
const useFilter = create<{ supplier: string; range: { from: Date; to: Date } | null }>(() => none);

const open = (e: LedgerEntry) => void (e.type === 'purchase' ? showPurchase(e.id) : showSupplierPayment(e));

function EntryCard({ e }: { e: LedgerEntry }) {
  const { tr } = useT();
  const paying = e.type === 'payment';
  const left = e.total - e.paid;
  const [icon, color]: [IconName, string] = paying ? ['payment', M.green[700]] : ['shopping_cart_checkout', C.blue600];
  const done = paying || left <= 0;
  return (
    <AppCard onPress={() => open(e)}>
      <Row gap={16}>
        <View style={{ padding: 12, borderRadius: 8, backgroundColor: paying ? M.green[100] : alpha(C.blue600, 0.1) }}><Icon name={icon} color={color} /></View>
        <Col flex={1} gap={2} style={{ minWidth: 0 }}>
          <Txt size={15} weight="700">{paying ? tr('دفعة للمورد', 'Payment to Supplier') : e.invoiceNumber ?? tr('بدون رقم', 'No Invoice #')}</Txt>
          {e.supplierName !== null ? <Txt size={paying ? 13 : 12} color={M.grey[600]}>{e.supplierName}</Txt> : null}
          {e.description ? <Txt size={11} lines={1} color={M.grey[600]}>{e.description}</Txt> : null}
          <Row gap={4}><Icon name="access_time" size={14} color={M.grey[600]} /><Txt size={12} color={M.grey[600]}>{fmtDateTime(new Date(e.createdAt))}</Txt></Row>
        </Col>
        <Col gap={4} style={{ alignItems: 'flex-end' }}>
          <Txt size={16} weight="700" color={color}>{formatMoney(e.total)}</Txt>
          <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4, backgroundColor: done ? M.green[100] : M.orange[100] }}>
            <Txt size={12} weight="700" color={done ? M.green[700] : M.orange[700]}>{paying ? 'مدفوع' : done ? 'مدفوعة' : `متبقي: ${formatMoney(left)}`}</Txt>
          </View>
        </Col>
      </Row>
    </AppCard>
  );
}

/** What a filter shows: totals of the invoices, then every entry in a table. */
function Report({ entries }: { entries: LedgerEntry[] }) {
  const { tr } = useT();
  const invoices = entries.filter((e) => e.type === 'purchase');
  const [total, paid] = [sum(invoices, (e) => e.total), sum(invoices, (e) => e.paid)];
  const figure = (label: string, cents: number, color: string = C.blue600) => <Col flex={1} gap={4}><Txt size={11} color={M.grey[600]}>{label}</Txt><Txt size={16} weight="700" color={color}>{formatMoney(cents)}</Txt></Col>;
  return (
    <AppCard style={{ flex: 1, gap: 16 }}>
      <Row gap={8}>
        <Icon name="table_chart" color={C.blue600} />
        <Txt v="mTitleMedium" weight="700" style={{ flex: 1 }}>{tr('جدول التفاصيل', 'Details Table')}</Txt>
        <Txt size={12} color={M.grey[600]}>{tr(`عدد السجلات: ${entries.length}`, `Records: ${entries.length}`)}</Txt>
      </Row>
      <Row gap={8} style={{ padding: 16, borderRadius: 8, borderWidth: 1, borderColor: alpha('#607D8B', 0.18), backgroundColor: alpha('#607D8B', 0.08) }}>
        {figure(tr('إجمالي المشتريات', 'Total purchases'), total)}
        {figure(tr('المدفوع', 'Paid'), paid)}
        {figure(tr('كم بدو مني', 'Amount owed'), total - paid, M.red[400])}
      </Row>
      <DataTable rows={entries} keyOf={(e) => e.id} onPress={open} rowHeight={48} columns={[
        { key: 'date', title: tr('التاريخ', 'Date'), flex: 2, min: 130, cell: (e) => fmtDateTime(new Date(e.createdAt)) },
        { key: 'supplier', title: tr('المورد', 'Supplier'), flex: 2, min: 100, cell: (e) => e.supplierName ?? '-' },
        { key: 'type', title: tr('النوع', 'Type'), flex: 1, min: 60, cell: (e) => (e.type === 'purchase' ? tr('فاتورة', 'Invoice') : tr('دفعة', 'Payment')) },
        { key: 'ref', title: tr('المرجع', 'Reference'), flex: 2, min: 120, cell: (e) => (e.type === 'purchase' ? e.invoiceNumber : e.description) || '-' },
        { key: 'total', title: tr('الإجمالي', 'Total'), flex: 1, min: 80, cell: (e) => formatMoney(e.total) },
        { key: 'paid', title: tr('المدفوع', 'Paid'), flex: 1, min: 80, cell: (e) => formatMoney(e.paid) },
        { key: 'left', title: tr('المتبقي', 'Remaining'), flex: 1, min: 80, cell: (e) => (e.type === 'purchase' ? formatMoney(e.total - e.paid) : '-') },
        { key: 'open', title: tr('عرض', 'Open'), flex: 0.5, min: 40, cell: () => <Icon name="open_in_new" /> },
      ]} />
    </AppCard>
  );
}

export function PurchasesScreen() {
  const { tr } = useT();
  const theme = useTheme();
  const { supplier, range } = useFilter();
  const [width, setWidth] = useState(1200);
  const entries = useQuery((d) => purchasesList(d, { supplier, range }), [supplier, range]);
  const filtered = !!supplier.trim() || range !== null;
  const stack = width < 700;

  const pickRange = async () => {
    const picked = await pickDateRange({ initialRange: range ? [range.from, range.to] : undefined, first: new Date(2020, 0, 1), last: addDays(new Date(), 365) });
    if (picked) useFilter.setState({ range: { from: picked[0], to: picked[1] } });
  };
  const pay = () => {
    const suppliers = listSuppliers(db, '', 100);
    if (!suppliers.length) return snack(tr('لا يوجد موردين. أضف مورد أولاً', 'No suppliers found. Add a supplier first'));
    void addSupplierPayment(suppliers);
  };
  const dates = range && ([fmtDate(range.from), fmtDate(range.to)] as const);

  return (
    <Screen title={tr('فواتير المشتريات', 'Purchase Invoices')}>
      <Col flex={1} gap={16} style={{ width: '100%', maxWidth: 1200, alignSelf: 'center', padding: 16, minHeight: 0 }}>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: stack ? 'column' : 'row', alignItems: stack ? 'stretch' : 'center', gap: stack ? 8 : 16 }}>
          <AppCard style={{ flex: stack ? undefined : 1, paddingVertical: 0 }}>
            <Row gap={12}>
              <Icon name="search" color={theme.sub} />
              <Field bare testID="purchases-supplier" style={{ flex: 1 }} hint={tr('فلتر باسم المورد', 'Filter by supplier name')} value={supplier} onChange={(v) => useFilter.setState({ supplier: v })} />
              {supplier.trim() ? <IconButton icon="clear" label={tr('مسح', 'Clear')} onPress={() => useFilter.setState({ supplier: '' })} /> : null}
            </Row>
          </AppCard>
          <Button style={{ flex: stack ? undefined : 1 }} kind="outlined" icon="date_range" onPress={() => void pickRange()} label={dates ? tr(`من ${dates[0]} إلى ${dates[1]}`, `From ${dates[0]} to ${dates[1]}`) : tr('اختر من/إلى', 'Select date range')} />
          {filtered ? <Button icon="clear" label={tr('مسح الفلاتر', 'Clear Filters')} onPress={() => useFilter.setState(none)} /> : null}
        </View>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          <Icon name="shopping_cart_checkout" size={20} color={C.blue600} />
          <Txt v="mTitleMedium" weight="700" style={{ flexGrow: 1 }}>{tr('قائمة فواتير المشتريات', 'Purchases List')}</Txt>
          <Button testID="payment-add" kind="gradient" icon="payment" label={tr('إضافة دفعة', 'Add Payment')} onPress={pay} />
          <Button testID="purchase-add" kind="gradient" icon="add" label={tr('فاتورة جديدة', 'New Purchase')} onPress={() => void newPurchase()} />
        </Row>
        {!entries.length ? (
          <AppCard style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
            <Icon name="shopping_cart_outlined" size={64} color={M.grey[300]} />
            <Txt size={16} color={M.grey[500]}>{tr('لا توجد فواتير مشتريات', 'No purchase invoices')}</Txt>
          </AppCard>
        ) : filtered ? <Report entries={entries} /> : (
          <FlatList style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }} data={entries} keyExtractor={(e) => e.id} renderItem={({ item }) => <EntryCard e={item} />} />
        )}
      </Col>
    </Screen>
  );
}
