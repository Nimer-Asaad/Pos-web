import { ScrollView, View } from 'react-native';

import type { ScreenProps } from '@/app/screens';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useQuery } from '@/data/db';
import { bp, C, gradients, M, radius } from '@/design/tokens';
import { dashboard } from '@/domain/reports';
import { today } from '@/domain/services';
import { AppCard, Col, GradientBox, Icon, Row, SectionTitle, Tap, Txt, type IconName } from '@/ui/basic';
import { Grid } from '@/ui/Grid';

const shekels = (cents: number) => `${(cents / 100).toFixed(2)} ₪`;

function Kpi({ title, value, subtitle, icon, colors, onPress }: { title: string; value: string; subtitle: string; icon: IconName; colors: readonly string[]; onPress: () => void }) {
  const theme = useTheme();
  return (
    <AppCard padding={0} onPress={onPress} style={{ height: '100%' }}>
      <Col flex={1} style={{ padding: 16, borderTopWidth: 4, borderTopColor: colors[0], justifyContent: 'space-between' }}>
        <Row gap={8} style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Txt v="labelMedium" color={theme.sub} lines={2} style={{ flex: 1 }}>{title}</Txt>
          <GradientBox colors={colors} style={{ padding: 10, borderRadius: radius.sm }}><Icon name={icon} color="#FFFFFF" /></GradientBox>
        </Row>
        <Col gap={4}>
          <Txt v="h2" weight="700" color={theme.heading} lines={1}>{value}</Txt>
          <Txt v="labelSmall" color={theme.sub} lines={1}>{subtitle}</Txt>
        </Col>
      </Col>
    </AppCard>
  );
}

function Action({ label, icon, colors, onPress }: { label: string; icon: IconName; colors: readonly string[]; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Tap label={label} onPress={onPress} style={{ padding: 16, borderRadius: radius.md, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.dark ? theme.fill : C.gray50 }}>
      <Row gap={12}>
        <GradientBox colors={colors} style={{ padding: 12, borderRadius: radius.sm }}><Icon name={icon} color="#FFFFFF" /></GradientBox>
        <Txt v="labelLarge" weight="600" color={theme.heading} lines={2} style={{ flex: 1 }}>{label}</Txt>
      </Row>
    </Tap>
  );
}

export function DashboardScreen({ onNavigate }: ScreenProps) {
  const { t, tr } = useT();
  const theme = useTheme();
  const data = useQuery((d) => dashboard(d, today()), []);
  return (
    <ScrollView contentContainerStyle={{ padding: 24 }}>
      <AppCard padding={24}>
        <Row gap={16}>
          <GradientBox colors={gradients.primary} style={{ padding: 16, borderRadius: radius.md }}><Icon name="dashboard_rounded" size={32} color="#FFFFFF" /></GradientBox>
          <Col flex={1} gap={4}>
            <Txt v="h2" color={theme.heading}>{t('dashboard')}</Txt>
            <Txt v="bodyMedium" color={theme.sub}>{t('dashboardSubtitle')}</Txt>
          </Col>
        </Row>
      </AppCard>
      <View style={{ height: 32 }} />
      <SectionTitle title={tr('نظرة عامة', 'Overview')} subtitle={tr('إحصائيات اليوم', "Today's Statistics")} />
      <View style={{ height: 16 }} />
      {/* The first two open the suppliers screen: the original links them to index 4. */}
      <Grid columns={(w) => Math.min(4, bp.gridColumns(w))} ratio={1.4}>
        <Kpi title={tr('مبيعات اليوم', "Today's Orders")} value={`${data.orders}`} subtitle={tr('عدد الفواتير', 'Invoices')} icon="receipt_long" colors={gradients.primary} onPress={() => onNavigate(4)} />
        <Kpi title={tr('الأرباح الإجمالية', 'Total Profit')} value={shekels(data.totalProfit)} subtitle={tr('مبيعات + خدمات + تيلي لينك + كهرباء + صيانة', 'Sales + Services + TeleLink + Electricity + Repairs')} icon="trending_up" colors={gradients.success} onPress={() => onNavigate(4)} />
        <Kpi title={tr('أجهزة الصيانة', 'Repair Devices')} value={`${data.repairs}`} subtitle={tr('تحت الإصلاح', 'Active')} icon="build_circle" colors={gradients.warning} onPress={() => onNavigate(2)} />
        <Kpi title={tr('أرباح الصيانة', 'Repair Profit')} value={shekels(data.repairsProfit)} subtitle={tr('تكاليف العمل', 'Labor Cost')} icon="monetization_on" colors={[C.indigo600, C.purple600]} onPress={() => onNavigate(2)} />
      </Grid>
      <View style={{ height: 32 }} />
      <SectionTitle title={t('quickActions')} subtitle={tr('إجراءات سريعة للوصول السريع', 'Quick access actions')} />
      <View style={{ height: 16 }} />
      <AppCard padding={24}>
        <Grid columns={(w) => (bp.isMobile(w) ? 1 : bp.isTablet(w) ? 2 : 4)}>
          <Action label={t('newSale')} icon="point_of_sale" colors={gradients.primary} onPress={() => onNavigate(1)} />
          <Action label={t('newRepair')} icon="build_circle_outlined" colors={gradients.warning} onPress={() => onNavigate(2)} />
          <Action label={t('addProduct')} icon="add_box_outlined" colors={gradients.success} onPress={() => onNavigate(6)} />
          <Action label={tr('الجرد', 'Service Inventory')} icon="calculate_outlined" colors={[M.teal[600], '#00ACC1']} onPress={() => onNavigate(8)} />
        </Grid>
      </AppCard>
    </ScrollView>
  );
}
