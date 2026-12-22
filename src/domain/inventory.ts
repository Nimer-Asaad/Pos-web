import { formatMoney } from '@/core/money';
import { tableNames, type Product, type TableName } from '@/data/schema';
import type { Tx } from '@/data/store';
import { byText, sum } from './util';

export type Sorting = 'none' | 'name_asc' | 'name_desc' | 'price_asc' | 'price_desc' | 'category_asc' | 'category_desc';
export type InventoryFilter = { query: string; sorting: Sorting; category: string; min: number; max: number };
export const noFilter: InventoryFilter = { query: '', sorting: 'none', category: '', min: 0, max: 999999999 };

/** Dart prints 20.0 where JavaScript prints 20. */
const plain = (cents: number) => (cents % 100 === 0 ? `${cents / 100}.0` : `${cents / 100}`);

const orders: Record<Exclude<Sorting, 'none'>, (a: Product, b: Product) => number> = {
  name_asc: (a, b) => byText(a.name, b.name),
  name_desc: (a, b) => byText(b.name, a.name),
  price_asc: (a, b) => a.sellPrice - b.sellPrice,
  price_desc: (a, b) => b.sellPrice - a.sellPrice,
  category_asc: (a, b) => byText(a.category, b.category),
  category_desc: (a, b) => byText(b.category, a.category),
};

export function filterInventory(products: Product[], f: InventoryFilter): Product[] {
  const q = f.query.toLowerCase().trim();
  const category = f.category.toLowerCase();
  const found = products.filter((p) =>
    p.sellPrice >= f.min && p.sellPrice <= f.max && (!category || p.category.toLowerCase() === category)
    && (!q || [p.name, p.barcode ?? '', p.category, formatMoney(p.sellPrice), plain(p.sellPrice), formatMoney(p.costPrice), plain(p.costPrice), `${p.qty}`].some((v) => v.toLowerCase().includes(q))));
  return f.sorting === 'none' ? found : found.sort(orders[f.sorting]);
}

/** Only what is in stock counts. */
export function inventoryStats(products: Product[]) {
  const stock = products.filter((p) => p.qty > 0);
  return {
    categories: new Set(stock.map((p) => p.category.trim().toLowerCase())).size,
    products: stock.length,
    sell: sum(stock, (p) => p.sellPrice * p.qty),
    cost: sum(stock, (p) => p.costPrice * p.qty),
  };
}

const kept = new Set<TableName>(['sideRevenue', 'supplierRequestedProducts', 'missingProductsNotes', 'purchaseReturns', 'purchaseReturnItems']);

/** The "clear data" button. The original leaves these five tables alone. Returns how much went. */
export function clearData(tx: Tx): { rows: number; tables: number } {
  let rows = 0;
  const tables = tableNames.filter((t) => !kept.has(t));
  for (const table of tables)
    for (const { id } of [...tx.all(table)]) {
      tx.remove(table, id);
      rows++;
    }
  return { rows, tables: tables.length };
}
