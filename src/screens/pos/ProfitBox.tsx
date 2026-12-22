import { View } from 'react-native';

import { useTheme } from '@/core/theme';
import { alpha, M } from '@/design/tokens';
import { Col, Row, Txt } from '@/ui/basic';

type Line = { label: string; value: string; color: string; strong?: boolean };

/** The dark glass box under the amount that previews the profit. */
export function ProfitBox({ title, tone, lines, note }: { title: string; tone: string; lines: Line[]; note?: string }) {
  const theme = useTheme();
  return (
    <View style={{ padding: 16, borderRadius: 16, borderWidth: 1, borderColor: alpha(tone, 0.5), backgroundColor: alpha(M.grey[900], 0.4), boxShadow: `0 0 12px ${alpha(tone, 0.15)}` }}>
      <Txt v="labelMedium" weight="700" color={theme.text}>{title}</Txt>
      <Col gap={8} style={{ marginTop: 10 }}>
        {lines.map((l) => (
          <Row key={l.label} style={{ justifyContent: 'space-between' }}>
            <Txt v="labelSmall" color={M.grey[400]}>{l.label}</Txt>
            <Txt v="labelSmall" size={l.strong ? 13 : 12} weight={l.strong ? '700' : '500'} color={l.color}>{l.value}</Txt>
          </Row>
        ))}
        {note ? <Txt v="labelSmall" weight="600" color={M.orange[500]}>{note}</Txt> : null}
      </Col>
    </View>
  );
}
