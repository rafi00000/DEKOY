"use client";

import { create } from "zustand";
import type { CustomerProfileDTO } from "@/types/customer";
import { useWishlistStore } from "@/stores/useWishlistStore";

interface CustomerClientState {
  customer: CustomerProfileDTO | null;
  loaded: boolean;
  loading: boolean;
  refresh: () => Promise<CustomerProfileDTO | null>;
  setCustomer: (customer: CustomerProfileDTO | null) => void;
  clear: () => void;
}

export const useCustomerStore = create<CustomerClientState>()((set, get) => ({
  customer: null,
  loaded: false,
  loading: false,

  refresh: async () => {
    if (get().loading) return get().customer;
    set({ loading: true });
    try {
      const res = await fetch("/api/customer/auth/me", { cache: "no-store" });
      if (!res.ok) {
        set({ customer: null, loaded: true, loading: false });
        return null;
      }
      const data = await res.json();
      const customer = (data?.authenticated && data?.customer) ? (data.customer as CustomerProfileDTO) : null;
      set({ customer, loaded: true, loading: false });
      if (customer && Array.isArray(customer.wishlistProductIds)) {
        useWishlistStore.setState({ productIds: customer.wishlistProductIds });
      }
      return customer;
    } catch {
      set({ loaded: true, loading: false });
      return null;
    }
  },

  setCustomer: (customer) => {
    set({ customer, loaded: true });
    if (customer && Array.isArray(customer.wishlistProductIds)) {
      useWishlistStore.setState({ productIds: customer.wishlistProductIds });
    }
  },

  clear: () => set({ customer: null, loaded: true }),
}));
