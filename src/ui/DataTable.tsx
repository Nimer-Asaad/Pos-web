import type { ReactNode } from 'react';
import { useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { Row, Tap, Txt } from './basic';

export type Column<T> = { key: string; title: ReactNode; /** share of the width, and the least it may shrink to */ flex: number; min: number; cell: (row: T) => ReactNode };

type Props<T> = { columns: Column<T>[]; rows: T[]; keyOf: (row: T) => string; onPress?: (row: T) => void; rowHeight?: number; selected?: string | null; /** false inside a page that scrolls by itself */ scroll?: boolean };

/** DataTable: a head that stays, rows below it, and sideways scrolling when the screen is narrow. */
export function DataTable<T>({ columns, rows, keyOf, onPress, rowHeight = 60, selected, scroll = true }: Props<T>) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const least = columns.reduce((n, c) => n + c.min + 16, 16);
  const line = (cells: ReactNode[], height: number) => (
    <Row style={{ minHeight: height, paddingHorizontal: 16 }}>
      {columns.map((c, i) => (
        <View key={c.key} style={{ flex: c.flex, minWidth: c.min, paddingEnd: 12, justifyContent: 'center' }}>
          {typeof cells[i] === 'string' ? <Txt lines={2}>{cells[i]}</Txt> : cells[i]}
        </View>
      ))}
    </Row>
  );
  const row = (item: T) => {
    const key = keyOf(item);
    const body = line(columns.map((c) => c.cell(item)), rowHeight);
    const style = { borderTopWidth: 1, borderTopColor: theme.divider, backgroundColor: key === selected ? theme.fill : undefined };
    return onPress ? <Tap key={key} onPress={() => onPress(item)} style={style}>{body}</Tap> : <View key={key} style={style}>{body}</View>;
  };
  return (
    <ScrollView horizontal onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexGrow: scroll ? 1 : 0 }} contentContainerStyle={{ width: Math.max(width, least) }}>
      <View style={{ flex: 1, minHeight: 0 }}>
        <View style={{ backgroundColor: theme.fill }}>
          {line(columns.map((c) => (typeof c.title === 'string' ? <Txt key={c.key} v="mTitleSmall" lines={1}>{c.title}</Txt> : c.title)), 52)}
        </View>
        {scroll ? <FlatList style={{ flex: 1 }} data={rows} keyExtractor={keyOf} renderItem={({ item }) => row(item)} initialNumToRender={20} extraData={selected} /> : rows.map(row)}
      </View>
    </ScrollView>
  );
}
