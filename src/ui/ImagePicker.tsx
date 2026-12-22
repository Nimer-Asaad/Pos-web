import { Image, View } from 'react-native';

import { useT } from '@/core/i18n';
import { pickImage } from '@/core/pickImage';
import { useTheme } from '@/core/theme';
import { M } from '@/design/tokens';
import { Button, Icon, Row, Txt } from './basic';
import { snack } from './overlay';
import { canShow } from './ProductImage';

/** The product picture in a form, with buttons to choose and remove it. */
export function ImagePicker({ image, onChange }: { image: string | null; onChange: (image: string | null) => void }) {
  const { tr } = useT();
  const theme = useTheme();
  const choose = async () => {
    try {
      const picked = await pickImage();
      if (picked) onChange(picked);
    } catch (e) {
      snack(tr(`فشل تحميل الصورة: ${String(e)}`, `Image upload failed: ${String(e)}`));
    }
  };
  return (
    <>
      <Txt v="mTitleSmall" center>{tr('صورة المنتج', 'Product Image')}</Txt>
      <View style={{ height: 120, borderRadius: 8, borderWidth: 1, borderColor: theme.divider, backgroundColor: theme.fill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        {canShow(image) ? <Image source={{ uri: image! }} resizeMode="cover" style={{ width: '100%', height: '100%' }} /> : <Icon name={image ? 'broken_image_outlined' : 'image_outlined'} size={image ? 24 : 40} color={theme.sub} />}
      </View>
      <Row gap={8}>
        <Button dense style={{ flex: 1 }} icon="image" label={tr('اختر', 'Choose')} onPress={() => void choose()} />
        {image ? <Button dense style={{ flex: 1 }} icon="delete" color={M.red[600]} label={tr('حذف', 'Remove')} onPress={() => onChange(null)} /> : null}
      </Row>
    </>
  );
}
