import type {
  CategoryDTO,
  CollectionDTO,
  HeroSettingsDTO,
  HeroSlideDTO,
  ProductDTO,
  SiteSettingsDTO,
} from "@/types/storefront";

/**
 * Fallback/seed catalog used both by `scripts/seed-catalog.ts` and as a safe
 * baseline when MongoDB is not yet connected locally.
 * Audience: Everyone (no innerwear). Launching with Menswear (Hoodies, Shirts, Polos)
 * plus Womenswear and Others categories ready for expansion.
 * Currency: BDT (minor unit = paisa, 100 paisa = 1 BDT).
 */
export const FALLBACK_SITE_SETTINGS: SiteSettingsDTO = {
  announcementEnabled: true,
  announcementText: "Cash on Delivery across Bangladesh — New Menswear Drop Live",
  announcementUrl: "/collections/new-arrivals",
  supportPhone: "01799-093453",
  supportEmail: "dekoybd@gmail.com",
  facebookUrl: "https://www.facebook.com/DekoyBD",
  supportEnabled: true,
};

export const FALLBACK_HERO_SETTINGS: HeroSettingsDTO = {
  isEnabled: true,
  autoplayEnabled: true,
  autoplayIntervalMs: 6500,
  fallbackHeading: "Tailored for\nQuiet Presence.",
  fallbackSubtitle:
    "Contemporary hoodies, shirts, and polos crafted in breathable fabrics for everyday ease.",
  fallbackCtaLabel: "Shop Collection",
  fallbackCtaUrl: "/shop",
};

export const FALLBACK_HERO_SLIDES: HeroSlideDTO[] = [
  {
    id: "fallback-slide-1",
    internalName: "Menswear Core Launch",
    desktopImage:
      "https://images.unsplash.com/photo-1516257984-b1b4d707412e?auto=format&fit=crop&w=1800&q=85",
    mobileImage:
      "https://images.unsplash.com/photo-1516257984-b1b4d707412e?auto=format&fit=crop&w=900&q=85",
    imageAlt: "Model wearing DEKOY contemporary menswear layers in soft studio light",
    eyebrow: "DEKOY MENSWEAR",
    heading: "Tailored for\nQuiet Presence.",
    subtitle:
      "Breathable shirts, heavyweight hoodies, and structured polos designed in Dhaka.",
    primaryCtaLabel: "Shop Menswear",
    primaryCtaUrl: "/shop",
    secondaryCtaLabel: "Explore Collections",
    secondaryCtaUrl: "/collections",
    textAlignment: "left",
    textColor: "#F8F7F2",
    overlayColor: "#003D2E",
    overlayOpacity: 48,
    desktopFocalPoint: { x: 50, y: 30 },
    mobileFocalPoint: { x: 50, y: 25 },
    sortOrder: 0,
    isActive: true,
    publicationStatus: "published",
  },
  {
    id: "fallback-slide-2",
    internalName: "Botanical Knit & Fleece Edit",
    desktopImage:
      "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=1800&q=85",
    mobileImage:
      "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85",
    imageAlt: "DEKOY heavyweight cotton hoodie in deep organic tone",
    eyebrow: "SEASONAL DROP",
    heading: "Soft Weight.\nClean Silhouette.",
    subtitle:
      "420 GSM combed cotton fleece hoodies engineered for comfort from morning to dusk.",
    primaryCtaLabel: "Shop Hoodies",
    primaryCtaUrl: "/collections/hoodies",
    secondaryCtaLabel: "New Arrivals",
    secondaryCtaUrl: "/collections/new-arrivals",
    textAlignment: "left",
    textColor: "#F8F7F2",
    overlayColor: "#003D2E",
    overlayOpacity: 50,
    desktopFocalPoint: { x: 50, y: 35 },
    mobileFocalPoint: { x: 50, y: 30 },
    sortOrder: 1,
    isActive: true,
    publicationStatus: "published",
  },
];

