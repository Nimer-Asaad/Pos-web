import type { Backend, Change, Op } from '../backend';

/** Keeps the data for as long as the app is open. Used by the tests. */
export class MemoryBackend implements Backend {
  private rev = 0;
  private rows = new Map<string, Change>();
  private watchers = new Set<() => void>();

  pull = async (since: number) => [...this.rows.values()].filter((c) => c.rev > since).sort((a, b) => a.rev - b.rev);

  push = async (ops: Op[]) => {
    const key = (o: Op) => `${o.table}/${o.id}`;
    const current = (o: Op) => {
      const c = this.rows.get(key(o));
      return c?.row ? c.rev : 0;
    };
    if (ops.some((o) => current(o) !== o.rev)) return { ok: false as const };
    const changes = ops.map((o): Change => {
      const rev = ++this.rev;
      const change = { table: o.table, id: o.id, row: o.row, rev, seq: o.rev ? this.rows.get(key(o))!.seq : rev };
      this.rows.set(key(o), change);
      return change;
    });
    this.watchers.forEach((w) => w());
    return { ok: true as const, changes };
  };

  watch = (cb: () => void) => {
    this.watchers.add(cb);
    return () => void this.watchers.delete(cb);
  };
}
