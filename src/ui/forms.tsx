import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, TextInput, useWindowDimensions, View, type KeyboardTypeOptions, type StyleProp, type ViewStyle } from 'react-native';

import { addDays, fmtDate, sameDay, startOfDay } from '@/core/dates';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { alpha, C, radius } from '@/design/tokens';
import { Button, Col, fontFamily, Icon, IconButton, Row, Tap, Txt, type IconName } from './basic';
import { AlertDialog, showDialog } from './overlay';

type FieldProps = {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  helper?: string;
  error?: string | null;
  icon?: IconName;
  suffix?: ReactNode;
  secure?: boolean;
  /** Only digits, dot and comma, as the Flutter money fields allow. */
  money?: boolean;
  digits?: boolean;
  lines?: number;
  dense?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  onSubmit?: () => void;
  onFocusChange?: (focused: boolean) => void;
  keyboard?: KeyboardTypeOptions;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  center?: boolean;
  /** No box around it, for a search card. */
  bare?: boolean;
};

export function Field({ label, value, onChange, hint, helper, error, icon, suffix, secure, money, digits, lines = 1, dense, disabled, autoFocus, onSubmit, keyboard, style, testID, center, bare, onFocusChange }: FieldProps) {
  const theme = useTheme();
  const { isAr } = useT();
  const [focus, setFocus] = useState(false);
  const line = error ? theme.error : focus ? C.blue600 : theme.inputBorder;
  const pad = dense ? 8 : 14;
  return (
    <Col gap={4} style={style}>
      <Row style={bare ? null : { backgroundColor: theme.inputFill, borderRadius: radius.md, borderWidth: focus ? 2 : 1, borderColor: line, margin: focus ? 0 : 1, paddingHorizontal: dense ? 10 : 16 }} gap={12}>
        {icon ? <Icon name={icon} size={22} color={theme.sub} /> : null}
        <Col flex={1} style={{ minWidth: 0 }}>
          {label ? <Txt size={11} weight="500" color={error ? theme.error : focus ? C.blue600 : theme.sub} lines={1} style={{ paddingTop: dense ? 4 : 6 }}>{label}</Txt> : null}
          <TextInput
            testID={testID}
            aria-label={label ?? hint}
            value={value}
            onChangeText={(v) => onChange(digits ? v.replace(/[^0-9]/g, '') : money ? v.replace(/[^0-9.,]/g, '') : v)}
            placeholder={hint}
            placeholderTextColor={theme.sub}
            secureTextEntry={secure}
            editable={!disabled}
            autoFocus={autoFocus}
            multiline={lines > 1}
            numberOfLines={lines}
            keyboardType={keyboard ?? (money ? 'decimal-pad' : digits ? 'number-pad' : 'default')}
            onFocus={() => { setFocus(true); onFocusChange?.(true); }}
            onBlur={() => { setFocus(false); onFocusChange?.(false); }}
            onSubmitEditing={onSubmit}
            style={{ color: disabled ? theme.sub : theme.text, fontFamily: fontFamily(), fontSize: 15, lineHeight: 22, paddingTop: label ? 0 : pad, paddingBottom: label ? (dense ? 4 : 8) : pad, paddingHorizontal: 0, minHeight: lines > 1 ? lines * 22 + 8 : undefined, textAlign: center ? 'center' : isAr ? 'right' : 'left', width: '100%', outlineStyle: 'none' } as never}
          />
        </Col>
        {suffix}
      </Row>
      {error || helper ? <Txt v="mBodySmall" color={error ? theme.error : theme.sub} style={{ paddingHorizontal: 16 }}>{error ?? helper}</Txt> : null}
    </Col>
  );
}

export type Option<T> = { value: T; label: string; color?: string };

type SelectProps<T> = { label?: string; value: T; options: Option<T>[]; onChange: (v: T) => void; hint?: string; icon?: IconName; dense?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; testID?: string };

