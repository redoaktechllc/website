> **Company brain:** `/Users/giancarlo/Desktop/Red Oak Consulting` is now the source of truth for the business, offers, prices and facts. Read its `AGENTS.md` first, then `08 Roadmap/Projects/Website Rework/`. Anything below that points to `~/Desktop/Website Design` is outdated (task 0.3 rewrites it).

# CLAUDE.md: Red Oak website (redoakllc.tech)

The website of **Red Oak Tech LLC**, a software development and AI consulting firm with three divisions: **Red Oak AI** (coaching and implementation; the priority), **Red Oak Build** (dev studio) and **Red Oak Labs** (products). The site is the firm's home and **takes payments** through Stripe-hosted checkout. You are the coding agent for this repo.

## Source of truth: BRAIN (the Obsidian vault)
BRAIN = `/Users/giancarlo/Desktop/Red Oak Consulting`. It beats this file, the code and your memory. Newest Decision Log entry wins. Use the `red-oak-brain` skill (`.claude/skills/red-oak-brain/`) to find the right note.

| Read | Path (inside BRAIN) |
|---|---|
| Rules (override everything) | `AGENTS.md` |
| Website plan, site map, design direction | `08 Roadmap/Projects/Website Rework/Website Rework - Brief.md` |
| Website tasks (check a box only when its **Done when** is true) | `08 Roadmap/Projects/Website Rework/Website Rework - Tasks.md` |
| Session log (one dated entry per session) | `08 Roadmap/Projects/Website Rework/Website Rework - Log.md` |
| **Prices** (the only source) | `02 Offers/Offer Ladder & Pricing.md` |
| Legal name, contact, accounts | `01 Company/Business Facts.md` |
| Voice, tagline, CTAs, banned words | `03 Marketing/Messaging & Brand Voice.md` |
| Segments and which offer fits whom | `02 Offers/Ideal Clients.md` |
| Proof (the only allowed proof) | `01 Company/Company Overview.md` → Proof |
| Payments and division separation | `07 Operations/Payments & Revenue Architecture.md` |
| Decisions | `01 Company/Decision Log.md` |
| Agent lanes, folders, cron registry | `07 Operations/AI Operating System.md` · `07 Operations/Workspace Registry.md` |
| Approved page copy | `09 Agent Inbox/` (copy deck with `status: approved`) |

Facts you'll use constantly (verify in BRAIN if in doubt): legal name **Red Oak Tech LLC** · giancarlo@redoakllc.tech · (234) 237-8715 → `tel:+12342378715` · remote-first US, home market Northeast Ohio · tagline "Make AI work for you" · primary CTA "Book a free 20-minute AI Clarity Call".

## Rules
1. **Prices only from `Offer Ladder & Pricing.md`**, mirrored in **one** code file (`src/lib/offers.ts`, header comment names the vault note). Founding prices: on until 2027-01-31 **or** the manual `foundingOpen` switch is off (D14). Never invent a discount.
2. **Never invent proof or facts.** No testimonials, reviews, stats, client logos, credentials or years in business that BRAIN doesn't list. Unknown → visible `TODO:` + a note in the Log.
3. **Copy comes from the approved copy deck** in `09 Agent Inbox/`. Until it's approved, use placeholder copy clearly marked `TODO(copy):`.
4. **Secrets only in Vercel environment variables.** Never in code, `.env` files in git, BRAIN or logs. Stripe: test mode until the owner switches.
5. **Auto-ship to `main`** (owner, 2026-12-14, D18). Finished, verified changes go straight to production (see Deploy). Hold for the owner's OK, on a `feat/*` branch, anything that touches prices (`offers.ts`), payments/Stripe, legal pages, secrets or env vars, or when the owner says "hold". Never force-push or rewrite history. Never send emails or spend money.
6. **One code repo:** all Red Oak code lives here. If something needs a new repo, propose it in `09 Agent Inbox/`; the owner creates it.
7. **Lanes:** StarNet writes copy and marketing into BRAIN; Hermes maintains `.claude/` tools (in its own worktree) and runs all schedules. Don't edit their files; suggest changes in `09 Agent Inbox/` (agent name `claude`).
8. When BRAIN is unclear or contradicts itself, ask the owner once with a recommended answer.

## Tech stack
**Astro 7** (static output) + **React islands** (`@astrojs/react`) + **Tailwind v4** (`@tailwindcss/vite`) + **shadcn/ui** (Base UI primitives, `base-nova` style; `src/components/ui/`). Ships zero JS except React islands (today only the contact form); the header menu uses a small inline script. Hosted on Vercel (preset Astro, output `dist`).
- **Payments:** buy buttons and private pay links (`/pay/<token>`, made with `npm run payments`) both go through `/api/checkout` (Stripe Checkout) and `/api/stripe-webhook` (signature verified, idempotent), then Supabase and Resend. Card data never touches our pages. Everything chargeable: `src/lib/payable.ts`. How it works and setup: `docs/runbooks/payments.md`.
- Booking: Cal.com embed · Email list: Kit forms · Workshops: Luma or Kit · Analytics: Vercel Web Analytics (`book_click`, `buy_click`, `signup`) · Fallback "ask a question" form: Web3Forms island.
- Upgraded Astro 5 → 7 on 2026-12-20 (security advisories, see the Log). Astro 7 / Vite 8 notes: `astro.config.mjs` sets `compressHTML: true`, a `cssTarget`, and the client file names through `vite.environments.client` + `rolldownOptions`; keep an amount and its unit on one line in `.astro` markup (a line break between them renders as a space).

