"use client";

import { useEffect } from "react";
import { useCartStore } from "@/stores/useCartStore";
import { useBuyNowStore } from "@/stores/useBuyNowStore";
import { useWishlistStore } from "@/stores/useWishlistStore";

const STORE_EPOCH_KEY = "dekoy:store-epoch";

/**
 * Watches the server-side storeEpoch (incremented on every database reset).
 * If a visitor's browser holds cart, Buy Now, wishlist, recently-viewed, or
 * last-order data from an earlier epoch, it clears obsolete client state cleanly.
 */
export function StoreEpochGuard({ storeEpoch }: { storeEpoch: number }) {
  useEffect(() => {
    if (!Number.isFinite(storeEpoch) || storeEpoch < 1) return;
    try {
      const raw = window.localStorage.getItem(STORE_EPOCH_KEY);
      if (raw !== null) {
        const prevEpoch = Number(raw);
        if (Number.isFinite(prevEpoch) && prevEpoch < storeEpoch) {
          useCartStore.getState().clearCart();
          useBuyNowStore.getState().clear();
          useWishlistStore.setState({ productIds: [] });
          window.localStorage.removeItem("dekoy:recently-viewed");
          window.sessionStorage.removeItem("dekoy:last-order");
        }
      }
      window.localStorage.setItem(STORE_EPOCH_KEY, String(storeEpoch));
    } catch {
      // Ignore storage quota / private-browsing errors
    }
  }, [storeEpoch]);

  return null;
}
