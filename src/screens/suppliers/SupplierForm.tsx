import { useState } from 'react';

import { useT } from '@/core/i18n';
import { db } from '@/data/db';
import type { Supplier } from '@/data/schema';
import { saveSupplier } from '@/domain/suppliers';
import { Button, Col } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';

function SupplierForm({ supplier, close }: { supplier?: Supplier; close: () => void }) {
  const { tr } = useT();
  const [name, setName] = useState(supplier?.name ?? '');
  const [phone, setPhone] = useState(supplier?.phone ?? '');
  const [address, setAddress] = useState(supplier?.address ?? '');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await db.tx((tx) => saveSupplier(tx, { id: supplier?.id, name: name.trim(), phone: phone || null, address: address || null }));
      close();
      snack(supplier ? tr('تم تحديث المورد', 'Supplier updated') : tr('تم إضافة المورد', 'Supplier added'));
    } catch (e) {
      snack(`${tr('فشل العملية', 'Operation failed')}: ${String(e)}`);
      setSaving(false);
    }
  };
  return (
    <AlertDialog title={supplier ? tr('تعديل مورد', 'Edit Supplier') : tr('إضافة مورد', 'Add Supplier')} width={400} actions={<>
      <Button kind="text" label={tr('إلغاء', 'Cancel')} disabled={saving} onPress={close} />
      <Button testID="supplier-save" dense label={tr('حفظ', 'Save')} loading={saving} onPress={() => void save()} />
    </>}>
      <Col gap={12}>
        <Field testID="supplier-name" label={tr('اسم المورد *', 'Supplier Name *')} value={name} onChange={setName} />
        <Field keyboard="phone-pad" label={tr('الهاتف', 'Phone')} value={phone} onChange={setPhone} />
        <Field lines={2} label={tr('العنوان', 'Address')} value={address} onChange={setAddress} />
      </Col>
    </AlertDialog>
  );
}

export const editSupplier = (supplier?: Supplier) => showDialog((close) => <SupplierForm supplier={supplier} close={() => close()} />);
