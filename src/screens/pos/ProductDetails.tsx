import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { formatMoney } from '@/core/money';
import { useTheme } from '@/core/theme';
import type { Product } from '@/data/schema';
import { alpha, C, M } from '@/design/tokens';
import { Button, Col, Divider, Row, Txt } from '@/ui/basic';
import { AlertDialog, showDialog } from '@/ui/overlay';

function ProductDetails({ product: p, close }: { product: Product; close: () => void }) {
  const { tr } = useT();
  const theme = useTheme();
  const stock = p.qty > 0 ? M.green[500] : M.red[500];
  const price = (label: string, cents: number, color: string) => (
    <Col gap={4}><Txt size={12} color={theme.sub}>{label}</Txt><Txt size={16} weight="700" color={color}>{formatMoney(cents)}</Txt></Col>
  );
  return (
    <AlertDialog width={320}>
      <Col gap={14}>
        <Txt size={16} weight="700" style={{ textAlign: 'right' }}>{p.name}</Txt>
        <Divider />
        <Row style={{ justifyContent: 'space-between' }}>
          {price(tr('سعر البيع', 'Sell Price'), p.sellPrice, C.blue600)}
          {price(tr('سعر الجملة', 'Wholesale Price'), p.costPrice, M.orange[500])}
        </Row>
        <Divider />
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: alpha(stock, 0.1) }}>
            <Txt size={12} weight="700" color={stock}>{p.qty > 0 ? tr(`متوفر: ${p.qty}`, `Available: ${p.qty}`) : tr('غير متوفر', 'Not Available')}</Txt>
          </View>
          <Txt size={12} color={theme.sub}>{tr('الكمية المتاحة:', 'Available Qty:')}</Txt>
        </Row>
        <Button dense style={{ alignSelf: 'center' }} label={tr('حسناً', 'OK')} onPress={close} />
      </Col>
    </AlertDialog>
  );
}

export const showProductDetails = (product: Product) => showDialog((close) => <ProductDetails product={product} close={close} />);
