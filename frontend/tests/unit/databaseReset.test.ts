import { describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const bcrypt = require(path.resolve(__dirname, "../../../backend/node_modules/bcryptjs"));
const {
  REQUIRED_CONFIRMATION_PHRASE,
  buildAllowlist,
  createDatabaseBackup,
  executeDatabaseReset,
  getResetOverview,
  isMaintenanceModeActive,
  isProtectedMediaAsset,
  restoreFromBackup,
  setLocalMaintenanceMode,
  verifyBackupIntegrity,
} = require(path.resolve(__dirname, "../../../backend/src/databaseResetService.js"));

interface MockDoc {
  _id: string;
  [key: string]: unknown;
}

/**
 * Pure in-memory Mongoose-compatible model mock so tests run in total isolation
 * and NEVER touch the connected MongoDB database.
 */
function createMockModel(
  name: string,
  initialDocs: MockDoc[] = [],
  options: { failOnDelete?: boolean; onDeleteMany?: () => Promise<void> | void } = {}
) {
  let docs: MockDoc[] = initialDocs.map((d) => ({ ...d }));
  const indexes: string[] = [`_id_1`, `${name}_primary_idx`];
  let idSeq = initialDocs.length + 1;

  const matchesFilter = (doc: MockDoc, filter: Record<string, unknown> = {}) => {
    for (const [k, v] of Object.entries(filter)) {
      if (v && typeof v === "object" && "$ne" in (v as Record<string, unknown>)) {
        if (doc[k] === (v as { $ne: unknown }).$ne) return false;
      } else if (doc[k] !== v) {
        return false;
      }
    }
    return true;
  };

  const wrapDoc = (doc: MockDoc) => {
    const wrapped: MockDoc & { save: () => Promise<MockDoc> } = {
      ...doc,
      save: async () => {
        const idx = docs.findIndex((d) => d._id === wrapped._id);
        const plain: MockDoc = { ...wrapped };
        delete (plain as { save?: unknown }).save;
        if (idx >= 0) docs[idx] = plain;
        else docs.push(plain);
        return wrapped;
      },
    };
    return wrapped;
  };

  return {
    name,
    indexes,
    _getDocs: () => docs,
    async countDocuments(filter: Record<string, unknown> = {}) {
      return docs.filter((d) => matchesFilter(d, filter)).length;
    },
    async exists(filter: Record<string, unknown> = {}) {
      const found = docs.find((d) => matchesFilter(d, filter));
      return found ? { _id: found._id } : null;
    },
    async findById(id: string) {
      const found = docs.find((d) => d._id === id);
      return found ? wrapDoc(found) : null;
    },
    find(filter: Record<string, unknown> = {}) {
      const list = docs.filter((d) => matchesFilter(d, filter)).map((d) => ({ ...d }));
      return {
        sort() {
          return this;
        },
        limit(n: number) {
          return {
            lean: async () => list.slice(0, n),
          };
        },
        lean: async () => list,
      };
    },
    findOne(filter: Record<string, unknown> = {}) {
      const found = docs.find((d) => matchesFilter(d, filter));
      return {
        lean: async () => (found ? { ...found } : null),
      };
    },
    async findOneAndUpdate(
      filter: Record<string, unknown>,
      update: { $set?: Record<string, unknown>; $setOnInsert?: Record<string, unknown> },
      opts: { upsert?: boolean; new?: boolean } = {}
    ) {
      const idx = docs.findIndex((d) => matchesFilter(d, filter));
      if (idx >= 0) {
        if (update.$set) {
          docs[idx] = { ...docs[idx], ...update.$set };
        }
        return { ...docs[idx] };
      }
      if (opts.upsert) {
        const created: MockDoc = {
          _id: `${name}_${idSeq++}`,
          ...filter,
          ...(update.$setOnInsert || {}),
          ...(update.$set || {}),
        };
        docs.push(created);
        return { ...created };
      }
      return null;
    },
    async updateOne(
      filter: Record<string, unknown>,
      update: { $set?: Record<string, unknown> }
    ) {
      const idx = docs.findIndex((d) => matchesFilter(d, filter));
      if (idx >= 0 && update.$set) {
        docs[idx] = { ...docs[idx], ...update.$set };
        return { modifiedCount: 1 };
      }
      return { modifiedCount: 0 };
    },
    async create(payload: Record<string, unknown>) {
      const doc: MockDoc = {
        _id: `${name}_${idSeq++}`,
        createdAt: new Date(),
        ...payload,
      };
      docs.push(doc);
      return wrapDoc(doc);
    },
    async insertMany(items: MockDoc[]) {
      const inserted = items.map((item) => ({
        ...item,
        _id: item._id || `${name}_${idSeq++}`,
      }));
      docs.push(...inserted);
      return inserted;
    },
    async deleteOne(filter: Record<string, unknown>) {
      const idx = docs.findIndex((d) => matchesFilter(d, filter));
      if (idx >= 0) {
        docs.splice(idx, 1);
        return { deletedCount: 1 };
      }
      return { deletedCount: 0 };
    },
    async deleteMany(filter: Record<string, unknown> = {}) {
      if (options.onDeleteMany) {
        await options.onDeleteMany();
      }
      if (options.failOnDelete) {
        throw new Error(`Simulated write failure on ${name}`);
      }
      const before = docs.length;
      docs = docs.filter((d) => !matchesFilter(d, filter));
      return { deletedCount: before - docs.length };
    },
  };
}

async function buildIsolatedTestHarness(overrides: {
  failCollection?: string;
  onOrderDelete?: () => Promise<void> | void;
} = {}) {
  setLocalMaintenanceMode(false);
  const passwordPlain = "DekoyAdmin#2026!";
  const passwordHash = await bcrypt.hash(passwordPlain, 8);
  const adminId = "admin_root_1";

  const models = {
    Admin: createMockModel("admins", [
      {
        _id: adminId,
        email: "admin@dekoybd.com",
        name: "DEKOY Owner",
        role: "owner",
        isActive: true,
        passwordHash,
      },
    ]),
    Product: createMockModel("products", [
      { _id: "prod_1", name: "Heavyweight Hoodie", slug: "heavyweight-hoodie", status: "active" },
      { _id: "prod_2", name: "Pique Polo", slug: "pique-polo", status: "active" },
    ]),
    Category: createMockModel("categories", [
      { _id: "cat_1", name: "Hoodies", slug: "hoodies" },
    ]),
    Collection: createMockModel("collections", [
      { _id: "col_1", name: "Core Menswear", slug: "core-menswear" },
    ]),
    Order: createMockModel(
      "orders",
      [
        { _id: "ord_1", orderNumber: "DK-10001", totalMinor: 250000, fulfillmentStatus: "delivered" },
        { _id: "ord_2", orderNumber: "DK-10002", totalMinor: 180000, fulfillmentStatus: "pending" },
      ],
      {
        failOnDelete: overrides.failCollection === "orders",
        onDeleteMany: overrides.onOrderDelete,
      }
    ),
    ReturnRequest: createMockModel("returnrequests", [
      { _id: "ret_1", returnNumber: "RT-10001", status: "completed" },
    ]),
    InventoryMovement: createMockModel("inventorymovements", [
      { _id: "inv_1", sku: "DK-HD-L", quantityDelta: -1 },
    ]),
    FinancialEntry: createMockModel("financialentries", [
      { _id: "fin_1", type: "expense", amountMinor: 50000, title: "Packaging" },
    ]),
    Shareholder: createMockModel("shareholders", [
      { _id: "sh_1", name: "Partner A", ownershipPercent: 25 },
    ]),
    Coupon: createMockModel("coupons", [
      { _id: "cp_1", code: "DEKOY10", active: true },
    ]),
    HeroSlide: createMockModel("heroslides", [
      { _id: "hs_1", title: "Winter Drop", status: "published" },
    ]),
    Counter: createMockModel("counters", [
      { _id: "cnt_1", key: "order", seq: 10002 },
    ]),
    Customer: createMockModel("customers", [
      { _id: "cust_1", customerCode: "CUS-10001", email: "buyer@example.com", phone: "01711223344" },
    ]),
    CustomerSession: createMockModel("customersessions", [
      { _id: "csess_1", customerId: "cust_1", tokenHash: "hash_1" },
    ]),
    CustomerAuthToken: createMockModel("customerauthtokens", [
      { _id: "ctok_1", customerId: "cust_1", type: "email_verification", tokenHash: "thash_1" },
    ]),
    Media: createMockModel("media", [
      { _id: "m_1", publicId: "dekoy/hero/winter-banner-1", url: "https://res.cloudinary.com/demo/image/upload/dekoy/hero/winter-banner-1.jpg" },
      { _id: "m_2", publicId: "dekoy/products/hoodie-front", url: "https://res.cloudinary.com/demo/image/upload/dekoy/products/hoodie-front.jpg" },
      { _id: "m_3", publicId: "brand/dekoy-mark", url: "https://res.cloudinary.com/demo/image/upload/brand/dekoy-mark.png" },
      { _id: "m_4", publicId: "dekoy/system/logo-white", url: "https://res.cloudinary.com/demo/image/upload/dekoy/system/logo-white.png" },
      { _id: "m_5", publicId: "other-app/photo-1", url: "https://res.cloudinary.com/demo/image/upload/other-app/photo-1.jpg" },
    ]),
    SiteSettings: createMockModel("sitesettings", [
      { _id: "ss_1", key: "default", storeName: "Custom Name", storeEpoch: 1, announcementEnabled: true },
    ]),
    HeroSettings: createMockModel("herosettings", [
      { _id: "hs_cfg_1", key: "default", layout: "full", autoplayEnabled: false },
    ]),
    AuditLog: createMockModel("auditlogs", [
      { _id: "aud_1", action: "admin_login", summary: "Initial login" },
    ]),
    DatabaseResetLog: createMockModel("databaseresetlogs", []),
    SystemState: createMockModel("systemstates", [
      { _id: "sys_1", key: "default", storeEpoch: 1, maintenanceMode: false, resetInProgress: false },
    ]),
  };

  const dropDatabaseSpy = vi.fn();
  const conn = {
    name: "dekoy_isolated_test_db",
    db: { dropDatabase: dropDatabaseSpy },
  };

  return {
    models,
    conn,
    dropDatabaseSpy,
    passwordPlain,
    admin: { sub: adminId, email: "admin@dekoybd.com", role: "owner" },
    devEnv: {
      APP_ENV: "development",
      ALLOW_DEV_DB_RESET: "true",
      RESET_ALLOWED_DB_NAMES: "dekoy_isolated_test_db",
      CLOUDINARY_CLOUD_NAME: "dekoy-cloud",
      CLOUDINARY_API_KEY: "test-key",
      CLOUDINARY_API_SECRET: "test-secret",
      CLOUDINARY_FOLDER: "dekoy",
    },
    devEnvDisabled: { APP_ENV: "development" },
    prodEnvDisabled: { APP_ENV: "production", ALLOW_DEV_DB_RESET: "true", RESET_ALLOWED_DB_NAMES: "dekoy_isolated_test_db" },
    prodEnvOverrideAttempt: {
      APP_ENV: "production",
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      ALLOW_PRODUCTION_DB_RESET: "true",
      ALLOW_DEV_DB_RESET: "true",
      RESET_ALLOWED_DB_NAMES: "dekoy_isolated_test_db",
    },
  };
}

describe("DEKOY Secure Database Reset & Fresh Start (Isolated Test Store)", () => {
  it("rejects unauthorized attempts, wrong password, wrong confirmation phrase, and missing acknowledgement", async () => {
    const h = await buildIsolatedTestHarness();

    // 1. Unauthorized
    await expect(
      executeDatabaseReset({
        admin: null,
        confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
        password: h.passwordPlain,
        acknowledged: true,
        models: h.models,
        env: h.devEnv,
        conn: h.conn,
      })
    ).rejects.toMatchObject({ status: 401 });

    // 2. Incorrect confirmation phrase
    await expect(
      executeDatabaseReset({
        admin: h.admin,
        confirmationPhrase: "reset database",
        password: h.passwordPlain,
        acknowledged: true,
        models: h.models,
        env: h.devEnv,
        conn: h.conn,
      })
    ).rejects.toMatchObject({ status: 400 });

    // 3. Missing acknowledgement
    await expect(
      executeDatabaseReset({
        admin: h.admin,
        confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
        password: h.passwordPlain,
        acknowledged: false,
        models: h.models,
        env: h.devEnv,
        conn: h.conn,
      })
    ).rejects.toMatchObject({ status: 400 });

    // 4. Incorrect admin password (and ensure submitted password is NEVER stored in AuditLog)
    const wrongPassword = "WrongSecretPassword!99";
    await expect(
      executeDatabaseReset({
        admin: h.admin,
        confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
        password: wrongPassword,
        acknowledged: true,
        models: h.models,
        env: h.devEnv,
        conn: h.conn,
      })
    ).rejects.toMatchObject({ status: 401 });

    const auditSerialized = JSON.stringify(h.models.AuditLog._getDocs());
    expect(auditSerialized).not.toContain(wrongPassword);
    expect(auditSerialized).toContain("reset_rejected_password");

    // Verify zero business data was deleted by rejected attempts
    expect(await h.models.Product.countDocuments({})).toBe(2);
    expect(await h.models.Order.countDocuments({})).toBe(2);
  });

  it("permanently rejects production reset, unallowlisted DB names (including 'test'), and missing dev opt-in", async () => {
    const h = await buildIsolatedTestHarness();

    // 1. Production reset is ALWAYS rejected — even if legacy or dev flags are set
    await expect(
      executeDatabaseReset({
        admin: h.admin,
        confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
        password: h.passwordPlain,
        acknowledged: true,
        models: h.models,
        env: h.prodEnvDisabled,
        conn: h.conn,
      })
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      executeDatabaseReset({
        admin: h.admin,
        confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
        password: h.passwordPlain,
        acknowledged: true,
        models: h.models,
        env: h.prodEnvOverrideAttempt,
        conn: h.conn,
      })
    ).rejects.toMatchObject({ status: 403 });

    // 2. Development without explicit ALLOW_DEV_DB_RESET=true is rejected
    await expect(
      executeDatabaseReset({
        admin: h.admin,
        confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
        password: h.passwordPlain,
        acknowledged: true,
        models: h.models,
        env: h.devEnvDisabled,
        conn: h.conn,
      })
    ).rejects.toMatchObject({ status: 403 });

    // 3. A database named "test" is NOT assumed safe and is rejected unless allowlisted
    await expect(
      executeDatabaseReset({
        admin: h.admin,
        confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
        password: h.passwordPlain,
        acknowledged: true,
        models: h.models,
        env: h.devEnv,
        conn: { name: "test", db: { dropDatabase: h.dropDatabaseSpy } },
      })
    ).rejects.toMatchObject({ status: 403 });

    // 4. Verified backup is required even in allowlisted development DB
    await expect(
      executeDatabaseReset({
        admin: h.admin,
        confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
        password: h.passwordPlain,
        acknowledged: true,
        backupId: "",
        models: h.models,
        env: h.devEnv,
        conn: h.conn,
      })
    ).rejects.toMatchObject({ status: 400 });

    // Verify zero records were deleted by any rejected attempt
    expect(await h.models.Product.countDocuments({})).toBe(2);
    expect(await h.models.Order.countDocuments({})).toBe(2);
  });

  it("executes a full clean reset in an explicitly allowlisted dev DB, preserves admins/audit logs/indexes, and avoids dropDatabase", async () => {
    const h = await buildIsolatedTestHarness();

    const preOverview = await getResetOverview({
      models: h.models,
      env: h.devEnv,
      conn: h.conn,
    });
    expect(preOverview.totalRecords).toBe(16);
    expect(preOverview.databaseName).toBe("dekoy_isolated_test_db");

    const backup = await createDatabaseBackup({
      admin: h.admin,
      models: h.models,
      env: h.devEnv,
      conn: h.conn,
    });
    expect(verifyBackupIntegrity(backup).valid).toBe(true);

    const idempotencyKey = "idem-fresh-start-001";
    const result = await executeDatabaseReset({
      admin: h.admin,
      confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
      password: h.passwordPlain,
      acknowledged: true,
      backupId: backup.backupId,
      idempotencyKey,
      models: h.models,
      env: h.devEnv,
      conn: h.conn,
    });

    expect(result.ok).toBe(true);
    expect(result.totalDeletedCount).toBe(16);
    expect(result.storeEpoch).toBe(2);
    expect(h.dropDatabaseSpy).not.toHaveBeenCalled();

    // Every allowlisted collection is completely empty (no demo/sample data inserted!)
    for (const item of buildAllowlist(h.models)) {
      expect(await item.model.countDocuments({})).toBe(0);
      expect(item.model.indexes.length).toBeGreaterThan(0);
    }

    // SiteSettings & HeroSettings restored to clean defaults with incremented epoch
    const siteSettings = await h.models.SiteSettings.findOne({ key: "default" }).lean();
    expect(siteSettings?.storeName).toBe("DEKOY");
    expect(siteSettings?.announcementEnabled).toBe(false);
    expect(siteSettings?.storeEpoch).toBe(2);

    const heroSettings = await h.models.HeroSettings.findOne({ key: "default" }).lean();
    expect(heroSettings?.layout).toBe("split");

    // Admin account preserved & password login still works after reset
    const adminAfter = await h.models.Admin.findById(h.admin.sub);
    expect(adminAfter).not.toBeNull();
    expect(await bcrypt.compare(h.passwordPlain, adminAfter!.passwordHash)).toBe(true);

    // Security audit logs and reset history preserved & contain no passwords
    expect(await h.models.AuditLog.countDocuments({})).toBeGreaterThanOrEqual(2);
    expect(await h.models.DatabaseResetLog.countDocuments({})).toBe(1);
    expect(JSON.stringify(h.models.DatabaseResetLog._getDocs())).not.toContain(h.passwordPlain);

    // Idempotent replay returns completed record without duplicating reset logs
    const replay = await executeDatabaseReset({
      admin: h.admin,
      confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
      password: h.passwordPlain,
      acknowledged: true,
      backupId: backup.backupId,
      idempotencyKey,
      models: h.models,
      env: h.devEnv,
      conn: h.conn,
    });
    expect(replay.idempotentReplay).toBe(true);
    expect(await h.models.DatabaseResetLog.countDocuments({})).toBe(1);

    // New product & new order creation works cleanly after reset
    await h.models.Product.create({ name: "Fresh Oxford Shirt", slug: "fresh-oxford-shirt", status: "active" });
    await h.models.Order.create({ orderNumber: "DK-10001", totalMinor: 220000, fulfillmentStatus: "pending" });
    expect(await h.models.Product.countDocuments({})).toBe(1);
    expect(await h.models.Order.countDocuments({})).toBe(1);

    // A second future reset preserves previous DatabaseResetLog history
    const secondReset = await executeDatabaseReset({
      admin: h.admin,
      confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
      password: h.passwordPlain,
      acknowledged: true,
      backupId: backup.backupId,
      idempotencyKey: "idem-fresh-start-002",
      models: h.models,
      env: h.devEnv,
      conn: h.conn,
    });
    expect(secondReset.ok).toBe(true);
    expect(await h.models.DatabaseResetLog.countDocuments({})).toBe(2);
  });

  it("blocks concurrent reset attempts and activates maintenance mode during execution", async () => {
    let maintenanceSeenActive = false;
    let notifyEnteredDelete!: () => void;
    const enteredDeletePromise = new Promise<void>((resolve) => {
      notifyEnteredDelete = resolve;
    });
    let releasePause!: () => void;
    const pausePromise = new Promise<void>((resolve) => {
      releasePause = resolve;
    });

    const h = await buildIsolatedTestHarness({
      onOrderDelete: async () => {
        maintenanceSeenActive = isMaintenanceModeActive();
        notifyEnteredDelete();
        await pausePromise;
      },
    });

    const backup = await createDatabaseBackup({
      admin: h.admin,
      models: h.models,
      env: h.devEnv,
      conn: h.conn,
    });

    // Kick off first reset (pauses deterministically mid-deletion)
    const firstResetPromise = executeDatabaseReset({
      admin: h.admin,
      confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
      password: h.passwordPlain,
      acknowledged: true,
      backupId: backup.backupId,
      idempotencyKey: "idem-concurrent-1",
      models: h.models,
      env: h.devEnv,
      conn: h.conn,
    });

    try {
      await enteredDeletePromise;
      expect(isMaintenanceModeActive()).toBe(true);

      // Concurrent second reset must fail with 409 Conflict
      await expect(
        executeDatabaseReset({
          admin: h.admin,
          confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
          password: h.passwordPlain,
          acknowledged: true,
          backupId: backup.backupId,
          idempotencyKey: "idem-concurrent-2",
          models: h.models,
          env: h.devEnv,
          conn: h.conn,
        })
      ).rejects.toMatchObject({ status: 409 });
    } finally {
      releasePause();
    }

    const res = await firstResetPromise;
    expect(res.ok).toBe(true);
    expect(maintenanceSeenActive).toBe(true);
    expect(isMaintenanceModeActive()).toBe(false);
  });

  it("handles partial failure safely without falsely reporting success and releases locks", async () => {
    const h = await buildIsolatedTestHarness({ failCollection: "orders" });
    const backup = await createDatabaseBackup({
      admin: h.admin,
      models: h.models,
      env: h.devEnv,
      conn: h.conn,
    });

    await expect(
      executeDatabaseReset({
        admin: h.admin,
        confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
        password: h.passwordPlain,
        acknowledged: true,
        backupId: backup.backupId,
        idempotencyKey: "idem-partial-fail-1",
        models: h.models,
        env: h.devEnv,
        conn: h.conn,
      })
    ).rejects.toThrow("Simulated write failure on orders");

    expect(isMaintenanceModeActive()).toBe(false);
    const sysState = await h.models.SystemState.findOne({ key: "default" }).lean();
    expect(sysState?.maintenanceMode).toBe(false);
    expect(sysState?.resetInProgress).toBe(false);

    const logs = h.models.DatabaseResetLog._getDocs();
    expect(logs.length).toBe(1);
    expect(logs[0].outcome).toBe("failed");
    expect(String(logs[0].errorMessage)).toContain("Simulated write failure on orders");
  });

  it("creates verifiable backups, detects tampering, and restores data accurately", async () => {
    const h = await buildIsolatedTestHarness();

    const backup = await createDatabaseBackup({
      admin: h.admin,
      models: h.models,
      env: h.devEnv,
      conn: h.conn,
    });
    expect(verifyBackupIntegrity(backup).valid).toBe(true);

    // Tampered backup must fail checksum verification
    const tampered = {
      ...backup,
      data: { ...backup.data, products: [] },
    };
    expect(verifyBackupIntegrity(tampered).valid).toBe(false);

    // Reset database to empty
    await executeDatabaseReset({
      admin: h.admin,
      confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
      password: h.passwordPlain,
      acknowledged: true,
      backupId: backup.backupId,
      models: h.models,
      env: h.devEnv,
      conn: h.conn,
    });
    expect(await h.models.Product.countDocuments({})).toBe(0);
    expect(await h.models.Order.countDocuments({})).toBe(0);

    // Restore from verified backup
    const restored = await restoreFromBackup({
      backupPayload: backup,
      models: h.models,
    });
    expect(restored.ok).toBe(true);
    expect(await h.models.Product.countDocuments({})).toBe(2);
    expect(await h.models.Order.countDocuments({})).toBe(2);
    expect(await h.models.Shareholder.countDocuments({})).toBe(1);
  });

  it("optionally cleans only verified DEKOY unused Cloudinary media and protects logos/system/external assets", async () => {
    const h = await buildIsolatedTestHarness();

    // Unit check on protection guard
    expect(isProtectedMediaAsset("brand/dekoy-mark", "dekoy")).toBe(true);
    expect(isProtectedMediaAsset("dekoy/system/logo-white", "dekoy")).toBe(true);
    expect(isProtectedMediaAsset("other-app/photo-1", "dekoy")).toBe(true);
    expect(isProtectedMediaAsset("dekoy/hero/winter-banner-1", "dekoy")).toBe(false);

    const backup = await createDatabaseBackup({
      admin: h.admin,
      models: h.models,
      env: h.devEnv,
      conn: h.conn,
    });

    const destroyedIds: string[] = [];
    const mockCloudinary = {
      uploader: {
        destroy: vi.fn(async (publicId: string) => {
          if (publicId === "dekoy/products/hoodie-front") {
            throw new Error("Cloudinary rate limit");
          }
          destroyedIds.push(publicId);
          return { result: "ok" };
        }),
      },
    };

    const res = await executeDatabaseReset({
      admin: h.admin,
      confirmationPhrase: REQUIRED_CONFIRMATION_PHRASE,
      password: h.passwordPlain,
      acknowledged: true,
      deleteUnusedMedia: true,
      backupId: backup.backupId,
      models: h.models,
      env: h.devEnv,
      conn: h.conn,
      cloudinaryClient: mockCloudinary,
    });

    expect(res.ok).toBe(true);
    // Only the 1 non-protected asset that succeeded was destroyed; protected assets were untouched
    expect(destroyedIds).toEqual(["dekoy/hero/winter-banner-1"]);
    expect(res.mediaDeletedCount).toBe(1);
    expect(res.mediaCleanupFailures.length).toBe(1);
    expect(res.mediaCleanupFailures[0]).toContain("dekoy/products/hoodie-front");

    // Protected brand/system/external records remain untouched
    const remainingPublicIds = h.models.Media._getDocs().map((m) => m.publicId);
    expect(remainingPublicIds).toContain("brand/dekoy-mark");
    expect(remainingPublicIds).toContain("dekoy/system/logo-white");
    expect(remainingPublicIds).toContain("other-app/photo-1");
  });
});
