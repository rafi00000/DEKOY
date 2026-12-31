"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useUiStore } from "@/stores/useUiStore";

const CartDrawer = dynamic(
  () => import("@/features/cart/CartDrawer").then((m) => m.CartDrawer),
  { ssr: false }
);

/**
 * Defers loading CartDrawer + Radix Sheet dialog code until the user actually
 * opens the shopping bag for the first time, keeping initial storefront JS lean.
 */
export function LazyCartDrawer() {
  const isCartOpen = useUiStore((s) => s.isCartOpen);
  const [hasOpened, setHasOpened] = useState(false);

  if (isCartOpen && !hasOpened) {
    setHasOpened(true);
  }

  if (!isCartOpen && !hasOpened) {
    return null;
  }

  return <CartDrawer />;
}
