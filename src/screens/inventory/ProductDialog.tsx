import { useState } from 'react';

import { useT } from '@/core/i18n';
import { moneyInput, parseCount, parseMoney } from '@/core/money';
import { uuid } from '@/core/uuid';
import { db } from '@/data/db';
import type { Product } from '@/data/schema';
import { addProductWithStock, updateProduct } from '@/domain/products';
import { Button, Col, Divider } from '@/ui/basic';
import { Field, Suggest, SwitchTile } from '@/ui/forms';
import { ImagePicker } from '@/ui/ImagePicker';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';

export const categoryNames = [['اكسيسوارات', 'Accessories'], ['أجهزه محموله', 'Mobile Devices'], ['لزقات ماكنه', 'Machine Stickers'], ['قطع صيانه', 'Spare Parts']] as const;

const tracksImei = (category: string) => category.trim().toLowerCase() === 'phones';

function ProductForm({ product, close }: { product?: Product; close: () => void }) {
  const { t, tr, isAr } = useT();
  const [form, setForm] = useState({
    name: product?.name ?? '', barcode: product?.barcode ?? '', category: product?.category ?? '',
    sell: product ? moneyInput(product.sellPrice) : '', cost: product ? moneyInput(product.costPrice) : '', qty: `${product?.qty ?? 0}`,
  });
  const [trackImei, setTrackImei] = useState(product?.trackImei ?? false);
  const [image, setImage] = useState(product?.imagePath ?? null);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    const values = {
      name: form.name.trim(), barcode: form.barcode.trim() || null, category: form.category.trim(),
      sellPrice: parseMoney(form.sell), costPrice: parseMoney(form.cost), qty: parseCount(form.qty),
      trackImei: tracksImei(form.category) && trackImei, imagePath: image,
    };
    if (!values.name || !values.category) return snack(tr('فشل الحفظ', 'Save failed'));
    setSaving(true);
    try {
      await db.tx((tx) => {
        if (product) updateProduct(tx, product.id, values);
        else addProductWithStock(tx, { id: uuid(), ...values, createdAt: Date.now() });
      });
      close();
    } catch (e) {
      snack(tr(`فشل الحفظ: ${String(e)}`, `Save failed: ${String(e)}`));
      setSaving(false);
    }
  };

  return (
    <AlertDialog title={product ? t('editProduct') : t('addProduct')} width={420} actions={<>
      <Button kind="text" label={t('cancel')} disabled={saving} onPress={close} />
      <Button testID="product-save" dense label={t('save')} loading={saving} onPress={() => void save()} />
    </>}>
      <Col gap={12}>
        <Field testID="product-name" label={t('name')} value={form.name} onChange={set('name')} />
        <Field label={tr('الباركود (اختياري)', 'Barcode (optional)')} value={form.barcode} onChange={set('barcode')} />
        <Suggest testID="product-category" label={t('category')} value={form.category} onChange={(v) => { set('category')(v); if (!tracksImei(v)) setTrackImei(false); }} options={categoryNames.map((c) => c[isAr ? 0 : 1])} />
        <Field testID="product-price" money label={t('price')} value={form.sell} onChange={set('sell')} />
        <Field testID="product-cost" money label={t('cost')} value={form.cost} onChange={set('cost')} />
        <Field testID="product-qty" digits label={t('quantity')} value={form.qty} onChange={set('qty')} />
        <SwitchTile title={tr('تتبع رقم IMEI', 'Track IMEI')} value={trackImei} onChange={tracksImei(form.category) ? setTrackImei : undefined} />
        <Divider />
        <ImagePicker image={image} onChange={setImage} />
      </Col>
    </AlertDialog>
  );
}

export const editProduct = (product?: Product) => showDialog((close) => <ProductForm product={product} close={() => close()} />);
