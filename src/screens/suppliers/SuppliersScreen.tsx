import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { create } from 'zustand';

import { fmtDate } from '@/core/dates';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import type { Row as DbRow, Supplier } from '@/data/schema';
import { alpha, C, M } from '@/design/tokens';
import { addMissingNote, deleteSupplier, listSuppliers, missingNotes } from '@/domain/suppliers';
import { AppCard, Button, Col, Divider, Icon, IconButton, Row, Screen, Txt } from '@/ui/basic';
import { Field, MenuButton, Select } from '@/ui/forms';
import { confirmDialog, snack } from '@/ui/overlay';
import { askItem } from './AskItem';
import { openRequests } from './RequestsScreen';
import { showSupplier } from './SupplierDetails';
import { editSupplier } from './SupplierForm';

const useSearch = create(() => ({ query: '' }));

function MissingPanel() {
  const { tr } = useT();
  const [status, setStatus] = useState<string | null>('open');
  const notes = useQuery((d) => missingNotes(d, status), [status]);
  const add = () => askItem(
    { title: tr('قطعة ناقصة (عامة)', 'Global missing item'), name: tr('اسم القطعة *', 'Item name *'), note: tr('تفاصيل الزبون (اختياري)', 'Customer details (optional)') },
    (tx, i) => addMissingNote(tx, { itemName: i.name, qty: i.qty, note: i.note }),
  );
  const toggle = (id: string, done: boolean) => void db.tx((tx) => tx.update('missingProductsNotes', id, { status: done ? 'open' : 'done', updatedAt: Date.now() }));
  const remove = async (n: DbRow<'missingProductsNotes'>) => {
    const ok = await confirmDialog({ title: tr('حذف', 'Delete'), message: tr(`حذف القطعة "${n.itemName}"؟`, `Delete "${n.itemName}"?`), confirm: tr('حذف', 'Delete'), color: M.red[500] });
    if (ok) await db.tx((tx) => tx.remove('missingProductsNotes', n.id));
  };
  return (
    <AppCard padding={8} style={{ flex: 1 }}>
      <Txt weight="700">{tr('النواقص (ملاحظات)', 'Missing items (notes)')}</Txt>
      <Row gap={4} style={{ marginTop: 4, marginBottom: 6 }}>
        <Select dense style={{ flex: 1 }} label={tr('الحالة', 'Status')} value={status} onChange={setStatus} options={[{ value: null, label: tr('الكل', 'All') }, { value: 'open', label: tr('مفتوح', 'Open') }, { value: 'done', label: tr('تم', 'Done') }]} />
        <IconButton testID="missing-add" icon="add_circle_outline" size={18} label={tr('إضافة', 'Add')} onPress={() => void add()} />
      </Row>
      {notes.length ? (
        <FlatList style={{ flex: 1 }} data={notes} keyExtractor={(n) => n.id} ItemSeparatorComponent={Divider} renderItem={({ item: n }) => {
          const done = n.status === 'done';
          return (
            <Row gap={4} style={{ paddingVertical: 4 }}>
              <IconButton icon={done ? 'check_circle' : 'radio_button_unchecked'} size={18} color={done ? M.green[500] : M.grey[500]} label={tr('تم', 'Done')} onPress={() => toggle(n.id, done)} />
              <Col flex={1} style={{ minWidth: 0 }}>
                <Txt size={12} style={done ? { textDecorationLine: 'line-through' } : undefined}>{n.itemName}</Txt>
                {n.customerNote?.trim() ? <Txt size={10} lines={1}>{n.customerNote}</Txt> : null}
                <Txt size={9} color={M.grey[600]}>{fmtDate(new Date(n.createdAt)).slice(5)}</Txt>
              </Col>
              <IconButton icon="delete_outline" size={16} color={M.red[500]} label={`${tr('حذف', 'Delete')} ${n.itemName}`} onPress={() => void remove(n)} />
            </Row>
          );
        }} />
      ) : <Col flex={1} style={{ alignItems: 'center', justifyContent: 'center' }}><Txt size={12}>{tr('ما في نواقص حالياً', 'No missing items yet')}</Txt></Col>}
    </AppCard>
  );
}

