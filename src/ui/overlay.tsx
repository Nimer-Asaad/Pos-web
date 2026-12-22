import { useEffect, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { create } from 'zustand';

import { trNow } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { bp, radius } from '@/design/tokens';
import { Button, Col, Row, Txt } from './basic';

type Entry = { id: number; node: ReactNode; dismissible: boolean; close: (v?: unknown) => void; plain: boolean };
type Snack = { id: number; text: string; color?: string };

const useOverlay = create<{ entries: Entry[]; snack: Snack | null }>(() => ({ entries: [], snack: null }));
let nextId = 1;

type ShowOptions = { dismissible?: boolean; /** no scrim, for menus */ plain?: boolean };

/** Flutter's showDialog: resolves with what `close` was given, or undefined when dismissed. */
export function showDialog<T = void>(render: (close: (value?: T) => void) => ReactNode, { dismissible = true, plain = false }: ShowOptions = {}): Promise<T | undefined> {
  return new Promise((resolve) => {
    const id = nextId++;
    const close = (value?: unknown) => {
      if (!useOverlay.getState().entries.some((e) => e.id === id)) return;
      useOverlay.setState((s) => ({ entries: s.entries.filter((e) => e.id !== id) }));
      resolve(value as T | undefined);
    };
    useOverlay.setState((s) => ({ entries: [...s.entries, { id, node: render(close as (value?: T) => void), dismissible, close, plain }] }));
  });
}

let snackTimer: ReturnType<typeof setTimeout> | undefined;

/** SnackBar at the bottom of the screen. */
export function snack(text: string, { color, ms = 4000 }: { color?: string; ms?: number } = {}) {
  clearTimeout(snackTimer);
  const id = nextId++;
  useOverlay.setState({ snack: { id, text, color } });
  snackTimer = setTimeout(() => useOverlay.setState((s) => (s.snack?.id === id ? { snack: null } : s)), ms);
}

export function closeAllOverlays() {
  clearTimeout(snackTimer);
  for (const e of [...useOverlay.getState().entries]) e.close();
  useOverlay.setState({ snack: null });
}

export function OverlayHost() {
  const { entries, snack: bar } = useOverlay();
  const theme = useTheme();
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const top = useOverlay.getState().entries.at(-1);
      if (e.key === 'Escape' && top?.dismissible) top.close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      {entries.map((e) => (
        <View key={e.id} style={[StyleSheet.absoluteFill, styles.center]} role={e.plain ? undefined : 'dialog'}>
          <Pressable aria-label={trNow('إغلاق', 'Dismiss')} style={[StyleSheet.absoluteFill, { backgroundColor: e.plain ? 'transparent' : 'rgba(0,0,0,0.54)', cursor: 'auto' }]} onPress={e.dismissible ? () => e.close() : undefined} />
          {e.node}
        </View>
      ))}
      {bar ? (
        <View key={bar.id} role="alert" style={{ position: 'absolute', start: 0, end: 0, bottom: 0, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: bar.color ?? (theme.dark ? '#FFFFFF' : '#323232') }}>
          <Txt color={bar.color || !theme.dark ? '#FFFFFF' : '#1F2937'}>{bar.text}</Txt>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center', zIndex: 10 } });

type AlertProps = {
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  width?: number;
  style?: StyleProp<ViewStyle>;
};

/** AlertDialog: title, scrolling content, actions at the end. */
export function AlertDialog({ title, children, actions, width, style }: AlertProps) {
  const theme = useTheme();
  const win = useWindowDimensions();
  return (
    <View style={[{ minWidth: 280, maxWidth: win.width - 32, maxHeight: win.height - 48, backgroundColor: theme.dialog, borderRadius: radius.lg, borderWidth: 1, borderColor: theme.dark ? 'rgba(255,255,255,0.06)' : theme.divider, overflow: 'hidden' }, width ? { width: Math.min(width + 48, win.width - 32) } : { maxWidth: Math.min(560, win.width - 32) }, style]}>
      {title ? <View style={{ padding: 24, paddingBottom: 16 }}>{typeof title === 'string' ? <Txt v="mHeadlineSmall">{title}</Txt> : title}</View> : null}
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: title ? 4 : 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {actions ? <Row gap={8} style={{ justifyContent: 'flex-end', flexWrap: 'wrap', paddingHorizontal: 24, paddingBottom: 24 }}>{actions}</Row> : null}
    </View>
  );
}

/** A dialog that takes a share of the screen, like the Flutter ResponsiveDialog. */
export function ResponsiveDialog({ children, maxWidth, maxHeight }: { children: ReactNode; maxWidth?: number; maxHeight?: number }) {
  const theme = useTheme();
  const { width: sw, height: sh } = useWindowDimensions();
  const mobile = bp.isMobile(sw);
  const [fw, fh] = mobile ? [sw < 390 ? 0.97 : 0.95, 0.9] : bp.isTablet(sw) ? [0.85, 0.85] : [0.8, 0.8];
  const width = Math.min(Math.max(Math.min(sw * fw, maxWidth ?? Infinity), 280), sw);
  const height = Math.min(Math.max(Math.min(sh * fh, maxHeight ?? Infinity), mobile ? 220 : 360), sh);
  return <Col style={{ width, height, backgroundColor: theme.dialog, borderRadius: radius.lg, overflow: 'hidden' }}>{children}</Col>;
}

export type ConfirmOptions = { title: string; message: string; confirm: string; cancel?: string; color?: string };

export async function confirmDialog({ title, message, confirm, cancel, color }: ConfirmOptions): Promise<boolean> {
  const ok = await showDialog<boolean>((close) => (
    <AlertDialog
      title={title}
      actions={<>
        <Button kind="text" label={cancel ?? trNow('إلغاء', 'Cancel')} onPress={() => close(false)} />
        <Button dense label={confirm} color={color} onPress={() => close(true)} />
      </>}>
      <Txt>{message}</Txt>
    </AlertDialog>
  ));
  return ok ?? false;
}
