import { Children, useState, type ReactNode } from 'react';
import { View } from 'react-native';

/** Equal columns that follow the width. `ratio` is width over height, as in Flutter's GridView. */
export function Grid({ columns, ratio, gap = 16, children }: { columns: (width: number) => number; ratio?: number; gap?: number; children: ReactNode }) {
  const [width, setWidth] = useState(0);
  const n = columns(width);
  const cell = Math.floor((width - gap * (n - 1)) / n);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {width > 0 ? Children.map(children, (child) => <View style={{ width: cell, height: ratio && cell / ratio }}>{child}</View>) : null}
    </View>
  );
}
