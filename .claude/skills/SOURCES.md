# Skill sources

Installed on 2026-12-10 in the setup worktree. Each listed directory has the upstream LICENSE next to its unmodified text. No installers, plugins, hooks, evals or remote update routines from these vendors were copied.

| Local skill or file | Upstream | Commit | License | Use |
|---|---|---|---|---|
| `copywriting` | [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills/tree/f3990f7f99ae63b9e26eaa61114f60e0408742ff/skills/copywriting) | `f3990f7f99ae63b9e26eaa61114f60e0408742ff` | MIT | Draft from approved Red Oak facts; Inbox only until approved. |
| `page-cro` | [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills/tree/f3990f7f99ae63b9e26eaa61114f60e0408742ff/skills/page-cro) | `f3990f7f99ae63b9e26eaa61114f60e0408742ff` | MIT | Review one page and primary CTA without tracking visitors. |
| `pricing-strategy` | [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills/tree/f3990f7f99ae63b9e26eaa61114f60e0408742ff/skills/pricing-strategy) | `f3990f7f99ae63b9e26eaa61114f60e0408742ff` | MIT | Owner-requested scenarios only; never sets or syncs prices. |
| `schema-markup` | [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills/tree/f3990f7f99ae63b9e26eaa61114f60e0408742ff/skills/schema-markup) | `f3990f7f99ae63b9e26eaa61114f60e0408742ff` | MIT | Check local JSON-LD against visible, approved copy. |
| `seo-audit` | [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills/tree/f3990f7f99ae63b9e26eaa61114f60e0408742ff/skills/seo-audit) | `f3990f7f99ae63b9e26eaa61114f60e0408742ff` | MIT | Review local rendered output; no live account or URL submission. |
| `verification-before-completion` | [obra/superpowers](https://github.com/obra/superpowers/tree/22f0b463e7a5e579904dd6211a520321035526f7/skills/verification-before-completion) | `22f0b463e7a5e579904dd6211a520321035526f7` | MIT | Require current command output before a completion claim. |
| `red-oak-site-qa/references/vercel-web-interface-guidelines/command.md` (reference only) | [vercel-labs/web-interface-guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/434b7f91364665f2f733b310ec54809bf8f37937/command.md) | `434b7f91364665f2f733b310ec54809bf8f37937` | MIT | Offline UI audit for QA; no wrapper, scripts, or automatic refresh. |

The marketing pin predates the CRO merge and renaming of schema/pricing. Only the five named directories' `SKILL.md` and Markdown references were copied. Repository permissions and approved vault facts override vendor suggestions to contact services or act on pricing.

The Vercel reference's SHA-256 is `d246b026f4f29b5823a9cc857f9edf3d2507002e055e32040cadeaf3b38e0234`. It is byte-identical to the rules bundled at `vercel-labs/agent-skills@5a37a6329fbad3666c3207392a6a7c0110e92efb`; the wrapper is not redistributed.

Inherited, not installed by this change: `red-oak-brain` (first-party) and `ui-ux-pro-max` (pre-existing; upstream provenance not established). Six existing design directories moved intact to `../skills-archive/`. `frontend-design`, `unslop-ui`, and FORGE are optional user-scoped tools, not vendored dependencies. Stripe S1, integrations I1 and QA Q1 are separate capability-map items: this file does not certify their installation.

## Design kit (added 2026-12-11)

| Local path | Upstream | Commit | License |
|---|---|---|---|
| `red-oak-design/` (`SKILL.md`, `DESIGN.md`, `ROUTER.md`) | Red Oak, first-party | n/a | Red Oak |
| `red-oak-design/vendor/impeccable/` (34 reference files; engine, native and live/hook files excluded) | pbakaus/impeccable | `bc91dceb9443dfa14e8c2f4b1e50cfeb30a8d382` | Apache-2.0 + NOTICE |
| `red-oak-design/vendor/taste/` (22 references; no scripts, hook or photos) | Leonxlnx/taste-skill | `952435f63acece7d2fcb4b4d3c1786c1c43603e0` | MIT |
| `red-oak-design/vendor/hallmark/` (24 references; no scripts or themes) | Nutlope/hallmark | `04977e15f3dfd6ee4b74c887dac3eb52665d6c92` | MIT |
| `red-oak-design/vendor/shadcn/` (rules and docs; SKILL.md with `npx` prefetch excluded) | shadcn-ui/ui | `c666d3cf934de461faf5ebfb24717cf06ab3bbd5` | MIT |
| `red-oak-design/vendor/coss/` (skill + 62 references) | cosscom/ui | `30e2d2bc4fdfa71087dd9d14cb309323023e7fd2` | MIT |
| `red-oak-design/vendor/magic-ui/` (skill text + Safari example as `.txt`) | magicuidesign/magicui | `56da040f33c58a697d7c39bff9ea1d5eb50646d3` | MIT |
| `red-oak-design/vendor/motion-primitives/` (7 examples as `.txt`) | ibelick/motion-primitives | `120f64f6ca60348e251f929e9c81f11ccbe45eda` | MIT |
| `red-oak-design/vendor/frontend-design/` | anthropics/skills | `c82f95bc9d46711013adb11f692bcd915f559ce0` | Apache-2.0 |
| `red-oak-design/vendor/emil/emil-design-eng.md` and `review-animations/` (unmodified skill) | emilkowalski/skills | `8191efe18fc813cc77854c0b7dc10960d18130fa` | MIT |
| `red-oak-design/vendor/design-md-examples/` (Vercel, Linear format examples) | VoltAgent/awesome-design-md | `f263c872e7ca1d41581cfee762df0017ce9018cc` | MIT |

Every vendor file is byte-identical to the pinned upstream blob; `red-oak-design/SOURCES.json` lists source path, git blob and SHA-256 per file. Upstream `SKILL.md` files are stored as `upstream-skill.md` so they are references, not extra auto-loading skills. Component examples are `.tsx.txt` so the Astro typecheck ignores them. React Bits and Animate UI (MIT + Commons Clause) are not copied into this public repo; components are added by owner-run registry commands.

