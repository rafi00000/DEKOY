"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface CartItem {
  key: string; // `${productId}:${sku}`
  productId: string;
  productSlug: string;
  name: string;
  categoryName: string;
  sku: string;
  size: string;
  color: string;
  colorHex: string;
  image?: string;
  unitPriceMinor: number;
  quantity: number;
  maxStock: number;
}

interface CartState {
  items: CartItem[];
  promoCode: string | null;
  discountMinor: number;
  addItem: (item: Omit<CartItem, "key">) => void;
  updateQuantity: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  setPromo: (code: string | null, discountMinor: number) => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      promoCode: null,
      discountMinor: 0,

      addItem: (incoming) =>
        set((state) => {
          if (incoming.quantity <= 0 || incoming.maxStock <= 0) return state;
          const key = `${incoming.productId}:${incoming.sku}`;
          const existing = state.items.find((item) => item.key === key);

          if (existing) {
            const nextQty = Math.min(
              existing.quantity + incoming.quantity,
              incoming.maxStock,
              99
            );
            return {
              items: state.items.map((item) =>
                item.key === key
                  ? { ...item, quantity: nextQty, maxStock: incoming.maxStock }
                  : item
              ),
            };
          }

          const cappedQty = Math.min(incoming.quantity, incoming.maxStock, 99);
          return {
            items: [{ ...incoming, key, quantity: cappedQty }, ...state.items],
          };
        }),

      updateQuantity: (key, quantity) =>
        set((state) => {
          if (quantity <= 0) {
            return { items: state.items.filter((item) => item.key !== key) };
          }
          return {
            items: state.items.map((item) =>
              item.key === key
                ? { ...item, quantity: Math.min(quantity, item.maxStock, 99) }
                : item
            ),
          };
        }),

      removeItem: (key) =>
        set((state) => ({
          items: state.items.filter((item) => item.key !== key),
        })),

      clearCart: () => set({ items: [], promoCode: null, discountMinor: 0 }),

      setPromo: (promoCode, discountMinor) => set({ promoCode, discountMinor }),
    }),
    {
      name: "dekoy-cart",
      partialize: (state) => ({
        items: state.items,
        promoCode: state.promoCode,
        discountMinor: state.discountMinor,
      }),
    }
  )
);

export function selectCartCount(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function selectCartSubtotalMinor(items: CartItem[]): number {
  return items.reduce(
    (sum, item) => sum + item.unitPriceMinor * item.quantity,
    0
  );
}
