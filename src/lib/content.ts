import { offer, usd } from "./offers";

// Homepage and shared copy. TODO(copy): not yet approved by the copy deck (task 1.1); drafted from
// BRAIN 03 Marketing/Messaging & Brand Voice.md, the Website Rework Brief and 02 Offers/Offer Ladder & Pricing.md.

// TODO(copy): illustrative example prompts for the hero "playbook" card. They are examples of the
// method we teach (context, limits, format), not client work or results.
export interface PlaybookExample {
  id: string;
  label: string;
  learnedIn: { name: string; href: string };
  parts: { kind: "Context" | "Limits" | "Format"; text: string }[];
}

export const playbook: PlaybookExample[] = [
  {
    id: "you",
    label: "You",
    learnedIn: { name: "AI Jumpstart", href: "/ai/jumpstart" },
    parts: [
      { kind: "Context", text: "I'm hosting 8 people on Saturday and two are vegetarian. " },
      { kind: "Limits", text: "Plan a menu I can cook in 3 hours for under $120. " },
      { kind: "Format", text: "Give me a cooking timeline and a shopping list grouped by store aisle." },
    ],
  },
  {
    id: "business",
    label: "Your business",
    learnedIn: { name: "AI Opportunity Audit", href: "/ai/business" },
    parts: [
      { kind: "Context", text: "Here are this week's customer emails and two replies I was proud of. " },
      { kind: "Limits", text: "Draft answers in my voice, under 120 words, and flag anything that needs me. " },
      { kind: "Format", text: "Return a table: customer, draft reply, needs me (yes or no)." },
    ],
  },
  {
    id: "idea",
    label: "Your idea",
    learnedIn: { name: "Build It With AI", href: "/ai/build-it" },
    parts: [
      { kind: "Context", text: "I run a small dog-walking business and I've never written code. " },
      { kind: "Limits", text: "Help me build a one-page site with a booking form, using free tools only. " },
      { kind: "Format", text: "Go one step at a time and wait for me after each step." },
    ],
  },
];

export const promptParts: Record<PlaybookExample["parts"][number]["kind"], string> = {
  Context: "Who you are and what's going on.",
  Limits: "Time, money, length, tone.",
  Format: "Exactly what you want back.",
};

// TODO(copy): FAQ. Facts only from BRAIN 02 Offers/Offer Ladder & Pricing.md (payment rules, refunds,
// founding program, business offers) and D14.
export const faq = [
  {
    q: "Which one should I start with?",
    a: "New to AI and want to feel confident: Weekly AI Coaching. One specific task or question: an AI Coaching Session. Want to build a site, app, tool or side hustle: Build It With AI. Running a business: the AI Opportunity Audit. Not sure: book the free 20-minute call and we'll tell you.",
  },
  {
    q: "What if I need to cancel?",
    a: "Full refund if you cancel before your first session. After that we don't refund, but you can reschedule any session with 24 hours' notice.",
  },
  {
    q: "How do I pay?",
    a: "Up front, by card, through secure Stripe checkout. Build It With AI at full price can be split into 2 payments of $1,050. The founding price is one payment.",
  },
  {
    q: "What is the founding price?",
    a: "We're taking 10 founding clients at founding prices, until January 31, 2027. In exchange we ask for an honest testimonial and two introductions if you're happy.",
  },
  {
    q: "Do you work with teams and companies?",
    a: "Yes. Start with the AI Opportunity Audit. From there: Implementation Sprints from $3,500, team training from $1,500, or an ongoing AI Partner retainer from $750 a month.",
  },
];

// TODO(copy): all text below
export const copy = {
  h1: "Make AI work for you.",
  support: "Learn it. Build it. Run it.",
  lede: "We help people and small businesses actually use AI. We teach you, build it with you, or build it for you, in plain English.",
  cta: { label: "Book a free 20-minute AI Clarity Call", href: "/book" },
  secondary: { label: "Or start with the AI Jumpstart", href: "/ai/jumpstart" },
  proof: {
    heading: "We build with this every day.",
    body: "Explore Vieques is an interactive island map with an AI guide that answers by dropping pins on the map, plus paid passes. We built it end to end with AI.",
    link: { label: "See Explore Vieques", href: "https://explorevieques.org" },
    caption: "Explore Vieques, built end to end with AI.",
    crew: "We also run multi-agent AI crews (a lead agent plus research, strategy, design and community agents) for our own marketing work.",
  },
  divisions: {
    heading: "One firm, three ways to work with us.",
    items: [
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
    ],
  },
  how: {
    heading: "How it works",
    steps: [
      {
        title: "Book a free call",
        text: "20 minutes. Tell us your goal; you leave with one quick win and the right next step.",
      },
      {
        title: "Pick your path",
        text: "Learn it with a 1:1 program, build it with us, or have us build it for you.",
      },
      {
        title: "Use it every day",
        text: "You leave with notes and a playbook, so you don't have to remember everything.",
      },
    ],
  },
  offersHeading: "Where most people start",
  final: {
    heading: "Not sure where to start?",
    body: "There are no dumb questions. Book a free 20-minute call and we'll point you to the right first step.",
    cta: { label: "Book a free 20-minute AI Clarity Call", href: "/book" },
  },
};

