# Red Oak: website

The website of **Red Oak Tech LLC** at [redoakllc.tech](https://redoakllc.tech): home of Red Oak AI, Red Oak Build and Red Oak Labs, with Stripe-hosted checkout for fixed-price offers.

Astro 5 (static) + React islands + Tailwind v4 + shadcn/ui, hosted on Vercel.

## Develop
```bash
npm install
npm run dev       # http://localhost:4321
npm run build     # static output in dist/
npm run preview   # serve dist/ locally
```

## Deploy
Work on a branch → Vercel preview → owner review → merge to `main` → Vercel builds production. Nobody deploys production by hand.

## Where things come from
Business facts, offers, prices and voice live in the company vault (`~/Desktop/Red Oak Consulting`), not in this repo. Rules for AI agents: [`CLAUDE.md`](CLAUDE.md) (Claude Code) and [`AGENTS.md`](AGENTS.md) (Codex and others). Where to edit what: [`EDITING.md`](EDITING.md).
