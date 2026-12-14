# Reference router

Paths are relative to this folder. Open one lane at a time, only the files listed. Everything under `vendor/` is pinned upstream text (see `SOURCES.json` for repo, commit and hash). Vendor files may mention engines, scripts, hooks, telemetry, registries or `npx`; none of that is installed or allowed here. Take the design judgment, skip the tooling. DESIGN.md beats every vendor file.

| Task | Open | How to apply it here |
|---|---|---|
| Two directions for a new page or home | `vendor/frontend-design/upstream-skill.md`, `vendor/impeccable/shape.md`, `vendor/hallmark/direction.md`, `vendor/hallmark/anatomy.md` | Shape the brief first (audience, one action, proof). Directions stay inside DESIGN.md's palette and type. |
| A first screen that looks expensive | `vendor/hallmark/review-hero.md`, `vendor/taste/sections.md`, `vendor/impeccable/bolder.md` | One focal point, a real screenshot, an oversized headline. Do not add effects to fix a weak composition. |
| Page structure and rhythm | `vendor/impeccable/layout.md`, `vendor/hallmark/layout.md`, `vendor/hallmark/macrostructures.md`, `vendor/taste/layout-v4.md` | Asymmetric compositions, sections in the order a visitor decides. |
| Typography | `vendor/impeccable/typeset.md`, `vendor/hallmark/fonts.md` | Keep Archivo/Inter; fix scale, measure, weight, line breaks. |
| Color use | `vendor/impeccable/colorize.md`, `vendor/impeccable/quieter.md` | Red is for action. Use `quieter` when the page shouts. |
| Too busy / AI-looking | `vendor/impeccable/distill.md`, `vendor/taste/copy-tells.md`, `vendor/impeccable/craft-floor.md` | Remove before you add. |
| Product screenshots and imagery | `vendor/hallmark/imagery.md`, `vendor/taste/cards.md`, `vendor/magic-ui/examples/safari.tsx.txt` | Real builds only. The Safari frame is optional; compare it to a clean crop. |
| Copy that reads human | `vendor/taste/copy-voice.md`, `vendor/taste/copy-moves.md` | Only to shape approved copy into layout; never to write new claims. |
| Responsive / phone | `vendor/impeccable/adapt.md`, `vendor/hallmark/responsive.md` | 390px first. |
| States, forms, edge cases | `vendor/hallmark/interaction-and-states.md`, `vendor/impeccable/harden.md`, `vendor/shadcn/rules/forms.md` | Every control: hover, focus-visible, active, disabled, error. |
| Critique a rendered route | `vendor/impeccable/critique-rubric.md`, `vendor/impeccable/critique.md`, `vendor/hallmark/review-finish.md` | Use `/ro-check` screenshots; max three fixes per round. |
| Final polish | `vendor/impeccable/polish.md`, `vendor/impeccable/optimize.md` | Refinement only. |
| Build or fix a shadcn/Base UI component | `vendor/shadcn/rules/composition.md`, `vendor/shadcn/rules/base-vs-radix.md`, `vendor/shadcn/rules/styling.md`, `vendor/shadcn/customization.md` | This repo is `base-nova` (Base UI, not Radix). Reuse `src/components/ui/*` and CSS variables. `vendor/shadcn/cli.md` and `registry.md` explain owner-run commands only. |
| Accordion, tabs, select, dialog, segmented control, form fields | `vendor/coss/upstream-skill.md`, then the matching `vendor/coss/references/primitives/<name>.md`, `vendor/coss/references/rules/styling.md` | coss is Base UI + Tailwind v4 like ours. Adapt patterns into our `ui/` folder; its components are not installed. |
| Animated showcase pieces | `vendor/magic-ui/upstream-skill.md`, `vendor/magic-ui/components.md`, `vendor/magic-ui/recipes.md` | One per page. Registry install is an owner-run command. |
| Before/after, reveal, spotlight, text effect | `vendor/motion-primitives/<name>.tsx.txt` (image-comparison, progressive-blur, text-effect, in-view, transition-panel, border-trail, spotlight) | These import `motion/react`, which is not installed: propose the dependency or write a CSS version. Add a keyboard alternative for drag. |
| React Bits effect | Owner runs `npx shadcn@latest add https://reactbits.dev/r/<Name>-TS-TW.json` (see reactbits.dev for names) | Pick after the static page works. Review the added file with the adoption checklist in SKILL.md; list new deps (often `gsap`, `motion`, `ogl`, `three`). |
| Motion design | `vendor/impeccable/animate.md`, `vendor/hallmark/microinteractions.md`, `vendor/hallmark/scroll-choreography.md`, `vendor/emil/emil-design-eng.md` | Use DESIGN.md profiles; then run `/review-animations`. |
| A moment of delight | `vendor/impeccable/delight.md`, `vendor/taste/moments.md`, `vendor/taste/effects-usage.md` | Optional and singular. |
| Writing or refining a design-system file | `vendor/hallmark/design-md.md`, `vendor/design-md-examples/vercel.DESIGN.md`, `vendor/design-md-examples/linear.app.DESIGN.md` | Format examples only; never copy another brand's look. |

Already available elsewhere: `ui-ux-pro-max` (repo skill, lookup database), the user-level `frontend-design` and `unslop-ui` skills, and `/review-animations` (repo skill). Not used: vendor scripts, Taste's Stop-hook gate (`vendor/taste/gate.md` is text only), Impeccable's engine/telemetry, Animate UI codemods, MCP servers.
