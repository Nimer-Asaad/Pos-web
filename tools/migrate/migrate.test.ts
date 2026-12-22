/** @jest-environment node */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import sharp from 'sharp';

import type { Backend, Op } from '@/data/backend';
import { MemoryBackend } from '@/data/backends/memory';
import { columns, snake, tableNames } from '@/data/schema';
import { embedImages } from './images';
import { compare, move } from './move';
import { FILE, readSource } from './source';

const MS_TABLES = ['supplierRequestedProducts', 'missingProductsNotes', 'purchaseReturns', 'purchaseReturnItems'];
const at = Date.UTC(2026, 0, 2, 3, 4, 5);

/** A shop database as the Flutter program makes it, with `n` rows in every table. */
function shop(n = 3) {
  const folder = mkdtempSync(path.join(tmpdir(), 'pos-shop-'));
  const db = new DatabaseSync(path.join(folder, FILE));
  for (const t of tableNames) {
    const cols = columns(t);
    const type = (c: (typeof cols)[number]) => (t === 'cashDrawerEvents' && c.name === 'id' ? 'INTEGER' : c.type === 'text' ? 'TEXT' : c.type === 'real' ? 'REAL' : 'INTEGER');
    db.exec(`CREATE TABLE ${snake(t)} (${cols.map((c) => `${snake(c.name)} ${type(c)}`).join(', ')}, PRIMARY KEY (id))`);
    const insert = db.prepare(`INSERT INTO ${snake(t)} VALUES (${cols.map(() => '?').join(', ')})`);
    for (let i = n; i > 0; i--) {
      insert.run(...cols.map((c) => {
        if (c.name === 'id') return type(c) === 'INTEGER' ? i : `${t}-${i}`;
        if (c.name === 'imagePath') return null;
        if (c.nullable && i % 2) return null;
        if (c.type === 'time') return MS_TABLES.includes(t) ? at + i : at / 1000 + i;
        return c.type === 'text' ? `نص ${i}` : c.type === 'real' ? i / 3 : c.type === 'bool' ? i % 2 : i * 101;
      }));
    }
  }
  return { folder, db };
}

const hashes = (folder: string) => readdirSync(folder).filter((f) => f.startsWith(FILE)).map((f) => createHash('md5').update(readFileSync(path.join(folder, f))).digest('hex'));

test('every table arrives whole, in order, and the backup is not touched', async () => {
  const { folder, db } = shop();
  db.close();
  const before = hashes(folder);
  const source = await readSource(folder);
  expect([source.errors, source.notes]).toEqual([[], []]);
  const { rows, written } = await move(source.tables, new MemoryBackend());
  expect(written).toBe(tableNames.length * 3);
  expect(compare(source, rows).filter((c) => !c.same)).toEqual([]);
  expect(rows.sales.map((s) => [s.id, s.createdAt])).toEqual([['sales-3', at + 3000], ['sales-2', at + 2000], ['sales-1', at + 1000]]);
  expect(rows.purchaseReturns[0]!.createdAt).toBe(at + 3);
  expect(rows.cashDrawerEvents.map((e) => e.id)).toEqual(['1', '2', '3']);
  expect(rows.products[0]).toMatchObject({ trackImei: true, name: 'نص 3', sellPrice: 303 });
  expect(hashes(folder)).toEqual(before);
});

test('changes still in the -wal file are included', async () => {
  const { folder, db } = shop(1);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0; UPDATE customers SET name = 'جديد'");
  const { tables } = await readSource(folder);
  db.close();
  expect(tables.customers[0]!.name).toBe('جديد');
});

test('old databases without the newer columns get their defaults', async () => {
  const { folder, db } = shop(1);
  db.exec('ALTER TABLE sales DROP COLUMN status; DROP TABLE side_revenue');
  db.close();
  const { tables, errors, notes } = await readSource(folder);
  expect(errors).toEqual([]);
  expect(notes).toEqual(['Table side_revenue is not in the backup']);
  expect(tables.sales[0]!.status).toBe('normal');
});

test('anything that would be lost or changed is reported', async () => {
  const { folder, db } = shop(1);
  db.exec("ALTER TABLE sales ADD COLUMN extra TEXT; CREATE TABLE other (id TEXT); UPDATE debts SET amount = 1.5; UPDATE customers SET name = NULL; UPDATE products SET created_at = 'x'");
  db.close();
  expect((await readSource(folder)).errors).toEqual([
    'products products-1: created_at is not a date: x',
    'customers customers-1: name is empty',
    'sales has columns the new program does not know: extra',
    'debts debts-1: amount is not a whole number: 1.5',
    'Tables the new program does not know: other',
  ]);
});

test('a dropped connection carries on, and other data is never mixed in', async () => {
  const { folder, db } = shop(40);
  db.close();
  const { tables } = await readSource(folder);
  const target = new MemoryBackend();
  let calls = 0;
  const flaky: Backend = { pull: (s) => target.pull(s), watch: (cb) => target.watch(cb), push: (ops: Op[]) => (++calls === 2 ? Promise.reject(new Error('offline')) : target.push(ops)) };
  await expect(move(tables, flaky)).rejects.toThrow('offline');
  expect((await move(tables, flaky)).written).toBe(tableNames.length * 40 - 500);
  expect((await move(tables, flaky)).written).toBe(0);

  const busy = new MemoryBackend();
  await busy.push([{ table: 'customers', id: 'someone', row: { id: 'someone', name: 'x', phone: null, balance: 0, createdAt: 1 }, rev: 0 }]);
  await expect(move(tables, busy)).rejects.toThrow('Nothing was written');
  expect(await busy.pull(0)).toHaveLength(1);
});

test('pictures move into the product and missing ones are listed', async () => {
  const { folder } = shop(1);
  mkdirSync(path.join(folder, 'images', 'products'), { recursive: true });
  await sharp({ create: { width: 1000, height: 500, channels: 3, background: 'red' } }).png().toFile(path.join(folder, 'images', 'products', 'a.png'));
  const products = [
    { id: 'a', name: 'a', imagePath: 'C:\\Users\\x\\Documents\\images\\products\\a.png' },
    { id: 'b', name: 'b', imagePath: 'C:\\Users\\x\\b.png' },
    { id: 'c', name: 'c', imagePath: null },
  ];
  expect(await embedImages(products, folder)).toEqual({ moved: 1, missing: ['b: b.png (not found)'] });
  expect(products.map((p) => p.imagePath?.slice(0, 22) ?? null)).toEqual(['data:image/jpeg;base64', null, null]);
  const image = await sharp(Buffer.from(products[0]!.imagePath!.split(',')[1]!, 'base64')).metadata();
  expect([image.width, image.height]).toEqual([480, 240]);
});
