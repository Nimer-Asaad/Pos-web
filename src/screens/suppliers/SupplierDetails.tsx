import { FlatList, useWindowDimensions, View } from 'react-native';

import { fmtDate } from '@/core/dates';
import { useT } from '@/core/i18n';
import { plainMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import type { Supplier } from '@/data/schema';
import { alpha, M } from '@/design/tokens';
import { moveDiscountToPaid, purchaseDetails, purchasePaymentsOf, supplierLedger, supplierSummary, type LedgerEntry } from '@/domain/suppliers';
import { clamp, sum } from '@/domain/util';
import { Button, Col, Divider, Icon, IconButton, Pair, Row, Tap, Txt } from '@/ui/basic';
import { DataTable } from '@/ui/DataTable';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';
import { openRequests } from './RequestsScreen';

function PurchaseBox({ id, close }: { id: string; close: () => void }) {
  const { tr } = useT();
  const details = useQuery((d) => purchaseDetails(d, id), [id]);
  const paymentDiscount = useQuery((d) => sum(purchasePaymentsOf(d, id), (p) => p.discount), [id]);
  if (!details) return <AlertDialog title={tr('تعذر تحميل تفاصيل الفاتورة', 'Could not load invoice details')} actions={<Button kind="text" label={tr('إغلاق', 'Close')} onPress={close} />} />;
  const { purchase: p, lines } = details;
  const remaining = clamp(p.total - p.paid - p.discount - paymentDiscount, 0, p.total);

  const fix = async () => {
    close();
    try {
      await db.tx((tx) => moveDiscountToPaid(tx, p.id));
      snack(tr('تم تحويل مبلغ الخصم إلى المدفوع بنجاح', 'Discount amount moved to paid successfully'), { color: M.green[500] });
    } catch (e) {
      snack(`${tr('تعذر تصحيح الفاتورة', 'Could not fix invoice')}: ${String(e)}`, { color: M.red[500] });
    }
  };

  return (
    <AlertDialog title={`${tr('تفاصيل الفاتورة', 'Invoice details')} #${p.invoiceNumber ?? p.id.slice(0, 8)}`} width={620} actions={<>
      {p.discount > 0 ? <Button kind="text" icon="swap_horiz" label={tr('تحويل الخصم إلى مدفوع', 'Move discount to paid')} onPress={() => void fix()} /> : null}
      <Button kind="text" label={tr('إغلاق', 'Close')} onPress={close} />
    </>}>
      <Txt size={13}>{`${tr('التاريخ', 'Date')}: ${fmtDate(new Date(p.createdAt))}`}</Txt>
      <Txt v="mTitleSmall" weight="700" style={{ marginTop: 10, marginBottom: 6 }}>{tr('الأصناف', 'Items')}</Txt>
      {lines.length ? (
        <DataTable scroll={false} rowHeight={48} rows={lines} keyOf={(l) => l.item.id} columns={[
          { key: 'item', title: tr('الصنف', 'Item'), flex: 3, min: 140, cell: (l) => l.product.name },
          { key: 'qty', title: tr('الكمية', 'Qty'), flex: 1, min: 60, cell: (l) => `${l.item.qty}` },
          { key: 'total', title: tr('المجموع', 'Line total'), flex: 1, min: 80, cell: (l) => plainMoney(l.item.lineTotal) },
        ]} />
      ) : <Txt color={M.grey[600]}>{tr('لا توجد أصناف', 'No items')}</Txt>}
      <Divider style={{ marginVertical: 9 }} />
      <Col gap={6}>
        <Pair label={tr('الإجمالي', 'Total')} value={plainMoney(p.total)} bold />
        <Pair label={tr('المدفوع', 'Paid')} value={plainMoney(p.paid)} bold color={M.green[700]} />
        {p.discount > 0 ? <Pair label={tr('خصم الفاتورة', 'Invoice Discount')} value={plainMoney(p.discount)} bold color={M.teal[700]} /> : null}
        {paymentDiscount > 0 ? <Pair label={tr('خصم الشراء', 'Purchase Discount')} value={plainMoney(paymentDiscount)} bold color={M.teal[700]} /> : null}
        <Pair label={tr('المتبقي', 'Remaining')} value={plainMoney(remaining)} bold color={remaining > 0 ? M.red[700] : M.green[700]} />
      </Col>
    </AlertDialog>
  );
}

function Entry({ e }: { e: LedgerEntry }) {
  const { tr } = useT();
  const day = <Txt size={12} color={M.grey[500]}>{fmtDate(new Date(e.createdAt))}</Txt>;
  if (e.type === 'payment') {
    return (
      <Row gap={12} style={{ paddingVertical: 8 }}>
        <View style={{ padding: 8, borderRadius: 8, backgroundColor: M.green[100] }}><Icon name="payment" size={20} color={M.green[700]} /></View>
        <Col flex={1}>
          <Txt weight="700" color={M.green[700]}>{tr('دفعة', 'Payment')}</Txt>
          {day}
          {e.description ? <Txt size={11} lines={1} color={M.grey[600]}>{e.description}</Txt> : null}
        </Col>
        <Txt weight="700" color={M.green[700]}>{plainMoney(e.total)}</Txt>
      </Row>
    );
  }
  const left = e.total - e.paid;
  return (
    <Tap onPress={() => void showDialog((close) => <PurchaseBox id={e.id} close={() => close()} />)} style={{ paddingVertical: 12, paddingHorizontal: 2, borderRadius: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Col><Txt weight="700">{`${tr('فاتورة', 'Invoice')} #${e.invoiceNumber ?? e.id.slice(0, 8)}`}</Txt>{day}</Col>
        <Col style={{ alignItems: 'flex-end' }}>
          <Txt weight="700">{plainMoney(e.total)}</Txt>
          {left > 0 ? <Txt size={12} color={M.red[600]}>{`${tr('المتبقي', 'Remaining')}: ${plainMoney(left)}`}</Txt> : <Txt size={12} color={M.green[500]}>{tr('مدفوعة', 'Paid')}</Txt>}
        </Col>
      </Row>
      <Txt size={11} color={M.grey[600]} style={{ marginTop: 4 }}>{tr('اضغط لعرض الأصناف', 'Tap to view items')}</Txt>
    </Tap>
  );
}

function Details({ supplier, close }: { supplier: Supplier; close: () => void }) {
  const { tr } = useT();
  const { dark } = useTheme();
  const { height } = useWindowDimensions();
  const summary = useQuery((d) => supplierSummary(d, supplier.id), [supplier.id]);
  const entries = useQuery((d) => supplierLedger(d, supplier.id), [supplier.id]);
  const figure = (value: string, label: string) => <Col style={{ alignItems: 'center' }}><Txt size={18} weight="700">{value}</Txt><Txt size={12}>{label}</Txt></Col>;
  const owes = summary && summary.balance > 0;
  return (
    <AlertDialog width={800} title={<Row style={{ justifyContent: 'space-between' }}><Txt v="mHeadlineSmall" style={{ flex: 1 }}>{supplier.name}</Txt><IconButton icon="close" label={tr('إغلاق', 'Close')} onPress={close} /></Row>}>
      {!summary ? <Txt center>{tr('لا توجد بيانات', 'No data')}</Txt> : (
        <>
          <View style={{ padding: 12, borderRadius: 8, borderWidth: 1, borderColor: M.blue[200], backgroundColor: dark ? alpha(M.blue[500], 0.1) : M.blue[50] }}>
            <Row gap={8} style={{ justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: 8 }}>
              <Txt v="mTitleMedium" weight="700">{tr('معلومات المورد', 'Supplier Info')}</Txt>
              <View style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: owes ? M.red[100] : M.green[100] }}>
                <Txt weight="700" color={owes ? M.red[700] : M.green[700]}>{`${tr('الرصيد', 'Balance')}: ${plainMoney(summary.balance)}`}</Txt>
              </View>
            </Row>
            <Txt>{`${tr('الهاتف', 'Phone')}: ${supplier.phone ?? '-'}`}</Txt>
            <Txt>{`${tr('العنوان', 'Address')}: ${supplier.address ?? '-'}`}</Txt>
            <Row style={{ justifyContent: 'space-around', marginVertical: 10 }}>
              {figure(`${summary.totalInvoices}`, tr('الفواتير', 'Invoices'))}
              {figure(`${summary.totalItems}`, tr('الأصناف', 'Items'))}
              {figure(plainMoney(summary.totalPurchased, 0), tr('الإجمالي', 'Total'))}
              {figure(plainMoney(summary.totalPaid, 0), tr('المدفوع', 'Paid'))}
            </Row>
            <Button dense kind="outlined" style={{ alignSelf: 'flex-end' }} icon="playlist_add_check" label={tr('طلبات الزبائن', 'Customer requests')} onPress={() => { close(); void openRequests(supplier); }} />
          </View>
          <Txt v="mTitleMedium" weight="700" style={{ marginTop: 16, marginBottom: 8 }}>{tr('الفواتير', 'Invoices')}</Txt>
          <View style={{ height: Math.max(180, Math.min(600, height * 0.82) - 330) }}>
            {entries.length ? <FlatList data={entries} keyExtractor={(e) => e.id} ItemSeparatorComponent={Divider} renderItem={({ item }) => <Entry e={item} />} /> : (
              <Col flex={1} style={{ alignItems: 'center', justifyContent: 'center' }}><Txt>{tr('لا توجد فواتير أو دفعات', 'No invoices or payments')}</Txt></Col>
            )}
          </View>
        </>
      )}
    </AlertDialog>
  );
}

export const showSupplier = (supplier: Supplier) => showDialog((close) => <Details supplier={supplier} close={() => close()} />);
