import { M } from '@/design/tokens';
import type { TransactionType } from '@/domain/reports';
import type { IconName } from '@/ui/basic';

type Kind = { ar: string; en: string; icon: IconName; color: string };

export const kinds: Record<TransactionType, Kind> = {
  sale: { ar: 'مبيعة', en: 'Sale', icon: 'shopping_cart', color: M.green[500] },
  repair: { ar: 'صيانة', en: 'Repair', icon: 'build', color: M.orange[500] },
  telelink: { ar: 'تيلي لينك', en: 'TeleLink', icon: 'phone_android', color: M.blue[500] },
  electricity: { ar: 'كهرباء', en: 'Electricity', icon: 'flash_on', color: '#FFC107' },
  programTopup: { ar: 'شحن برنامج', en: 'Program Topup', icon: 'add_card', color: M.purple[500] },
  service: { ar: 'خدمة', en: 'Service', icon: 'apps', color: M.teal[500] },
  siderevenue: { ar: 'ربح جانبي', en: 'Side Revenue', icon: 'trending_up', color: '#00BCD4' },
  farahnet: { ar: 'فرح نت', en: 'Farahnet', icon: 'wifi', color: '#3F51B5' },
  wallet: { ar: 'محفظة', en: 'Wallet', icon: 'account_balance_wallet', color: '#E91E63' },
};
