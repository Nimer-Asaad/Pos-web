import { memo } from 'react';
import { FlatList, useWindowDimensions, View } from 'react-native';

import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import type { Product } from '@/data/schema';
import { alpha, C, M } from '@/design/tokens';
import { Col, Icon, Row, Tap, Txt } from '@/ui/basic';
import { ProductImage } from '@/ui/ProductImage';

const GAP = 6;

const Card = memo(function Card({ product: p, onPick }: { product: Product; onPick: (p: Product) => void }) {
  const theme = useTheme();
  const stock = p.qty > 0 ? M.green[500] : M.red[500];
  return (
    <Tap testID={`product-${p.id}`} label={p.name} onPress={() => onPick(p)} style={{ flex: 1, borderRadius: 12, borderWidth: 1, borderColor: theme.divider, backgroundColor: theme.dark ? theme.card : '#FFFFFF', overflow: 'hidden' }}>
      <ProductImage path={p.imagePath} style={{ flex: 1 }} />
      <Col gap={4} style={{ padding: 6 }}>
        <Txt size={11} weight="700" lines={2}>{p.name}</Txt>
        <Row gap={4}>
          <Txt size={10} weight="700" color={C.blue600} lines={1} style={{ flex: 1 }}>{formatMoney(p.sellPrice)}</Txt>
          <View style={{ paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3, backgroundColor: alpha(stock, 0.1) }}><Txt size={10} color={stock}>{p.qty}</Txt></View>
        </Row>
      </Col>
    </Tap>
  );
});

export function ProductGrid({ products, onPick }: { products: Product[]; onPick: (p: Product) => void }) {
  const { tr } = useT();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const cols = width >= 1400 ? 6 : width >= 1100 ? 5 : width >= 900 ? 4 : width >= 390 ? 3 : 2;
  if (!products.length) {
    return (
      <Col flex={1} gap={16} style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="inventory_2_outlined" size={64} color={theme.sub} />
        <Txt size={18} color={theme.sub}>{tr('لا توجد منتجات', 'No products found')}</Txt>
      </Col>
    );
  }
  return (
    <FlatList
      key={cols}
      data={products}
      numColumns={cols}
      keyExtractor={(p) => p.id}
      columnWrapperStyle={{ gap: GAP }}
      contentContainerStyle={{ gap: GAP }}
      initialNumToRender={24}
      renderItem={({ item }) => <View style={{ width: `${100 / cols}%`, maxWidth: `${100 / cols}%`, flexShrink: 1, aspectRatio: 0.85 }}><Card product={item} onPick={onPick} /></View>}
    />
  );
}
