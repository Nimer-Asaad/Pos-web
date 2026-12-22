import { useState } from 'react';

import { useT } from '@/core/i18n';
import { parseCount } from '@/core/money';
import { db } from '@/data/db';
import type { Tx } from '@/data/store';
import { Button, Col } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';

type Texts = { title: string; name: string; note: string };
type Item = { name: string; qty: number; note: string | null };

function ItemForm({ texts, save, close }: { texts: Texts; save: (tx: Tx, item: Item) => void; close: (saved?: boolean) => void }) {
  const { tr } = useT();
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await db.tx((tx) => save(tx, { name: name.trim(), qty: parseCount(qty) || 1, note: note.trim() || null }));
      close(true);
    } catch (e) {
      snack(`${tr('خطأ', 'Error')}: ${String(e)}`);
      setSaving(false);
    }
  };
  return (
    <AlertDialog title={texts.title} width={420} actions={<>
      <Button kind="text" label={tr('إلغاء', 'Cancel')} disabled={saving} onPress={() => close()} />
      <Button testID="item-save" dense label={tr('حفظ', 'Save')} loading={saving} onPress={() => void submit()} />
    </>}>
      <Col gap={12}>
        <Field testID="item-name" autoFocus label={texts.name} value={name} onChange={setName} />
        <Field digits label={tr('الكمية', 'Quantity')} value={qty} onChange={setQty} />
        <Field lines={2} label={texts.note} value={note} onChange={setNote} />
      </Col>
    </AlertDialog>
  );
}

/** A product that is wanted: name, how many and for whom. */
export const askItem = (texts: Texts, save: (tx: Tx, item: Item) => void) => showDialog<boolean>((close) => <ItemForm texts={texts} save={save} close={close} />);
