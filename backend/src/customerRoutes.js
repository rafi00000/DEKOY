/**
 * DEKOY Customer Authentication, Account, Address, Orders, Wishlist & Returns API
 *
 * Security invariants:
 * - Strictly isolated from Admin authentication (separate derived secret, audience, and DB session store).
 * - Every protected route validates a live, non-revoked CustomerSession + active Customer account + sessionVersion.
 * - Never exposes passwordHash, unitCostMinor, courier settlements, profit margins, or internal admin notes.
 * - Ownership is enforced server-side on every order, address, wishlist, return, and invoice operation.
 */

const crypto = require("crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { z } = require("zod");
const {
  AuditLog,
  Counter,
  Customer,
  CustomerAuthToken,
  CustomerSession,
  InventoryMovement,
  Order,
  Product,
  ReturnRequest,
  Review,
  SiteSettings,
} = require("./models");
const {
  generateSecureToken,
  hashToken,
  normalizeBangladeshPhone,
  normalizeEmail,
  reconcileDefaultAddress,
  sanitizeCustomerProfile,
  validatePasswordStrength,
  verifyGuestOrderClaim,
} = require("./customerAuthEngine");
const {
  isEmailProviderConfigured,
  sendPasswordResetEmail,
  sendVerificationEmail,
} = require("./customerEmailService");
const { sanitizeOrderForCustomer } = require("./orderLifecycleEngine");

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const SESSION_DAYS = 14;
const VERIFY_TOKEN_HOURS = 24;
const RESET_TOKEN_HOURS = 1;

function getCustomerJwtSecret() {
  if (process.env.CUSTOMER_JWT_SECRET) return process.env.CUSTOMER_JWT_SECRET;
  // Domain-separated secret derived from JWT_SECRET so Admin and Customer tokens can NEVER verify interchangeably
  return crypto
    .createHash("sha256")
    .update(`${process.env.JWT_SECRET || "dev-secret-change-me"}:dekoy-customer-auth-v1`)
    .digest("hex");
}

// Lightweight per-key sliding-window rate limiter
const rateBuckets = new Map();
function checkRateLimit(key, max, windowMs) {
  const now = Date.now();
  const entry = rateBuckets.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  rateBuckets.set(key, entry);
  return entry.count <= max;
}

async function nextCustomerCode() {
  const existing = await Counter.findOneAndUpdate(
    { key: "customer_seq" },
    { $inc: { seq: 1 } },
    { new: true }
  );
  if (existing) return `CUS-${existing.seq}`;
  try {
    const created = await Counter.create({ key: "customer_seq", seq: 10001 });
    return `CUS-${created.seq}`;
  } catch {
    const retry = await Counter.findOneAndUpdate(
      { key: "customer_seq" },
      { $inc: { seq: 1 } },
      { new: true }
    );
    return `CUS-${retry.seq}`;
  }
}

async function nextReturnNumber() {
  const existing = await Counter.findOneAndUpdate(
    { key: "return_seq" },
    { $inc: { seq: 1 } },
    { new: true }
  );
  if (existing) return `RET-${existing.seq}`;
  try {
    const created = await Counter.create({ key: "return_seq", seq: 1001 });
    return `RET-${created.seq}`;
  } catch {
    const retry = await Counter.findOneAndUpdate(
      { key: "return_seq" },
      { $inc: { seq: 1 } },
      { new: true }
    );
    return `RET-${retry.seq}`;
  }
}

async function createCustomerSession(customer, req) {
  const rawSessionSecret = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawSessionSecret);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  const sessionDoc = await CustomerSession.create({
    tokenHash,
    customerId: customer._id,
    sessionVersion: customer.sessionVersion || 1,
    userAgent: String(req.headers["user-agent"] || "").slice(0, 300),
    ip: String(req.ip || "").slice(0, 80),
    expiresAt,
  });

  const jwtToken = jwt.sign(
    {
      sub: customer._id.toString(),
      sid: sessionDoc._id.toString(),
      sh: rawSessionSecret,
      sv: customer.sessionVersion || 1,
      role: "customer",
    },
    getCustomerJwtSecret(),
    {
      audience: "dekoy-customer",
      expiresIn: `${SESSION_DAYS}d`,
    }
  );

  return { token: jwtToken, expiresAt, sessionId: sessionDoc._id.toString() };
}

function extractCustomerBearer(req) {
  const header = req.headers["x-customer-auth"] || req.headers.authorization || "";
  if (typeof header !== "string") return "";
  if (header.startsWith("Bearer ")) return header.slice(7).trim();
  return header.trim();
}

/**
 * Resolves an optional authenticated customer from request headers.
 * Used by POST /checkout so registered customers are linked server-side while guests proceed seamlessly.
 */
async function resolveOptionalCustomer(req) {
  const rawToken = extractCustomerBearer(req);
  if (!rawToken) return null;
  try {
    const decoded = jwt.verify(rawToken, getCustomerJwtSecret(), {
      audience: "dekoy-customer",
    });
    if (!decoded || decoded.role !== "customer" || !decoded.sub || !decoded.sh) {
      return null;
    }
    const tokenHash = hashToken(decoded.sh);
    const [sessionDoc, customer] = await Promise.all([
      CustomerSession.findOne({
        tokenHash,
        customerId: decoded.sub,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      }),
      Customer.findById(decoded.sub),
    ]);
    if (!sessionDoc || !customer || customer.status !== "active") {
      return null;
    }
    if ((customer.sessionVersion || 1) !== (decoded.sv || 1)) {
      return null;
    }
    return { customer, session: sessionDoc };
  } catch {
    return null;
  }
}

async function requireCustomerAuth(req, res, next) {
  const resolved = await resolveOptionalCustomer(req);
  if (!resolved) {
    return res.status(401).json({ message: "Please sign in to continue." });
  }
  req.customer = resolved.customer;
  req.customerSession = resolved.session;
  return next();
}

async function issueEmailVerificationToken(customer, targetEmail) {
  await CustomerAuthToken.updateMany(
    { customerId: customer._id, type: "email_verification", usedAt: null },
    { $set: { usedAt: new Date() } }
  );
  const { raw, hash } = generateSecureToken(32);
  const expiresAt = new Date(Date.now() + VERIFY_TOKEN_HOURS * 60 * 60 * 1000);
  await CustomerAuthToken.create({
    tokenHash: hash,
    customerId: customer._id,
    type: "email_verification",
    targetEmail: normalizeEmail(targetEmail || customer.email),
    expiresAt,
  });
  return raw;
}

