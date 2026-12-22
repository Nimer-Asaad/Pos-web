import { fmtDate } from '@/core/dates';
import { formatMoney, roundHalfAway } from '@/core/money';
import { uuid } from '@/core/uuid';
import type { Customer, Product, Sale, SaleItem } from '@/data/schema';
import type { Reader, Tx } from '@/data/store';
import { addDebt, debtsOf } from './debts';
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

export type ReturnItem = { saleItemId: string; qty: number };
/** What a return is worth after its share of the discount, and how much of that comes off the invoice's debt instead of going back as cash. */
export type ReturnValue = { discount: number; refund: number; offDebt: number; cash: number };

export function returnValue(db: Reader, sale: Sale, items: ReturnItem[]): ReturnValue {
  const gross = sum(items, (i) => (db.get('saleItems', i.saleItemId)?.unitPrice ?? 0) * i.qty);
  const before = sale.total + sale.discount;
  const discount = before > 0 ? roundHalfAway((sale.discount * gross) / before) : 0;
  const refund = gross - discount;
  const offDebt = Math.min(refund, sum(debtsOf(db, 'sale', sale.id), (d) => d.amount));
  return { discount, refund, offDebt, cash: refund - offDebt };
}

/** Puts the returned pieces back in stock and takes them off the invoice. An invoice with nothing left on it goes. */
export function returnSale(tx: Tx, saleId: string, items: ReturnItem[]): ReturnValue {
  const sale = tx.get('sales', saleId);
  if (!sale) throw new Error('Sale not found');
  if (sale.status === 'reversed') throw new Error('Sale was cancelled');
  const now = Date.now();
  const back = items.filter((i) => i.qty > 0);
  const value = returnValue(tx, sale, back);

  for (const { saleItemId, qty } of back) {
    const line = tx.get('saleItems', saleItemId);
    if (!line || line.saleId !== saleId) throw new Error('Sale item not found');
    if (qty > line.qty) throw new Error('Return qty exceeds sold qty');
    if (qty === line.qty) tx.remove('saleItems', line.id);
    else tx.update('saleItems', line.id, { qty: line.qty - qty, lineTotal: line.lineTotal - qty * line.unitPrice });
    const product = tx.get('products', line.productId);
    if (product) moveStock(tx, product, qty, 'sale_return', saleId, now);
  }

  const customer = tx.get('customers', sale.customerId);
  if (value.refund > 0 && customer) {
    tx.update('customers', customer.id, { balance: customer.balance - value.refund });
    tx.insert('payments', { id: uuid(), customerId: customer.id, amount: value.refund, direction: 'pay', note: `Return:${sale.id}`, createdAt: now });
  }

  const debts = debtsOf(tx, 'sale', saleId);
  if (!tx.where('saleItems', 'saleId', saleId).length) {
    for (const d of debts) tx.remove('debts', d.id);
    tx.remove('sales', saleId);
    return value;
  }
  let left = value.offDebt;
  for (const d of debts) {
    const off = Math.min(left, d.amount);
    left -= off;
    if (off > 0) tx.update('debts', d.id, { amount: d.amount - off, ...(off === d.amount && { isSettled: true, settledAt: now }) });
  }
  // A debt paid later is not in "paid", so what goes back can be more than it.
  tx.update('sales', saleId, { total: sale.total - value.refund, discount: sale.discount - value.discount, paid: Math.max(0, sale.paid - value.cash) });
  return value;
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

type Translate = (ar: string, en: string) => string;

export function discountProblem(lines: PricedLine[], discount: number, tr: Translate = (_, en) => en): string | null {
  const subtotal = sum(lines, (l) => l.sellPrice * l.qty);
  if (subtotal <= 0) return null;
  if (discount > subtotal) return tr('الخصم أكبر من المجموع.', 'Discount cannot exceed subtotal.');
  const bad = belowCost(lines, discount);
  if (!bad) return null;
  return [
    tr('الخصم مرفوض لأن سعر القطعة بعده أقل من التكلفة.', 'Discount rejected because discounted unit price is below cost.'),
    `${tr('المنتج', 'Product')}: ${bad.name}`,
    `${tr('سعر التكلفة', 'Cost price')}: ${formatMoney(bad.cost)}`,
    `${tr('السعر بعد الخصم', 'Discounted price')}: ${formatMoney(bad.net)}`,
    `${tr('الفرق', 'Difference')}: ${formatMoney(bad.gap)}`,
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
