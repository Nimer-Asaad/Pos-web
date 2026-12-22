import { existsSync } from 'node:fs';
import { copyFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { type AnyRow, type ColumnInfo, columns, snake, type TableName, tableNames } from '@/data/schema';

export const FILE = 'pos_store.sqlite';

export type Source = {
  tables: Record<TableName, AnyRow[]>;
  /** The totals SQLite itself counts, to check what was read against. */
  totals: Record<TableName, Totals>;
  /** Things that stop the move. */
  errors: string[];
  /** Things to know about, that do not stop it. */
  notes: string[];
};
export type Totals = { rows: number; sums: Record<string, number> };

/** Main tables keep seconds and the added ones milliseconds; no real date is near the line between them. */
const SECONDS_BELOW = 100_000_000_000;

export function convert(c: ColumnInfo, v: unknown): unknown {
  if (v === null || v === undefined) {
    if (c.def !== undefined) return c.def;
    if (c.nullable) return null;
    throw new Error('is empty');
  }
  if (c.type === 'text') return String(v);
  if (c.type === 'time') {
    const ms = typeof v === 'string' ? Date.parse(v) : Number(v) < SECONDS_BELOW ? Number(v) * 1000 : Number(v);
    if (!Number.isFinite(ms)) throw new Error(`is not a date: ${String(v)}`);
    return ms;
  }
  if (c.type === 'bool') {
    if (v !== 0 && v !== 1) throw new Error(`is not yes or no: ${String(v)}`);
    return v === 1;
  }
  if (typeof v !== 'number' || (c.type === 'int' && !Number.isSafeInteger(v))) throw new Error(`is not a whole number: ${String(v)}`);
  return v;
}

export const sumColumns = (table: TableName) => columns(table).filter((c) => c.type === 'int');

/** Reads the backup. The file is copied first and only the copy is opened, so the backup is never written to. */
export async function readSource(folder: string): Promise<Source> {
  const original = path.join(folder, FILE);
  if (!existsSync(original)) throw new Error(`${original} was not found`);
  const work = await mkdtemp(path.join(tmpdir(), 'pos-migrate-'));
  // The -wal file holds the newest changes when the program was not closed properly.
  for (const end of ['', '-wal']) if (existsSync(original + end)) await copyFile(original + end, path.join(work, FILE + end));

  const db = new DatabaseSync(path.join(work, FILE));
  const errors: string[] = [];
  const notes: string[] = [];
  const tables = {} as Source['tables'];
  const totals = {} as Source['totals'];
  try {
    const check = db.prepare('PRAGMA integrity_check').all().map((r) => String(r.integrity_check));
    if (check.join() !== 'ok') errors.push(`The database file is damaged: ${check.slice(0, 3).join('; ')}`);
    const present = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((r) => String(r.name)));

    for (const table of tableNames) {
      const name = snake(table);
      tables[table] = [];
      totals[table] = { rows: 0, sums: {} };
      if (!present.delete(name)) {
        notes.push(`Table ${name} is not in the backup`);
        continue;
      }
      const has = new Set(db.prepare('SELECT name FROM pragma_table_info(?)').all(name).map((r) => String(r.name)));
      const wanted = columns(table);
      const extra = [...has].filter((h) => !wanted.some((c) => snake(c.name) === h));
      if (extra.length) errors.push(`${name} has columns the new program does not know: ${extra.join(', ')}`);

      const ids = new Set<string>();
      // rowid order is the order things were entered in, which lists rely on.
      for (const raw of db.prepare(`SELECT * FROM "${name}" ORDER BY rowid`).all()) {
        const row: Record<string, unknown> = {};
        for (const c of wanted) {
          try {
            row[c.name] = convert(c, raw[snake(c.name)]);
          } catch (e) {
            errors.push(`${name} ${String(raw.id)}: ${snake(c.name)} ${(e as Error).message}`);
          }
        }
        if (ids.has(row.id as string)) errors.push(`${name}: ${String(row.id)} appears twice`);
        ids.add(row.id as string);
        tables[table].push(row as AnyRow);
      }

      const sums = sumColumns(table).filter((c) => has.has(snake(c.name)));
      const counted = db.prepare(`SELECT COUNT(*) AS n${sums.map((c) => `, COALESCE(SUM("${snake(c.name)}"), 0) AS "${c.name}"`).join('')} FROM "${name}"`).get()!;
      totals[table] = { rows: Number(counted.n), sums: Object.fromEntries(sums.map((c) => [c.name, Number(counted[c.name])])) };
    }
    if (present.size) errors.push(`Tables the new program does not know: ${[...present].join(', ')}`);
  } finally {
    db.close();
  }
  return { tables, totals, errors, notes };
}
