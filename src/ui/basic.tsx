import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, StyleSheet, Text, View,
  type StyleProp, type TextProps, type TextStyle, type ViewProps, type ViewStyle,
} from 'react-native';

import { trNow } from '@/core/i18n';
import { useSettings } from '@/core/settings';
import { useTheme } from '@/core/theme';
import { alpha, C, gradients, M, radius, space, textStyles, type TextVariant } from '@/design/tokens';
import { iconMap, type IconName } from './iconMap';

export type { IconName };

const FAMILY = { '400': 'Cairo_400Regular', '500': 'Cairo_500Medium', '600': 'Cairo_600SemiBold', '700': 'Cairo_700Bold' } as const;
export const fontFamily = (w: keyof typeof FAMILY = '400') => FAMILY[w];

type TxtProps = TextProps & {
  v?: TextVariant;
  color?: string;
  size?: number;
  weight?: keyof typeof FAMILY;
  center?: boolean;
  lines?: number;
};

export function Txt({ v = 'mBodyMedium', color, size, weight, center, lines, style, ...rest }: TxtProps) {
  const theme = useTheme();
  const rtl = useSettings((s) => s.lang === 'ar');
  const base = textStyles[v];
  const fs = size ?? base.size;
  return (
    <Text
      {...rest}
      numberOfLines={lines}
      style={[
        {
          color: color ?? theme.text, fontSize: fs, lineHeight: Math.round(fs * base.height),
          fontFamily: FAMILY[weight ?? base.weight], textAlign: center ? 'center' : rtl ? 'right' : 'left',
          writingDirection: rtl ? 'rtl' : 'ltr',
        },
        style,
      ]}
    />
  );
}

