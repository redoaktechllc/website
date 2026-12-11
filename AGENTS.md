# AGENTS.md: Red Oak website

For Codex and any other coding agent. Claude Code reads [`CLAUDE.md`](CLAUDE.md), which has the full detail; this file is the short version.

1. **The company vault wins.** `/Users/giancarlo/Desktop/Red Oak Consulting` is the source of truth. Read its `AGENTS.md` first, then `08 Roadmap/Projects/Website Rework/` (Brief, Tasks, Log).
2. **Prices** only from the vault's `02 Offers/Offer Ladder & Pricing.md`, mirrored in `src/lib/offers.ts`. Legal name **Red Oak Tech LLC** (`01 Company/Business Facts.md`).
3. **Never invent** testimonials, reviews, stats, client names, logos or credentials. Unknown → `TODO:`.
4. **Copy** comes only from an approved copy deck in the vault's `09 Agent Inbox/`.
5. **No secrets** in code or the vault; Stripe keys live in Vercel environment variables, test mode only.
6. **Branches only.** No push to `main`, no merge, no production deploy, no emails, no spending without the owner's OK.
7. **Lanes:** Claude Code owns this repo's code and docs; Hermes owns `.claude/` tooling (in its own worktree); StarNet never writes here. Don't edit files you don't own: propose changes in the vault's `09 Agent Inbox/`.
8. Stack and commands: Astro 5 + React islands + Tailwind v4 + shadcn/ui on Vercel. `npm run dev | build | preview`. Phone layout (390px) first.
