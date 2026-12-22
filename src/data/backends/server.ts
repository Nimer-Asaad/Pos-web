import { ApiError, type Call } from '../api';
import type { Backend, Change, Op, PushResult } from '../backend';
import { type AnyRow, columns, snake, type TableName, tableNames } from '../schema';

type RemoteRow = Record<string, unknown>;
type RemoteChange = { t: string; id: string; row: RemoteRow | null; rev: number; seq: number };

const PAGE = 2000;
const POLL_MS = 20_000;
/** The answer when a row changed since it was read. */
const CONFLICT = 409;

const remoteName = Object.fromEntries(tableNames.map((t) => [t, snake(t)])) as Record<TableName, string>;
const localName = Object.fromEntries(tableNames.map((t) => [snake(t), t])) as Record<string, TableName>;

export function toRemote(table: TableName, row: AnyRow): RemoteRow {
  return Object.fromEntries(columns(table).map((c) => [snake(c.name), c.type === 'time' && row[c.name] != null ? new Date(row[c.name] as number).toISOString() : (row[c.name] ?? null)]));
}

export function fromRemote(table: TableName, row: RemoteRow): AnyRow {
  return Object.fromEntries(columns(table).map((c) => {
    const v = row[snake(c.name)] ?? null;
    return [c.name, c.type === 'time' && v !== null ? Date.parse(v as string) : v];
  })) as AnyRow;
}

/** Data shared by all devices, on the shop's own server (server/app.ts). */
export class ServerBackend implements Backend {
  constructor(private call: Call, private listen: (cb: () => void) => () => void = () => () => {}) {}

  async pull(since: number): Promise<Change[]> {
    const out: Change[] = [];
    for (;;) {
      const rows = (await this.call('pull', { since, page: PAGE })) as RemoteChange[];
      for (const c of rows) {
        const table = localName[c.t];
        if (table) out.push({ table, id: c.id, row: c.row && fromRemote(table, c.row), rev: c.rev, seq: c.seq });
      }
      if (rows.length < PAGE) return out;
      since = rows[rows.length - 1]!.rev;
    }
  }

  async push(ops: Op[]): Promise<PushResult> {
    try {
      const { rev, seqs } = (await this.call('push', {
        ops: ops.map((o) => ({ t: remoteName[o.table], id: o.id, rev: o.rev, row: o.row && toRemote(o.table, o.row) })),
      })) as { rev: number; seqs: number[] };
      return { ok: true, changes: ops.map((o, i) => ({ table: o.table, id: o.id, row: o.row, rev: rev + i + 1, seq: seqs[i]! })) };
    } catch (e) {
      if (e instanceof ApiError && e.status === CONFLICT) return { ok: false };
      throw e;
    }
  }

  /** Told at once by the server; the timer covers a dropped connection. */
  watch(cb: () => void) {
    const stop = this.listen(cb);
    const timer = setInterval(cb, POLL_MS);
    return () => {
      clearInterval(timer);
      stop();
    };
  }
}
