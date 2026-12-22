import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { fmtDateTime } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney, parseCount } from '@/core/money';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import { alpha, C, M } from '@/design/tokens';
import { returnSale, saleLines, type SaleLine } from '@/domain/sales';
import { sum } from '@/domain/util';
import { previewSaleInvoice } from '@/printing';
import { Button, Col, Divider, GradientBox, Icon, IconButton, Pair, Row, Txt } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';

export const paymentColor = (type: string) => (({ Cash: C.green600, Card: C.blue600, Transfer: C.purple600, Credit: C.yellow600 }) as Record<string, string>)[type] ?? M.grey[500];

export function PaymentBadge({ label, color }: { label: string; color: string }) {
  return <View style={{ alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4, backgroundColor: alpha(color, 0.1) }}><Txt size={11} weight="600" color={color}>{label}</Txt></View>;
}

function ReturnForm({ saleId, lines, close }: { saleId: string; lines: SaleLine[]; close: () => void }) {
  const { tr } = useT();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const count = (l: SaleLine) => Math.max(0, parseCount(typed[l.item.id] ?? '0'));

  const submit = async () => {
    if (lines.some((l) => count(l) > l.item.qty)) return snack('Return quantity exceeds sold quantity');
    const items = lines.map((l) => ({ saleItemId: l.item.id, qty: count(l) })).filter((i) => i.qty > 0);
    if (!items.length) return snack(tr('أدخل كمية للإرجاع', 'Enter return quantity'));
    setSaving(true);
    try {
      const refund = await db.tx((tx) => returnSale(tx, saleId, items));
      close();
      snack(`${tr('تم الإرجاع', 'Returned')}: ${formatMoney(refund)}`, { color: M.green[500] });
    } catch (e) {
      snack(`Error: ${String(e)}`);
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
            <Field testID={`return-${l.item.id}`} dense digits label="Qty" style={{ flex: 1 }} value={typed[l.item.id] ?? '0'} onChange={(v) => setTyped((t) => ({ ...t, [l.item.id]: v }))} />
          </Row>
        ))}
      </Col>
      <Row style={{ justifyContent: 'space-between', marginTop: 12 }}>
        <Txt>{tr('قيمة الإرجاع', 'Refund Amount')}</Txt>
        <Txt weight="700">{formatMoney(sum(lines, (l) => l.item.unitPrice * count(l)))}</Txt>
      </Row>
    </AlertDialog>
  );
}

function SaleDetails({ saleId, invoiceNumber, close }: { saleId: string; invoiceNumber: string; close: () => void }) {
  const { tr } = useT();
  const theme = useTheme();
  const win = useWindowDimensions();
  const sale = useQuery((d) => d.get('sales', saleId), [saleId]);
  const lines = useQuery((d) => saleLines(d, saleId), [saleId]);
  const customer = useQuery((d) => d.get('customers', sale?.customerId), [sale]);
  const info = (label: string, value: string) => (
    <Row key={label} style={{ justifyContent: 'space-between' }}><Txt size={13} color={M.grey[600]}>{label}</Txt><Txt size={13} weight="600">{value}</Txt></Row>
  );
  const cells = (values: string[], head: boolean) => (
    <Row style={{ padding: 8, borderTopWidth: head ? 0 : 1, borderTopColor: theme.border, backgroundColor: head ? theme.fill : undefined }}>
      {values.map((v, i) => <Txt key={i} size={head ? 12 : 13} weight={head ? '700' : i === 3 ? '600' : '400'} color={head ? theme.sub : undefined} center={i === 1 || i === 2} style={{ flex: i ? 1 : 3, ...(i === 3 ? { textAlign: 'right' } : null) }}>{v}</Txt>)}
    </Row>
  );
  return (
    <View style={{ width: win.width < 820 ? win.width * 0.94 : 700, height: Math.min(600, Math.max(420, win.height * 0.88)), maxHeight: win.height, borderRadius: 16, overflow: 'hidden', backgroundColor: theme.dialog }}>
      <GradientBox colors={[C.blue600, C.blue700]} style={{ padding: 16 }}>
        <Row gap={8}>
          <Icon name="receipt_long" color="#FFFFFF" />
          <Txt size={18} weight="700" color="#FFFFFF" style={{ flex: 1 }}>{tr('تفاصيل الفاتورة', 'Invoice Details')}</Txt>
          <IconButton icon="close" color="#FFFFFF" label={tr('إغلاق', 'Close')} onPress={close} />
        </Row>
      </GradientBox>
      {!sale ? <Col flex={1} style={{ alignItems: 'center', justifyContent: 'center' }}><Txt>Invoice not found</Txt></Col> : (
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          <Col gap={8}>
            {info(tr('رقم الفاتورة', 'Invoice #'), invoiceNumber)}
            {info(tr('التاريخ', 'Date'), fmtDateTime(new Date(sale.createdAt)))}
            {info(tr('طريقة الدفع', 'Payment'), sale.paymentType)}
            {sale.customerId !== null ? [info(tr('العميل', 'Customer'), customer?.name ?? tr('غير معروف', 'Unknown')), info(tr('الهاتف', 'Phone'), customer?.phone ?? '-')] : null}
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
            <Button testID="sale-return" style={{ flex: 1 }} kind="outlined" icon="undo" textColor={M.orange[500]} label={tr('إرجاع', 'Return')} onPress={() => void showDialog((done) => <ReturnForm saleId={saleId} lines={lines} close={() => done()} />)} />
            <Button style={{ flex: 1 }} icon="print" label={tr('طباعة', 'Print')} onPress={() => {
              snack(tr('اضغط زر الطباعة من أعلى شاشة المعاينة', 'Press the print button at the top of preview'));
              void previewSaleInvoice(saleId);
            }} />
          </Row>
        </ScrollView>
      )}
    </View>
  );
}

export const showSale = (saleId: string, invoiceNumber: string) => showDialog((close) => <SaleDetails saleId={saleId} invoiceNumber={invoiceNumber} close={() => close()} />);
