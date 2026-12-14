// What Red Oak teaches: the 20 topics and the AI Journey curriculum, for /education.
// Levels come from BRAIN: website repo docs/designs/consumer-ai-coaching-rework.md → "Curriculum levels"
//   (1 AI basics and safety · 2 Everyday systems · 3 Builder tools · 4 Ship it), Decision Log D19/D20.
// Formats and prices come from src/lib/offers.ts (the only price file); this file holds no prices.
//
// TODO(copy): every string below is drafted by Claude (2026-12-14) from the owner's topic list and is
// not yet approved by the copy deck in 09 Agent Inbox/ (task 1.1).

export type LevelId = "1" | "2" | "3" | "4" | "teams";

export interface Level {
  id: LevelId;
  /** Short label for filters: "Level 1", "Teams". */
  label: string;
  name: string;
  /** What you can do when you finish it. */
  after: string;
}

export interface Topic {
  slug: string;
  level: LevelId;
  title: string;
  /** One line: what the learner walks away with. */
  outcome: string;
  summary: string;
  covers: string[];
  /** Search terms people type; matched by the on-page search and shown as tags. */
  keywords: string[];
}

export const levels: Level[] = [
  {
    id: "1",
    label: "Level 1",
    name: "AI basics and safety",
    after: "You use AI every day, ask it good questions and know what never to share.",
  },
  {
    id: "2",
    label: "Level 2",
    name: "Everyday systems",
    after: "AI is part of your week: projects, documents, your own setup and workflows that repeat.",
  },
  {
    id: "3",
    label: "Level 3",
    name: "Builder tools",
    after: "You hand AI real work with agents, GitHub, VS Code and Claude Code, and you can follow what it changed.",
  },
  {
    id: "4",
    label: "Level 4",
    name: "Ship it",
    after: "Something you built with AI is live on the internet: a website or app, with a domain and payments.",
  },
  {
    id: "teams",
    label: "Teams",
    name: "For businesses and teams",
    after: "Your business knows where AI saves hours, and your team uses it the same safe way.",
  },
];

