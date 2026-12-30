import mongoose, { Schema, type InferSchemaType } from "mongoose";

const FocalPointSchema = new Schema(
  {
    x: { type: Number, min: 0, max: 100, default: 50 },
    y: { type: Number, min: 0, max: 100, default: 50 },
  },
  { _id: false }
);

const HeroSlideSchema = new Schema(
  {
    internalName: { type: String, required: true, trim: true, maxlength: 120 },
    desktopImage: { type: String, required: true, trim: true },
    mobileImage: { type: String, default: null, trim: true },
    imageAlt: { type: String, required: true, trim: true, maxlength: 240 },
    eyebrow: { type: String, default: "", trim: true, maxlength: 80 },
    heading: { type: String, required: true, trim: true, maxlength: 180 },
    subtitle: { type: String, default: "", trim: true, maxlength: 360 },
    primaryCtaLabel: { type: String, required: true, trim: true, maxlength: 60 },
    primaryCtaUrl: { type: String, required: true, trim: true, maxlength: 300 },
    secondaryCtaLabel: { type: String, default: "", trim: true, maxlength: 60 },
    secondaryCtaUrl: { type: String, default: "", trim: true, maxlength: 300 },
    textAlignment: {
      type: String,
      enum: ["left", "center", "right"],
      default: "left",
    },
    textColor: { type: String, default: "#F8F7F2", trim: true },
    overlayColor: { type: String, default: "#003D2E", trim: true },
    overlayOpacity: { type: Number, min: 0, max: 85, default: 45 },
    desktopFocalPoint: { type: FocalPointSchema, default: () => ({ x: 50, y: 50 }) },
    mobileFocalPoint: { type: FocalPointSchema, default: () => ({ x: 50, y: 35 }) },
    sortOrder: { type: Number, required: true, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
    publicationStatus: {
      type: String,
      enum: ["draft", "published"],
      default: "draft",
    },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { timestamps: true }
);

HeroSlideSchema.index({ publicationStatus: 1, isActive: 1, sortOrder: 1 });
HeroSlideSchema.index({ startsAt: 1, endsAt: 1 });
HeroSlideSchema.index({ sortOrder: 1, updatedAt: -1 });

export type HeroSlideDocument = InferSchemaType<typeof HeroSlideSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const HeroSlideModel =
  mongoose.models.HeroSlide || mongoose.model("HeroSlide", HeroSlideSchema);
