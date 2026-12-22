import { endOfDay, startOfDay } from '@/core/dates';
import { roundHalfAway } from '@/core/money';
import { uuid } from '@/core/uuid';
import type { NewRow, ServiceTransaction } from '@/data/schema';
import type { Reader, Tx } from '@/data/store';
import { addDebt } from './debts';
import { createdAt, inside, newestFirst, operatedAt, type Period } from './util';

const FIXED = new Set(['electricity', 'mada']);
/** Electricity and Mada always earn 0.5%, whatever was typed. */
const serviceProfit = (provider: string, amount: number, profit: number | null | undefined) => (FIXED.has(provider) ? roundHalfAway(amount * 0.005) : (profit ?? 0));

export type NewService = { category: string; provider: string; providerLabel?: string | null; customerName?: string | null; amount: number; profit?: number | null; notes?: string | null; saleId?: string | null; paid?: number };

/** The customer named on a service is found or added, and owes what was not paid. */
export function addService(tx: Tx, a: NewService): string {
  const id = uuid();
  const now = Date.now();
  const name = a.customerName?.trim();
  tx.insert('serviceTransactions', {
    id, category: a.category, provider: a.provider, providerLabel: a.providerLabel, customerName: name ?? null, amountCents: a.amount,
    profitCents: serviceProfit(a.provider, a.amount, a.profit), createdAt: now, notes: a.notes, saleId: a.saleId,
  });
  if (name) {
    const customer = tx.where('customers', 'name', name)[0] ?? tx.insert('customers', { id: uuid(), name, createdAt: now });
    addDebt(tx, { customerId: customer.id, customerName: name, customerPhone: customer.phone, sourceType: 'service', sourceId: id, amount: a.amount - (a.paid ?? 0), note: a.notes, createdAt: now });
  }
  return id;
}

function normalize(t: ServiceTransaction): ServiceTransaction {
  const profit = serviceProfit(t.provider, t.amountCents, t.profitCents);
  if (profit === t.profitCents) return t;
  return { ...t, profitCents: profit, finalProfitCents: profit, profitBaseCents: profit, profitPercent: t.amountCents > 0 ? (profit / t.amountCents) * 100 : 0 };
}

export const today = (): Period => {
  const now = new Date();
  return { from: startOfDay(now).getTime(), to: endOfDay(now).getTime() };
};

export function todayServices(db: Reader, limit = Infinity) {
  const isIn = inside(today());
  return newestFirst(db.all('serviceTransactions').filter((t) => isIn(t.createdAt)), createdAt).slice(0, limit).map(normalize);
}

export const todayDrawerEvents = (db: Reader) => {
  const isIn = inside(today());
  return newestFirst(db.all('cashDrawerEvents').filter((e) => isIn(e.createdAt)), createdAt);
};

export const openDrawer = (tx: Tx, notes?: string | null) => void tx.insert('cashDrawerEvents', { id: uuid(), eventType: 'opened', createdAt: Date.now(), notes });

export function addSideRevenue(tx: Tx, a: Pick<NewRow<'sideRevenue'>, 'category' | 'description' | 'amount' | 'customerName' | 'notes'>) {
  const now = Date.now();
  tx.insert('sideRevenue', { ...a, id: uuid(), operatedAt: now, createdAt: now });
}

export const sideRevenueIn = (db: Reader, p: Period) => {
  const isIn = inside(p);
  return newestFirst(db.all('sideRevenue').filter((r) => r.status === 'normal' && isIn(r.operatedAt)), operatedAt);
};

// Daily count of the service balances. `date` is local midnight.
export const dailyInventory = (db: Reader, day: Date) => db.where('serviceDailyInventory', 'date', startOfDay(day).getTime());

export function saveDailyInventory(tx: Tx, a: { day: Date; provider: string; opening?: number; closing?: number; notes?: string }) {
  const date = startOfDay(a.day).getTime();
  const id = `${date}_${a.provider}`;
  if (!tx.get('serviceDailyInventory', id)) {
    tx.insert('serviceDailyInventory', { id, date, provider: a.provider, openingBalanceCents: a.opening, closingBalanceCents: a.closing, notes: a.notes, createdAt: Date.now() });
    return;
  }
  tx.update('serviceDailyInventory', id, {
    ...(a.opening !== undefined && { openingBalanceCents: a.opening }),
    ...(a.closing !== undefined && { closingBalanceCents: a.closing }),
    ...(a.notes !== undefined && { notes: a.notes }),
  });
}

export function servicesOn(db: Reader, day: Date) {
  const isIn = inside({ from: startOfDay(day).getTime(), to: endOfDay(day).getTime() });
  return newestFirst(db.all('serviceTransactions').filter((t) => t.status === 'normal' && isIn(t.createdAt)), createdAt);
}

