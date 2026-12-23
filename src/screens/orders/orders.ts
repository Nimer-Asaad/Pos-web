import { useEffect } from 'react';
import { create } from 'zustand';

import { trNow } from '@/core/i18n';
import { call, hasServer } from '@/data/api';
import { snack } from '@/ui/overlay';

export type OrderStatus = 'new' | 'confirmed' | 'delivered' | 'cancelled';
export type Order = {
  id: number; createdAt: number; name: string; phone: string; address: string; note: string | null;
  items: { id: string; name: string; qty: number; price: number }[]; total: number; status: OrderStatus;
};

const POLL_MS = 30_000;

type Orders = { orders: Order[] | null; failed: boolean; load: () => Promise<void>; setStatus: (id: number, status: OrderStatus) => Promise<void> };

/** Orders from the public shop. They live on the server only, and are asked for again and again. */
export const useOrders = create<Orders>((set, get) => ({
  orders: null,
  failed: false,
  load: async () => {
    // Without a server there is no public shop.
    if (!hasServer) return set({ orders: [] });
    try {
      const orders = (await call('orders')) as Order[];
      const before = get().orders;
      set({ orders, failed: false });
      const latest = before?.[0]?.id ?? 0;
      if (before && orders.some((o) => o.id > latest)) snack(trNow('وصل طلب جديد من الموقع', 'A new order came from the website'));
    } catch {
      set({ failed: true });
    }
  },
  setStatus: async (id, status) => {
    await call('order-status', { id, status });
    set((s) => ({ orders: s.orders?.map((o) => (o.id === id ? { ...o, status } : o)) ?? null }));
  },
}));

/** Keeps the list fresh while someone is signed in. */
export function useFollowOrders() {
  useEffect(() => {
    const { load } = useOrders.getState();
    void load();
    const timer = hasServer ? setInterval(() => void load(), POLL_MS) : undefined;
    return () => {
      clearInterval(timer);
      useOrders.setState({ orders: null, failed: false });
    };
  }, []);
}

export const useNewOrders = () => useOrders((s) => s.orders?.filter((o) => o.status === 'new').length ?? 0);