// ---------------------------------------------------------------------------------------------
// Consumer-first homepage draft (/drafts/home-c, D19). TODO(copy): placeholder words until the
// StarNet copy deck is approved. Example prompts are illustrations of the method we teach
// (context, limits, format), not client work or results.
export type PartKind = PlaybookExample["parts"][number]["kind"];

export interface CoachExample {
  id: string;
  label: string;
  /** What most people type first. */
  vague: string;
  /** The same ask, rebuilt part by part. */
  parts: { kind: PartKind; text: string }[];
}

export const coach: CoachExample[] = [
  {
    id: "work",
    label: "At work",
    vague: "Write a reply to this angry customer.",
    parts: [
      { kind: "Context", text: "I manage a small dental office. A patient is upset about a missed-appointment fee. " },
      { kind: "Limits", text: "Stay kind but keep the fee, under 120 words, no legal language. " },
      { kind: "Format", text: "Give me two versions: one email and one text message." },
    ],
  },
  {
    id: "home",
    label: "At home",
    vague: "Plan dinner for Saturday.",
    parts: playbook[0].parts,
  },
  {
    id: "idea",
    label: "Your idea",
    vague: "Make me a website.",
    parts: playbook[2].parts,
  },
];

export const homeC = {
  h1: "You're not behind on AI. You just need someone to show you.",
  support: "One-on-one AI coaching, in plain English.",
  lede: "I sit down with you on your real tasks and get you using AI for real, from your first good prompt to doing it on your own.",
  secondary: { label: "See what it costs", href: "#pricing" },
  job: {
    heading: "Worried AI is coming for your job?",
    body: [
      "Nobody can honestly promise what AI will do to any one job. What we can say is that people who know how to use it well are in a stronger spot than people who don't.",
      "That part you can learn. A few weeks at a time, one real task at a time, with someone who builds with AI every day.",
    ],
    link: { label: "How weekly coaching works", href: "#how" },
  },
  pricingHeading: "Start small. Keep going if it helps.",
  pricingNote: "Every path starts with the free 20-minute call. No card needed.",
  how: {
    heading: "How it works",
  },
  more: {
    heading: "Also from Red Oak",
    business: { label: "AI for your business", text: "Audits, setups and team training.", href: "/ai/business" },
    build: { label: "Red Oak Build", text: "Websites, apps and custom AI tools, built for you.", href: "/build" },
    labs: { label: "Red Oak Labs", text: "Our own products, like Explore Vieques.", href: "/labs" },
  },
  final: {
    heading: "Twenty minutes. Bring one thing you want AI to do.",
    body: "We'll look at it together, and you'll leave knowing the first step, whether or not you ever book a session.",
  },
};

// Prices in these strings come from offers.ts (the only price file).
const session = offer("coaching-session");
const weekly = offer("weekly-coaching");

export const homeSteps = [
  { title: "Book a free call", text: "20 minutes. Tell us what you want AI to do for you; you leave with a first step either way." },
  { title: "Do one session", text: `${usd(session.full!)} for 60 minutes, one on one, on one real task, start to finish.` },
  { title: "Keep going weekly", text: `${usd(weekly.full!)} a month for a session every week, plus lessons and your own playbook. Cancel anytime.` },
];

export const homeFaq = [
  { q: "Is the free call really free?", a: "Yes. Twenty minutes, no card. If a paid session would help, we'll say so. If not, you still leave with a next step." },
  { q: "I've barely used ChatGPT. Is this for me?", a: "Yes, that's who it's for. We start from what you already do at work and at home, in plain English." },
  { q: "Where do the sessions happen?", a: "Online, on Zoom, Google Meet or the phone. We work with people anywhere in the US." },
  { q: "How do I pay?", a: "By card, through secure Stripe checkout. Weekly coaching is billed monthly." },
  { q: "Can I stop weekly coaching?", a: "Anytime. You keep your sessions and access until the end of the month you paid for. There are no refunds for part of a month." },
  { q: "Do you work with businesses?", a: "Yes, on a separate track: audits, setups and team training. See AI for your business." },
];
