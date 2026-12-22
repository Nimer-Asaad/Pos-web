import { roundHalfAway } from '@/core/money';
import type { Product, Repair, Sale } from '@/data/schema';
import type { Reader } from '@/data/store';
import { MANUAL_COUNT } from './products';
import { repairProfit } from './repairs';
import { saleLines } from './sales';
import { sideRevenueIn } from './services';
import { createdAt, inside, newestFirst, oldestFirst, operatedAt, type Period, sum } from './util';

const TELELINK_SHARE = 0.02;
const ELECTRICITY_SHARE = 0.005;
const share = (amount: number, part: number) => roundHalfAway(amount * part);

const saleCost = (db: Reader, s: Sale) => sum(saleLines(db, s.id), (l) => l.product.costPrice * l.item.qty);
const within = <T extends { createdAt: number }>(rows: T[], p: Period) => {
  const isIn = inside(p);
  return rows.filter((r) => isIn(r.createdAt));
};

export type SalesSummary = { total: number; count: number; cash: number; card: number; transfer: number; credit: number };

export function salesSummary(db: Reader, p: Period): SalesSummary {
  const sales = within(db.all('sales'), p).filter((s) => s.status === 'normal');
  const of = (type: string) => sum(sales.filter((s) => s.paymentType === type), (s) => s.total);
  return { total: sum(sales, (s) => s.total), count: sales.length, cash: of('Cash'), card: of('Card'), transfer: of('Transfer'), credit: of('Credit') };
}

export type ProfitBreakdown = {
  salesBeforeDiscount: number; discounts: number; netSales: number; costOfGoods: number; salesProfit: number;
  repairsProfit: number; servicesProfit: number; telelinkProfit: number; electricityProfit: number; sideRevenue: number;
  purchaseDiscounts: number; paymentDiscounts: number; totalRevenue: number; totalProfit: number;
};

/** totalProfit leaves out repairs and side revenue on purpose: the original shows those two apart. */
export function profitBreakdown(db: Reader, p: Period): ProfitBreakdown {
  const isIn = inside(p);
  const normal = <T extends { status: string }>(rows: T[], at: (r: T) => number) => rows.filter((r) => r.status === 'normal' && isIn(at(r)));
  const sales = normal(db.all('sales'), createdAt);
  const services = normal(db.all('serviceTransactions'), createdAt);
  const telelink = normal(db.all('telelinkOperations'), operatedAt);
  const electricity = normal(db.all('electricityRecharges'), operatedAt);

  const netSales = sum(sales, (s) => s.total);
  const discounts = sum(sales, (s) => s.discount);
  const costOfGoods = sum(sales, (s) => saleCost(db, s));
  const salesProfit = netSales - costOfGoods;
  const servicesProfit = sum(services, (s) => s.profitCents ?? 0);
  const telelinkProfit = sum(telelink, (t) => share(t.amount, TELELINK_SHARE));
  const electricityProfit = sum(electricity, (e) => share(e.amount, ELECTRICITY_SHARE));
  const purchaseDiscounts = sum(within(db.all('purchases'), p), (x) => x.discount);
  const paymentDiscounts = sum(within(db.all('purchasePayments'), p), (x) => x.discount);
  const sideRevenue = sideRevenueProfit(db, p);

  return {
    salesBeforeDiscount: netSales + discounts, discounts, netSales, costOfGoods, salesProfit,
    repairsProfit: repairsProfit(db, p), servicesProfit, telelinkProfit, electricityProfit, sideRevenue, purchaseDiscounts, paymentDiscounts,
    totalRevenue: netSales + sum(services, (s) => s.amountCents) + sum(telelink, (t) => t.amount) + sum(electricity, (e) => e.amount) + sideRevenue,
    totalProfit: salesProfit + servicesProfit + telelinkProfit + electricityProfit + purchaseDiscounts + paymentDiscounts,
  };
}

export const supplierDiscounts = (db: Reader, p: Period) => sum(within(db.all('purchases'), p), (x) => x.discount) + sum(within(db.all('purchasePayments'), p), (x) => x.discount);
export const sideRevenueProfit = (db: Reader, p: Period) => sum(sideRevenueIn(db, p), (r) => r.amount);
export const repairsProfit = (db: Reader, p: Period) => sum(within(db.all('repairs'), p).filter((r) => r.transactionStatus === 'normal'), (r) => repairProfit(db, r));

export type RepairStats = { total: number; ready: number; delivered: number; overdue: number };

