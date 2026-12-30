import { COMMERCE_CONFIG } from "@/config/site";

/**
 * Format integer minor units (paisa) into BDT display string.
 * Stored as integer minor units everywhere to prevent floating-point rounding bugs.
 * Example: 185000 -> "৳1,850" (or "৳1,850.50" if non-zero paisa).
 */
export function formatMoney(amountMinor: number): string {
  const safeMinor = Number.isFinite(amountMinor) ? Math.round(amountMinor) : 0;
  const factor = COMMERCE_CONFIG.minorUnitFactor;
  const major = safeMinor / factor;
  const isWhole = safeMinor % factor === 0;

  const formatted = new Intl.NumberFormat("en-BD", {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(major);

  return `${COMMERCE_CONFIG.currencySymbol}${formatted}`;
}

export function discountPercent(
  priceMinor: number,
  compareAtPriceMinor?: number | null
): number {
  if (!compareAtPriceMinor || compareAtPriceMinor <= priceMinor) return 0;
  return Math.round(((compareAtPriceMinor - priceMinor) / compareAtPriceMinor) * 100);
}
