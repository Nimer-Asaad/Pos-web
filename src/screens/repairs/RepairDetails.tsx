import { useState } from 'react';
import { FlatList, useWindowDimensions, View } from 'react-native';

import { useT } from '@/core/i18n';
import { formatMoney, parseMoney } from '@/core/money';
import { db, useQuery } from '@/data/db';
import type { Repair } from '@/data/schema';
import { M } from '@/design/tokens';
import { createProductWithSupplier } from '@/domain/products';
import { addRepairPart, removeRepairPart, repairLines } from '@/domain/repairs';
import { contains, sum } from '@/domain/util';
import { Button, Col, Divider, Icon, IconButton, ListItem, Row, Txt } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';
import { deliver } from './DeliveryDialog';

export const shortId = (id: string) => id.slice(0, 6);

export function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <Row style={{ alignItems: 'flex-start', paddingVertical: 4 }}>
      <Txt weight="700" color={M.grey[500]} style={{ width: 120 }}>{`${label}:`}</Txt>
      <Txt weight="500" style={{ flex: 1 }}>{value}</Txt>
    </Row>
  );
}

function ExternalPartForm({ repairId, close }: { repairId: string; close: () => void }) {
  const { tr } = useT();
  const [form, setForm] = useState({ name: '', cost: '', sell: '', supplier: '' });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const save = async () => {
    if (!form.name || !form.cost || !form.sell || !form.supplier) return;
    setSaving(true);
    try {
      await db.tx((tx) => {
        const unitPrice = parseMoney(form.sell);
        const productId = createProductWithSupplier(tx, { name: form.name.trim(), costPrice: parseMoney(form.cost), sellPrice: unitPrice, supplierName: form.supplier.trim() });
        addRepairPart(tx, { repairId, productId, qty: 1, unitPrice });
      });
      close();
    } catch (e) {
      snack(`${tr('خطأ', 'Error')}: ${String(e)}`);
      setSaving(false);
    }
  };
  return (
    <AlertDialog title={tr('إضافة قطعة خارجية', 'Add External Part')} width={360} actions={<>
      <Button kind="text" label={tr('إلغاء', 'Cancel')} onPress={close} />
      <Button dense label={tr('إنشاء وإضافة', 'Create & Add')} loading={saving} onPress={() => void save()} />
    </>}>
      <Col gap={12}>
        <Field label={tr('اسم القطعة', 'Part Name')} value={form.name} onChange={set('name')} />
        <Field money label={tr('سعر التكلفة (₪)', 'Cost Price (₪)')} helper={tr('بالشيكل (مثال: 10 = ₪10.00)', 'Enter as shekels (e.g. 10 = ₪10.00)')} value={form.cost} onChange={set('cost')} />
        <Field money label={tr('سعر البيع (₪)', 'Sell Price (₪)')} helper={tr('بالشيكل (مثال: 12 = ₪12.00)', 'Enter as shekels (e.g. 12 = ₪12.00)')} value={form.sell} onChange={set('sell')} />
        <Field label={tr('المورد / التاجر', 'Supplier / Merchant')} value={form.supplier} onChange={set('supplier')} />
      </Col>
    </AlertDialog>
  );
}

