---
description: Fast path: commit the finished change, push to main, confirm redoakllc.tech is live
---

Dispatch the `red-oak-deployer` agent now. Don't ask the owner anything first.

Give it:
- what changed, in one line, and the exact files you edited for it (from your own Edit/Write calls, not `git status`)
- the commit attribution lines from the system-reminder
- `$ARGUMENTS` as the commit message, if provided

If it returns `NEEDS REVIEW`, run `red-oak-code-reviewer` (and `site-copy-fact-checker` for prices) on those files, show the owner the result, and re-dispatch with `owner ok` only after the owner says so.

Relay its report as-is.
