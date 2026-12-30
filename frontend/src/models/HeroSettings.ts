import mongoose, { Schema, type InferSchemaType } from "mongoose";

const HeroSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    isEnabled: { type: Boolean, default: true },
    autoplayEnabled: { type: Boolean, default: true },
    autoplayIntervalMs: { type: Number, min: 4000, max: 12000, default: 6500 },
    fallbackHeading: {
      type: String,
      default: "Tailored for\nQuiet Presence.",
      trim: true,
    },
    fallbackSubtitle: {
      type: String,
      default:
        "Contemporary hoodies, shirts, and polos crafted in breathable fabrics for everyday ease.",
      trim: true,
    },
    fallbackCtaLabel: { type: String, default: "Shop Collection", trim: true },
    fallbackCtaUrl: { type: String, default: "/shop", trim: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { timestamps: true }
);

export type HeroSettingsDocument = InferSchemaType<typeof HeroSettingsSchema>;

export const HeroSettingsModel =
  mongoose.models.HeroSettings ||
  mongoose.model("HeroSettings", HeroSettingsSchema);