export function repairStats(db: Reader, p: Period, overdueDays = 3): RepairStats {
  const repairs = within(db.all('repairs'), p);
  const limit = Date.now() - overdueDays * 86_400_000;
  return {
    total: repairs.length,
    ready: repairs.filter((r) => r.status === 'Ready').length,
    delivered: repairs.filter((r) => r.status === 'Delivered').length,
    overdue: repairs.filter((r) => r.status !== 'Delivered' && r.createdAt < limit).length,
  };
}

export type PartUsage = { productId: string; name: string; qty: number };

export function topParts(db: Reader, p: Period, limit = 10): PartUsage[] {
  const isIn = inside(p);
  const totals = new Map<string, PartUsage>();
  for (const part of db.all('repairParts')) {
    const repair = db.get('repairs', part.repairId);
    const product = db.get('products', part.productId);
    if (!repair || !product || !isIn(repair.createdAt)) continue;
    const t = totals.get(product.id);
    if (t) t.qty += part.qty;
    else totals.set(product.id, { productId: product.id, name: product.name, qty: part.qty });
  }
  return [...totals.values()].sort((a, b) => b.qty - a.qty).slice(0, limit);
}

const CLOSED = ['Delivered', 'Completed', 'Cancelled'];
export const openRepairs = (db: Reader) => db.all('repairs').filter((r) => !CLOSED.includes(r.status));
export const inMaintenance = (db: Reader) => db.all('repairs').filter((r) => r.status !== 'Delivered').length;
export const lowStock = (db: Reader, threshold: number): Product[] => db.all('products').filter((p) => p.qty <= threshold).sort((a, b) => a.qty - b.qty);
export const overdueRepairs = (db: Reader, before: number): Repair[] => oldestFirst(openRepairs(db).filter((r) => r.createdAt < before), createdAt).slice(0, 5);

/** Cost, at today's cost price, of everything that left the stock. Correcting a count by hand is not a withdrawal. */
export const withdrawnCapital = (db: Reader, p: Period) =>
  sum(within(db.all('stockMovements'), p).filter((m) => m.type === 'out' && m.reason !== MANUAL_COUNT), (m) => Math.abs(m.qtyDelta) * (db.get('products', m.productId)?.costPrice ?? 0));

export type DashboardData = { orders: number; sales: number; ordersProfit: number; repairs: number; repairsProfit: number; sideRevenue: number; totalProfit: number };

export function dashboard(db: Reader, p: Period): DashboardData {
  const s = salesSummary(db, p);
  const ordersProfit = profitBreakdown(db, p).totalProfit;
  const repairs = within(db.all('repairs'), p).filter((r) => r.transactionStatus === 'normal');
  const profit = repairsProfit(db, p);
  const sideRevenue = sideRevenueProfit(db, p);
  return { orders: s.count, sales: s.total, ordersProfit, repairs: repairs.length, repairsProfit: profit, sideRevenue, totalProfit: ordersProfit + profit + sideRevenue };
}

export type TransactionType = 'sale' | 'repair' | 'telelink' | 'electricity' | 'programTopup' | 'service' | 'farahnet' | 'wallet' | 'siderevenue';
export type Transaction = {
  id: string; type: TransactionType; createdAt: number; amount: number; profit: number; customerName: string | null; description: string | null;
  status: string; reversedAt: number | null;
};

function describeSale(db: Reader, s: Sale) {
  const names = saleLines(db, s.id).map((l) => `${l.item.qty}x ${l.product.name}`);
  const payment = `Payment: ${s.paymentType}`;
  if (!names.length) return payment;
  const more = names.length - 4;
  return `${names.slice(0, 4).join(', ')}${more > 0 ? ` +${more} more` : ''} • ${payment}`;
}

