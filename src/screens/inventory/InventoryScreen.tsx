import { useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { create } from 'zustand';

import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import type { Product } from '@/data/schema';
import { alpha, bp, C, M } from '@/design/tokens';
import { filterInventory, inventoryStats, noFilter } from '@/domain/inventory';
import { deleteProduct } from '@/domain/products';
import { askCostPassword, recoverCostPassword } from '@/screens/settings/costPassword';
import { AppCard, Button, Col, Icon, IconButton, Row, Screen, Tap, Txt, type IconName } from '@/ui/basic';
import { DataTable } from '@/ui/DataTable';
import { Field } from '@/ui/forms';
import { confirmDialog, snack } from '@/ui/overlay';
import { ProductImage } from '@/ui/ProductImage';
import { askFilter } from './FilterDialog';
import { categoryNames, editProduct } from './ProductDialog';

/** Search and filters stay as they were when coming back to the screen. */
const useFilter = create(() => noFilter);

function Stat({ icon, color, title, value }: { icon: IconName; color: string; title: string; value: string }) {
  const theme = useTheme();
  return (
    <Row gap={10} style={{ flexGrow: 1, flexBasis: 0, minWidth: 150, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: theme.divider, backgroundColor: theme.fill }}>
      <View style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(color, 0.15) }}><Icon name={icon} size={18} color={color} /></View>
      <Col flex={1} gap={3} style={{ minWidth: 0 }}>
        <Txt v="mLabelMedium" lines={1}>{title}</Txt>
        <Txt v="mTitleMedium" weight="700" lines={1}>{value}</Txt>
      </Col>
    </Row>
  );
}

