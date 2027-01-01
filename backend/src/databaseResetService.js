/**
 * DEKOY Secure Database Reset & Fresh Start Service
 *
 * Security & Integrity Guarantees:
 * - Explicit collection allowlist ONLY — never executes dropDatabase().
 * - Preserves Admin accounts, password hashes, AuditLog, DatabaseResetLog, SystemState, and all DB indexes.
 * - Requires admin auth + bcrypt password verification + exact "RESET DATABASE" phrase + acknowledgement.
 * - Enforces production environment opt-in (ALLOW_PRODUCTION_DB_RESET=true) and verified backup requirement.
 * - Uses concurrent reset mutex + temporary maintenance mode to block concurrent checkouts/writes.
 * - Handles optional Cloudinary unused media cleanup separately AFTER DB reset, protecting brand/system assets.
 * - Supports dependency injection of models/services for isolated unit & integration testing.
 */

const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const defaultModels = require("./models");

const REQUIRED_CONFIRMATION_PHRASE = "RESET DATABASE";
const BACKUP_TTL_MS = 60 * 60 * 1000; // 60 minutes

const PROTECTED_COLLECTIONS = [
  { key: "admins", label: "Admin Accounts & Credentials" },
  { key: "auditlogs", label: "Security Audit Logs" },
  { key: "databaseresetlogs", label: "Database Reset Audit History" },
  { key: "systemstates", label: "System Configuration & Locks" },
];

const PROTECTED_MEDIA_PATTERNS = [
  /^brand\//i,
  /\/brand\//i,
  /dekoy-mark/i,
  /dekoy-lockup/i,
  /dekoy-wordmark/i,
  /^system\//i,
  /\/system\//i,
  /logo/i,
];

function buildAllowlist(models) {
  const list = [
    { key: "products", label: "Products & Variants", model: models.Product },
    { key: "categories", label: "Categories & Subcategories", model: models.Category },
    { key: "collections", label: "Collections", model: models.Collection },
    { key: "orders", label: "Orders, COD Payments & Settlements", model: models.Order },
    { key: "returnrequests", label: "Returns & Exchanges", model: models.ReturnRequest },
    { key: "inventorymovements", label: "Inventory Movement History", model: models.InventoryMovement },
    { key: "financialentries", label: "Income, Expenses & Financial Ledger", model: models.FinancialEntry },
    { key: "shareholders", label: "Shareholders & Ownership Records", model: models.Shareholder },
    { key: "coupons", label: "Discounts & Coupons", model: models.Coupon },
    { key: "heroslides", label: "Hero Banners & CMS Slides", model: models.HeroSlide },
    { key: "counters", label: "Order, Customer & Return Sequence Counters", model: models.Counter },
  ];
  if (models.Customer) {
    list.push({
      key: "customers",
      label: "Customer Accounts, Addresses & Wishlists",
      model: models.Customer,
    });
  }
  if (models.CustomerSession) {
    list.push({
      key: "customersessions",
      label: "Customer Active Sessions",
      model: models.CustomerSession,
    });
  }
  if (models.CustomerAuthToken) {
    list.push({
      key: "customerauthtokens",
      label: "Customer Verification & Reset Tokens",
      model: models.CustomerAuthToken,
    });
  }
  if (models.Review) {
    list.push({
      key: "reviews",
      label: "Product Reviews",
      model: models.Review,
    });
  }
  return list;
}

