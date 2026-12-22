import { useState } from 'react';
import { View } from 'react-native';

import { fmtDate } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney, parseCount } from '@/core/money';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import { alpha, C, M } from '@/design/tokens';
import { purchaseDetails, returnPurchase, type PurchaseDetails, type PurchaseLine } from '@/domain/suppliers';
import { previewPurchaseInvoice } from '@/printing';
import { AppCard, Button, Col, Divider, Pair, Row, Txt } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { showDialog, snack } from '@/ui/overlay';
import { Info, Panel } from '@/ui/Panel';
import { ProductImage } from '@/ui/ProductImage';
import { askPrint } from './askPrint';

function ReturnForm({ details: { purchase, lines, returned }, close }: { details: PurchaseDetails; close: () => void }) {
  const { tr } = useT();
  const [note, setNote] = useState('');
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const back = (l: PurchaseLine) => returned.get(l.item.id) ?? 0;
  const available = (l: PurchaseLine) => Math.max(0, l.item.qty - back(l));
  const count = (l: PurchaseLine) => parseCount(typed[l.item.id] ?? '0');

  const save = async () => {
    const { supplierId } = purchase;
    if (supplierId === null) return snack(tr('لا يمكن إرجاع الفاتورة بدون مورد مرتبط', 'Cannot return an invoice without a linked supplier'));
    if (lines.some((l) => count(l) < 0)) return snack(tr('الكمية يجب أن تكون موجبة', 'Quantity must be positive'));
    if (lines.some((l) => count(l) > available(l))) return snack(tr('لا يمكن إرجاع أكثر من الكمية المتبقية لكل صنف', 'You cannot return more than the remaining quantity for each item'));
    const items = lines.map((l) => ({ purchaseItemId: l.item.id, qty: count(l) })).filter((i) => i.qty > 0);
    if (!items.length) return snack(tr('أدخل كمية إرجاع واحدة على الأقل', 'Enter at least one return quantity'));
    setSaving(true);
    try {
      await db.tx((tx) => returnPurchase(tx, { purchaseId: purchase.id, supplierId, items, note: note.trim() || null }));
      close();
      snack(tr('تم إرجاع القطع بنجاح', 'Items returned successfully'));
    } catch {
      snack(tr('فشل إرجاع القطع', 'Failed to return items'), { color: M.red[500] });
      setSaving(false);
    }
  };

  return (
    <Panel icon="undo" title={tr('إرجاع قطع من الفاتورة', 'Return Items')} close={close} width={760} height={[420, 680]} footer={<>
      <Button style={{ flex: 1 }} kind="outlined" label={tr('إلغاء', 'Cancel')} disabled={saving} onPress={close} />
      <Button testID="purchase-return-save" style={{ flex: 1 }} label={tr('حفظ الإرجاع', 'Save Return')} loading={saving} onPress={() => void save()} />
    </>}>
      <Col gap={16}>
        <Txt>{tr('أدخل الكمية المراد إرجاعها لكل صنف. سيتم خصمها من المخزون ورصيد المورد.', 'Enter the quantity to return for each item. It will be deducted from stock and supplier balance.')}</Txt>
        <Field label={tr('ملاحظة', 'Note')} value={note} onChange={setNote} />
        {lines.map((l) => (
          <AppCard key={l.item.id}>
            <Row gap={16}>
              <Col flex={1} gap={4}>
                <Txt weight="700">{l.product.name}</Txt>
                <Txt size={12} color={M.grey[600]}>{tr(`المباع: ${l.item.qty} | المرتجع: ${back(l)} | المتبقي: ${available(l)}`, `Purchased: ${l.item.qty} | Returned: ${back(l)} | Available: ${available(l)}`)}</Txt>
              </Col>
              <Field testID={`return-${l.item.id}`} digits style={{ width: 120 }} label={tr('الإرجاع', 'Return')} helper={tr(`الحد ${available(l)}`, `Max ${available(l)}`)} value={typed[l.item.id] ?? '0'} onChange={(v) => setTyped((t) => ({ ...t, [l.item.id]: v }))} />
            </Row>
          </AppCard>
        ))}
      </Col>
    </Panel>
  );
}

