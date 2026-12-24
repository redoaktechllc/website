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

export interface CoachPrompt {
  /** What most people type first. */
  vague: string;
  /** The same ask, rebuilt part by part. */
  parts: { kind: PartKind; text: string }[];
}

export interface CoachExample {
  id: string;
  label: string;
  /** Three prompts per tab; the hero card rotates through them every 15 seconds. */
  prompts: CoachPrompt[];
}

export const coach: CoachExample[] = [
  {
    id: "work",
    label: "At work",
    prompts: [
      {
        vague: "Write a reply to this angry customer.",
        parts: [
          { kind: "Context", text: "I manage a small dental office. A patient is upset about a missed-appointment fee. " },
          { kind: "Limits", text: "Stay kind but keep the fee, under 120 words, no legal language. " },
          { kind: "Format", text: "Give me two versions: one email and one text message." },
        ],
      },
      {
        vague: "Summarize this meeting.",
        parts: [
          { kind: "Context", text: "These are my notes from a 45-minute project meeting with a client and two designers. " },
          { kind: "Limits", text: "Keep only decisions, deadlines and who owns what. Skip the small talk. " },
          { kind: "Format", text: "Give me a bulleted recap I can paste into an email to the team." },
        ],
      },
      {
        vague: "Fix my resume.",
        parts: [
          { kind: "Context", text: "I've managed a retail store for six years and I'm applying for an operations coordinator job. " },
          { kind: "Limits", text: "Use only what's true in my resume below, one page, plain language. " },
          { kind: "Format", text: "Rewrite my top five bullet points and explain each change in one line." },
        ],
      },
    ],
  },
  {
    id: "home",
    label: "At home",
    prompts: [
      { vague: "Plan dinner for Saturday.", parts: playbook[0].parts },
      {
        vague: "Plan our trip.",
        parts: [
          { kind: "Context", text: "My partner and I have four days in Chicago in May. We love food and walking. " },
          { kind: "Limits", text: "Keep it under $1,200 not counting flights, and nothing before 9 a.m. " },
          { kind: "Format", text: "Lay it out day by day, with a morning, afternoon and evening plan." },
        ],
      },
      {
        vague: "Explain this letter.",
        parts: [
          { kind: "Context", text: "My health insurance sent me a letter about a denied claim and I don't understand it. " },
          { kind: "Limits", text: "Plain English, no jargon, and tell me if there's a deadline. " },
          { kind: "Format", text: "Give me a three-sentence summary, then a checklist of what to do next." },
        ],
      },
    ],
  },
  {
    id: "idea",
    label: "Your idea",
    prompts: [
      { vague: "Make me a website.", parts: playbook[2].parts },
      {
        vague: "Give me a business idea.",
        parts: [
          { kind: "Context", text: "I bake on weekends and friends keep asking to buy my sourdough. " },
          { kind: "Limits", text: "I have about $500 and 10 hours a week, and I'm keeping my day job. " },
          { kind: "Format", text: "List three ways to start selling, with first steps and costs for each." },
        ],
      },
      {
        vague: "Write a kids' book.",
        parts: [
          { kind: "Context", text: "I want to write a short picture book for my niece about a shy turtle. " },
          { kind: "Limits", text: "About 300 words, for ages 3 to 5, with simple rhymes. " },
          { kind: "Format", text: "Split it into 12 pages, with one line of picture notes per page." },
        ],
      },
    ],
  },
];

export const homeC = {
  h1: "You're not behind on AI. You just need someone to show you.",
  support: "One-on-one AI coaching, in plain English.",
  lede: "I sit down with you on your real tasks and get you using AI for real, from your first good prompt to doing it on your own.",
  secondary: { label: "See what it costs", href: "#pricing" },
  // "AI and your job" (Ideal Clients: `pro` fears AI taking their job, `everyday` fears looking dumb,
  // scams, privacy, wasting money). Problem → why it's hard alone → what learning changes → why it's
  // worth paying for, then straight into the prices below. Trust phrases from Messaging & Brand Voice;
  // proof only from Company Overview → Proof. TODO(copy).
  job: {
    heading: "Worried AI is coming for your job?",
    lede: "Nobody can honestly say what AI will do to any one job. What I can tell you is who comes out ahead: the people who know how to use it. That part you can learn. Once you do, AI stops being something that happens to you and becomes something you use.",
    learnLink: { label: "See the 20 topics I teach", href: "/education" },
    listLabel: "What gets in the way, and what changes",
    rows: [
      {
        worry: "Everyone says “learn AI.” Nobody shows you how.",
        fix: "We work on your real tasks, one at a time, until you can do them without me.",
      },
      {
        worry: "Videos and tips pile up, and nothing sticks.",
        fix: "You follow the AI Journey: four levels, each one ending with something you can actually do.",
      },
      {
        worry: "I don't want to look dumb, get scammed or share the wrong thing.",
        fix: "There are no dumb questions. I've asked all of them myself. Safety comes first, and I'll tell you what AI is bad at, too.",
      },
      {
        worry: "How do I know who actually knows this stuff?",
        fix: "I build with AI every day. Explore Vieques, an island guide with an AI that answers by dropping pins on a map, was built end to end with AI, and AI agent crews run my own marketing.",
      },
    ],
    value: {
      heading: "Why pay when the tools are free?",
      /** Prices are filled in from offers.ts on the page. */
      body: (single: string, perWeekly: string, weekly: string) =>
        `ChatGPT, Claude and Gemini all have free plans. What costs you is the time spent guessing. A ${single} session puts an hour on your real task with someone who's done it before. Weekly coaching makes it a habit: ${weekly} is four one-on-one sessions a month, ${perWeekly} each, plus the lessons and your own playbook.`,
    },
    link: { label: "See what it costs", href: "#pricing" },
  },
  pricingHeading: "Start small. Keep going if it helps.",
  pricingNote: "Pay online, then pick your time. Not sure yet? The free 20-minute call is included with all three.",
  how: {
    heading: "How it works",
  },
  more: {
    heading: "Also from Red Oak",
    business: { division: "Red Oak AI", label: "AI for your business", text: "Audits, setups and team training.", href: "/ai/business" },
    build: { division: "Red Oak Build", label: "Done for you", text: "Websites, apps and custom AI tools, built for you.", href: "/build" },
    labs: { division: "Red Oak Labs", label: "Our own products", text: "Apps we build and run ourselves, like Explore Vieques.", href: "/labs" },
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
  { title: "Book a free call", text: "20 minutes. Tell us what you want AI to do for you; you leave with a first step either way. Already know what you want? Skip it and pick a plan." },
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

// Home pricing cards: one value line under each price and one reassurance line above the button
// (owner asked for "more value on the pricing cards", 2026-12-14). TODO(copy): placeholder words.
// Every number is worked out from offers.ts and every promise is a rule in Offer Ladder & Pricing.md;
// nothing here is a new discount.
const cohortOffer = offer("cohort");
const perSession = weekly.full! / 4;
export const pricingValue: Record<string, { value: string; assurance?: string }> = {
  "coaching-session": {
    value: "Try one-on-one coaching on one real task, with no plan to sign up for.",
    assurance: "Full refund if you cancel before the session.",
  },
  "weekly-coaching": {
    value: `Works out to ${usd(perSession)} a session, ${usd(session.full! - perSession)} less than booking them one at a time, with the lessons and your playbook included.`,
    assurance: "Cancel anytime. No contract.",
  },
  cohort: {
    value: `Six hours of live coaching over four weeks, under ${usd(Math.ceil(cohortOffer.full! / 4))} a week.`,
    assurance: "Full refund if the group doesn't fill.",
  },
};
