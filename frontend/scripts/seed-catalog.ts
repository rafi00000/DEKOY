import "dotenv/config";
import { connectToDatabase } from "../src/lib/mongodb";
import { HeroSettingsModel } from "../src/models/HeroSettings";
import { SiteSettingsModel } from "../src/models/SiteSettings";

/**
 * Ensures baseline SiteSettings and HeroSettings documents exist in MongoDB
 * without inserting mock products, categories, or hero slides.
 */
async function main() {
  await connectToDatabase();

  await SiteSettingsModel.findOneAndUpdate(
    { key: "default" },
    { $setOnInsert: { key: "default" } },
    { upsert: true }
  );

  await HeroSettingsModel.findOneAndUpdate(
    { key: "default" },
    { $setOnInsert: { key: "default", isEnabled: true, autoplayEnabled: true } },
    { upsert: true }
  );

  console.log("Baseline DEKOY settings verified in MongoDB.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
