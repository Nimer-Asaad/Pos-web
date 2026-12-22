import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { formatMoney, parseMoney } from '@/core/money';
import { alpha, C, M } from '@/design/tokens';
import { telelinkCategories, telelinkProfit, type TelelinkCategory } from '@/domain/services';
import { Button, Col, GradientBox, Row, Txt } from '@/ui/basic';
import { Field, Segmented } from '@/ui/forms';
import { snack } from '@/ui/overlay';
import type { ServiceLine } from './cart';
import { ProfitBox } from './ProfitBox';

const categories = Object.keys(telelinkCategories) as TelelinkCategory[];

export function TelelinkForm({ onAdd }: { onAdd: (s: Omit<ServiceLine, 'id'>) => void }) {
  const { tr, isAr } = useT();
  const [category, setCategory] = useState<TelelinkCategory>('bills');
  const [amountText, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const amount = parseMoney(amountText);
  const p = telelinkProfit(amount, category);
  const name = (c: TelelinkCategory) => telelinkCategories[c][isAr ? 'ar' : 'en'];
  const heading = (text: string) => <Txt v="labelMedium" weight="600">{text}</Txt>;

  const submit = () => {
    onAdd({ category: 'websites', provider: 'telelink', providerLabel: `${tr('تيليلينك', 'Telelink')} - ${name(category)}`, amount, profit: p.final, notes: notes.trim() || null, customerName: null });
    setAmount('');
    setNotes('');
    if (p.low) snack('⚠️ ربح منخفض', { color: M.orange[500], ms: 3000 });
    else snack(tr('تمت إضافة الخدمة للسلة', 'Service added to cart'), { color: M.green[500], ms: 2000 });
  };

  return (
    <Col gap={16} style={{ marginBottom: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: alpha(M.grey[500], 0.2) }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="mTitleMedium" weight="700">{tr('نموذج التيليلينك', 'Telelink Form')}</Txt>
        <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: alpha(M.blue[500], 0.2) }}>
          <Txt v="labelSmall" weight="700" color={M.blue[500]}>{tr('تيليلينك', 'Telelink')}</Txt>
        </View>
      </Row>
      <Col gap={8}>
        {heading(tr('نوع الخدمة', 'Service Type'))}
        <Segmented value={category} onChange={setCategory} options={categories.map((c) => ({ value: c, label: name(c) }))} />
      </Col>
      {category === 'games' ? (
        <GradientBox colors={[alpha(M.purple[500], 0.9), alpha(C.purple700, 0.9)]} style={{ alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 }}>
          <Row gap={6}><Txt size={16}>🎮</Txt><Txt v="labelSmall" weight="700" color="rgba(255,255,255,0.7)">{tr('+1₪ مكافأة', '+1₪ Bonus')}</Txt></Row>
        </GradientBox>
      ) : null}
      <Col gap={8}>{heading(tr('المبلغ (₪)', 'Amount (₪)'))}<Field testID="telelink-amount" money dense value={amountText} onChange={setAmount} hint="0.00" /></Col>
      <Col gap={8}>{heading(tr('ملاحظات (اختيارية)', 'Notes (Optional)'))}<Field dense lines={2} value={notes} onChange={setNotes} hint={tr('أضف ملاحظة', 'Add a note')} /></Col>
      {amount > 0 ? (
        <ProfitBox
          title={tr('معاينة الربح', 'Profit Preview')}
          tone={p.low ? M.orange[500] : M.green[500]}
          note={p.low ? tr('⚠️ ربح منخفض', '⚠️ Low profit') : undefined}
          lines={[
            { label: tr('الربح المتوقع', 'Expected Profit'), value: formatMoney(p.final), color: p.low ? M.orange[500] : M.green[500], strong: true },
            { label: tr('نسبة الربح', 'Profit %'), value: `${p.shownPercent.toFixed(2)}%`, color: M.cyan[500], strong: true },
            { label: tr('التكلفة التقديرية', 'Estimated Cost'), value: formatMoney(p.cost), color: M.grey[500] },
            ...(p.bonus ? [{ label: tr('🎮 مكافأة ألعاب', '🎮 Games Bonus'), value: '+1₪', color: M.purple[500] }] : []),
          ]}
        />
      ) : null}
      <Button testID="telelink-add" label={tr('إضافة للسلة', 'Add to Cart')} icon="shopping_cart" disabled={amount <= 0} onPress={submit} />
    </Col>
  );
}
