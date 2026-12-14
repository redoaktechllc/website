#!/usr/bin/env bash
# List uncommitted changes, one per line, tagged with the area and whether they
# touch a surface that must wait for the owner before it goes live (D18).
#
#   <area>\t<risk>\t<path>
#   area: site | tooling | other
#   risk: review | fast | skip
#
# "skip" = never commit (env files, scratch, drafts, screenshots).
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"

area_of() {
  case "$1" in
    src/*|public/*|astro.config.mjs|vercel.json|package.json|package-lock.json|tsconfig.json) echo site ;;
    .claude/*|scripts/*|CLAUDE.md|.github/*) echo tooling ;;
    *) echo other ;;
  esac
}

risk_of() {
  case "$1" in
    .env*|*.env|*.env.*|*.pem|shots/*|.playwright-mcp/*|src/pages/_drafts/*|src/components/drafts/*|src/components/islands/*.jsx) echo skip; return ;;
  esac
  # Owner OK first (D18): prices, payments, legal, secrets, server routes, redirects.
  case "$1" in
    src/lib/offers.ts|src/pages/legal/*|src/pages/checkout/*|src/pages/api/*|*stripe*|*Stripe*|vercel.json) echo review; return ;;
  esac
  echo fast
}

git status --porcelain=v1 -uall | while IFS= read -r line; do
  path="${line:3}"
  path="${path#\"}"; path="${path%\"}"
  path="${path##* -> }"
  printf '%s\t%s\t%s\n' "$(area_of "$path")" "$(risk_of "$path")" "$path"
done
