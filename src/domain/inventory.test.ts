import { MemoryBackend } from '@/data/backends/memory';
import { tableNames, type Product } from '@/data/schema';
import { seedDemo } from '@/data/seed';
import { Store } from '@/data/store';
import { addSideRevenue } from './services';
import { clearData, filterInventory, inventoryStats, noFilter } from './inventory';

const p = (id: string, sellPrice: number, qty: number, more: Partial<Product> = {}): Product => ({ id, name: id, barcode: null, category: 'Cases', supplierId: null, sellPrice, costPrice: 700, qty, trackImei: false, imagePath: null, createdAt: 0, ...more });
const all = [p('b', 2000, 3), p('a', 1550, 0, { barcode: 'X-77', category: 'cables' }), p('c', 123450, 2, { category: 'CASES ' })];
const ids = (f: Partial<typeof noFilter>) => filterInventory(all, { ...noFilter, ...f }).map((x) => x.id).join('');

test('search covers name, barcode, category, both prices and quantity', () => {
  expect([ids({ query: 'x-7' }), ids({ query: 'cable' }), ids({ query: '1,234' }), ids({ query: '20.0' }), ids({ query: '15.5' })]).toEqual(['a', 'a', 'c', 'b', 'a']);
});

test('category, price range and order', () => {
  expect(ids({ category: 'cases' })).toBe('b');
  expect(ids({ min: 1600, max: 3000 })).toBe('b');
  expect([ids({}), ids({ sorting: 'name_asc' }), ids({ sorting: 'price_desc' })]).toEqual(['bac', 'abc', 'cba']);
});

test('the figures count stock only', () => {
  expect(inventoryStats(all)).toEqual({ categories: 1, products: 2, sell: 252900, cost: 3500 });
});

test('clearing leaves the side revenue, as in the original', async () => {
  const db = new Store(new MemoryBackend());
  await db.open();
  await db.tx((tx) => { seedDemo(tx); addSideRevenue(tx, { category: 'other', description: 'x', amount: 100 }); });
  await db.tx(clearData);
  expect(tableNames.filter((t) => db.all(t).length)).toEqual(['sideRevenue']);
});
