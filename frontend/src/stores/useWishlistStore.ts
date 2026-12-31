"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface WishlistState {
  productIds: string[];
  toggle: (productId: string) => boolean;
  has: (productId: string) => boolean;
}

export const useWishlistStore = create<WishlistState>()(
  persist(
    (set, get) => ({
      productIds: [],
      toggle: (productId) => {
        const exists = get().productIds.includes(productId);
        const nextIds = exists
          ? get().productIds.filter((id) => id !== productId)
          : [productId, ...get().productIds];
        set({ productIds: nextIds });

        // Persist to MongoDB automatically when customer has an active session (silent no-op for guests)
        if (typeof window !== "undefined") {
          fetch("/api/customer/wishlist/toggle", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ productId }),
          })
            .then(async (res) => {
              if (!res.ok) return;
              const data = await res.json();
              if (Array.isArray(data.productIds)) {
                set({ productIds: data.productIds });
              }
            })
            .catch(() => {});
        }
        return !exists;
      },
      has: (productId) => get().productIds.includes(productId),
    }),
    {
      name: "dekoy-wishlist",
    }
  )
);
