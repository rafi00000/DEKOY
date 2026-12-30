require("dotenv").config();
const { connectToDb } = require("../src/db");
const {
  Category,
  Collection,
  HeroSettings,
  HeroSlide,
  Product,
  SiteSettings,
} = require("../src/models");

const CATEGORIES = [
  {
    name: "Hoodies",
    slug: "hoodies",
    description: "Heavyweight combed fleece & relaxed everyday layers.",
    image: "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85",
    imageAlt: "DEKOY Hoodies category",
    sortOrder: 0,
  },
  {
    name: "Shirts",
    slug: "shirts",
    description: "Crisp cotton, linen-blend, and relaxed Cuban-collar shirts.",
    image: "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=900&q=85",
    imageAlt: "DEKOY Shirts category",
    sortOrder: 1,
  },
  {
    name: "Polos",
    slug: "polos",
    description: "Structured piqué & knit polos built for warm weather.",
    image: "https://images.unsplash.com/photo-1626497764746-6dc36546b388?auto=format&fit=crop&w=900&q=85",
    imageAlt: "DEKOY Polos category",
    sortOrder: 2,
  },
  {
    name: "Womenswear",
    slug: "womenswear",
    description: "Upcoming & curated contemporary silhouettes for women.",
    image: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=900&q=85",
    imageAlt: "DEKOY Womenswear category",
    sortOrder: 3,
  },
  {
    name: "Essentials & Others",
    slug: "others",
    description: "Versatile overshirts, trousers, and everyday layers.",
    image: "https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=900&q=85",
    imageAlt: "DEKOY Essentials & Others category",
    sortOrder: 4,
  },
];

const COLLECTIONS = [
  {
    name: "New Arrivals",
    slug: "new-arrivals",
    eyebrow: "Just Landed",
    subtitle: "Freshly tailored hoodies, shirts & polos",
    description: "Our latest menswear and unisex releases crafted for calm everyday wear.",
    type: "curated",
    coverImage: "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=900&q=85",
    isFeatured: true,
    sortOrder: 0,
  },
  {
    name: "Best Sellers",
    slug: "best-sellers",
    eyebrow: "Most Loved",
    subtitle: "Signature pieces our community reaches for daily",
    description: "Proven fits and breathable fabrics tested in Dhaka's climate.",
    type: "curated",
    coverImage: "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85",
    isFeatured: true,
    sortOrder: 1,
  },
  {
    name: "The Bottle Green Edit",
    slug: "bottle-green-edit",
    eyebrow: "Signature Capsule",
    subtitle: "Deep botanical tones in organic cotton & piqué",
    description: "A tonal capsule anchored by DEKOY's signature Bottle Green.",
    type: "editorial",
    coverImage: "https://images.unsplash.com/photo-1516257984-b1b4d707412e?auto=format&fit=crop&w=900&q=85",
    isFeatured: true,
    sortOrder: 2,
  },
  {
    name: "Seasonal Archive Sale",
    slug: "sale",
    eyebrow: "Selected Markdowns",
    subtitle: "Genuine seasonal offers on signature staples",
    description: "Limited-run markdowns on selected menswear and essentials.",
    type: "sale",
    coverImage: "https://images.unsplash.com/photo-1626497764746-6dc36546b388?auto=format&fit=crop&w=900&q=85",
    isFeatured: false,
    sortOrder: 3,
  },
];