/** DropdownButtonFormField. */
export function Select<T>({ label, value, options, onChange, hint, icon, dense, disabled, style, testID }: SelectProps<T>) {
  const theme = useTheme();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const current = options.find((o) => o.value === value);
  const open = () => ref.current?.measureInWindow((x, y, w, h) => {
    void showDialog<Option<T>>((close) => <Menu x={x} y={y} w={w} h={h} options={options} value={value} onPick={close} />, { plain: true })
      .then((o) => { if (o) onChange(o.value); });
  });
  return (
    <View ref={ref} collapsable={false} style={style}>
      <Tap testID={testID} label={label ?? hint ?? current?.label} onPress={open} disabled={disabled} style={{ backgroundColor: theme.inputFill, borderRadius: radius.md, borderWidth: 1, borderColor: theme.inputBorder, paddingHorizontal: dense ? 10 : 16, minHeight: dense ? 40 : 50, justifyContent: 'center', margin: 1 }}>
        <Row gap={8}>
          {icon ? <Icon name={icon} size={20} color={theme.sub} /> : null}
          <Col flex={1} style={{ minWidth: 0 }}>
            {label ? <Txt size={11} weight="500" color={theme.sub} lines={1}>{label}</Txt> : null}
            <Txt size={15} lines={1} color={current ? theme.text : theme.sub}>{current?.label ?? hint ?? ' '}</Txt>
          </Col>
          <Icon name="arrow_drop_down" color={theme.sub} />
        </Row>
      </Tap>
    </View>
  );
}

function Menu<T>({ x, y, w, h, options, value, onPick }: { x: number; y: number; w: number; h: number; options: Option<T>[]; value: T; onPick: (o: Option<T>) => void }) {
  const theme = useTheme();
  const win = useWindowDimensions();
  const height = Math.min(options.length * 48 + 16, 336, win.height - 16);
  const width = Math.min(Math.max(w, 160), win.width - 16);
  const top = Math.max(8, Math.min(y + h, win.height - height - 8));
  return (
    <ScrollView role="menu" style={{ position: 'absolute', top, left: Math.max(8, Math.min(x + w - width, win.width - width - 8)), width, maxHeight: height, backgroundColor: theme.dialog, borderRadius: radius.xs, borderWidth: 1, borderColor: theme.border, boxShadow: '0px 4px 12px rgba(0,0,0,0.25)' }} contentContainerStyle={{ paddingVertical: 8 }}>
      {options.map((o, i) => (
        <Tap key={i} role="menuitem" label={o.label} onPress={() => onPick(o)} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, backgroundColor: o.value === value ? alpha(C.blue600, 0.1) : undefined }}>
          <Txt size={15} lines={2} color={o.color}>{o.label}</Txt>
        </Tap>
      ))}
    </ScrollView>
  );
}

export function RadioTile({ title, selected, onPress, icon }: { title: string; selected: boolean; onPress: () => void; icon?: IconName }) {
  const theme = useTheme();
  return (
    <Tap role="radio" checked={selected} label={title} onPress={onPress} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 }}>
      <Row gap={16}>
        <Icon name={selected ? 'radio_button_checked' : 'radio_button_unchecked'} color={selected ? C.blue600 : theme.sub} />
        <Txt v="mBodyLarge" style={{ flex: 1 }}>{title}</Txt>
        {icon ? <Icon name={icon} color={theme.sub} /> : null}
      </Row>
    </Tap>
  );
}

export function SwitchTile({ title, subtitle, value, onChange, trailing }: { title: string; subtitle?: string; value: boolean; onChange?: (v: boolean) => void; trailing?: ReactNode }) {
  const theme = useTheme();
  const off = !onChange;
  return (
    <Tap role="switch" checked={value} label={title} onPress={() => onChange?.(!value)} disabled={off} style={{ minHeight: 56, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8, opacity: off ? 0.5 : 1 }}>
      <Row gap={16}>
        {trailing}
        <Col flex={1}>
          <Txt v="mBodyLarge">{title}</Txt>
          {subtitle ? <Txt color={theme.sub}>{subtitle}</Txt> : null}
        </Col>
        <View style={{ width: 48, height: 28, borderRadius: 14, padding: 4, backgroundColor: value ? C.blue600 : theme.dark ? C.gray700 : C.gray300, alignItems: value ? 'flex-end' : 'flex-start' }}>
          <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' }} />
        </View>
      </Row>
    </Tap>
  );
}