## Design
- Keep the **R + oak leaf monogram** (`public/assets/logo-mark.png`; source art in `brand/`, not served), **red/black/white**, **Archivo** (display) + **Inter** (body). No serif. Tokens live in `src/styles/global.css` (`@theme` + shadcn variables): `--paper #F7F6F4`, `--sand #EEECE8`, `--ink #17161A`, `--char #161419`, `--char-800 #1F1C24`, `--oxblood #2A0E14`, `--brand #D81E2C`, `--brand-300 #F2616B` (red on dark).
- Direction (Brief): a modern tech firm that builds things. Real screenshots, confident type, fewer boxes and checkmark lists, clear pricing cards. **Phone (390px) first; one primary action per screen.**
- Anti-slop: no gradient blobs, glassmorphism, icon-in-rounded-square grids, emoji, fake dashboards. Tools: `unslop-ui` skill, `ui-ux-pro-max` (`python3 .claude/skills/ui-ux-pro-max/scripts/search.py "<query>" --design-system`, recommendations only), `red-oak-design-reviewer` agent. Scoring rubric: `~/Desktop/Website Design/10 AI Team/Design Playbook.md` (design reference only, never business facts).

## Layout
```
src/pages/                   routes (site map: see the Brief). Today: index, insights/, 404
src/components/sections/     page sections (.astro)
src/components/              Header, Footer, CallBar, Container, SectionHead, PageHero, Icon, RingMark
src/components/islands/      React islands (ContactForm.tsx)
src/components/ui/           shadcn components
src/content/insights/*.md    articles (content collection, src/content.config.ts)
src/layouts/Base.astro       head/meta/OG/JSON-LD + Header/Footer/CallBar
src/lib/site.ts              site constants + section content (→ site config with divisions, task 1.2)
src/lib/offers.ts            (task 1.3) every offer and price, mirrored from BRAIN
src/styles/global.css        Tailwind v4 theme + brand tokens
public/                      static assets (logo, favicons, og.png, robots.txt, sitemap.xml)
shots/                       screenshots (git-ignored); baseline in shots/baseline-2026-12/
astro.config.mjs · vercel.json
```

## Run locally
```
npm install
npm run dev        # http://localhost:4321
npm run build      # → dist/ (what deploys)
npm run preview    # serve dist/ locally
```
Node: v26 locally (Vercel default 26.x).

## Quality gates (full set for big changes; the Deploy section lists the minimum for every ship)
1. `npm run build` passes clean.
2. Phone (390px) + desktop (1440px) screenshots of the built site; read them and fix anything generic or broken.
3. Playwright check at both widths: nav + mobile menu, `tel:`/`mailto:` links, buy and book buttons go to the right place, islands hydrate, no console errors, keyboard focus, reduced motion.
4. Lighthouse mobile ≥ 90 for performance, accessibility and SEO.
5. Design score ≥ 8/10 (`red-oak-design-reviewer`). Prices match BRAIN (`site-copy-fact-checker`).

## Deploy
**Auto-ship is on (owner, 2026-12-14, D18), same system as Explore Vieques.** No pull requests for normal changes. A push to `main` makes Vercel build production at redoakllc.tech (~1 min); no `vercel` CLI needed. When a code task is done and verified, dispatch the `red-oak-deployer` agent (or `/deploy`) with the files you edited; don't wait to be told. It runs `scripts/ship/changes.sh` (risk tags), builds, commits only those files, pushes `main`, waits with `scripts/ship/wait-live.sh` and spot-checks the live page. `NEEDS REVIEW` → show the owner, re-dispatch with `owner ok` only after they agree. Without the agent, the same steps by hand:
1. Work on `main` (pull first: `git pull --ff-only`).
2. `npm run build` and `npm run check` pass (0 errors). For visual changes, look at the route at 390px and 1440px.
3. Commit only the files you changed, then `git push origin main`.
4. Wait for the Vercel deployment (`scripts/ship/wait-live.sh <sha>`), then `curl` the changed page on redoakllc.tech to confirm it's live.
5. Tell the owner in one line what went live. Append a short entry to the Website Rework Log at session end.

Exceptions (branch + owner OK first): prices, payments/Stripe, legal pages, secrets/env vars, deleting pages, or the owner says "hold". If production breaks, revert the commit with `git revert` and push; never force-push.
