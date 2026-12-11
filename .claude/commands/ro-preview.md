---
description: "Prepare owner-run preview instructions only after local QA passes."
disable-model-invocation: true
---

Run /ro-check. Require a fresh all-PASS report matching the current change; on BLOCK or FAIL stop. Print the preview-only owner command `vercel deploy` and do not execute it. Do not call Vercel MCP. When the owner supplies an actual resulting preview URL, offer to append it to the session log with /ro-log; never invent a URL.

BRAIN: `/Users/giancarlo/Desktop/Red Oak Consulting`; start with its AGENTS.md when vault content is needed. Never expose client records, credentials or unpublished material to external services.
