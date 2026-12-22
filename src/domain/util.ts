import type { Product } from '@/data/schema';
import type { Tx } from '@/data/store';
import { uuid } from '@/core/uuid';

export const sum = <T>(rows: readonly T[], of: (row: T) => number) => rows.reduce((n, r) => n + of(r), 0);
export const newestFirst = <T>(rows: readonly T[], at: (row: T) => number) => [...rows].sort((a, b) => at(b) - at(a));
export const oldestFirst = <T>(rows: readonly T[], at: (row: T) => number) => [...rows].sort((a, b) => at(a) - at(b));
export const createdAt = (r: { createdAt: number }) => r.createdAt;
export const operatedAt = (r: { operatedAt: number }) => r.operatedAt;

/** Text match the way the original's SQL LIKE does it: anywhere, ignoring case. */
export const contains = (text: string | null | undefined, query: string) => !!text && text.toLowerCase().includes(query.toLowerCase());

export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** Text order as SQLite sorts it, by code point. */
export const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export type Period = { from: number; to: number };
export const inside = (p: Period) => (t: number) => t >= p.from && t <= p.to;

/** Changes a product's quantity and writes the matching stock movement. */
export function moveStock(tx: Tx, product: Product, delta: number, reason: string, refId: string | null, now: number, patch: Partial<Product> = {}) {
  tx.update('products', product.id, { ...patch, qty: product.qty + delta });
  tx.insert('stockMovements', { id: uuid(), productId: product.id, type: delta > 0 ? 'in' : 'out', qtyDelta: delta, reason, refId, createdAt: now });
}
