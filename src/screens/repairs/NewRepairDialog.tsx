import { useState } from 'react';
import { ScrollView } from 'react-native';

import { useT } from '@/core/i18n';
import { parseMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import { customersByName, searchCustomers, upsertCustomer } from '@/domain/customers';
import { receiveRepair } from '@/domain/repairs';
import { contains } from '@/domain/util';
import { previewRepairSticker } from '@/printing';
import { Button, Col, ListItem } from '@/ui/basic';
import { CheckTile, Field } from '@/ui/forms';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';

const empty = { name: '', phone: '', device: '', model: '', imei: '', issue: '', estimated: '0', paid: '0' };

function NewRepairForm({ close }: { close: () => void }) {
  const { t, tr } = useT();
  const theme = useTheme();
  const [form, setForm] = useState(empty);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [print, setPrint] = useState(true);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof empty) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const q = form.name.trim();
  const suggestions = useQuery((d) => (q ? customersByName(d, '').filter((c) => contains(c.name, q) || contains(c.phone, q)).slice(0, 6) : []), [q]);

  const save = async () => {
    const text = (k: keyof typeof empty) => form[k].trim() || null;
    const [customerName, device, issue, typedPhone] = [text('name'), text('device'), text('issue'), text('phone')];
    if (!customerName || !device || !issue) return snack(tr('اسم العميل والجهاز والمشكلة مطلوبة', 'Customer name, device, and issue required'));
    setSaving(true);
    try {
      const repairId = await db.tx((tx) => {
        // Someone typed by hand who is already registered, by name or phone, is that customer.
        const known = customerId !== null ? tx.get('customers', customerId)
          : searchCustomers(tx, customerName).find((c) => c.name.trim().toLowerCase() === customerName.toLowerCase() || (typedPhone !== null && c.phone === typedPhone));
        const phone = typedPhone ?? known?.phone ?? null;
        const id = upsertCustomer(tx, { id: known?.id, name: customerName, phone });
        return receiveRepair(tx, {
          customerName, customerPhone: phone, customerId: id, device, model: text('model'), imei: text('imei'), issue,
          estimatedCost: parseMoney(form.estimated), paidAtReceive: parseMoney(form.paid),
        });
      });
      close();
      snack(tr('تم استلام الجهاز', 'Repair received'));
      if (print) await previewRepairSticker(repairId).catch((e) => snack(`${tr('فشلت المعاينة', 'Preview failed')}: ${String(e)}`));
    } catch (e) {
      snack(`${tr('خطأ', 'Error')}: ${String(e)}`);
      setSaving(false);
    }
  };

  return (
    <AlertDialog title={t('newRepair')} width={420} actions={<>
      <Button kind="text" label={tr('إلغاء', 'Cancel')} disabled={saving} onPress={close} />
      <Button testID="repair-save" dense label={tr('حفظ', 'Save')} loading={saving} onPress={() => void save()} />
    </>}>
      <Col gap={12}>
        <Field testID="repair-name" label={tr('اسم العميل *', 'Customer Name *')} value={form.name} onChange={(v) => { set('name')(v); setCustomerId(null); }} />
        {suggestions.length && !customerId ? (
          <ScrollView style={{ maxHeight: 170, borderRadius: 8, borderWidth: 1, borderColor: theme.divider, marginTop: -6 }} keyboardShouldPersistTaps="handled">
            {suggestions.map((c) => <ListItem key={c.id} dense title={c.name} subtitle={c.phone ?? undefined} onPress={() => { setCustomerId(c.id); setForm((f) => ({ ...f, name: c.name, phone: c.phone ?? '' })); }} />)}
          </ScrollView>
        ) : null}
        <Field label={tr('الهاتف', 'Phone')} value={form.phone} onChange={set('phone')} />
        <Field testID="repair-device" label={t('device')} value={form.device} onChange={set('device')} />
        <Field label={t('model')} value={form.model} onChange={set('model')} />
        <Field label={t('imeiOptional')} value={form.imei} onChange={set('imei')} />
        <Field testID="repair-issue" lines={3} label={t('issueDescription')} value={form.issue} onChange={set('issue')} />
        <Field testID="repair-estimated" money label={tr('التكلفة المتوقعة (₪)', 'Estimated Cost (₪)')} value={form.estimated} onChange={set('estimated')} />
        <Field testID="repair-paid" money label={tr('المدفوع عند الاستلام (₪)', 'Paid at Receive (₪)')} value={form.paid} onChange={set('paid')} />
        <CheckTile title={tr('طباعة الملصق بعد الحفظ', 'Print ticket after save')} value={print} onChange={setPrint} />
      </Col>
    </AlertDialog>
  );
}

export const newRepair = () => showDialog((close) => <NewRepairForm close={() => close()} />);
