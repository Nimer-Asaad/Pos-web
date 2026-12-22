import { useState } from 'react';

import { db } from '@/data/db';
import { upsertCustomer } from '@/domain/customers';
import { Button, Gap } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';

function AddCustomerDialog({ close }: { close: (id?: string) => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim()) return snack('Name is required');
    setSaving(true);
    try {
      const id = await db.tx((tx) => upsertCustomer(tx, { name: name.trim(), phone: phone.trim() || null }));
      close(id);
      snack('Customer added');
    } catch {
      snack('Save failed');
      setSaving(false);
    }
  };

  return (
    <AlertDialog title="Add Customer" width={360} actions={<>
      <Button kind="text" label="Cancel" disabled={saving} onPress={() => close()} />
      <Button label="Save" loading={saving} onPress={() => void save()} />
    </>}>
      <Field label="Name" value={name} onChange={setName} autoFocus />
      <Gap h={12} />
      <Field label="Phone (optional)" value={phone} onChange={setPhone} onSubmit={() => void save()} />
    </AlertDialog>
  );
}

/** Resolves to the new customer's id, or undefined when cancelled. */
export const addCustomer = () => showDialog<string>((close) => <AddCustomerDialog close={close} />);
