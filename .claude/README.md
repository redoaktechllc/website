# Claude Code for Red Oak
One feature per session. Start with the vault AGENTS.md and Website Rework Brief, not historic studio copy.

| Command | Who / when |
|---|---|
| `/ro-redesign directions /` | Compare two compositions using the offline design kit; also supports review. |

| `/ro-plan <feature>` | Architect (Opus) → new Inbox plan. Stop for approval. |
| `/ro-build-page <route>` | Frontend (Sonnet), one approved route and copy deck. |
| `/ro-redesign [mode] <route>` | Design lead: two directions → build → screenshot review loop → polish. Uses `red-oak-design` + `DESIGN.md`. |
| `/ro-sync-prices` | Compare central offers with the pricing note; no automatic fix. |
| `/ro-check` | QA (Haiku) → local typecheck/build, links, console, screenshots, Lighthouse. |
| `/ro-preview` | Passing QA required; owner runs preview, supplies real URL. |
| `/ro-pr` | Reviewer (Opus) → template and owner-only draft PR instructions. |
| `/ro-log` | Append observed work to the Website Rework Log. |
| `/ro-ship` | Print human production checklist only. |

Use payments for test-mode architecture; SEO/copy for approved decks; insights writer drafts to the Inbox.
Fact-checker verifies claims, design reviewer inspects actual captures; deploy gate assesses evidence, never deploys.
Use `/compact` between phases: plan → approved build → `/ro-check` → `/ro-pr`.
Commits: `feat:`, `fix:`, `content:`, `chore:`. No pushes, live account actions, secrets or online validators.
Full QA needs local @astrojs/check, TypeScript, Playwright/Chromium and Lighthouse; missing tools block, never auto-install.
Agent safety hooks apply to Claude tool calls, not to commands a human runs independently.
See `skills/SOURCES.md` for pins and notices. Open this worktree in a fresh Claude session to load its configuration.

## Permissions (updated 2026-12-12)
Normal project/brain reads, searches, screenshots and source/config edits use Claude's standard permissions.
Installs (`npm`/`npx`, including component registries) and Stripe/Vercel actions ask first. Auto-ship (D18, 2026-12-14): pushes to `main` are allowed and deploy production; nothing is installed or published by this settings change.
Secrets/client records, production CLI deploys, force pushes and destructive reset/clean commands remain denied. `.claude/` remains edit-protected.
Only Bash calls run our hook: it gates normal `git commit` invocations on local typecheck/build; it does not block other tools or commands.
Read/Edit rules and command patterns are not an OS sandbox. They do not constrain arbitrary programs' internal file access or network activity.
Some vendor/agent text still describes owner-run installs; this config enables approval prompts, not automatic installation or publication.
