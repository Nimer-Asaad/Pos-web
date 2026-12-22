import type { Tx } from '@/data/store';
import { addDebt, debtsOf } from './debts';
import { deviceName } from './repairs';
import type { TransactionType } from './reports';
import { moveStock } from './util';

const simple = {
  service: 'serviceTransactions', telelink: 'telelinkOperations', electricity: 'electricityRecharges',
  programTopup: 'programTopups', farahnet: 'farahnetPayments', wallet: 'walletOperations',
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

function dropDebts(tx: Tx, sourceType: string, id: string) {
  for (const d of debtsOf(tx, sourceType, id)) tx.remove('debts', d.id);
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
    dropDebts(tx, 'sale', id);
    tx.update('sales', id, { status: 'reversed', reversedAt: now });
    return true;
  }
  if (type === 'repair') {
    const repair = tx.get('repairs', id);
    if (!repair || repair.transactionStatus === 'reversed') return false;
    moveLines(tx, tx.where('repairParts', 'repairId', id), 1, 'repair_reversal', id, now);
    dropDebts(tx, 'repair', id);
    tx.update('repairs', id, { transactionStatus: 'reversed', reversedAt: now });
    return true;
  }
  // The original has no way to cancel side revenue from here.
  if (type === 'siderevenue') return false;
  const row = tx.get(simple[type], id);
  if (!row || row.status === 'reversed') return false;
  tx.update(simple[type], id, { status: 'reversed', reversedAt: now });
  return true;
}

/** Brings a cancelled operation back, with a fresh debt for whatever was unpaid. */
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
      dropDebts(tx, 'sale', id);
      addDebt(tx, { customerId: customer.id, customerName: customer.name, customerPhone: customer.phone, sourceType: 'sale', sourceId: id, amount: owed, note: names.join(', '), createdAt: now });
    }
    tx.update('sales', id, { status: 'normal', reversedAt: null });
    return true;
  }
  if (type === 'repair') {
    const repair = tx.get('repairs', id);
    if (repair?.transactionStatus !== 'reversed') return false;
    moveLines(tx, tx.where('repairParts', 'repairId', id), -1, 'repair_reversal_undo', id, now);
    const customer = tx.get('customers', repair.customerId);
    if (customer) {
      // The original adds this to the balance here although cancelling did not take it off.
      const owed = repair.finalCost - repair.discount - repair.totalPaid;
      tx.update('customers', customer.id, { balance: customer.balance + owed });
      dropDebts(tx, 'repair', id);
      addDebt(tx, { customerId: customer.id, customerName: repair.customerName, customerPhone: repair.customerPhone, sourceType: 'repair', sourceId: id, amount: owed, note: deviceName(repair), createdAt: now });
    }
    tx.update('repairs', id, { transactionStatus: 'normal', reversedAt: null });
    return true;
  }
  if (type === 'siderevenue') return false;
  const row = tx.get(simple[type], id);
  if (row?.status !== 'reversed') return false;
  tx.update(simple[type], id, { status: 'normal', reversedAt: null });
  return true;
}
