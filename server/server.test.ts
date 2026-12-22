import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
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
import { addProductWithStock } from '@/domain/products';
import { checkoutSale } from '@/domain/sales';
import { move } from '../tools/migrate/move';

// The real server program against a real, empty database.
const url = process.env.TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;
const PORT = 34567;
const root = `http://localhost:${PORT}`;

suite('the server', () => {
  const pool = new Pool({ connectionString: url });
  const password = randomBytes(9).toString('hex');
  const env = { ...process.env, DATABASE_URL: url, PORT: String(PORT), WEB_FOLDER: '' };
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
