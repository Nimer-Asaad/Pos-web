import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { C, radius } from '@/design/tokens';
import { Button, Col, IconButton, Row, Tap, Txt } from '@/ui/basic';
import { Select } from '@/ui/forms';
import { showDialog, snack } from '@/ui/overlay';
import { ProductImage } from '@/ui/ProductImage';
import { canBuy, type Card, MAX_QTY, pick, useBasket } from './catalog';

/** More values than this go in a menu instead of buttons side by side. */
const BUTTONS = 8;

export function Stepper({ qty, onChange, min = 1 }: { qty: number; onChange: (qty: number) => void; min?: number }) {
  const { tr } = useT();
  const theme = useTheme();
  return (
    <Row style={{ borderWidth: 1, borderColor: theme.divider, borderRadius: radius.md }}>
      <IconButton icon="remove" size={20} label={tr('أقل', 'Less')} disabled={qty <= min} onPress={() => onChange(qty - 1)} />
      <Txt weight="700" center style={{ minWidth: 28 }}>{qty}</Txt>
      <IconButton icon="add" size={20} label={tr('أكثر', 'More')} disabled={qty >= MAX_QTY} onPress={() => onChange(qty + 1)} />
    </Row>
  );
}

function Details({ card, close }: { card: Card; close: () => void }) {
  const theme = useTheme();
  const { tr } = useT();
  const { width, height } = useWindowDimensions();
  const [chosen, setChosen] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const { item, values } = pick(card, chosen);
  const wide = width >= 760;
  const side = wide ? 360 : Math.min(width - 24, height * 0.42);
  const choose = (i: number, value: string) => setChosen([...item.choice.slice(0, i), value, ...item.choice.slice(i + 1)]);
  const add = () => {
    const { qty: basket, set } = useBasket.getState();
    set(item.id, (basket[item.id] ?? 0) + qty);
    close();
    snack(tr('انضاف للسلة', 'Added to the basket'), { ms: 2000 });
  };

  return (
    <View style={{ width: wide ? 760 : width - 24, maxHeight: height - 32, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: theme.dialog }}>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ flexDirection: wide ? 'row' : 'column' }}>
        <ProductImage path={item.image ?? card.image} fit="contain" iconSize={96} style={{ width: wide ? side : '100%', height: side, backgroundColor: C.white }} />
        <Col flex={wide ? 1 : undefined} gap={14} style={{ padding: 16, paddingEnd: wide ? 48 : 16, minWidth: 0 }}>
          <Col gap={4}>
            <Txt v="mTitleMedium" weight="700">{card.name}</Txt>
            <Txt size={13} color={theme.sub}>{card.subcategory}</Txt>
          </Col>
          <Txt testID="item-price" v="mTitleLarge" weight="700" color={canBuy(item) ? C.blue600 : theme.sub}>{canBuy(item) ? formatMoney(item.price) : tr('غير متوفر حالياً', 'Not available now')}</Txt>
          {card.options.map((name, i) => (values[i]!.length > BUTTONS ? (
            <Select key={name} testID={`option-${i}`} label={name} value={item.choice[i]!} options={values[i]!.map((v) => ({ value: v, label: v }))} onChange={(v) => choose(i, v)} />
          ) : (
            <Col key={name} gap={6}>
              <Txt size={13} weight="600">{name}</Txt>
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                {values[i]!.map((v) => {
                  const on = v === item.choice[i];
                  return (
                    <Tap key={v} role="radio" checked={on} label={v} onPress={() => choose(i, v)} style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: on ? 2 : 1, borderColor: on ? C.blue600 : theme.divider }}>
                      <Txt size={13} weight={on ? '700' : '400'} color={on ? C.blue600 : theme.text}>{v}</Txt>
                    </Tap>
                  );
                })}
              </Row>
            </Col>
          )))}
        </Col>
      </ScrollView>
      <Row gap={12} style={{ padding: 12, borderTopWidth: 1, borderTopColor: theme.divider }}>
        <Stepper qty={qty} onChange={setQty} />
        <Button testID="add-to-basket" style={{ flex: 1 }} icon="shopping_cart" label={tr('أضف للسلة', 'Add to basket')} disabled={!canBuy(item)} onPress={add} />
      </Row>
      <IconButton icon="close" label={tr('إغلاق', 'Close')} color={C.gray700} onPress={close} style={{ position: 'absolute', top: 8, end: 8, backgroundColor: C.gray100 }} />
    </View>
  );
}

export const showProduct = (card: Card) => showDialog((close) => <Details card={card} close={() => close()} />);