const PRODUCTS = [
  {
    name: "Atelier Heavyweight Hoodie",
    slug: "atelier-heavyweight-hoodie",
    shortDescription: "420 GSM combed French terry in signature Bottle Green.",
    description: "Cut for a relaxed architectural drape, the Atelier Heavyweight Hoodie pairs brushed interior softness with clean tonal rib cuffs.",
    fabricAndCare: {
      composition: "100% Combed Ring-Spun Cotton (420 GSM)",
      fit: "Relaxed dropped-shoulder fit.",
      care: ["Machine wash cold inside out", "Do not tumble dry"],
      modelInfo: "Model is 178 cm wearing size L",
    },
    priceMinor: 245000,
    compareAtPriceMinor: 285000,
    status: "active",
    badge: "Best Seller",
    images: [
      { publicId: "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85", alt: "Atelier Heavyweight Hoodie", sortOrder: 0 },
      { publicId: "https://images.unsplash.com/photo-1578768079052-aa76e52ff62e?auto=format&fit=crop&w=900&q=85", alt: "Atelier Heavyweight Hoodie detail", sortOrder: 1 },
    ],
    categorySlug: "hoodies",
    categoryName: "Hoodies",
    collectionSlugs: ["new-arrivals", "best-sellers", "bottle-green-edit", "sale"],
    variants: [
      { sku: "DKY-HD-01-BG-M", size: "M", color: "Bottle Green", colorHex: "#006A4E", stock: 12 },
      { sku: "DKY-HD-01-BG-L", size: "L", color: "Bottle Green", colorHex: "#006A4E", stock: 9 },
      { sku: "DKY-HD-01-CH-M", size: "M", color: "Charcoal", colorHex: "#202823", stock: 8 },
    ],
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
  },
  {
    name: "Dhaka Linen-Cotton Relaxed Shirt",
    slug: "dhaka-linen-cotton-relaxed-shirt",
    shortDescription: "Airy linen-cotton weave tailored for humid days.",
    description: "Woven from breathable linen and long-staple cotton, this camp-ready button-down drapes effortlessly.",
    fabricAndCare: { composition: "55% European Linen, 45% Organic Cotton", fit: "Tailored relaxed fit.", care: ["Gentle cold wash", "Line dry in shade"] },
    priceMinor: 185000,
    compareAtPriceMinor: null,
    status: "active",
    badge: "New",
    images: [
      { publicId: "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=900&q=85", alt: "Dhaka Linen-Cotton Relaxed Shirt", sortOrder: 0 },
    ],
    categorySlug: "shirts",
    categoryName: "Shirts",
    collectionSlugs: ["new-arrivals", "bottle-green-edit"],
    variants: [
      { sku: "DKY-SH-01-IV-M", size: "M", color: "Warm Ivory", colorHex: "#F8F7F2", stock: 14 },
      { sku: "DKY-SH-01-SG-L", size: "L", color: "Soft Sage", colorHex: "#DCE7DD", stock: 6 },
    ],
    isNewArrival: true,
    isBestSeller: false,
    isFeatured: true,
  },
  {
    name: "Mercerized Piqué Knit Polo",
    slug: "mercerized-pique-knit-polo",
    shortDescription: "Fine honeycomb piqué with matte horn-finish buttons.",
    description: "A refined everyday polo featuring a softly structured collar that holds its shape.",
    fabricAndCare: { composition: "100% Mercerized Combed Cotton Piqué (230 GSM)", fit: "Modern regular fit.", care: ["Machine wash cold gentle", "Dry flat"] },
    priceMinor: 145000,
    compareAtPriceMinor: 175000,
    status: "active",
    badge: null,
    images: [
      { publicId: "https://images.unsplash.com/photo-1626497764746-6dc36546b388?auto=format&fit=crop&w=900&q=85", alt: "Mercerized Piqué Knit Polo", sortOrder: 0 },
    ],
    categorySlug: "polos",
    categoryName: "Polos",
    collectionSlugs: ["best-sellers", "bottle-green-edit", "sale"],
    variants: [
      { sku: "DKY-PL-01-DF-M", size: "M", color: "Deep Forest", colorHex: "#003D2E", stock: 15 },
      { sku: "DKY-PL-01-SD-L", size: "L", color: "Muted Sand", colorHex: "#E8DFD0", stock: 5 },
    ],
    isNewArrival: false,
    isBestSeller: true,
    isFeatured: true,
  },
];

async function main() {
  await connectToDb();

  await SiteSettings.findOneAndUpdate(
    { key: "default" },
    {
      $setOnInsert: {
        key: "default",
        announcementEnabled: true,
        announcementText: "Cash on Delivery across Bangladesh — New Menswear Drop Live",
        announcementUrl: "/collections/new-arrivals",
        supportPhone: "01799-093453",
        supportEmail: "dekoybd@gmail.com",
        facebookUrl: "https://www.facebook.com/DekoyBD",
        supportEnabled: true,
      },
    },
    { upsert: true }
  );

  await HeroSettings.findOneAndUpdate(
    { key: "default" },
    { $setOnInsert: { key: "default", isEnabled: true, autoplayEnabled: true, autoplayIntervalMs: 6500 } },
    { upsert: true }
  );

  for (const cat of CATEGORIES) {
    await Category.findOneAndUpdate({ slug: cat.slug }, { $setOnInsert: { ...cat, isActive: true } }, { upsert: true });
  }
  for (const col of COLLECTIONS) {
    await Collection.findOneAndUpdate({ slug: col.slug }, { $setOnInsert: { ...col, isActive: true } }, { upsert: true });
  }
  for (const prod of PRODUCTS) {
    await Product.findOneAndUpdate({ slug: prod.slug }, { $setOnInsert: prod }, { upsert: true });
  }

  const count = await HeroSlide.countDocuments();
  if (count === 0) {
    await HeroSlide.insertMany([
      {
        internalName: "Menswear Core Launch",
        desktopImage: "https://images.unsplash.com/photo-1516257984-b1b4d707412e?auto=format&fit=crop&w=1800&q=85",
        mobileImage: "https://images.unsplash.com/photo-1516257984-b1b4d707412e?auto=format&fit=crop&w=900&q=85",
        imageAlt: "DEKOY menswear editorial",
        eyebrow: "DEKOY MENSWEAR",
        heading: "Tailored for\nQuiet Presence.",
        subtitle: "Breathable shirts, heavyweight hoodies, and structured polos designed in Dhaka.",
        primaryCtaLabel: "Shop Menswear",
        primaryCtaUrl: "/shop",
        secondaryCtaLabel: "Explore Collections",
        secondaryCtaUrl: "/collections",
        sortOrder: 0,
        isActive: true,
        publicationStatus: "published",
      },
      {
        internalName: "Botanical Fleece Edit",
        desktopImage: "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=1800&q=85",
        mobileImage: "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85",
        imageAlt: "DEKOY heavyweight hoodie",
        eyebrow: "SEASONAL DROP",
        heading: "Soft Weight.\nClean Silhouette.",
        subtitle: "420 GSM combed cotton fleece hoodies engineered for everyday comfort.",
        primaryCtaLabel: "Shop Hoodies",
        primaryCtaUrl: "/collections/hoodies",
        secondaryCtaLabel: "New Arrivals",
        secondaryCtaUrl: "/collections/new-arrivals",
        sortOrder: 1,
        isActive: true,
        publicationStatus: "published",
      },
    ]);
  }

  console.log("Backend catalog, hero slides, and site settings seeded.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
