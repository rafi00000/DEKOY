export const SITE_CONFIG = {
  name: "DEKOY",
  tagline: "Calm essentials, tailored for everyday presence.",
  description:
    "DEKOY is a contemporary Bangladesh fashion label crafting soothing, everyday menswear, womenswear, and elevated essentials.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://dekoybd.com",
  location: "Dhaka, Bangladesh",
  phone: "01799-093453",
  email: "dekoybd@gmail.com",
  facebookUrl: "https://www.facebook.com/DekoyBD",
} as const;

export const COMMERCE_CONFIG = {
  currencyCode: "BDT",
  currencySymbol: "৳",
  minorUnitFactor: 100, // 1 BDT = 100 paisa
  shippingNote: "Delivery charges confirmed on order confirmation.",
  defaultShippingMinor: 0, // Shipping configuration deferred per Phase 0 approval
  paymentMethods: [
    {
      code: "cod",
      label: "Cash on Delivery (COD)",
      description: "Pay in cash upon receiving your parcel anywhere in Bangladesh.",
      isMock: true,
      isActive: true,
    },
  ],
} as const;

export const SIZE_GUIDE_CHARTS = {
  tops: {
    title: "Hoodies, Shirts & Polos (Inches)",
    columns: ["Size", "Chest", "Length", "Shoulder"],
    rows: [
      ["S", "38", "27", "17.5"],
      ["M", "40", "28", "18.5"],
      ["L", "42", "29", "19.5"],
      ["XL", "44", "30", "20.5"],
      ["XXL", "46", "31", "21.5"],
    ],
  },
} as const;
