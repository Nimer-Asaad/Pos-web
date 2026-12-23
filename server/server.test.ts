import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { Pool } from 'pg';

import { type ApiError, makeCall } from '@/data/api';
import { MemoryBackend } from '@/data/backends/memory';
import { ServerBackend } from '@/data/backends/server';
import { schema, snake, tableNames } from '@/data/schema';
import { addSamples } from '@/data/seed';
import { Store } from '@/data/store';
import { addProductWithStock, updateProduct } from '@/domain/products';
import { checkoutSale } from '@/domain/sales';
import { move } from '../tools/migrate/move';
import { type Entry, save } from './atoz';

// The real server program against a real, empty database.
const url = process.env.TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;
const PORT = 34567;
const root = `http://localhost:${PORT}`;

suite('the server', () => {
  const pool = new Pool({ connectionString: url });
  const password = randomBytes(9).toString('hex');
  const env = { ...process.env, DATABASE_URL: url, PORT: String(PORT), WEB_FOLDER: '', IMAGE_FOLDER: '' };
  let server: ChildProcess;
  let cookie = '';

  const users = (args: string[], input = '') => execFileSync('node', ['server/users.ts', ...args], { env, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  const login = (body: unknown, headers = {}) => fetch(`${root}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const signIn = async (name: string, word = password) => (await login({ name, password: word }, { 'x-forwarded-for': name })).headers.getSetCookie()[0]?.split(';')[0] ?? '';
  const backend = (as = cookie) => new ServerBackend(makeCall(`${root}/api`, { cookie: as }));
  const status = (s: number) => expect.objectContaining<Partial<ApiError>>({ status: s });

  beforeAll(async () => {
    env.WEB_FOLDER = mkdtempSync(path.join(tmpdir(), 'pos-web-'));
    writeFileSync(path.join(env.WEB_FOLDER, 'index.html'), '<title>POS</title>');
    writeFileSync(path.join(env.WEB_FOLDER, '..', 'pos-outside.txt'), 'outside');
    env.IMAGE_FOLDER = mkdtempSync(path.join(tmpdir(), 'pos-images-'));
    writeFileSync(path.join(env.IMAGE_FOLDER, 'atoz-1-ab.jpg'), 'picture');
    server = spawn('node', ['server/index.ts'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
    await once(server.stdout!, 'data');
    users(['add', 'Ali'], `${password}\n`);
    cookie = await signIn('ali');
  }, 20_000);
  afterAll(async () => {
    server.kill();
    await once(server, 'exit');
    await pool.end();
  });

  test('two devices selling at once keep the stock right', async () => {
    const [a, b] = [new Store(backend()), new Store(backend(await signIn('Ali')))];
    await a.tx((tx) => addProductWithStock(tx, { id: 'p', name: "شا'شة", category: 'c', sellPrice: 100, costPrice: 50, qty: 100, trackImei: true, createdAt: 1_700_000_000_123 }));
    await b.refresh();
    expect(b.get('products', 'p')).toEqual(a.get('products', 'p'));
    await Promise.all([...Array(20)].map((_, i) => (i % 2 ? a : b).tx((tx) => checkoutSale(tx, { items: [{ productId: 'p', qty: 1, unitPrice: 100 }], discount: 0, paid: 100, paymentType: 'Cash' }))));
    await Promise.all([a.refresh(), b.refresh()]);
    expect([a, b].map((s) => [s.get('products', 'p')!.qty, s.all('sales').length])).toEqual([[80, 20], [80, 20]]);
  }, 20_000);

  test('without signing in nothing is read or written', async () => {
    const op = { table: 'customers' as const, id: 'x', row: { id: 'x', name: 'x', phone: null, balance: 0, createdAt: 1 }, rev: 0 };
    for (const as of ['', 'pos_session=', 'pos_session=guess', `pos_session=${(await pool.query('select token_hash from pos_sessions limit 1')).rows[0].token_hash}`]) {
      await expect(backend(as).pull(0)).rejects.toEqual(status(401));
      await expect(backend(as).push([op])).rejects.toEqual(status(401));
      expect((await fetch(`${root}/api/watch`, { headers: { cookie: as } })).status).toBe(401);
    }
    expect((await pool.query("select 1 from customers where id = 'x'")).rowCount).toBe(0);
  });

  describe('the public shop', () => {
    const entry = (id: string, more: Partial<Entry> = {}): Entry => ({
      id, name: `Case - ${id}`, sku: `SKU-${id}`, sell: 5000, cost: 3033, available: true, image: 'https://site/a.jpg',
      card: 'atoz-9', cardName: 'Case', cardImage: 'https://site/a.jpg', category: 'Phones', subcategory: 'Cases', options: ['Colour'], choice: [id], ...more,
    });
    const pictures = new Map([['https://site/a.jpg', '/api/images/atoz-1-ab.jpg']]);
    const catalog = () => fetch(`${root}/api/catalog`).then((r) => r.json());
    const order = (body: object, from = '7.7.7.7') => fetch(`${root}/api/order`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': from }, body: JSON.stringify({ key: randomUUID(), name: 'Sami', phone: '٠٥٩٩ ١٢٣-٤٥٦', address: 'Nablus', ...body }) });

    test('shows the products and never what they cost', async () => {
      await new Store(backend()).tx((tx) => addProductWithStock(tx, { id: 'own', name: 'own', category: 'c', sellPrice: 5000, costPrice: 3033, qty: 7, trackImei: false, createdAt: 1 }));
      expect(await save(pool, [entry('atoz-1'), entry('atoz-2', { sell: 0, available: false, image: null })], pictures)).toEqual({ added: 2, changed: 0, gone: 0 });
      const image = '/api/images/atoz-1-ab.jpg';
      expect(await catalog()).toEqual([{
        id: 'atoz-9', name: 'Case', category: 'Phones', subcategory: 'Cases', image, options: ['Colour'],
        items: [{ id: 'atoz-1', price: 5000, image, available: true, choice: ['atoz-1'] }, { id: 'atoz-2', price: null, image: null, available: false, choice: ['atoz-2'] }],
      }]);
      const picture = await fetch(`${root}${image}`);
      expect([picture.headers.get('content-type'), await picture.text()]).toEqual(['image/jpeg', 'picture']);
      for (const name of ['missing.jpg', '..%2fpos-outside.txt', 'atoz-1-ab.txt']) expect((await fetch(`${root}/api/images/${name}`)).status).toBe(404);
    });

    test('a new import follows the supplier and leaves alone what the shop changed', async () => {
      const store = new Store(backend());
      await store.refresh();
      expect(store.get('products', 'atoz-1')).toMatchObject({ name: 'Case - atoz-1', barcode: 'SKU-atoz-1', supplierId: 'atoz', costPrice: 3033, qty: 0 });
      await store.tx((tx) => updateProduct(tx, 'atoz-1', { sellPrice: 6000, qty: 4, name: 'mine' }));
      const next = [entry('atoz-1', { sell: 5500, cost: 3100 }), entry('atoz-3')];
      expect(await save(pool, next, pictures)).toEqual({ added: 1, changed: 1, gone: 1 });
      expect(await save(pool, next, pictures)).toEqual({ added: 0, changed: 0, gone: 0 });
      await store.refresh();
      expect(store.get('products', 'atoz-1')).toMatchObject({ name: 'mine', sellPrice: 6000, costPrice: 3100, qty: 4 });
      expect(store.get('products', 'atoz-2')).toBeDefined();
      expect((await catalog())[0].items.map((i: { id: string; price: number }) => [i.id, i.price])).toEqual([['atoz-1', 6000], ['atoz-3', 5000]]);
      await save(pool, [entry('atoz-1', { sell: 5500, cost: 3100 }), entry('atoz-3', { sell: 5200 })], pictures);
      expect((await catalog())[0].items[1].price).toBe(5200);
    });

    test('an order is saved once, at the shop\'s own prices, and only the shop reads it', async () => {
      const items = [{ id: 'atoz-1', qty: 2 }, { id: 'atoz-3', qty: 1 }];
      const key = randomUUID();
      const [one, two] = [await order({ key, items, total: 17200 }), await order({ key, items, total: 17200 })];
      expect([one.status, await one.json()]).toEqual([200, await two.json()]);
      const refused = [{ items, total: 1 }, { items: [{ id: 'own', qty: 1 }], total: 5000 }, { items: [{ id: 'atoz-2', qty: 1 }], total: 0 }];
      for (const body of refused) expect((await order(body)).status).toBe(409);
      for (const body of [{ items: [], total: 0 }, { items: [{ id: 'atoz-1', qty: -1 }], total: -6000 }, { items, total: 17200, phone: '12' }, { items, total: 17200, name: ' ' }]) expect((await order(body, '7.7.7.8')).status).toBe(400);
      expect((await fetch(`${root}/api/orders`)).status).toBe(401);
      const post = makeCall(`${root}/api`, { cookie });
      const [saved, ...others] = (await post('orders')) as { id: number }[];
      expect(others).toEqual([]);
      expect(saved).toMatchObject({ name: 'Sami', phone: '0599123456', total: 17200, status: 'new', items: [{ id: 'atoz-1', name: 'mine', qty: 2, price: 6000 }, { id: 'atoz-3', qty: 1, price: 5200 }] });
      await expect(post('order-status', { id: saved!.id, status: 'nonsense' })).rejects.toEqual(status(400));
      await post('order-status', { id: saved!.id, status: 'confirmed' });
      expect(await post('orders')).toMatchObject([{ status: 'confirmed' }]);
    });

    test('one address cannot flood the shop with orders', async () => {
      const answers = await Promise.all([...Array(12)].map(() => order({ items: [], total: 0 }, '7.7.7.9')));
      expect(answers.filter((r) => r.status === 429)).toHaveLength(2);
    });
  });

  test('only the right password opens, and guessing is stopped', async () => {
    const from = { 'x-forwarded-for': '9.9.9.9' };
    expect((await login({ name: 'nobody', password }, from)).status).toBe(401);
    const answers = await Promise.all([...Array(15)].map(() => login({ name: 'Ali', password: 'wrong' }, from)));
    expect(answers.filter((r) => r.status === 429)).toHaveLength(6);
    expect((await login({ name: 'Ali', password }, from)).status).toBe(429);
    expect((await login({ name: 'Ali', password }, { 'x-forwarded-for': '9.9.9.9, 8.8.8.8' })).status).toBe(200);
    expect(JSON.stringify((await pool.query('select * from pos_users')).rows)).not.toContain(password);
  }, 20_000);

  test('the cookie is closed to scripts and other sites', async () => {
    const [set] = (await login({ name: 'Ali', password }, { 'x-forwarded-proto': 'https' })).headers.getSetCookie();
    expect(set).toMatch(/HttpOnly; SameSite=Strict; .*Secure/);
    const form = await fetch(`${root}/api/push`, { method: 'POST', headers: { cookie, 'content-type': 'text/plain' }, body: '{"ops":[]}' });
    expect(form.status).toBe(415);
  });

  test('bad requests are refused and the server stays up', async () => {
    const post = makeCall(`${root}/api`, { cookie });
    await expect(post('pull', { since: "0'; drop table products", page: 10 })).rejects.toEqual(status(400));
    await expect(post('push', { ops: [{ t: 'pos_users', id: 'x', rev: 0, row: {} }] })).rejects.toEqual(status(500));
    await expect(post('nothing', {})).rejects.toEqual(status(404));
    // fetch tidies the address itself, so ask the way an attacker would.
    const outside = await new Promise<number | undefined>((ok) => request({ port: PORT, path: '/..%2fpos-outside.txt' }, (r) => { r.resume(); ok(r.statusCode); }).end());
    expect(outside).toBe(404);
    expect(await (await fetch(`${root}/`)).text()).toContain('POS');
    expect(await post('health')).toHaveProperty('rev');
  });

  test('another device hears about a change at once', async () => {
    const stop = new AbortController();
    const reader = (await fetch(`${root}/api/watch`, { headers: { cookie }, signal: stop.signal })).body!.getReader();
    await reader.read();
    await new Store(backend()).tx((tx) => tx.insert('customers', { id: 'new', name: 'n', createdAt: 1 }));
    expect(new TextDecoder().decode((await reader.read()).value)).toContain('data: changed');
    stop.abort();
  });

  test('signing out, a new password and removing an account close its sessions', async () => {
    users(['add', 'Omar'], `${password}\n`);
    expect(() => users(['add', 'omar'], `${password}\n`)).toThrow('already exists');
    expect(() => users(['add', 'Short'], 'short\n')).toThrow('8 characters');
    const [one, two] = [await signIn('Omar'), await signIn('Omar')];
    await makeCall(`${root}/api`, { cookie: one })('logout', {});
    await expect(backend(one).pull(0)).rejects.toEqual(status(401));
    await expect(backend(two).pull(0)).resolves.toBeDefined();
    users(['password', 'Omar'], 'another one\n');
    await expect(backend(two).pull(0)).rejects.toEqual(status(401));
    const three = await signIn('Omar', 'another one');
    await expect(backend(three).pull(0)).resolves.toBeDefined();
    users(['remove', 'Omar']);
    await expect(backend(three).pull(0)).rejects.toEqual(status(401));
    expect(users(['list'])).toBe('Ali\n');
  }, 20_000);

  test('moved data arrives exactly as it was', async () => {
    const source = new Store(new MemoryBackend());
    await source.tx(addSamples);
    const tables = Object.fromEntries(tableNames.map((t) => [t, source.all(t)])) as Parameters<typeof move>[0];
    await expect(move(tables, backend())).rejects.toThrow('Nothing was written');
    await pool.query(`truncate ${Object.keys(schema).map((t) => `public.${snake(t)}`).join()}`);
    const { written } = await move(tables, backend());
    expect(written).toBeGreaterThan(5);
    expect((await move(tables, backend())).written).toBe(0);
  });
});
