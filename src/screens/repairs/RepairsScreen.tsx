import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { create } from 'zustand';

import { fmtDate } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { db, useQuery } from '@/data/db';
import type { Repair } from '@/data/schema';
import { bp, M } from '@/design/tokens';
import { deleteRepair } from '@/domain/repairs';
import { createdAt, newestFirst } from '@/domain/util';
import { Button, Col, IconButton, Row, Screen, Tag, Txt } from '@/ui/basic';
import { DataTable } from '@/ui/DataTable';
import { Chip, MenuButton } from '@/ui/forms';
import { confirmDialog, snack } from '@/ui/overlay';
import { deliver } from './DeliveryDialog';
import { newRepair } from './NewRepairDialog';
import { PartsPanel } from './PartsPanel';
import { shortId, showRepair } from './RepairDetails';

const statuses = ['All', 'Received', 'Diagnosing', 'Waiting Parts', 'Fixing', 'Ready', 'Delivered'];
const useFilter = create(() => ({ status: 'All' }));

export function RepairsScreen() {
  const { t, tr, word } = useT();
  const narrow = bp.isMobile(useWindowDimensions().width);
  const { status } = useFilter();
  const [panel, setPanel] = useState(false);
  const repairs = useQuery((d) => newestFirst(d.all('repairs'), createdAt).filter((r) => status === 'All' || r.status === status), [status]);

  const remove = async (r: Repair) => {
    const ok = await confirmDialog({
      title: tr('تأكيد الحذف', 'Confirm deletion'), confirm: tr('حذف', 'Delete'), color: M.red[500],
      message: tr(`هل أنت متأكد من حذف إصلاح "${r.device}" للعميل "${r.customerName}"؟\n\nسيتم حذف جميع الأجزاء المرتبطة وإعادة المخزون.`, `Are you sure you want to delete repair "${r.device}" for customer "${r.customerName}"?\n\nAll linked parts will be removed and stock restored.`),
    });
    if (!ok) return;
    try {
      await db.tx((tx) => deleteRepair(tx, r.id));
      snack(tr('تم حذف الإصلاح بنجاح', 'Repair deleted successfully'));
    } catch {
      snack(tr('فشل حذف الإصلاح', 'Failed to delete repair'), { color: M.red[500] });
    }
  };

  const remainingOf = (r: Repair) => r.finalCost - r.discount - r.paidAtReceive - r.paidAtDelivery;

  return (
    <Screen title={t('repairs')}>
      <Row style={{ flex: 1, minHeight: 0, alignItems: 'stretch' }}>
        {panel && narrow ? null : (
          <Col flex={1} style={{ minWidth: 0 }}>
            <Row gap={8} style={{ padding: 16, flexWrap: narrow ? 'wrap' : 'nowrap' }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={narrow ? { width: '100%' } : { flex: 1 }} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
                {statuses.map((s) => <Chip key={s} label={word(s)} selected={s === status} onPress={() => useFilter.setState({ status: s })} />)}
              </ScrollView>
              <IconButton testID="parts-panel" icon="search" label={tr('بحث عن القطع', 'Search Parts')} onPress={() => setPanel(!panel)} />
              <Button testID="repair-new" icon="add" label={tr('صيانة جديدة', 'New Repair')} onPress={() => void newRepair()} />
            </Row>
            {repairs.length ? (
              <DataTable
                rows={repairs}
                keyOf={(r) => r.id}
                rowHeight={52}
                columns={[
                  { key: 'id', title: 'ID', flex: 0.8, min: 64, cell: (r) => shortId(r.id) },
                  { key: 'customer', title: t('customer'), flex: 1.5, min: 110, cell: (r) => <Txt lines={1}>{r.customerName}</Txt> },
                  { key: 'device', title: tr('الجهاز', 'Device'), flex: 1.2, min: 90, cell: (r) => <Txt lines={1}>{r.device}</Txt> },
                  { key: 'model', title: tr('الموديل', 'Model'), flex: 1, min: 80, cell: (r) => <Txt lines={1}>{r.model ?? '-'}</Txt> },
                  { key: 'status', title: tr('الحالة', 'Status'), flex: 1.1, min: 110, cell: (r) => <Tag label={word(r.status)} /> },
                  { key: 'created', title: tr('التاريخ', 'Created'), flex: 1, min: 90, cell: (r) => fmtDate(new Date(r.createdAt)) },
                  { key: 'remaining', title: tr('المتبقي', 'Remaining'), flex: 1.3, min: 130, cell: (r) => {
                    const remaining = remainingOf(r);
                    return (
                      <Row gap={8}>
                        <Txt weight="700" color={remaining > 0 ? M.red[500] : M.green[500]}>{formatMoney(Math.abs(remaining))}</Txt>
                        {r.status === 'Delivered' && remaining > 0 ? <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 12, backgroundColor: M.red[500] }}><Txt size={10} weight="700" color="#FFFFFF">{tr('دين', 'DEBT')}</Txt></View> : null}
                      </Row>
                    );
                  } },
                  { key: 'actions', title: tr('إجراءات', 'Actions'), flex: 1.4, min: 150, cell: (r) => (
                    <Row gap={8}>
                      {r.status !== 'Delivered' ? <Button dense label={tr('تسليم', 'Delivery')} onPress={() => void deliver(r)} /> : null}
                      <MenuButton testID={`repair-menu-${r.id}`} label={`${tr('إجراءات', 'Actions')} ${r.device}`} items={[
                        { label: tr('عرض التفاصيل', 'View Details'), onPress: () => void showRepair(r) },
                        ...(r.status !== 'Delivered' ? [{ label: tr('حذف', 'Delete'), color: M.red[500], onPress: () => void remove(r) }] : []),
                      ]} />
                    </Row>
                  ) },
                ]}
              />
            ) : <Col flex={1} style={{ alignItems: 'center', justifyContent: 'center' }}><Txt>{tr('لا توجد أجهزة صيانة', 'No repairs')}</Txt></Col>}
          </Col>
        )}
        {panel ? <PartsPanel width={narrow ? '100%' : 280} /> : null}
      </Row>
      {panel && narrow ? <Button kind="text" label={tr('إغلاق', 'Close')} onPress={() => setPanel(false)} /> : null}
    </Screen>
  );
}