/** Everything that brought money in during the period, newest first. */
export function transactions(db: Reader, p: Period): Transaction[] {
  const isIn = inside(p);
  const pick = <T>(rows: T[], at: (r: T) => number) => newestFirst(rows.filter((r) => isIn(at(r))), at);
  const state = (r: { status: string; reversedAt: number | null }) => ({ status: r.status, reversedAt: r.reversedAt });

  return newestFirst<Transaction>(
    [
      ...pick(db.all('sales'), createdAt).map((s): Transaction => ({
        id: s.id, type: 'sale', createdAt: s.createdAt, amount: s.total, customerName: db.get('customers', s.customerId)?.name ?? null, description: describeSale(db, s), ...state(s),
        profit: sum(saleLines(db, s.id), (l) => (l.item.unitPrice - l.product.costPrice) * l.item.qty) - s.discount,
      })),
      ...pick(db.all('repairs').filter((r) => r.status === 'Ready' || r.status === 'Delivered'), createdAt).map((r): Transaction => ({
        id: r.id, type: 'repair', createdAt: r.createdAt, amount: r.finalCost, profit: repairProfit(db, r), customerName: r.customerName, description: `${r.device} - ${r.issue}`,
        status: r.transactionStatus, reversedAt: r.reversedAt,
      })),
      ...pick(db.all('telelinkOperations'), operatedAt).map((t): Transaction => ({
        id: t.id, type: 'telelink', createdAt: t.operatedAt, amount: t.amount, profit: share(t.amount, 0.02), customerName: t.customerName, description: t.notes, ...state(t),
      })),
      ...pick(db.all('electricityRecharges'), operatedAt).map((e): Transaction => ({
        id: e.id, type: 'electricity', createdAt: e.operatedAt, amount: e.amount, profit: share(e.amount, ELECTRICITY_SHARE), customerName: e.customerName,
        description: `${e.operationType} - ${e.subscriptionNumber ?? ''}`, ...state(e),
      })),
      ...pick(db.all('programTopups'), operatedAt).map((t): Transaction => ({
        id: t.id, type: 'programTopup', createdAt: t.operatedAt, amount: t.amount, profit: share(t.amount, 0.02), customerName: null, description: `${t.programType} - ${t.notes ?? ''}`, ...state(t),
      })),
      ...pick(db.all('serviceTransactions'), createdAt).map((s): Transaction => ({
        id: s.id, type: 'service', createdAt: s.createdAt, amount: s.amountCents, profit: s.profitCents ?? 0, customerName: s.customerName, ...state(s),
        description: [s.category, s.serviceType, (s.provider === 'other' && s.providerLabel?.trim()) || s.provider, s.notes?.trim() ?? ''].filter((x) => x.trim()).join(' • '),
      })),
      ...pick(db.all('farahnetPayments'), createdAt).map((f): Transaction => ({
        id: f.id, type: 'farahnet', createdAt: f.createdAt, amount: f.amountPaid, profit: f.profitAmount, customerName: f.customerName, description: f.notes, ...state(f),
      })),
      ...pick(db.all('walletOperations'), operatedAt).map((w): Transaction => ({
        id: w.id, type: 'wallet', createdAt: w.operatedAt, amount: w.amount, profit: share(w.amount, 0.02), customerName: w.customerName, description: w.notes?.trim() || 'Cash drawer operation', ...state(w),
      })),
      ...pick(db.all('sideRevenue'), operatedAt).map((r): Transaction => ({
        id: r.id, type: 'siderevenue', createdAt: r.operatedAt, amount: r.amount, profit: r.amount, customerName: r.customerName, description: `${r.category} - ${r.description}`, ...state(r),
      })),
    ],
    createdAt,
  );
}

/** Profit of everything in the transactions list, plus what suppliers took off. This one includes repairs and side revenue. */
export const allProfits = (db: Reader, p: Period) => sum(transactions(db, p).filter((t) => t.status === 'normal'), (t) => t.profit) + supplierDiscounts(db, p);

export type OperationGroup = 'telelink' | 'platform' | 'farahnet' | 'fawry' | 'sales';
const providerNames: Record<string, string> = { 'تيلي لينك': 'telelink', 'tele link': 'telelink', 'المنصه': 'platform', 'المنصة': 'platform', 'فرح نت': 'farahnet' };

/** A service names its provider only inside its description, between bullets in new records and dashes in old ones. */
function mentions(description: string | null, provider: string) {
  const text = description ?? '';
  const parts = text.split(text.includes('•') ? '•' : ' - ').map((s) => s.trim().toLowerCase());
  return parts.some((s) => (providerNames[s] ?? s) === provider) || text.toLowerCase().includes(provider);
}

/** The day's operations of one provider, or the plain sales. */
export function operationsOf(db: Reader, p: Period, group: OperationGroup): Transaction[] {
  return transactions(db, p).filter((t) => {
    if (t.status !== 'normal') return false;
    if (group === 'sales') return t.type === 'sale';
    return t.type === group || ((t.type === 'service' || t.type === 'siderevenue') && mentions(t.description, group));
  });
}