function getDefaultSiteSettings(nextEpoch = 1) {
  return {
    key: "default",
    storeEpoch: nextEpoch,
    storeName: "DEKOY",
    currencyCode: "BDT",
    currencySymbol: "৳",
    timezone: "Asia/Dhaka",
    announcementEnabled: false,
    announcementText: "",
    announcementUrl: "",
    supportPhone: "01799-093453",
    supportEmail: "dekoybd@gmail.com",
    facebookUrl: "https://www.facebook.com/DekoyBD",
    instagramUrl: "",
    supportEnabled: true,
    lowStockThreshold: 5,
    freeDeliveryThresholdMinor: 0,
    deliveryZones: [
      { name: "Inside Dhaka", feeMinor: 8000, estimatedDays: "1-2 days", isActive: true },
      { name: "Outside Dhaka", feeMinor: 15000, estimatedDays: "3-5 days", isActive: true },
    ],
    paymentMethods: [
      {
        code: "cod",
        label: "Cash on Delivery",
        description: "Pay when you receive your order.",
        isActive: true,
      },
    ],
    invoiceConfig: {
      businessName: "DEKOY",
      address: "Dhaka, Bangladesh",
      footerNote: "Thank you for choosing DEKOY.",
    },
    returnPolicy: "7-day easy size exchange on unworn items with original tags.",
    cancellationPolicy: "Orders may be cancelled prior to dispatch.",
    homepageSections: [
      { key: "hero", label: "Dynamic Hero", visible: true, sortOrder: 0 },
      { key: "categories", label: "Shop by Category", visible: true, sortOrder: 1 },
      { key: "new_arrivals", label: "New Arrivals", visible: true, sortOrder: 2 },
      { key: "editorial", label: "Featured Editorial", visible: true, sortOrder: 3 },
      { key: "best_sellers", label: "Best Sellers", visible: true, sortOrder: 4 },
      { key: "seasonal_archive", label: "Seasonal Archive", visible: true, sortOrder: 5 },
      { key: "brand_story", label: "Brand Story", visible: true, sortOrder: 6 },
      { key: "trust_strip", label: "Trust & Commitments", visible: true, sortOrder: 7 },
    ],
  };
}

function getDefaultHeroSettings() {
  return {
    key: "default",
    layout: "split",
    isEnabled: true,
    autoplayEnabled: true,
    autoplayIntervalMs: 8000,
    fallbackHeading: "Tailored for\nQuiet Presence.",
    fallbackSubtitle:
      "Contemporary hoodies, shirts, and polos crafted in breathable fabrics for everyday ease.",
    fallbackCtaLabel: "Shop Collection",
    fallbackCtaUrl: "/shop",
    updatedBy: null,
  };
}

function isProductionEnvironment(env = process.env) {
  const candidates = [env.APP_ENV, env.NODE_ENV, env.VERCEL_ENV]
    .filter(Boolean)
    .map((v) => String(v).toLowerCase().trim());
  return candidates.includes("production");
}

function getEnvironmentMeta(env = process.env, conn = mongoose.connection) {
  const isProd = isProductionEnvironment(env);
  const rawEnv = String(env.APP_ENV || env.VERCEL_ENV || env.NODE_ENV || "development").toLowerCase();
  const environment = isProd
    ? "production"
    : rawEnv === "staging" || rawEnv === "preview"
      ? "staging"
      : "development";
  // Expose database identifier ONLY — never expose connection string, host, user, or password
  const databaseName = String(conn?.name || "").trim();
  const devResetEnabled = String(env.ALLOW_DEV_DB_RESET || "").toLowerCase() === "true";
  const allowedDevDbs = String(env.RESET_ALLOWED_DB_NAMES || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const dbAllowlisted = Boolean(databaseName) && allowedDevDbs.includes(databaseName);
  const backupRequired = true;
  const cloudinaryConfigured = Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
  );
  const cloudinaryFolder = String(env.CLOUDINARY_FOLDER || "dekoy").replace(/^\/+|\/+$/g, "");

  let resetAllowedInEnvironment = false;
  let disabledReason = "";

  if (isProd) {
    disabledReason = "Database reset is permanently disabled in production environments.";
  } else if (!devResetEnabled) {
    disabledReason =
      "Database reset is disabled. Set ALLOW_DEV_DB_RESET=true on a local development server to enable.";
  } else if (!databaseName) {
    disabledReason = "Target database name could not be verified.";
  } else if (!dbAllowlisted) {
    disabledReason = `Target database "${databaseName}" is not in RESET_ALLOWED_DB_NAMES. Explicitly allowlist safe development database names only.`;
  } else {
    resetAllowedInEnvironment = true;
  }

  return {
    environment,
    databaseName: databaseName || "unverified",
    productionResetEnabled: false,
    devResetEnabled,
    dbAllowlisted,
    resetAllowedInEnvironment,
    disabledReason,
    backupRequired,
    cloudinaryConfigured,
    cloudinaryFolder,
  };
}

function isProtectedMediaAsset(publicId, allowedFolderPrefix = "dekoy") {
  const id = String(publicId || "").trim();
  if (!id) return true;
  if (PROTECTED_MEDIA_PATTERNS.some((rx) => rx.test(id))) return true;
  // Must strictly live inside DEKOY's designated folder prefix
  const normalizedPrefix = `${String(allowedFolderPrefix || "dekoy").replace(/\/+$/, "")}/`;
  if (!id.startsWith(normalizedPrefix)) return true;
  return false;
}

