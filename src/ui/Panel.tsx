import type { ReactNode } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { C, radius } from '@/design/tokens';
import { GradientBox, Icon, IconButton, Row, Txt, type IconName } from './basic';

type Props = {
  icon: IconName; title: string; close: () => void; children: ReactNode; footer?: ReactNode;
  width: number; /** least and most height; between them it takes 88% of the screen */ height: [number, number]; colors?: [string, string];
};

/** A large dialog: coloured header with a close button, scrolling content, and buttons that stay at the bottom. */
export function Panel({ icon, title, close, children, footer, width, height, colors = [C.blue600, C.blue700] }: Props) {
  const { tr } = useT();
  const theme = useTheme();
  const win = useWindowDimensions();
  return (
    <View style={{ width: Math.min(width, win.width * 0.94), height: Math.min(height[1], Math.max(height[0], win.height * 0.88)), maxHeight: win.height, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: theme.dialog }}>
      <GradientBox colors={colors} style={{ padding: 16 }}>
        <Row gap={8}>
          <Icon name={icon} color="#FFFFFF" />
          <Txt size={18} weight="700" color="#FFFFFF" style={{ flex: 1 }}>{title}</Txt>
          <IconButton icon="close" color="#FFFFFF" label={tr('إغلاق', 'Close')} onPress={close} />
        </Row>
      </GradientBox>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      {footer ? <Row gap={8} style={{ padding: 16, justifyContent: 'space-between', flexWrap: 'wrap', borderTopWidth: 1, borderTopColor: theme.divider, backgroundColor: theme.fill }}>{footer}</Row> : null}
    </View>
  );
}

/** Small grey label and its value. */
export const Info = ({ label, value }: { label: string; value: string }) => (
  <Row gap={8} style={{ justifyContent: 'space-between' }}><Txt size={13} color="#757575">{label}</Txt><Txt size={13} weight="600" style={{ flexShrink: 1 }}>{value}</Txt></Row>
);
