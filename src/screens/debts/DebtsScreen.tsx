import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { fmtDate, fmtFull } from '@/core/dates';
import { useT } from '@/core/i18n';
import { formatMoney, parseMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { db, useQuery } from '@/data/db';
import { alpha, bp, C, M } from '@/design/tokens';
import { openDebtGroups, payDebts, type DebtGroup } from '@/domain/debts';
import { createdAt, newestFirst } from '@/domain/util';
import { previewPaymentReceipt } from '@/printing';
import { AppCard, Button, Col, Row, Screen, Txt } from '@/ui/basic';
import { DataTable } from '@/ui/DataTable';
import { Field } from '@/ui/forms';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';

const since = (g: DebtGroup) => Math.min(...g.debts.map(createdAt));
const day = (t: number) => fmtDate(new Date(t));

function PaymentForm({ group, close }: { group: DebtGroup; close: (paid?: boolean) => void }) {
  const { tr } = useT();
  const [amountText, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const pay = async () => {
    const amount = parseMoney(amountText);
    if (amount <= 0) return snack(tr('المبلغ لازم يكون أكبر من صفر', 'Payment amount must be positive'));
    setSaving(true);
    try {
      const customer = { customerId: group.customerId, customerName: group.name };
      const text = note.trim() || null;
      const remaining = await db.tx((tx) => {
        const owed = openDebtGroups(tx).find((g) => g.key === group.key)?.total ?? 0;
        return owed - amount + payDebts(tx, { ...customer, amount, note: text });
      });
      close(true);
      snack(remaining > 0 ? tr(`تم استلام الدفعة. المتبقي: ${formatMoney(remaining)}`, `Payment received. Remaining: ${formatMoney(remaining)}`) : tr('تم استلام الدفعة. تم سداد كل الديون!', 'Payment received. All debts cleared!'), { ms: 3000 });
      await previewPaymentReceipt({ customerName: group.name, customerPhone: group.phone, amount, remaining, note: text });
    } catch (e) {
      snack(`${tr('خطأ', 'Error')}: ${String(e)}`);
      setSaving(false);
    }
  };
  return (
    <AlertDialog title={tr('استلام دفعة', 'Receive Payment')} width={400} actions={<>
      <Button kind="text" label={tr('إلغاء', 'Cancel')} disabled={saving} onPress={() => close()} />
      <Button testID="debt-pay" dense label={tr('تسجيل الدفعة', 'Process Payment')} loading={saving} onPress={() => void pay()} />
    </>}>
      <Col gap={12}>
        <Field testID="debt-amount" money autoFocus label={tr('مبلغ الدفعة (₪)', 'Payment Amount (₪)')} value={amountText} onChange={setAmount} />
        <Field lines={2} label={tr('ملاحظة', 'Note')} value={note} onChange={setNote} />
      </Col>
    </AlertDialog>
  );
}

function Details({ groupKey, onPaid }: { groupKey: string; onPaid: () => void }) {
  const { tr, word } = useT();
  const theme = useTheme();
  const group = useQuery((d) => openDebtGroups(d).find((g) => g.key === groupKey), [groupKey]);
  const payments = useQuery((d) => (group?.customerId ? newestFirst(d.where('payments', 'customerId', group.customerId), createdAt).filter((p) => p.createdAt > since(group)) : []), [group]);
  if (!group) return null;
  const head = (text: string) => <Txt v="mTitleMedium" weight="700">{text}</Txt>;
  const receive = async () => {
    if (await showDialog<boolean>((close) => <PaymentForm group={group} close={close} />)) onPaid();
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      {head(tr('تفاصيل العميل', 'Customer Details'))}
      <Col gap={6} style={{ marginTop: 12, marginBottom: 16, padding: 12, borderRadius: 8, backgroundColor: alpha(C.blue600, 0.05) }}>
        <Row gap={8} style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Txt weight="500">{`${tr('الاسم', 'Name')}: ${group.name}`}</Txt>
          {group.phone !== null ? <Txt weight="500">{`${tr('الهاتف', 'Phone')}: ${group.phone}`}</Txt> : null}
        </Row>
        <Txt size={16} weight="700" color={M.red[500]}>{`${tr('المبلغ المستحق', 'Total Due')}: ${formatMoney(group.total)}`}</Txt>
        <Txt size={12}>{`${tr('عدد الديون', 'Number of Debts')}: ${group.debts.length}`}</Txt>
      </Col>
      {head(tr('قائمة الديون', 'Debts List'))}
      <Col gap={8} style={{ marginTop: 8, marginBottom: 16 }}>
        {group.debts.map((d) => (
          <Col key={d.id} gap={4} style={{ padding: 12, borderRadius: 8, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.fill }}>
            <Row style={{ justifyContent: 'space-between' }}><Txt size={12} weight="700">{word(d.sourceType).toUpperCase()}</Txt><Txt weight="700" color={M.red[500]}>{formatMoney(d.amount)}</Txt></Row>
            <Row style={{ justifyContent: 'space-between' }}><Txt size={11}>{`${tr('التاريخ', 'Date')}: ${day(d.createdAt)}`}</Txt>{d.dueDate !== null ? <Txt size={11}>{`${tr('الاستحقاق', 'Due')}: ${day(d.dueDate)}`}</Txt> : null}</Row>
            {d.note ? <Txt size={11} color={M.grey[600]}>{`${tr('ملاحظة', 'Note')}: ${d.note}`}</Txt> : null}
          </Col>
        ))}
      </Col>
      {head(tr('سجل الدفعات', 'Payment History'))}
      <Col gap={6} style={{ marginTop: 8, marginBottom: 16 }}>
        {payments.map((p) => (
          <Col key={p.id} gap={4} style={{ padding: 10, borderRadius: 6, borderWidth: 1, borderColor: M.green[200], backgroundColor: theme.dark ? alpha(M.green[500], 0.1) : M.green[50] }}>
            <Txt size={13} weight="700" color={M.green[500]}>{`${p.note?.startsWith('Return:') ? tr('مرتجع', 'Return') : tr('المبلغ', 'Amount')}: ${formatMoney(p.amount)}`}</Txt>
            <Txt size={12} color={M.grey[500]}>{`${tr('التاريخ', 'Date')}: ${fmtFull(new Date(p.createdAt))}`}</Txt>
          </Col>
        ))}
        {payments.length ? null : <Txt color={M.grey[500]}>{group.customerId ? tr('لا توجد دفعات على الديون الحالية', 'No payments for current debts') : tr('لا توجد دفعات مسجلة', 'No payments recorded')}</Txt>}
      </Col>
      <Button testID="debt-receive" icon="payment" label={tr('استلام دفعة', 'Receive Payment')} color={M.green[500]} onPress={() => void receive()} />
    </ScrollView>
  );
}

export function DebtsScreen() {
  const { tr } = useT();
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const groups = useQuery(openDebtGroups);
  const [selected, setSelected] = useState<string | null>(null);

  const openSheet = (g: DebtGroup) => void showDialog((close) => (
    <View style={{ position: 'absolute', bottom: 0, start: 0, end: 0, height: height * 0.8, borderTopStartRadius: 20, borderTopEndRadius: 20, overflow: 'hidden', backgroundColor: theme.dialog }}>
      <Details groupKey={g.key} onPaid={() => close()} />
    </View>
  ));

  return (
    <Screen title={tr('الديون', 'Debts')}>
      {!groups.length ? (
        <Col flex={1} style={{ alignItems: 'center', justifyContent: 'center' }}><Txt>{tr('لا توجد ديون', 'No debts')}</Txt></Col>
      ) : bp.isMobile(width) || bp.isTablet(width) ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8, gap: 16 }}>
          {groups.map((g) => (
            <AppCard key={g.key} onPress={() => openSheet(g)}>
              <Txt size={16} weight="700">{g.name}</Txt>
              {g.phone !== null ? <Txt size={12} style={{ marginTop: 4 }}>{`${tr('الهاتف', 'Phone')}: ${g.phone}`}</Txt> : null}
              <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
                <Txt weight="700" color={M.red[500]}>{`${tr('المبلغ المستحق', 'Total Due')}: ${formatMoney(g.total)}`}</Txt>
                <Txt size={12} color={M.grey[500]}>{tr(`عدد الديون: ${g.debts.length}`, `${g.debts.length} debts`)}</Txt>
              </Row>
            </AppCard>
          ))}
        </ScrollView>
      ) : (
        <Row style={{ flex: 1, minHeight: 0, alignItems: 'stretch' }}>
          <View style={{ flex: 6, minWidth: 0 }}>
            <DataTable
              rows={groups}
              keyOf={(g) => g.key}
              rowHeight={48}
              selected={selected}
              onPress={(g) => setSelected(g.key)}
              columns={[
                { key: 'name', title: tr('اسم العميل', 'Customer Name'), flex: 2, min: 130, cell: (g) => g.name },
                { key: 'phone', title: tr('الهاتف', 'Phone'), flex: 1.2, min: 100, cell: (g) => g.phone ?? '-' },
                { key: 'due', title: tr('المبلغ المستحق', 'Total Due'), flex: 1.2, min: 100, cell: (g) => <Txt weight="700" color={M.red[500]}>{formatMoney(g.total)}</Txt> },
                { key: 'count', title: tr('عدد الديون', '# Debts'), flex: 0.8, min: 80, cell: (g) => `${g.debts.length}` },
                { key: 'date', title: tr('التاريخ', 'Date'), flex: 1, min: 90, cell: (g) => <Txt size={12}>{day(since(g))}</Txt> },
              ]}
            />
          </View>
          {selected && groups.some((g) => g.key === selected) ? (
            <View style={{ flex: 4, minWidth: 0, borderStartWidth: 1, borderStartColor: theme.border, backgroundColor: theme.dialog }}>
              <Details key={selected} groupKey={selected} onPaid={() => setSelected(null)} />
            </View>
          ) : null}
        </Row>
      )}
    </Screen>
  );
}
