# DEKOY — Motion System Specification

## 1. Motion Philosophy

DEKOY's motion language is **calm, tactile, and responsive** — evoking natural fabric drape and quiet architectural elegance. Motion guides spatial orientation (where a drawer enters from, which slide is active, that an action succeeded) and **never** delays shopping, hides essential above-the-fold content, hijacks scroll, or plays intro loaders.

---

## 2. Easing & Duration Tokens

Defined centrally in `src/app/globals.css` and mirrored in `src/lib/motion.ts`:

```css
:root {
  --ease-calm: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-out-soft: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-in-soft: cubic-bezier(0.4, 0, 1, 1);

  --dur-micro: 180ms;      /* buttons, chips, swatches, focus (150–200ms) */
  --dur-drawer: 300ms;     /* mobile menu, cart drawer, filter sheet (250–350ms) */
  --dur-media: 450ms;      /* product image hover zoom, secondary swap (400–500ms) */
  --dur-reveal: 520ms;     /* gentle section entrance (400–600ms) */
  --dur-hero: 700ms;       /* hero slide crossfade & text transition (600–800ms) */
}
```

---

## 3. Interaction Choreography Matrix

| Interaction | Mechanism | Properties Animated | Duration & Easing | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Hero Slide Crossfade** | CSS opacity + `motion/react` (dynamically split off LCP critical path) | `opacity` (slide), `opacity` + `translateY(12px → 0)` (copy) | `700ms` `--ease-calm` | Image LCP renders immediately in initial HTML without waiting on JS; subtle copy reveal (`delay: 80ms`) never blurs text into unreadability. |
| **Gentle Section Entrance** | Lightweight `IntersectionObserver` + CSS `data-reveal` (adapted from Coba's zero-rerender `Reveal`) | `opacity`, `transform: translateY(16px → 0)` | `520ms` `--ease-calm` | Server-rendered **visible** by default so JS failures or crawlers never see invisible content. Subtle `16px` travel (softer than Coba's `28px`). |
| **Mobile Menu & Cart Drawer** | Radix `Dialog`/`Sheet` + CSS transform | `transform: translateX/Y`, overlay `opacity` | `300ms` `--ease-calm` (open), `240ms` (close) | Mobile Filter/Sort uses bottom sheet (`translateY`, `24px` top radius); Cart & Nav use side drawers. |
| **Product Image Hover & Swap** | Pure CSS (`@media (hover: hover)`) | `transform: scale(1 → 1.04)`, secondary image `opacity` | `450ms` `--ease-calm` | Disabled on touch devices to avoid sticky hover artifacts. |
| **Button & Chip Feedback** | Pure CSS | `background-color`, `border-color`, `color`, `transform: scale(0.98)` on `:active` | `180ms` `--ease-calm` | Tactile press without layout shift. |
| **Variant / Tab Indicator** | `motion/react` (`layoutId` optional or crisp CSS) | `background-color`, `border-color`, `opacity` | `200ms` `--ease-calm` | Immediate response (`INP <= 200ms`). |
| **Sticky Mobile PDP Bar** | CSS `transform: translateY(100% → 0)` + `opacity` | `transform`, `opacity` | `260ms` `--ease-calm` | Triggered via `IntersectionObserver` when main Add to Bag leaves viewport. |
| **Loading Skeletons** | Pure CSS subtle pulse | `opacity` (`0.55 ↔ 0.95`) on Warm Ivory/Muted Sand tint | `1600ms` ease-in-out infinite | Matches exact `3:4` aspect ratio and line heights to hold `CLS <= 0.1`. |

---

## 4. Performance & GPU Discipline

1. **Compositor-only properties:** Animate only `transform` and `opacity` (plus lightweight color transitions on small controls). Never animate `height`, `width`, `top`, `left`, or `box-shadow` continuously.
2. **No `motion` on initial LCP bundle:** Follow Coba's smart code-splitting pattern — keep the opening hero `<picture>` pure HTML/CSS so LCP paints immediately, and lazy-load Motion wrappers only where complex orchestrated transitions (hero copy choreography, lightbox shared transition, drag-and-drop admin list) warrant it.
3. **Explicitly Prohibited Anti-Patterns:**
   - No first-visit preloader/splash screen (removes Coba's `Preloader.tsx`).
   - No scroll hijacking or heavy multi-layer parallax.
   - No continuous aggressive Ken Burns zoom if it causes repaint jitter on low-end mobile devices (either omit or keep strictly subtle and paused under reduced motion).
   - No bounce/spring overshoots that feel cartoonish or SaaS-like.

---

## 5. Accessibility (`prefers-reduced-motion`)

- Global CSS media query `@media (prefers-reduced-motion: reduce)` disables all non-essential keyframe animations, scroll-reveal translations, image zooms, and smooth scroll.
- Hero Carousel detects `prefers-reduced-motion: reduce` via `useSyncExternalStore` and automatically **disables autoplay**, leaving crisp manual controls (buttons, keyboard arrows, swipe) fully functional.
- All `motion/react` wrappers wrap in `<MotionConfig reducedMotion="user">` so React-driven transitions degrade gracefully to instant opacity changes.
