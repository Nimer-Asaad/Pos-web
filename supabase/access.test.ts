/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

import type { SupabaseClient } from '@supabase/supabase-js';
import { Pool } from 'pg';

import { MemoryBackend } from '@/data/backends/memory';
import { NOT_ALLOWED, SupabaseBackend } from '@/data/backends/supabase';
import { schema, snake, tableNames } from '@/data/schema';
import { addSamples } from '@/data/seed';
import { Store } from '@/data/store';
import { addProductWithStock } from '@/domain/products';
import { checkoutSale } from '@/domain/sales';
import { move } from '../tools/migrate/move';

/** What Supabase has ready before schema.sql runs, including its habit of granting new tables to everyone. */
const supabaseBase = `
  create role anon; create role authenticated;
  create schema auth; grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
  create publication supabase_realtime;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;`;

const url = process.env.TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;

suite('the database', () => {
  const pool = new Pool({ connectionString: url });
  const [staff, stranger] = [randomUUID(), randomUUID()];

  async function as<R>(role: string, user: string, work: (query: (sql: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>) => Promise<R>): Promise<R> {
    const c = await pool.connect();
    try {
      await c.query('begin');
      await c.query(`set local role ${role}`);
      await c.query("select set_config('request.jwt.sub', $1, true)", [user]);
      const result = await work((sql, values) => c.query(sql, values));
      await c.query('commit');
      return result;
    } catch (e) {
      await c.query('rollback');
      throw e;
    } finally {
      c.release();
    }
  }

  /** The part of the Supabase client the app uses, talking straight to the database. */
  const store = (user: string, role = 'authenticated') => {
    const rpc = (fn: string, args: Record<string, unknown>) => {
      const names = Object.keys(args);
      const values = names.map((n) => (typeof args[n] === 'object' ? JSON.stringify(args[n]) : args[n]));
      return as(role, user, (q) => q(`select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join()}) r`, values)).then((r) => ({ data: r.rows[0]!.r, error: null }), (error: unknown) => ({ data: null, error }));
    };
    return new SupabaseBackend({ rpc } as unknown as SupabaseClient);
  };

  beforeAll(async () => {
    await pool.query(supabaseBase);
    await pool.query(readFileSync('supabase/schema.sql', 'utf8'));
    await pool.query('insert into auth.users values ($1), ($2)', [staff, stranger]);
    await pool.query('insert into pos_staff values ($1)', [staff]);
  });
  afterAll(() => pool.end());

  test('two devices selling at once keep the stock right', async () => {
    const [a, b] = [new Store(store(staff)), new Store(store(staff))];
    await a.tx((tx) => addProductWithStock(tx, { id: 'p', name: "شا'شة", category: 'c', sellPrice: 100, costPrice: 50, qty: 100, trackImei: true, createdAt: 1_700_000_000_123 }));
    await b.refresh();
    expect(b.get('products', 'p')).toEqual(a.get('products', 'p'));
    await Promise.all([...Array(20)].map((_, i) => (i % 2 ? a : b).tx((tx) => checkoutSale(tx, { items: [{ productId: 'p', qty: 1, unitPrice: 100 }], discount: 0, paid: 100, paymentType: 'Cash' }))));
    await Promise.all([a.refresh(), b.refresh()]);
    expect([a, b].map((s) => [s.get('products', 'p')!.qty, s.all('sales').length])).toEqual([[80, 20], [80, 20]]);
  });

  test.each([['nobody signed in', 'anon', ''], ['an account that is not staff', 'authenticated', stranger]])('%s reads and writes nothing', async (_name, role, user) => {
    const backend = store(user, role);
    await expect(backend.pull(0)).rejects.toMatchObject({ code: NOT_ALLOWED });
    await expect(backend.push([{ table: 'customers', id: 'x', row: { id: 'x', name: 'x', phone: null, balance: 0, createdAt: 1 }, rev: 0 }])).rejects.toMatchObject({ code: NOT_ALLOWED });
    for (const table of [...tableNames.map(snake), 'pos_meta', 'pos_deleted', 'pos_staff']) {
      expect(await as(role, user, async (q) => (await q(`select * from public.${table}`)).rows)).toEqual([]);
      await expect(as(role, user, async (q) => {
        const { rows } = await q(`with gone as (delete from public.${table} returning 1) select count(*)::int n from gone`);
        if (rows[0]!.n === 0) throw new Error('nothing deleted');
      })).rejects.toThrow('nothing deleted');
    }
    await expect(as(role, user, (q) => q('insert into public.pos_staff values ($1)', [stranger]))).rejects.toThrow('row-level security');
  });

  test('moved data arrives exactly as it was', async () => {
    const source = new Store(new MemoryBackend());
    await source.tx(addSamples);
    const tables = Object.fromEntries(tableNames.map((t) => [t, source.all(t)])) as Parameters<typeof move>[0];
    await expect(move(tables, store(staff))).rejects.toThrow('Nothing was written');
    await pool.query(`truncate ${Object.keys(schema).map((t) => `public.${snake(t)}`).join()}`);
    const { written } = await move(tables, store(staff));
    expect(written).toBeGreaterThan(5);
    expect((await move(tables, store(staff))).written).toBe(0);
  });
});
