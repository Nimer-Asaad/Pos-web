import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { type DependencyList, useMemo, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import type { Backend } from './backend';
import { BrowserBackend } from './backends/browser';
import { MemoryBackend } from './backends/memory';
import { SupabaseBackend } from './backends/supabase';
import { seedDemo } from './seed';
import { type Reader, Store } from './store';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Null when the app keeps its data on this computer only. */
export const supabase: SupabaseClient | null =
  url && key ? createClient(url, key, { auth: { storage: AsyncStorage, detectSessionInUrl: false } }) : null;

function chooseBackend(): Backend {
  if (supabase) return new SupabaseBackend(supabase);
  if (Platform.OS === 'web' && typeof indexedDB !== 'undefined') return new BrowserBackend();
  // Phones get their own local storage with the mobile release (issue 29).
  return new MemoryBackend();
}

export const db = new Store(chooseBackend());

export async function openDb() {
  const stop = await db.open();
  if (!supabase) await db.tx(seedDemo);
  return stop;
}

/** Reads from the data and reads again whenever anything in it changes. */
export function useQuery<R>(read: (db: Reader) => R, deps: DependencyList = []): R {
  'use no memo';
  const version = useSyncExternalStore(db.subscribe, db.getVersion, db.getVersion);
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
  return useMemo(() => read(db), [version, ...deps]);
}