export const topics: Topic[] = [
  // Level 1 · AI basics and safety
  {
    slug: "how-ai-works",
    level: "1",
    title: "How AI works, and when to trust it",
    outcome: "Stop being intimidated by it.",
    summary:
      "What a chatbot actually does, in plain English: why it sounds so sure of itself, why it sometimes makes things up, and the few habits that catch mistakes before they cost you.",
    covers: [
      "What large language models are, without the jargon",
      "Hallucinations: why AI invents facts and sources",
      "Asking for sources and checking them",
      "What AI is great at, and where you shouldn't rely on it",
    ],
    keywords: ["what is AI", "LLM", "large language model", "hallucinations", "fact-checking", "ChatGPT explained"],
  },
  {
    slug: "choosing-ai-tools",
    level: "1",
    title: "Choosing your AI tools",
    outcome: "Know which one to open for which job.",
    summary:
      "ChatGPT, Claude and Gemini side by side: free versus paid plans, the phone apps, voice mode, and which one fits the work you actually do.",
    covers: [
      "ChatGPT vs Claude vs Gemini, in practice",
      "Free plans, paid plans and when an upgrade is worth it",
      "Setting up the phone and computer apps",
      "Voice mode and the camera",
    ],
    keywords: ["ChatGPT", "Claude", "Gemini", "best AI app", "ChatGPT Plus", "AI tools for beginners"],
  },
  {
    slug: "ai-safety-privacy",
    level: "1",
    title: "AI safety, privacy and spotting fakes",
    outcome: "Use AI without putting yourself or your family at risk.",
    summary:
      "What never to paste into a chatbot, the privacy settings that matter, and how to recognize AI scams, cloned voices and deepfakes before they fool you or someone you love.",
    covers: [
      "What never goes into AI: passwords, account numbers, private records",
      "Data and training settings in each app",
      "AI scams, voice clones and deepfakes",
      "A simple family safety plan",
    ],
    keywords: ["AI privacy", "AI safety", "deepfakes", "voice cloning scams", "AI scams", "data settings"],
  },
  {
    slug: "prompt-engineering",
    level: "1",
    title: "Prompt engineering that works",
    outcome: "Get useful answers the first time.",
    summary:
      "How to ask: give context, a role, examples and the format you want, then steer the answer instead of starting over. The skill behind every other topic on this page.",
    covers: [
      "Context, role, examples and output format",
      "Following up to improve an answer",
      "Prompts you can reuse",
      "Common mistakes that waste your time",
    ],
    keywords: ["prompt engineering", "how to write prompts", "ChatGPT prompts", "prompting tips", "prompt templates"],
  },

  // Level 2 · Everyday systems
  {
    slug: "everyday-ai",
    level: "2",
    title: "AI for everyday life",
    outcome: "Save hours a week on ordinary tasks.",
    summary:
      "Email, planning, research, cooking, travel, learning a new skill and getting ready for a doctor's appointment. The small daily uses that add up.",
    covers: [
      "Email and messages, faster",
      "Planning trips, meals, schedules and budgets",
      "Research and summaries you can trust",
      "Learning a new skill with AI as a tutor",
    ],
    keywords: ["AI for productivity", "AI for email", "AI tutor", "AI for planning", "how to use ChatGPT"],
  },
  {
    slug: "ai-writing",
    level: "2",
    title: "Writing and content in your own voice",
    outcome: "Content that sounds like you, made faster.",
    summary:
      "Use AI to draft, edit and repurpose writing without the obvious AI-written tone: social posts, newsletters, bios, reports and the words you dread writing.",
    covers: [
      "Teaching AI your voice with examples",
      "Editing and tightening your own drafts",
      "Social posts, newsletters and blog posts",
      "Avoiding the tells that make writing sound generated",
    ],
    keywords: ["AI writing", "AI content creation", "AI for social media", "write with ChatGPT", "brand voice"],
  },
  {
    slug: "files-images-voice",
    level: "2",
    title: "Working with files, images and voice",
    outcome: "Give AI the real material, not just a summary of it.",
    summary:
      "Upload PDFs, spreadsheets, screenshots and photos, make images, and talk to AI out loud. Most people only type; this is where it gets more useful.",
    covers: [
      "PDFs, contracts and long documents",
      "Spreadsheets and data questions",
      "Screenshots and photos as input",
      "Image generation and voice conversations",
    ],
    keywords: ["AI PDF summary", "AI spreadsheet", "AI image generation", "voice mode", "upload files to ChatGPT"],
  },
  {
    slug: "personal-ai-setup",
    level: "2",
    title: "Your personal AI setup",
    outcome: "An assistant that already knows you.",
    summary:
      "Custom instructions, memory, Projects and custom GPTs, plus a prompt library of your own, so you stop explaining yourself from scratch in every chat.",
    covers: [
      "Custom instructions and memory",
      "Projects for ongoing work",
      "Custom GPTs and Claude Projects",
      "Building your own prompt library (your playbook)",
    ],
    keywords: ["custom instructions", "custom GPTs", "Claude Projects", "ChatGPT memory", "prompt library"],
  },
  {
    slug: "tokens-context-limits",
    level: "2",
    title: "Tokens, context windows and usage limits",
    outcome: "Keep answers sharp and stop paying for what you don't need.",
    summary:
      "Why long chats get worse, when to start a new one, what tokens are, how plan limits and API pricing work, and which model to pick for which job.",
    covers: [
      "Tokens and context windows, explained simply",
      "Why long conversations drift, and when to start fresh",
      "Usage limits on each plan",
      "Choosing a model, and what API costs look like",
    ],
    keywords: ["token usage", "context window", "AI usage limits", "API pricing", "which AI model", "tokens explained"],
  },
  {
    slug: "ai-automations",
    level: "2",
    title: "Automations and repeatable workflows",
    outcome: "Repetitive work that runs without you.",
    summary:
      "Turn the tasks you do every week into workflows: Zapier, Make and n8n with AI steps, scheduled tasks, and templates you run with one click.",
    covers: [
      "Spotting tasks worth automating",
      "Zapier, Make and n8n with AI steps",
      "Scheduled and triggered tasks",
      "Checking the results so nothing goes out wrong",
    ],
    keywords: ["AI automation", "Zapier AI", "n8n", "Make.com", "workflow automation", "automate tasks with AI"],
  },

  // Level 3 · Builder tools
  {
    slug: "ai-agents",
    level: "3",
    title: "AI agents, explained",
    outcome: "Know when to hand off a whole task.",
    summary:
      "The difference between a chatbot and an agent, what agents can do today (browse, click, write code, run tasks for hours), and where they still fail. We run agent crews for our own marketing, so this comes from daily use.",
    covers: [
      "Chatbot vs agent: what changes",
      "Browser agents, coding agents and agent crews",
      "Giving an agent a clear job and checking its work",
      "Where agents fail, and how to keep a human in the loop",
    ],
    keywords: ["AI agents", "what is an AI agent", "agentic AI", "multi-agent", "AI agent examples", "autonomous agents"],
  },
  {
    slug: "github-for-beginners",
    level: "3",
    title: "GitHub for non-developers",
    outcome: "Never lose work, and see what your AI changed.",
    summary:
      "Repositories, commits and branches in plain English. Version control is your undo button, and it's how AI coding tools save, explain and share their work.",
    covers: [
      "Repositories, commits and branches",
      "Reading a change (a diff) before you accept it",
      "Undoing mistakes safely",
      "How AI tools use GitHub, and why it matters",
    ],
    keywords: ["GitHub for beginners", "what is GitHub", "git basics", "version control", "commits and branches"],
  },
  {
    slug: "ai-coding-tools",
    level: "3",
    title: "AI coding tools: VS Code and Claude Code",
    outcome: "Describe what you want and watch it get built.",
    summary:
      "Set up VS Code, Claude Code and similar tools, describe what you want in plain English, review what they write, and fix it when it breaks. No coding background needed to start.",
    covers: [
      "Setting up VS Code and Claude Code",
      "Describing what you want so the AI builds the right thing",
      "Reviewing and testing what it wrote",
      "Fixing errors with AI instead of panicking",
    ],
    keywords: ["Claude Code", "VS Code", "Cursor", "vibe coding", "AI coding assistant", "coding with AI"],
  },
  {
    slug: "mcp-integrations",
    level: "3",
    title: "Connecting AI to your tools (MCP)",
    outcome: "AI that works inside your email, calendar and files.",
    summary:
      "Give AI access to your email, calendar, Drive or Notion through MCP and built-in connectors, and the safety rules that should come with that access.",
    covers: [
      "What MCP and connectors are",
      "Connecting email, calendar, Drive and Notion",
      "Permissions: what to allow and what to refuse",
      "Useful setups for real work",
    ],
    keywords: ["MCP", "Model Context Protocol", "AI integrations", "connect ChatGPT to Gmail", "AI connectors"],
  },
  {
    slug: "instructions-for-ai",
    level: "3",
    title: "Writing instructions for AI: CLAUDE.md, skills and system prompts",
    outcome: "Consistent results, not lucky ones.",
    summary:
      "Brief an AI the way you'd brief a new employee: system prompts, CLAUDE.md files, skills and rules it follows every time.",
    covers: [
      "System prompts and project instructions",
      "CLAUDE.md and AGENTS.md files",
      "Skills: reusable know-how for AI",
      "Testing instructions and fixing what's ignored",
    ],
    keywords: ["system prompt", "CLAUDE.md", "AGENTS.md", "Claude skills", "AI instructions", "context engineering"],
  },

  // Level 4 · Ship it
  {
    slug: "build-website-app",
    level: "4",
    title: "Build and launch a website or app with AI",
    outcome: "Something you made, live on the internet.",
    summary:
      "From idea to a live site or app: plan it with AI, build it with AI coding tools, deploy it, connect your domain and share the link.",
    covers: [
      "Turning an idea into a plan AI can build",
      "Building the pages and features",
      "Deploying to the web (for example on Vercel)",
      "Connecting your own domain",
    ],
    keywords: ["build a website with AI", "build an app with AI", "AI website builder", "deploy a website", "no-code AI"],
  },
  {
    slug: "run-what-you-built",
    level: "4",
    title: "Payments, analytics and running what you built",
    outcome: "A project that takes money and keeps working.",
    summary:
      "Take payments with Stripe, add booking or sign-up forms, see who visits, and keep the thing updated with AI after launch.",
    covers: [
      "Taking payments safely with Stripe",
      "Forms, booking and email sign-ups",
      "Analytics: who visits and what they do",
      "Updating and fixing it after launch",
    ],
    keywords: ["Stripe payments", "add payments to website", "website analytics", "side hustle with AI", "launch an app"],
  },

  // For businesses and teams
  {
    slug: "ai-opportunities",
    level: "teams",
    title: "Finding AI opportunities in your business",
    outcome: "A clear list of what to automate first.",
    summary:
      "Walk through your week, find the tasks AI can take over (quotes, emails, follow-ups, posts, intake), estimate the hours saved and pick where to start.",
    covers: [
      "Mapping where the hours go",
      "Scoring tasks by time saved and risk",
      "Picking tools and estimating cost",
      "A first-90-days roadmap",
    ],
    keywords: ["AI for small business", "AI use cases", "business automation", "AI strategy", "AI consulting"],
  },
  {
    slug: "company-brain",
    level: "teams",
    title: "A company brain your AI can use",
    outcome: "An assistant that answers from your business, not the internet.",
    summary:
      "Put your documents, policies, prices and FAQs where AI can use them, so answers come from how your business actually works.",
    covers: [
      "Collecting and cleaning your documents",
      "Knowledge bases and AI assistants on your own files (RAG)",
      "Keeping it current",
      "Who can see what",
    ],
    keywords: ["company knowledge base", "AI assistant for business", "RAG", "custom AI chatbot", "internal AI"],
  },
  {
    slug: "team-ai-policy",
    level: "teams",
    title: "AI rules for your team",
    outcome: "Your team uses AI safely, and the same way.",
    summary:
      "What staff may and may not paste in, which tools are approved, how work gets checked, and where a human always signs off.",
    covers: [
      "An AI use policy people actually read",
      "Approved tools and accounts",
      "Quality checks and human sign-off",
      "Training the team on real tasks",
    ],
    keywords: ["AI policy", "AI training for employees", "AI governance", "team AI training", "AI acceptable use"],
  },
];

