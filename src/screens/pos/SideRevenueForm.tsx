import { useState } from 'react';
import { ScrollView } from 'react-native';

import { useT } from '@/core/i18n';
import { parseMoney } from '@/core/money';
import { db } from '@/data/db';
import { addSideRevenue } from '@/domain/services';
import { Button, Txt } from '@/ui/basic';
import { Field, Select } from '@/ui/forms';
import { snack } from '@/ui/overlay';

const categories = { icloud: 'iCloud', consultation: 'استشارة', maintenance: 'صيانة', other: 'أخرى' } as const;
type Category = keyof typeof categories;
const empty = { category: 'icloud' as Category, description: '', amount: '', customer: '', notes: '' };

export function SideRevenueForm() {
  const { tr, isAr } = useT();
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof empty) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    const amount = parseMoney(form.amount);
    const description = form.description.trim();
    if (!description) return snack(tr('يجب إدخال وصف الخدمة', 'Must enter service description'));
    if (amount <= 0) return snack(tr('يجب إدخال مبلغ صحيح', 'Must enter valid amount'));
    setSaving(true);
    try {
      await db.tx((tx) => addSideRevenue(tx, { category: form.category, description, amount, customerName: form.customer.trim() || null, notes: form.notes.trim() || null }));
      setForm(empty);
      snack(tr('تم إضافة الربح الجانبي بنجاح', 'Side revenue added successfully'));
    } catch (e) {
      snack(tr(`خطأ: ${String(e)}`, `Error: ${String(e)}`));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
      <Txt v="mTitleLarge">{tr('إضافة ربح جانبي', 'Add Side Revenue')}</Txt>
      <Select value={form.category} onChange={set('category')} options={(Object.keys(categories) as Category[]).map((c) => ({ value: c, label: isAr ? categories[c] : c }))} />
      <Field icon="description" value={form.description} onChange={set('description')} hint={tr('وصف الخدمة', 'Service description')} />
      <Field icon="attach_money" money value={form.amount} onChange={set('amount')} hint={tr('المبلغ', 'Amount')} suffix={<Txt>ر.س</Txt>} />
      <Field icon="person" value={form.customer} onChange={set('customer')} hint={tr('اسم العميل (اختياري)', 'Customer name (optional)')} />
      <Field icon="note" lines={3} value={form.notes} onChange={set('notes')} hint={tr('ملاحظات (اختياري)', 'Notes (optional)')} />
      <Button kind="gradient" label={tr('إضافة الربح', 'Add Profit')} loading={saving} onPress={() => void submit()} style={{ marginTop: 8 }} />
    </ScrollView>
  );
}
