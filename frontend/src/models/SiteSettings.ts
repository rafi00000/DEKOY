import mongoose, { Schema } from "mongoose";

const SiteSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    announcementEnabled: { type: Boolean, default: true },
    announcementText: { type: String, default: "" },
    announcementUrl: { type: String, default: "" },
    supportPhone: { type: String, default: "01799-093453" },
    supportEmail: { type: String, default: "dekoybd@gmail.com" },
    facebookUrl: { type: String, default: "https://www.facebook.com/DekoyBD" },
    supportEnabled: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const SiteSettingsModel =
  mongoose.models.SiteSettings ||
  mongoose.model("SiteSettings", SiteSettingsSchema);