export function InventoryScreen() {
  const { t, tr, isAr } = useT();
  const theme = useTheme();
  const narrow = bp.isMobile(useWindowDimensions().width);
  const filter = useFilter();
  const products = useQuery((d) => d.all('products'));
  const stats = useMemo(() => inventoryStats(products), [products]);
  const shown = useMemo(() => filterInventory(products, filter), [products, filter]);
  const [costVisible, setCostVisible] = useState(false);

  const categoryLabel = (category: string) => {
    const c = category.trim().toLowerCase();
    const known = categoryNames.find((pair) => pair.some((n) => n.toLowerCase() === c));
    if (known) return known[isAr ? 0 : 1];
    if (c === 'smartphones' || c === 'phones') return t('category_smartphones');
    if (c === 'electrical' || c === 'electronics') return t('category_electrical');
    return category.trim() ? category : '-';
  };

  const toggleCost = async () => {
    if (costVisible) return setCostVisible(false);
    const ok = await askCostPassword({
      title: tr('عرض التكلفة', 'Show Cost'),
      forgot: () => void recoverCostPassword({
        title: tr('استعادة كلمة مرور التكلفة', 'Recover Cost Password'),
        hint: tr('أدخل رمز الاستعادة (0000)', 'Enter recovery code (0000)'),
        confirm: tr('حفظ', 'Save'),
        done: tr('تم تحديث كلمة المرور بنجاح', 'Password updated successfully'),
        refused: tr('رمز الاستعادة أو كلمة المرور غير صحيحة', 'Recovery code or password is invalid'),
      }),
    });
    if (!ok) return;
    setCostVisible(true);
    snack(tr('تم إظهار التكلفة بنجاح', 'Cost is now visible'));
  };

  const authorize = () => askCostPassword({ title: tr('تأكيد العملية', 'Confirm Operation') });
  const edit = async (p: Product) => { if (await authorize()) void editProduct(p); };
  const remove = async (p: Product) => {
    if (!(await authorize())) return;
    const ok = await confirmDialog({
      title: tr('حذف المنتج', 'Delete Product'),
      message: tr(`هل أنت متأكد من حذف المنتج "${p.name}"؟`, `Are you sure you want to delete "${p.name}"?`),
      confirm: tr('حذف', 'Delete'), color: M.red[500],
    });
    if (!ok) return;
    try {
      await db.tx((tx) => deleteProduct(tx, p.id));
      snack(tr('تم حذف المنتج بنجاح', 'Product deleted successfully'), { color: M.green[500] });
    } catch (e) {
      snack(tr(`فشل حذف المنتج: ${String(e)}`, `Failed to delete product: ${String(e)}`), { color: M.red[500] });
    }
  };

  return (
    <Screen title={t('inventory')}>
      <Col flex={1} style={{ width: '100%', maxWidth: 1400, alignSelf: 'center', padding: narrow ? 8 : 24, minHeight: 0 }}>
        <AppCard padding={12}>
          <Row gap={10} style={{ flexWrap: 'wrap' }}>
            <Stat icon="category_outlined" color={C.blue600} title={tr('عدد الأصناف', 'Item Types')} value={`${stats.categories}`} />
            <Stat icon="inventory_2_outlined" color={C.green600} title={tr('عدد المنتجات', 'Products Count')} value={`${stats.products}`} />
            <Stat icon="sell_outlined" color={C.yellow600} title={tr('إجمالي سعر البيع', 'Total Sell Value')} value={formatMoney(stats.sell)} />
            <Stat icon="payments_outlined" color={C.purple600} title={tr('إجمالي الجملة', 'Total Wholesale Value')} value={formatMoney(stats.cost)} />
          </Row>
        </AppCard>
        <AppCard padding={12} style={{ marginTop: 12 }}>
          <Row gap={8} style={{ flexWrap: narrow ? 'wrap' : 'nowrap' }}>
            <Field testID="inventory-search" icon="search" style={narrow ? { width: '100%' } : { flex: 1, marginEnd: 8 }} hint={tr('ابحث بالاسم، التصنيف، السعر، الباركود...', 'Search by name, category, price, barcode...')} value={filter.query} onChange={(query) => useFilter.setState({ query })} />
            <Button icon="filter_list" label={tr('فلاتر', 'Filters')} onPress={() => void askFilter(filter).then((f) => { if (f) useFilter.setState({ ...f, query: filter.query }); })} />
            <Button testID="product-add" kind="gradient" icon="add" label={t('addProduct')} onPress={() => void editProduct()} />
          </Row>
        </AppCard>
        <AppCard padding={0} style={{ flex: 1, minHeight: 0, marginTop: narrow ? 12 : 24 }}>
          {shown.length ? (
            <DataTable
              rows={shown}
              keyOf={(p) => p.id}
              columns={[
                { key: 'name', title: t('name'), flex: 3, min: 220, cell: (p) => (
                  <Row gap={12}><ProductImage path={p.imagePath} iconSize={20} style={{ width: 40, height: 40, borderRadius: 4 }} /><Txt weight="500" lines={2} style={{ flex: 1 }}>{p.name}</Txt></Row>
                ) },
                { key: 'category', title: t('category'), flex: 1.5, min: 120, cell: (p) => (
                  <View style={{ alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 5, borderWidth: 1, borderColor: theme.divider, backgroundColor: theme.fill }}><Txt size={12} lines={1}>{categoryLabel(p.category)}</Txt></View>
                ) },
                { key: 'price', title: t('price'), flex: 1, min: 90, cell: (p) => <Txt weight="700" color={M.green[500]}>{formatMoney(p.sellPrice)}</Txt> },
                {
                  key: 'cost', flex: 1, min: 90, cell: (p) => (costVisible ? formatMoney(p.costPrice) : '••••••'),
                  title: <Tap testID="toggle-cost" label={t('cost')} onPress={() => void toggleCost()} style={{ borderRadius: 8, alignSelf: 'flex-start' }}><Row gap={6}><Txt v="mTitleSmall">{t('cost')}</Txt><Icon name={costVisible ? 'lock_open' : 'lock_outline'} size={16} /></Row></Tap>,
                },
                { key: 'qty', title: t('quantity'), flex: 0.8, min: 70, cell: (p) => {
                  const color = p.qty > 0 ? M.green[500] : M.red[500];
                  return <View style={{ alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: alpha(color, 0.1) }}><Txt weight="700" color={color}>{p.qty}</Txt></View>;
                } },
                { key: 'actions', title: t('actions'), flex: 0.8, min: 96, cell: (p) => (
                  <Row>
                    <IconButton icon="edit_outlined" color={M.blue[500]} label={`${t('edit')} ${p.name}`} onPress={() => void edit(p)} />
                    <IconButton icon="delete_outline" color={M.red[500]} label={`${t('delete')} ${p.name}`} onPress={() => void remove(p)} />
                  </Row>
                ) },
              ]}
            />
          ) : <Col flex={1} style={{ alignItems: 'center', justifyContent: 'center' }}><Txt>{tr('لا توجد منتجات', 'No products found')}</Txt></Col>}
        </AppCard>
      </Col>
    </Screen>
  );
}