function computeBackupChecksum(dataPayload) {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(dataPayload))
    .digest("hex");
}

function verifyBackupIntegrity(backupPayload) {
  if (!backupPayload || !backupPayload.backupId || !backupPayload.checksum || !backupPayload.data) {
    return { valid: false, message: "Backup payload is missing required fields." };
  }
  const expected = computeBackupChecksum(backupPayload.data);
  if (expected !== backupPayload.checksum) {
    return { valid: false, message: "Backup checksum mismatch — file may be corrupted." };
  }
  return { valid: true, backupId: backupPayload.backupId };
}

// Runtime in-memory maintenance flag + verified backup registry (fast-path guard)
let localMaintenanceMode = false;
const verifiedBackups = new Map();

function isMaintenanceModeActive() {
  return localMaintenanceMode;
}

function setLocalMaintenanceMode(active) {
  localMaintenanceMode = Boolean(active);
}

function registerVerifiedBackup(backupId, meta) {
  verifiedBackups.set(backupId, { ...meta, createdAtMs: Date.now() });
}

function isBackupVerified(backupId, databaseName) {
  if (!backupId) return false;
  const entry = verifiedBackups.get(String(backupId));
  if (!entry) return false;
  if (Date.now() - entry.createdAtMs > BACKUP_TTL_MS) {
    verifiedBackups.delete(String(backupId));
    return false;
  }
  if (databaseName && entry.databaseName !== databaseName) return false;
  return true;
}

async function getResetOverview({
  models = defaultModels,
  env = process.env,
  conn = mongoose.connection,
} = {}) {
  const allowlist = buildAllowlist(models);
  const envMeta = getEnvironmentMeta(env, conn);

  const countPromises = allowlist.map(async (item) => ({
    collectionName: item.key,
    label: item.label,
    count: await item.model.countDocuments({}),
  }));

  const [counts, mediaCount, adminCount, stateDoc, recentResets] = await Promise.all([
    Promise.all(countPromises),
    models.Media ? models.Media.countDocuments({}) : Promise.resolve(0),
    models.Admin.countDocuments({}),
    models.SystemState.findOne({ key: "default" }).lean(),
    models.DatabaseResetLog.find({}).sort({ createdAt: -1 }).limit(15).lean(),
  ]);

  const totalRecords = counts.reduce((sum, c) => sum + c.count, 0);

  return {
    ...envMeta,
    resetInProgress: Boolean(localMaintenanceMode || stateDoc?.resetInProgress),
    storeEpoch: stateDoc?.storeEpoch || 1,
    adminAccountCount: adminCount,
    uploadedMediaCount: mediaCount,
    totalRecords,
    collections: counts,
    protectedCollections: PROTECTED_COLLECTIONS,
    recentResets: recentResets.map((r) => ({
      id: r._id.toString(),
      adminEmail: r.adminEmail,
      environment: r.environment,
      databaseName: r.databaseName,
      totalDeletedCount: r.totalDeletedCount,
      affectedCollections: r.affectedCollections || [],
      backupRef: r.backupRef || "",
      deleteUnusedMedia: Boolean(r.deleteUnusedMedia),
      mediaDeletedCount: r.mediaDeletedCount || 0,
      mediaCleanupFailures: r.mediaCleanupFailures || [],
      outcome: r.outcome,
      errorMessage: r.errorMessage || "",
      startedAt: r.startedAt,
      completedAt: r.completedAt,
    })),
  };
}

