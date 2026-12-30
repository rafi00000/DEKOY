import mongoose, { Schema } from "mongoose";

const CollectionSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    eyebrow: { type: String, default: "" },
    subtitle: { type: String, default: "" },
    description: { type: String, default: "" },
    type: {
      type: String,
      enum: ["editorial", "seasonal", "curated", "sale"],
      default: "curated",
    },
    coverImage: { type: String, default: "" },
    desktopBannerImage: { type: String, default: "" },
    mobileBannerImage: { type: String, default: "" },
    sortOrder: { type: Number, default: 0 },
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

CollectionSchema.index({ isActive: 1, sortOrder: 1 });

export const CollectionModel =
  mongoose.models.Collection || mongoose.model("Collection", CollectionSchema);