function AddPart({ repairId, close }: { repairId: string; close: () => void }) {
  const { tr } = useT();
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const products = useQuery((d) => d.all('products').filter((p) => !query || contains(p.name, query) || contains(p.barcode, query) || contains(p.category, query)), [query]);
  const pick = async (productId: string, unitPrice: number) => {
    try {
      await db.tx((tx) => addRepairPart(tx, { repairId, productId, qty: 1, unitPrice }));
      close();
    } catch (e) {
      snack(`${tr('خطأ', 'Error')}: ${String(e)}`);
    }
  };
  return (
    <AlertDialog title={tr('إضافة قطعة', 'Add Part')} width={480} actions={<Button kind="text" label={tr('إغلاق', 'Close')} onPress={close} />}>
      <Field testID="part-search" autoFocus icon="search" label={tr('بحث عن قطعة...', 'Search parts...')} hint={tr('بحث بالاسم أو الباركود أو التصنيف', 'Search by name, barcode, or category')} value={query} onChange={setQuery} suffix={query ? <IconButton icon="clear" label={tr('مسح', 'Clear')} onPress={() => setQuery('')} /> : null} />
      <ListItem style={{ marginTop: 12 }} leading={<Icon name="build" />} title={tr('إنشاء قطعة خارجية', 'Create External Part')} subtitle={tr('لقطعة غير موجودة بالمخزون', 'For parts not in inventory')} onPress={() => { close(); void showDialog((done) => <ExternalPartForm repairId={repairId} close={() => done()} />); }} />
      <Divider />
      <View style={{ height: Math.max(160, height * 0.4) }}>
        {products.length ? (
          <FlatList data={products} keyExtractor={(p) => p.id} ItemSeparatorComponent={Divider} renderItem={({ item: p }) => (
            <ListItem title={p.name} subtitle={tr(`الكمية: ${p.qty} | السعر: ${formatMoney(p.sellPrice)}`, `Stock: ${p.qty} | Price: ${formatMoney(p.sellPrice)}`)} onPress={() => void pick(p.id, p.sellPrice)} />
          )} />
        ) : (
          <Col flex={1} gap={16} style={{ alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="search_off" size={48} color={M.grey[500]} />
            <Txt color={M.grey[500]}>{query ? tr(`لا توجد نتائج عن "${query}"`, `No results found for "${query.toLowerCase()}"`) : tr('لا توجد منتجات', 'No products available')}</Txt>
          </Col>
        )}
      </View>
    </AlertDialog>
  );
}

function Details({ id, close }: { id: string; close: () => void }) {
  const { tr, word } = useT();
  const repair = useQuery((d) => d.get('repairs', id), [id]);
  const parts = useQuery((d) => repairLines(d, id), [id]);
  if (!repair) return null;
  const open = repair.status !== 'Delivered';
  const remove = (partId: string) => void db.tx((tx) => removeRepairPart(tx, partId)).catch((e) => snack(`${tr('خطأ', 'Error')}: ${String(e)}`));
  return (
    <AlertDialog
      width={420}
      title={<Row style={{ justifyContent: 'space-between' }}><Txt v="mHeadlineSmall">{tr('تفاصيل الصيانة', 'Repair Details')}</Txt><IconButton icon="close" label={tr('إغلاق', 'Close')} onPress={close} /></Row>}
      actions={open ? <Button dense label={tr('متابعة للتسليم', 'Proceed to Delivery')} onPress={() => { close(); void deliver(repair); }} /> : null}>
      <DetailRow label="ID" value={shortId(repair.id)} />
      <DetailRow label={tr('العميل', 'Customer')} value={repair.customerName} />
      {repair.customerPhone !== null ? <DetailRow label={tr('الهاتف', 'Phone')} value={repair.customerPhone} /> : null}
      <Divider style={{ marginVertical: 8 }} />
      <DetailRow label={tr('الجهاز', 'Device')} value={repair.device} />
      {repair.model !== null ? <DetailRow label={tr('الموديل', 'Model')} value={repair.model} /> : null}
      {repair.imei !== null ? <DetailRow label="IMEI" value={repair.imei} /> : null}
      <Txt weight="700" style={{ marginTop: 8 }}>{tr('المشكلة:', 'Issue:')}</Txt>
      <Txt>{repair.issue}</Txt>
      <Divider style={{ marginVertical: 8 }} />
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt size={18} weight="700">{tr('القطع', 'Parts')}</Txt>
        {open ? <Button testID="part-add" kind="text" icon="add" label={tr('إضافة قطعة', 'Add Part')} onPress={() => void showDialog((done) => <AddPart repairId={id} close={() => done()} />)} /> : null}
      </Row>
      {parts.length ? parts.map(({ part, product }) => (
        <ListItem key={part.id} leading={<Icon name="hardware" />} title={product.name} subtitle={`${part.qty} x ${formatMoney(part.unitPrice)}`}
          trailing={<IconButton icon="delete" color={M.red[500]} label={`${tr('حذف', 'Remove')} ${product.name}`} disabled={!open} onPress={() => remove(part.id)} />} />
      )) : <Txt style={{ marginTop: 8 }}>{tr('لا توجد قطع مضافة.', 'No parts added.')}</Txt>}
      <Divider style={{ marginVertical: 8 }} />
      <DetailRow label={tr('الحالة', 'Status')} value={word(repair.status)} />
      <DetailRow label={tr('التكلفة المتوقعة (العمل)', 'Estimated Cost (Labor)')} value={formatMoney(repair.estimatedCost)} />
      <DetailRow label={tr('مجموع القطع', 'Parts Total')} value={formatMoney(sum(parts, (p) => p.part.lineTotal))} />
      {repair.finalCost > 0 ? <DetailRow label={tr('التكلفة النهائية', 'Final Cost')} value={formatMoney(repair.finalCost)} /> : null}
      <DetailRow label={tr('المدفوع (عربون)', 'Paid (Deposit)')} value={formatMoney(repair.paidAtReceive)} />
      {repair.paidAtDelivery > 0 ? <DetailRow label={tr('المدفوع (التسليم)', 'Paid (Delivery)')} value={formatMoney(repair.paidAtDelivery)} /> : null}
    </AlertDialog>
  );
}

export const showRepair = (repair: Repair) => showDialog((close) => <Details id={repair.id} close={() => close()} />);
