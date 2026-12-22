import { useEffect, useState } from 'react';

import { supabase } from '@/data/db';

/** The signed-in account. undefined while it is being looked up, null when nobody is signed in. */
export type Account = { id: string; email: string } | null | undefined;

/** With no cloud there is no one to sign in: the data never leaves this computer. */
const LOCAL: Account = { id: 'local', email: '' };

export function useAccount(): Account {
  const [account, setAccount] = useState<Account>(supabase ? undefined : LOCAL);
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      // Tokens are renewed every hour; only a different person is a change here.
      setAccount((now) => (user ? (now?.id === user.id ? now : { id: user.id, email: user.email ?? '' }) : null));
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return account;
}

export type SignInResult = 'ok' | 'wrong' | 'offline';

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
  return !error ? 'ok' : error.status === 400 ? 'wrong' : 'offline';
}

/** Only this device; others stay signed in. */
export const signOut = () => supabase!.auth.signOut({ scope: 'local' });
