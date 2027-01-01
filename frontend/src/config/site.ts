export const SITE_CONFIG = {
  name: "DEKOY",
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://dekoybd.com",
} as const;

export const COMMERCE_CONFIG = {
  currencyCode: "BDT",
  currencySymbol: "৳",
  minorUnitFactor: 100, // 1 BDT = 100 paisa
} as const;
