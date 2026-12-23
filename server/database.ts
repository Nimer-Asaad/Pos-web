import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { Pool } from 'pg';

export function connect() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is not set');
  const pool = new Pool({ connectionString });
  pool.on('error', (e) => console.error('database connection lost:', e.message));
  return pool;
}

const sql = (name: string) => readFile(path.join(import.meta.dirname, name), 'utf8');

/** Makes the tables that are not there yet. Ones that are there are left alone. */
export async function prepare(pool: Pool) {
  const { rows } = await pool.query<{ there: boolean }>("select to_regclass('public.pos_meta') is not null as there");
  if (!rows[0]!.there) await pool.query(await sql('schema.sql'));
  await pool.query(await sql('shop.sql'));
}
