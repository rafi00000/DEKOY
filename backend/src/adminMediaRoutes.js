/**
 * DEKOY Admin Media Upload, Signed Direct Cloudinary & Safe Cleanup Routes (/admin/media)
 *
 * Flow:
 *  1. Preferred: Browser optimizes image to WebP -> POST /admin/media/sign -> direct signed
 *     browser upload to Cloudinary -> POST /admin/media/confirm (server verifies with Cloudinary API
 *     and stores Media metadata in MongoDB).
 *  2. Fallback: POST /admin/media/upload -> Sharp server-side adaptive WebP optimization ->
 *     Cloudinary upload -> verified Media metadata saved in MongoDB.
 *
 * Security:
 *  - Protected by verifyAdmin + requireDb in backend/index.js.
 *  - Never exposes CLOUDINARY_API_SECRET to browser.
 *  - Private authenticated delivery for return_evidence.
 *  - Orphan cleanup strictly verifies zero DB references & protects brand/system assets.
 */

const express = require("express");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const { z } = require("zod");
const {
  AuditLog,
  Category,
  Collection,
  HeroSlide,
  Media,
  Product,
  ReturnRequest,
} = require("./models");
const {
  MAX_INPUT_BYTES,
  computeSavingsPercent,
  getPresetConfig,
  optimizeImageBuffer,
} = require("./imageOptimizationService");
const { isProtectedMediaAsset } = require("./databaseResetService");

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const uploadBuckets = new Map();
function allowMediaOp(key, max = 40, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const entry = uploadBuckets.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  uploadBuckets.set(key, entry);
  return entry.count <= max;
}

function isCloudinaryReady() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function getBaseFolder() {
  return String(process.env.CLOUDINARY_FOLDER || "dekoy").replace(/^\/+|\/+$/g, "");
}

function buildPresetFolder(preset) {
  return `${getBaseFolder()}/${preset.folderSuffix}`;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_INPUT_BYTES },
});

// 1. Issue signed direct upload parameters for browser -> Cloudinary
const signSchema = z.object({
  preset: z
    .enum([
      "product",
      "hero_desktop",
      "hero_mobile",
      "category",
      "collection",
      "banner",
      "return_evidence",
    ])
    .default("product"),
  optimizedBytes: z.number().int().min(1).max(MAX_INPUT_BYTES).optional(),
  format: z.enum(["webp", "png", "jpeg", "jpg"]).optional().default("webp"),
});

router.post(
  "/sign",
  route(async (req, res) => {
    if (!allowMediaOp(`media-sign:${req.admin?.sub || req.ip}`, 60, 15 * 60 * 1000)) {
      return res.status(429).json({ message: "Too many upload requests. Please wait a moment." });
    }
    if (!isCloudinaryReady()) {
      return res.status(503).json({
        configured: false,
        message: "Cloudinary is not configured on the server.",
      });
    }

    const parsed = signSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid upload signature parameters." });
    }

    const preset = getPresetConfig(parsed.data.preset);
    if (
      parsed.data.optimizedBytes &&
      parsed.data.optimizedBytes > preset.maxUploadedBytes
    ) {
      return res.status(400).json({
        message: `Optimized image exceeds the ${Math.round(preset.maxUploadedBytes / (1024 * 1024) * 10) / 10} MB upload cap for ${preset.label}.`,
      });
    }

    const folder = buildPresetFolder(preset);
    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = {
      allowed_formats: "webp,png,jpg,jpeg",
      folder,
      timestamp,
      type: preset.cloudinaryType,
    };

    const signature = cloudinary.utils.api_sign_request(
      paramsToSign,
      process.env.CLOUDINARY_API_SECRET
    );

    res.setHeader("Cache-Control", "no-store");
    res.json({
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
      apiKey: process.env.CLOUDINARY_API_KEY,
      signature,
      timestamp,
      folder,
      type: preset.cloudinaryType,
      accessMode: preset.accessMode,
      allowedFormats: paramsToSign.allowed_formats,
      preset: preset.key,
    });
  })
);

// 2. Verify signed direct Cloudinary upload server-side & save verified metadata
const confirmSchema = z.object({
  publicId: z.string().trim().min(3).max(240),
  preset: z
    .enum([
      "product",
      "hero_desktop",
      "hero_mobile",
      "category",
      "collection",
      "banner",
      "return_evidence",
    ])
    .default("product"),
  originalBytes: z.number().int().min(0).optional().default(0),
  alt: z.string().trim().max(240).optional().default(""),
});

