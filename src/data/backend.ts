import type { AnyRow, TableName } from './schema';

/** The state of one row after a commit. `row` is null when it was deleted. */
export type Change = { table: TableName; id: string; row: AnyRow | null; rev: number; seq: number };

/** One row to write. `rev` is the revision it was read at; 0 means it must not exist yet. */
export type Op = { table: TableName; id: string; row: AnyRow | null; rev: number };

export type PushResult = { ok: true; changes: Change[] } | { ok: false };

/**
 * Where the data lives. Everything else in the app talks to `Store`, so moving
 * to another database means writing one more of these.
 */
export interface Backend {
  /** All changes after revision `since`, oldest first. `since` 0 is everything. */
  pull(since: number): Promise<Change[]>;
  /** Writes all of `ops` or none. Refuses when a row changed since it was read. */
  push(ops: Op[]): Promise<PushResult>;
  /** Calls back when someone else may have written. */
  watch(onChange: () => void): () => void;
}
