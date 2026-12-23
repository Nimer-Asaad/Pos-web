import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const PATH = '/login';
const onWeb = Platform.OS === 'web';
const isOpen = () => (onWeb ? window.location.pathname === PATH : false);

/** Whether a visitor asked to sign in. It has its own address on the web, so it can be saved and "back" works. */
export function useLoginPage(): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(isOpen);
  useEffect(() => {
    if (!onWeb) return;
    const follow = () => setOpen(isOpen());
    window.addEventListener('popstate', follow);
    return () => window.removeEventListener('popstate', follow);
  }, []);
  return [open, (next) => {
    if (onWeb) window.history.pushState(null, '', next ? PATH : '/');
    setOpen(next);
  }];
}
