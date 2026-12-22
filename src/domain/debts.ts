import { uuid } from '@/core/uuid';
import type { Debt, NewRow } from '@/data/schema';
import type { Reader, Tx } from '@/data/store';
import { byText, createdAt, oldestFirst } from './util';

export function addDebt(tx: Tx, d: Omit<NewRow<'debts'>, 'id'>) {
  if (d.amount > 0) tx.insert('debts', { id: uuid(), ...d });
}

export const debtsOf = (db: Reader, sourceType: string, sourceId: string) => db.where('debts', 'sourceId', sourceId).filter((d) => d.sourceType === sourceType);

export type DebtGroup = { key: string; customerId: string | null; name: string; phone: string | null; debts: Debt[]; total: number };

/** Open debts by customer; unregistered customers are grouped by name. */
export function openDebtGroups(db: Reader): DebtGroup[] {
  const open = db.where('debts', 'isSettled', false).slice().sort((a, b) => byText(a.customerName, b.customerName) || a.createdAt - b.createdAt);
  const groups = new Map<string, DebtGroup>();
  for (const d of open) {
    const customerId = d.customerId?.trim() || null;
    const key = customerId ?? `name:${d.customerName.trim().toLowerCase()}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { key, customerId, name: d.customerName, phone: d.customerPhone, debts: [], total: 0 }));
    g.debts.push(d);
    g.total += d.amount;
  }
  return [...groups.values()];
}

/** What each registered customer still owes. */
export const openDebtByCustomer = (db: Reader) => new Map(openDebtGroups(db).map((g) => [g.customerId, g.total]));

/** Pays the oldest debts first. Returns what is left of the payment. */
export function payDebts(tx: Tx, a: { customerId?: string | null; customerName?: string | null; amount: number; note?: string | null }): number {
  const now = Date.now();
  const id = a.customerId?.trim();
  const name = a.customerName?.trim();
  const open = tx.where('debts', 'isSettled', false).filter((d) => (id ? d.customerId === id : !d.customerId && (!name || d.customerName === name)));
  let left = a.amount;
  for (const d of oldestFirst(open, createdAt)) {
    if (left <= 0) break;
    if (d.amount <= left) {
      left -= d.amount;
      tx.update('debts', d.id, { amount: 0, isSettled: true, settledAt: now });
    } else {
      tx.update('debts', d.id, { amount: d.amount - left });
      left = 0;
    }
  }
  tx.insert('payments', { id: uuid(), customerId: a.customerId ?? '', amount: a.amount, direction: 'in', note: a.note, createdAt: now });
  return left;
}
