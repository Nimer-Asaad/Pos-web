import { type DependencyList, useMemo, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { call, hasServer, listen } from './api';
import type { Backend } from './backend';
import { BrowserBackend } from './backends/browser';
import { MemoryBackend } from './backends/memory';
import { ServerBackend } from './backends/server';
import { seedDemo } from './seed';
import { type Reader, Store } from './store';

function chooseBackend(): Backend {
  if (hasServer) return new ServerBackend(call, listen);
  if (Platform.OS === 'web' && typeof indexedDB !== 'undefined') return new BrowserBackend();
  // Phones get their own local storage with the mobile release (issue 29).
  return new MemoryBackend();
}

export const db = new Store(chooseBackend());

export async function openDb() {
  const stop = await db.open();
  if (!hasServer) await db.tx(seedDemo);
  return stop;
}

/** Reads from the data and reads again whenever anything in it changes. */
export function useQuery<R>(read: (db: Reader) => R, deps: DependencyList = []): R {
  'use no memo';
  const version = useSyncExternalStore(db.subscribe, db.getVersion, db.getVersion);
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
  return useMemo(() => read(db), [version, ...deps]);
}
