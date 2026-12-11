---
description: "Build one route from an approved plan and copy deck."
disable-model-invocation: true
---

Validate the route in $ARGUMENTS against the Brief and require exact approved Inbox plan and deck paths. If missing, stop. Delegate only that route to red-oak-frontend, which uses the `red-oak-design` skill. Then run `/ro-check` and give red-oak-design-reviewer the route's newest screenshots; fix Blocker/High findings once more if needed. Report changed paths, remaining checks and vault references. Do not publish or commit automatically.

For redesigns of existing routes use `/ro-redesign` instead. Do not import a registry or install dependencies.

BRAIN: `/Users/giancarlo/Desktop/Red Oak Consulting`; start with its AGENTS.md when vault content is needed. Never expose client records, credentials or unpublished material to external services.
