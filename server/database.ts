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

/** Makes the tables in an empty database. One that already has them is left alone. */
export async function prepare(pool: Pool) {
  const { rows } = await pool.query<{ there: boolean }>("select to_regclass('public.pos_meta') is not null as there");
  if (!rows[0]!.there) await pool.query(await readFile(path.join(import.meta.dirname, 'schema.sql'), 'utf8'));
}
