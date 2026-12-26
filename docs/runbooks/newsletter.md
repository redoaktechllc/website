# Media runbook

How posts reach redoakllc.tech/media. The owner's private Studio is the usual way: Publisher drafts a post, the owner reads and edits it, and one Touch ID opens the pull request and merges it after every check passes. A post can also be opened by hand as a pull request and merged from GitHub mobile. Nothing goes live unread.

The page was called Newsletter until 2026-12-25. `/newsletter` and `/insights` redirect to `/media`. The post folder and some code folders keep the old name.

## Sections

A post's `kind` puts it in exactly one section (`src/lib/newsletter/sections.ts`). A section appears in the tabs, on `/media` and in the sitemap once it has a post.

| `kind` | Section | Use it for |
|---|---|---|
| `news`, `issue` | AI News | One story, or the weekly roundup |
| `snapshot` | Stack Snapshots | A diagram of a whole system and its story. Needs `picture` |
| `guide` | Guides | Something the reader can do themselves |
| `note` | Build Notes | One thing we built and what we learned |

## The pull request contract (for the automation)

Drafts may come from Claude, Codex or a local model through Red Oak Core. Whoever writes it, the pull request must follow these rules or the owner closes it.

| Rule | Value |
|---|---|
| Branch | `post/<slug>`, cut from the latest `main` |
| Files | one new post: `src/content/newsletter/<slug>.md`. A Stack Snapshot adds its picture, `public/assets/snapshots/<slug>.svg`. No other file changes. |
| Slug | kebab-case, a-z, 0-9 and single hyphens, at most about 60 characters. It becomes the URL `/media/<slug>` and never changes after merge. It can't be a section's address, such as `guides`. |
| PR title | `post: <post title>` |
| PR body | the sources (title + URL), one line on why the story matters to Red Oak readers, and the line "Merging publishes this post." |
| `draft` | `false` (a draft never builds, so there would be nothing to preview) |
| Checks | `Newsletter posts` (`npm run posts:check` + build) and the Vercel preview must pass |
| Labels | `newsletter` (optional) |

Studio merges only after the owner confirms that exact text with Touch ID. No automation merges on its own or pushes to `main`, and each pull request holds one post.

### Front matter

```yaml
---
title: "Plain-English headline, under 110 characters"
description: "One sentence under 160 characters. It's the search result snippet and the archive summary."
pubDate: 2026-12-22          # the day it should go live (YYYY-MM-DD)
updatedDate: 2026-12-23      # optional, only when a published post is corrected
kind: news                   # news | issue | snapshot | guide | note
tags: ["AI tools", "Small business"]
sources:                     # at least one for news; every url is https
  - title: "Exact title of the source article"
    url: "https://publisher.example/article"
    publisher: "Publisher name"
author: "Red Oak AI"         # optional, this is the default
picture: "/assets/snapshots/<slug>.svg" # Stack Snapshots only: the diagram on its card
ogImage: "/assets/og.png"    # optional: https URL or a path in public/
draft: false
---
```

### What `posts:check` enforces

Run it locally with `npm run posts:check`. Rules live in `scripts/posts/validate.ts`.

1. The front matter matches the schema (`src/lib/newsletter/schema.ts`, the same one the site builds with), with no unknown fields and no `slug` field.
2. The file name is kebab-case and ends in `.md`.
3. `news` posts have at least one source, every source URL is https, and `snapshot` posts have a `picture`.
4. No blockquote over 50 words. Quote a line, summarize the rest in your own words.
5. No banned words or emoji. The list is copied from the vault note `03 Marketing/Messaging & Brand Voice.md` into `scripts/posts/banned-words.ts`. When the vault list changes, update the file in the same PR.
6. Every number or statistic in the body has an https source link in the same paragraph or list item. That covers percentages, money, "3x", "2 million", decimals and any number of 10 or more. Years, dates and small counts ("3 steps") are fine.
7. Every link is an absolute `https://` URL, including links to our own pages (`https://www.redoakllc.tech/book`).
8. A published post contains no `TODO`.

The check can't tell whether a fact is true. The owner's read is the real check.

## How the owner approves (phone)

1. GitHub sends a notification for the new pull request. Open it in the GitHub mobile app.
2. Wait for the checks to go green. Tap the Vercel preview link (in the checks or the Vercel bot comment) and read the post at `/media/<slug>` the way a reader will.
3. Open each source link and confirm that the post says what the source says.
4. To publish: **Merge pull request**, then confirm. `main` deploys to redoakllc.tech in about a minute.
5. To ask for changes: comment on the pull request. To drop it: **Close pull request**. Nothing goes live either way.

## How to unpublish

Undo the merge, so history stays intact (never force-push):

```
git checkout main && git pull --ff-only
git log --oneline -- src/content/newsletter/<slug>.md   # find the merge or commit
git revert -m 1 <merge sha>                            # use `git revert <sha>` for a plain commit
git push origin main
```

On GitHub you can also tap **Revert** on the merged pull request and merge the revert PR. Either way the page, its RSS item and its sitemap entry disappear on the next deploy. For a quick fix of a published post, open a normal PR that edits the file and sets `updatedDate`.

## One-time setup (owner)

- **Kit form.** Create a Kit form with double opt-in on. In its settings, redirect after a successful signup to `https://www.redoakllc.tech/media?subscribed=1`. Copy the form's action URL (for example `https://app.kit.com/forms/<id>/subscriptions`) into the Vercel env var `PUBLIC_KIT_FORM_URL` for Production and Preview, then redeploy. Until it's set, every signup block shows a "Book a free call" link instead of a form. The form posts `email_address` straight to Kit. The site loads no Kit JavaScript.
- **GitHub rules:** block force pushes on `main`. Don't require pull requests on `main`: the site auto-ships direct pushes to `main` (D18). Restrict the automation instead. Its token (a fine-grained token or GitHub App) may push only `post/*` branches and open pull requests, with no merge or `main` push rights, so every post needs your merge. Optionally add a ruleset that requires the `Newsletter posts` check on pull requests from `post/*` branches.

## Post template (for the AI writer)

Follow the vault voice note: confident, direct, warm, plain English. Write like a builder explaining what works, not a guru selling dreams.

**Structure (400-900 words):**

1. **Opening, 2-3 sentences.** What happened, or what problem this solves, and who it matters to. No throat-clearing.
2. **What happened.** Summarize the source in your own words. Link the source the first time you mention it.
3. **What it means for you.** The practical takeaway for a person or a small business. Be honest about limits and risks.
4. **Try this.** One small, concrete step the reader can take today.

**Rules:**

- Every fact comes from a listed source, and every number links to it in the same paragraph. If the source doesn't say it, don't write it.
- Never invent facts, quotes, statistics, clients, results or testimonials. Never claim Red Oak did something the vault doesn't list.
- Quote at most a sentence or two (the check stops at 50 words). Never copy a source's structure or paragraphs.
- Explain any tech word with an everyday comparison ("a prompt is the instructions you give it").
- No banned words (game-changer, revolutionary, unlock, leverage, 10x, disrupt, supercharge, synergy, "in today's fast-paced world", "dive in") and no emoji.
- `##` subheadings only, short paragraphs, no H1 (the title is the H1).
- Don't add a call to action. The page already ends with the newsletter signup.
- When unsure, say so plainly or leave it out.
