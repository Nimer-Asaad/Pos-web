import { useState } from 'react';
import { FlatList, useWindowDimensions } from 'react-native';

import { useT } from '@/core/i18n';
import { formatMoney, parseCount, parseMoney } from '@/core/money';
import { uuid } from '@/core/uuid';
import { db, useQuery } from '@/data/db';
import type { Product } from '@/data/schema';
import { addProductWithStock, searchProducts } from '@/domain/products';
import { categoryNames } from '@/screens/inventory/ProductDialog';
import { Button, Col, ListItem, Row, Txt } from '@/ui/basic';
import { Field, Select, SwitchTile } from '@/ui/forms';
import { ImagePicker } from '@/ui/ImagePicker';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';

function NewProduct({ name: initial, close }: { name: string; close: (p?: Product) => void }) {
  const { tr, isAr } = useT();
  const categories = categoryNames.map((c) => c[isAr ? 0 : 1]);
  const [form, setForm] = useState({ name: initial, barcode: '', sell: '', cost: '', qty: '0' });
  const [category, setCategory] = useState<string>(categories[3]!);
  const [trackImei, setTrackImei] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    const costPrice = parseMoney(form.cost);
    if (!form.name.trim() || costPrice <= 0) return snack(tr('أدخل الاسم وسعر الشراء بشكل صحيح', 'Enter valid name and cost'));
    setSaving(true);
    try {
      const id = uuid();
      // Without a selling price it sells at cost.
      await db.tx((tx) => addProductWithStock(tx, { id, name: form.name.trim(), barcode: form.barcode.trim() || null, category, sellPrice: parseMoney(form.sell) || costPrice, costPrice, qty: parseCount(form.qty), trackImei, imagePath: image, createdAt: Date.now() }));
      close(db.get('products', id));
    } catch (e) {
      snack(`${tr('خطأ', 'Failed')}: ${String(e)}`);
      setSaving(false);
    }
  };

  return (
    <AlertDialog title={tr('إضافة قطعة جديدة', 'Add New Product')} width={420} actions={<>
      <Button kind="text" label={tr('إلغاء', 'Cancel')} disabled={saving} onPress={() => close()} />
      <Button testID="new-product-save" dense label={tr('حفظ القطعة', 'Save Product')} loading={saving} onPress={() => void save()} />
    </>}>
      <Col gap={10}>
        <Field testID="new-product-name" label={tr('اسم القطعة', 'Product name')} value={form.name} onChange={set('name')} />
        <Field label={tr('الباركود (اختياري)', 'Barcode (optional)')} value={form.barcode} onChange={set('barcode')} />
        <Select label={tr('التصنيف', 'Category')} value={category} onChange={setCategory} options={categories.map((c) => ({ value: c as string, label: c }))} />
        <Field money suffix="₪" label={tr('سعر البيع', 'Sell price')} value={form.sell} onChange={set('sell')} />
        <Field testID="new-product-cost" money suffix="₪" label={tr('سعر الشراء', 'Cost price')} value={form.cost} onChange={set('cost')} />
        <Field digits label={tr('الكمية', 'Quantity')} value={form.qty} onChange={set('qty')} />
        <SwitchTile title={tr('تتبع رقم IMEI', 'Track IMEI')} value={trackImei} onChange={setTrackImei} />
        <ImagePicker image={image} onChange={setImage} />
      </Col>
    </AlertDialog>
  );
}

function PickProduct({ close }: { close: (p?: Product) => void }) {
  const { tr } = useT();
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const products = useQuery((d) => searchProducts(d, query), [query]);
  const create = async () => {
    const made = await showDialog<Product>((done) => <NewProduct name={query.trim()} close={done} />);
    if (made) close(made);
  };
  return (
    <AlertDialog width={460} title={<Row><Txt v="mHeadlineSmall" style={{ flex: 1 }}>{tr('اختيار قطعة', 'Select Product')}</Txt><Button testID="pick-new" kind="text" icon="add" label={tr('قطعة جديدة', 'New Product')} onPress={() => void create()} /></Row>}>
      <Col gap={10} style={{ height: Math.min(460, Math.max(280, height * 0.65 - 40)) }}>
        <Field testID="pick-search" icon="search" hint={tr('ابحث باسم القطعة أو الباركود', 'Search by name or barcode')} value={query} onChange={setQuery} />
        {products.length ? (
          <FlatList style={{ flex: 1 }} keyboardShouldPersistTaps="handled" data={products} keyExtractor={(p) => p.id} renderItem={({ item: p }) => (
            <ListItem title={p.name} subtitle={`${p.category} • ${tr('متوفر', 'Stock')}: ${p.qty}`} trailing={<Txt weight="700">{formatMoney(p.costPrice)}</Txt>} onPress={() => close(p)} />
          )} />
        ) : (
          <Col flex={1} gap={8} style={{ alignItems: 'center', justifyContent: 'center' }}>
            <Txt>{tr('لا توجد نتائج', 'No matching products')}</Txt>
            <Button dense kind="outlined" icon="add" label={tr('إضافة القطعة', 'Add this product')} onPress={() => void create()} />
          </Col>
        )}
      </Col>
    </AlertDialog>
  );
}

export const pickProduct = () => showDialog<Product>((close) => <PickProduct close={close} />);
