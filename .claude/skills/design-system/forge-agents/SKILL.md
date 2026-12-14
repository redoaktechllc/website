---
name: forge-agents
description: Use when creating, designing, scaffolding, improving, reviewing, or linting a Claude Code subagent (a .claude/agents/*.md file) in any project — e.g. "make an agent that...", "build a subagent for...", "what tier should this agent be", "review this agent's description/tools", "list the agents on disk", "explain the agent power ladder". Not for Claude skills, slash commands, or hooks — FORGE can't generate those yet (see Limits).
allowed-tools: Bash Read Write Edit
---

# FORGE — agent engineering

FORGE is a dedicated CLI for designing well-built Claude Code subagents, living at
`/Users/giancarlo/Desktop/FORGE`. It encodes a power-ladder taxonomy, a
description-quality linter, and a guarded (dry-run-first) writer. Prefer running
it over hand-writing an agent file from scratch — it keeps every agent on this
machine consistent with the same tiering and quality rules.

## The power ladder (the spine)

Pick the **smallest tier that works**. More power = more `tools` + more guardrails.

| Tier | Name | Adds | Default tools |
|---|---|---|---|
| 0 | Prompt-only | Role + sharp system prompt, inherits everything | (all) |
| 1 | Scoped read-only | Can't mutate anything | Read, Grep, Glob |
| 2 | Checklist / contract | Tuned model, strict output contract | Read, Grep, Glob, Bash |
| 3 | Tool-empowered worker | Real mutations + its own verify loop | + Write, Edit |
| 4 | MCP-wired | Reaches beyond the repo (browser, DB, …) | + MCP tools |
| 5–6 | Orchestrator / Headless | Roadmap only — FORGE won't generate these | — |

## Rule: descriptions are the API

An agent's `description` is its trigger, not a summary. The linter flags:
- **no "use when/for/to…" trigger phrase** — if it doesn't say when to fire, it may never fire
- **too short** (< 40 chars) — not enough signal to trigger on
- **vague terms** — "helper", "assistant", "stuff", "things", "various", "general"
- **name not kebab-case** (gets auto-slugged)
- **tier 0–1 agent granted Write/Edit/Bash** (read-only tiers can't mutate — hard error)
- **tier 5–6 requested** (roadmap only — hard error)

## Building or updating an agent

```bash
cd /Users/giancarlo/Desktop/FORGE
npx tsx src/cli.ts new "<plain-English description of the agent>" --dest "<absolute path to the target project>" --dry-run
```

Review the printed plan (rationale, lint findings, rendered file). If it looks
right, rerun the **same command** with `--yes` in place of `--dry-run` to write it
for real — never skip the dry-run review first.

Flags:
- `--dest <path>` — write into `<path>/.claude/agents/` (the target project; **always pass this** when building for a project other than FORGE itself)
- `--global` — write to `~/.claude/agents/` instead (ignored if `--dest` is set)
- `--tier N` — force tier 0–4 instead of letting Claude choose
- `--name x` — override the generated agent name
- `--dry-run` / `--yes` — preview vs. actually write
- `--force` — write even if the linter reported errors

This shells out to the `claude` CLI as its generation brain (`claude -p`), so it
needs `claude` installed and logged in. If that's unavailable, fall back to the
"Without the tool" section below.

## Other commands

```bash
cd /Users/giancarlo/Desktop/FORGE
npx tsx src/cli.ts lint <file.md>   # lint an existing agent file
npx tsx src/cli.ts list             # agents already on disk (project + global + LOADOUT loadouts)
npx tsx src/cli.ts tiers             # print the power ladder
```

## Without the tool

If FORGE or the `claude` CLI can't run, apply the same spine by hand: pick the
smallest tier that works, write a description that states WHEN to use the agent
("Use when…"), restrict `tools:` to that tier's defaults, and never grant
Write/Edit/Bash to a tier 0–1 agent.

## Limits

Only agent generation (`forge new`) is wired up end-to-end. Skill, slash-command,
and hook generation have schemas and renderers in FORGE's source
(`src/core/specs.ts`, `src/make.ts`) but no CLI command exposes them yet — author
those primitives by hand, applying the same rules: smallest capability tier,
and a description that's a precise trigger, not a summary.
