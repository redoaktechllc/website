// Shared class strings for the Draft B v3 system (owner-picked 2026-12-11).
// Proportion system (Fibonacci / golden ratio, φ ≈ 1.618):
//   spacing  3 · 5 · 8 · 13 · 21 · 34 · 55 · 89 · 144 px
//   type     16 → 26 → 42 → 68 px (each step × φ); lede line-height 1.618
//   splits   1.618fr / 1fr; card radius 13px
import { buttonVariants } from "@/components/ui/button";

export const display =
  "font-heading text-[length:clamp(2.625rem,1.7rem+3.9vw,4.25rem)] font-black leading-[0.98] tracking-[-0.035em]";
export const h1 =
  "font-heading text-[length:clamp(2.25rem,1.6rem+2.8vw,3.5rem)] font-black leading-[1.02] tracking-[-0.03em] text-balance";
export const h2 =
  "font-heading text-[length:clamp(1.625rem,1.2rem+1.8vw,2.625rem)] font-extrabold leading-[1.08] tracking-[-0.02em] text-balance";
export const h3 = "font-heading text-[length:1.3125rem] font-extrabold leading-[1.2]";
export const lede = "text-[length:clamp(1.0625rem,1rem+0.3vw,1.3125rem)] leading-[1.618] text-pretty";
export const priceSize =
  "font-heading text-[length:2.625rem] font-extrabold leading-none tracking-[-0.02em] tabular-nums";

export const section = "py-[55px] md:py-[89px] lg:py-[144px]";
export const sectionTight = "py-[55px] md:py-[89px]";
export const split = "grid gap-x-[55px] gap-y-[21px] md:grid-cols-[1.618fr_1fr]";

export const cta = buttonVariants({ variant: "default", size: "xl" });
export const dark = buttonVariants({ variant: "dark", size: "xl" });
export const outline =
  buttonVariants({ variant: "outline", size: "xl" }) +
  " border-ink/25! bg-white text-ink hover:border-ink! hover:bg-white";
export const outlineOnDark = buttonVariants({ variant: "outlineDark", size: "xl" }) + " border";

export const textLink =
  "font-medium text-ink underline decoration-ink/30 underline-offset-4 transition-colors duration-200 hover:decoration-ink";
export const card = "rounded-[13px] border border-line bg-white p-[21px] lg:p-[34px]";
