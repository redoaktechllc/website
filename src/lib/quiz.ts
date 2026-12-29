// The free "What's your AI level?" quiz (/quiz, listed as FREE in BRAIN 02 Offers/Offer Ladder & Pricing.md).
// Four taps, then something useful on the spot (a prompt to copy) and what the free call would cover.
// Nothing is sent or stored: the answers live in the page, and only the task goes to /book, as ?task=<id>.
// TODO(copy): drafted from BRAIN 03 Marketing/Messaging & Brand Voice.md. Prompts are examples of the
// method we teach, not client work or results.

export interface Choice<T extends string = string> {
  id: T;
  label: string;
}

export type Use = "never" | "tried" | "weekly" | "daily";
export type Snag = "blank" | "generic" | "wrong" | "works";
export type TaskId = "email" | "reports" | "job-search" | "business" | "home" | "learning";
export type Worry = "job" | "behind" | "privacy" | "time";

export interface Answers {
  use: Use;
  snag: Snag;
  task: TaskId;
  worry: Worry;
}

export interface Question<K extends keyof Answers = keyof Answers> {
  key: K;
  ask: string;
  choices: Choice<Answers[K]>[];
}

export const questions: Question[] = [
  {
    key: "use",
    ask: "How often do you use AI, like ChatGPT?",
    choices: [
      { id: "never", label: "Never" },
      { id: "tried", label: "I've tried it a few times" },
      { id: "weekly", label: "Most weeks" },
      { id: "daily", label: "Every day" },
    ],
  },
  {
    key: "snag",
    ask: "What usually gets in the way?",
    choices: [
      { id: "blank", label: "I don't know what to type" },
      { id: "generic", label: "The answers sound generic" },
      { id: "wrong", label: "I can't tell if it's right" },
      { id: "works", label: "Not much, I want to do more" },
    ],
  },
  {
    key: "task",
    ask: "What would you hand off first?",
    choices: [
      { id: "email", label: "Emails and messages" },
      { id: "reports", label: "Reports, notes and spreadsheets" },
      { id: "job-search", label: "Resume and job search" },
      { id: "business", label: "Running my business" },
      { id: "home", label: "Planning and life at home" },
      { id: "learning", label: "Learning something new" },
    ],
  },
  {
    key: "worry",
    ask: "What worries you most about AI?",
    choices: [
      { id: "job", label: "What it means for my job" },
      { id: "behind", label: "Falling behind everyone else" },
      { id: "privacy", label: "Privacy and scams" },
      { id: "time", label: "Wasting time on it" },
    ],
  },
];

export interface Level {
  n: 1 | 2 | 3 | 4;
  name: string;
  text: string;
}

export const levels: Level[] = [
  { n: 1, name: "Starting fresh", text: "You have no bad habits to undo. One real task is enough to get going." },
  { n: 2, name: "Curious", text: "You've seen what it can do. What's missing is a way to get the same good result twice." },
  { n: 3, name: "Regular", text: "It's part of your week. The next step is trusting it with work that matters, and knowing how to check it." },
  { n: 4, name: "Confident", text: "You use it well. The next step is handing it whole jobs instead of single questions." },
];

const USE_LEVEL: Record<Use, number> = { never: 1, tried: 2, weekly: 3, daily: 4 };

/** How often you use it sets the level. Regular users who still get stuck are one level lower. */
export function levelOf(a: Pick<Answers, "use" | "snag">): Level {
  const stuck = a.snag !== "works" && USE_LEVEL[a.use] > 2;
  return levels[USE_LEVEL[a.use] - (stuck ? 1 : 0) - 1];
}

export interface TaskPlan {
  /** Goes in the booking notes, in the visitor's voice. */
  note: string;
  prompt: string;
  call: string;
}

export const tasks: Record<TaskId, TaskPlan> = {
  email: {
    note: "Emails and messages",
    prompt:
      "I need to reply to this message: [paste it, with names removed]. Before you write anything, ask me two questions about what I want to happen next. Then write a reply under 100 words that sounds like a person, and list anything you assumed.",
    call: "We'll write one reply you've been putting off, and save the instructions so the next one is quicker.",
  },
  reports: {
    note: "Reports, notes and spreadsheets",
    prompt:
      "Here are my rough notes: [paste them, with private details removed]. Turn them into a one-page summary with three parts: what happened, what's stuck, what needs a decision. After each point, quote the exact words from my notes that support it. If something is missing, write \"not in the notes\".",
    call: "We'll take the shape of your real report, run it with made-up numbers, and set up the check that catches mistakes.",
  },
  "job-search": {
    note: "Resume and job search",
    prompt:
      "Here is one line from my resume: [paste it]. Here is the job I want: [paste the description]. Ask me three questions about what I actually did. Then rewrite the line in under 25 words, using only facts I gave you.",
    call: "We'll fix one resume line together so it's stronger and still true, then do the first question of a practice interview.",
  },
  business: {
    note: "Running my business",
    prompt:
      "I run a [type of business] with [number] people. Interview me, one question at a time, about what I repeat every week. After five questions, list the three tasks AI could draft for me, and for each one say what I should still check myself.",
    call: "We'll pick the one repeat task that costs you the most time and draft it with AI while we talk.",
  },
  home: {
    note: "Planning and life at home",
    prompt:
      "Help me plan this week. Here's what's fixed: [list it]. Here's what I'd like to fit in: [list it]. We have [number] people to feed and a budget of [amount]. Give me a simple day-by-day plan, and tell me what you'd drop first if the week gets busy.",
    call: "We'll plan one real thing, like your week, a trip or a menu, and make it something you can reuse.",
  },
  learning: {
    note: "Learning something new",
    prompt:
      "I want to learn [topic] and I have 20 minutes a day. Ask me what I already know. Then teach me the first idea with an everyday comparison, give me one small exercise, and wait for my answer before you go on.",
    call: "We'll turn your topic into a first lesson, and set it up so the AI quizzes you instead of just giving answers.",
  },
};

export const worries: Record<Worry, string> = {
  job: "On your job: nobody can promise you what happens next. You can learn to use AI on your own work, and that part we can start on the call.",
  behind: "On falling behind: you don't need to learn everything. One task you repeat every week is the right place to start.",
  privacy: "On privacy: use made-up names until you know your settings. We'll go through what never to type, and how to spot a scam.",
  time: "On wasting time: that's fair, AI is bad at some things. We'll tell you honestly if your task is one of them.",
};

/** The words /book puts in the calendar's notes box, keyed by ?task=. Only these can be prefilled. */
export const bookingNotes: Record<string, string> = Object.fromEntries(
  Object.entries(tasks).map(([id, t]) => [id, `From the quiz: I'd like help with "${t.note}".`]),
);

/** /book link for a result, keeping the visitor's utm_ tags so we know which post worked. */
export function bookHref(task: TaskId, search: string): string {
  const out = new URLSearchParams({ task });
  for (const [k, v] of new URLSearchParams(search)) if (k.startsWith("utm_")) out.set(k, v);
  if (!out.has("utm_source")) out.set("utm_source", "quiz");
  return `/book?${out}`;
}
