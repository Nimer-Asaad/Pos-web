import { uuid } from '@/core/uuid';
import type { Product, Purchase, PurchaseItem, PurchasePayment, Supplier } from '@/data/schema';
import type { Reader, Tx } from '@/data/store';
import { addDays, fmtDate, startOfDay } from '@/core/dates';
import { byText, clamp, contains, createdAt, moveStock, newestFirst, oldestFirst, sum } from './util';

export function saveSupplier(tx: Tx, a: { id?: string; name: string; phone: string | null; address: string | null }) {
  const { id, ...fields } = a;
  if (id) tx.update('suppliers', id, fields);
  else tx.insert('suppliers', { ...fields, id: uuid(), createdAt: Date.now() });
}

/** Deletes the supplier with its purchases and requests. Payments and returns stay, as in the original. */
export function deleteSupplier(tx: Tx, id: string) {
  for (const r of tx.where('supplierRequestedProducts', 'supplierId', id)) tx.remove('supplierRequestedProducts', r.id);
  for (const p of tx.where('purchases', 'supplierId', id)) {
    for (const i of tx.where('purchaseItems', 'purchaseId', p.id)) tx.remove('purchaseItems', i.id);
    tx.remove('purchases', p.id);
  }
  tx.remove('suppliers', id);
}

export function listSuppliers(db: Reader, query = '', limit = Infinity): Supplier[] {
  if (!query) return newestFirst(db.all('suppliers'), createdAt).slice(0, limit);
  return db.all('suppliers').filter((s) => contains(s.name, query) || contains(s.phone, query)).sort((a, b) => byText(a.name, b.name));
}

export type PurchaseInput = { productId: string; qty: number; unitCost: number; lineTotal: number };

/** Adds the goods to stock and makes the price paid the product's new cost. */
export function createPurchase(tx: Tx, a: { supplierId: string | null; invoiceNumber: string | null; items: PurchaseInput[]; paid: number; discount: number; createdAt?: number }): string {
  const now = a.createdAt ?? Date.now();
  const id = uuid();
  tx.insert('purchases', { id, supplierId: a.supplierId, invoiceNumber: a.invoiceNumber, total: sum(a.items, (i) => i.lineTotal), paid: a.paid, discount: a.discount, createdAt: now });
  for (const i of a.items) {
    tx.insert('purchaseItems', { id: uuid(), purchaseId: id, productId: i.productId, qty: i.qty, unitCost: i.unitCost, lineTotal: i.lineTotal });
    const product = tx.get('products', i.productId);
    if (product) tx.update('products', product.id, { qty: product.qty + i.qty, costPrice: i.unitCost });
    tx.insert('stockMovements', { id: uuid(), productId: i.productId, type: 'in', qtyDelta: i.qty, reason: 'purchase', refId: id, createdAt: now });
  }
  return id;
}

/** purchaseId null is a payment on the supplier's account as a whole. */
export function paySupplier(tx: Tx, a: { purchaseId: string | null; supplierId: string; amount: number; discount: number; description?: string | null; paymentDate?: number }): string {
  const id = uuid();
  const now = Date.now();
  tx.insert('purchasePayments', { ...a, id, paymentDate: a.paymentDate ?? now, createdAt: now });
  const purchase = tx.get('purchases', a.purchaseId);
  if (purchase) tx.update('purchases', purchase.id, { paid: purchase.paid + a.amount });
  return id;
}

export function cancelSupplierPayment(tx: Tx, paymentId: string): boolean {
  const payment = tx.get('purchasePayments', paymentId);
  if (!payment) return false;
  const purchase = tx.get('purchases', payment.purchaseId);
  if (purchase) tx.update('purchases', purchase.id, { paid: clamp(purchase.paid - payment.amount, 0, purchase.total) });
  tx.remove('purchasePayments', paymentId);
  return true;
}

/** For a payment that was typed in the discount box by mistake. */
export function moveDiscountToPaid(tx: Tx, purchaseId: string) {
  const p = tx.get('purchases', purchaseId);
  if (!p) throw new Error(`Purchase not found: ${purchaseId}`);
  if (p.discount > 0) tx.update('purchases', p.id, { paid: clamp(p.paid + p.discount, 0, p.total), discount: 0 });
}

/** Pieces already sent back, by purchase line. */
export function returnedQty(db: Reader, purchaseId: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of db.where('purchaseReturnItems', 'purchaseId', purchaseId)) out.set(r.purchaseItemId, (out.get(r.purchaseItemId) ?? 0) + r.qty);
  return out;
}

