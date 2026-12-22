import { useState } from 'react';
import { View } from 'react-native';

import { fmtDateTime } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney, parseMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { db } from '@/data/db';
import type { Supplier } from '@/data/schema';
import { alpha, C, M } from '@/design/tokens';
import { cancelSupplierPayment, paySupplier, type LedgerEntry } from '@/domain/suppliers';
import { previewSupplierPayment } from '@/printing';
import { Button, Col, Divider, Icon, IconButton, Row, Txt } from '@/ui/basic';
import { Field, Select } from '@/ui/forms';
import { AlertDialog, confirmDialog, showDialog, snack } from '@/ui/overlay';
import { Panel } from '@/ui/Panel';
import { askPrint } from './askPrint';

function PaymentForm({ suppliers, close }: { suppliers: Supplier[]; close: () => void }) {
  const { tr } = useT();
  const [supplierId, setSupplierId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [discount, setDiscount] = useState('0');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!supplierId) return snack('يرجى اختيار المورد');
    if (!amount.trim()) return snack('يرجى إدخال المبلغ');
    const cents = parseMoney(amount);
    if (cents <= 0) return snack('يرجى إدخال مبلغ صحيح');
    setSaving(true);
    try {
      await db.tx((tx) => paySupplier(tx, { purchaseId: null, supplierId, amount: cents, discount: parseMoney(discount), description: notes.trim() || null }));
      close();
      snack('تم إضافة الدفعة بنجاح', { color: M.green[500] });
    } catch (e) {
      snack(`خطأ: ${String(e)}`, { color: M.red[500] });
      setSaving(false);
    }
  };
  return (
    <AlertDialog width={468} title={<Row gap={8}><Icon name="payment" color={C.blue600} /><Txt v="mTitleLarge" weight="700" style={{ flex: 1 }}>{tr('إضافة دفعة للمورد', 'Add Payment to Supplier')}</Txt><IconButton icon="close" label={tr('إغلاق', 'Close')} onPress={close} /></Row>} actions={<>
      <Button kind="text" label={tr('إلغاء', 'Cancel')} disabled={saving} onPress={close} />
      <Button testID="payment-save" dense icon="save" label={tr('حفظ', 'Save')} loading={saving} onPress={() => void save()} />
    </>}>
      <Col gap={16}>
        <Select testID="payment-supplier" icon="person" label={tr('المورد', 'Supplier')} value={supplierId} onChange={setSupplierId} options={suppliers.map((s) => ({ value: s.id, label: s.name }))} />
        <Field testID="payment-amount" money icon="money" label={tr('المبلغ', 'Amount')} hint={tr('أدخل المبلغ', 'Enter amount')} value={amount} onChange={setAmount} />
        <Field money icon="local_offer" suffix="₪" label={tr('الخصم', 'Discount')} hint={tr('أدخل الخصم (اختياري)', 'Enter discount (optional)')} value={discount} onChange={setDiscount} />
        <Field icon="description" lines={3} label={`${tr('الملاحظات', 'Notes')} (${tr('اختياري', 'Optional')})`} hint={tr('أضف ملاحظات عن الدفعة', 'Add notes about the payment')} value={notes} onChange={setNotes} />
      </Col>
    </AlertDialog>
  );
}

export const addSupplierPayment = (suppliers: Supplier[]) => showDialog((close) => <PaymentForm suppliers={suppliers} close={() => close()} />);

function PaymentDetails({ payment, close }: { payment: LedgerEntry; close: () => void }) {
  const { tr } = useT();
  const { dark } = useTheme();
  const amount = formatMoney(payment.total);
  const reverse = async () => {
    const ok = await confirmDialog({
      title: tr('إرجاع الدفعة', 'Reverse Payment'), confirm: tr('إرجاع', 'Reverse'), color: M.red[500],
      message: tr('هل أنت متأكد من إرجاع هذه الدفعة؟ سيتم خصمها من سجل الدفعات.', 'Are you sure you want to reverse this payment? It will be removed from payment records.'),
    });
    if (!ok) return;
    try {
      if (!(await db.tx((tx) => cancelSupplierPayment(tx, payment.id)))) return snack(tr('تعذر إرجاع الدفعة', 'Failed to reverse payment'));
      close();
      snack(tr('تم إرجاع الدفعة بنجاح', 'Payment reversed successfully'), { color: M.green[500] });
    } catch {
      snack(tr('حدث خطأ أثناء إرجاع الدفعة', 'An error occurred while reversing payment'), { color: M.red[500] });
    }
  };
  const print = () => askPrint({
    title: tr('طباعة الدفعة', 'Print Payment'), onPrint: () => previewSupplierPayment(payment),
    lines: [tr(`سيتم طباعة إيصال الدفعة للمورد: ${payment.supplierName ?? 'غير محدد'}`, `Will print payment receipt for: ${payment.supplierName ?? 'Unknown'}`), tr(`المبلغ: ${amount}`, `Amount: ${amount}`)],
  });
  const line = (label: string, value: string, size: number, color?: string) => <Row gap={8} style={{ justifyContent: 'space-between' }}><Txt size={13} color={M.grey[600]}>{label}</Txt><Txt size={size} weight="700" color={color}>{value}</Txt></Row>;
  const rule = <Divider style={{ marginVertical: 10 }} />;
  return (
    <Panel icon="payment" title={tr('تفاصيل الدفعة', 'Payment Details')} close={close} width={500} height={[360, 500]} colors={[M.green[600], M.green[700]]} footer={<>
      <Button testID="payment-reverse" dense icon="undo" color={M.red[500]} label={tr('إرجاع', 'Reverse')} onPress={() => void reverse()} />
      <Button dense icon="print" color={M.green[500]} label={tr('طباعة', 'Print')} onPress={() => void print()} />
      <Button dense label={tr('إغلاق', 'Close')} onPress={close} />
    </>}>
      <View style={{ padding: 16, borderRadius: 8, borderWidth: 1, borderColor: M.green[200], backgroundColor: dark ? alpha(M.green[500], 0.1) : M.green[50] }}>
        {line(tr('المورد', 'Supplier'), payment.supplierName ?? 'غير محدد', 15)}{rule}
        {line(tr('التاريخ', 'Date'), fmtDateTime(new Date(payment.createdAt)), 13)}{rule}
        {line(tr('المبلغ', 'Amount'), amount, 20, M.green[700])}
        {payment.description ? <>{rule}<Txt size={13} color={M.grey[600]}>{tr('الملاحظات', 'Notes')}</Txt><Txt weight="600" style={{ marginTop: 8 }}>{payment.description}</Txt></> : null}
      </View>
    </Panel>
  );
}

export const showSupplierPayment = (payment: LedgerEntry) => showDialog((close) => <PaymentDetails payment={payment} close={() => close()} />);
