import { useState } from 'react';
import { View } from 'react-native';

import { addDays, fmtDate } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney, moneyInput, parseMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import type { Repair } from '@/data/schema';
import { M } from '@/design/tokens';
import { deliverRepair, repairLines } from '@/domain/repairs';
import { sum } from '@/domain/util';
import { previewDeliveryReceipt } from '@/printing';
import { Button, Col, Divider, ListItem, Pair, Txt } from '@/ui/basic';
import { Field, pickDate } from '@/ui/forms';
import { AlertDialog, confirmDialog, showDialog, snack } from '@/ui/overlay';

function DeliveryForm({ repair, close }: { repair: Repair; close: () => void }) {
  const { tr } = useT();
  const theme = useTheme();
  const parts = useQuery((d) => repairLines(d, repair.id), [repair.id]);
  const partsTotal = sum(parts, (p) => p.part.lineTotal);
  const [finalText, setFinal] = useState(() => moneyInput(repair.estimatedCost + partsTotal));
  const [discountText, setDiscount] = useState('0');
  const [paidText, setPaid] = useState('0');
  const [due, setDue] = useState<Date | null>(null);
  const [saving, setSaving] = useState(false);

  const finalCost = parseMoney(finalText);
  const discount = parseMoney(discountText);
  const paidAtDelivery = parseMoney(paidText);
  const total = finalCost - discount;
  const totalPaid = repair.paidAtReceive + paidAtDelivery;
  const remaining = total - totalPaid;
  const box = { padding: 12, borderRadius: 8, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.fill };

  const chooseDue = async () => {
    const today = new Date();
    const picked = await pickDate({ initial: today, first: today, last: addDays(today, 365) });
    if (picked) setDue(picked);
  };

  const finish = async () => {
    if (remaining > 0) {
      const ok = await confirmDialog({
        title: tr('تأكيد الدين', 'Debt Confirmation'),
        message: `${tr('الباقي المستحق', 'Remaining due')}: ${formatMoney(remaining)}\n\n${tr('هل تريد نقل المبلغ المتبقي إلى الديون؟', 'Do you want to move the remaining amount to debt?')}`,
        confirm: tr('نعم، نقل للديون', 'Yes, move to debt'),
      });
      if (!ok) return;
    }
    setSaving(true);
    try {
      await db.tx((tx) => deliverRepair(tx, { repairId: repair.id, finalCost, discount, paidAtDelivery, dueDate: due?.getTime() }));
      close();
      snack(remaining > 0 ? `${tr('تم التسليم وإضافة', 'Delivered and added')} ${formatMoney(remaining)} ${tr('للديون', 'to debt')}` : tr('تم التسليم بنجاح', 'Delivered successfully'), { ms: 3000 });
      await previewDeliveryReceipt(repair.id);
    } catch (e) {
      snack(`${tr('خطأ', 'Error')}: ${String(e)}`);
      setSaving(false);
    }
  };

  return (
    <AlertDialog title={tr('تسليم الجهاز', 'Delivery - Phase 2')} width={420} actions={<>
      <Button kind="text" label={tr('إلغاء', 'Cancel')} disabled={saving} onPress={close} />
      <Button testID="delivery-finish" dense label={tr('إنهاء التسليم', 'Finalize')} loading={saving} onPress={() => void finish()} />
    </>}>
      <Col gap={12}>
        {parts.length ? (
          <View style={box}>
            <Txt v="mBodySmall" weight="700">{tr('القطع المستخدمة:', 'Used parts:')}</Txt>
            <Col gap={4} style={{ marginTop: 8 }}>
              {parts.map((p) => <Pair key={p.part.id} size={12} label={`${p.product.name} (${p.part.qty})`} value={formatMoney(p.part.lineTotal)} />)}
              <Divider style={{ marginVertical: 8 }} />
              <Pair label={tr('مجموع القطع:', 'Parts total:')} value={formatMoney(partsTotal)} />
              <Pair label={tr('تكلفة العمل/الصيانة:', 'Labor/Maintenance cost:')} value={formatMoney(repair.estimatedCost)} />
            </Col>
          </View>
        ) : null}
        <Field testID="delivery-final" money label={tr('التكلفة النهائية (₪)', 'Final Cost (₪)')} helper={tr('يتضمن القطع والعمل', 'Includes parts and labor')} value={finalText} onChange={setFinal} />
        <Field testID="delivery-discount" money label={tr('الخصم (₪)', 'Discount (₪)')} value={discountText} onChange={setDiscount} />
        <Field testID="delivery-paid" money label={tr('المدفوع عند التسليم (₪)', 'Paid at Delivery (₪)')} value={paidText} onChange={setPaid} />
        <ListItem title={tr('تاريخ الاستحقاق (إذا بقي مبلغ)', 'Due Date (if remaining)')} trailing={<Txt>{due ? fmtDate(due) : tr('اختر التاريخ', 'Select date')}</Txt>} onPress={() => void chooseDue()} />
        <Col gap={4} style={box}>
          <Txt v="mBodySmall">{tr('الملخص:', 'Summary:')}</Txt>
          <Pair label={tr('التكلفة النهائية:', 'Final Cost:')} value={formatMoney(finalCost)} />
          <Pair label={tr('الخصم:', 'Discount:')} value={formatMoney(discount)} />
          <Pair label={tr('الإجمالي:', 'Total:')} value={formatMoney(total)} />
          <Divider style={{ marginVertical: 6 }} />
          <Pair label={tr('المدفوع عند الاستلام:', 'Paid at Receive:')} value={formatMoney(repair.paidAtReceive)} />
          <Pair label={tr('المدفوع عند التسليم:', 'Paid at Delivery:')} value={formatMoney(paidAtDelivery)} />
          <Pair label={tr('مجموع المدفوع:', 'Total Paid:')} value={formatMoney(totalPaid)} />
          <Divider style={{ marginVertical: 6 }} />
          <Pair bold label={tr('المتبقي:', 'Remaining:')} value={formatMoney(Math.abs(remaining))} color={remaining > 0 ? M.red[500] : M.green[500]} />
        </Col>
      </Col>
    </AlertDialog>
  );
}

export const deliver = (repair: Repair) => showDialog((close) => <DeliveryForm repair={repair} close={() => close()} />);
