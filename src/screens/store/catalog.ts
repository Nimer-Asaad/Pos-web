import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { call } from '@/data/api';

/** The answer of GET /api/catalog (server/catalog.ts). */
export type Item = { id: string; price: number | null; image: string | null; available: boolean; choice: string[] };
export type Card = { id: string; name: string; category: string; subcategory: string; image: string | null; options: string[]; items: Item[] };

export const canBuy = (i: Item): i is Item & { price: number } => i.available && i.price !== null;

export const useCatalog = create<{ cards: Card[] | null; failed: boolean; load: () => Promise<void> }>((set) => ({
  cards: null,
  failed: false,
  load: async () => {
    set({ failed: false });
    try {
      set({ cards: (await call('catalog')) as Card[] });
    } catch {
      set({ failed: true });
    }
  },
}));

export const MAX_QTY = 999;

type Basket = { qty: Record<string, number>; set: (id: string, qty: number) => void; clear: () => void };
/** Kept in the visitor's browser, so it is still there tomorrow. */
export const useBasket = create<Basket>()(persist((set) => ({
  qty: {},
  set: (id, qty) => set((s) => {
    const { [id]: _old, ...rest } = s.qty;
    return { qty: qty > 0 ? { ...rest, [id]: Math.min(qty, MAX_QTY) } : rest };
  }),
  clear: () => set({ qty: {} }),
}), { name: 'store_basket', storage: createJSONStorage(() => AsyncStorage), partialize: ({ qty }) => ({ qty }) }));

export type Line = { card: Card; item: Item & { price: number }; qty: number };

/** What is in the basket and can still be bought, in the shop's order and at today's prices. */
export function basketLines(cards: Card[] | null, qty: Record<string, number>): Line[] {
  return (cards ?? []).flatMap((card) => card.items.flatMap((item) => (qty[item.id] && canBuy(item) ? [{ card, item, qty: qty[item.id]! }] : [])));
}
export const totalOf = (lines: Line[]) => lines.reduce((n, l) => n + l.item.price * l.qty, 0);

/** The lowest price of the card, and whether some of its items cost more. */
export function priceRange(card: Card) {
  const prices = card.items.filter(canBuy).map((i) => i.price);
  const from = Math.min(...prices);
  return prices.length ? { from, more: prices.some((p) => p > from) } : null;
}

/**
 * The values left for each option once the ones before it are chosen, so nothing that does not exist can be picked.
 * Things that can be bought come before sold out ones when a choice has to be completed.
 */
export function pick(card: Card, chosen: string[]): { item: Item; values: string[][] } {
  let left = card.items;
  const values = card.options.map((_, i) => {
    const all = [...new Set(left.map((x) => x.choice[i]!))];
    const wanted = all.includes(chosen[i]!) ? chosen[i] : (left.find(canBuy) ?? left[0]!).choice[i];
    left = left.filter((x) => x.choice[i] === wanted);
    return all;
  });
  return { item: left.find(canBuy) ?? left[0]!, values };
}
