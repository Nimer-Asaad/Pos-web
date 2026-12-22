import { MemoryBackend } from '@/data/backends/memory';
import { Store } from '@/data/store';
import { addProductWithStock } from '@/domain/products';
import { saleInvoice } from '@/printing/receipts';
import type { ServiceLine } from './cart';
import { checkout } from './checkout';

const service: ServiceLine = { id: 's', category: 'websites', provider: 'fawry', providerLabel: 'فوري', amount: 5000, profit: 75, notes: null, customerName: null };
let db: Store;
beforeEach(async () => {
  db = new Store(new MemoryBackend());
  await db.open();
  await db.tx((tx) => {
    addProductWithStock(tx, { id: 'p', name: 'كفر <1>', category: 'c', sellPrice: 3000, costPrice: 1500, qty: 5, trackImei: false, createdAt: Date.now() });
    tx.insert('customers', { id: 'c', name: 'أحمد', createdAt: Date.now() });
  });
});
const base = { services: [], customerId: null, discount: 0, paid: 0, paymentType: 'Cash' };

test('products and services go through together, with the drawer entry and the invoice', async () => {
  const lines = [{ product: db.get('products', 'p')!, qty: 2 }];
  const id = (await db.tx((tx) => checkout(tx, { ...base, lines, services: [service], discount: 500, paid: 10500 })))!;
  expect(db.get('products', 'p')!.qty).toBe(3);
  expect(db.get('sales', id)).toMatchObject({ total: 5500, discount: 500, paid: 10500 });
  expect(db.all('serviceTransactions')).toMatchObject([{ saleId: id, amountCents: 5000, profitCents: 75, customerName: null }]);
  expect(db.all('cashDrawerEvents')).toMatchObject([{ notes: `POS sale ${id.slice(0, 6)}` }]);
  const html = saleInvoice(db, id);
  expect(html).toContain('كفر &#60;1&#62;');
  for (const amount of ['₪110.00', '₪5.00', '₪105.00', '₪0.00']) expect(html).toContain(amount);
});

test('services alone make no sale; the chosen customer owes them', async () => {
  expect(await db.tx((tx) => checkout(tx, { ...base, lines: [], services: [service], customerId: 'c', paymentType: 'Credit' }))).toBeNull();
  expect(db.all('sales')).toHaveLength(0);
  expect(db.all('debts')).toMatchObject([{ customerId: 'c', sourceType: 'service', amount: 5000 }]);
  expect(db.all('cashDrawerEvents')).toMatchObject([{ notes: 'POS services' }]);
});

test('a customer owes only what was not paid', async () => {
  const lines = [{ product: db.get('products', 'p')!, qty: 1 }];
  const pay = (paid: number) => db.tx((tx) => checkout(tx, { ...base, lines, services: [service], customerId: 'c', paid }));
  await pay(8000);
  expect(db.all('debts')).toEqual([]);
  await pay(4000);
  expect(db.all('debts')).toMatchObject([{ sourceType: 'service', amount: 4000 }]);
});

test('nothing is saved when one product is gone', async () => {
  const lines = [{ product: db.get('products', 'p')!, qty: 1 }, { product: { ...db.get('products', 'p')!, id: 'gone' }, qty: 1 }];
  await expect(db.tx((tx) => checkout(tx, { ...base, lines, paid: 6000 }))).rejects.toThrow();
  expect(db.all('sales')).toHaveLength(0);
  expect(db.get('products', 'p')!.qty).toBe(5);
});
