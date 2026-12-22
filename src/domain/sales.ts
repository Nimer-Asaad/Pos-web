import { fmtDate } from '@/core/dates';
import { formatMoney, roundHalfAway } from '@/core/money';
import { uuid } from '@/core/uuid';
import type { Customer, Product, Sale, SaleItem } from '@/data/schema';
import type { Reader, Tx } from '@/data/store';
import { addDebt } from './debts';
import { byText, createdAt, moveStock, newestFirst, sum } from './util';

export type CheckoutItem = { productId: string; qty: number; unitPrice: number };

export function checkoutSale(
  tx: Tx,
  a: { items: CheckoutItem[]; customerId?: string | null; discount: number; paid: number; paymentType: string },
): string {
  if (!a.items.length) throw new Error('Cart is empty');
  const now = Date.now();
  const total = sum(a.items, (i) => i.qty * i.unitPrice) - a.discount;
  const saleId = uuid();
  const names: string[] = [];

  tx.insert('sales', { id: saleId, customerId: a.customerId, total, discount: a.discount, paid: a.paid, paymentType: a.paymentType, createdAt: now });
  for (const item of a.items) {
    const product = tx.get('products', item.productId);
    if (!product) throw new Error(`Product not found: ${item.productId}`);
    names.push(`${product.name} x${item.qty}`);
    tx.insert('saleItems', { id: uuid(), saleId, productId: item.productId, qty: item.qty, unitPrice: item.unitPrice, lineTotal: item.qty * item.unitPrice });
    moveStock(tx, product, -item.qty, 'sale', saleId, now);
  }

  const customer = tx.get('customers', a.customerId);
  const owed = total - a.paid;
  if (customer && owed !== 0) {
    tx.update('customers', customer.id, { balance: customer.balance + owed });
    if (owed > 0) addDebt(tx, { customerId: customer.id, customerName: customer.name, customerPhone: customer.phone, sourceType: 'sale', sourceId: saleId, amount: owed, note: names.join(', '), createdAt: now });
  }
  return saleId;
}

export type SaleLine = { item: SaleItem; product: Product };

/** Lines whose product was deleted are left out, as in the original. */
export function saleLines(db: Reader, saleId: string): SaleLine[] {
  return db.where('saleItems', 'saleId', saleId).flatMap((item) => {
    const product = db.get('products', item.productId);
    return product ? [{ item, product }] : [];
  });
}

export type SaleWithCustomer = { sale: Sale; customer?: Customer };

export const recentSales = (db: Reader, limit: number): SaleWithCustomer[] =>
  newestFirst(db.all('sales'), createdAt).slice(0, limit).map((sale) => ({ sale, customer: db.get('customers', sale.customerId) }));

/**
 * Puts the returned pieces back in stock and refunds the customer.
 * Only a return of every piece in one go removes the sale; a partial one leaves the sale as it was.
 */
export function returnSale(tx: Tx, saleId: string, items: { saleItemId: string; qty: number }[]): number {
  if (!items.length) return 0;
  const sale = tx.get('sales', saleId);
  if (!sale) throw new Error('Sale not found');
  const now = Date.now();
  const lines = [...tx.where('saleItems', 'saleId', saleId)];
  const returned = new Map<string, number>();
  let refund = 0;

  for (const { saleItemId, qty } of items) {
    if (qty <= 0) continue;
    const line = tx.get('saleItems', saleItemId);
    if (!line || line.saleId !== saleId) throw new Error('Sale item not found');
    if (qty > line.qty) throw new Error('Return qty exceeds sold qty');
    returned.set(line.id, (returned.get(line.id) ?? 0) + qty);
    refund += line.unitPrice * qty;
    const product = tx.get('products', line.productId);
    if (product) moveStock(tx, product, qty, 'sale_return', saleId, now);
  }

  const customer = tx.get('customers', sale.customerId);
  if (refund > 0 && customer) {
    tx.update('customers', customer.id, { balance: customer.balance - refund });
    tx.insert('payments', { id: uuid(), customerId: customer.id, amount: refund, direction: 'pay', note: `Return:${sale.id}`, createdAt: now });
  }

  if (lines.every((l) => (returned.get(l.id) ?? 0) >= l.qty)) {
    for (const l of lines) tx.remove('saleItems', l.id);
    tx.remove('sales', saleId);
    for (const d of tx.where('debts', 'sourceId', saleId)) if (d.sourceType === 'sale') tx.remove('debts', d.id);
  }
  return refund;
}

export type PricedLine = { name: string; sellPrice: number; costPrice: number; qty: number };

/** The first line that the discount, shared out by value, would push below cost. */
export function belowCost(lines: PricedLine[], discount: number): { name: string; cost: number; net: number; gap: number } | null {
  const subtotal = sum(lines, (l) => l.sellPrice * l.qty);
  if (subtotal <= 0) return null;
  for (const l of lines) {
    const gross = l.sellPrice * l.qty;
    const net = Math.trunc((gross - roundHalfAway((discount * gross) / subtotal)) / l.qty);
    if (net < l.costPrice) return { name: l.name, cost: l.costPrice, net, gap: l.costPrice - net };
  }
  return null;
}

export function discountProblem(lines: PricedLine[], discount: number): string | null {
  const subtotal = sum(lines, (l) => l.sellPrice * l.qty);
  if (subtotal <= 0) return null;
  if (discount > subtotal) return 'Discount cannot exceed subtotal.';
  const bad = belowCost(lines, discount);
  if (!bad) return null;
  return [
    'Discount rejected because discounted unit price is below cost.',
    `Product: ${bad.name}`,
    `Cost price: ${formatMoney(bad.cost)}`,
    `Discounted price: ${formatMoney(bad.net)}`,
    `Difference: ${formatMoney(bad.gap)}`,
  ].join('\n');
}

export const changeDue = (paymentType: string, total: number, paid: number) => (paymentType === 'Credit' || paid < total ? 0 : paid - total);

/** 20261222-001, counted per day among the given sales. */
export function invoiceNumbers(sales: Sale[]): Map<string, string> {
  const perDay = new Map<string, number>();
  return new Map([...sales].sort((a, b) => a.createdAt - b.createdAt || byText(a.id, b.id)).map((s) => {
    const day = fmtDate(new Date(s.createdAt)).replaceAll('-', '');
    const n = (perDay.get(day) ?? 0) + 1;
    perDay.set(day, n);
    return [s.id, `${day}-${n.toString().padStart(3, '0')}`];
  }));
}
