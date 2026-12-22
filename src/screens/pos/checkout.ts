import type { Tx } from '@/data/store';
import { checkoutSale } from '@/domain/sales';
import { addService, openDrawer } from '@/domain/services';
import type { CartLine, ServiceLine } from './cart';

export type Checkout = { lines: CartLine[]; services: ServiceLine[]; customerId: string | null; discount: number; paid: number; paymentType: string };

/** Products, services and the cash drawer entry are saved together. Returns the sale, if any product was sold. */
export function checkout(tx: Tx, c: Checkout): string | null {
  const saleId = c.lines.length
    ? checkoutSale(tx, {
        items: c.lines.map((l) => ({ productId: l.product.id, qty: l.qty, unitPrice: l.product.sellPrice })),
        customerId: c.customerId, discount: c.discount, paid: c.paid, paymentType: c.paymentType,
      })
    : null;
  const customerName = tx.get('customers', c.customerId)?.name;
  // The money covers the products first, then the services in order.
  let left = Math.max(0, c.paid - (tx.get('sales', saleId)?.total ?? 0));
  for (const { id: _, ...s } of c.services) {
    const paid = Math.min(left, s.amount);
    left -= paid;
    addService(tx, { ...s, customerName: s.customerName ?? customerName, saleId, paid });
  }
  openDrawer(tx, saleId ? `POS sale ${saleId.slice(0, 6)}` : 'POS services');
  return saleId;
}
