import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { alpha, bp, C, gradients, radius, space } from '@/design/tokens';
import { Col, GradientBox, Icon, Row, Tap, Txt } from '@/ui/basic';
import { useFollowOrders, useNewOrders } from '@/screens/orders/orders';
import { Header } from './Header';
import { destinations } from './screens';

/** How many orders nobody has looked at yet, on the orders entry only. */
function NewOrders({ of }: { of: string }) {
  const count = useNewOrders();
  if (of !== 'orders' || !count) return null;
  return <View style={{ position: 'absolute', top: 2, end: 8, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: C.red600 }}><Txt size={10} weight="700" color="#FFFFFF">{count}</Txt></View>;
}

type NavProps = { index: number; onSelect: (i: number) => void };

function Rail({ index, onSelect }: NavProps) {
  const theme = useTheme();
  const t = useT();
  return (
    <View role="navigation" style={{ width: bp.sidebarCollapsed, backgroundColor: theme.dark ? C.darkCard : C.white, borderEndWidth: 1, borderEndColor: theme.border }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 8 }}>
        {destinations.map((d, i) => {
          const on = i === index;
          const color = on ? C.blue600 : theme.dark ? C.darkTextSecondary : C.gray500;
          return (
            <Tap key={d.key} testID={`nav-${d.key}`} label={d.label(t)} selected={on} onPress={() => onSelect(i)} style={{ alignItems: 'center', paddingVertical: 6, paddingHorizontal: 4 }}>
              <View style={{ width: 56, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? (theme.dark ? alpha(C.blue600, 0.2) : C.blue50) : undefined }}>
                <Icon name={on ? d.selectedIcon : d.icon} color={color} />
              </View>
              <Txt v="labelSmall" weight={on ? '600' : '500'} color={color} center lines={2} style={{ marginTop: 4 }}>{d.label(t)}</Txt>
              <NewOrders of={d.key} />
            </Tap>
          );
        })}
      </ScrollView>
    </View>
  );
}

function Drawer({ index, onSelect, onClose }: NavProps & { onClose: () => void }) {
  const theme = useTheme();
  const t = useT();
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 5 }]}>
      <Pressable aria-label={t.tr('إغلاق القائمة', 'Close menu')} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.54)' }]} onPress={onClose} />
      <View role="navigation" style={{ position: 'absolute', top: 0, bottom: 0, start: 0, width: 304, maxWidth: '85%', backgroundColor: theme.dark ? C.darkCard : C.white }}>
        <Col gap={8} style={{ height: 160, padding: 16, justifyContent: 'center', backgroundColor: theme.dark ? theme.scaffold : C.blue600 }}>
          <Icon name="shop" size={48} color="#FFFFFF" />
          <Txt v="h3" weight="700" color="#FFFFFF">POS System</Txt>
        </Col>
        <ScrollView contentContainerStyle={{ paddingVertical: 8 }}>
          {destinations.map((d, i) => {
            const on = i === index;
            return (
              <Tap key={d.key} label={d.label(t)} selected={on} onPress={() => { onSelect(i); onClose(); }} style={{ height: 52, justifyContent: 'center', paddingHorizontal: 16, backgroundColor: on ? (theme.dark ? alpha(C.blue600, 0.1) : C.blue50) : undefined }}>
                <Row gap={16}>
                  <Icon name={on ? d.selectedIcon : d.icon} color={on ? C.blue600 : theme.dark ? C.darkTextSecondary : C.gray500} />
                  <Txt v="mBodyLarge" weight={on ? '600' : '400'} color={on ? C.blue600 : theme.dark ? C.darkTextSecondary : C.gray700}>{d.label(t)}</Txt>
                </Row>
                <NewOrders of={d.key} />
              </Tap>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

export function Shell() {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [drawer, setDrawer] = useState(false);
  useFollowOrders();
  const landscape = width > height;
  const Current = destinations[index]!.Component;
  return (
    <GradientBox colors={theme.dark ? gradients.appBackgroundDark : gradients.appBackground} style={{ flex: 1 }}>
      <Row style={{ flex: 1, alignItems: 'stretch' }}>
        {landscape ? <Rail index={index} onSelect={setIndex} /> : null}
        <Col flex={1} style={{ minWidth: 0 }}>
          <Header onMenu={landscape ? undefined : () => setDrawer(true)} onOrders={() => setIndex(destinations.findIndex((d) => d.key === 'orders'))} />
          <View role="main" style={{ flex: 1, minHeight: 0, margin: bp.isCompact(width) ? space.sm : space.md, borderRadius: radius.lg, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card, overflow: 'hidden' }}>
            <Current key={index} onNavigate={setIndex} />
          </View>
        </Col>
      </Row>
      {drawer && !landscape ? <Drawer index={index} onSelect={setIndex} onClose={() => setDrawer(false)} /> : null}
    </GradientBox>
  );
}
