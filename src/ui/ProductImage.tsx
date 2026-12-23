import { useState } from 'react';
import { Image, View, type StyleProp, type ViewStyle } from 'react-native';

import { alpha, C } from '@/design/tokens';
import { Icon } from './basic';

/** Pictures from the old program are paths on the shop's computer; those cannot open here and show the box icon. */
export const canShow = (path: string | null | undefined) => !!path && /^(data:image\/|https:|blob:|\/api\/images\/)/.test(path);

export function ProductImage({ path, iconSize = 32, fit = 'cover', style }: { path: string | null; iconSize?: number; fit?: 'cover' | 'contain'; style?: StyleProp<ViewStyle> }) {
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <View style={[{ alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: alpha(C.blue600, 0.05) }, style]}>
      {canShow(path) && broken !== path
        ? <Image source={{ uri: path! }} resizeMode={fit} onError={() => setBroken(path)} style={{ width: '100%', height: '100%' }} />
        : <Icon name="inventory_2_outlined" size={iconSize} color={alpha(C.blue600, 0.5)} />}
    </View>
  );
}