async function createDatabaseBackup({
  admin,
  models = defaultModels,
  env = process.env,
  conn = mongoose.connection,
} = {}) {
  const allowlist = buildAllowlist(models);
  const envMeta = getEnvironmentMeta(env, conn);

  const data = {};
  const counts = {};
  for (const item of allowlist) {
    const docs = await item.model.find({}).lean();
    data[item.key] = docs;
    counts[item.key] = docs.length;
  }
  const [siteSettings, heroSettings] = await Promise.all([
    models.SiteSettings.findOne({ key: "default" }).lean(),
    models.HeroSettings.findOne({ key: "default" }).lean(),
  ]);
  data.sitesettings = siteSettings ? [siteSettings] : [];
  data.herosettings = heroSettings ? [heroSettings] : [];

  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const backupId = `BKP-${stamp}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const checksum = computeBackupChecksum(data);

  registerVerifiedBackup(backupId, {
    databaseName: envMeta.databaseName,
    environment: envMeta.environment,
    checksum,
    adminId: String(admin?.sub || ""),
  });

  await models.AuditLog.create({
    entityType: "system",
    entityId: backupId,
    action: "database_backup",
    actorId: String(admin?.sub || ""),
    actorEmail: admin?.email || "admin",
    summary: `Created verified pre-reset backup ${backupId} (${envMeta.environment}/${envMeta.databaseName})`,
  }).catch(() => {});

  return {
    backupId,
    checksum,
    environment: envMeta.environment,
    databaseName: envMeta.databaseName,
    createdAt: new Date().toISOString(),
    counts,
    data,
  };
}

async function restoreFromBackup({
  backupPayload,
  models = defaultModels,
} = {}) {
  const verification = verifyBackupIntegrity(backupPayload);
  if (!verification.valid) {
    throw Object.assign(new Error(verification.message), { status: 400 });
  }
  const allowlist = buildAllowlist(models);
  const restoredCounts = {};

  for (const item of allowlist) {
    const docs = Array.isArray(backupPayload.data[item.key])
      ? backupPayload.data[item.key]
      : [];
    await item.model.deleteMany({});
    if (docs.length > 0) {
      await item.model.insertMany(docs);
    }
    restoredCounts[item.key] = docs.length;
  }

  if (Array.isArray(backupPayload.data.sitesettings) && backupPayload.data.sitesettings[0]) {
    await models.SiteSettings.findOneAndUpdate(
      { key: "default" },
      { $set: backupPayload.data.sitesettings[0] },
      { upsert: true }
    );
  }
  if (Array.isArray(backupPayload.data.herosettings) && backupPayload.data.herosettings[0]) {
    await models.HeroSettings.findOneAndUpdate(
      { key: "default" },
      { $set: backupPayload.data.herosettings[0] },
      { upsert: true }
    );
  }

  return { ok: true, backupId: backupPayload.backupId, restoredCounts };
}

/**
 * Executes a verified, locked, auditable database reset across allowlisted business collections.
 */
async function executeDatabaseReset({
  admin,
  confirmationPhrase,
  password,
  acknowledged,
  deleteUnusedMedia = false,
  backupId = "",
  idempotencyKey = "",
  models = defaultModels,
  env = process.env,
  conn = mongoose.connection,
  cloudinaryClient = null,
} = {}) {
  const envMeta = getEnvironmentMeta(env, conn);

  // 1. Admin authentication check
  if (!admin || !admin.sub) {
    throw Object.assign(new Error("Unauthorized admin request."), { status: 401 });
  }

  // 2. Environment & target database allowlist safety gate
  if (!envMeta.resetAllowedInEnvironment) {
    throw Object.assign(
      new Error(
        envMeta.disabledReason ||
          "Database reset is disabled in this environment."
      ),
      { status: 403 }
    );
  }

  // 3. Server-side confirmation phrase & acknowledgement validation
  if (confirmationPhrase !== REQUIRED_CONFIRMATION_PHRASE) {
    throw Object.assign(
      new Error(`Confirmation phrase must match "${REQUIRED_CONFIRMATION_PHRASE}" exactly.`),
      { status: 400 }
    );
  }
  if (acknowledged !== true) {
    throw Object.assign(
      new Error("You must acknowledge that this action is permanent and cannot be undone."),
      { status: 400 }
    );
  }
  if (!password || typeof password !== "string") {
    throw Object.assign(new Error("Current admin password is required."), { status: 400 });
  }

  // 4. Verify current admin password securely via bcrypt (never store/log/return password!)
  const adminDoc = await models.Admin.findById(admin.sub);
  if (!adminDoc || !adminDoc.isActive) {
    throw Object.assign(new Error("Admin account not found or inactive."), { status: 401 });
  }
  const passwordValid = await bcrypt.compare(password, adminDoc.passwordHash);
  if (!passwordValid) {
    await models.AuditLog.create({
      entityType: "system",
      entityId: "database-reset",
      action: "reset_rejected_password",
      actorId: adminDoc._id.toString(),
      actorEmail: adminDoc.email,
      summary: "Rejected database reset attempt due to incorrect password",
    }).catch(() => {});
    throw Object.assign(new Error("Incorrect admin password."), { status: 401 });
  }

  // 5. Verified backup requirement
  if (envMeta.backupRequired && !isBackupVerified(backupId, envMeta.databaseName)) {
    throw Object.assign(
      new Error(
        "A verified, recent backup is required before resetting the database. Create and download a backup first."
      ),
      { status: 400 }
    );
  }

  // 6. Idempotency check
  const safeIdempotencyKey =
    idempotencyKey && String(idempotencyKey).trim().length >= 8
      ? String(idempotencyKey).trim()
      : `reset-${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;

  const existingLog = await models.DatabaseResetLog.findOne({
    idempotencyKey: safeIdempotencyKey,
  }).lean();
  if (existingLog) {
    if (existingLog.outcome === "completed") {
      return {
        ok: true,
        idempotentReplay: true,
        resetLogId: existingLog._id.toString(),
        totalDeletedCount: existingLog.totalDeletedCount,
        affectedCollections: existingLog.affectedCollections,
        mediaDeletedCount: existingLog.mediaDeletedCount,
        mediaCleanupFailures: existingLog.mediaCleanupFailures,
      };
    }
    if (existingLog.outcome === "in_progress") {
      throw Object.assign(new Error("A database reset is already in progress."), { status: 409 });
    }
  }

  // 7. Concurrent reset lock + temporary maintenance mode
  if (localMaintenanceMode) {
    throw Object.assign(new Error("A database reset is already in progress."), { status: 409 });
  }

  await models.SystemState.findOneAndUpdate(
    { key: "default" },
    { $setOnInsert: { key: "default", storeEpoch: 1, maintenanceMode: false, resetInProgress: false } },
    { upsert: true }
  );

  const lockAcquired = await models.SystemState.findOneAndUpdate(
    { key: "default", resetInProgress: { $ne: true } },
    {
      $set: {
        maintenanceMode: true,
        resetInProgress: true,
        resetStartedAt: new Date(),
        resetBy: adminDoc.email,
      },
    },
    { new: true }
  );
  if (!lockAcquired) {
    throw Object.assign(new Error("A database reset is already in progress."), { status: 409 });
  }
  setLocalMaintenanceMode(true);

  const allowlist = buildAllowlist(models);
  const resetLog = await models.DatabaseResetLog.create({
    idempotencyKey: safeIdempotencyKey,
    adminId: adminDoc._id.toString(),
    adminEmail: adminDoc.email,
    environment: envMeta.environment,
    databaseName: envMeta.databaseName,
    backupRef: backupId || "",
    deleteUnusedMedia: Boolean(deleteUnusedMedia),
    outcome: "in_progress",
    startedAt: new Date(),
  });

  const affectedCollections = [];
  let totalDeletedCount = 0;
  let nextEpoch = (lockAcquired.storeEpoch || 1) + 1;

  const performDeletes = async (session = null) => {
    const opts = session ? { session } : {};
    affectedCollections.length = 0;
    totalDeletedCount = 0;

    for (const item of allowlist) {
      const result = await item.model.deleteMany({}, opts);
      const count = Number(result?.deletedCount || 0);
      affectedCollections.push({
        collectionName: item.key,
        label: item.label,
        deletedCount: count,
      });
      totalDeletedCount += count;
    }

    // Restore clean default store & hero settings (never inserting demo products/orders!)
    await models.SiteSettings.findOneAndUpdate(
      { key: "default" },
      { $set: getDefaultSiteSettings(nextEpoch) },
      { upsert: true, ...opts }
    );
    await models.HeroSettings.findOneAndUpdate(
      { key: "default" },
      { $set: getDefaultHeroSettings() },
      { upsert: true, ...opts }
    );
  };

  try {
    // Use MongoDB transaction when supported (Atlas / Replica Set); fallback cleanly on standalone
    let usedTransaction = false;
    if (conn && typeof conn.startSession === "function") {
      const session = await conn.startSession();
      try {
        await session.withTransaction(async () => {
          await performDeletes(session);
        });
        usedTransaction = true;
      } catch (txErr) {
        const msg = String(txErr?.message || "");
        if (
          msg.includes("Transaction numbers are only allowed on a replica set") ||
          msg.includes("sessions are not supported")
        ) {
          usedTransaction = false;
        } else {
          throw txErr;
        }
      } finally {
        await session.endSession().catch(() => {});
      }
    }

    if (!usedTransaction) {
      await performDeletes(null);
    }

    // Consistency verification: ensure allowlisted business collections are empty & admin preserved
    const adminStillExists = await models.Admin.exists({ _id: adminDoc._id });
    if (!adminStillExists) {
      throw new Error("Critical consistency failure: admin account missing after reset.");
    }
    const postCheckCounts = await Promise.all(
      allowlist.map((i) => i.model.countDocuments({}))
    );
    const remainingDocs = postCheckCounts.reduce((s, n) => s + n, 0);
    if (remainingDocs !== 0) {
      throw new Error(`Consistency check failed: ${remainingDocs} business records remain.`);
    }

    // Separate external Cloudinary cleanup (NEVER inside DB transaction; protects brand/system assets)
    let mediaDeletedCount = 0;
    const mediaCleanupFailures = [];
    if (deleteUnusedMedia && models.Media) {
      const mediaDocs = await models.Media.find({}).lean();
      for (const m of mediaDocs) {
        if (isProtectedMediaAsset(m.publicId, envMeta.cloudinaryFolder)) {
          continue; // Always preserve logos, brand marks, and non-DEKOY assets
        }
        if (cloudinaryClient && envMeta.cloudinaryConfigured) {
          try {
            await cloudinaryClient.uploader.destroy(m.publicId, { resource_type: "image" });
            await models.Media.deleteOne({ _id: m._id });
            mediaDeletedCount += 1;
          } catch (err) {
            mediaCleanupFailures.push(`${m.publicId}: ${err?.message || "cleanup failed"}`);
          }
        } else {
          // If Cloudinary isn't configured, clean up stale DEKOY Media metadata records safely
          await models.Media.deleteOne({ _id: m._id });
          mediaDeletedCount += 1;
        }
      }
    }

    resetLog.affectedCollections = affectedCollections;
    resetLog.totalDeletedCount = totalDeletedCount;
    resetLog.mediaDeletedCount = mediaDeletedCount;
    resetLog.mediaCleanupFailures = mediaCleanupFailures;
    resetLog.outcome = "completed";
    resetLog.completedAt = new Date();
    await resetLog.save();

    await models.AuditLog.create({
      entityType: "system",
      entityId: resetLog._id.toString(),
      action: "database_reset",
      actorId: adminDoc._id.toString(),
      actorEmail: adminDoc.email,
      summary: `Database reset completed (${envMeta.environment}/${envMeta.databaseName}): ${totalDeletedCount} records deleted, ${mediaDeletedCount} unused media removed`,
      after: {
        totalDeletedCount,
        mediaDeletedCount,
        backupRef: backupId || "",
        storeEpoch: nextEpoch,
      },
    }).catch(() => {});

    return {
      ok: true,
      resetLogId: resetLog._id.toString(),
      environment: envMeta.environment,
      databaseName: envMeta.databaseName,
      storeEpoch: nextEpoch,
      totalDeletedCount,
      affectedCollections,
      mediaDeletedCount,
      mediaCleanupFailures,
    };
  } catch (err) {
    resetLog.outcome = "failed";
    resetLog.errorMessage = err?.message || "Database reset failed";
    resetLog.completedAt = new Date();
    await resetLog.save().catch(() => {});
    throw err;
  } finally {
    setLocalMaintenanceMode(false);
    await models.SystemState.updateOne(
      { key: "default" },
      {
        $set: {
          maintenanceMode: false,
          resetInProgress: false,
          storeEpoch: nextEpoch,
        },
      }
    ).catch(() => {});
  }
}

module.exports = {
  REQUIRED_CONFIRMATION_PHRASE,
  PROTECTED_COLLECTIONS,
  buildAllowlist,
  getDefaultSiteSettings,
  getDefaultHeroSettings,
  getEnvironmentMeta,
  isProductionEnvironment,
  isProtectedMediaAsset,
  computeBackupChecksum,
  verifyBackupIntegrity,
  isMaintenanceModeActive,
  setLocalMaintenanceMode,
  registerVerifiedBackup,
  isBackupVerified,
  getResetOverview,
  createDatabaseBackup,
  restoreFromBackup,
  executeDatabaseReset,
};
