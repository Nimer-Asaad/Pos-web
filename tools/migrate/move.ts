import { isDeepStrictEqual } from 'node:util';

import type { Backend, Op } from '@/data/backend';
import { type AnyRow, type TableName, tableNames } from '@/data/schema';
import { type Source, sumColumns, type Totals } from './source';

const BATCH = 500;
/** Pictures make rows heavy; this keeps one request to a few megabytes. */
const BATCH_CHARS = 2_000_000;

export function totalsOf(table: TableName, rows: AnyRow[]): Totals {
  return { rows: rows.length, sums: Object.fromEntries(sumColumns(table).map((c) => [c.name, rows.reduce((n, r) => n + ((r[c.name] as number | null) ?? 0), 0)])) };
}

export type Comparison = { table: TableName; from: Totals; to: Totals; same: boolean };

export function compare(source: Source, rows: Record<TableName, AnyRow[]>): Comparison[] {
  return tableNames.map((table) => {
    const [from, to] = [source.totals[table], totalsOf(table, rows[table])];
    return { table, from, to, same: from.rows === to.rows && Object.entries(from.sums).every(([k, v]) => to.sums[k] === v) };
  });
}

async function everything(backend: Backend) {
  const out = Object.fromEntries(tableNames.map((t) => [t, new Map<string, AnyRow>()])) as Record<TableName, Map<string, AnyRow>>;
  for (const c of await backend.pull(0)) if (c.row) out[c.table].set(c.id, c.row);
  return out;
}

function* batches(ops: Op[]) {
  let batch: Op[] = [];
  let size = 0;
  for (const op of ops) {
    const chars = JSON.stringify(op).length;
    if (batch.length && (batch.length >= BATCH || size + chars > BATCH_CHARS)) {
      yield batch;
      [batch, size] = [[], 0];
    }
    batch.push(op);
    size += chars;
  }
  if (batch.length) yield batch;
}

/**
 * Writes the rows that are not there yet, then reads everything back and compares it row by row.
 * Never changes or deletes a row: anything unexpected at the other end stops it before the first write.
 * Running it again after a dropped connection carries on from where it stopped.
 */
export async function move(tables: Source['tables'], backend: Backend, progress: (done: number, of: number) => void = () => {}) {
  const there = await everything(backend);
  const ops: Op[] = [];
  for (const table of tableNames) {
    const mine = new Map(tables[table].map((r) => [r.id, r]));
    for (const [id, row] of there[table]) {
      if (!isDeepStrictEqual(row, mine.get(id))) throw new Error(`The new database already holds other data (${table} ${id}). Nothing was written.`);
    }
    for (const row of tables[table]) if (!there[table].has(row.id)) ops.push({ table, id: row.id, row, rev: 0 });
  }
  let done = 0;
  for (const batch of batches(ops)) {
    if (!(await backend.push(batch)).ok) throw new Error('Someone else wrote to the new database meanwhile. Run it again.');
    progress((done += batch.length), ops.length);
  }

  const after = await everything(backend);
  for (const table of tableNames) {
    // Order matters as well, so compare the two lists and not only the rows.
    if (!isDeepStrictEqual([...after[table].values()], tables[table])) throw new Error(`${table} did not arrive as it was sent`);
  }
  return { written: ops.length, rows: Object.fromEntries(tableNames.map((t) => [t, [...after[t].values()]])) as Source['tables'] };
}