/**
 * Which levels each way of learning covers (offer slugs from offers.ts). "any" = one topic of your choice.
 * From Offer Ladder & Pricing: Weekly AI Coaching, AI Journey Live and AI Circle follow the AI Journey;
 * the Jumpstart is setup and safety → everyday power uses → your project; Build It With AI ends with
 * something live; Team AI Training covers safety rules and real team tasks.
 */
export const formatCoverage: { slug: string; covers: LevelId[] | "any"; note: string }[] = [
  { slug: "coaching-session", covers: "any", note: "Any one topic, 60 minutes, 1:1" },
  { slug: "weekly-coaching", covers: ["1", "2", "3", "4"], note: "The whole AI Journey, at your pace, 1:1" },
  { slug: "cohort", covers: ["1", "2", "3", "4"], note: "The AI Journey in 4 weekly group calls" },
  { slug: "circle", covers: ["1", "2", "3", "4"], note: "The AI Journey lessons on your own, plus a monthly Q&A" },
  { slug: "jumpstart", covers: ["1", "2"], note: "3 sessions: setup and safety, everyday uses, your project" },
  { slug: "build-it", covers: ["3", "4"], note: "4 weeks to build your own site, app or tool and launch it" },
  { slug: "teams", covers: ["1", "teams"], note: "A half or full day for your team, on your real tasks" },
];

