export interface FocalPoint {
  x: number;
  y: number;
}

export interface SeoMetadataDTO {
  title?: string;
  description?: string;
}

export interface HeroSlideDTO {
  id: string;
  internalName: string;
  desktopImage: string;
  mobileImage?: string | null;
  imageAlt: string;
  eyebrow?: string;
  heading: string;
  subtitle?: string;
  primaryCtaLabel: string;
  primaryCtaUrl: string;
  secondaryCtaLabel?: string;
  secondaryCtaUrl?: string;
  textAlignment: "left" | "center" | "right";
  textColor: string;
  overlayColor: string;
  overlayOpacity: number;
  desktopFocalPoint: FocalPoint;
  mobileFocalPoint: FocalPoint;
  sortOrder: number;
  isActive: boolean;
  publicationStatus: "draft" | "published";
  startsAt?: string | null;
  endsAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface HeroSettingsDTO {
  layout?: "split" | "full";
  isEnabled: boolean;
  autoplayEnabled: boolean;
  autoplayIntervalMs: number;
  fallbackHeading: string;
  fallbackSubtitle: string;
  fallbackCtaLabel: string;
  fallbackCtaUrl: string;
}

export interface CategoryDTO {
  id: string;
  name: string;
  slug: string;
  parentId?: string | null;
  description?: string;
  image?: string;
  imageAlt?: string;
  productCount?: number;
  subcategoryCount?: number;
  sortOrder: number;
  isActive?: boolean;
  isFeatured?: boolean;
  seo?: SeoMetadataDTO;
}

export interface CollectionDTO {
  id: string;
  name: string;
  slug: string;
  eyebrow?: string;
  subtitle?: string;
  description?: string;
  type: "editorial" | "seasonal" | "curated" | "sale";
  coverImage?: string;
  desktopBannerImage?: string;
  mobileBannerImage?: string;
  productCount?: number;
  isAutomatic?: boolean;
  sortOrder?: number;
  isActive?: boolean;
  isFeatured: boolean;
  seo?: SeoMetadataDTO;
}

export interface ProductVariantDTO {
  sku: string;
  size: string;
  color: string;
  colorHex: string;
  stock: number;
  reservedStock?: number;
  priceOverrideMinor?: number | null;
  costPriceMinor?: number | null;
  image?: string | null;
}

export interface ProductImageDTO {
  publicId: string;
  alt: string;
  color?: string;
  sortOrder: number;
}

export interface ProductDTO {
  id: string;
  name: string;
  slug: string;
  shortDescription?: string;
  description: string;
  fabricAndCare?: {
    composition?: string;
    fit?: string;
    care?: string[];
    modelInfo?: string;
  };
  priceMinor: number;
  compareAtPriceMinor?: number | null;
  costPriceMinor?: number;
  status: "draft" | "active" | "archived";
  badge?: string | null;
  images: ProductImageDTO[];
  categorySlug: string;
  categoryName: string;
  collectionSlugs: string[];
  tags?: string[];
  relatedProductIds?: string[];
  variants: ProductVariantDTO[];
  sizeGuideKey?: string;
  lowStockThreshold?: number;
  seo?: SeoMetadataDTO;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isFeatured: boolean;
  qualifyingUnitsSold?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface DeliveryZoneDTO {
  name: string;
  feeMinor: number;
  estimatedDays: string;
  isActive: boolean;
}

export interface PaymentMethodConfigDTO {
  code: string;
  label: string;
  description: string;
  isActive: boolean;
}

export interface InvoiceConfigDTO {
  businessName: string;
  address: string;
  footerNote: string;
}

export interface HomepageSectionConfigDTO {
  key: string;
  label: string;
  visible: boolean;
  sortOrder: number;
}

export interface SizeGuideDTO {
  key: string;
  title: string;
  note?: string;
  columns: string[];
  rows: string[][];
}

export type StorefrontPageKey = "about" | "contact" | "faq" | "privacy" | "terms" | "shipping";
export type StorefrontPageContent = { title: string; body: string; description: string };
export type StorefrontLink = { label: string; href: string };
export interface StorefrontContent {
  siteTitle?: string;
  siteDescription?: string;
  tagline?: string;
  location?: string;
  editorialCollectionSlug?: string;
  brandStoryImage?: string;
  shopEyebrow?: string;
  shopTitle?: string;
  shopDescription?: string;
  navigation?: StorefrontLink[] | null;
  footerLinks?: StorefrontLink[] | null;
  pages?: Partial<Record<StorefrontPageKey, StorefrontPageContent | null>>;
}

export interface SiteSettingsDTO {
  storeEpoch?: number;
  storeName?: string;
  currencyCode?: string;
  currencySymbol?: string;
  timezone?: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementUrl?: string;
  supportPhone: string;
  supportEmail: string;
  facebookUrl: string;
  instagramUrl?: string;
  supportEnabled: boolean;
  lowStockThreshold?: number;
  freeDeliveryThresholdMinor?: number;
  deliveryZones?: DeliveryZoneDTO[];
  paymentMethods?: PaymentMethodConfigDTO[];
  invoiceConfig?: InvoiceConfigDTO;
  returnPolicy?: string;
  cancellationPolicy?: string;
  sizeGuides?: SizeGuideDTO[];
  homepageSections?: HomepageSectionConfigDTO[];
  storefrontContent?: StorefrontContent;
}
