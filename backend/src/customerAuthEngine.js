/**
 * DEKOY Customer Authentication, Normalization & Ownership Engine
 * Pure, deterministic helpers shared by customer routes and unit tests.
 */

const crypto = require("crypto");

/**
 * Normalizes email addresses consistently (trim + lowercase).
 */
function normalizeEmail(raw) {
  return String(raw || "").trim().toLowerCase();
}

/**
 * Normalizes Bangladeshi mobile numbers to canonical 11-digit local form (01XXXXXXXXX).
 * Accepts: "01799-093453", "+880 1799 093453", "8801799093453", "01799093453".
 * Returns "" if invalid.
 */
function normalizeBangladeshPhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("8801")) {
    const local = digits.slice(2);
    return /^01[3-9]\d{8}$/.test(local) ? local : "";
  }
  if (digits.length === 11 && /^01[3-9]\d{8}$/.test(digits)) {
    return digits;
  }
  return "";
}

/**
 * Validates password strength: min 8 chars, at least 1 uppercase, 1 lowercase, 1 number.
 */
function validatePasswordStrength(password) {
  const pw = String(password || "");
  if (pw.length < 8) {
    return { valid: false, message: "Password must be at least 8 characters long." };
  }
  if (pw.length > 128) {
    return { valid: false, message: "Password must be 128 characters or fewer." };
  }
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) {
    return {
      valid: false,
      message: "Password must include uppercase, lowercase, and at least one number.",
    };
  }
  return { valid: true };
}

/**
 * Cryptographically secure random token + SHA-256 hash (only hash stored in MongoDB).
 */
function generateSecureToken(bytes = 32) {
  const raw = crypto.randomBytes(bytes).toString("hex");
  const hash = hashToken(raw);
  return { raw, hash };
}

function hashToken(raw) {
  return crypto.createHash("sha256").update(String(raw || "")).digest("hex");
}

/**
 * Builds safe public initials (max 2 uppercase characters) — no human photos ever.
 */
function computeInitials(fullName) {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "DK";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Sanitizes a Customer MongoDB document for safe customer-facing API responses.
 * NEVER exposes passwordHash, sessionVersion, tokens, or internal admin fields.
 */
function sanitizeCustomerProfile(doc) {
  if (!doc) return null;
  const addresses = (doc.addresses || []).map((a) => ({
    id: String(a._id || a.id),
    label: a.label || "Home",
    recipientName: a.recipientName || "",
    phone: a.phone || "",
    altPhone: a.altPhone || "",
    district: a.district || "",
    area: a.area || "",
    house: a.house || "",
    road: a.road || "",
    addressLine1: a.addressLine1 || "",
    postalCode: a.postalCode || "",
    deliveryNote: a.deliveryNote || "",
    isDefault: Boolean(a.isDefault || String(a._id || a.id) === String(doc.defaultAddressId || "")),
  }));

  return {
    id: String(doc._id || doc.id),
    customerCode: doc.customerCode || "",
    fullName: doc.fullName || "",
    initials: computeInitials(doc.fullName),
    email: doc.email || "",
    phone: doc.phone || "",
    emailVerified: Boolean(doc.emailVerified),
    emailVerifiedAt: doc.emailVerifiedAt || null,
    phoneVerified: Boolean(doc.phoneVerified),
    status: doc.status || "active",
    defaultAddressId: doc.defaultAddressId ? String(doc.defaultAddressId) : null,
    addresses,
    wishlistProductIds: Array.isArray(doc.wishlistProductIds) ? doc.wishlistProductIds : [],
    termsAcceptedAt: doc.termsAcceptedAt || null,
    lastLoginAt: doc.lastLoginAt || null,
    createdAt: doc.createdAt || null,
  };
}

/**
 * Enforces single default address invariant across a customer's addresses array.
 */
function reconcileDefaultAddress(addresses, preferredDefaultId = null) {
  const list = (addresses || []).map((a) => ({ ...a }));
  if (list.length === 0) {
    return { addresses: [], defaultAddressId: null };
  }
  const preferredStr = preferredDefaultId ? String(preferredDefaultId) : "";
  let chosen = list.find((a) => String(a._id || a.id) === preferredStr);
  if (!chosen) {
    chosen = list.find((a) => a.isDefault) || list[0];
  }
  const chosenId = String(chosen._id || chosen.id);
  for (const a of list) {
    a.isDefault = String(a._id || a.id) === chosenId;
  }
  return { addresses: list, defaultAddressId: chosenId };
}

/**
 * Verifies whether a customer may claim an unlinked guest order.
 * NEVER links purely by email or phone alone!
 * Requires EITHER:
 *  1. Exact match of the order's cryptographically random trackingToken, OR
 *  2. Exact match of orderNumber + normalized order phone + delivery area/district match.
 */
function verifyGuestOrderClaim({ order, trackingToken, phone, areaOrDistrict }) {
  if (!order) {
    return { allowed: false, reason: "Order not found." };
  }
  if (order.customerId) {
    return { allowed: false, reason: "This order is already linked to an account." };
  }

  const submittedToken = String(trackingToken || "").trim();
  if (submittedToken && order.trackingToken) {
    const a = Buffer.from(submittedToken);
    const b = Buffer.from(String(order.trackingToken));
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { allowed: true, method: "tracking_token" };
    }
    return { allowed: false, reason: "Invalid tracking token for this order." };
  }

  const normSubmittedPhone = normalizeBangladeshPhone(phone);
  const normOrderPhone = normalizeBangladeshPhone(order.customer?.phone);
  const submittedArea = String(areaOrDistrict || "").trim().toLowerCase();
  const orderArea = String(order.customer?.area || "").trim().toLowerCase();
  const orderDistrict = String(order.customer?.district || order.customer?.city || "")
    .trim()
    .toLowerCase();

  if (
    normSubmittedPhone &&
    normOrderPhone &&
    normSubmittedPhone === normOrderPhone &&
    submittedArea.length >= 2 &&
    (orderArea === submittedArea ||
      orderDistrict === submittedArea ||
      (orderArea && orderArea.includes(submittedArea)) ||
      (orderDistrict && orderDistrict.includes(submittedArea)))
  ) {
    return { allowed: true, method: "phone_and_delivery_area" };
  }

  return {
    allowed: false,
    reason:
      "Ownership could not be verified. Provide the order tracking token or the exact mobile number and delivery area used at checkout.",
  };
}

/**
 * Validates that a post-login redirect path is a safe same-origin relative path.
 */
function sanitizeRedirectPath(raw, fallback = "/account") {
  const s = String(raw || "").trim();
  if (!s || !s.startsWith("/") || s.startsWith("//") || s.startsWith("/admin")) {
    return fallback;
  }
  return s;
}

module.exports = {
  normalizeEmail,
  normalizeBangladeshPhone,
  validatePasswordStrength,
  generateSecureToken,
  hashToken,
  computeInitials,
  sanitizeCustomerProfile,
  reconcileDefaultAddress,
  verifyGuestOrderClaim,
  sanitizeRedirectPath,
};
