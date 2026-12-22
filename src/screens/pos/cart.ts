import { create } from 'zustand';

import type { Product } from '@/data/schema';

export type CartLine = { product: Product; qty: number };

type PosState = {
  lines: CartLine[];
  customerId: string | null;
  query: string;
  add: (product: Product) => void;
  change: (productId: string, by: 1 | -1) => void;
  setCustomer: (id: string | null) => void;
  setQuery: (q: string) => void;
  clear: () => void;
};

/** Kept outside the screen: the cart is still there after visiting another screen. */
export const usePos = create<PosState>((set) => ({
  lines: [],
  customerId: null,
  query: '',
  add: (product) => set((s) => ({
    lines: s.lines.some((l) => l.product.id === product.id)
      ? s.lines.map((l) => (l.product.id === product.id ? { ...l, qty: l.qty + 1 } : l))
      : [...s.lines, { product, qty: 1 }],
  })),
  change: (id, by) => set((s) => ({ lines: s.lines.map((l) => (l.product.id === id ? { ...l, qty: l.qty + by } : l)).filter((l) => l.qty > 0) })),
  setCustomer: (customerId) => set({ customerId }),
  setQuery: (query) => set({ query }),
  clear: () => set({ lines: [], customerId: null }),
}));

/** A service waiting in the cart. */
export type ServiceLine = { id: string; category: string; provider: string; providerLabel: string; amount: number; profit: number; notes: string | null; customerName: string | null };
