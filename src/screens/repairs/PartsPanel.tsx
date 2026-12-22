import { useState } from 'react';
import { FlatList, View } from 'react-native';

import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import { useQuery } from '@/data/db';
import type { Product } from '@/data/schema';
import { alpha, C, M } from '@/design/tokens';
import { searchProducts } from '@/domain/products';
import { Button, Col, Divider, Icon, ListItem, Pair, Row, Txt } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { AlertDialog, showDialog } from '@/ui/overlay';

/** Looking up a part's price and stock, beside the list of repairs. */
export function PartsPanel({ width }: { width: number | '100%' }) {
  const { tr } = useT();
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const parts = useQuery((d) => (query ? searchProducts(d, query) : []), [query]);

  const show = (p: Product) => showDialog((close) => (
    <AlertDialog title={p.name} actions={<Button kind="text" label={tr('إغلاق', 'Close')} onPress={() => close()} />}>
      <Col gap={12}>
        <Pair label={tr('سعر البيع', 'Sale Price')} value={formatMoney(p.sellPrice)} />
        <Pair label={tr('سعر الشراء', 'Cost Price')} value={formatMoney(p.costPrice)} />
        <Pair label={tr('الكمية المتوفرة', 'Available Qty')} value={`${p.qty}`} />
        {p.barcode !== null ? <Pair label={tr('الباركود', 'Barcode')} value={p.barcode} /> : null}
      </Col>
    </AlertDialog>
  ));

  return (
    <View style={{ width, borderStartWidth: 1, borderStartColor: theme.divider, backgroundColor: theme.card }}>
      <Col gap={12} style={{ padding: 16 }}>
        <Row gap={8}><Icon name="search" color={C.blue600} /><Txt v="mTitleMedium" weight="700">{tr('بحث عن القطع', 'Parts Search')}</Txt></Row>
        <Field testID="parts-panel-search" icon="hardware" label={tr('اسم القطعة أو كود', 'Part name or code')} hint={tr('مثال: شاشة، بطارية...', 'Example: screen, battery...')} value={query} onChange={setQuery} />
      </Col>
      <Divider />
      {parts.length ? (
        <FlatList data={parts} keyExtractor={(p) => p.id} ItemSeparatorComponent={Divider} renderItem={({ item: p }) => {
          const color = p.qty > 0 ? C.blue600 : C.red600;
          return (
            <ListItem
              onPress={() => void show(p)}
              leading={<View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(color, 0.15) }}><Icon name="hardware" size={20} color={color} /></View>}
              title={<Txt v="mBodyLarge" weight="500">{p.name}</Txt>}
              subtitle={
                <Col gap={2} style={{ marginTop: 4 }}>
                  <Row gap={4}><Icon name="monetization_on" size={14} color={M.green[700]} /><Txt weight="700" color={M.green[700]}>{`${tr('السعر', 'Price')}: ${formatMoney(p.sellPrice)}`}</Txt></Row>
                  <Row gap={4}><Icon name={p.qty > 0 ? 'check_circle' : 'cancel'} size={14} color={color} /><Txt size={12} color={color}>{p.qty > 0 ? `${tr('الكمية', 'Qty')}: ${p.qty}` : tr('غير متوفر', 'Out of stock')}</Txt></Row>
                </Col>
              }
              trailing={<Icon name="info_outline" />}
            />
          );
        }} />
      ) : (
        <Col flex={1} gap={16} style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="inventory_2_outlined" size={64} color={M.grey[400]} />
          <Txt color={M.grey[600]}>{query ? tr('لا توجد نتائج', 'No results') : tr('ابحث عن قطعة للصيانة', 'Search for a repair part')}</Txt>
        </Col>
      )}
    </View>
  );
}
