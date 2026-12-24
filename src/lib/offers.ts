// Every Red Oak offer and price. Mirrored from BRAIN:
//   02 Offers/Offer Ladder & Pricing.md (updated 2026-12-14, Decision Log D20)
// Red Oak Build website packages from the Website Design vault, 02 Business Model/Offer & Pricing.md
// (named by Offer Ladder & Pricing as their source).
// Change a price only after the vault note changes (and a Decision Log entry). This is the only
// file in the repo that holds prices.
//
// TODO(copy): descriptive strings (pitch, fit, includes, steps, faq) are drafted from BRAIN program
// notes in 05 Delivery/ and are not yet approved by the copy deck (task 1.1).

/** Founding Client Program (D5, D14): on until 2027-01-31 or until this switch is turned off. */
export const FOUNDING_ENDS = "2027-01-31";
export const foundingOpen = true;

export function isFoundingActive(now: Date = new Date()): boolean {
  return foundingOpen && now.getTime() <= new Date(`${FOUNDING_ENDS}T23:59:59-05:00`).getTime();
}

export const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

export const foundingNote =
  "Founding prices for our first 10 clients, until January 31, 2027. In exchange we ask for an honest testimonial and two introductions if you're happy.";

export const refundPolicy =
  "Full refund if you cancel before your first session. After that we don't refund, but you can reschedule any session with 24 hours' notice.";

export interface Step {
  title: string;
  text: string;
}

export interface Offer {
  slug: string;
  name: string;
  /** Page URL. */
  href: string;
  /** Full price in USD. null = quoted or free. */
  full: number | null;
  /** Founding price, if this offer has one. */
  founding?: number;
  /** Suffix like "/mo". */
  per?: string;
  /** "from" pricing (quoted ranges). */
  from?: boolean;
  installment?: string;
  foundingTerms?: string;
  pitch: string;
  fit: string;
  includes: string[];
  /** Buy button label (or book label for call-first offers). */
  action: string;
  /** How you start: buy online, or book a call first, or join a waitlist. */
  start: "buy" | "call" | "waitlist";
  /**
   * Stripe Payment Link (Phase 2). Empty until the owner creates it in the Red Oak AI Stripe
   * account; while empty, the buy button sends people to /book instead.
   * TODO(owner): paste each Payment Link here.
   */
  paymentLink?: string;
  /**
   * Where a PAID buyer books (a hidden Cal.com event), shown on /checkout/success and in the
   * welcome email. "" = no event yet: the buyer is told Giancarlo will email within 1 business
   * day to schedule. Only offers sold online need one (plan §6 "Success page").
   */
  paidBooking?: string;
  /** What the buyer books there, when it isn't session one. */
  paidBookingFor?: string;
  /** Who it's for, as short lines. */
  forWho?: string[];
  steps?: Step[];
  faq?: { q: string; a: string }[];
  featured?: boolean;
  audience: "people" | "business";
}

