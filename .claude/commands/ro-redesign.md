---
description: "Redesign a Red Oak route with the design kit: directions, build, review, polish or motion."
argument-hint: "[directions|build|review|polish|motion] <route>"
disable-model-invocation: true
---

Load the `red-oak-design` skill and use the mode and route in $ARGUMENTS (default: `directions` for a new route, `review` for an existing one).

- `directions`: return two compositions per the skill, recommend one, and stop for the owner's pick.
- `build`: delegate to red-oak-frontend with the picked direction. Then loop up to three rounds: run `/ro-check`; give red-oak-design-reviewer the newest 390px and 1440px screenshots for the route; have red-oak-frontend fix the findings. Stop early when the reviewer has no Blocker or High finding.
- `review`: run `/ro-check`, then red-oak-design-reviewer. Report only.
- `polish` / `motion`: as defined in the skill; finish motion work with `/review-animations`.

Report what changed, the reviewer's last score and findings, screenshot paths, and anything not exercised. Never install packages, run registry commands, commit, push or deploy; give the owner exact commands when a dependency is needed.
