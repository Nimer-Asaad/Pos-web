import { useState } from 'react';
import { View } from 'react-native';

import { fmtDateTime } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney, parseCount } from '@/core/money';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import type { Sale } from '@/data/schema';
import { alpha, C, M } from '@/design/tokens';
import { returnSale, returnValue, saleLines, type SaleLine } from '@/domain/sales';
import { previewSaleInvoice } from '@/printing';
import { Button, Col, Divider, Pair, Row, Txt } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';
import { Info, Panel } from '@/ui/Panel';

export const paymentColor = (type: string) => (({ Cash: C.green600, Card: C.blue600, Transfer: C.purple600, Credit: C.yellow600 }) as Record<string, string>)[type] ?? M.grey[500];

export function PaymentBadge({ label, color }: { label: string; color: string }) {
  return <View style={{ alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4, backgroundColor: alpha(color, 0.1) }}><Txt size={11} weight="600" color={color}>{label}</Txt></View>;
}

function ReturnForm({ sale, lines, close }: { sale: Sale; lines: SaleLine[]; close: () => void }) {
  const { tr } = useT();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const count = (l: SaleLine) => Math.max(0, parseCount(typed[l.item.id] ?? '0'));

  const items = lines.map((l) => ({ saleItemId: l.item.id, qty: count(l) })).filter((i) => i.qty > 0);
  const value = useQuery((d) => returnValue(d, sale, items), [sale, typed]);

  const submit = async () => {
    if (lines.some((l) => count(l) > l.item.qty)) return snack(tr('كمية الإرجاع أكبر من الكمية المباعة', 'Return quantity exceeds sold quantity'));
    if (!items.length) return snack(tr('أدخل كمية للإرجاع', 'Enter return quantity'));
    setSaving(true);
    try {
      const { refund } = await db.tx((tx) => returnSale(tx, sale.id, items));
      close();
      snack(`${tr('تم الإرجاع', 'Returned')}: ${formatMoney(refund)}`, { color: M.green[500] });
    } catch (e) {
      snack(`${tr('خطأ', 'Error')}: ${String(e)}`);
      setSaving(false);
    }
  };

  return (
    <AlertDialog title={tr('إرجاع من الفاتورة', 'Return Items')} width={520} actions={<>
      <Button kind="text" label={tr('إلغاء', 'Cancel')} onPress={close} />
      <Button testID="return-confirm" dense icon="undo" color={M.orange[500]} label={tr('إرجاع', 'Return')} loading={saving} onPress={() => void submit()} />
    </>}>
      <Col gap={8}>
        {lines.map((l) => (
          <Row key={l.item.id} gap={8}>
            <Txt lines={1} style={{ flex: 3 }}>{l.product.name}</Txt>
            <Txt center style={{ flex: 1 }}>{`x${l.item.qty}`}</Txt>
            <Field testID={`return-${l.item.id}`} dense digits label={tr('الكمية', 'Qty')} style={{ flex: 1 }} value={typed[l.item.id] ?? '0'} onChange={(v) => setTyped((t) => ({ ...t, [l.item.id]: v }))} />
          </Row>
        ))}
      </Col>
      <Row style={{ justifyContent: 'space-between', marginTop: 12 }}>
        <Txt>{tr('قيمة الإرجاع', 'Refund Amount')}</Txt>
        <Txt weight="700">{formatMoney(value.refund)}</Txt>
      </Row>
      {value.offDebt > 0 ? <>
        <Pair label={tr('ينزل من دين الفاتورة', 'Taken off the debt')} value={formatMoney(value.offDebt)} />
        <Pair label={tr('يرجع نقداً للزبون', 'Cash back')} value={formatMoney(value.cash)} />
      </> : null}
    </AlertDialog>
  );
}