export const FALLBACK_CATEGORIES: CategoryDTO[] = [
  {
    id: "cat-hoodies",
    name: "Hoodies",
    slug: "hoodies",
    description: "Heavyweight combed fleece & relaxed everyday layers.",
    image:
      "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85",
    imageAlt: "DEKOY Hoodies category",
    sortOrder: 0,
  },
  {
    id: "cat-shirts",
    name: "Shirts",
    slug: "shirts",
    description: "Crisp cotton, linen-blend, and relaxed Cuban-collar shirts.",
    image:
      "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=900&q=85",
    imageAlt: "DEKOY Shirts category",
    sortOrder: 1,
  },
  {
    id: "cat-polos",
    name: "Polos",
    slug: "polos",
    description: "Structured piqué & knit polos built for warm weather.",
    image:
      "https://images.unsplash.com/photo-1626497764746-6dc36546b388?auto=format&fit=crop&w=900&q=85",
    imageAlt: "DEKOY Polos category",
    sortOrder: 2,
  },
  {
    id: "cat-womenswear",
    name: "Womenswear",
    slug: "womenswear",
    description: "Upcoming & curated contemporary silhouettes for women.",
    image:
      "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=900&q=85",
    imageAlt: "DEKOY Womenswear category",
    sortOrder: 3,
  },
  {
    id: "cat-others",
    name: "Essentials & Others",
    slug: "others",
    description: "Versatile overshirts, trousers, and everyday layers.",
    image:
      "https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=900&q=85",
    imageAlt: "DEKOY Essentials & Others category",
    sortOrder: 4,
  },
];

export const FALLBACK_COLLECTIONS: CollectionDTO[] = [
  {
    id: "col-new",
    name: "New Arrivals",
    slug: "new-arrivals",
    eyebrow: "Just Landed",
    subtitle: "Freshly tailored hoodies, shirts & polos",
    description: "Our latest menswear and unisex releases crafted for calm everyday wear.",
    type: "curated",
    coverImage:
      "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=900&q=85",
    isFeatured: true,
  },
  {
    id: "col-best",
    name: "Best Sellers",
    slug: "best-sellers",
    eyebrow: "Most Loved",
    subtitle: "Signature pieces our community reaches for daily",
    description: "Proven fits and breathable fabrics tested in Dhaka's climate.",
    type: "curated",
    coverImage:
      "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85",
    isFeatured: true,
  },
  {
    id: "col-organic-edit",
    name: "The Bottle Green Edit",
    slug: "bottle-green-edit",
    eyebrow: "Signature Capsule",
    subtitle: "Deep botanical tones in organic cotton & piqué",
    description: "A tonal capsule anchored by DEKOY's signature Bottle Green.",
    type: "editorial",
    coverImage:
      "https://images.unsplash.com/photo-1516257984-b1b4d707412e?auto=format&fit=crop&w=900&q=85",
    isFeatured: true,
  },
  {
    id: "col-sale",
    name: "Seasonal Archive Sale",
    slug: "sale",
    eyebrow: "Selected Markdowns",
    subtitle: "Genuine seasonal offers on signature staples",
    description: "Limited-run markdowns on selected menswear and essentials.",
    type: "sale",
    coverImage:
      "https://images.unsplash.com/photo-1626497764746-6dc36546b388?auto=format&fit=crop&w=900&q=85",
    isFeatured: false,
  },
];

