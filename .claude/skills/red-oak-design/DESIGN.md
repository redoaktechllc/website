# Red Oak design system (v1, 2026-12-11)

Source of truth for how the site looks. Values are the tokens already in `src/styles/global.css`; rules are defaults the owner can override in the Website Rework Brief. If a vendor reference disagrees with this file, this file wins.

## Direction
**A precise tech studio that shows its work.** Black, white and one red. Big, confident Archivo headlines. Real product screenshots carry the visual weight; layout and type do the rest. It should feel like Vercel or Linear's restraint with Red Oak's red, not like a local-agency template.

Signature moves (use at least one per page): a real product screenshot shown large and crisp; an oversized Archivo headline with tight tracking; thin rules and generous space instead of boxes; one red element per screen.

## Color
| Role | Token | Value | Budget |
|---|---|---|---|
| Page | `bg-background` / `paper` | `#F7F6F4` | Default light ground |
| Raised surface | `bg-card` | `#FFFFFF` | Pricing cards, product frames |
| Quiet band | `bg-sand` | `#EEECE8` | At most one band per page |
| Text | `text-ink` | `#17161A` | Body and headlines |
| Secondary text | `text-ink-70` | `#55535B` | Captions, meta |
| Dark sections | `bg-char` / `char-900` | `#161419` / `#0E0D11` | Hero or proof band, max two per page |
| Action | `bg-brand` | `#D81E2C` | The primary CTA and one emphasis per view, nothing else |
| Red text on light | `text-brand-ink` | `#C10E2B` | Use for small red text (5.8:1 on paper; `brand` is only 4.7:1) |
| Red on dark | `brand-300` | `#F2616B` | Small accents on char only |
| Rules | `border-line` / `line-dark` | `#E3DFD9` / `#2B2832` | Dividers instead of boxes |

No gradients on surfaces or text, no glass/blur panels, no purple or blue accents, no color-coded icon tiles. Body text contrast ≥ 4.5:1 on its real background.

## Type
- Headlines: Archivo Variable (`font-heading`), weight 800–900, tracking from the tokens (`text-display`, `text-h1`, `text-h2`, `text-h3`). `text-display` only for the home and hub hero H1.
- Body: Inter Variable, 17px base (`1.0625rem`), line-height 1.55–1.65, measure 60–70ch (`max-w-[65ch]`). Lede: `text-lede`.
- Use `text-balance` on headlines and `text-pretty` on paragraphs. Prices use `tabular-nums`.
- Hierarchy by size and weight, not color. Skip the eyebrow label unless it carries information a visitor needs.

## Space and layout
- 4px base. Section padding: 64–80px on phone, 112–144px on desktop. Related items 12–24px apart; unrelated groups 48px+.
- Container: existing `Container` component. Long text never wider than 70ch even in wide layouts.
- Prefer asymmetric 12-column compositions (7/5, 8/4) with one dominant element over rows of equal cards. Equal columns only for true peers (pricing tiers).
- Boxes are earned: product frames and pricing cards. Everything else separates with space or a 1px rule.
- Phone first: the promise and the primary CTA are visible before the first image on a 390px screen. Sticky bottom bar on phones: "Book a free call".

## Shape and depth
Radius base `0.625rem` (`rounded-lg`); buttons and cards share it. Shadows only on raised product imagery (`shadow-soft`) and the sticky header (`shadow-header`). `shadow-brand` only under the primary CTA in a hero, if at all.

## Imagery
Real Red Oak builds only (Explore Vieques, agent crews). Use `astro:assets` `<Image>` with explicit width/height, AVIF/WebP, `loading="eager"` only for the hero. Crop to the part that proves the point; on phones show a legible crop, not a shrunken desktop screenshot. A browser frame is optional. No stock photos, AI illustrations, fake dashboards, or invented metrics. Missing image → a labeled `TODO:` slot with the right aspect ratio.

## Motion
| Profile | Duration | Easing | Travel | Use |
|---|---|---|---|---|
| Calm (default) | 160–240ms | `var(--ease-out)` | 0–8px | Hover, focus, menus, disclosure |
| Reveal | 400–600ms, 40–60ms stagger | `var(--ease-out)` | 12–24px | Entering hero/proof content once, never on every section |

Respect `prefers-reduced-motion` (fade only or none). No bounce, no scroll-jacking, no parallax on text, no infinite loops without a pause control. Nothing hides or delays the primary CTA. Hover effects behind `@media (hover: hover)`. One signature effect per page at most; React Bits is the usual source, added only after the static page looks right without it.

## Components
Primary CTA: `buttonVariants({ variant: "default", size: "xl" })`, red, one per view. Secondary: outline or text link. Pricing: the one place cards repeat; clear name, price, what's included, one buy button. FAQ: native `<details>` or a Base UI accordion. Every interactive element has hover, `focus-visible` (the existing 3px brand outline), active and disabled states.

## Page anatomy
Offer pages follow the Brief: who it's for → what you get → how it works → price → buy → FAQ (4–6) → book a call. Home: promise + primary CTA → proof (a real build, large) → three divisions → how it works → offer entry points → final CTA.

## Anti-slop floor (reject on sight)
Rows of three icon cards; icons in rounded squares; gradient blobs, glows, aurora or particle backgrounds; glass panels; emoji; checkmark lists as the main content; eyebrow + title + subtitle on every section; generic stock or AI imagery; fake dashboards, metrics, logos or testimonials; centered everything; more than one red element competing per screen; text over busy images; decoration that does not explain or prove anything.

## Done means
Fresh 390px and 1440px screenshots read clearly at a glance: one thing leads, one action is obvious, spacing has rhythm, nothing looks like a template. Then `red-oak-design-reviewer` and `/ro-check` pass.
