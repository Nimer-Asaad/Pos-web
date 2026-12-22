import { fmtDate } from '@/core/dates';
import { useT } from '@/core/i18n';
import { C, M } from '@/design/tokens';
import { AppCard, Button, Icon, Row, Txt } from './basic';
import { pickDate } from './forms';

/** The card that narrows a list to one day. */
export function DateFilter({ date, onChange }: { date: Date | null; onChange: (d: Date | null) => void }) {
  const { tr } = useT();
  const choose = async () => {
    const picked = await pickDate({ initial: date ?? new Date(), first: new Date(2020, 0, 1), last: new Date(2100, 0, 1) });
    if (picked) onChange(picked);
  };
  return (
    <AppCard padding={12}>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <Icon name="calendar_month" color={C.blue600} size={20} />
        <Txt color={M.grey[700]} style={{ flex: 1 }}>{date ? `${tr('التاريخ', 'Date')}: ${fmtDate(date)}` : tr('كل التواريخ', 'All dates')}</Txt>
        <Button dense kind="outlined" icon="event" label={tr('اختيار التاريخ', 'Select Date')} onPress={() => void choose()} />
        {date ? <Button kind="text" label={tr('إلغاء', 'Clear')} onPress={() => onChange(null)} /> : null}
      </Row>
    </AppCard>
  );
}