function SaleDetails({ saleId, invoiceNumber, close }: { saleId: string; invoiceNumber: string; close: () => void }) {
  const { tr, word } = useT();
  const theme = useTheme();
  const sale = useQuery((d) => d.get('sales', saleId), [saleId]);
  const lines = useQuery((d) => saleLines(d, saleId), [saleId]);
  const customer = useQuery((d) => d.get('customers', sale?.customerId), [sale]);
  const cells = (values: string[], head: boolean) => (
    <Row style={{ padding: 8, borderTopWidth: head ? 0 : 1, borderTopColor: theme.border, backgroundColor: head ? theme.fill : undefined }}>
      {values.map((v, i) => <Txt key={i} size={head ? 12 : 13} weight={head ? '700' : i === 3 ? '600' : '400'} color={head ? theme.sub : undefined} center={i === 1 || i === 2} style={{ flex: i ? 1 : 3, ...(i === 3 ? { textAlign: 'right' } : null) }}>{v}</Txt>)}
    </Row>
  );
  return (
    <Panel icon="receipt_long" title={tr('تفاصيل الفاتورة', 'Invoice Details')} close={close} width={700} height={[420, 600]}>
      {!sale ? <Txt center style={{ padding: 48 }}>{tr('الفاتورة غير موجودة', 'Invoice not found')}</Txt> : (
        <>
          <Col gap={8}>
            <Info label={tr('رقم الفاتورة', 'Invoice #')} value={invoiceNumber} />
            <Info label={tr('التاريخ', 'Date')} value={fmtDateTime(new Date(sale.createdAt))} />
            <Info label={tr('طريقة الدفع', 'Payment')} value={word(sale.paymentType)} />
            {sale.customerId !== null ? <><Info label={tr('العميل', 'Customer')} value={customer?.name ?? tr('غير معروف', 'Unknown')} /><Info label={tr('الهاتف', 'Phone')} value={customer?.phone ?? '-'} /></> : null}
          </Col>
          <Divider style={{ marginVertical: 16 }} />
          <Txt v="mTitleMedium" weight="700">{tr('الأصناف', 'Items')}</Txt>
          <View style={{ marginVertical: 16, borderWidth: 1, borderColor: theme.border, borderRadius: 12, overflow: 'hidden' }}>
            {cells([tr('المنتج', 'Product'), tr('السعر', 'Price'), tr('الكمية', 'Qty'), tr('الإجمالي', 'Total')], true)}
            {lines.map((l) => <View key={l.item.id}>{cells([l.product.name, formatMoney(l.item.unitPrice), `${l.item.qty}`, formatMoney(l.item.lineTotal)], false)}</View>)}
          </View>
          {sale.discount > 0 ? <Pair label={tr('الخصم', 'Discount')} value={formatMoney(sale.discount)} labelColor={M.grey[600]} color={M.red[600]} bold /> : null}
          <Row style={{ justifyContent: 'space-between', padding: 16, marginTop: 8, borderRadius: 8, backgroundColor: alpha(C.blue600, 0.1) }}>
            <Txt size={18} weight="700">{tr('الإجمالي', 'Total')}</Txt>
            <Txt size={20} weight="700" color={C.blue600}>{formatMoney(sale.total)}</Txt>
          </Row>
          <Row gap={8} style={{ marginTop: 16 }}>
            <Button testID="sale-return" disabled={sale.status === 'reversed'} style={{ flex: 1 }} kind="outlined" icon="undo" textColor={M.orange[500]} label={tr('إرجاع', 'Return')} onPress={() => void showDialog((done) => <ReturnForm sale={sale} lines={lines} close={() => done()} />)} />
            <Button style={{ flex: 1 }} icon="print" label={tr('طباعة', 'Print')} onPress={() => {
              snack(tr('اضغط زر الطباعة من أعلى شاشة المعاينة', 'Press the print button at the top of preview'));
              void previewSaleInvoice(saleId);
            }} />
          </Row>
        </>
      )}
    </Panel>
  );
}

export const showSale = (saleId: string, invoiceNumber: string) => showDialog((close) => <SaleDetails saleId={saleId} invoiceNumber={invoiceNumber} close={() => close()} />);