const returnedTotal = (db: Reader, purchaseId: string) => sum(db.where('purchaseReturnItems', 'purchaseId', purchaseId), (r) => r.lineTotal);

export function returnPurchase(tx: Tx, a: { purchaseId: string; supplierId: string; items: { purchaseItemId: string; qty: number }[]; note?: string | null }): string {
  if (!a.items.length) throw new Error('Purchase return must have at least one item');
  const purchase = tx.get('purchases', a.purchaseId);
  if (!purchase) throw new Error(`Purchase not found: ${a.purchaseId}`);
  if (purchase.supplierId !== a.supplierId) throw new Error('Supplier mismatch for purchase return');
  const already = returnedQty(tx, a.purchaseId);

  const wanted = new Map<string, number>();
  for (const i of a.items) {
    if (i.qty <= 0) throw new Error('Return quantity must be greater than zero');
    wanted.set(i.purchaseItemId, (wanted.get(i.purchaseItemId) ?? 0) + i.qty);
  }
  const now = Date.now();
  const returnId = uuid();
  let total = 0;
  for (const [itemId, qty] of wanted) {
    const line = tx.get('purchaseItems', itemId);
    if (!line || line.purchaseId !== a.purchaseId) throw new Error(`Purchase item not found: ${itemId}`);
    if (qty > line.qty - (already.get(itemId) ?? 0)) throw new Error(`Return quantity exceeds available quantity for item ${itemId}`);
    const product = tx.get('products', line.productId);
    if (!product) throw new Error(`Product not found: ${line.productId}`);
    if (product.qty < qty) throw new Error(`Insufficient stock for return on product ${product.name}`);
    const lineTotal = line.unitCost * qty;
    total += lineTotal;
    moveStock(tx, product, -qty, 'purchase_return', returnId, now);
    tx.insert('purchaseReturnItems', { id: uuid(), purchaseReturnId: returnId, purchaseId: a.purchaseId, purchaseItemId: itemId, productId: line.productId, qty, unitCost: line.unitCost, lineTotal, createdAt: now });
  }
  tx.insert('purchaseReturns', { id: returnId, purchaseId: a.purchaseId, supplierId: a.supplierId, total, note: a.note?.trim() ?? '', createdAt: now });
  return returnId;
}

export type PurchaseLine = { item: PurchaseItem; product: Product };
export type PurchaseDetails = { purchase: Purchase; supplier?: Supplier; lines: PurchaseLine[]; returned: Map<string, number>; returnedTotal: number; discount: number; balance: number };


export function purchaseDetails(db: Reader, id: string): PurchaseDetails | null {
  const purchase = db.get('purchases', id);
  if (!purchase) return null;
  const lines = db.where('purchaseItems', 'purchaseId', id).flatMap((item) => {
    const product = db.get('products', item.productId);
    return product ? [{ item, product }] : [];
  });
  const back = returnedTotal(db, id);
  const discount = purchase.discount + sum(db.where('purchasePayments', 'purchaseId', id), (x) => x.discount);
  return {
    purchase, supplier: db.get('suppliers', purchase.supplierId), lines, returned: returnedQty(db, id),
    returnedTotal: back, discount, balance: purchase.total - back - discount - purchase.paid,
  };
}

export const purchasesOf = (db: Reader, supplierId: string) => newestFirst(db.where('purchases', 'supplierId', supplierId), createdAt).map((p) => purchaseDetails(db, p.id)!);

export type SupplierSummary = { supplier: Supplier; totalPurchased: number; totalPaid: number; balance: number; totalItems: number; totalInvoices: number };

/** Discounts, on the invoice or on a payment, lower what is owed just like cash. */
export function supplierSummary(db: Reader, supplierId: string): SupplierSummary | null {
  const supplier = db.get('suppliers', supplierId);
  if (!supplier) return null;
  const purchases = db.where('purchases', 'supplierId', supplierId);
  const totalPurchased = sum(purchases, (p) => p.total - returnedTotal(db, p.id));
  const totalPaid = sum(purchases, (p) => p.paid + p.discount) + sum(db.where('purchasePayments', 'supplierId', supplierId), (p) => (p.purchaseId === null ? p.amount : 0) + p.discount);
  return { supplier, totalPurchased, totalPaid, balance: totalPurchased - totalPaid, totalItems: sum(purchases, (p) => db.where('purchaseItems', 'purchaseId', p.id).length), totalInvoices: purchases.length };
}