function Details({ id, close }: { id: string; close: () => void }) {
  const { tr } = useT();
  const theme = useTheme();
  const details = useQuery((d) => purchaseDetails(d, id), [id]);
  if (!details) return null;
  const { purchase, supplier, lines, returned, returnedTotal, discount, balance } = details;
  const print = () => askPrint({
    title: tr('طباعة الفاتورة', 'Print Invoice'),
    lines: [tr(`سيتم طباعة فاتورة الشراء برقم: ${purchase.invoiceNumber ?? '-'}`, `Will print invoice #${purchase.invoiceNumber ?? '-'}`), tr('اختر خيار الطباعة:', 'Choose print option:')],
    onPrint: () => previewPurchaseInvoice(id),
  });
  const cell = { flex: 1, textAlign: 'right' } as const;
  const head = (text: string) => <Txt size={12} weight="700" style={cell}>{text}</Txt>;
  return (
    <Panel icon="shopping_cart_checkout" title={tr('تفاصيل الفاتورة', 'Purchase Details')} close={close} width={700} height={[420, 600]} footer={<>
      <Button testID="purchase-return" dense icon="undo" color={M.orange[500]} label={tr('إرجاع', 'Return')} onPress={() => void showDialog((done) => <ReturnForm details={details} close={() => done()} />)} />
      <Button dense icon="print" label={tr('طباعة', 'Print')} onPress={() => void print()} />
      <Button dense label={tr('إغلاق', 'Close')} onPress={close} />
    </>}>
      <Col gap={16}>
        <Info label={tr('رقم الفاتورة', 'Invoice #')} value={purchase.invoiceNumber ?? '-'} />
        {supplier ? <Info label={tr('المورد', 'Supplier')} value={supplier.name} /> : null}
        <Info label={tr('التاريخ', 'Date')} value={fmtDate(new Date(purchase.createdAt))} />
      </Col>
      <Divider style={{ marginVertical: 16 }} />
      <Txt v="mTitleSmall" weight="700" style={{ marginBottom: 8 }}>{tr('الأصناف', 'Items')}</Txt>
      <View style={{ borderWidth: 1, borderColor: theme.border, borderRadius: 8, overflow: 'hidden' }}>
        <Row style={{ padding: 8, backgroundColor: theme.fill }}>
          <Txt size={12} weight="700" style={{ flex: 3 }}>{tr('المنتج', 'Product')}</Txt>
          {head(tr('الكمية', 'Qty'))}{head(tr('السعر', 'Price'))}{head(tr('المجموع', 'Total'))}
        </Row>
        {lines.map(({ item, product }) => {
          const back = returned.get(item.id) ?? 0;
          return (
            <Row key={item.id} style={{ padding: 8, borderTopWidth: 1, borderTopColor: theme.border }}>
              <Col gap={4} style={{ flex: 3 }}>
                <Txt size={13} weight="600">{product.name}</Txt>
                {product.imagePath ? <ProductImage path={product.imagePath} iconSize={16} style={{ width: 30, height: 30, borderRadius: 2 }} /> : null}
              </Col>
              <Col flex={1}>
                <Txt size={12} style={{ textAlign: 'right' }}>{`${item.qty}`}</Txt>
                {back > 0 ? <Txt size={10} color={M.grey[600]} style={{ textAlign: 'right' }}>{tr(`مرتجع: ${back} | متبقي: ${item.qty - back}`, `Returned: ${back} | Remaining: ${item.qty - back}`)}</Txt> : null}
              </Col>
              <Txt size={12} style={cell}>{formatMoney(item.unitCost)}</Txt>
              <Txt size={12} weight="700" style={cell}>{formatMoney(item.lineTotal)}</Txt>
            </Row>
          );
        })}
      </View>
      <Col gap={8} style={{ padding: 16, marginTop: 16, borderRadius: 8, backgroundColor: alpha(C.blue600, 0.1) }}>
        <Pair label={tr('الإجمالي', 'Total')} value={formatMoney(purchase.total)} bold />
        {returnedTotal > 0 ? <Pair label={tr('المرتجع', 'Returned')} value={formatMoney(-returnedTotal)} bold /> : null}
        {discount > 0 ? <Pair label={tr('الخصم', 'Discount')} value={formatMoney(-discount)} bold /> : null}
        <Pair label={tr('المدفوع', 'Paid')} value={formatMoney(purchase.paid)} bold />
        <Pair label={tr('المتبقي', 'Balance')} value={formatMoney(balance)} bold color={C.blue600} />
      </Col>
    </Panel>
  );
}

export const showPurchase = (id: string) => showDialog((close) => <Details id={id} close={() => close()} />);
