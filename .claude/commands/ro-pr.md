---
description: "Prepare a draft PR for the owner after diff and QA review."
disable-model-invocation: true
---

Use red-oak-code-reviewer on the change; require redacted exact patch where needed, current /ro-check artifacts and no unresolved blockers. Fill `.github/pull_request_template.md` as draft text in chat. Give a Conventional Commit title, branch, base `main`, and the owner-only `gh pr create --draft --base main` command once the owner has published the reviewed branch. Never run gh pr create, push, merge, or publish a body yourself.

BRAIN: `/Users/giancarlo/Desktop/Red Oak Consulting`; start with its AGENTS.md when vault content is needed. Never expose client records, credentials or unpublished material to external services.