function toPublicOrderSummary(order) {
  const safe = sanitizeOrderForCustomer(order);
  return {
    ...safe,
    id: order._id.toString(),
    trackingToken: order.trackingToken || "",
    returnStatus: order.returnStatus || "none",
    paymentCollectedMinor: order.paymentCollectedMinor || 0,
    refundMinor: order.refundMinor || 0,
    deliveredAt: order.deliveredAt || null,
    canRequestCancel: ["pending", "confirmed"].includes(order.status),
    canRequestReturn:
      ["delivered", "partially_returned"].includes(order.status) &&
      !["requested", "approved", "in_transit", "received", "under_inspection"].includes(
        order.returnStatus || "none"
      ),
  };
}

function toPublicProduct(p) {
  const {
    costPriceMinor: _c,
    lowStockThreshold: _t,
    variants = [],
    ...rest
  } = p;
  void _c;
  void _t;
  return {
    ...rest,
    id: p._id.toString(),
    variants: variants.map((v) => {
      const { costPriceMinor: _vc, reservedStock: _vr, ...vRest } = v;
      void _vc;
      void _vr;
      return vRest;
    }),
  };
}

// =========================================================================
// 1. REGISTRATION, LOGIN, VERIFICATION & PASSWORD RECOVERY
// =========================================================================

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(100),
  email: z.string().trim().email("Enter a valid email address").max(160),
  phone: z.string().trim().min(10, "Enter a valid Bangladeshi mobile number").max(24),
  password: z.string().min(8).max(128),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: "You must accept the Terms & Privacy Policy." }) }),
  guestWishlistIds: z.array(z.string()).max(60).optional().default([]),
});

router.post(
  "/auth/register",
  route(async (req, res) => {
    if (!checkRateLimit(`cust-reg:${req.ip}`, 10, 15 * 60 * 1000)) {
      return res.status(429).json({ message: "Too many registration attempts. Please try again later." });
    }
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: "Please check your registration details.",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const email = normalizeEmail(parsed.data.email);
    const phone = normalizeBangladeshPhone(parsed.data.phone);
    if (!phone) {
      return res.status(400).json({
        message: "Enter a valid 11-digit Bangladeshi mobile number (e.g. 017XX-XXXXXX).",
        errors: { phone: ["Enter a valid Bangladeshi mobile number (e.g. 017XX-XXXXXX)."] },
      });
    }

    const pwCheck = validatePasswordStrength(parsed.data.password);
    if (!pwCheck.valid) {
      return res.status(400).json({
        message: pwCheck.message,
        errors: { password: [pwCheck.message] },
      });
    }

    const existing = await Customer.findOne({
      status: { $ne: "deleted" },
      $or: [{ email }, { phone }],
    }).lean();
    if (existing) {
      const duplicateField = existing.email === email ? "email" : "phone";
      return res.status(409).json({
        message:
          duplicateField === "email"
            ? "An account with this email address already exists."
            : "An account with this mobile number already exists.",
        errors: {
          [duplicateField]: [
            duplicateField === "email"
              ? "Email address is already registered."
              : "Mobile number is already registered.",
          ],
        },
      });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const customerCode = await nextCustomerCode();
    const cleanWishlist = Array.from(
      new Set((parsed.data.guestWishlistIds || []).filter((id) => mongoose.Types.ObjectId.isValid(id)))
    );

    const customer = await Customer.create({
      customerCode,
      fullName: parsed.data.fullName,
      email,
      phone,
      passwordHash,
      emailVerified: false,
      phoneVerified: false,
      status: "active",
      termsAcceptedAt: new Date(),
      wishlistProductIds: cleanWishlist,
      lastLoginAt: new Date(),
    });

    const rawVerifyToken = await issueEmailVerificationToken(customer, email);
    const emailResult = await sendVerificationEmail({
      to: email,
      fullName: customer.fullName,
      token: rawVerifyToken,
    });

    const session = await createCustomerSession(customer, req);

    await AuditLog.create({
      entityType: "customer",
      entityId: customer._id.toString(),
      action: "register",
      actorId: customer._id.toString(),
      actorEmail: email,
      summary: `Customer registered (${customerCode})`,
    }).catch(() => {});

    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      customer: sanitizeCustomerProfile(customer),
      emailVerification: {
        sent: emailResult.delivered,
        configured: emailResult.configured,
        message: emailResult.delivered
          ? "Verification email sent. Please check your inbox."
          : "Account created. Transactional email is not configured yet on the server — you can verify later from Account Security once email is configured.",
      },
    });
  })
);

const loginSchema = z.object({
  identifier: z.string().trim().min(3, "Enter your email or mobile number").max(160),
  password: z.string().min(1, "Password is required").max(128),
  guestWishlistIds: z.array(z.string()).max(60).optional().default([]),
});

router.post(
  "/auth/login",
  route(async (req, res) => {
    if (!checkRateLimit(`cust-login:${req.ip}`, 15, 15 * 60 * 1000)) {
      return res.status(429).json({ message: "Too many sign-in attempts. Please wait a few minutes." });
    }
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid email/mobile or password." });
    }

    const rawId = parsed.data.identifier;
    const asEmail = normalizeEmail(rawId);
    const asPhone = normalizeBangladeshPhone(rawId);

    const query = asPhone
      ? { $or: [{ phone: asPhone }, { email: asEmail }] }
      : { email: asEmail };

    const customer = await Customer.findOne(query);
    // Generic error to prevent account enumeration
    if (!customer || customer.status === "deleted") {
      return res.status(401).json({ message: "Invalid email/mobile or password." });
    }

    const valid = await bcrypt.compare(parsed.data.password, customer.passwordHash);
    if (!valid) {
      return res.status(401).json({ message: "Invalid email/mobile or password." });
    }

    if (customer.status === "suspended") {
      return res.status(403).json({
        message: "This account has been suspended. Please contact DEKOY customer support for assistance.",
      });
    }

    // Safely merge eligible guest wishlist items on login
    const incomingWishlist = (parsed.data.guestWishlistIds || []).filter((id) =>
      mongoose.Types.ObjectId.isValid(id)
    );
    if (incomingWishlist.length > 0) {
      const merged = Array.from(new Set([...(customer.wishlistProductIds || []), ...incomingWishlist]));
      customer.wishlistProductIds = merged;
    }

    customer.lastLoginAt = new Date();
    await customer.save();

    const session = await createCustomerSession(customer, req);

    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      customer: sanitizeCustomerProfile(customer),
    });
  })
);

