import type { Backend, Change, Op, PushResult } from '../backend';

const DB = 'pos_store';
type Stored = Change & { key: string };

const done = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

/** Data on this computer only, like the original program without Supabase. Tabs stay in step. */
export class BrowserBackend implements Backend {
  private db: Promise<IDBDatabase>;
  private channel = new BroadcastChannel(DB);

  constructor() {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore('rows', { keyPath: 'key' }).createIndex('rev', 'rev');
      open.result.createObjectStore('meta');
    };
    this.db = done(open);
    // Ask the browser not to clear the shop's data when the disk is low.
    void navigator.storage?.persist?.();
  }

  async pull(since: number): Promise<Change[]> {
    const db = await this.db;
    return done(db.transaction('rows').objectStore('rows').index('rev').getAll(IDBKeyRange.lowerBound(since, true)) as IDBRequest<Stored[]>);
  }

  async push(ops: Op[]): Promise<PushResult> {
    const db = await this.db;
    const tx = db.transaction(['rows', 'meta'], 'readwrite', { durability: 'strict' });
    const finished = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('aborted'));
    });
    finished.catch(() => {});
    const rows = tx.objectStore('rows');
    const old = await Promise.all(ops.map((o) => done(rows.get(`${o.table}/${o.id}`) as IDBRequest<Stored | undefined>)));
    if (ops.some((o, i) => (old[i]?.row ? old[i].rev : 0) !== o.rev)) {
      tx.abort();
      return { ok: false };
    }
    let rev = (await done(tx.objectStore('meta').get('rev') as IDBRequest<number | undefined>)) ?? 0;
    const changes = ops.map((o, i): Change => {
      rev++;
      return { table: o.table, id: o.id, row: o.row, rev, seq: o.rev ? old[i]!.seq : rev };
    });
    for (const c of changes) rows.put({ ...c, key: `${c.table}/${c.id}` });
    tx.objectStore('meta').put(rev, 'rev');
    await finished;
    this.channel.postMessage(rev);
    return { ok: true, changes };
  }

  watch(cb: () => void) {
    this.channel.addEventListener('message', cb);
    return () => this.channel.removeEventListener('message', cb);
  }
}
