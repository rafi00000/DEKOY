# DEKOY — Brand & Design System Specification

## 1. Brand Personality & Direction

- **Brand:** DEKOY
- **Personality:** Premium, soothing, contemporary, organic, elegant, and approachable.
- **Visual Strategy:** Retain Coba Sports' proven high-conversion storefront architecture (generous whitespace, clean sticky header, full-bleed hero, pill CTAs, tactile `3:4` fashion cards, horizontal peeking rails, clear PDP hierarchy) while shifting the emotional register from loud matchday sportswear to calm, botanical-inspired contemporary fashion.
- **Photography First:** Fashion photography is the primary visual hero; UI chrome stays quiet, warm, and disciplined — zero generic SaaS styling, zero glassmorphism clutter, zero excessive gradients.

---

## 2. Color Palette & WCAG 2.2 AA Contrast Matrix

### Core Brand Tokens

| Token | Hex | Role |
| :--- | :--- | :--- |
| `--brand-bottle-green` | `#006A4E` | **Required primary brand color.** Primary CTAs, active accents, editorial feature surfaces, focus highlights, sale/accent indicators. |
| `--brand-bottle-hover` | `#005740` | Hover/pressed state for Bottle Green buttons & interactive surfaces. |
| `--brand-deep-forest` | `#003D2E` | Footer ground, announcement bar, high-contrast editorial bands, deep text accent on sage/ivory. |
| `--brand-deep-forest-2` | `#064C3A` | Elevated inset cards inside Deep Forest bands (e.g., footer support banner). |
| `--surface-warm-ivory` | `#F8F7F2` | Primary page background across shopping surfaces (softer & warmer than stark `#FFFFFF`). |
| `--surface-white` | `#FFFFFF` | Elevated surfaces: header, cards/drawers/modals, inputs, secondary pill backgrounds. |
| `--accent-soft-sage` | `#DCE7DD` | Soft organic accent: category badges, editorial callout tints, subtle active pills, filter chips. |
| `--accent-muted-sand` | `#E8DFD0` | Secondary organic accent: image frame backdrops, warm promo callouts, editorial dividers, subtle tags. |
| `--ink-charcoal` | `#202823` | Primary body & heading text (deep botanical charcoal — warmer and calmer than pure `#000000`). |
| `--ink-muted` | `#525E57` | Secondary text, metadata, captions, subtitles, icons at rest. |
| `--border-subtle` | `rgba(32, 40, 35, 0.10)` | Hairline borders, card outlines, section dividers. |
| `--border-strong` | `rgba(32, 40, 35, 0.24)` | Input borders, outlined buttons, active swatches. |
| `--status-error` | `#B42318` | Validation errors, destructive actions, low/out-of-stock alerts. |
| `--status-success` | `#0F7652` | In-stock indicators, confirmation states, unlocked free shipping. |
| `--status-warning` | `#9A6700` | Low stock notices, scheduled draft badges in CMS. |

### Verified Contrast Ratios (WCAG 2.2 AA: `>= 4.5:1` normal text, `>= 3:1` large text & UI)

| Foreground | Background | Approximate Ratio | Pass Level | Usage |
| :--- | :--- | :--- | :--- | :--- |
| Charcoal `#202823` | Warm Ivory `#F8F7F2` | **14.0 : 1** | AAA | Body copy, headings, product titles |
| Charcoal `#202823` | White `#FFFFFF` | **15.0 : 1** | AAA | Modals, cart drawer, header nav, inputs |
| Muted Ink `#525E57` | Warm Ivory `#F8F7F2` | **6.2 : 1** | AA | Product category subtitles, metadata, captions |
| White `#FFFFFF` | Bottle Green `#006A4E` | **6.5 : 1** | AA+ | Primary pill CTAs, badges, selected states |
| Warm Ivory `#F8F7F2` | Deep Forest `#003D2E` | **11.8 : 1** | AAA | Footer text, announcement bar, editorial bands |
| Deep Forest `#003D2E` | Soft Sage `#DCE7DD` | **9.6 : 1** | AAA | Sage badges, subtle editorial tags |
| Charcoal `#202823` | Muted Sand `#E8DFD0` | **11.2 : 1** | AAA | Sand promotional pills, warm info panels |
| Bottle Green `#006A4E` | Warm Ivory `#F8F7F2` | **6.1 : 1** | AA | Sale price text, active links, eyebrow ticks |
| Error `#B42318` | White `#FFFFFF` | **6.2 : 1** | AA | Form error messages |

*(Note: Never place Bottle Green `#006A4E` text directly on Deep Forest `#003D2E`; inside `.on-forest` bands, semantic tokens automatically remap `--foreground` to Warm Ivory `#F8F7F2` and `--muted-foreground` to `rgba(248, 247, 242, 0.74)`.)*

---

## 3. Centralized Semantic CSS Token Architecture

All components consume semantic tokens defined once in `src/app/globals.css` (mapped via Tailwind v4 `@theme inline` and shadcn/ui CSS variables). Raw hex utilities (`bg-white`, `text-black`, `gray-*`) are prohibited in storefront components.