router.post(
  "/auth/logout",
  route(async (req, res) => {
    const resolved = await resolveOptionalCustomer(req);
    if (resolved?.session) {
      resolved.session.revokedAt = new Date();
      await resolved.session.save().catch(() => {});
    }
    res.json({ ok: true });
  })
);

router.post(
  "/auth/logout-all",
  requireCustomerAuth,
  route(async (req, res) => {
    const customer = req.customer;
    customer.sessionVersion = (customer.sessionVersion || 1) + 1;
    await customer.save();

    await CustomerSession.updateMany(
      { customerId: customer._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    // Issue a fresh session for the current device so user stays signed in here if desired, or signs out cleanly
    const keepCurrent = req.body?.keepCurrent === true;
    if (keepCurrent) {
      const fresh = await createCustomerSession(customer, req);
      return res.json({ ok: true, token: fresh.token, expiresAt: fresh.expiresAt });
    }
    res.json({ ok: true });
  })
);

router.post(
  "/auth/verify-email",
  route(async (req, res) => {
    if (!checkRateLimit(`cust-verify:${req.ip}`, 20, 15 * 60 * 1000)) {
      return res.status(429).json({ message: "Too many verification attempts." });
    }
    const rawToken = String(req.body?.token || "").trim();
    if (!rawToken || rawToken.length < 32) {
      return res.status(400).json({ message: "Invalid or expired verification link." });
    }
    const tokenHash = hashToken(rawToken);
    const tokenDoc = await CustomerAuthToken.findOne({
      tokenHash,
      type: "email_verification",
    });
    if (!tokenDoc || tokenDoc.usedAt || tokenDoc.expiresAt < new Date()) {
      return res.status(400).json({ message: "This verification link is invalid or has expired." });
    }

    const customer = await Customer.findById(tokenDoc.customerId);
    if (!customer || customer.status === "deleted") {
      return res.status(400).json({ message: "Account no longer exists." });
    }
    if (tokenDoc.targetEmail && customer.email !== tokenDoc.targetEmail) {
      return res.status(400).json({ message: "This verification link no longer matches your email." });
    }

    tokenDoc.usedAt = new Date();
    await tokenDoc.save();

    customer.emailVerified = true;
    customer.emailVerifiedAt = new Date();
    await customer.save();

    res.json({ ok: true, message: "Email verified successfully." });
  })
);

router.post(
  "/auth/resend-verification",
  requireCustomerAuth,
  route(async (req, res) => {
    if (!checkRateLimit(`cust-resend:${req.customer._id}`, 3, 15 * 60 * 1000)) {
      return res.status(429).json({ message: "Please wait a few minutes before requesting another email." });
    }
    if (req.customer.emailVerified) {
      return res.json({ ok: true, alreadyVerified: true, message: "Your email is already verified." });
    }
    const rawToken = await issueEmailVerificationToken(req.customer, req.customer.email);
    const emailResult = await sendVerificationEmail({
      to: req.customer.email,
      fullName: req.customer.fullName,
      token: rawToken,
    });
    if (!emailResult.delivered) {
      return res.status(emailResult.configured ? 502 : 503).json({
        ok: false,
        configured: emailResult.configured,
        message: emailResult.reason,
      });
    }
    res.json({ ok: true, message: "Verification email sent. Please check your inbox." });
  })
);

router.post(
  "/auth/forgot-password",
  route(async (req, res) => {
    if (!checkRateLimit(`cust-forgot:${req.ip}`, 5, 15 * 60 * 1000)) {
      return res.status(429).json({ message: "Too many password reset requests. Please try again later." });
    }
    const email = normalizeEmail(req.body?.email);
    if (!email || !email.includes("@")) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }

    const emailConfig = isEmailProviderConfigured();
    if (!emailConfig.configured) {
      // Honest error: never fabricate email delivery when unconfigured
      return res.status(503).json({
        ok: false,
        configured: false,
        message:
          "Password recovery email is not configured on the server yet. Please contact DEKOY support for assistance.",
      });
    }

    const customer = await Customer.findOne({ email, status: "active" });
    if (customer) {
      await CustomerAuthToken.updateMany(
        { customerId: customer._id, type: "password_reset", usedAt: null },
        { $set: { usedAt: new Date() } }
      );
      const { raw, hash } = generateSecureToken(32);
      await CustomerAuthToken.create({
        tokenHash: hash,
        customerId: customer._id,
        type: "password_reset",
        targetEmail: email,
        expiresAt: new Date(Date.now() + RESET_TOKEN_HOURS * 60 * 60 * 1000),
      });
      await sendPasswordResetEmail({
        to: email,
        fullName: customer.fullName,
        token: raw,
      });
    }

    // Generic response to prevent email enumeration
    res.json({
      ok: true,
      message: "If an active account exists for that email, a password reset link has been sent.",
    });
  })
);

router.post(
  "/auth/reset-password",
  route(async (req, res) => {
    if (!checkRateLimit(`cust-reset:${req.ip}`, 10, 15 * 60 * 1000)) {
      return res.status(429).json({ message: "Too many reset attempts. Please try again later." });
    }
    const rawToken = String(req.body?.token || "").trim();
    const newPassword = String(req.body?.password || "");
    if (!rawToken || rawToken.length < 32) {
      return res.status(400).json({ message: "Invalid or expired password reset link." });
    }
    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      return res.status(400).json({ message: pwCheck.message });
    }

    const tokenHash = hashToken(rawToken);
    const tokenDoc = await CustomerAuthToken.findOne({
      tokenHash,
      type: "password_reset",
    });
    if (!tokenDoc || tokenDoc.usedAt || tokenDoc.expiresAt < new Date()) {
      return res.status(400).json({ message: "This password reset link is invalid or has expired." });
    }

    const customer = await Customer.findById(tokenDoc.customerId);
    if (!customer || customer.status !== "active") {
      return res.status(400).json({ message: "Account is not eligible for password reset." });
    }

    tokenDoc.usedAt = new Date();
    await tokenDoc.save();

    customer.passwordHash = await bcrypt.hash(newPassword, 12);
    customer.sessionVersion = (customer.sessionVersion || 1) + 1;
    await customer.save();

    // Invalidate ALL existing customer sessions after password reset
    await CustomerSession.updateMany(
      { customerId: customer._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await AuditLog.create({
      entityType: "customer",
      entityId: customer._id.toString(),
      action: "password_reset",
      actorId: customer._id.toString(),
      actorEmail: customer.email || customer.customerCode,
      summary: "Customer reset password and revoked existing sessions",
    }).catch(() => {});

    res.json({ ok: true, message: "Password updated successfully. Please sign in with your new password." });
  })
);

// =========================================================================
// 2. ACCOUNT OVERVIEW, PROFILE & SECURITY
// =========================================================================

router.get(
  "/auth/me",
  requireCustomerAuth,
  route(async (req, res) => {
    const customerId = req.customer._id;
    const [orders, returnsCount] = await Promise.all([
      Order.find({ customerId }).sort({ createdAt: -1 }).lean(),
      ReturnRequest.countDocuments({ customerId }),
    ]);

    const activeStatuses = new Set([
      "pending",
      "confirmed",
      "processing",
      "shipped",
      "out_for_delivery",
    ]);
    const totalOrders = orders.length;
    const activeOrders = orders.filter((o) => activeStatuses.has(o.status)).length;
    const deliveredOrders = orders.filter((o) => o.status === "delivered").length;

    const validWishlistIds = (req.customer.wishlistProductIds || []).filter((id) =>
      mongoose.Types.ObjectId.isValid(id)
    );
    const wishlistCount = validWishlistIds.length
      ? await Product.countDocuments({
          _id: { $in: validWishlistIds },
          status: "active",
          deletedAt: null,
        })
      : 0;

    res.setHeader("Cache-Control", "no-store");
    res.json({
      customer: sanitizeCustomerProfile(req.customer),
      emailProviderConfigured: isEmailProviderConfigured().configured,
      overview: {
        totalOrders,
        activeOrders,
        deliveredOrders,
        wishlistCount,
        returnsCount,
        recentOrders: orders.slice(0, 5).map(toPublicOrderSummary),
      },
    });
  })
);

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(100),
  email: z.string().trim().email("Enter a valid email address").max(160),
  phone: z.string().trim().min(10, "Enter a valid Bangladeshi mobile number").max(24),
  currentPassword: z.string().optional().default(""),
});

