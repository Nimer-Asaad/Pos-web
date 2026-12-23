import type { Pool } from 'pg';

export type OrderItem = { id: string; name: string; qty: number; price: number };
export const ORDER_STATUSES = ['new', 'confirmed', 'delivered', 'cancelled'] as const;

const MAX_LINES = 100;
const MAX_QTY = 999;
const LIST = 500;

const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim().length <= max ? v.trim() : null);

/** "+970 599-123 456" and "٠٥٩٩١٢٣٤٥٦" -> digits only, or null when it cannot be a phone number. */
function phoneOf(v: unknown) {
  const digits = text(v, 40)?.replace(/[٠-٩]/g, (d) => `${'٠١٢٣٤٥٦٧٨٩'.indexOf(d)}`).replace(/[\s()+-]/g, '');
  return digits && /^\d{9,15}$/.test(digits) ? digits : null;
}

/** 'bad' when something is missing, 'changed' when a price or product is not what the customer saw. */
export async function placeOrder(pool: Pool, body: Record<string, unknown>): Promise<{ id: number; total: number } | 'bad' | 'changed'> {
  const name = text(body.name, 100);
  const phone = phoneOf(body.phone);
  const address = text(body.address, 300);
  const note = text(body.note ?? '', 500);
  const { key, items } = body;
  if (!name || !phone || !address || note === null || typeof key !== 'string' || !/^[0-9a-f-]{36}$/i.test(key)) return 'bad';
  if (!Array.isArray(items) || !items.length || items.length > MAX_LINES) return 'bad';
  const wanted = new Map<string, number>();
  for (const i of items as { id?: unknown; qty?: unknown }[]) {
    if (typeof i?.id !== 'string' || !Number.isInteger(i.qty) || (i.qty as number) < 1 || (i.qty as number) > MAX_QTY || wanted.has(i.id)) return 'bad';
    wanted.set(i.id, i.qty as number);
  }
  // The prices are the shop's own, whatever the page sent.
  const { rows } = await pool.query<{ id: string; name: string; price: number }>(
    `select p.id, p.name, p.sell_price::float8 as price from products p join pos_catalog c on c.product_id = p.id
     where p.id = any ($1) and c.listed and c.available and p.sell_price > 0 order by c.position`, [[...wanted.keys()]]);
  const lines: OrderItem[] = rows.map((r) => ({ ...r, qty: wanted.get(r.id)! }));
  const total = lines.reduce((n, l) => n + l.price * l.qty, 0);
  const again = await pool.query<{ id: number; total: number }>('select id::float8 as id, total::float8 as total from pos_orders where key = $1', [key]);
  if (again.rows[0]) return again.rows[0];
  if (lines.length !== wanted.size || total !== body.total) return 'changed';
  const saved = await pool.query<{ id: number }>(
    `insert into pos_orders (key, name, phone, address, note, items, total) values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (key) do update set key = excluded.key returning id::float8 as id`, [key, name, phone, address, note || null, JSON.stringify(lines), total]);
  return { id: saved.rows[0]!.id, total };
}

/** The latest orders, newest first. */
export const listOrders = async (pool: Pool) => (await pool.query(
  `select id::float8 as id, (extract(epoch from created_at) * 1000)::float8 as "createdAt", name, phone, address, note, items, total::float8 as total, status
   from pos_orders order by id desc limit ${LIST}`)).rows;

/** False when there is no such order or status. */
export async function setOrderStatus(pool: Pool, id: unknown, status: unknown) {
  if (!Number.isSafeInteger(id) || !(ORDER_STATUSES as readonly unknown[]).includes(status)) return false;
  return (await pool.query('update pos_orders set status = $2 where id = $1', [id, status])).rowCount === 1;
}