```css
:root {
  --bg-page: #F8F7F2;          /* Warm Ivory */
  --bg-surface: #FFFFFF;       /* Elevated White */
  --bg-subtle: #EFECE4;        /* Soft card/image canvas */
  --bg-sage: #DCE7DD;          /* Soft Sage */
  --bg-sand: #E8DFD0;          /* Muted Sand */
  --bg-forest: #003D2E;        /* Deep Forest */
  --bg-forest-elevated: #064C3A;

  --fg-primary: #202823;       /* Charcoal */
  --fg-secondary: #525E57;     /* Muted Botanical Ink */
  --fg-on-brand: #FFFFFF;
  --fg-on-forest: #F8F7F2;

  --brand-primary: #006A4E;    /* Bottle Green */
  --brand-primary-hover: #005740;
  --brand-primary-active: #004634;

  --border-subtle: rgba(32, 40, 35, 0.10);
  --border-strong: rgba(32, 40, 35, 0.24);
  --focus-ring: #006A4E;

  /* Radii */
  --radius-pill: 9999px;
  --radius-card: 14px;         /* 12–16px */
  --radius-card-lg: 16px;
  --radius-input: 12px;        /* 10–12px */
  --radius-sheet-top: 24px;    /* 20–24px mobile bottom sheet */

  /* Shadows */
  --shadow-subtle: 0 1px 2px rgba(0, 61, 46, 0.04), 0 6px 20px -10px rgba(0, 61, 46, 0.10);
  --shadow-elevated: 0 4px 12px rgba(0, 61, 46, 0.06), 0 20px 44px -18px rgba(0, 61, 46, 0.18);
}
```

---

## 4. Typography System

### Font Choice: **Manrope** (via `next/font/google`)
- **Audit rationale:** Coba Sports uses condensed all-caps `Archivo` for high-energy matchday headlines + Helvetica body. For DEKOY's soothing, organic, contemporary fashion voice, **Manrope** (variable weights `400, 500, 600, 700`) provides refined geometric clarity, graceful open counters, superb legibility at `12px–14px` on `390px` screens, and elegant poise in display headings without aggressive sports compression.
- **Casing discipline:** Sentence case or refined Title Case for section/product headings; restrained uppercase (`0.12em–0.14em` tracking) reserved exclusively for tiny eyebrow labels (`12px`).

### Fluid Type Scale (`375px` → `1280px`)

| Role | Size | Weight | Line Height | Tracking |
| :--- | :--- | :--- | :--- | :--- |
| **Hero H1** | `clamp(2.25rem, 1.4rem + 3.4vw, 4.25rem)` (`36px → 68px`) | `600` | `1.04` | `-0.025em` |
| **Section H2** | `clamp(1.625rem, 1.25rem + 1.5vw, 2.5rem)` (`26px → 40px`) | `600` | `1.10` | `-0.02em` |
| **Page Title H1 (PLP/PDP)** | `clamp(1.5rem, 1.2rem + 1.2vw, 2.125rem)` (`24px → 34px`) | `600` | `1.15` | `-0.015em` |
| **Card / Editorial H3** | `clamp(1.125rem, 1.05rem + 0.35vw, 1.375rem)` (`18px → 22px`) | `600` | `1.25` | `-0.01em` |
| **Body Base** | `0.9375rem` (`15px`) / `1rem` (`16px` desktop) | `400` | `1.6` | `0` |
| **Product Card Title** | `0.875rem` (`14px`) → `0.9375rem` (`15px`) | `500–600` | `1.35` | `-0.005em` |
| **Caption / Meta** | `0.8125rem` (`13px`) | `400–500` | `1.4` | `0` |
| **Eyebrow Label** | `0.75rem` (`12px`) | `600` | `1.0` | `0.14em` (uppercase) |

*(Mobile Safari guard: all form inputs/selects enforce `font-size: 16px` on `@media (pointer: coarse)` to prevent unwanted viewport zoom.)*

---

## 5. Spacing, Grid & Radii System

