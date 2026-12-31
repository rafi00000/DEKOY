import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const jwt = require(path.resolve(__dirname, "../../../backend/node_modules/jsonwebtoken"));
const {
  computeInitials,
  generateSecureToken,
  hashToken,
  normalizeBangladeshPhone,
  normalizeEmail,
  reconcileDefaultAddress,
  sanitizeCustomerProfile,
  sanitizeRedirectPath,
  validatePasswordStrength,
  verifyGuestOrderClaim,
} = require(path.resolve(__dirname, "../../../backend/src/customerAuthEngine.js"));
const {
  isEmailProviderConfigured,
  sendVerificationEmail,
} = require(path.resolve(__dirname, "../../../backend/src/customerEmailService.js"));
const { getCustomerJwtSecret } = require(
  path.resolve(__dirname, "../../../backend/src/customerRoutes.js")
);

describe("DEKOY Customer Account, Security & Isolation Tests", () => {
  it("normalizes emails and Bangladeshi mobile numbers strictly", () => {
    expect(normalizeEmail("  Rafi.Ahmed@Example.COM  ")).toBe("rafi.ahmed@example.com");
    expect(normalizeBangladeshPhone("+880 1799-093453")).toBe("01799093453");
    expect(normalizeBangladeshPhone("8801811223344")).toBe("01811223344");
    expect(normalizeBangladeshPhone("01911-000111")).toBe("01911000111");
    expect(normalizeBangladeshPhone("01111222333")).toBe(""); // invalid BD prefix 011
    expect(normalizeBangladeshPhone("12345")).toBe("");
  });

  it("enforces strong passwords and cryptographic SHA-256 token hashing", () => {
    expect(validatePasswordStrength("short1A").valid).toBe(false);
    expect(validatePasswordStrength("alllowercase123").valid).toBe(false);
    expect(validatePasswordStrength("ALLUPPERCASE123").valid).toBe(false);
    expect(validatePasswordStrength("NoNumbersHere").valid).toBe(false);
    expect(validatePasswordStrength("DekoyStyle2026").valid).toBe(true);

    const { raw, hash } = generateSecureToken(32);
    expect(raw.length).toBe(64);
    expect(hash.length).toBe(64);
    expect(hash).not.toBe(raw);
    expect(hashToken(raw)).toBe(hash);
  });

  it("sanitizes customer profiles strictly without exposing password hashes or tokens", () => {
    const profile = sanitizeCustomerProfile({
      _id: "cust_1",
      customerCode: "CUS-10001",
      fullName: "Tanvir Ahmed Chowdhury",
      email: "tanvir@example.com",
      phone: "01711223344",
      passwordHash: "$2a$12$SUPERSECRETHASH",
      sessionVersion: 3,
      emailVerified: true,
      phoneVerified: false,
      status: "active",
      addresses: [],
      wishlistProductIds: ["prod_1"],
    });

    expect(profile.initials).toBe("TC");
    expect(computeInitials("Rafi")).toBe("RA");
    expect(JSON.stringify(profile)).not.toContain("SUPERSECRETHASH");
    expect(profile).not.toHaveProperty("passwordHash");
    expect(profile).not.toHaveProperty("sessionVersion");
  });

  it("maintains single default address invariant across add, switch, and delete", () => {
    const addrs = [
      { id: "a1", label: "Home", isDefault: true },
      { id: "a2", label: "Office", isDefault: true },
    ];
    const r1 = reconcileDefaultAddress(addrs, "a2");
    expect(r1.defaultAddressId).toBe("a2");
    expect(r1.addresses.filter((a: { isDefault: boolean }) => a.isDefault)).toHaveLength(1);

    // Removing default falls back cleanly to remaining eligible address
    const r2 = reconcileDefaultAddress([addrs[0]], null);
    expect(r2.defaultAddressId).toBe("a1");
    expect(r2.addresses[0].isDefault).toBe(true);

    // Empty list leaves default unset
    const r3 = reconcileDefaultAddress([], null);
    expect(r3.defaultAddressId).toBeNull();
  });

  it("requires verified ownership for guest order claiming and blocks claiming others' orders", () => {
    const guestOrder = {
      orderNumber: "DK-10025",
      customerId: null,
      trackingToken: "tok_99887766554433221100aabbccddeeff",
      customer: {
        phone: "01799-093453",
        area: "Banani",
        district: "Dhaka",
      },
    };

    // Phone alone WITHOUT area/district or token MUST be rejected
    expect(
      verifyGuestOrderClaim({
        order: guestOrder,
        phone: "01799093453",
        areaOrDistrict: "",
      }).allowed
    ).toBe(false);

    // Wrong tracking token rejected
    expect(
      verifyGuestOrderClaim({
        order: guestOrder,
        trackingToken: "tok_wrong",
      }).allowed
    ).toBe(false);

    // Valid tracking token allowed
    expect(
      verifyGuestOrderClaim({
        order: guestOrder,
        trackingToken: "tok_99887766554433221100aabbccddeeff",
      })
    ).toEqual({ allowed: true, method: "tracking_token" });

    // Valid normalized phone + delivery area allowed
    expect(
      verifyGuestOrderClaim({
        order: guestOrder,
        phone: "+880 1799 093453",
        areaOrDistrict: "banani",
      })
    ).toEqual({ allowed: true, method: "phone_and_delivery_area" });

    // Already linked order cannot be hijacked by another customer
    expect(
      verifyGuestOrderClaim({
        order: { ...guestOrder, customerId: "other_customer_id" },
        trackingToken: "tok_99887766554433221100aabbccddeeff",
      }).allowed
    ).toBe(false);
  });

  it("blocks unsafe open redirects and admin redirects after customer login", () => {
    expect(sanitizeRedirectPath("/checkout")).toBe("/checkout");
    expect(sanitizeRedirectPath("/checkout?mode=buy-now")).toBe("/checkout?mode=buy-now");
    expect(sanitizeRedirectPath("/admin/orders")).toBe("/account");
    expect(sanitizeRedirectPath("//evil.com/phish")).toBe("/account");
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/account");
  });

  it("never fabricates email delivery success when email provider is unconfigured", async () => {
    const emptyEnv = {};
    expect(isEmailProviderConfigured(emptyEnv)).toEqual({
      configured: false,
      provider: "none",
    });

    const result = await sendVerificationEmail(
      { to: "user@example.com", fullName: "Test User", token: "raw-token-123" },
      emptyEnv
    );
    expect(result.delivered).toBe(false);
    expect(result.configured).toBe(false);
  });

  it("strictly isolates customer tokens from admin JWT verification", () => {
    const adminSecret = "dekoy-admin-secret-for-test";
    const customerSecret = getCustomerJwtSecret();
    expect(customerSecret).not.toBe(adminSecret);

    const customerJwt = jwt.sign(
      { sub: "cust_1", role: "customer" },
      customerSecret,
      { audience: "dekoy-customer", expiresIn: "1h" }
    );

    // Customer token MUST fail verification under admin secret
    expect(() => jwt.verify(customerJwt, adminSecret)).toThrow();
  });
});