export function CheckTile({ title, value, onChange }: { title: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Tap role="checkbox" checked={value} label={title} onPress={() => onChange(!value)} style={{ minHeight: 44, justifyContent: 'center' }}>
      <Row gap={12}><Icon name={value ? 'check_box' : 'check_box_outline_blank'} color={value ? C.blue600 : undefined} /><Txt style={{ flex: 1 }}>{title}</Txt></Row>
    </Tap>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
  const theme = useTheme();
  const fg = selected ? C.blue600 : theme.text;
  return (
    <Tap label={label} selected={selected} onPress={onPress} style={{ borderRadius: 8, borderWidth: 1, borderColor: selected ? C.blue600 : theme.border, backgroundColor: selected ? alpha(C.blue600, 0.12) : undefined, paddingHorizontal: 12, minHeight: 32, justifyContent: 'center' }}>
      <Row gap={6}>
        {selected ? <Icon name="check" size={16} color={fg} /> : icon ? <Icon name={icon} size={16} color={fg} /> : null}
        <Txt v="mLabelLarge" color={fg}>{label}</Txt>
      </Row>
    </Tap>
  );
}

export function Tabs({ labels, index, onChange, icons }: { labels: string[]; index: number; onChange: (i: number) => void; icons?: IconName[] }) {
  const theme = useTheme();
  return (
    <Row role="tablist" style={{ borderBottomWidth: 1, borderBottomColor: theme.divider }}>
      {labels.map((l, i) => (
        <Tap key={l} role="tab" selected={i === index} label={l} onPress={() => onChange(i)} style={{ flex: 1, height: 46, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: i === index ? C.blue600 : 'transparent' }}>
          <Row gap={8}>
            {icons?.[i] ? <Icon name={icons[i]} size={20} color={i === index ? C.blue600 : theme.sub} /> : null}
            <Txt v="mTitleSmall" color={i === index ? C.blue600 : theme.sub} lines={1}>{l}</Txt>
          </Row>
        </Tap>
      ))}
    </Row>
  );
}

type CalendarProps = { initial?: Date; first: Date; last: Date; range?: boolean; initialRange?: [Date, Date]; onDone: (v?: [Date, Date]) => void };

function Calendar({ initial, first, last, range, initialRange, onDone }: CalendarProps) {
  const { lang, tr, t } = useT();
  const theme = useTheme();
  const start = initialRange?.[0] ?? initial ?? new Date();
  const [month, setMonth] = useState(new Date(start.getFullYear(), start.getMonth(), 1));
  const [from, setFrom] = useState<Date | null>(startOfDay(start));
  const [to, setTo] = useState<Date | null>(range ? (initialRange ? startOfDay(initialRange[1]) : null) : null);
  const locale = lang === 'ar' ? 'ar-u-nu-latn' : 'en';
  const lead = month.getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => (i >= lead && i < lead + days ? addDays(month, i - lead) : null));
  const move = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const pick = (d: Date) => {
    if (!range) return setFrom(d);
    if (!from || to || d < from) { setFrom(d); setTo(null); } else setTo(d);
  };
  const title = range ? `${from ? fmtDate(from) : '—'}  -  ${to ? fmtDate(to) : '—'}` : from ? fmtDate(from) : '';
  return (
    <AlertDialog
      width={320}
      title={<Col gap={4}><Txt v="mLabelLarge" color={theme.sub}>{range ? tr('اختيار الفترة', 'Select range') : tr('اختيار التاريخ', 'Select date')}</Txt><Txt v="mTitleLarge">{title}</Txt></Col>}
      actions={<>
        <Button kind="text" label={t('cancel')} onPress={() => onDone()} />
        <Button kind="text" label={tr('موافق', 'OK')} disabled={!from || (range && !to)} onPress={() => { if (from) onDone([from, to ?? from]); }} />
      </>}>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton icon={lang === 'ar' ? 'chevron_right' : 'chevron_left'} label={tr('الشهر السابق', 'Previous month')} disabled={month <= first} onPress={() => move(-1)} />
        <Txt v="mTitleSmall">{month.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</Txt>
        <IconButton icon={lang === 'ar' ? 'chevron_left' : 'chevron_right'} label={tr('الشهر التالي', 'Next month')} disabled={new Date(month.getFullYear(), month.getMonth() + 1, 1) > last} onPress={() => move(1)} />
      </Row>
      <Row>
        {Array.from({ length: 7 }, (_, i) => <Txt key={i} v="mBodySmall" center color={theme.sub} style={{ flex: 1 }}>{new Date(2023, 0, 1 + i).toLocaleDateString(locale, { weekday: 'narrow' })}</Txt>)}
      </Row>
      <Row style={{ flexWrap: 'wrap' }}>
        {cells.map((d, i) => {
          if (!d) return <View key={i} style={{ width: `${100 / 7}%`, height: 40 }} />;
          const on = (from && sameDay(d, from)) || (to && sameDay(d, to));
          const inside = from && to && d > from && d < to;
          const off = d < startOfDay(first) || d > last;
          return (
            <Tap key={i} label={fmtDate(d)} disabled={off} selected={!!on} onPress={() => pick(d)} style={{ width: `${100 / 7}%`, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.blue600 : inside ? alpha(C.blue600, 0.15) : undefined, borderWidth: sameDay(d, new Date()) ? 1 : 0, borderColor: C.blue600 }}>
              <Txt color={on ? '#FFFFFF' : off ? theme.sub : theme.text} style={{ opacity: off ? 0.5 : 1 }}>{d.getDate()}</Txt>
            </Tap>
          );
        })}
      </Row>
    </AlertDialog>
  );
}

export async function pickDate(o: { initial?: Date; first: Date; last: Date }): Promise<Date | undefined> {
  return (await showDialog<[Date, Date]>((close) => <Calendar {...o} onDone={close} />))?.[0];
}
export function pickDateRange(o: { initialRange?: [Date, Date]; first: Date; last: Date }): Promise<[Date, Date] | undefined> {
  return showDialog<[Date, Date]>((close) => <Calendar {...o} range onDone={close} />);
}

/** SegmentedButton with one choice. */
export function Segmented<T extends string>({ options, value, onChange }: { options: Option<T>[]; value: T; onChange: (v: T) => void }) {
  const theme = useTheme();
  const line = theme.dark ? C.darkBorder : C.gray400;
  return (
    <Row role="radiogroup" style={{ borderRadius: 20, borderWidth: 1, borderColor: line, overflow: 'hidden', alignItems: 'stretch' }}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <Tap key={o.value} role="radio" checked={on} label={o.label} onPress={() => onChange(o.value)} style={{ flex: 1, minHeight: 40, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderStartWidth: i ? 1 : 0, borderStartColor: line, backgroundColor: on ? alpha(C.blue600, theme.dark ? 0.35 : 0.14) : undefined }}>
            <Row gap={6}>
              {on ? <Icon name="check" size={18} /> : null}
              <Txt v="mLabelLarge" center lines={1} style={{ flexShrink: 1 }}>{o.label}</Txt>
            </Row>
          </Tap>
        );
      })}
    </Row>
  );
}

