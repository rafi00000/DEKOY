# DEKOY Customer Accounts & Transactional Email Setup

## 1. Required & Optional Environment Variables (`backend/.env`)

### Session Security
| Variable | Required | Description |
| --- | --- | --- |
| `CUSTOMER_JWT_SECRET` | Recommended in production | Dedicated secret for customer session tokens. If omitted, the backend derives a domain-separated SHA-256 secret from `JWT_SECRET` so customer and admin tokens can never verify interchangeably. |
| `ACCESS_TOKEN_SECRET` | Required | Existing Admin-only JWT secret. Never shared with customer sessions. |
| `STOREFRONT_URL` | Recommended | Base URL used inside verification and password reset links (e.g. `https://dekoybd.com`; defaults to `http://localhost:3000`). |

### Transactional Email (Verification & Password Recovery Only)
Configure **either** Resend (recommended) **or** SMTP. When neither is configured, the backend honestly reports that transactional email is unconfigured instead of fabricating delivery success.

#### Option A — Resend (Recommended, zero extra npm packages)
```env
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxx
EMAIL_FROM="DEKOY <no-reply@dekoybd.com>"
STOREFRONT_URL=https://dekoybd.com
```

#### Option B — SMTP (requires `nodemailer` installed in `backend/`)
```env
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-user
SMTP_PASS=your-smtp-password
EMAIL_FROM="DEKOY <no-reply@dekoybd.com>"
STOREFRONT_URL=https://dekoybd.com
```

## 2. Database Reset Scope
When an authorized admin executes **Settings → Danger Zone → Reset Database**:
- **Deleted customer collections:** `customers`, `customersessions`, `customerauthtokens` (alongside operational `orders`, `products`, `categories`, `collections`, `returnrequests`, `inventorymovements`, `financialentries`, `shareholders`, `coupons`, `heroslides`, `counters`).
- **Protected collections (never deleted):** `admins`, `auditlogs`, `databaseresetlogs`, `systemstates`.

## 3. Strict Role Isolation
- Admin sessions use NextAuth (`authjs.session-token`) + backend `ACCESS_TOKEN_SECRET` (`role: "admin"`).
- Customer sessions use an HTTP-only cookie (`dekoy_customer_session`) backed by MongoDB `CustomerSession` records + `CUSTOMER_JWT_SECRET` (`aud: "dekoy-customer"`, `role: "customer"`).
- Changing or resetting a customer password or suspending a customer increments `sessionVersion` and revokes active `CustomerSession` records immediately.
