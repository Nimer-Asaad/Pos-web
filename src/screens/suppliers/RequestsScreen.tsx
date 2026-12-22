import { useState } from 'react';
import { FlatList, useWindowDimensions, View } from 'react-native';

import { fmtDateTime } from '@/core/dates';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import type { Row as DbRow, Supplier } from '@/data/schema';
import { alpha, M } from '@/design/tokens';
import { requestFromSupplier, supplierRequests } from '@/domain/suppliers';
import { AppCard, Button, Col, Row, Screen, Txt } from '@/ui/basic';
import { MenuButton, Select } from '@/ui/forms';
import { confirmDialog, showDialog, snack } from '@/ui/overlay';
import { askItem } from './AskItem';

const statuses = { pending: ['مطلوب', 'Pending', '#607D8B'], ordered: ['تم طلبه', 'Ordered', M.orange[500]], received: ['وصل', 'Received', M.green[500]], cancelled: ['ملغي', 'Cancelled', M.red[500]] } as const;
type Status = keyof typeof statuses;

function RequestsScreen({ supplier, close }: { supplier: Supplier; close: () => void }) {
  const { tr } = useT();
  const theme = useTheme();
  const win = useWindowDimensions();
  const [status, setStatus] = useState<Status | null>(null);
  const requests = useQuery((d) => supplierRequests(d, supplier.id, status), [status]);
  const label = (s: Status) => tr(statuses[s][0], statuses[s][1]);
  const all = Object.keys(statuses) as Status[];

  const add = async () => {
    const saved = await askItem(
      { title: tr('إضافة منتج ناقص', 'Add Missing Product'), name: tr('اسم المنتج *', 'Product name *'), note: tr('ملاحظة / اسم الزبون (اختياري)', 'Note / customer name (optional)') },
      (tx, i) => requestFromSupplier(tx, { supplierId: supplier.id, productName: i.name, qty: i.qty, note: i.note }),
    );
    if (saved) snack(tr('تمت إضافة الطلب', 'Request added'));
  };
  const remove = async (r: DbRow<'supplierRequestedProducts'>) => {
    const ok = await confirmDialog({ title: tr('حذف الطلب', 'Delete request'), message: tr(`هل تريد حذف طلب "${r.productName}"؟`, `Delete request "${r.productName}"?`), confirm: tr('حذف', 'Delete'), color: M.red[500] });
    if (ok) await db.tx((tx) => tx.remove('supplierRequestedProducts', r.id));
  };

  return (
    <View style={{ width: win.width, height: win.height, backgroundColor: theme.scaffold }}>
      <Screen title={tr(`طلبات الزبائن - ${supplier.name}`, `Customer Requests - ${supplier.name}`)} onBack={close}>
        <Col flex={1} gap={16} style={{ width: '100%', maxWidth: 1000, alignSelf: 'center', padding: 16, minHeight: 0 }}>
          <Row gap={16}>
            <Select style={{ flex: 1 }} value={status} onChange={setStatus} options={[{ value: null, label: tr('كل الحالات', 'All statuses') }, ...all.map((s) => ({ value: s, label: label(s) }))]} />
            <Button testID="request-add" kind="gradient" icon="add" label={tr('إضافة طلب', 'Add request')} onPress={() => void add()} />
          </Row>
          {requests.length ? (
            <FlatList style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }} data={requests} keyExtractor={(r) => r.id} renderItem={({ item: r }) => {
              const s = r.status in statuses ? (r.status as Status) : 'pending';
              return (
                <AppCard>
                  <Row gap={16} style={{ alignItems: 'flex-start' }}>
                    <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: alpha(statuses[s][2], 0.12) }}><Txt size={12} weight="600" color={statuses[s][2]}>{label(s)}</Txt></View>
                    <Col flex={1} gap={4}>
                      <Txt size={16} weight="700">{r.productName}</Txt>
                      <Txt>{`${tr('الكمية', 'Qty')}: ${r.requestedQty}`}</Txt>
                      <Txt size={12} color={M.grey[600]}>{fmtDateTime(new Date(r.createdAt))}</Txt>
                      {r.customerNote?.trim() ? <Txt size={12} color={M.grey[600]}>{r.customerNote}</Txt> : null}
                    </Col>
                    <MenuButton label={r.productName} items={[
                      ...all.map((next) => ({ label: label(next), onPress: () => void db.tx((tx) => tx.update('supplierRequestedProducts', r.id, { status: next, updatedAt: Date.now() })) })),
                      { label: tr('حذف', 'Delete'), color: M.red[500], onPress: () => void remove(r) },
                    ]} />
                  </Row>
                </AppCard>
              );
            }} />
          ) : <Col flex={1} style={{ alignItems: 'center', justifyContent: 'center' }}><Txt>{tr('لا توجد طلبات حالياً', 'No requests yet')}</Txt></Col>}
        </Col>
      </Screen>
    </View>
  );
}

export const openRequests = (supplier: Supplier) => showDialog((close) => <RequestsScreen supplier={supplier} close={() => close()} />);
