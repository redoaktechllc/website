// The ten initial learning tracks. A track is data: add one by appending an entry here and
// tagging skill nodes with its id (src/lib/learn/nodes.ts). No view changes are needed.
// Topic slugs point at src/lib/education.ts, the same curriculum the public /education page shows,
// so tracks sit on top of the four AI Journey levels instead of replacing them (owner, 2026-12-20).
//
// TODO(copy): drafted by Claude (2026-12-20); not yet in an approved copy deck (09 Agent Inbox/).
import type { Track } from "./types";

export const tracks: Track[] = [
  {
    id: "ai-fundamentals",
    order: 1,
    title: "AI Fundamentals",
    summary: "What AI models are, where they fail, and how to use them safely.",
    topics: ["how-ai-works", "choosing-ai-tools", "ai-safety-privacy"],
  },
  {
    id: "prompt-engineering",
    order: 2,
    title: "Prompt Engineering",
    summary: "Asking well, steering answers and writing instructions an AI follows.",
    topics: ["prompt-engineering", "instructions-for-ai"],
  },
  {
    id: "everyday-productivity",
    order: 3,
    title: "AI for Everyday Productivity",
    summary: "Projects, documents and context: AI as part of your normal week.",
    topics: ["everyday-ai", "ai-writing", "files-images-voice", "personal-ai-setup", "tokens-context-limits"],
  },
  {
    id: "ai-for-business",
    order: 4,
    title: "AI for Business",
    summary: "Finding the hours AI saves, and rules your team can follow.",
    topics: ["ai-opportunities", "company-brain", "team-ai-policy"],
  },
  {
    id: "frontend",
    order: 5,
    title: "Frontend Development",
    summary: "What runs in the browser: pages, components and forms.",
    topics: ["build-website-app"],
  },
  {
    id: "backend",
    order: 6,
    title: "Backend Development",
    summary: "Servers, functions and the code users never see.",
    topics: ["build-website-app"],
  },
  {
    id: "apis-integrations",
    order: 7,
    title: "APIs and Integrations",
    summary: "How software talks to software, including AI models and your tools.",
    topics: ["mcp-integrations"],
  },
  {
    id: "databases",
    order: 8,
    title: "Databases",
    summary: "Storing what your app knows, and asking it questions.",
    topics: ["run-what-you-built"],
  },
  {
    id: "agents-automation",
    order: 9,
    title: "AI Agents and Automation",
    summary: "Workflows that repeat without you, and agents that take steps on their own.",
    topics: ["ai-automations", "ai-agents"],
  },
  {
    id: "build-deploy",
    order: 10,
    title: "Building and Deploying Software",
    summary: "Version control, testing and putting what you built on the internet.",
    topics: ["github-for-beginners", "ai-coding-tools", "build-website-app", "run-what-you-built"],
  },
];