export type LedgerEntry = {
  id: string; type: 'purchase' | 'payment'; supplierId: string | null; supplierName: string | null; invoiceNumber: string | null;
  total: number; paid: number; description: string | null; createdAt: number;
};

function ledger(db: Reader, purchases: Purchase[], payments: PurchasePayment[]): LedgerEntry[] {
  const name = (id: string | null) => db.get('suppliers', id)?.name ?? null;
  return newestFirst<LedgerEntry>(
    [
      ...purchases.map((p): LedgerEntry => ({
        id: p.id, type: 'purchase', supplierId: p.supplierId, supplierName: name(p.supplierId), invoiceNumber: p.invoiceNumber, description: null, createdAt: p.createdAt,
        total: p.total - returnedTotal(db, p.id),
        paid: p.paid + p.discount + sum(db.where('purchasePayments', 'purchaseId', p.id), (x) => x.discount),
      })),
      ...newestFirst(payments.filter((p) => p.purchaseId === null), createdAt).map((p): LedgerEntry => ({
        id: p.id, type: 'payment', supplierId: p.supplierId, supplierName: name(p.supplierId), invoiceNumber: null, description: p.description, createdAt: p.createdAt,
        total: p.amount + p.discount, paid: p.amount + p.discount,
      })),
    ],
    createdAt,
  );
}

export const allLedger = (db: Reader, limit: number) => ledger(db, newestFirst(db.all('purchases'), createdAt).slice(0, limit), db.all('purchasePayments')).slice(0, limit);
export const supplierLedger = (db: Reader, supplierId: string) => ledger(db, newestFirst(db.where('purchases', 'supplierId', supplierId), createdAt), db.where('purchasePayments', 'supplierId', supplierId));
export const purchasePaymentsOf = (db: Reader, purchaseId: string) => oldestFirst(db.where('purchasePayments', 'purchaseId', purchaseId), createdAt);
export const supplierPaymentsOf = (db: Reader, supplierId: string) => oldestFirst(db.where('purchasePayments', 'supplierId', supplierId), createdAt);

/** The purchases screen: last 100 entries, filtered, with invoice numbers counted per day inside what is shown. */
export function purchasesList(db: Reader, f: { supplier: string; range: { from: Date; to: Date } | null }): LedgerEntry[] {
  let rows = allLedger(db, 100);
  if (f.range) {
    const from = startOfDay(f.range.from).getTime();
    const to = addDays(f.range.to, 1).getTime();
    rows = rows.filter((r) => r.createdAt > from && r.createdAt < to);
  }
  const q = f.supplier.trim().toLowerCase();
  if (q) rows = rows.filter((r) => contains(r.supplierName, q) || contains(r.supplierId, q));
  const perDay = new Map<string, number>();
  const numbers = new Map<string, string>();
  for (const r of oldestFirst(rows, createdAt)) {
    if (r.type !== 'purchase') continue;
    const day = fmtDate(new Date(r.createdAt));
    const n = (perDay.get(day) ?? 0) + 1;
    perDay.set(day, n);
    numbers.set(r.id, `${day}-${n.toString().padStart(3, '0')}`);
  }
  return rows.map((r) => (r.type === 'purchase' ? { ...r, invoiceNumber: numbers.get(r.id)! } : r));
}

export function requestFromSupplier(tx: Tx, a: { supplierId: string; productName: string; qty: number; note?: string | null }) {
  const now = Date.now();
  tx.insert('supplierRequestedProducts', { id: uuid(), supplierId: a.supplierId, productName: a.productName.trim(), requestedQty: Math.max(1, a.qty), customerNote: a.note?.trim() ?? '', createdAt: now, updatedAt: now });
}

export const supplierRequests = (db: Reader, supplierId: string, status?: string | null) =>
  newestFirst(db.where('supplierRequestedProducts', 'supplierId', supplierId).filter((r) => !status || r.status === status), createdAt);

export function addMissingNote(tx: Tx, a: { itemName: string; qty: number; note?: string | null }) {
  const now = Date.now();
  tx.insert('missingProductsNotes', { id: uuid(), itemName: a.itemName.trim(), requestedQty: Math.max(1, a.qty), customerNote: a.note?.trim() ?? '', createdAt: now, updatedAt: now });
}

export const missingNotes = (db: Reader, status?: string | null) => newestFirst(db.all('missingProductsNotes').filter((r) => !status || r.status === status), createdAt);
