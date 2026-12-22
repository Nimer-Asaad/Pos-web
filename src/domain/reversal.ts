import type { Tx } from '@/data/store';
import { addDebt, debtsOf } from './debts';
import { deviceName } from './repairs';
import type { TransactionType } from './reports';
import { moveStock } from './util';

const simple = {
  service: 'serviceTransactions', telelink: 'telelinkOperations', electricity: 'electricityRecharges',
  programTopup: 'programTopups', farahnet: 'farahnetPayments', wallet: 'walletOperations', siderevenue: 'sideRevenue',
} as const;

type Line = { productId: string; qty: number };

/** Puts lines back in stock (+1) or takes them out again (-1). Returns "name xQty" for each. */
function moveLines(tx: Tx, lines: Line[], sign: 1 | -1, reason: string, refId: string, now: number) {
  const names: string[] = [];
  for (const l of lines) {
    const product = tx.get('products', l.productId);
    if (!product) continue;
    names.push(`${product.name} x${l.qty}`);
    moveStock(tx, product, sign * l.qty, reason, refId, now);
  }
  return names;
}

/** Closes the open debt of a cancelled operation but keeps its amount; a debt that was paid closes at 0. */
function holdDebts(tx: Tx, sourceType: string, id: string, now: number) {
  for (const d of debtsOf(tx, sourceType, id)) if (!d.isSettled) tx.update('debts', d.id, { isSettled: true, settledAt: now });
}

/** Opens it again with what was left on it. False when there is none: the old program deleted it. */
function releaseDebts(tx: Tx, sourceType: string, id: string): boolean {
  const debts = debtsOf(tx, sourceType, id);
  for (const d of debts) if (d.isSettled && d.amount > 0) tx.update('debts', d.id, { isSettled: false, settledAt: null });
  return debts.length > 0;
}

/** Cancels an operation: stock comes back, its debt goes. False when there is nothing to cancel. */
export function reverse(tx: Tx, id: string, type: TransactionType): boolean {
  const now = Date.now();
  if (type === 'sale') {
    const sale = tx.get('sales', id);
    if (!sale || sale.status === 'reversed') return false;
    moveLines(tx, tx.where('saleItems', 'saleId', id), 1, 'sale_reversal', id, now);
    const customer = tx.get('customers', sale.customerId);
    if (customer) tx.update('customers', customer.id, { balance: customer.balance - (sale.total - sale.paid) });
    holdDebts(tx, 'sale', id, now);
    tx.update('sales', id, { status: 'reversed', reversedAt: now });
    return true;
  }
  if (type === 'repair') {
    const repair = tx.get('repairs', id);
    if (!repair || repair.transactionStatus === 'reversed') return false;
    moveLines(tx, tx.where('repairParts', 'repairId', id), 1, 'repair_reversal', id, now);
    holdDebts(tx, 'repair', id, now);
    tx.update('repairs', id, { transactionStatus: 'reversed', reversedAt: now });
    return true;
  }
  const row = tx.get(simple[type], id);
  if (!row || row.status === 'reversed') return false;
  holdDebts(tx, type, id, now);
  tx.update(simple[type], id, { status: 'reversed', reversedAt: now });
  return true;
}

/** Brings a cancelled operation back, with its debt as it was. */
export function undoReverse(tx: Tx, id: string, type: TransactionType): boolean {
  const now = Date.now();
  if (type === 'sale') {
    const sale = tx.get('sales', id);
    if (sale?.status !== 'reversed') return false;
    const names = moveLines(tx, tx.where('saleItems', 'saleId', id), -1, 'sale_reversal_undo', id, now);
    const customer = tx.get('customers', sale.customerId);
    if (customer) {
      const owed = sale.total - sale.paid;
      tx.update('customers', customer.id, { balance: customer.balance + owed });
      if (!releaseDebts(tx, 'sale', id)) addDebt(tx, { customerId: customer.id, customerName: customer.name, customerPhone: customer.phone, sourceType: 'sale', sourceId: id, amount: owed, note: names.join(', '), createdAt: now });
    }
    tx.update('sales', id, { status: 'normal', reversedAt: null });
    return true;
  }
  if (type === 'repair') {
    const repair = tx.get('repairs', id);
    if (repair?.transactionStatus !== 'reversed') return false;
    moveLines(tx, tx.where('repairParts', 'repairId', id), -1, 'repair_reversal_undo', id, now);
    // One that was not delivered yet has no debt to bring back.
    if (!releaseDebts(tx, 'repair', id) && repair.status === 'Delivered') {
      addDebt(tx, { customerId: repair.customerId, customerName: repair.customerName, customerPhone: repair.customerPhone, sourceType: 'repair', sourceId: id, amount: repair.finalCost - repair.discount - repair.totalPaid, note: deviceName(repair), createdAt: now });
    }
    tx.update('repairs', id, { transactionStatus: 'normal', reversedAt: null });
    return true;
  }
  const row = tx.get(simple[type], id);
  if (row?.status !== 'reversed') return false;
  releaseDebts(tx, type, id);
  tx.update(simple[type], id, { status: 'normal', reversedAt: null });
  return true;
}
