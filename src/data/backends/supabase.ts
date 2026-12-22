import type { SupabaseClient } from '@supabase/supabase-js';

import type { Backend, Change, Op, PushResult } from '../backend';
import { type AnyRow, columns, snake, type TableName, tableNames } from '../schema';

type RemoteRow = Record<string, unknown>;
type RemoteChange = { t: string; id: string; row: RemoteRow | null; rev: number; seq: number };

const PAGE = 2000;
const POLL_MS = 20_000;
const CONFLICT = 'P0409';
/** The code pos_pull and pos_push answer with for an account that is not in pos_staff. */
export const NOT_ALLOWED = '42501';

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

/** Shared data in Supabase, through the two functions in supabase/schema.sql. */
export class SupabaseBackend implements Backend {
  constructor(private client: SupabaseClient) {}

  async pull(since: number): Promise<Change[]> {
    const out: Change[] = [];
    for (;;) {
      const { data, error } = await this.client.rpc('pos_pull', { since, page: PAGE });
      if (error) throw error;
      const rows = data as RemoteChange[];
      for (const c of rows) {
        const table = localName[c.t];
        if (table) out.push({ table, id: c.id, row: c.row && fromRemote(table, c.row), rev: c.rev, seq: c.seq });
      }
      if (rows.length < PAGE) return out;
      since = rows[rows.length - 1]!.rev;
    }
  }

  async push(ops: Op[]): Promise<PushResult> {
    const { data, error } = await this.client.rpc('pos_push', {
      ops: ops.map((o) => ({ t: remoteName[o.table], id: o.id, rev: o.rev, row: o.row && toRemote(o.table, o.row) })),
    });
    if (error?.code === CONFLICT) return { ok: false };
    if (error) throw error;
    const { rev, seqs } = data as { rev: number; seqs: number[] };
    return { ok: true, changes: ops.map((o, i) => ({ table: o.table, id: o.id, row: o.row, rev: rev + i + 1, seq: seqs[i]! })) };
  }

  /** Told at once through Realtime; the timer covers a dropped connection. */
  watch(cb: () => void) {
    const channel = this.client.channel('pos').on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'pos_meta' }, cb).subscribe();
    const timer = setInterval(cb, POLL_MS);
    return () => {
      clearInterval(timer);
      void this.client.removeChannel(channel);
    };
  }
}
