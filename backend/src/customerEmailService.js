/**
 * DEKOY Transactional Email Service (Verification & Password Recovery ONLY)
 *
 * Supported providers (configured via environment variables):
 *  1. Resend HTTP API: RESEND_API_KEY + EMAIL_FROM
 *  2. SMTP (optional nodemailer): SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM
 *
 * Strict honesty rule:
 *  - NEVER fabricates delivery success when no email provider is configured.
 *  - NEVER logs raw passwords or raw verification/reset tokens in production logs.
 */

function isEmailProviderConfigured(env = process.env) {
  const hasResend = Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);
  const hasSmtp = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.EMAIL_FROM);
  return {
    configured: hasResend || hasSmtp,
    provider: hasResend ? "resend" : hasSmtp ? "smtp" : "none",
  };
}

function getStorefrontBaseUrl(env = process.env) {
  return String(
    env.STOREFRONT_URL || env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");
}

async function sendTransactionalEmail(
  { to, subject, html, text },
  env = process.env
) {
  const status = isEmailProviderConfigured(env);
  if (!status.configured) {
    return {
      delivered: false,
      configured: false,
      provider: "none",
      reason:
        "Transactional email provider is not configured. Set RESEND_API_KEY + EMAIL_FROM (or SMTP_HOST/SMTP_USER/SMTP_PASS/EMAIL_FROM) on the backend server.",
    };
  }

  const from = env.EMAIL_FROM;

  if (status.provider === "resend") {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, to: [to], subject, html, text }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return {
          delivered: false,
          configured: true,
          provider: "resend",
          reason: `Resend rejected request (${res.status}): ${errText.slice(0, 160)}`,
        };
      }
      const data = await res.json().catch(() => ({}));
      return { delivered: true, configured: true, provider: "resend", messageId: data.id || "" };
    } catch (err) {
      return {
        delivered: false,
        configured: true,
        provider: "resend",
        reason: err?.message || "Failed to connect to Resend API",
      };
    }
  }

  // Optional SMTP via nodemailer if installed
  try {
    const nodemailer = require("nodemailer");
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT || 587),
      secure: String(env.SMTP_SECURE || "").toLowerCase() === "true",
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
    const info = await transporter.sendMail({ from, to, subject, html, text });
    return {
      delivered: true,
      configured: true,
      provider: "smtp",
      messageId: info?.messageId || "",
    };
  } catch (err) {
    return {
      delivered: false,
      configured: true,
      provider: "smtp",
      reason: err?.message || "SMTP delivery failed",
    };
  }
}

async function sendVerificationEmail({ to, fullName, token }, env = process.env) {
  const baseUrl = getStorefrontBaseUrl(env);
  const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(token)}`;
  const safeName = String(fullName || "Customer").replace(/[<>]/g, "");

  return sendTransactionalEmail(
    {
      to,
      subject: "Verify your DEKOY account email",
      text: `Hello ${safeName},\n\nPlease verify your email address for your DEKOY account using the link below (valid for 24 hours):\n${verifyUrl}\n\nIf you did not create a DEKOY account, you may safely ignore this email.`,
      html: `
        <div style="font-family:Manrope,Arial,sans-serif;max-width:520px;margin:0 auto;padding:28px;background:#ffffff;color:#202823;border:1px solid #e5e7eb;">
          <p style="font-size:12px;letter-spacing:0.14em;font-weight:700;color:#006A4E;margin:0 0 12px;">DEKOY</p>
          <h1 style="font-size:20px;color:#003D2E;margin:0 0 12px;">Verify your email address</h1>
          <p style="font-size:14px;line-height:1.6;margin:0 0 20px;">Hello ${safeName}, please confirm your email address to complete your DEKOY account verification. This link expires in 24 hours and can only be used once.</p>
          <a href="${verifyUrl}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#006A4E;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;">Verify Email</a>
          <p style="font-size:12px;color:#525e57;margin:24px 0 0;">If you did not create a DEKOY account, you can safely ignore this message.</p>
        </div>
      `,
    },
    env
  );
}

async function sendPasswordResetEmail({ to, fullName, token }, env = process.env) {
  const baseUrl = getStorefrontBaseUrl(env);
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
  const safeName = String(fullName || "Customer").replace(/[<>]/g, "");

  return sendTransactionalEmail(
    {
      to,
      subject: "Reset your DEKOY password",
      text: `Hello ${safeName},\n\nUse this one-time link to reset your DEKOY password (valid for 1 hour):\n${resetUrl}\n\nIf you did not request a password reset, please ignore this email.`,
      html: `
        <div style="font-family:Manrope,Arial,sans-serif;max-width:520px;margin:0 auto;padding:28px;background:#ffffff;color:#202823;border:1px solid #e5e7eb;">
          <p style="font-size:12px;letter-spacing:0.14em;font-weight:700;color:#006A4E;margin:0 0 12px;">DEKOY</p>
          <h1 style="font-size:20px;color:#003D2E;margin:0 0 12px;">Reset your password</h1>
          <p style="font-size:14px;line-height:1.6;margin:0 0 20px;">Hello ${safeName}, we received a request to reset your DEKOY password. Use the button below within 1 hour. All existing sessions will be signed out after your password changes.</p>
          <a href="${resetUrl}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#006A4E;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;">Reset Password</a>
          <p style="font-size:12px;color:#525e57;margin:24px 0 0;">If you did not request a password reset, you can safely ignore this message.</p>
        </div>
      `,
    },
    env
  );
}

module.exports = {
  isEmailProviderConfigured,
  sendTransactionalEmail,
  sendVerificationEmail,
  sendPasswordResetEmail,
};
