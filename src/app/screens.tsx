import type { ComponentType } from 'react';

import type { useT } from '@/core/i18n';
import { CustomersScreen } from '@/screens/customers/CustomersScreen';
import { DashboardScreen } from '@/screens/dashboard/DashboardScreen';
import { DebtsScreen } from '@/screens/debts/DebtsScreen';
import { InventoryScreen } from '@/screens/inventory/InventoryScreen';
import { OrdersScreen } from '@/screens/orders/OrdersScreen';
import { PosScreen } from '@/screens/pos/PosScreen';
import { PurchasesScreen } from '@/screens/purchases/PurchasesScreen';
import { RepairsScreen } from '@/screens/repairs/RepairsScreen';
import { ProviderOperationsScreen } from '@/screens/reports/ProviderOperationsScreen';
import { ReportsScreen } from '@/screens/reports/ReportsScreen';
import { TransactionsScreen } from '@/screens/reports/TransactionsScreen';
import { SalesInvoicesScreen } from '@/screens/sales/SalesInvoicesScreen';
import { DailyInventoryScreen } from '@/screens/services/DailyInventoryScreen';
import { SettingsScreen } from '@/screens/settings/SettingsScreen';
import { SuppliersScreen } from '@/screens/suppliers/SuppliersScreen';
import type { IconName } from '@/ui/basic';

export type ScreenProps = { onNavigate: (index: number) => void };
type T = ReturnType<typeof useT>;
export type Destination = { key: string; label: (t: T) => string; icon: IconName; selectedIcon: IconName; Component: ComponentType<ScreenProps> };

/** Same order as the Flutter ShellScreen: the dashboard links to screens by this index. */
export const destinations: Destination[] = [
  { key: 'dashboard', label: ({ t }) => t('dashboard'), icon: 'dashboard_outlined', selectedIcon: 'dashboard', Component: DashboardScreen },
  { key: 'pos', label: ({ t }) => t('pos'), icon: 'point_of_sale_outlined', selectedIcon: 'point_of_sale', Component: PosScreen },
  { key: 'repairs', label: ({ t }) => t('repairs'), icon: 'build_outlined', selectedIcon: 'build', Component: RepairsScreen },
  { key: 'debts', label: ({ tr }) => tr('الديون', 'Debts'), icon: 'money_off_outlined', selectedIcon: 'money_off', Component: DebtsScreen },
  { key: 'suppliers', label: ({ tr }) => tr('الموردون', 'Suppliers'), icon: 'local_shipping_outlined', selectedIcon: 'local_shipping', Component: SuppliersScreen },
  { key: 'purchases', label: ({ tr }) => tr('فواتير المشتريات', 'Part Purchases'), icon: 'shopping_cart_checkout_outlined', selectedIcon: 'shopping_cart_checkout', Component: PurchasesScreen },
  { key: 'inventory', label: ({ t }) => t('inventory'), icon: 'inventory_2_outlined', selectedIcon: 'inventory_2', Component: InventoryScreen },
  { key: 'salesInvoices', label: ({ t }) => t('salesInvoices'), icon: 'receipt_outlined', selectedIcon: 'receipt', Component: SalesInvoicesScreen },
  { key: 'serviceInventory', label: ({ tr }) => tr('جرد الخدمات', 'Service Inventory'), icon: 'calculate_outlined', selectedIcon: 'calculate', Component: DailyInventoryScreen },
  { key: 'customers', label: ({ t }) => t('customers'), icon: 'people_outline', selectedIcon: 'people', Component: CustomersScreen },
  { key: 'reports', label: ({ t }) => t('reports'), icon: 'bar_chart_outlined', selectedIcon: 'bar_chart', Component: ReportsScreen },
  { key: 'transactions', label: ({ tr }) => tr('سجل المعاملات', 'Transactions'), icon: 'history_outlined', selectedIcon: 'history', Component: TransactionsScreen },
  { key: 'providerOperations', label: ({ tr }) => tr('عمليات المزودات', 'Provider Operations'), icon: 'swap_horiz_outlined', selectedIcon: 'swap_horiz', Component: ProviderOperationsScreen },
  { key: 'settings', label: ({ t }) => t('settings'), icon: 'settings_outlined', selectedIcon: 'settings', Component: SettingsScreen },
  // Not in the original: orders from the public shop. Last, so the numbers above stay as they are.
  { key: 'orders', label: ({ tr }) => tr('طلبات الموقع', 'Website Orders'), icon: 'shopping_cart_outlined', selectedIcon: 'shopping_cart', Component: OrdersScreen },
];