export const educationFaq = [
  {
    q: "Do I need to know how to code?",
    a: "No. Levels 1 and 2 involve no code at all. Levels 3 and 4 teach builder tools like GitHub and Claude Code from zero, in plain English, and the AI writes the code.",
  },
  {
    q: "What is the AI Journey?",
    a: "Our curriculum in four levels: AI basics and safety, everyday systems, builder tools, and shipping something real. You can follow it 1:1 with Weekly AI Coaching, in a small group with AI Journey Live, or on your own with AI Circle.",
  },
  {
    q: "Can I learn just one topic?",
    a: "Yes. Book a single AI Coaching Session and spend the hour on the one topic you need, whether that's prompting, GitHub, agents or your own project.",
  },
  {
    q: "Which AI tools do you teach?",
    a: "The ones people use: ChatGPT, Claude and Gemini to start, then tools like Claude Code, VS Code, GitHub, Zapier, Make and n8n as you go further. We pick tools for your goal, not the other way around.",
  },
  {
    q: "Is it online or in person?",
    a: "Coaching is online by Zoom, Google Meet or phone, anywhere in the US. Team training can be remote or on site.",
  },
  {
    q: "Do you teach teams and businesses?",
    a: "Yes. Team AI Training is a half or full day built around your team's real tasks, and the AI Opportunity Audit finds where AI saves your business the most time.",
  },
];