export const offers: Offer[] = [
  // D20 (2026-12-14): the AI Power Session is retired; /ai/power-session redirects to /ai/coaching.
  // D20 offers have no founding price.
  {
    slug: "coaching-session",
    name: "AI Coaching Session",
    href: "/ai/coaching",
    full: 75,
    audience: "people",
    featured: true,
    pitch: "60 minutes, one on one, on whatever you want AI to help with. Pay, pick a time, and bring your task.",
    fit: "For one goal, one question, or a first real session.",
    includes: ["60 minutes, 1:1, on your goal", "You book a time right after you pay", "Online, on Zoom, Google Meet or the phone", "A free 20-minute call is included, if you'd like to talk first"],
    action: "Book a coaching session",
    start: "buy",
    // Hidden 60-minute "AI Coaching Session" event (Business Facts → Booking).
    paidBooking: "https://cal.com/redoaktech/ai-coaching-session",
    forWho: [
      "You have one task you want AI to handle: a report, a resume, a plan, a spreadsheet.",
      "You've tried ChatGPT and got stuck.",
      "You want to see what working with a coach is like before you commit.",
    ],
    steps: [
      { title: "Pay and pick a time", text: "Checkout takes a minute. You book the session right after." },
      { title: "Tell us the goal", text: "A short form so we come prepared with your real task." },
      { title: "Do it together", text: "60 minutes on your real task, start to finish." },
    ],
  },
  {
    slug: "weekly-coaching",
    name: "Weekly AI Coaching",
    href: "/ai/coaching",
    full: 260,
    per: "/mo",
    audience: "people",
    featured: true,
    pitch: "A 60-minute 1:1 session every week, plus the AI Journey lessons and your own playbook. Cancel anytime.",
    fit: "For getting good at AI week by week, with someone in your corner.",
    includes: [
      "4 × 60-minute 1:1 sessions per billing month (no rollover)",
      "AI Journey access: lessons, homework, progress map",
      "My Playbook: your prompts and setups, kept for you",
      "Billed monthly; cancel anytime, effective at the end of the paid month",
      "A free 20-minute call is included, if you'd like to talk first",
    ],
    action: "Start weekly coaching",
    // Pay first, then book (owner, 2026-12-24).
    start: "buy",
    // Session one is the same 60-minute 1:1 event as a single coaching session.
    paidBooking: "https://cal.com/redoaktech/ai-coaching-session",
  },
  {
    slug: "cohort",
    name: "AI Journey Live",
    // No page of its own yet: the pricing cards on /ai.
    href: "/ai#pricing",
    full: 297,
    audience: "people",
    pitch: "Four weeks, one 90-minute live group call a week, following the AI Journey with 8 to 12 people.",
    fit: "For learning with a group at a lower price than 1:1.",
    includes: [
      "4 weeks, one 90-minute live group call a week",
      "8 to 12 seats",
      "Runs with at least 6 people; otherwise a full refund",
      "We email you the start date once it's set",
      "A free 20-minute welcome call, booked right after you pay",
    ],
    action: "Join the group",
    // Pay first (owner, 2026-12-24). The group has no session to pick, so the buyer books the
    // included 20-minute call. TODO(T3/E1): the 12-seat cap, cohort_id and dates aren't enforced
    // in code yet: the owner alert says to count seats, and to set start back to "waitlist" at 12.
    start: "buy",
    paidBooking: "https://cal.com/redoaktech/clarity-call",
    paidBookingFor: "welcome call",
  },
  {
    slug: "jumpstart",
    name: "AI Jumpstart",
    href: "/ai/jumpstart",
    full: 597,
    founding: 397,
    audience: "people",
    featured: true,
    pitch: "Three one-on-one sessions over three weeks. You go from unsure to using AI every day, safely, for your real life and work.",
    fit: "For beginners who want confidence and everyday uses.",
    includes: [
      "3 × 60-minute 1:1 sessions over 3 weeks",
      "Setup and safety, everyday power uses, then your own project",
      "A custom AI playbook",
      "14 days of email and text support",
    ],
    action: "Start the Jumpstart",
    start: "buy",
    // TODO(owner): hidden Cal.com Jumpstart event URL (distinct from the coaching session).
    paidBooking: "",
    forWho: [
      "You've tried ChatGPT once, or never, and feel behind.",
      "You want to save time, write better, plan and learn.",
      "You want someone patient who explains it in plain English.",
    ],
    steps: [
      {
        title: "Set up and stay safe",
        text: "The right apps on your phone and computer, what AI is good and bad at, what never to share, and your first real task.",
      },
      {
        title: "Ask great questions",
        text: "How to talk to it so you get useful answers, voice and camera, and the start of your personal playbook.",
      },
      {
        title: "Your goal",
        text: "Work faster, write, plan, learn, research or start an idea. We spend the session on whatever matters most to you.",
      },
      { title: "14 days of support", text: "Stuck after session three? Text or email us. You also keep the playbook and session recaps." },
    ],
  },
  {
    slug: "build-it",
    name: "Build It With AI",
    href: "/ai/build-it",
    full: 1997,
    founding: 1297,
    installment: "or 2 × $1,050",
    foundingTerms: "One payment",
    audience: "people",
    pitch: "Four weeks to build your own website, app, tool or side hustle with AI, and have it live by the end. No developer needed.",
    fit: "For building your own site, app, tool or side hustle.",
    includes: [
      "4 weeks, 4 × 90-minute sessions",
      "Async support between sessions",
      "You build it yourself, with AI",
      "Live by the end",
    ],
    action: "Build it with us",
    start: "buy",
    // TODO(owner): hidden Cal.com Build It With AI event URL.
    paidBooking: "",
    forWho: [
      "You have an idea: a site, an app, a tool, a product or a side business.",
      "You don't want to hire a developer or spend months learning to code.",
      "You want to own it and know how to change it yourself.",
    ],
    steps: [
      { title: "Plan and set up", text: "We pick the tools for your skill level, set up your accounts, write the plan with AI and generate a first version." },
      { title: "Build the core", text: "The main pages and features work, and the content is drafted in your voice." },
      { title: "Make it real", text: "Forms, payments or booking, your domain, analytics. We fix what's broken." },
      { title: "Launch and run it", text: "It goes live. You get a launch checklist, a how-to-run-it doc and a plan for what to build next." },
    ],
  },
  {
    slug: "gift",
    name: "AI Jumpstart Gift",
    href: "/ai/gift",
    full: 597,
    founding: 397,
    audience: "people",
    pitch: "The AI Jumpstart, given to a parent, partner or friend, with a printable gift certificate.",
    fit: "For giving the Jumpstart to someone you love.",
    includes: [
      "The full AI Jumpstart for them: 3 × 60-minute 1:1 sessions",
      "A printable gift certificate",
      "Their own AI playbook",
      "14 days of email and text support for them",
    ],
    action: "Give the Jumpstart",
    start: "buy",
    // Gifts have no booking: Giancarlo emails the certificate (the recipient books later).
    paidBooking: "",
    forWho: [
      "Someone you love keeps asking you how to use AI.",
      "You want to give something useful that gets used.",
      "You'd like to retire as their tech support.",
    ],
  },
  {
    slug: "circle",
    name: "AI Circle",
    href: "/ai/circle",
    full: 49,
    per: "/mo",
    audience: "people",
    pitch: "Learn at your own pace with the AI Journey lessons, plus a monthly live group Q&A and the recordings.",
    fit: "For learning on your own, with a monthly live Q&A.",
    includes: ["AI Journey access: lessons, homework, progress map", "A monthly live group Q&A", "Recordings of every session"],
    action: "Join the waitlist",
    // Opens with the 2027-01-25 launch (D20). TODO(T2): subscription checkout; waitlist until then.
    start: "waitlist",
  },
  {
    slug: "audit",
    name: "AI Opportunity Audit",
    href: "/ai/business",
    full: 997,
    founding: 597,
    audience: "business",
    featured: true,
    pitch: "A 90-minute deep dive into your week and a written roadmap: your top 5 AI opportunities, hours saved, tools and cost.",
    fit: "For business owners, any size.",
    includes: [
      "A 90-minute deep dive into your week",
      "A written roadmap: top 5 AI opportunities, hours saved, tools and cost",
      "100% credited toward an Implementation Sprint booked within 30 days",
    ],
    action: "Get the Audit",
    start: "buy",
    // TODO(owner): hidden Cal.com Opportunity Audit (90 min) event URL.
    paidBooking: "",
  },
  {
    slug: "sprint-starter",
    name: "Implementation Sprint: Starter",
    href: "/ai/business",
    full: 3500,
    founding: 2500,
    audience: "business",
    pitch: "2 to 3 weeks. Three workflows built and installed, with docs and a training session.",
    fit: "After the Audit.",
    includes: [
      "3 workflows built and installed (quotes, email replies, content, review replies, intake)",
      "Docs for every workflow",
      "1 team training session",
    ],
    action: "Talk to us",
    start: "call",
  },
  {
    slug: "sprint-pro",
    name: "Implementation Sprint: Pro",
    href: "/ai/business",
    full: 7500,
    founding: 5500,
    audience: "business",
    pitch: "3 to 5 weeks. Everything in Starter, plus a company-brain assistant trained on your docs and connected to your tools.",
    fit: "After the Audit.",
    includes: [
      "Everything in Starter",
      "A company-brain assistant trained on your docs, prices and FAQs",
      "Connections to the tools you already use",
    ],
    action: "Talk to us",
    start: "call",
  },
  {
    slug: "partner",
    name: "AI Partner",
    href: "/ai/business",
    full: 750,
    founding: 500,
    foundingTerms: "First 3 months",
    per: "/mo",
    audience: "business",
    pitch: "A monthly strategy call, priority support, 2 hours of new builds or fixes a month, and new-tool updates. 3-month minimum.",
    fit: "To keep it running and improving.",
    includes: ["Monthly strategy call", "Priority support", "2 hours of builds or fixes a month", "New-tool updates", "3-month minimum"],
    action: "Talk to us",
    start: "call",
  },
  {
    slug: "partner-pro",
    name: "AI Partner Pro",
    href: "/ai/business",
    full: 2000,
    per: "/mo",
    audience: "business",
    pitch: "AI Partner with 8 hours a month of builds and a call every two weeks.",
    fit: "For more build time.",
    includes: ["Everything in AI Partner", "8 hours of builds a month", "A call every two weeks"],
    action: "Talk to us",
    start: "call",
  },
  {
    slug: "teams",
    name: "Team AI Training",
    href: "/ai/teams",
    full: 1500,
    founding: 1000,
    from: true,
    audience: "business",
    pitch: "A half day for up to 15 people, live or remote, built around your team's real tasks. Full day $2,500.",
    fit: "For managers who want staff trained safely.",
    includes: [
      "Half day, up to 15 people (full day $2,500)",
      "Live on site or remote",
      "Built around your team's real tasks",
      "Safety rules for what never goes into AI",
    ],
    action: "Book a call about training",
    start: "call",
  },
];