router.post(
  "/confirm",
  route(async (req, res) => {
    if (!isCloudinaryReady()) {
      return res.status(503).json({ message: "Cloudinary is not configured on the server." });
    }
    const parsed = confirmSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid upload confirmation payload." });
    }

    const preset = getPresetConfig(parsed.data.preset);
    const expectedPrefix = `${buildPresetFolder(preset)}/`;
    if (!parsed.data.publicId.startsWith(expectedPrefix)) {
      return res.status(400).json({
        message: "Uploaded asset does not match the authorized DEKOY destination folder.",
      });
    }

    // Server-side verification directly against Cloudinary Admin API (never trusts client metadata alone!)
    let resource;
    try {
      resource = await cloudinary.api.resource(parsed.data.publicId, {
        resource_type: "image",
        type: preset.cloudinaryType,
      });
    } catch {
      return res.status(400).json({
        message: "Could not verify uploaded image with Cloudinary.",
      });
    }

    const verifiedBytes = Number(resource.bytes || 0);
    const originalBytes = parsed.data.originalBytes || verifiedBytes;
    const savingsPercent = computeSavingsPercent(originalBytes, verifiedBytes);

    const mediaDoc = await Media.findOneAndUpdate(
      { publicId: resource.public_id },
      {
        $set: {
          publicId: resource.public_id,
          secureUrl: resource.secure_url,
          folder: buildPresetFolder(preset),
          preset: preset.key,
          accessMode: preset.accessMode,
          width: Number(resource.width || 0),
          height: Number(resource.height || 0),
          format: String(resource.format || "webp"),
          bytes: verifiedBytes,
          originalBytes,
          savingsPercent,
          alt: parsed.data.alt,
          uploadedBy: req.admin.sub,
        },
      },
      { upsert: true, new: true }
    );

    res.status(201).json({
      publicId: mediaDoc.publicId,
      secureUrl: mediaDoc.secureUrl,
      folder: mediaDoc.folder,
      preset: mediaDoc.preset,
      accessMode: mediaDoc.accessMode,
      width: mediaDoc.width,
      height: mediaDoc.height,
      format: mediaDoc.format,
      bytes: mediaDoc.bytes,
      originalBytes: mediaDoc.originalBytes,
      savingsPercent: mediaDoc.savingsPercent,
      verified: true,
    });
  })
);

// 3. Server-side Sharp optimization fallback + Cloudinary upload
router.post(
  "/upload",
  upload.single("file"),
  route(async (req, res) => {
    if (!allowMediaOp(`media-upload:${req.admin?.sub || req.ip}`, 40, 15 * 60 * 1000)) {
      return res.status(429).json({ message: "Too many uploads. Please wait a few minutes." });
    }
    if (!isCloudinaryReady()) {
      return res.status(503).json({ message: "Cloudinary not configured" });
    }
    if (!req.file) {
      return res.status(400).json({ message: "Image file is required." });
    }

    const preset = getPresetConfig(req.body?.preset || "product");
    const reportedOriginalBytes = Number(req.body?.originalBytes || 0);
    const alt = String(req.body?.alt || "").trim().slice(0, 240);

    // Optimize on server with Sharp (skips re-encoding if browser already sent an optimized WebP!)
    let optimized;
    try {
      optimized = await optimizeImageBuffer(req.file.buffer, preset.key);
    } catch (err) {
      return res.status(err.status || 400).json({
        message: err.message || "Invalid or corrupted image file.",
      });
    }

    const folder = buildPresetFolder(preset);
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: "image",
          type: preset.cloudinaryType,
          format: optimized.format === "jpeg" ? "jpg" : optimized.format,
          overwrite: false,
        },
        (err, r) => (err || !r ? reject(err || new Error("Cloudinary upload failed")) : resolve(r))
      );
      stream.end(optimized.buffer);
    });

    const originalBytes =
      reportedOriginalBytes > 0 ? reportedOriginalBytes : optimized.originalBytes;
    const finalBytes = Number(result.bytes || optimized.optimizedBytes);
    const savingsPercent = computeSavingsPercent(originalBytes, finalBytes);

    await Media.create({
      publicId: result.public_id,
      secureUrl: result.secure_url,
      folder,
      preset: preset.key,
      accessMode: preset.accessMode,
      width: Number(result.width || optimized.width),
      height: Number(result.height || optimized.height),
      format: String(result.format || optimized.format),
      bytes: finalBytes,
      originalBytes,
      savingsPercent,
      alt,
      uploadedBy: req.admin.sub,
    });

    res.status(201).json({
      publicId: result.public_id,
      secureUrl: result.secure_url,
      folder,
      preset: preset.key,
      accessMode: preset.accessMode,
      width: Number(result.width || optimized.width),
      height: Number(result.height || optimized.height),
      format: String(result.format || optimized.format),
      bytes: finalBytes,
      originalBytes,
      savingsPercent,
      verified: true,
    });
  })
);

// 4. Safe orphan asset cleanup (verifies zero DB references and protects brand/system assets)
router.delete(
  "/asset",
  route(async (req, res) => {
    const publicId = String(req.body?.publicId || req.query?.publicId || "").trim();
    if (!publicId) return res.status(400).json({ message: "publicId is required." });

    if (isProtectedMediaAsset(publicId, getBaseFolder())) {
      return res.status(403).json({ message: "Protected brand or system assets cannot be deleted." });
    }

    const [prodRef, catRef, colRef, slideRef, retRef] = await Promise.all([
      Product.exists({
        $or: [{ "images.publicId": publicId }, { "variants.image": publicId }],
      }),
      Category.exists({ image: publicId }),
      Collection.exists({ coverImage: publicId }),
      HeroSlide.exists({ $or: [{ desktopImage: publicId }, { mobileImage: publicId }] }),
      ReturnRequest.exists({ images: publicId }),
    ]);

    if (prodRef || catRef || colRef || slideRef || retRef) {
      return res.status(409).json({
        message: "This media asset is currently referenced by store content and cannot be deleted.",
      });
    }

    const mediaDoc = await Media.findOne({ publicId });
    if (isCloudinaryReady()) {
      await cloudinary.uploader
        .destroy(publicId, {
          resource_type: "image",
          type: mediaDoc?.accessMode === "authenticated" ? "authenticated" : "upload",
        })
        .catch(() => {});
    }
    await Media.deleteOne({ publicId });

    await AuditLog.create({
      entityType: "media",
      entityId: publicId,
      action: "delete_orphan_media",
      actorId: String(req.admin?.sub || ""),
      actorEmail: req.admin?.email || "admin",
      summary: `Removed unreferenced media asset ${publicId}`,
    }).catch(() => {});

    res.json({ ok: true, publicId });
  })
);

module.exports = router;
