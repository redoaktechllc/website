// Site constants. Facts from BRAIN 01 Company/Business Facts.md (confirmed 2026-12-10).
export const site = {
  name: "Red Oak",
  legalName: "Red Oak Tech LLC",
  domain: "redoakllc.tech",
  url: "https://redoakllc.tech",
  // The host the site is served on (the apex 308-redirects here). Canonicals, sitemap and schema use it.
  // `url` above stays as is: checkout code reads it (payments change = owner OK).
  canonicalUrl: "https://www.redoakllc.tech",
  /** Default share picture (scripts/share-image.mjs). Raise ?v= when it changes: Facebook and others save the old one by address. */
  shareImage: "/assets/og.png?v=2",
  email: "giancarlo@redoakllc.tech",
  phoneDisplay: "(234) 237-8715",
  phoneHref: "tel:+12342378715",
  phoneSchema: "+1-234-237-8715",
  serviceArea: "Remote-first across the US. Home base: Northeast Ohio.",
  founder: "Giancarlo Zaccardelli",
  tagline: "Make AI work for you.",
  support: "Learn it. Build it. Run it.",
  /** Primary CTA (Messaging & Brand Voice). */
  cta: { label: "Book a free 20-minute AI Clarity Call", short: "Book a free call", href: "/book" },
  /** Cal.com "AI Clarity Call" (free, 20 min). /book embeds it; while empty, /book shows the question form. */
  clarityCallLink: "https://cal.com/redoaktech/clarity-call",
  /**
   * Cal.com "AI Coaching Session" (60 min, hidden, free in Cal.com: payment happens in Stripe first).
   * Used by /checkout/success to book session one. Not the free Clarity Call.
   */
  calLink: "https://cal.com/redoaktech/ai-coaching-session",
  web3formsKey: "3c1c8805-9c09-4215-b9ce-2c5383b1d6e6",
} as const;

export const nav = [
  { label: "AI", href: "/ai" },
  { label: "Education", href: "/education" },
  { label: "Build", href: "/build" },
  { label: "Labs", href: "/labs" },
  { label: "Media", href: "/media" },
  { label: "About", href: "/about" },
] as const;

export const divisions = [
  {
    name: "Red Oak AI",
    href: "/ai",
    text: "Coaching, programs, business audits and team training. Start here.",
  },
  {
    name: "Red Oak Build",
    href: "/build",
    text: "Websites, web apps, custom AI tools and automations, built for you.",
  },
  {
    name: "Red Oak Labs",
    href: "/labs",
    text: "Our own products. Explore Vieques is live.",
  },
] as const;

export const legal = [
  { label: "Terms", href: "/legal/terms" },
  { label: "Privacy", href: "/legal/privacy" },
  { label: "Refunds", href: "/legal/refunds" },
] as const;

/** Proof: only items from BRAIN 01 Company/Company Overview.md → Proof. */
export const proof = {
  vieques: {
    name: "Explore Vieques",
    href: "https://explorevieques.org",
    text: "An interactive island map with an AI guide that answers by dropping pins on the map, plus paid passes. Built end to end with AI.",
  },
  site: "This website: an Astro site deployed on Vercel, built by us.",
  crews:
    "Multi-agent AI crews (a lead agent plus research, strategy, design and community agents) that run real marketing work for us.",
  hours: "Hundreds of hours of hands-on use across ChatGPT, Claude, Codex, Gemini and agent tools.",
};