export function Icon({ name, size = 24, color, style }: { name: IconName; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  const theme = useTheme();
  return (
    <Text
      aria-hidden
      selectable={false}
      style={[{ fontFamily: 'MaterialIcons', fontSize: size, lineHeight: size, width: size, height: size, color: color ?? theme.text, textAlign: 'center' }, style]}>
      {String.fromCodePoint(iconMap[name])}
    </Text>
  );
}

type BoxProps = ViewProps & { gap?: number; flex?: number; style?: StyleProp<ViewStyle> };
export const Row = ({ gap, flex, style, ...p }: BoxProps) => (
  <View {...p} style={[{ flexDirection: 'row', alignItems: 'center', gap, flex }, style]} />
);
export const Col = ({ gap, flex, style, ...p }: BoxProps) => <View {...p} style={[{ gap, flex }, style]} />;
export const Gap = ({ h, w }: { h?: number; w?: number }) => <View style={{ height: h, width: w }} />;
export const Divider = ({ style }: { style?: StyleProp<ViewStyle> }) => {
  const theme = useTheme();
  return <View style={[{ height: 1, backgroundColor: theme.divider }, style]} />;
};

export function GradientBox({ colors, style, children }: { colors: readonly string[]; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  return (
    <LinearGradient colors={colors as [string, string, ...string[]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={style}>
      {children}
    </LinearGradient>
  );
}

type TapProps = {
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  label?: string;
  testID?: string;
  role?: 'button' | 'tab' | 'menuitem' | 'radio' | 'checkbox' | 'switch' | 'link';
  selected?: boolean;
  checked?: boolean;
};

/** InkWell: a pressable that tints slightly on hover and press. */
export function Tap({ onPress, disabled, style, children, label, testID, role = 'button', selected, checked }: TapProps) {
  const theme = useTheme();
  const [hover, setHover] = useState(false);
  const off = disabled || !onPress;
  const tint = theme.dark ? '255,255,255' : '17,24,39';
  return (
    <Pressable
      testID={testID}
      role={role}
      aria-label={label}
      aria-selected={selected}
      aria-checked={checked}
      disabled={off}
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={style}>
      {({ pressed }) => (
        <>
          {children}
          {!off && (hover || pressed) ? (
            <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none', backgroundColor: `rgba(${tint},${pressed ? 0.1 : 0.04})`, borderRadius: (StyleSheet.flatten(style)?.borderRadius as number) ?? 0 }]} />
          ) : null}
        </>
      )}
    </Pressable>
  );
}

export function AppCard({ children, padding = 16, onPress, style }: { children?: ReactNode; padding?: number; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  // Flutter clips the card, so its shadow only darkens the translucent light card from behind.
  const base: ViewStyle = { backgroundColor: theme.card, borderColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderRadius: radius.lg, padding, overflow: 'hidden' };
  return onPress ? <Tap onPress={onPress} style={[base, style]}>{children}</Tap> : <View style={[base, style]}>{children}</View>;
}

export const Spinner = ({ color = C.blue600, size = 36 }: { color?: string; size?: number }) => (
  <ActivityIndicator color={color} size={Platform.OS === 'web' ? size : size > 24 ? 'large' : 'small'} />
);
export const Loading = () => <Col flex={1} style={{ alignItems: 'center', justifyContent: 'center', padding: 24 }}><Spinner /></Col>;

type BtnKind = 'gradient' | 'elevated' | 'outlined' | 'text' | 'tonal';
type BtnProps = {
  label: string;
  onPress?: () => void;
  icon?: IconName;
  kind?: BtnKind;
  loading?: boolean;
  disabled?: boolean;
  color?: string;
  textColor?: string;
  dense?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Button({ label, onPress, icon, kind = 'elevated', loading, disabled, color, textColor, dense, style, testID }: BtnProps) {
  const theme = useTheme();
  const off = disabled || loading || !onPress;
  const faded = theme.dark ? 'rgba(255,255,255,0.38)' : 'rgba(31,41,55,0.38)';
  const fg = off && !loading ? faded
    : textColor ?? (kind === 'outlined' ? theme.outlineText : kind === 'text' ? color ?? C.blue600 : kind === 'tonal' ? C.blue600 : '#FFFFFF');
  const box: ViewStyle = {
    minHeight: kind === 'text' ? 40 : dense ? 40 : 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: kind === 'text' ? 12 : dense ? 16 : 24, paddingVertical: dense || kind === 'text' ? 6 : 12, overflow: 'hidden',
  };
  const look: ViewStyle =
    kind === 'elevated' ? { backgroundColor: off ? (theme.dark ? 'rgba(255,255,255,0.12)' : 'rgba(31,41,55,0.12)') : color ?? C.blue600 }
    : kind === 'tonal' ? { backgroundColor: alpha(C.blue600, 0.12) }
    : kind === 'outlined' ? { borderWidth: 1, borderColor: off ? faded : color ?? theme.outline }
    : kind === 'gradient' && off ? { backgroundColor: M.grey[300] } : {};
  return (
    <Tap testID={testID} label={label} onPress={onPress} disabled={off} style={[box, look, style]}>
      {kind === 'gradient' && !off ? <GradientBox colors={gradients.primary} style={StyleSheet.absoluteFill} /> : null}
      {loading ? <Spinner size={20} color={kind === 'outlined' || kind === 'text' ? C.blue600 : '#FFFFFF'} /> : (
        <Row gap={8}>
          {icon ? <Icon name={icon} size={20} color={fg} /> : null}
          <Txt v="button" color={fg} center style={{ flexShrink: 1 }}>{label}</Txt>
        </Row>
      )}
    </Tap>
  );
}

export function IconButton({ icon, onPress, label, size = 24, color, disabled, style, testID }: { icon: IconName; onPress?: () => void; label: string; size?: number; color?: string; disabled?: boolean; style?: StyleProp<ViewStyle>; testID?: string }) {
  const theme = useTheme();
  const c = disabled ? alpha(M.grey[500], 0.5) : color ?? (theme.dark ? '#FFFFFF' : C.gray700);
  return (
    <Tap testID={testID} label={label} onPress={onPress} disabled={disabled} style={[{ padding: 8, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Icon name={icon} size={size} color={c} />
    </Tap>
  );
}

const badge = { success: [C.green50, C.green600], warning: [C.yellow50, C.yellow600], error: [C.red50, C.red600], info: [C.blue50, C.blue600] } as const;
export function StatusBadge({ label, kind, bg, fg, icon }: { label: string; kind?: keyof typeof badge; bg?: string; fg?: string; icon?: IconName }) {
  const theme = useTheme();
  const color = fg ?? (kind ? badge[kind][1] : theme.dark ? '#FFFFFF' : C.gray700);
  return (
    <Row gap={6} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.md, backgroundColor: bg ?? (kind ? badge[kind][0] : theme.dark ? C.darkCard : C.gray100) }}>
      {icon ? <Icon name={icon} size={14} color={color} /> : null}
      <Txt v="labelSmall" weight="600" color={color} lines={1}>{label}</Txt>
    </Row>
  );
}

export function SectionTitle({ title, subtitle, trailing }: { title: string; subtitle?: string; trailing?: ReactNode }) {
  const theme = useTheme();
  return (
    <Row style={{ paddingVertical: 8 }}>
      <Col flex={1} gap={4}>
        <Txt v="h3" color={theme.heading}>{title}</Txt>
        {subtitle ? <Txt v="bodySmall" color={theme.sub}>{subtitle}</Txt> : null}
      </Col>
      {trailing}
    </Row>
  );
}

export function TableHeader({ headers, flex }: { headers: string[]; flex?: number[] }) {
  const theme = useTheme();
  return (
    <Row style={{ paddingHorizontal: 16, paddingVertical: 12, backgroundColor: theme.dark ? C.darkCard : C.gray50, borderBottomWidth: 1, borderBottomColor: theme.border, borderTopStartRadius: radius.md, borderTopEndRadius: radius.md }}>
      {headers.map((h, i) => <Txt key={i} v="labelMedium" weight="600" color={theme.sub} style={{ flex: flex?.[i] ?? 1 }}>{h}</Txt>)}
    </Row>
  );
}

export function EmptyState({ message, subtitle, icon = 'inbox_outlined', actionLabel, onAction }: { message: string; subtitle?: string; icon?: IconName; actionLabel?: string; onAction?: () => void }) {
  const { dark } = useTheme();
  return (
    <Col style={{ padding: 24, alignItems: 'center', justifyContent: 'center', flexGrow: 1 }}>
      <Icon name={icon} size={64} color={dark ? M.grey[700] : M.grey[400]} />
      <Gap h={16} />
      <Txt v="mTitleLarge" weight="600" center color={dark ? M.grey[300] : M.grey[700]}>{message}</Txt>
      {subtitle ? <><Gap h={8} /><Txt center color={dark ? M.grey[500] : M.grey[600]}>{subtitle}</Txt></> : null}
      {onAction && actionLabel ? <><Gap h={24} /><Button label={actionLabel} icon="add" onPress={onAction} /></> : null}
    </Col>
  );
}

export function ErrorState({ message, details, onRetry }: { message: string; details?: string; onRetry?: () => void }) {
  const { dark } = useTheme();
  const isAr = useSettings((s) => s.lang === 'ar');
  const [open, setOpen] = useState(false);
  return (
    <Col style={{ padding: 24, alignItems: 'center', justifyContent: 'center', flexGrow: 1 }}>
      <Icon name="error_outline" size={64} color={M.red[400]} />
      <Gap h={16} />
      <Txt v="mTitleLarge" weight="700" color={M.red[600]} center>فشل التحميل</Txt>
      <Txt v="mTitleMedium" color={M.red[600]} center>{trNow('فشل التحميل', 'Load Failed')}</Txt>
      <Gap h={12} />
      <View style={{ padding: 12, borderRadius: 8, borderWidth: 1, borderColor: M.red[300], backgroundColor: dark ? alpha(M.red[900], 0.2) : M.red[50] }}>
        <Txt color={M.red[700]} center>{message}</Txt>
      </View>
      {details ? (
        <Col style={{ alignSelf: 'stretch', marginTop: 24 }} gap={8}>
          <Tap onPress={() => setOpen(!open)} style={{ padding: 12 }}>
            <Row><Txt weight="600" style={{ flex: 1 }}>{isAr ? 'التفاصيل الفنية' : 'Technical Details'}</Txt><Icon name={open ? 'expand_less' : 'expand_more'} /></Row>
          </Tap>
          {open ? <View style={{ padding: 12, borderRadius: 6, borderWidth: 1, backgroundColor: dark ? M.grey[900] : M.grey[100], borderColor: dark ? M.grey[700] : M.grey[300] }}><Txt size={11}>{details}</Txt></View> : null}
        </Col>
      ) : null}
      {onRetry ? <><Gap h={24} /><Button label={isAr ? 'إعادة محاولة' : 'Retry'} icon="refresh" color={M.blue[600]} onPress={onRetry} /></> : null}
    </Col>
  );
}

/** GradientScaffold + AppTopBar: every screen sits in this. */
export function Screen({ title, badge: titleBadge, actions, onBack, children }: { title: string; onBack?: () => void; badge?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  const theme = useTheme();
  const isAr = useSettings((s) => s.lang === 'ar');
  return (
    <GradientBox colors={theme.dark ? gradients.appBackgroundDark : gradients.appBackground} style={{ flex: 1 }}>
      <Row style={{ height: 64, paddingHorizontal: space.lg }} gap={space.md}>
        {onBack ? <IconButton icon={isAr ? 'arrow_forward' : 'arrow_back'} label={isAr ? 'رجوع' : 'Back'} onPress={onBack} /> : null}
        <GradientBox colors={gradients.primary} style={{ width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="point_of_sale" color="#FFFFFF" />
        </GradientBox>
        <Txt v="mTitleLarge" weight="700" lines={1} style={{ flexShrink: 1 }}>{title}</Txt>
        {titleBadge}
        <View style={{ flex: 1 }} />
        {actions}
      </Row>
      <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
    </GradientBox>
  );
}

/** ListTile. */
export function ListItem({ title, subtitle, leading, trailing, onPress, dense, padding = 16, style }: { title: ReactNode; subtitle?: ReactNode; leading?: ReactNode; trailing?: ReactNode; onPress?: () => void; dense?: boolean; padding?: number; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const body = (
    <Row gap={16} style={{ minHeight: dense ? 48 : 56, paddingHorizontal: padding, paddingVertical: dense ? 4 : 8 }}>
      {leading}
      <Col flex={1} style={{ minWidth: 0 }}>
        {typeof title === 'string' ? <Txt v={dense ? 'mBodyMedium' : 'mBodyLarge'}>{title}</Txt> : title}
        {typeof subtitle === 'string' ? <Txt v={dense ? 'mBodySmall' : 'mBodyMedium'} color={theme.sub}>{subtitle}</Txt> : subtitle}
      </Col>
      {trailing}
    </Row>
  );
  return onPress ? <Tap onPress={onPress} style={style}>{body}</Tap> : <View style={style}>{body}</View>;
}

/** A Chip that only shows something. */
export function Tag({ label, size = 14 }: { label: string; size?: number }) {
  const theme = useTheme();
  return (
    <View style={{ alignSelf: 'flex-start', maxWidth: '100%', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 5, borderWidth: 1, borderColor: theme.divider, backgroundColor: theme.fill }}>
      <Txt size={size} lines={1}>{label}</Txt>
    </View>
  );
}

/** Label at one end, value at the other. */
export function Pair({ label, value, bold, color, size, labelColor }: { label: string; value: string; bold?: boolean; color?: string; size?: number; labelColor?: string }) {
  return (
    <Row gap={8} style={{ justifyContent: 'space-between' }}>
      <Txt size={size} weight={bold ? '700' : '400'} color={labelColor} style={{ flexShrink: 1 }}>{label}</Txt>
      <Txt size={size} weight={bold ? '700' : '400'} color={color}>{value}</Txt>
    </Row>
  );
}
