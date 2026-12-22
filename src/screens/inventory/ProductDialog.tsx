import { useState } from 'react';
import { Image, View } from 'react-native';

import { useT } from '@/core/i18n';
import { moneyInput, parseCount, parseMoney } from '@/core/money';
import { pickImage } from '@/core/pickImage';
import { useTheme } from '@/core/theme';
import { uuid } from '@/core/uuid';
import { db } from '@/data/db';
import type { Product } from '@/data/schema';
import { M } from '@/design/tokens';
import { Button, Col, Divider, Icon, Row, Txt } from '@/ui/basic';
import { Field, Suggest, SwitchTile } from '@/ui/forms';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';
import { canShow } from '@/ui/ProductImage';

export const categoryNames = [['اكسيسوارات', 'Accessories'], ['أجهزه محموله', 'Mobile Devices'], ['لزقات ماكنه', 'Machine Stickers'], ['قطع صيانه', 'Spare Parts']] as const;

const tracksImei = (category: string) => category.trim().toLowerCase() === 'phones';

function ProductForm({ product, close }: { product?: Product; close: () => void }) {
  const { t, tr, isAr } = useT();
  const theme = useTheme();
  const [form, setForm] = useState({
    name: product?.name ?? '', barcode: product?.barcode ?? '', category: product?.category ?? '',
    sell: product ? moneyInput(product.sellPrice) : '', cost: product ? moneyInput(product.costPrice) : '', qty: `${product?.qty ?? 0}`,
  });
  const [trackImei, setTrackImei] = useState(product?.trackImei ?? false);
  const [image, setImage] = useState(product?.imagePath ?? null);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const choose = async () => {
    try {
      const picked = await pickImage();
      if (picked) setImage(picked);
    } catch (e) {
      snack(tr(`فشل تحميل الصورة: ${String(e)}`, `Image upload failed: ${String(e)}`));
    }
  };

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
        if (product) tx.update('products', product.id, values);
        else tx.insert('products', { id: uuid(), ...values, createdAt: Date.now() });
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
        <SwitchTile title="Track IMEI" value={trackImei} onChange={tracksImei(form.category) ? setTrackImei : undefined} />
        <Divider />
        <Txt v="mTitleSmall" center>{tr('صورة المنتج', 'Product Image')}</Txt>
        <View style={{ height: 120, borderRadius: 8, borderWidth: 1, borderColor: theme.divider, backgroundColor: theme.fill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          {canShow(image) ? <Image source={{ uri: image! }} resizeMode="cover" style={{ width: '100%', height: '100%' }} /> : <Icon name={image ? 'broken_image_outlined' : 'image_outlined'} size={image ? 24 : 40} color={theme.sub} />}
        </View>
        <Row gap={8}>
          <Button dense style={{ flex: 1 }} icon="image" label={tr('اختر', 'Choose')} onPress={() => void choose()} />
          {image ? <Button dense style={{ flex: 1 }} icon="delete" color={M.red[600]} label={tr('حذف', 'Remove')} onPress={() => setImage(null)} /> : null}
        </Row>
      </Col>
    </AlertDialog>
  );
}

export const editProduct = (product?: Product) => showDialog((close) => <ProductForm product={product} close={() => close()} />);