export function SuppliersScreen() {
  const { tr } = useT();
  const theme = useTheme();
  const { query } = useSearch();
  const [width, setWidth] = useState(0);
  const suppliers = useQuery((d) => listSuppliers(d, query, 100), [query]);

  const remove = async (s: Supplier) => {
    const ok = await confirmDialog({
      title: tr('تأكيد الحذف', 'Confirm deletion'), confirm: tr('حذف', 'Delete'), color: M.red[500],
      message: tr(`هل أنت متأكد من حذف المورد "${s.name}"؟\n\nسيتم حذف جميع الفواتير والأصناف المرتبطة به.`, `Are you sure you want to delete supplier "${s.name}"?\n\nAll linked invoices and items will be removed.`),
    });
    if (!ok) return;
    try {
      await db.tx((tx) => deleteSupplier(tx, s.id));
      snack(tr('تم حذف المورد بنجاح', 'Supplier deleted successfully'));
    } catch {
      snack(tr('فشل حذف المورد', 'Failed to delete supplier'), { color: M.red[500] });
    }
  };

  const card = (s: Supplier) => (
    <AppCard onPress={() => void showSupplier(s)}>
      <Row gap={16}>
        <View style={{ padding: 8, borderRadius: 8, backgroundColor: alpha(C.purple600, 0.1) }}><Icon name="local_shipping" color={C.purple600} /></View>
        <Col flex={1} gap={4} style={{ minWidth: 0 }}>
          <Txt v="mBodyLarge" weight="700">{s.name}</Txt>
          {s.phone ? <Txt color={theme.sub}>{s.phone}</Txt> : null}
          {s.address ? <Txt color={theme.sub}>{s.address}</Txt> : null}
        </Col>
        <IconButton icon="playlist_add_check" label={tr('طلبات الزبائن', 'Customer requests')} onPress={() => void openRequests(s)} />
        <MenuButton label={s.name} items={[
          { label: tr('طلبات الزبائن', 'Customer requests'), onPress: () => void openRequests(s) },
          { label: tr('تعديل', 'Edit'), onPress: () => void editSupplier(s) },
          { label: tr('حذف', 'Delete'), color: M.red[500], onPress: () => void remove(s) },
        ]} />
      </Row>
    </AppCard>
  );

  const wide = width >= 900;
  return (
    <Screen title={tr('الموردون', 'Suppliers')}>
      <View style={{ flex: 1, minHeight: 0, width: '100%', maxWidth: 1000, alignSelf: 'center', padding: 16 }}>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flex: 1, minHeight: 0, flexDirection: wide ? 'row' : 'column', gap: 16 }}>
          <View style={wide ? { width: 260 } : { height: 200 }}><MissingPanel /></View>
          <Col flex={1} gap={16} style={{ minWidth: 0, minHeight: 0 }}>
            <Row gap={16}>
              <AppCard style={{ flex: 1, paddingVertical: 0 }}>
                <Row gap={12}><Icon name="search" color={theme.sub} /><Field bare style={{ flex: 1 }} hint={tr('بحث عن مورد', 'Search supplier')} value={query} onChange={(q) => useSearch.setState({ query: q })} /></Row>
              </AppCard>
              <Button testID="supplier-add" kind="gradient" icon="add" label={tr('إضافة', 'Add')} onPress={() => void editSupplier()} />
            </Row>
            {suppliers.length ? <FlatList style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }} data={suppliers} keyExtractor={(s) => s.id} renderItem={({ item }) => card(item)} /> : (
              <Col flex={1} gap={16} style={{ alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="local_shipping_outlined" size={64} color={M.grey[300]} />
                <Txt size={16} color={M.grey[500]}>{tr('لا توجد موردون', 'No suppliers found')}</Txt>
              </Col>
            )}
          </Col>
        </View>
      </View>
    </Screen>
  );
}
