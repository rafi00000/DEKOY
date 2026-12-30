# DEKOY Design System

> Centralized design tokens, typography, hybrid component radii, layout rhythm, and motion specifications for the DEKOY contemporary fashion storefront & admin dashboard.

---

## 1. Global Color System (WCAG 2.2 AA)

| Token | Hex | Role |
|---|---|---|
| `--brand-primary` (`bg-bottle`) | `#006A4E` | Primary purchasing CTAs, active selections, meaningful accents |
| `--brand-primary-hover` (`bg-bottle-hover`) | `#00543E` | Primary CTA hover state |
| `--bg-forest` (`bg-forest`) | `#003D2E` | Premium bands, Buy Now CTA, footer surfaces, active press states |
| `--bg-page` (`bg-ivory`) | `#F8F7F2` | Primary Warm Ivory storefront canvas |
| `--bg-surface` (`bg-surface`) | `#FFFFFF` | Cards, header, modals, drawers, inputs |
| `--bg-sage` (`bg-sage`) | `#DCE7DD` | Selective editorial accents, subtle chips, active filter tags |
| `--bg-sand` (`bg-sand`) | `#E8DFD0` | Selective editorial & storytelling surfaces |
| `--fg-primary` (`text-charcoal`) | `#202823` | Primary body & heading ink (≥ 14:1 contrast on Ivory/White) |
| `--fg-secondary` (`text-ink-muted`) | `#525E57` | Secondary labels & metadata (≥ 5.9:1 contrast on Ivory/White) |

---

## 2. Typography System

- **Primary Font:** `Manrope` (weights `400`, `500`, `600`, `700`, `800`) loaded via `next/font/google` (`--app-font-sans`, `display: "swap"`).
- **Conditional Bengali / BDT Fallback:** `Noto Sans Bengali` (`--app-font-bengali`, `preload: false`) ensuring crisp BDT (`৳`) and Bengali rendering without bloating initial page loads.

| Role | Mobile | Desktop | Weight | Line Height / Tracking |
|---|---|---|---|---|
| Hero Heading (`.hero-heading`) | `36px` | `80px` (`clamp(2.25rem, 5.5vw, 5rem)`) | `800` | `1.08` / `-0.035em` |
| Page Heading | `28–32px` | `44–48px` | `700` | `1.12` / `-0.025em` |
| Section Heading (`.section-heading`) | `24–28px` | `32–40px` | `700` | `1.12` / `-0.025em` |
| Product Detail Heading | `26–28px` | `32–36px` | `700` | `1.12` / `-0.025em` |
| Product Card Title | `14px` | `15px` | `600` | `1.35` |
| Product Price | `15px` | `16–18px` | `600–700` | `1.2` |
| Body Text | `15px` | `16px` | `400–500` | `1.58` |
| Small Labels / Eyebrows | `12–13px` | `12–13px` | `600` | `1.2` |

> All utility classes (`.hero-heading`, `.section-heading`, `.eyebrow`) live inside `@layer components` in `frontend/src/app/globals.css` so Tailwind v4 color utilities (`text-ivory`, etc.) never suffer cascade overrides.

---

## 3. Hybrid Component Radius System

| Component | Token | Radius |
|---|---|---|
| Primary / Secondary / Add to Bag / Buy Now / Checkout CTAs | `--radius-cta` | `999px` (capsule) |
| Filter Chips | `--radius-cta` | `999px` |
| Product Card & Gallery Images (`3:4`) | `--radius-product` | `12px` |
| Category & Editorial Hero Media Cards | `--radius-category` | `16px` |
| Size Selector Buttons | `--radius-size` | `8px` |
| Input Fields | `--radius-input` | `10px` |
| Modals / Dialogs | `--radius-modal` | `20px` |
| Mobile Bottom Sheets (top corners) | `--radius-sheet` | `24px` |
| Admin Action Buttons (`variant="admin"`) | `--radius-admin` | `8px` |

- **Primary CTA Heights:** `48–52px` on mobile, `52–56px` on desktop (`size="pill"` / `size="pill-lg"`).
- **Touch Targets:** Interactive icon controls use `44×44px` (`size-11`) minimum where primary.

---

## 4. Layout & 4px/8px Spacing System

- **Max Content Width:** `1440px` (`max-w-[90rem]`).
- **Page Horizontal Padding (`.page-container`):** `16px` mobile → `24px` tablet (`640px+`) → `40px` desktop (`1024px+`) → `56px` wide desktop (`1280px+`).
- **Section Vertical Rhythm (`.section-y`):** `44px` mobile → `64px` tablet → `80px` desktop.
- **Product Grids:** 2 columns on mobile (`12–16px` gap), 3–4 columns on desktop (`20–24px` gap).

---

## 5. Motion Design System

Centralized in `frontend/src/app/globals.css` and `frontend/src/lib/motion.ts`.

- **Default Easing:** `cubic-bezier(0.22, 1, 0.36, 1)` (`--ease-calm`).
- **Durations:**
  - Button press (`scale 0.975`): `100ms`
  - Variant selection: `120ms`
  - Button hover & CTA arrow nudge (`max 4px`): `180ms`
  - Toast notification: `200ms`
  - Accordion expand/collapse: `220ms`
  - Mobile navigation & product image crossfade: `250ms`
  - Cart drawer: `300ms`
  - Section reveal (`10px` travel, once, never hides above-the-fold): `350ms`
  - Product image hover zoom (`scale 1.04`) & hero text entrance: `450ms`
  - Hero slide crossfade: `500ms`
- **Accessibility & Touch Guards:**
  - All hover zoom/crossfade effects are gated behind `@media (hover: hover)` so touch devices never suffer sticky hover states.
  - `@media (prefers-reduced-motion: reduce)` disables all non-essential transitions and hero autoplay.
