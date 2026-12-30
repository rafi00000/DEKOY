import mongoose, { Schema } from "mongoose";

const MediaSchema = new Schema(
  {
    publicId: { type: String, required: true, unique: true, trim: true },
    secureUrl: { type: String, required: true, trim: true },
    folder: { type: String, default: "dekoy" },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    format: { type: String, default: "" },
    bytes: { type: Number, default: 0 },
    alt: { type: String, default: "" },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { timestamps: true }
);

export const MediaModel =
  mongoose.models.Media || mongoose.model("Media", MediaSchema);
