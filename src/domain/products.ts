import { uuid } from '@/core/uuid';
import type { NewRow, Product } from '@/data/schema';
import type { Reader, Tx } from '@/data/store';
import { contains } from './util';

export function addProductWithStock(tx: Tx, p: NewRow<'products'>) {
  tx.insert('products', p);
  tx.insert('stockMovements', { id: uuid(), productId: p.id, type: 'in', qtyDelta: p.qty, reason: 'initial', createdAt: p.createdAt });
}

/** The reason on a movement made by typing a new quantity in the inventory. */
export const MANUAL_COUNT = 'manual_count';

/** A changed quantity is recorded as a stock movement. */
export function updateProduct(tx: Tx, id: string, values: Partial<Product>) {
  const { qty, ...rest } = values;
  tx.update('products', id, rest);
  if (qty !== undefined) adjustStock(tx, { productId: id, delta: qty - tx.get('products', id)!.qty, reason: MANUAL_COUNT });
}

export function adjustStock(tx: Tx, a: { productId: string; delta: number; reason: string }) {
  if (a.delta === 0) return;
  const product = tx.get('products', a.productId);
  if (!product) throw new Error(`Product not found: ${a.productId}`);
  if (product.qty + a.delta < 0) throw new Error('Stock cannot be negative');
  tx.update('products', product.id, { qty: product.qty + a.delta });
  tx.insert('stockMovements', { id: uuid(), productId: product.id, type: a.delta > 0 ? 'in' : 'out', qtyDelta: a.delta, reason: a.reason, createdAt: Date.now() });
}

/** Deletes the product together with every sale, purchase and repair line that names it. */
export function deleteProduct(tx: Tx, id: string) {
  for (const table of ['repairParts', 'purchaseItems', 'saleItems'] as const)
    for (const row of tx.where(table, 'productId', id)) tx.remove(table, row.id);
  tx.remove('products', id);
}

export function searchProducts(db: Reader, query: string): Product[] {
  const q = query.trim();
  return q ? db.all('products').filter((p) => contains(p.name, q) || contains(p.barcode, q)) : db.all('products');
}

/** Finds or adds the supplier by name, then adds the product with one piece in stock. */
export function createProductWithSupplier(tx: Tx, a: { name: string; sellPrice: number; costPrice: number; supplierName: string; category?: string }): string {
  const now = Date.now();
  let supplierId = tx.where('suppliers', 'name', a.supplierName)[0]?.id;
  if (!supplierId) {
    supplierId = uuid();
    tx.insert('suppliers', { id: supplierId, name: a.supplierName, createdAt: now });
  }
  const id = uuid();
  addProductWithStock(tx, { id, name: a.name, category: a.category ?? 'Spare Parts', supplierId, sellPrice: a.sellPrice, costPrice: a.costPrice, qty: 1, trackImei: false, createdAt: now });
  return id;
}
