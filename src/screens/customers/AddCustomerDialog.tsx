import { useState } from 'react';

import { useT } from '@/core/i18n';
import { db } from '@/data/db';
import { upsertCustomer } from '@/domain/customers';
import { Button, Gap } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';

function AddCustomerDialog({ close }: { close: (id?: string) => void }) {
  const { tr } = useT();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim()) return snack(tr('الاسم مطلوب', 'Name is required'));
    setSaving(true);
    try {
      const id = await db.tx((tx) => upsertCustomer(tx, { name: name.trim(), phone: phone.trim() || null }));
      close(id);
      snack(tr('تمت إضافة العميل', 'Customer added'));
    } catch {
      snack(tr('فشل الحفظ', 'Save failed'));
      setSaving(false);
    }
  };

  return (
    <AlertDialog title={tr('إضافة عميل', 'Add Customer')} width={360} actions={<>
      <Button kind="text" label={tr('إلغاء', 'Cancel')} disabled={saving} onPress={() => close()} />
      <Button label={tr('حفظ', 'Save')} loading={saving} onPress={() => void save()} />
    </>}>
      <Field label={tr('الاسم', 'Name')} value={name} onChange={setName} autoFocus />
      <Gap h={12} />
      <Field label={tr('الهاتف (اختياري)', 'Phone (optional)')} value={phone} onChange={setPhone} onSubmit={() => void save()} />
    </AlertDialog>
  );
}

/** Resolves to the new customer's id, or undefined when cancelled. */
export const addCustomer = () => showDialog<string>((close) => <AddCustomerDialog close={close} />);