export const inventoryProviders = { telelink: ['تيليلينك', 'Telelink'], palpay: ['بال باي', 'PalPay'], platform: ['المنصة', 'Platform'], fawry: ['فوري', 'Fawry'], farahnet: ['فرح نت', 'FarahNet'] } as const;

/** What each provider's balance sold and earned that day. Everything in the PalPay category comes out of the PalPay balance. */
export function serviceTotals(db: Reader, day: Date): Map<string, { sales: number; profit: number }> {
  const out = new Map<string, { sales: number; profit: number }>();
  for (const t of servicesOn(db, day)) {
    const key = t.category === 'palpay' ? 'palpay' : t.provider;
    const { sales, profit } = out.get(key) ?? { sales: 0, profit: 0 };
    out.set(key, { sales: sales + t.amountCents, profit: profit + (t.profitCents ?? 0) });
  }
  return out;
}

// Provider operations
type Operation = { customerName: string; amount: number; operatedAt: number; notes?: string | null };
const stamp = () => ({ id: uuid(), createdAt: Date.now() });

export const addElectricity = (tx: Tx, a: Operation & { subscriptionNumber: string | null; operationType: string }) => void tx.insert('electricityRecharges', { ...a, ...stamp() });
export const addWallet = (tx: Tx, a: Operation) => void tx.insert('walletOperations', { ...a, ...stamp() });
/** The kind of operation is kept in front of the notes, as in the original. */
export const addTelelink = (tx: Tx, { operationType, notes, ...a }: Operation & { operationType: string }) => void tx.insert('telelinkOperations', { ...a, ...stamp(), notes: notes ? `${operationType}|${notes}` : operationType });
export const addFarahnet = (tx: Tx, { amount, ...a }: Operation) => void tx.insert('farahnetPayments', { ...a, ...stamp(), amountPaid: amount, profitAmount: Math.trunc((amount * 2) / 100) });

// Telelink profit
export type TelelinkCategory = 'bills' | 'balance' | 'bundles' | 'roaming' | 'games';
export const telelinkCategories: Record<TelelinkCategory, { ar: string; en: string; percent: number }> = {
  bills: { ar: 'فواتير', en: 'Bills', percent: 1.5 },
  balance: { ar: 'رصيد', en: 'Balance', percent: 3.0 },
  bundles: { ar: 'حزم', en: 'Bundles', percent: 3.26 },
  roaming: { ar: 'تجوال', en: 'Roaming', percent: 4.39 },
  games: { ar: 'ألعاب', en: 'Games', percent: 6.06 },
};

export type TelelinkProfit = { percent: number; base: number; bonus: number; final: number; shownPercent: number; cost: number; low: boolean };

/** A share of the amount by category; games earn one shekel more. */
export function telelinkProfit(amount: number, category: TelelinkCategory): TelelinkProfit {
  if (amount <= 0) return { percent: 0, base: 0, bonus: 0, final: 0, shownPercent: 0, cost: 0, low: true };
  const { percent } = telelinkCategories[category];
  const base = roundHalfAway((amount * percent) / 100);
  const bonus = category === 'games' ? 100 : 0;
  const final = base + bonus;
  return { percent, base, bonus, final, shownPercent: (final / amount) * 100, cost: amount - base, low: final < 100 };
}

// The other providers: what the shop is assumed to pay out of each amount.
const COST: Record<string, number> = { bills: 0.985, balance: 0.97, electricity: 0.995, mada: 0.995, internet: 0.98, bundle: 0.9674, roaming: 0.9561 };
export type PlatformType = 'balance' | 'bundle' | 'roaming';

export function serviceTypeOf(category: string, provider: string, platform: PlatformType): string {
  if (provider === 'electricity' || provider === 'mada') return provider;
  if (provider === 'platform') return platform;
  if (provider === 'farahnet') return 'internet';
  if (provider === 'fawry') return 'bills';
  return category === 'palpay' ? 'balance' : 'bills';
}

export type ServiceMargin = { profit: number; percent: number; loss: boolean; low: boolean; warning: string };

export function serviceMargin(amount: number, serviceType: string): ServiceMargin | null {
  if (amount <= 0) return null;
  const profit = amount - roundHalfAway(amount * (COST[serviceType] ?? 0));
  const loss = profit < 0;
  const low = profit > 0 && profit < 100;
  return { profit, percent: (profit / amount) * 100, loss, low, warning: loss ? 'Loss transaction - cost exceeds revenue' : low ? 'Profit is very low (less than 1 ILS)' : '' };
}