router.patch(
  "/profile",
  requireCustomerAuth,
  route(async (req, res) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: "Please check your profile fields.",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const customer = req.customer;
    const nextEmail = normalizeEmail(parsed.data.email);
    const nextPhone = normalizeBangladeshPhone(parsed.data.phone);
    if (!nextPhone) {
      return res.status(400).json({ message: "Enter a valid 11-digit Bangladeshi mobile number." });
    }

    const emailChanged = nextEmail !== customer.email;
    const phoneChanged = nextPhone !== customer.phone;

    // Require current password verification for sensitive email or phone updates
    if (emailChanged || phoneChanged) {
      if (!parsed.data.currentPassword) {
        return res.status(400).json({
          message: "Current password is required to change your email address or mobile number.",
        });
      }
      const valid = await bcrypt.compare(parsed.data.currentPassword, customer.passwordHash);
      if (!valid) {
        return res.status(401).json({ message: "Current password is incorrect." });
      }
    }

    // Prevent duplicates across accounts
    if (emailChanged) {
      const dupEmail = await Customer.exists({
        _id: { $ne: customer._id },
        email: nextEmail,
        status: { $ne: "deleted" },
      });
      if (dupEmail) {
        return res.status(409).json({ message: "This email address is already in use." });
      }
    }
    if (phoneChanged) {
      const dupPhone = await Customer.exists({
        _id: { $ne: customer._id },
        phone: nextPhone,
        status: { $ne: "deleted" },
      });
      if (dupPhone) {
        return res.status(409).json({ message: "This mobile number is already in use." });
      }
    }

    customer.fullName = parsed.data.fullName;
    let verificationNotice = "";
    if (emailChanged) {
      customer.email = nextEmail;
      customer.emailVerified = false;
      customer.emailVerifiedAt = null;
    }
    if (phoneChanged) {
      customer.phone = nextPhone;
      // Never mark updated phone as verified without phone ownership verification
      customer.phoneVerified = false;
    }
    await customer.save();

    if (emailChanged) {
      const rawToken = await issueEmailVerificationToken(customer, nextEmail);
      const emailRes = await sendVerificationEmail({
        to: nextEmail,
        fullName: customer.fullName,
        token: rawToken,
      });
      verificationNotice = emailRes.delivered
        ? "Email updated — a verification link has been sent to your new email."
        : "Email updated — please verify your new email once email delivery is configured.";
    }

    res.json({
      customer: sanitizeCustomerProfile(customer),
      message: verificationNotice || "Profile updated successfully.",
    });
  })
);