/** Autocomplete: free text with suggestions under it while typing. */
export function Suggest({ options, value, onChange, ...field }: Omit<FieldProps, 'suffix' | 'onFocusChange'> & { options: string[] }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const shown = options.filter((o) => o.toLowerCase().includes(value.toLowerCase()) && o !== value);
  return (
    <Col>
      {/* The delay lets a tap on a suggestion land before the list goes away. */}
      <Field {...field} value={value} onChange={onChange} suffix={<Icon name="arrow_drop_down" color={theme.sub} />} onFocusChange={(on) => (on ? setOpen(true) : setTimeout(() => setOpen(false), 200))} />
      {open && shown.length ? (
        <View style={{ marginTop: 4, borderRadius: radius.xs, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.dialog }}>
          {shown.map((o) => <Tap key={o} label={o} onPress={() => { onChange(o); setOpen(false); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 }}><Txt>{o}</Txt></Tap>)}
        </View>
      ) : null}
    </Col>
  );
}

export type MenuItem = { label: string; color?: string; onPress: () => void };

/** PopupMenuButton: the three dots. */
export function MenuButton({ items, label, testID }: { items: MenuItem[]; label: string; testID?: string }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const open = () => ref.current?.measureInWindow((x, y, w, h) => {
    void showDialog<Option<number>>((close) => <Menu x={x} y={y} w={w} h={h} options={items.map((m, i) => ({ value: i, label: m.label, color: m.color }))} value={-1} onPick={close} />, { plain: true })
      .then((o) => { if (o) items[o.value]!.onPress(); });
  });
  return <View ref={ref} collapsable={false}><IconButton testID={testID} icon="more_vert" label={label} onPress={open} /></View>;
}