/** Live workshop seat (paid, 90 minutes). Not on the website; sold by pay link only. */
export const WORKSHOP_SEAT = 47;
/** Team AI Training, full day. The half day is the "teams" offer above. */
export const TEAMS_FULL_DAY = 2500;

export const offer = (slug: string): Offer => {
  const o = offers.find((x) => x.slug === slug);
  if (!o) throw new Error(`Unknown offer: ${slug}`);
  return o;
};

/** Red Oak Build. */
export const build = {
  custom: { from: 5000, text: "Custom AI tools, web apps and automations, quoted after an Audit or discovery call." },
  care: 79,
  websites: [
    {
      name: "Launch",
      setup: 997,
      monthly: 79,
      includes: [
        "A one-page site with every section customers need",
        "2 rounds of revisions",
        "Contact form and Google Business Profile link-up",
        "Live about 5 to 7 days after your content",
      ],
    },
    {
      name: "Growth",
      setup: 1997,
      monthly: 99,
      includes: [
        "Up to 5 pages: one per main service, about and contact",
        "3 rounds of revisions",
        "Service-area pages for local search",
        "Business email setup included",
      ],
    },
  ],
  careIncludes: [
    "Fast, secure hosting with SSL",
    "Domain and DNS managed for you",
    "Up to 30 minutes of small edits each month",
    "Monthly uptime and broken-link checks",
    "Support by text or email, reply within one business day",
  ],
};
