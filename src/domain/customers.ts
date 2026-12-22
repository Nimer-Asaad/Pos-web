import { uuid } from '@/core/uuid';
import type { Customer } from '@/data/schema';
import type { Reader, Tx } from '@/data/store';
import { byText, contains, createdAt, newestFirst, sum } from './util';

export function upsertCustomer(tx: Tx, a: { id?: string; name: string; phone?: string | null }): string {
  const id = a.id ?? uuid();
  if (tx.get('customers', id)) tx.update('customers', id, { name: a.name, phone: a.phone ?? null });
  else tx.insert('customers', { id, name: a.name, phone: a.phone ?? null, createdAt: Date.now() });
  return id;
}

export function searchCustomers(db: Reader, query: string): Customer[] {
  const q = query.trim();
  return q ? db.all('customers').filter((c) => contains(c.name, q) || contains(c.phone, q)) : db.all('customers');
}

export const customersByName = (db: Reader, query: string) => [...searchCustomers(db, query)].sort((a, b) => byText(a.name, b.name));

/** direction 'receive' lowers what the customer owes, anything else raises it. */
export function recordPayment(tx: Tx, a: { customerId: string; amount: number; direction: string; note?: string | null }) {
  if (a.amount <= 0) throw new Error('Amount must be positive');
  const customer = tx.get('customers', a.customerId);
  if (!customer) throw new Error(`Customer not found: ${a.customerId}`);
  tx.update('customers', customer.id, { balance: customer.balance + (a.direction === 'receive' ? -a.amount : a.amount) });
  tx.insert('payments', { id: uuid(), customerId: customer.id, amount: a.amount, direction: a.direction, note: a.note, createdAt: Date.now() });
}

export type CustomerStats = { totalPurchases: number; salesCount: number; lastPurchase: number | null };

export function customerStats(db: Reader, id: string): CustomerStats {
  const sales = db.where('sales', 'customerId', id);
  return { totalPurchases: sum(sales, (s) => s.total), salesCount: sales.length, lastPurchase: sales.length ? Math.max(...sales.map(createdAt)) : null };
}

export type HistoryEntry = { id: string; createdAt: number; type: 'sale' | 'return'; amount: number; paymentType: string; saleId: string | null };

/** The last 50 sales and the returns among the last 50 payments. */
export function customerHistory(db: Reader, id: string): HistoryEntry[] {
  const sales = newestFirst(db.where('sales', 'customerId', id), createdAt).slice(0, 50);
  const payments = newestFirst(db.where('payments', 'customerId', id), createdAt).slice(0, 50);
  const history: HistoryEntry[] = sales.map((s) => ({ id: s.id, createdAt: s.createdAt, type: 'sale', amount: s.total, paymentType: s.paymentType, saleId: s.id }));
  for (const p of payments) {
    if (p.direction !== 'pay' || !p.note?.startsWith('Return:')) continue;
    history.push({ id: p.id, createdAt: p.createdAt, type: 'return', amount: p.amount, paymentType: 'Return', saleId: p.note.slice('Return:'.length).trim() || null });
  }
  return newestFirst(history, createdAt);
}