- **Base Spacing Scale:** Strict `4px / 8px` rhythm (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96px`).
- **Page Container:** `max-width: 1440px` (`90rem`), horizontal padding: `16px` (`320–639px`), `24px` (`640–1023px`), `40px` (`>= 1024px`).
- **Section Vertical Padding:** `48px` mobile (`py-12`) → `72px` desktop (`md:py-18`).
- **Product Grids:**
  - Mobile (`320–639px`): **2 columns**, `12px` gap (`gap-3`), `3:4` product image frames.
  - Tablet (`768–1023px`): **3 columns**, `16px` gap (`gap-4`).
  - Desktop (`>= 1024px`): **4 columns**, `20px` gap (`gap-5`).
- **Horizontal Rails (Homepage):**
  - Mobile: `46%` card width (2 cards + peeking 3rd edge) with native CSS scroll-snap.
  - Desktop: 3-up for Categories/Collections, 4-up for Products, with circular prev/next buttons.
- **Radii Rules (Strict):**
  - Primary & Secondary Buttons, Filter Chips, Badges, Search Pill: **`9999px` (rounded pill)**.
  - Product & Category Cards: **`14px–16px`** (`rounded-[14px]` / `rounded-2xl`).
  - Inputs, Selects, Size Boxes: **`10px–12px`** (`rounded-[12px]`).
  - Mobile Bottom Sheets (Filter/Sort, Size Guide): **`24px` top corners** (`rounded-t-3xl`).

---

## 6. Component States & Interactive System

Every interactive component explicitly defines all 6 states:
1. **Default:** Clean fill or subtle `1px` border (`--border-strong`), outline Lucide icons (`strokeWidth={1.65}`).
2. **Hover (pointer fine):** Subtle tonal shift (`#006A4E → #005740`, or ivory pill → Soft Sage tint), `150–200ms` ease. Never hide essential actions behind hover-only triggers.
3. **Focus-Visible:** Crisp `2px` offset ring in Bottle Green (`outline-2 outline-offset-2 outline-[#006A4E]`, or Warm Ivory inside Deep Forest surfaces).
4. **Pressed / Active:** Subtle `scale(0.98)` or `translateY(1px)` tactile press (`150ms`).
5. **Disabled / Sold Out:** `45%` opacity, `cursor-not-allowed`, strikethrough indicator on unavailable size chips, explicit `aria-disabled` / `Sold Out` label.
6. **Loading / Error:** Lightweight pulse skeletons matching exact `3:4` card geometry (zero CLS); inline error messages in `#B42318` with `role="alert"` and descriptive recovery actions.

### Button Hierarchy
- **Primary Pill (`brand`):** Bottle Green `#006A4E` fill, White `#FFFFFF` text, `h-12` (`48px`) default / `h-11` (`44px`) compact mobile / `h-14` (`56px`) hero desktop.
- **Secondary Pill (`brand-outline`):** Transparent or Warm Ivory fill, `1px` Charcoal/Forest border, Charcoal text; hover shifts to Soft Sage tint.
- **Hero Light Pill (`hero-primary`):** Warm Ivory `#F8F7F2` fill, Deep Forest `#003D2E` text — ultra-clean contrast over campaign photography.
- **Hero Ghost Pill (`hero-secondary`):** Translucent Deep Forest scrim (`rgba(0, 61, 46, 0.42)`) with Warm Ivory border (`rgba(248, 247, 242, 0.55)`) and White text — readable without heavy blur clutter.
- **Subtle Pill (`brand-sage`):** Soft Sage `#DCE7DD` fill, Deep Forest `#003D2E` text for editorial secondary links and chips.

---

## 7. Homepage Section Sequence (DEKOY Adapted from Coba Audit)

| Order | Section | Surface | Reference Mapping & Notes |
| :---: | :--- | :--- | :--- |
| 1 | **Announcement Bar** | Deep Forest `#003D2E` | Dismissible strip (from `siteSettings`), hidden when blank. |
| 2 | **Sticky Header** | White `#FFFFFF` (97%) | Adapted from Coba: Logo, Shop / Collections mega-menu / New Arrivals / Best Sellers / Sale, Search pill, Bag with Bottle Green badge. **No account icon, no locale toggle.** |
| 3 | **Dynamic Campaign Hero** | Full-bleed photo + configurable overlay | DB-driven from `heroSlides` + `heroSettings`. Desktop `calc(100svh - 4.5rem)` (`min 540px`, `max 920px`); Mobile `4:5` (`max-h-[70svh]`). Includes accessible controls & graceful fallback. |
| 4 | **Shop by Category** | Warm Ivory `#F8F7F2` | 3-up desktop / 2.2-up mobile peeking rail of `3:4` rounded-2xl category cards with count badge + pill CTA. |
| 5 | **New Arrivals** | Warm Ivory `#F8F7F2` | 4-up desktop / 2.1-up mobile peeking rail of `3:4` ProductCards (`View all →` + arrows). |
| 6 | **Featured Editorial Collection** | Deep Forest `#003D2E` or Muted Sand `#E8DFD0` rounded campaign block | Replaces Coba's Jersey Personalization card with a split fashion editorial spotlight (campaign story, pill CTA, curated editorial visual). |
| 7 | **Best Sellers** | Warm Ivory `#F8F7F2` | 4-up product rail (`Most Loved / Best Sellers`). |
| 8 | **Signature / Seasonal Drop** | Soft Sage `#DCE7DD` tinted band or Warm Ivory | Curated seasonal/sale product rail highlighting featured drops & genuine markdowns. |
| 9 | **Brand Story** | Muted Sand `#E8DFD0` / Warm Ivory split | Replaces Coba's excluded Newsletter band with DEKOY's calm craft/material story & link to `/about`. |
| 10 | **Trust & Support Strip** | White `#FFFFFF` subtle cards on Warm Ivory | 3–4 clean organic icon pillars (Thoughtful Fabrics, Easy Exchanges, Fast Dispatch, Direct Support). |
| 11 | **Footer** | Deep Forest `#003D2E` | Inset support banner (`#064C3A`), 4-column grid (DEKOY brand & social, Shop, Company, Support), subtle oversized `DEKOY` watermark, copyright + Privacy/Terms. |