export const FALLBACK_PRODUCTS: ProductDTO[] = [
  {
    id: "prod-1",
    name: "Atelier Heavyweight Hoodie",
    slug: "atelier-heavyweight-hoodie",
    shortDescription: "420 GSM combed French terry in signature Bottle Green.",
    description:
      "Cut for a relaxed architectural drape, the Atelier Heavyweight Hoodie pairs brushed interior softness with clean tonal rib cuffs and a structured double-lined hood.",
    fabricAndCare: {
      composition: "100% Combed Ring-Spun Cotton (420 GSM)",
      fit: "Relaxed dropped-shoulder fit. Take your usual size.",
      care: ["Machine wash cold inside out", "Do not tumble dry", "Steam or iron on low"],
      modelInfo: "Model is 178 cm wearing size L",
    },
    priceMinor: 245000,
    compareAtPriceMinor: 285000,
    status: "active",
    badge: "Best Seller",
    images: [
      {
        publicId:
          "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85",
        alt: "Atelier Heavyweight Hoodie front view",
        color: "Bottle Green",
        sortOrder: 0,
      },
      {
        publicId:
          "https://images.unsplash.com/photo-1578768079052-aa76e52ff62e?auto=format&fit=crop&w=900&q=85",
        alt: "Atelier Heavyweight Hoodie detail view",
        color: "Charcoal",
        sortOrder: 1,
      },
    ],
    categorySlug: "hoodies",
    categoryName: "Hoodies",
    collectionSlugs: ["new-arrivals", "best-sellers", "bottle-green-edit", "sale"],
    variants: [
      { sku: "DKY-HD-01-BG-M", size: "M", color: "Bottle Green", colorHex: "#006A4E", stock: 12 },
      { sku: "DKY-HD-01-BG-L", size: "L", color: "Bottle Green", colorHex: "#006A4E", stock: 9 },
      { sku: "DKY-HD-01-BG-XL", size: "XL", color: "Bottle Green", colorHex: "#006A4E", stock: 5 },
      { sku: "DKY-HD-01-CH-M", size: "M", color: "Charcoal", colorHex: "#202823", stock: 8 },
      { sku: "DKY-HD-01-CH-L", size: "L", color: "Charcoal", colorHex: "#202823", stock: 0 },
    ],
    sizeGuideKey: "tops",
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
  },
  {
    id: "prod-2",
    name: "Dhaka Linen-Cotton Relaxed Shirt",
    slug: "dhaka-linen-cotton-relaxed-shirt",
    shortDescription: "Airy linen-cotton weave tailored for humid days.",
    description:
      "Woven from breathable linen and long-staple cotton, this camp-ready button-down drapes effortlessly over trousers or layered open.",
    fabricAndCare: {
      composition: "55% European Linen, 45% Organic Cotton",
      fit: "Tailored relaxed fit with side-seam gussets.",
      care: ["Gentle cold wash", "Line dry in shade", "Warm iron while damp"],
      modelInfo: "Model is 180 cm wearing size M",
    },
    priceMinor: 185000,
    compareAtPriceMinor: null,
    status: "active",
    badge: "New",
    images: [
      {
        publicId:
          "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=900&q=85",
        alt: "Dhaka Linen-Cotton Relaxed Shirt in Warm Ivory",
        color: "Warm Ivory",
        sortOrder: 0,
      },
      {
        publicId:
          "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=900&q=85",
        alt: "Dhaka Linen-Cotton Relaxed Shirt collar detail",
        color: "Soft Sage",
        sortOrder: 1,
      },
    ],
    categorySlug: "shirts",
    categoryName: "Shirts",
    collectionSlugs: ["new-arrivals", "bottle-green-edit"],
    variants: [
      { sku: "DKY-SH-01-IV-S", size: "S", color: "Warm Ivory", colorHex: "#F8F7F2", stock: 7 },
      { sku: "DKY-SH-01-IV-M", size: "M", color: "Warm Ivory", colorHex: "#F8F7F2", stock: 14 },
      { sku: "DKY-SH-01-IV-L", size: "L", color: "Warm Ivory", colorHex: "#F8F7F2", stock: 10 },
      { sku: "DKY-SH-01-SG-M", size: "M", color: "Soft Sage", colorHex: "#DCE7DD", stock: 6 },
      { sku: "DKY-SH-01-SG-L", size: "L", color: "Soft Sage", colorHex: "#DCE7DD", stock: 4 },
    ],
    sizeGuideKey: "tops",
    isNewArrival: true,
    isBestSeller: false,
    isFeatured: true,
  },
  {
    id: "prod-3",
    name: "Mercerized Piqué Knit Polo",
    slug: "mercerized-pique-knit-polo",
    shortDescription: "Fine honeycomb piqué with matte horn-finish buttons.",
    description:
      "A refined everyday polo featuring a softly structured collar that holds its shape under blazers or on its own.",
    fabricAndCare: {
      composition: "100% Mercerized Combed Cotton Piqué (230 GSM)",
      fit: "Clean modern regular fit.",
      care: ["Machine wash cold gentle", "Dry flat to preserve collar shape"],
      modelInfo: "Model is 177 cm wearing size M",
    },
    priceMinor: 145000,
    compareAtPriceMinor: 175000,
    status: "active",
    badge: null,
    images: [
      {
        publicId:
          "https://images.unsplash.com/photo-1626497764746-6dc36546b388?auto=format&fit=crop&w=900&q=85",
        alt: "Mercerized Piqué Knit Polo",
        color: "Deep Forest",
        sortOrder: 0,
      },
      {
        publicId:
          "https://images.unsplash.com/photo-1586363104862-3a5e2ab60d99?auto=format&fit=crop&w=900&q=85",
        alt: "Mercerized Piqué Knit Polo in Muted Sand",
        color: "Muted Sand",
        sortOrder: 1,
      },
    ],
    categorySlug: "polos",
    categoryName: "Polos",
    collectionSlugs: ["best-sellers", "bottle-green-edit", "sale"],
    variants: [
      { sku: "DKY-PL-01-DF-S", size: "S", color: "Deep Forest", colorHex: "#003D2E", stock: 10 },
      { sku: "DKY-PL-01-DF-M", size: "M", color: "Deep Forest", colorHex: "#003D2E", stock: 15 },
      { sku: "DKY-PL-01-DF-L", size: "L", color: "Deep Forest", colorHex: "#003D2E", stock: 11 },
      { sku: "DKY-PL-01-SD-M", size: "M", color: "Muted Sand", colorHex: "#E8DFD0", stock: 9 },
      { sku: "DKY-PL-01-SD-L", size: "L", color: "Muted Sand", colorHex: "#E8DFD0", stock: 5 },
    ],
    sizeGuideKey: "tops",
    isNewArrival: false,
    isBestSeller: true,
    isFeatured: true,
  },
  {
    id: "prod-4",
    name: "Brushed Oxford Everyday Shirt",
    slug: "brushed-oxford-everyday-shirt",
    shortDescription: "Peached organic Oxford cotton in Muted Sand.",
    description:
      "Garment-washed for an immediately broken-in handfeel. Finished with single-needle side seams and subtle locker loop.",
    fabricAndCare: {
      composition: "100% Organic Oxford Cotton",
      fit: "Classic straight cut.",
      care: ["Wash cold", "Hang dry", "Low iron"],
    },
    priceMinor: 169000,
    compareAtPriceMinor: null,
    status: "active",
    badge: "New",
    images: [
      {
        publicId:
          "https://images.unsplash.com/photo-1603252109303-2751441dd157?auto=format&fit=crop&w=900&q=85",
        alt: "Brushed Oxford Everyday Shirt",
        color: "Muted Sand",
        sortOrder: 0,
      },
      {
        publicId:
          "https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=900&q=85",
        alt: "Brushed Oxford Everyday Shirt detail",
        color: "Warm Ivory",
        sortOrder: 1,
      },
    ],
    categorySlug: "shirts",
    categoryName: "Shirts",
    collectionSlugs: ["new-arrivals", "best-sellers"],
    variants: [
      { sku: "DKY-SH-02-SD-M", size: "M", color: "Muted Sand", colorHex: "#E8DFD0", stock: 12 },
      { sku: "DKY-SH-02-SD-L", size: "L", color: "Muted Sand", colorHex: "#E8DFD0", stock: 8 },
      { sku: "DKY-SH-02-SD-XL", size: "XL", color: "Muted Sand", colorHex: "#E8DFD0", stock: 6 },
      { sku: "DKY-SH-02-IV-M", size: "M", color: "Warm Ivory", colorHex: "#F8F7F2", stock: 7 },
    ],
    sizeGuideKey: "tops",
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: false,
  },
  {
    id: "prod-5",
    name: "Zip-Placket Waffle Knit Polo",
    slug: "zip-placket-waffle-knit-polo",
    shortDescription: "Textured open-collar polo with concealed zip placket.",
    description:
      "Knitted in a breathable micro-waffle texture that transitions smoothly from studio hours to evening coffee.",
    fabricAndCare: {
      composition: "100% Combed Cotton Knit",
      fit: "Relaxed modern fit.",
      care: ["Cold hand wash or gentle cycle", "Dry flat"],
    },
    priceMinor: 165000,
    compareAtPriceMinor: 195000,
    status: "active",
    badge: null,
    images: [
      {
        publicId:
          "https://images.unsplash.com/photo-1586363104862-3a5e2ab60d99?auto=format&fit=crop&w=900&q=85",
        alt: "Zip-Placket Waffle Knit Polo",
        color: "Charcoal",
        sortOrder: 0,
      },
    ],
    categorySlug: "polos",
    categoryName: "Polos",
    collectionSlugs: ["sale", "new-arrivals"],
    variants: [
      { sku: "DKY-PL-02-CH-M", size: "M", color: "Charcoal", colorHex: "#202823", stock: 9 },
      { sku: "DKY-PL-02-CH-L", size: "L", color: "Charcoal", colorHex: "#202823", stock: 6 },
      { sku: "DKY-PL-02-CH-XL", size: "XL", color: "Charcoal", colorHex: "#202823", stock: 3 },
    ],
    sizeGuideKey: "tops",
    isNewArrival: true,
    isBestSeller: false,
    isFeatured: true,
  },
  {
    id: "prod-6",
    name: "Boxy Garment-Dyed Pullover Hoodie",
    slug: "boxy-garment-dyed-pullover-hoodie",
    shortDescription: "Softly faded sage fleece with minimal tonal embroidery.",
    description:
      "A slightly cropped boxy silhouette dyed in small batches for an organic matte finish and zero-twist loopback comfort.",
    fabricAndCare: {
      composition: "100% Organic Cotton Loopback (380 GSM)",
      fit: "Boxy relaxed fit.",
      care: ["Wash with similar colors", "Line dry"],
    },
    priceMinor: 229000,
    compareAtPriceMinor: null,
    status: "active",
    badge: "Limited",
    images: [
      {
        publicId:
          "https://images.unsplash.com/photo-1578768079052-aa76e52ff62e?auto=format&fit=crop&w=900&q=85",
        alt: "Boxy Garment-Dyed Pullover Hoodie",
        color: "Soft Sage",
        sortOrder: 0,
      },
    ],
    categorySlug: "hoodies",
    categoryName: "Hoodies",
    collectionSlugs: ["best-sellers", "bottle-green-edit"],
    variants: [
      { sku: "DKY-HD-02-SG-S", size: "S", color: "Soft Sage", colorHex: "#DCE7DD", stock: 5 },
      { sku: "DKY-HD-02-SG-M", size: "M", color: "Soft Sage", colorHex: "#DCE7DD", stock: 10 },
      { sku: "DKY-HD-02-SG-L", size: "L", color: "Soft Sage", colorHex: "#DCE7DD", stock: 4 },
    ],
    sizeGuideKey: "tops",
    isNewArrival: false,
    isBestSeller: true,
    isFeatured: true,
  },
  {
    id: "prod-7",
    name: "Draped Poplin Overshirt (Womenswear)",
    slug: "draped-poplin-overshirt-womenswear",
    shortDescription: "Fluid longline poplin layer designed for effortless styling.",
    description:
      "Part of our expanding Womenswear line — crisp organic cotton poplin with dropped shoulders and curved hem.",
    fabricAndCare: {
      composition: "100% Organic Cotton Poplin",
      fit: "Fluid oversized fit.",
      care: ["Cold gentle wash", "Steam on low"],
    },
    priceMinor: 195000,
    compareAtPriceMinor: null,
    status: "active",
    badge: "Womenswear",
    images: [
      {
        publicId:
          "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=900&q=85",
        alt: "Draped Poplin Overshirt Womenswear",
        color: "Warm Ivory",
        sortOrder: 0,
      },
    ],
    categorySlug: "womenswear",
    categoryName: "Womenswear",
    collectionSlugs: ["new-arrivals"],
    variants: [
      { sku: "DKY-WM-01-IV-S", size: "S", color: "Warm Ivory", colorHex: "#F8F7F2", stock: 8 },
      { sku: "DKY-WM-01-IV-M", size: "M", color: "Warm Ivory", colorHex: "#F8F7F2", stock: 7 },
    ],
    sizeGuideKey: "tops",
    isNewArrival: true,
    isBestSeller: false,
    isFeatured: true,
  },
  {
    id: "prod-8",
    name: "Twill Utility Overshirt",
    slug: "twill-utility-overshirt",
    shortDescription: "Mid-weight brushed twill outer layer for transitional evenings.",
    description:
      "Designed to sit cleanly over tees or Oxford shirts with concealed chest pockets and corozo-inspired buttons.",
    fabricAndCare: {
      composition: "100% Brushed Cotton Twill",
      fit: "Structured layering fit.",
      care: ["Cold wash", "Hang dry"],
    },
    priceMinor: 259000,
    compareAtPriceMinor: 299000,
    status: "active",
    badge: null,
    images: [
      {
        publicId:
          "https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=900&q=85",
        alt: "Twill Utility Overshirt",
        color: "Bottle Green",
        sortOrder: 0,
      },
    ],
    categorySlug: "others",
    categoryName: "Essentials & Others",
    collectionSlugs: ["best-sellers", "sale", "bottle-green-edit"],
    variants: [
      { sku: "DKY-OT-01-BG-M", size: "M", color: "Bottle Green", colorHex: "#006A4E", stock: 0 },
      { sku: "DKY-OT-01-BG-L", size: "L", color: "Bottle Green", colorHex: "#006A4E", stock: 0 },
    ],
    sizeGuideKey: "tops",
    isNewArrival: false,
    isBestSeller: true,
    isFeatured: false,
  },
];
