import type { Backend, Change, Op } from './backend';
import { fillRow, type AnyRow, type NewRow, type Row, type TableName, tableNames } from './schema';

/** Reading, the same inside and outside a transaction. Rows come in the order they were added. */
export interface Reader {
  all<T extends TableName>(table: T): Row<T>[];
  get<T extends TableName>(table: T, id: string | null | undefined): Row<T> | undefined;
  where<T extends TableName, K extends keyof Row<T>>(table: T, column: K, value: Row<T>[K]): Row<T>[];
}

export interface Tx extends Reader {
  insert<T extends TableName>(table: T, row: NewRow<T>): Row<T>;
  update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>): void;
  remove(table: TableName, id: string): void;
}

type Entry = { row: AnyRow; rev: number; seq: number };
type TableData = { rows: Map<string, Entry>; list?: AnyRow[]; indexes: Map<string, Map<unknown, AnyRow[]>> };

const MAX_ATTEMPTS = 10;
/** A random wait that grows, so a busy device cannot keep beating a slower one to the same rows. */
const backoff = (attempt: number) => new Promise((r) => setTimeout(r, Math.random() * 25 * 2 ** Math.min(attempt, 5)));

export class Store implements Reader {
  version = 0;
  private tables = Object.fromEntries(tableNames.map((t) => [t, { rows: new Map(), indexes: new Map() }])) as unknown as Record<TableName, TableData>;
  private rev = 0;
  private listeners = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private backend: Backend) {}

  /** Loads everything and keeps following other devices. Returns a function that stops. */
  async open(): Promise<() => void> {
    await this.refresh();
    return this.backend.watch(() => void this.refresh().catch(() => {}));
  }

  refresh = () => this.serial(() => this.pull());

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  };
  getVersion = () => this.version;

  all<T extends TableName>(table: T): Row<T>[] {
    const t = this.tables[table];
    t.list ??= [...t.rows.values()].sort((a, b) => a.seq - b.seq).map((e) => e.row);
    return t.list as Row<T>[];
  }

  get<T extends TableName>(table: T, id: string | null | undefined) {
    return (id == null ? undefined : this.tables[table].rows.get(id)?.row) as Row<T> | undefined;
  }

  where<T extends TableName, K extends keyof Row<T>>(table: T, column: K, value: Row<T>[K]): Row<T>[] {
    const t = this.tables[table];
    let index = t.indexes.get(column as string);
    if (!index) {
      index = new Map();
      for (const row of this.all(table) as AnyRow[]) {
        const v = row[column as string];
        const bucket = index.get(v);
        if (bucket) bucket.push(row);
        else index.set(v, [row]);
      }
      t.indexes.set(column as string, index);
    }
    return (index.get(value) ?? []) as Row<T>[];
  }

  /**
   * Runs `fn` and saves everything it wrote in one step, or nothing at all if it throws.
   * When another device changed one of the same rows meanwhile, `fn` runs again on the fresh data.
   */
  tx<R>(fn: (tx: Tx) => R): Promise<R> {
    return this.serial(async () => {
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const draft = new Draft(this);
        const result = fn(draft);
        const ops = draft.ops((table, id) => this.tables[table].rows.get(id)?.rev ?? 0);
        if (!ops.length) return result;
        const pushed = await this.backend.push(ops);
        if (pushed.ok) {
          // Revisions in between belong to someone else and are still to be fetched.
          if (pushed.changes[0]!.rev === this.rev + 1) this.apply(pushed.changes);
          else await this.pull();
          return result;
        }
        await backoff(attempt);
        await this.pull();
      }
      throw new Error('The data kept changing on another device. Try again.');
    });
  }

  private serial<R>(job: () => Promise<R>): Promise<R> {
    const run = this.queue.then(job);
    this.queue = run.catch(() => {});
    return run;
  }

  private async pull() {
    this.apply(await this.backend.pull(this.rev));
  }

  private apply(changes: Change[]) {
    if (!changes.length) return;
    for (const c of changes) {
      const t = this.tables[c.table];
      if (!t) continue;
      if (c.row) t.rows.set(c.id, { row: c.row, rev: c.rev, seq: c.seq });
      else t.rows.delete(c.id);
      t.list = undefined;
      t.indexes.clear();
      this.rev = Math.max(this.rev, c.rev);
    }
    this.version++;
    this.listeners.forEach((l) => l());
  }
}

/** The writes of one transaction, laid over the stored data. */
class Draft implements Tx {
  private written = new Map<TableName, Map<string, AnyRow | null>>();

  constructor(private base: Reader) {}

  get<T extends TableName>(table: T, id: string | null | undefined) {
    if (id == null) return undefined;
    const w = this.written.get(table)?.get(id);
    return (w === undefined ? this.base.get(table, id) : (w ?? undefined)) as Row<T> | undefined;
  }

  all<T extends TableName>(table: T) {
    return this.overlay(table, this.base.all(table), () => true);
  }

  where<T extends TableName, K extends keyof Row<T>>(table: T, column: K, value: Row<T>[K]) {
    return this.overlay(table, this.base.where(table, column, value), (r) => r[column] === value);
  }

  insert<T extends TableName>(table: T, row: NewRow<T>) {
    const full = fillRow(table, row);
    if (this.get(table, full.id as string)) throw new Error(`${table}: ${String(full.id)} already exists`);
    this.write(table, full as AnyRow);
    return full;
  }

  update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>) {
    const old = this.get(table, id);
    if (old) this.write(table, { ...old, ...patch } as AnyRow);
  }

  remove(table: TableName, id: string) {
    if (this.get(table, id)) this.of(table).set(id, null);
  }

  ops(revOf: (table: TableName, id: string) => number): Op[] {
    const ops: Op[] = [];
    for (const [table, rows] of this.written)
      for (const [id, row] of rows) {
        const rev = revOf(table, id);
        if (row || rev) ops.push({ table, id, row, rev });
      }
    return ops;
  }

  private overlay<T extends TableName>(table: T, base: Row<T>[], match: (r: Row<T>) => boolean) {
    const w = this.written.get(table);
    if (!w) return base;
    const kept: Row<T>[] = [];
    for (const r of base) {
      const now = w.get(r.id as string);
      if (now === undefined) kept.push(r);
      else if (now && match(now as Row<T>)) kept.push(now as Row<T>);
    }
    const seen = new Set(base.map((r) => r.id));
    for (const [id, r] of w) if (r && !seen.has(id as never) && match(r as Row<T>)) kept.push(r as Row<T>);
    return kept;
  }

  private of(table: TableName) {
    let m = this.written.get(table);
    if (!m) this.written.set(table, (m = new Map()));
    return m;
  }

  private write(table: TableName, row: AnyRow) {
    this.of(table).set(row.id, row);
  }
}