router.post(
  "/security/change-password",
  requireCustomerAuth,
  route(async (req, res) => {
    const currentPassword = String(req.body?.currentPassword || "");
    const newPassword = String(req.body?.newPassword || "");

    const valid = await bcrypt.compare(currentPassword, req.customer.passwordHash);
    if (!valid) {
      return res.status(401).json({ message: "Current password is incorrect." });
    }
    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      return res.status(400).json({ message: pwCheck.message });
    }

    req.customer.passwordHash = await bcrypt.hash(newPassword, 12);
    req.customer.sessionVersion = (req.customer.sessionVersion || 1) + 1;
    await req.customer.save();

    // Revoke all prior sessions and issue a fresh session token for current device
    await CustomerSession.updateMany(
      { customerId: req.customer._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    const fresh = await createCustomerSession(req.customer, req);

    await AuditLog.create({
      entityType: "customer",
      entityId: req.customer._id.toString(),
      action: "change_password",
      actorId: req.customer._id.toString(),
      actorEmail: req.customer.email || req.customer.customerCode,
      summary: "Customer changed password and invalidated prior sessions",
    }).catch(() => {});

    res.json({
      ok: true,
      token: fresh.token,
      expiresAt: fresh.expiresAt,
      message: "Password changed. All other devices have been signed out.",
    });
  })
);

router.post(
  "/security/delete-account",
  requireCustomerAuth,
  route(async (req, res) => {
    const currentPassword = String(req.body?.currentPassword || "");
    const confirmation = String(req.body?.confirmation || "").trim();
    if (confirmation !== "DELETE ACCOUNT") {
      return res.status(400).json({ message: 'Type "DELETE ACCOUNT" exactly to confirm.' });
    }
    const valid = await bcrypt.compare(currentPassword, req.customer.passwordHash);
    if (!valid) {
      return res.status(401).json({ message: "Current password is incorrect." });
    }

    const customer = req.customer;
    const oldCode = customer.customerCode;

    // Anonymize PII while strictly preserving historical Orders, Invoices, and financial records!
    customer.fullName = "Deleted Customer";
    customer.email = undefined;
    customer.phone = undefined;
    customer.addresses = [];
    customer.defaultAddressId = null;
    customer.wishlistProductIds = [];
    customer.emailVerified = false;
    customer.phoneVerified = false;
    customer.status = "deleted";
    customer.anonymizedAt = new Date();
    customer.sessionVersion = (customer.sessionVersion || 1) + 1;
    customer.passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
    await customer.save();

    await Promise.all([
      CustomerSession.updateMany(
        { customerId: customer._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      ),
      CustomerAuthToken.deleteMany({ customerId: customer._id }),
      AuditLog.create({
        entityType: "customer",
        entityId: customer._id.toString(),
        action: "account_deleted_anonymized",
        actorId: customer._id.toString(),
        actorEmail: oldCode,
        summary: `Customer ${oldCode} deleted account (PII anonymized; historical orders & invoices retained)`,
      }).catch(() => {}),
    ]);

    res.json({
      ok: true,
      message: "Your account has been deleted and personal details anonymized.",
    });
  })
);

// =========================================================================
// 3. SAVED DELIVERY ADDRESSES CRUD
// =========================================================================

const addressSchema = z.object({
  label: z.string().trim().min(1).max(40).default("Home"),
  recipientName: z.string().trim().min(2, "Recipient name is required").max(100),
  phone: z.string().trim().min(10, "Recipient mobile number is required").max(24),
  altPhone: z.string().trim().max(24).optional().default(""),
  district: z.string().trim().min(2, "District is required").max(80),
  area: z.string().trim().min(2, "Area / Thana is required").max(100),
  house: z.string().trim().max(120).optional().default(""),
  road: z.string().trim().max(120).optional().default(""),
  addressLine1: z.string().trim().min(5, "Complete delivery address is required").max(240),
  postalCode: z.string().trim().max(20).optional().default(""),
  deliveryNote: z.string().trim().max(240).optional().default(""),
  isDefault: z.boolean().optional().default(false),
});

router.get(
  "/addresses",
  requireCustomerAuth,
  route(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(sanitizeCustomerProfile(req.customer).addresses);
  })
);

router.post(
  "/addresses",
  requireCustomerAuth,
  route(async (req, res) => {
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: "Please check your address fields.",
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const normPhone = normalizeBangladeshPhone(parsed.data.phone);
    if (!normPhone) {
      return res.status(400).json({ message: "Enter a valid 11-digit Bangladeshi mobile number." });
    }

    const customer = req.customer;
    if ((customer.addresses || []).length >= 10) {
      return res.status(400).json({ message: "You can save up to 10 delivery addresses." });
    }

    const newAddr = {
      ...parsed.data,
      phone: normPhone,
      altPhone: parsed.data.altPhone ? normalizeBangladeshPhone(parsed.data.altPhone) || parsed.data.altPhone : "",
    };
    customer.addresses.push(newAddr);
    const createdSub = customer.addresses[customer.addresses.length - 1];
    const preferredId =
      parsed.data.isDefault || customer.addresses.length === 1
        ? createdSub._id.toString()
        : customer.defaultAddressId;

    const reconciled = reconcileDefaultAddress(
      customer.addresses.map((a) => a.toObject()),
      preferredId
    );
    customer.addresses.forEach((a) => {
      a.isDefault = a._id.toString() === reconciled.defaultAddressId;
    });
    customer.defaultAddressId = reconciled.defaultAddressId;
    await customer.save();

    res.status(201).json({
      customer: sanitizeCustomerProfile(customer),
      addresses: sanitizeCustomerProfile(customer).addresses,
    });
  })
);

router.patch(
  "/addresses/:addressId",
  requireCustomerAuth,
  route(async (req, res) => {
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: "Please check your address fields.",
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const normPhone = normalizeBangladeshPhone(parsed.data.phone);
    if (!normPhone) {
      return res.status(400).json({ message: "Enter a valid 11-digit Bangladeshi mobile number." });
    }

    const customer = req.customer;
    const addr = customer.addresses.id(req.params.addressId);
    if (!addr) return res.status(404).json({ message: "Address not found." });

    Object.assign(addr, {
      ...parsed.data,
      phone: normPhone,
      altPhone: parsed.data.altPhone ? normalizeBangladeshPhone(parsed.data.altPhone) || parsed.data.altPhone : "",
    });

    const preferredId = parsed.data.isDefault
      ? addr._id.toString()
      : customer.defaultAddressId;
    const reconciled = reconcileDefaultAddress(
      customer.addresses.map((a) => a.toObject()),
      preferredId
    );
    customer.addresses.forEach((a) => {
      a.isDefault = a._id.toString() === reconciled.defaultAddressId;
    });
    customer.defaultAddressId = reconciled.defaultAddressId;
    await customer.save();

    res.json({
      customer: sanitizeCustomerProfile(customer),
      addresses: sanitizeCustomerProfile(customer).addresses,
    });
  })
);

router.post(
  "/addresses/:addressId/default",
  requireCustomerAuth,
  route(async (req, res) => {
    const customer = req.customer;
    const addr = customer.addresses.id(req.params.addressId);
    if (!addr) return res.status(404).json({ message: "Address not found." });

    const idStr = addr._id.toString();
    customer.addresses.forEach((a) => {
      a.isDefault = a._id.toString() === idStr;
    });
    customer.defaultAddressId = idStr;
    await customer.save();

    res.json({
      customer: sanitizeCustomerProfile(customer),
      addresses: sanitizeCustomerProfile(customer).addresses,
    });
  })
);

router.delete(
  "/addresses/:addressId",
  requireCustomerAuth,
  route(async (req, res) => {
    const customer = req.customer;
    const addr = customer.addresses.id(req.params.addressId);
    if (!addr) return res.status(404).json({ message: "Address not found." });

    const wasDefault = addr._id.toString() === String(customer.defaultAddressId || "");
    addr.deleteOne();

    const reconciled = reconcileDefaultAddress(
      customer.addresses.map((a) => a.toObject()),
      wasDefault ? null : customer.defaultAddressId
    );
    customer.addresses.forEach((a) => {
      a.isDefault = a._id.toString() === reconciled.defaultAddressId;
    });
    customer.defaultAddressId = reconciled.defaultAddressId;
    await customer.save();

    res.json({
      customer: sanitizeCustomerProfile(customer),
      addresses: sanitizeCustomerProfile(customer).addresses,
    });
  })
);

// =========================================================================
// 4. CUSTOMER ORDERS, REAL-TIME TRACKING, GUEST CLAIM, CANCEL & INVOICE
// =========================================================================

router.get(
  "/orders",
  requireCustomerAuth,
  route(async (req, res) => {
    const filterKey = String(req.query.filter || "all").toLowerCase();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(30, Math.max(5, Number(req.query.limit) || 12));

    const query = { customerId: req.customer._id };
    if (filterKey === "active") {
      query.status = { $in: ["pending", "confirmed", "processing", "shipped", "out_for_delivery"] };
    } else if (filterKey === "delivered") {
      query.status = "delivered";
    } else if (filterKey === "cancelled") {
      query.status = "cancelled";
    } else if (filterKey === "returned") {
      query.status = { $in: ["returned", "partially_returned", "returned_to_origin", "returning_to_origin"] };
    }

    const [orders, total] = await Promise.all([
      Order.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Order.countDocuments(query),
    ]);

    res.setHeader("Cache-Control", "no-store");
    res.json({
      orders: orders.map(toPublicOrderSummary),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  })
);

router.get(
  "/orders/:orderNumber",
  requireCustomerAuth,
  route(async (req, res) => {
    const order = await Order.findOne({
      orderNumber: req.params.orderNumber,
      customerId: req.customer._id,
    }).lean();
    if (!order) return res.status(404).json({ message: "Order not found." });

    const returns = await ReturnRequest.find({
      orderId: order._id,
      customerId: req.customer._id,
    })
      .sort({ createdAt: -1 })
      .lean();

    res.setHeader("Cache-Control", "no-store");
    res.json({
      ...toPublicOrderSummary(order),
      returnRequests: returns.map((r) => ({
        id: r._id.toString(),
        returnNumber: r.returnNumber,
        type: r.type,
        status: r.status,
        reason: r.reason,
        items: (r.items || []).map((it) => ({
          productName: it.productName,
          size: it.size,
          color: it.color,
          quantity: it.quantity,
        })),
        refundAmountMinor: r.refundAmountMinor || 0,
        createdAt: r.createdAt,
      })),
    });
  })
);

router.get(
  "/orders/:orderNumber/invoice",
  requireCustomerAuth,
  route(async (req, res) => {
    const [order, settings] = await Promise.all([
      Order.findOne({
        orderNumber: req.params.orderNumber,
        customerId: req.customer._id,
      }).lean(),
      SiteSettings.findOne({ key: "default" }).lean(),
    ]);
    if (!order) return res.status(404).json({ message: "Invoice not found." });

    // Strictly sanitized customer invoice payload — ZERO internal costs, profit margins, settlements, or admin notes!
    const safeOrder = {
      orderNumber: order.orderNumber,
      status: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      currency: order.currency || "BDT",
      createdAt: order.createdAt,
      customer: {
        fullName: order.customer?.fullName || "",
        phone: order.customer?.phone || "",
        addressLine1: order.customer?.addressLine1 || "",
        area: order.customer?.area || "",
        district: order.customer?.district || "",
        city: order.customer?.city || "",
      },
      items: (order.items || []).map((it) => ({
        productName: it.productName,
        size: it.size,
        color: it.color,
        quantity: it.quantity,
        unitPriceMinor: it.unitPriceMinor,
        lineTotalMinor: it.lineTotalMinor,
      })),
      subtotalMinor: order.subtotalMinor,
      discountCode: order.discountCode || null,
      discountMinor: order.discountMinor || 0,
      shippingMinor: order.shippingMinor || 0,
      totalMinor: order.totalMinor,
      paymentCollectedMinor: order.paymentCollectedMinor || 0,
      refundMinor: order.refundMinor || 0,
      refunds: (order.refunds || []).map((r) => ({
        amountMinor: r.amountMinor,
        method: r.method,
        refundedAt: r.refundedAt,
      })),
    };

    res.setHeader("Cache-Control", "no-store");
    res.json({ order: safeOrder, settings });
  })
);

router.post(
  "/orders/claim",
  requireCustomerAuth,
  route(async (req, res) => {
    if (!checkRateLimit(`cust-claim:${req.customer._id}`, 10, 15 * 60 * 1000)) {
      return res.status(429).json({ message: "Too many claim attempts. Please try again later." });
    }
    const orderNumber = String(req.body?.orderNumber || "").trim().toUpperCase();
    const trackingToken = String(req.body?.trackingToken || "").trim();
    const phone = String(req.body?.phone || "").trim();
    const areaOrDistrict = String(req.body?.areaOrDistrict || "").trim();

    if (!orderNumber) {
      return res.status(400).json({ message: "Order ID is required." });
    }

    const order = await Order.findOne({ orderNumber });
    const verification = verifyGuestOrderClaim({
      order,
      trackingToken,
      phone,
      areaOrDistrict,
    });
    if (!verification.allowed) {
      return res.status(403).json({ message: verification.reason });
    }

    order.customerId = req.customer._id;
    order.claimedAt = new Date();
    order.claimedVia = verification.method;
    await order.save();

    await AuditLog.create({
      entityType: "order",
      entityId: order._id.toString(),
      action: "guest_order_claimed",
      actorId: req.customer._id.toString(),
      actorEmail: req.customer.email || req.customer.customerCode,
      summary: `Customer ${req.customer.customerCode} linked guest order ${order.orderNumber} via ${verification.method}`,
    }).catch(() => {});

    res.json({
      ok: true,
      order: toPublicOrderSummary(order.toObject()),
      message: `Order ${order.orderNumber} has been linked to your account.`,
    });
  })
);

router.post(
  "/orders/:orderNumber/request-cancel",
  requireCustomerAuth,
  route(async (req, res) => {
    const reason = String(req.body?.reason || "Customer requested cancellation").trim().slice(0, 240);
    const order = await Order.findOne({
      orderNumber: req.params.orderNumber,
      customerId: req.customer._id,
    });
    if (!order) return res.status(404).json({ message: "Order not found." });

    if (!["pending", "confirmed"].includes(order.status)) {
      return res.status(400).json({
        message: "This order can no longer be cancelled online because it is already being prepared or shipped.",
      });
    }

    const prevStatus = order.status;
    if (order.reservationState === "reserved" && !order.stockRestored) {
      for (const item of order.items || []) {
        const prod = await Product.findOneAndUpdate(
          { _id: item.productId, "variants.sku": item.sku },
          {
            $inc: {
              "variants.$.stock": item.quantity,
              "variants.$.reservedStock": -item.quantity,
            },
          },
          { new: true }
        );
        const variant = prod?.variants?.find((v) => v.sku === item.sku);
        if (variant && variant.reservedStock < 0) {
          variant.reservedStock = 0;
          await prod.save();
        }
        const newStock = variant?.stock ?? item.quantity;
        await InventoryMovement.create({
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          size: item.size,
          color: item.color,
          type: "release",
          quantityDelta: item.quantity,
          unitCostMinor: item.unitCostMinor || 0,
          previousStock: Math.max(0, newStock - item.quantity),
          newStock,
          orderId: order._id,
          orderNumber: order.orderNumber,
          note: `Released on customer cancellation (${reason})`,
          actorEmail: req.customer.email || req.customer.customerCode,
        }).catch(() => {});
      }
      order.reservationState = "released";
      order.stockRestored = true;
    }

    order.status = "cancelled";
    order.settlementStatus = "not_applicable";
    order.cancellation = {
      reason,
      cancelledAt: new Date(),
      cancelledBy: `customer:${req.customer.customerCode}`,
      stageAtCancellation: prevStatus,
      expenseMinor: 0,
    };
    order.statusHistory.push({
      previousStatus: prevStatus,
      status: "cancelled",
      paymentStatus: order.paymentStatus,
      settlementStatus: order.settlementStatus,
      note: `Cancelled by customer: ${reason}`,
      source: "customer",
      actorEmail: req.customer.email || req.customer.customerCode,
    });
    await order.save();

    await AuditLog.create({
      entityType: "order",
      entityId: order._id.toString(),
      action: "customer_cancel",
      actorId: req.customer._id.toString(),
      actorEmail: req.customer.email || req.customer.customerCode,
      summary: `Customer cancelled order ${order.orderNumber} (${reason})`,
    }).catch(() => {});

    res.json({
      ok: true,
      order: toPublicOrderSummary(order.toObject()),
      message: `Order ${order.orderNumber} has been cancelled.`,
    });
  })
);

// =========================================================================
// 5. WISHLIST PERSISTENCE & GUEST MERGE
// =========================================================================

router.get(
  "/wishlist",
  requireCustomerAuth,
  route(async (req, res) => {
    const rawIds = req.customer.wishlistProductIds || [];
    const validIds = rawIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    const found = validIds.length
      ? await Product.find({
          _id: { $in: validIds },
          status: "active",
          deletedAt: null,
        }).lean()
      : [];

    const byId = new Map(found.map((p) => [p._id.toString(), toPublicProduct(p)]));
    const products = validIds.map((id) => byId.get(id)).filter(Boolean);
    const unavailableCount = Math.max(0, rawIds.length - products.length);

    res.setHeader("Cache-Control", "no-store");
    res.json({
      productIds: products.map((p) => p.id),
      products,
      unavailableCount,
    });
  })
);

router.post(
  "/wishlist/toggle",
  requireCustomerAuth,
  route(async (req, res) => {
    const productId = String(req.body?.productId || "").trim();
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({ message: "Invalid product." });
    }
    const current = new Set(req.customer.wishlistProductIds || []);
    let saved = false;
    if (current.has(productId)) {
      current.delete(productId);
      saved = false;
    } else {
      const exists = await Product.exists({
        _id: productId,
        status: "active",
        deletedAt: null,
      });
      if (!exists) return res.status(404).json({ message: "Product is no longer available." });
      current.add(productId);
      saved = true;
    }
    req.customer.wishlistProductIds = Array.from(current);
    await req.customer.save();
    res.json({ saved, productIds: req.customer.wishlistProductIds });
  })
);

router.post(
  "/wishlist/merge",
  requireCustomerAuth,
  route(async (req, res) => {
    const incoming = Array.isArray(req.body?.productIds)
      ? req.body.productIds.filter((id) => mongoose.Types.ObjectId.isValid(id))
      : [];
    if (incoming.length > 0) {
      const active = await Product.find({
        _id: { $in: incoming },
        status: "active",
        deletedAt: null,
      })
        .select("_id")
        .lean();
      const activeIds = active.map((p) => p._id.toString());
      req.customer.wishlistProductIds = Array.from(
        new Set([...(req.customer.wishlistProductIds || []), ...activeIds])
      );
      await req.customer.save();
    }
    res.json({ productIds: req.customer.wishlistProductIds });
  })
);

// =========================================================================
// 6. CUSTOMER RETURNS & EXCHANGES (INTEGRATES WITH EXISTING ADMIN RETURNS)
// =========================================================================

router.get(
  "/returns",
  requireCustomerAuth,
  route(async (req, res) => {
    const customerOrders = await Order.find({ customerId: req.customer._id })
      .select("_id")
      .lean();
    const orderIds = customerOrders.map((o) => o._id);

    const list = await ReturnRequest.find({
      $or: [{ customerId: req.customer._id }, { orderId: { $in: orderIds } }],
    })
      .sort({ createdAt: -1 })
      .lean();

    res.setHeader("Cache-Control", "no-store");
    res.json(
      list.map((r) => ({
        id: r._id.toString(),
        returnNumber: r.returnNumber,
        orderNumber: r.orderNumber,
        type: r.type,
        status: r.status,
        reason: r.reason,
        customerNote: r.customerNote || "",
        requestedReplacementVariant: r.requestedReplacementVariant || "",
        items: (r.items || []).map((it) => ({
          productName: it.productName,
          size: it.size,
          color: it.color,
          quantity: it.quantity,
          unitPriceMinor: it.unitPriceMinor,
        })),
        refundAmountMinor: r.refundAmountMinor || 0,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      }))
    );
  })
);

const customerReturnSchema = z.object({
  orderNumber: z.string().trim().min(3),
  type: z.enum(["return", "exchange"]).default("return"),
  reason: z.string().trim().min(3, "Please select or enter a reason").max(300),
  customerNote: z.string().trim().max(600).optional().default(""),
  requestedReplacementVariant: z.string().trim().max(120).optional().default(""),
  items: z
    .array(
      z.object({
        sku: z.string().min(1),
        quantity: z.number().int().min(1),
      })
    )
    .min(1, "Select at least one item"),
});

router.post(
  "/returns",
  requireCustomerAuth,
  route(async (req, res) => {
    const parsed = customerReturnSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: "Please check your return request details.",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const order = await Order.findOne({
      orderNumber: parsed.data.orderNumber,
      customerId: req.customer._id,
    });
    if (!order) return res.status(404).json({ message: "Order not found." });

    if (!["delivered", "partially_returned"].includes(order.status)) {
      return res.status(400).json({
        message: "Returns or exchanges can only be requested for delivered orders.",
      });
    }

    // Prevent duplicate active return request on the same order
    const activeReq = await ReturnRequest.findOne({
      orderId: order._id,
      status: { $in: ["requested", "approved", "in_transit", "received", "under_inspection"] },
    }).lean();
    if (activeReq) {
      return res.status(409).json({
        message: `Return request ${activeReq.returnNumber} is already open for this order.`,
      });
    }

    // Validate item quantities against original purchase minus already returned
    const snapshots = [];
    for (const reqItem of parsed.data.items) {
      const orderItem = (order.items || []).find((i) => i.sku === reqItem.sku);
      if (!orderItem) {
        return res.status(400).json({ message: "Selected item was not found in this order." });
      }
      const remaining = Math.max(0, (orderItem.quantity || 0) - (orderItem.returnedQty || 0));
      if (reqItem.quantity > remaining) {
        return res.status(400).json({
          message: `Cannot request more than ${remaining} unit(s) for ${orderItem.productName}.`,
        });
      }
      snapshots.push({
        productId: String(orderItem.productId),
        productName: orderItem.productName,
        sku: orderItem.sku,
        size: orderItem.size,
        color: orderItem.color,
        quantity: reqItem.quantity,
        unitPriceMinor: orderItem.unitPriceMinor,
        unitCostMinor: orderItem.unitCostMinor || 0,
        condition: "pending",
        restockedQty: 0,
        replacementSku: parsed.data.requestedReplacementVariant || "",
      });
    }

    const returnNumber = await nextReturnNumber();
    const created = await ReturnRequest.create({
      returnNumber,
      orderId: order._id,
      orderNumber: order.orderNumber,
      customerId: req.customer._id,
      customerName: req.customer.fullName,
      customerPhone: req.customer.phone || order.customer?.phone || "",
      customerNote: parsed.data.customerNote,
      requestedReplacementVariant: parsed.data.requestedReplacementVariant,
      type: parsed.data.type,
      status: "requested",
      reason: parsed.data.reason,
      items: snapshots,
      createdBy: `customer:${req.customer.customerCode}`,
      statusHistory: [
        {
          previousStatus: "",
          status: "requested",
          note: `Submitted by customer (${parsed.data.type}): ${parsed.data.reason}`,
          actorEmail: req.customer.email || req.customer.customerCode,
        },
      ],
    });

    // Mark order returnStatus = requested (NEVER auto-approves, auto-refunds, or restores stock!)
    order.returnStatus = "requested";
    order.statusHistory.push({
      previousStatus: order.status,
      status: order.status,
      paymentStatus: order.paymentStatus,
      settlementStatus: order.settlementStatus,
      note: `Customer submitted ${parsed.data.type} request ${returnNumber} (${parsed.data.reason})`,
      source: "customer",
      actorEmail: req.customer.email || req.customer.customerCode,
    });
    await order.save();

    res.status(201).json({
      id: created._id.toString(),
      returnNumber: created.returnNumber,
      orderNumber: created.orderNumber,
      type: created.type,
      status: created.status,
      message: `Your ${parsed.data.type} request (${returnNumber}) has been submitted for review.`,
    });
  })
);

router.post("/reviews", requireCustomerAuth, route(async (req, res) => {
  const parsed = z.object({
    productId: z.string().regex(/^[a-f\d]{24}$/i),
    rating: z.number().int().min(1).max(5),
    body: z.string().trim().min(5).max(1000),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Enter a rating and review." });

  const productId = parsed.data.productId.toLowerCase();
  const customerId = req.customer._id;
  const [product, order] = await Promise.all([
    Product.exists({ _id: productId, status: "active", deletedAt: null }),
    Order.exists({
      customerId,
      status: { $in: ["delivered", "partially_returned"] },
      items: { $elemMatch: {
        productId,
        $or: [{ returnedQty: { $exists: false } }, { returnedQty: 0 }],
      } },
    }),
  ]);
  if (!product || !order) return res.status(403).json({ message: "Only customers who received this product can review it." });
  const id = `${customerId}:${productId}`;
  try {
    await Review.create({ ...parsed.data, productId, _id: id, customerId });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "You already submitted a review for this product." });
    throw error;
  }
  return res.status(201).json({ status: "pending" });
}));

module.exports = {
  customerRouter: router,
  resolveOptionalCustomer,
  requireCustomerAuth,
  getCustomerJwtSecret,
};
