import { uuid } from '@/core/uuid';
import type { NewRow, Product, Repair, RepairPart } from '@/data/schema';
import type { Reader, Tx } from '@/data/store';
import { addDebt, debtsOf } from './debts';
import { moveStock, sum } from './util';

export type NewRepair = Pick<NewRow<'repairs'>, 'customerName' | 'customerPhone' | 'customerId' | 'device' | 'model' | 'imei' | 'issue' | 'estimatedCost' | 'paidAtReceive'>;

export function receiveRepair(tx: Tx, a: NewRepair): string {
  const now = Date.now();
  const id = uuid();
  tx.insert('repairs', { ...a, id, status: 'Received', createdAt: now, updatedAt: now });
  return id;
}

export const deviceName = (r: Pick<Repair, 'device' | 'model'>) => `${r.device}${r.model != null ? ` (${r.model})` : ''}`;

/** Hands the device over. Whatever is still unpaid becomes a debt. Returns that amount. */
export function deliverRepair(tx: Tx, a: { repairId: string; finalCost: number; discount: number; paidAtDelivery: number; dueDate?: number | null }): number {
  const repair = tx.get('repairs', a.repairId);
  if (!repair) throw new Error(`Repair not found: ${a.repairId}`);
  const now = Date.now();
  const totalPaid = repair.paidAtReceive + a.paidAtDelivery;
  const owed = a.finalCost - a.discount - totalPaid;
  tx.update('repairs', repair.id, { finalCost: a.finalCost, discount: a.discount, paidAtDelivery: a.paidAtDelivery, totalPaid, status: 'Delivered', updatedAt: now });

  const debts = debtsOf(tx, 'repair', repair.id);
  if (owed <= 0) {
    for (const d of debts) tx.update('debts', d.id, { isSettled: true, settledAt: now, amount: 0 });
    return 0;
  }
  const open = debts.find((d) => !d.isSettled);
  const terms = { amount: owed, dueDate: a.dueDate ?? null, note: deviceName(repair) };
  if (open) tx.update('debts', open.id, terms);
  else addDebt(tx, { ...terms, customerId: repair.customerId, customerName: repair.customerName, customerPhone: repair.customerPhone, sourceType: 'repair', sourceId: repair.id, createdAt: now });
  return owed;
}

export function addRepairPart(tx: Tx, a: { repairId: string; productId: string; qty: number; unitPrice: number }) {
  const now = Date.now();
  const id = uuid();
  tx.insert('repairParts', { ...a, id, lineTotal: a.qty * a.unitPrice });
  const product = tx.get('products', a.productId);
  if (product) moveStock(tx, product, -a.qty, 'repair_part', id, now);
  tx.update('repairs', a.repairId, { updatedAt: now });
}

export function removeRepairPart(tx: Tx, partId: string) {
  const part = tx.get('repairParts', partId);
  if (!part) return;
  tx.remove('repairParts', partId);
  const product = tx.get('products', part.productId);
  if (product) moveStock(tx, product, part.qty, 'repair_part_removed', part.repairId, Date.now());
}

export function deleteRepair(tx: Tx, repairId: string) {
  for (const part of [...tx.where('repairParts', 'repairId', repairId)]) {
    const product = tx.get('products', part.productId);
    if (product) moveStock(tx, product, part.qty, 'repair_deleted', repairId, Date.now());
    tx.remove('repairParts', part.id);
  }
  for (const d of debtsOf(tx, 'repair', repairId)) tx.remove('debts', d.id);
  tx.remove('repairs', repairId);
}

export type RepairLine = { part: RepairPart; product: Product };

export function repairLines(db: Reader, repairId: string): RepairLine[] {
  return db.where('repairParts', 'repairId', repairId).flatMap((part) => {
    const product = db.get('products', part.productId);
    return product ? [{ part, product }] : [];
  });
}

/** What was charged after the discount, minus what the parts cost the shop. */
export const repairProfit = (db: Reader, r: Repair) => r.finalCost - r.discount - sum(repairLines(db, r.id), (l) => l.part.qty * l.product.costPrice);

export function orderPart(tx: Tx, a: { repairId: string; partId: string; supplierId: string | null; quantity: number; status: string; notes?: string | null }) {
  const now = Date.now();
  tx.insert('repairPartOrders', { ...a, id: uuid(), operatedAt: now, createdAt: now });
}
