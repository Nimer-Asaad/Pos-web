import { existsSync, readFileSync, writeFileSync } from 'fs';

import { MemoryBackend } from './backends/memory';
import { fromRemote, toRemote } from './backends/supabase';
import { fillRow } from './schema';
import { schemaSql } from './sql';
import { Store } from './store';

const customer = (id: string, balance = 0) => ({ id, name: id, balance, createdAt: 1 });

test('a transaction that throws saves nothing', async () => {
  const db = new Store(new MemoryBackend());
  await db.open();
  await expect(db.tx((tx) => { tx.insert('customers', customer('a')); throw new Error('no'); })).rejects.toThrow('no');
  expect(db.all('customers')).toEqual([]);
});

test('reads inside a transaction see its own writes', async () => {
  const db = new Store(new MemoryBackend());
  await db.open();
  await db.tx((tx) => tx.insert('customers', customer('a')));
  await db.tx((tx) => {
    tx.update('customers', 'a', { name: 'x' });
    tx.insert('customers', { ...customer('b'), name: 'x' });
    expect(tx.where('customers', 'name', 'x').map((c) => c.id)).toEqual(['a', 'b']);
    expect(tx.where('customers', 'name', 'a')).toEqual([]);
    tx.remove('customers', 'a');
    expect(tx.all('customers').map((c) => c.id)).toEqual(['b']);
  });
  expect(db.all('customers').map((c) => c.id)).toEqual(['b']);
});

test('two devices changing the same row at once lose nothing', async () => {
  const shared = new MemoryBackend();
  const [one, two] = [new Store(shared), new Store(shared)];
  await one.open();
  await two.open();
  await one.tx((tx) => tx.insert('customers', customer('a')));
  await two.refresh();
  const add = (db: Store) => db.tx((tx) => tx.update('customers', 'a', { balance: tx.get('customers', 'a')!.balance + 1 }));
  await Promise.all([...Array(20)].map((_, i) => add(i % 2 ? one : two)));
  await one.refresh();
  await two.refresh();
  expect([one, two].map((d) => d.get('customers', 'a')!.balance)).toEqual([20, 20]);
});

test('updating a row keeps its place and a deleted row disappears elsewhere', async () => {
  const shared = new MemoryBackend();
  const [one, two] = [new Store(shared), new Store(shared)];
  await one.open();
  const stop = await two.open();
  await one.tx((tx) => ['a', 'b', 'c'].forEach((id) => tx.insert('customers', customer(id))));
  await one.tx((tx) => tx.update('customers', 'a', { name: 'z' }));
  await one.tx((tx) => tx.remove('customers', 'b'));
  await two.refresh();
  expect(two.all('customers').map((c) => c.id)).toEqual(['a', 'c']);
  stop();
});

test('rows survive the trip to the database and back', () => {
  const row = fillRow('debts', { id: 'd', customerName: 'n', sourceType: 'sale', sourceId: 's', amount: 5, createdAt: 1_700_000_000_123 });
  expect(row).toMatchObject({ isSettled: false, dueDate: null });
  expect(fromRemote('debts', toRemote('debts', row))).toEqual(row);
});

test('supabase/schema.sql is up to date', () => {
  const file = 'supabase/schema.sql';
  if (process.env.WRITE_SQL) writeFileSync(file, schemaSql());
  expect(existsSync(file) && readFileSync(file, 'utf8')).toBe(schemaSql());
});
