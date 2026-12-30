import "dotenv/config";
import { connectToDatabase } from "../src/lib/mongodb";
import { CategoryModel } from "../src/models/Category";
import { CollectionModel } from "../src/models/Collection";
import { ProductModel } from "../src/models/Product";
import { HeroSettingsModel } from "../src/models/HeroSettings";
import { HeroSlideModel } from "../src/models/HeroSlide";
import { SiteSettingsModel } from "../src/models/SiteSettings";
import {
  FALLBACK_CATEGORIES,
  FALLBACK_COLLECTIONS,
  FALLBACK_HERO_SETTINGS,
  FALLBACK_HERO_SLIDES,
  FALLBACK_PRODUCTS,
  FALLBACK_SITE_SETTINGS,
} from "../src/data/fallbackCatalog";

async function main() {
  await connectToDatabase();

  await SiteSettingsModel.findOneAndUpdate(
    { key: "default" },
    { $setOnInsert: { key: "default", ...FALLBACK_SITE_SETTINGS } },
    { upsert: true }
  );

  await HeroSettingsModel.findOneAndUpdate(
    { key: "default" },
    { $setOnInsert: { key: "default", ...FALLBACK_HERO_SETTINGS } },
    { upsert: true }
  );

  for (const cat of FALLBACK_CATEGORIES) {
    await CategoryModel.findOneAndUpdate(
      { slug: cat.slug },
      {
        $setOnInsert: {
          name: cat.name,
          slug: cat.slug,
          description: cat.description,
          image: cat.image,
          imageAlt: cat.imageAlt,
          sortOrder: cat.sortOrder,
          isActive: true,
        },
      },
      { upsert: true }
    );
  }

  for (const col of FALLBACK_COLLECTIONS) {
    await CollectionModel.findOneAndUpdate(
      { slug: col.slug },
      {
        $setOnInsert: {
          name: col.name,
          slug: col.slug,
          eyebrow: col.eyebrow,
          subtitle: col.subtitle,
          description: col.description,
          type: col.type,
          coverImage: col.coverImage,
          isFeatured: col.isFeatured,
          isActive: true,
        },
      },
      { upsert: true }
    );
  }

  for (const prod of FALLBACK_PRODUCTS) {
    await ProductModel.findOneAndUpdate(
      { slug: prod.slug },
      {
        $setOnInsert: {
          name: prod.name,
          slug: prod.slug,
          shortDescription: prod.shortDescription,
          description: prod.description,
          fabricAndCare: prod.fabricAndCare,
          priceMinor: prod.priceMinor,
          compareAtPriceMinor: prod.compareAtPriceMinor,
          status: prod.status,
          badge: prod.badge,
          images: prod.images,
          categorySlug: prod.categorySlug,
          categoryName: prod.categoryName,
          collectionSlugs: prod.collectionSlugs,
          variants: prod.variants,
          sizeGuideKey: prod.sizeGuideKey,
          isNewArrival: prod.isNewArrival,
          isBestSeller: prod.isBestSeller,
          isFeatured: prod.isFeatured,
        },
      },
      { upsert: true }
    );
  }

  const slideCount = await HeroSlideModel.countDocuments();
  if (slideCount === 0) {
    await HeroSlideModel.insertMany(
      FALLBACK_HERO_SLIDES.map((s) => ({
        internalName: s.internalName,
        desktopImage: s.desktopImage,
        mobileImage: s.mobileImage,
        imageAlt: s.imageAlt,
        eyebrow: s.eyebrow,
        heading: s.heading,
        subtitle: s.subtitle,
        primaryCtaLabel: s.primaryCtaLabel,
        primaryCtaUrl: s.primaryCtaUrl,
        secondaryCtaLabel: s.secondaryCtaLabel,
        secondaryCtaUrl: s.secondaryCtaUrl,
        textAlignment: s.textAlignment,
        textColor: s.textColor,
        overlayColor: s.overlayColor,
        overlayOpacity: s.overlayOpacity,
        desktopFocalPoint: s.desktopFocalPoint,
        mobileFocalPoint: s.mobileFocalPoint,
        sortOrder: s.sortOrder,
        isActive: s.isActive,
        publicationStatus: s.publicationStatus,
      }))
    );
  }

  console.log("DEKOY catalog, hero slides, and site settings seeded.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
