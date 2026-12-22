import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useT } from '@/core/i18n';
import { formatMoney, parseCount, parseMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import { C, M } from '@/design/tokens';
import { createPurchase, listSuppliers } from '@/domain/suppliers';
import { sum } from '@/domain/util';
import { AppCard, Button, Col, Divider, Icon, IconButton, Pair, Row, Tap, Txt } from '@/ui/basic';
import { Field, Select } from '@/ui/forms';
import { showDialog, snack } from '@/ui/overlay';
import { Panel } from '@/ui/Panel';
import { pickProduct } from './PickProduct';

type Line = { key: number; productId: string; name: string; qty: string; cost: string };
const lineTotal = (l: Line) => parseCount(l.qty) * parseMoney(l.cost);

function LineRow({ line, narrow, onChange, onRemove }: { line: Line; narrow: boolean; onChange: (change: Partial<Line>) => void; onRemove: () => void }) {
  const theme = useTheme();
  const { tr } = useT();
  const choose = async () => {
    const p = await pickProduct();
    if (p) onChange({ productId: p.id, name: p.name, ...(parseMoney(line.cost) === 0 && { cost: (p.costPrice / 100).toFixed(2) }) });
  };
  return (
    <Row gap={8} style={{ padding: 8, borderWidth: 1, borderColor: theme.border, borderRadius: 8, flexWrap: narrow ? 'wrap' : 'nowrap' }}>
      <Tap testID="line-product" label={line.name || tr('اختر', 'Select')} onPress={() => void choose()} style={{ flexGrow: 1, flexBasis: narrow ? '100%' : 0, padding: 12, borderWidth: 1, borderColor: theme.border, borderRadius: 8 }}>
        <Row gap={8}>
          <Icon name={line.productId ? 'check_circle' : 'search'} size={20} color={line.productId ? M.green[500] : M.grey[500]} />
          <Txt size={13} color={line.name ? undefined : M.grey[600]} style={{ flex: 1 }}>{line.name || tr('اختر', 'Select')}</Txt>
        </Row>
      </Tap>
      <Field testID="line-qty" dense digits label={tr('الكمية', 'Qty')} style={{ width: 80 }} value={line.qty} onChange={(qty) => onChange({ qty })} />
      <Field testID="line-cost" dense money suffix="₪" label={tr('سعر الوحدة', 'Unit Cost')} style={{ width: 110 }} value={line.cost} onChange={(cost) => onChange({ cost })} />
      <Txt size={13} weight="700" style={{ minWidth: 80 }}>{formatMoney(lineTotal(line))}</Txt>
      <IconButton icon="delete" size={20} color={M.red[500]} label={tr('حذف', 'Remove')} onPress={onRemove} />
    </Row>
  );
}

function NewPurchase({ close }: { close: () => void }) {
  const { tr } = useT();
  const { width } = useWindowDimensions();
  const suppliers = useQuery((d) => listSuppliers(d, '', 100), []);
  const [supplierId, setSupplierId] = useState<string | null>(null);
  const [number, setNumber] = useState('');
  const [paid, setPaid] = useState('0');
  const [discount, setDiscount] = useState('0');
  const [lines, setLines] = useState<Line[]>([]);
  const [saving, setSaving] = useState(false);
  const total = sum(lines, lineTotal);
  const afterDiscount = total - parseMoney(discount);
  const remaining = afterDiscount - parseMoney(paid);

  const save = async () => {
    if (!lines.length) return snack(tr('أضف صنفاً واحداً على الأقل', 'Add at least one item'));
    const items = lines.map((l) => ({ productId: l.productId, qty: parseCount(l.qty), unitCost: parseMoney(l.cost), lineTotal: lineTotal(l) }));
    if (items.some((i) => !i.productId || i.qty <= 0 || i.unitCost <= 0)) return snack(tr('عبّئ تفاصيل كل الأصناف', 'Please fill all item details'));
    setSaving(true);
    try {
      await db.tx((tx) => createPurchase(tx, { supplierId, invoiceNumber: number || null, items, paid: parseMoney(paid), discount: parseMoney(discount) }));
      close();
      snack(tr('تم حفظ الفاتورة بنجاح', 'Purchase created successfully'));
    } catch (e) {
      snack(`${tr('خطأ', 'Failed')}: ${String(e)}`);
      setSaving(false);
    }
  };

  return (
    <Panel icon="shopping_cart_checkout" title={tr('فاتورة شراء جديدة', 'New Purchase Invoice')} close={close} width={900} height={[460, 700]} footer={<>
      <Button style={{ flex: 1 }} kind="outlined" label={tr('إلغاء', 'Cancel')} disabled={saving} onPress={close} />
      <Button testID="purchase-save" style={{ flex: 1 }} label={tr('حفظ', 'Save')} loading={saving} onPress={() => void save()} />
    </>}>
      <Row gap={16}>
        <Select testID="purchase-supplier" style={{ flex: 1 }} label={tr('المورد (اختياري)', 'Supplier (Optional)')} value={supplierId} onChange={setSupplierId} options={[{ value: null, label: tr('بدون مورد', 'No supplier') }, ...suppliers.map((s) => ({ value: s.id, label: s.name }))]} />
        <Field style={{ flex: 1 }} label={tr('رقم الفاتورة', 'Invoice Number')} value={number} onChange={setNumber} />
      </Row>
      <Divider style={{ marginVertical: 16 }} />
      <Row style={{ justifyContent: 'space-between', marginBottom: 16 }}>
        <Txt v="mTitleMedium" weight="700">{tr('الأصناف', 'Line Items')}</Txt>
        <Button testID="line-add" dense icon="add" label={tr('إضافة', 'Add Item')} onPress={() => setLines((all) => [...all, { key: (all.at(-1)?.key ?? 0) + 1, productId: '', name: '', qty: '', cost: '' }])} />
      </Row>
      {lines.length ? (
        <Col gap={8}>
          {lines.map((l) => (
            <LineRow key={l.key} line={l} narrow={width < 700} onRemove={() => setLines((all) => all.filter((x) => x.key !== l.key))}
              onChange={(change) => setLines((all) => all.map((x) => (x.key === l.key ? { ...x, ...change } : x)))} />
          ))}
        </Col>
      ) : <AppCard padding={24}><Txt center weight="600">لا توجد أصناف. اضغط &quot;إضافة&quot;</Txt></AppCard>}
      <View style={{ height: 16 }} />
      <AppCard>
        <Col gap={12}>
          <Pair label={tr('الإجمالي', 'Total')} value={formatMoney(total)} size={17} bold color={C.blue600} />
          <Row gap={8}>
            <Field testID="purchase-discount" money suffix="₪" style={{ flex: 2 }} label={tr('خصم الفاتورة', 'Invoice Discount')} value={discount} onChange={setDiscount} />
            <Field testID="purchase-paid" money suffix="₪" style={{ flex: 1 }} label={tr('المدفوع', 'Paid')} value={paid} onChange={setPaid} />
          </Row>
          <Pair label={tr('بعد الخصم', 'After Discount')} value={formatMoney(afterDiscount)} bold color={M.orange[500]} />
          <Pair label={tr('المتبقي', 'Remaining')} value={formatMoney(remaining)} bold color={remaining > 0 ? M.red[500] : M.green[500]} />
        </Col>
      </AppCard>
    </Panel>
  );
}

export const newPurchase = () => showDialog((close) => <NewPurchase close={() => close()} />);
