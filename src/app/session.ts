import { create } from 'zustand';

import { ApiError, call, hasServer, onSignedOut } from '@/data/api';

/** undefined while it is being looked up, null when nobody is signed in. */
export type Account = { id: string; name: string } | null | undefined;

/** With no server there is no one to sign in: the data never leaves this computer. */
const LOCAL: Account = { id: 'local', name: '' };

export const useSession = create<{ account: Account }>(() => ({ account: hasServer ? undefined : LOCAL }));
const set = (account: Account) => useSession.setState({ account });

onSignedOut(() => set(null));

/** Asks the server who is signed in here. Throws when it cannot be reached. */
export async function findAccount() {
  if (!hasServer || useSession.getState().account !== undefined) return;
  try {
    set((await call('me')) as Account);
  } catch (e) {
    // A 401 has already set the account to null.
    if (!(e instanceof ApiError && e.status === 401)) throw e;
  }
}

export type SignInResult = 'ok' | 'wrong' | 'wait' | 'offline';

export async function signIn(name: string, password: string): Promise<SignInResult> {
  try {
    set((await call('login', { name: name.trim(), password })) as Account);
    return 'ok';
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 0;
    return status === 401 ? 'wrong' : status === 429 ? 'wait' : 'offline';
  }
}

/** Only this device; others stay signed in. */
export async function signOut() {
  await call('logout', {});
  set(null);
}
