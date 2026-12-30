"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { CartItem } from "@/stores/useCartStore";

interface BuyNowState {
  item: CartItem | null;
  setItem: (item: Omit<CartItem, "key">) => void;
  clear: () => void;
}

export const useBuyNowStore = create<BuyNowState>()(
  persist(
    (set) => ({
      item: null,
      setItem: (incoming) =>
        set({
          item: {
            ...incoming,
            key: `${incoming.productId}:${incoming.sku}`,
            quantity: Math.max(1, Math.min(incoming.quantity, incoming.maxStock, 20)),
          },
        }),
      clear: () => set({ item: null }),
    }),
    {
      name: "dekoy-buy-now",
      storage: createJSONStorage(() => sessionStorage),
    }
  )
);
