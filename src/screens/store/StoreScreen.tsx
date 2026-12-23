import { memo, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { FlatList, ScrollView, useWindowDimensions, View } from 'react-native';

import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { C, gradients, radius } from '@/design/tokens';
import { contains } from '@/domain/util';
import { Button, Col, EmptyState, ErrorState, GradientBox, Icon, IconButton, Loading, Row, Tap, Txt } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { ProductImage } from '@/ui/ProductImage';
import { showBasket } from './BasketDialog';
import { basketLines, type Card, priceRange, useBasket, useCatalog } from './catalog';
import { showProduct } from './ProductDialog';

const GAP = 12;
const MAX_WIDTH = 1280;

const CardView = memo(function CardView({ card }: { card: Card }) {
  const theme = useTheme();
  const { tr } = useT();
  const price = priceRange(card);
  return (
    <Tap testID={`card-${card.id}`} label={card.name} onPress={() => void showProduct(card)} style={{ flex: 1, borderRadius: radius.md, borderWidth: 1, borderColor: theme.divider, backgroundColor: theme.dark ? C.darkCard : C.white, overflow: 'hidden' }}>
      <ProductImage path={card.image} fit="contain" iconSize={48} style={{ aspectRatio: 1, width: '100%', backgroundColor: C.white }} />
      <Col gap={2} style={{ padding: 10 }}>
        <Txt size={13} weight="600" lines={2} style={{ minHeight: 40 }}>{card.name}</Txt>
        <Txt size={11} color={theme.sub} lines={1}>{card.subcategory}</Txt>
        <Txt size={15} weight="700" color={price ? C.blue600 : theme.sub} lines={1}>{price ? `${price.more ? tr('من ', 'From ') : ''}${formatMoney(price.from)}` : tr('غير متوفر', 'Not available')}</Txt>
      </Col>
    </Tap>
  );
});

/** What a visitor sees: the products to look through and order, and the way in for the shop's people. */
export function StoreScreen({ onSignIn }: { onSignIn: () => void }) {
  const { tr } = useT();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { cards, failed, load } = useCatalog();
  const inBasket = useBasket((s) => s.qty);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [subcategory, setSubcategory] = useState<string | null>(null);
  const wanted = useDeferredValue(query);

  useEffect(() => { void load(); }, [load]);

  const categories = useMemo(() => [...new Set(cards?.map((c) => c.category))], [cards]);
  const subcategories = useMemo(() => [...new Set(cards?.filter((c) => c.category === category).map((c) => c.subcategory))], [cards, category]);
  const shown = useMemo(() => {
    const words = wanted.trim().split(/\s+/).filter(Boolean);
    return (cards ?? []).filter((c) => (!category || c.category === category) && (!subcategory || c.subcategory === subcategory)
      && words.every((w) => contains(c.name, w) || contains(c.subcategory, w) || c.items.some((i) => i.choice.some((v) => contains(v, w)))));
  }, [cards, wanted, category, subcategory]);
  const pieces = useMemo(() => basketLines(cards, inBasket).reduce((n, l) => n + l.qty, 0), [cards, inBasket]);

  const cols = width >= 1200 ? 6 : width >= 960 ? 5 : width >= 720 ? 4 : width >= 520 ? 3 : 2;
  const chip = (label: string, on: boolean, onPress: () => void) => {
    return (
      <Tap key={label} label={label} selected={on} onPress={onPress} style={{ paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: on ? C.blue600 : theme.divider, backgroundColor: on ? C.blue600 : theme.dark ? C.darkCard : C.white }}>
        <Txt size={13} weight="600" color={on ? '#FFFFFF' : theme.text}>{label}</Txt>
      </Tap>
    );
  };

  return (
    <GradientBox colors={theme.dark ? gradients.appBackgroundDark : gradients.appBackground} style={{ flex: 1 }}>
      <View role="banner" style={{ backgroundColor: theme.dark ? C.darkCard : C.white, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <Col gap={10} style={{ width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', padding: GAP }}>
          <Row gap={10}>
            <GradientBox colors={gradients.primary} style={{ width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}><Icon name="store" size={22} color="#FFFFFF" /></GradientBox>
            <Txt v="h3" color={theme.heading} lines={1} style={{ flex: 1 }}>TopLink</Txt>
            <Button testID="store-sign-in" kind="text" dense label={tr('تسجيل الدخول', 'Sign in')} onPress={onSignIn} />
            <Tap testID="open-basket" label={tr(`السلة، ${pieces} قطعة`, `Basket, ${pieces} items`)} onPress={() => void showBasket()} style={{ padding: 8, borderRadius: 20 }}>
              <Icon name="shopping_cart_outlined" color={theme.heading} />
              {pieces ? <View style={{ position: 'absolute', top: 0, end: 0, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: C.red600 }}><Txt size={10} weight="700" color="#FFFFFF">{pieces}</Txt></View> : null}
            </Tap>
          </Row>
          <Field testID="store-search" dense icon="search" hint={tr('ابحث عن منتج', 'Search the products')} value={query} onChange={setQuery} suffix={query ? <IconButton icon="clear" size={18} label={tr('مسح', 'Clear')} onPress={() => setQuery('')} /> : null} />
          {categories.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {chip(tr('الكل', 'All'), !category, () => { setCategory(null); setSubcategory(null); })}
              {categories.map((c) => chip(c, c === category, () => { setCategory(c); setSubcategory(null); }))}
            </ScrollView>
          ) : null}
          {subcategories.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {subcategories.map((c) => chip(c, c === subcategory, () => setSubcategory(c === subcategory ? null : c)))}
            </ScrollView>
          ) : null}
        </Col>
      </View>
      <View role="main" style={{ flex: 1, minHeight: 0 }}>
        {failed && !cards ? (
          <ErrorState message={tr('تعذر تحميل المنتجات. تأكد من الاتصال وحاول مرة ثانية.', 'Could not load the products. Check the connection and try again.')} onRetry={() => void load()} />
        ) : !cards ? <Loading /> : !shown.length ? (
          <EmptyState icon="inventory_2_outlined" message={tr('لا توجد منتجات', 'No products found')} />
        ) : (
          <FlatList
            key={cols}
            data={shown}
            numColumns={cols}
            keyExtractor={(c) => c.id}
            columnWrapperStyle={{ gap: GAP }}
            contentContainerStyle={{ gap: GAP, padding: GAP, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' }}
            initialNumToRender={Math.ceil(24 / cols)}
            renderItem={({ item }) => <View style={{ flex: 1, maxWidth: `${100 / cols}%` }}><CardView card={item} /></View>}
          />
        )}
      </View>
    </GradientBox>
  );
}
