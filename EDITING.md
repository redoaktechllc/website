# Edit map

Where to change things on the site. Business facts and prices are decided in the vault first (`~/Desktop/Red Oak Consulting`), then mirrored here.

> The site is being reworked (branch `rework/foundation`, plan in the vault's `08 Roadmap/Projects/Website Rework/`). Paths marked *(coming)* don't exist yet.

| Change | Where |
|---|---|
| Prices and offers | `src/lib/offers.ts` *(coming, task 1.3)*. Must match `02 Offers/Offer Ladder & Pricing.md` in the vault |
| Founding price on/off | `foundingOpen` and the end date in `src/lib/offers.ts` *(coming)* |
| Phone, email, legal name, divisions | `src/lib/site.ts` (becomes the site config in task 1.2) |
| Page text | the page in `src/pages/` or its section in `src/components/sections/` |
| Articles | `src/content/insights/*.md` (new file = new article) |
| Header, footer, mobile bar | `src/components/Header.astro`, `Footer.astro`, `CallBar.astro` |
| Colors, fonts, spacing | `src/styles/global.css` (`@theme` tokens at the top) |
| Logo, favicons, share image | `public/assets/` (replace a file with one of the same name) |
| Page titles, descriptions, JSON-LD | props passed to `src/layouts/Base.astro` from each page |
| Sitemap, robots | `public/sitemap.xml`, `public/robots.txt` |
| Hosting headers and caching | `vercel.json` |

## Publish a change
1. Run `npm run dev` and check the change at phone width (390px) and desktop.
2. Commit on a branch, then push the branch: Vercel builds a **preview** link.
3. When the preview looks right, merge to `main`: Vercel publishes to redoakllc.tech.
