import { useState } from 'react';

import { useT } from '@/core/i18n';
import { moneyInput, parseMoney } from '@/core/money';
import { C, M } from '@/design/tokens';
import { noFilter, type InventoryFilter, type Sorting } from '@/domain/inventory';
import { Button, Col, Row, Txt } from '@/ui/basic';
import { Field, Select } from '@/ui/forms';
import { AlertDialog, showDialog } from '@/ui/overlay';
import { categoryNames } from './ProductDialog';

type Filter = Omit<InventoryFilter, 'query'>;

function FilterForm({ filter, close }: { filter: Filter; close: (f?: Filter) => void }) {
  const { tr, isAr } = useT();
  const [sorting, setSorting] = useState(filter.sorting);
  const [category, setCategory] = useState(filter.category);
  const [min, setMin] = useState(moneyInput(filter.min));
  const [max, setMax] = useState(moneyInput(filter.max));
  const names = categoryNames.map((c) => c[isAr ? 0 : 1] as string);
  if (category && !names.includes(category)) names.push(category);

  const section = (title: string, choices: [Sorting, string][]) => (
    <Col gap={8}>
      <Txt v="mTitleSmall">{title}</Txt>
      <Row gap={8} style={{ justifyContent: 'space-evenly', flexWrap: 'wrap' }}>
        {choices.map(([value, label]) => {
          const on = sorting === value;
          return <Button key={value} dense label={label} color={on ? C.blue600 : M.grey[300]} textColor={on ? undefined : C.gray800} onPress={() => setSorting(value)} />;
        })}
      </Row>
    </Col>
  );

  return (
    <AlertDialog title={tr('الفلاتر والترتيب', 'Filters & Sorting')} width={360} actions={<>
      <Button kind="text" label={tr('إعادة تعيين', 'Reset')} onPress={() => close(noFilter)} />
      <Button kind="text" label={tr('إلغاء', 'Cancel')} onPress={() => close()} />
      <Button dense label={tr('تطبيق', 'Apply')} onPress={() => close({ sorting, category, min: parseMoney(min), max: parseMoney(max) || noFilter.max })} />
    </>}>
      <Col gap={24}>
        {section(tr('ترتيب حسب الاسم', 'Sort by Name'), [['name_asc', 'A → Z'], ['name_desc', 'Z → A'], ['none', tr('بدون', 'None')]])}
        {section(tr('ترتيب حسب السعر', 'Sort by Price'), [['price_asc', '↑ Low'], ['price_desc', '↓ High']])}
        {section(tr('ترتيب حسب التصنيف', 'Sort by Category'), [['category_asc', 'أ → ي'], ['category_desc', 'ي → أ']])}
        <Col gap={8}>
          <Txt v="mTitleSmall">{tr('فلتر حسب التصنيف', 'Filter by Category')}</Txt>
          <Select value={category} onChange={setCategory} options={[{ value: '', label: tr('الكل', 'All') }, ...names.map((n) => ({ value: n, label: n }))]} />
        </Col>
        <Col gap={8}>
          <Txt v="mTitleSmall">{tr('نطاق السعر', 'Price Range')}</Txt>
          <Row gap={12}>
            <Field money style={{ flex: 1 }} label={tr('من', 'Min')} hint="0" value={min} onChange={setMin} />
            <Field money style={{ flex: 1 }} label={tr('إلى', 'Max')} hint="999999" value={max} onChange={setMax} />
          </Row>
        </Col>
      </Col>
    </AlertDialog>
  );
}

export const askFilter = (filter: Filter) => showDialog<Filter>((close) => <FilterForm filter={filter} close={close} />);
