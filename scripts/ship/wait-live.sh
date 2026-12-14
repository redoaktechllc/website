#!/usr/bin/env bash
# Wait until the Vercel production deploy GitHub knows about for a commit finishes.
# Vercel posts a commit status ("Vercel") to GitHub; the Vercel MCP connector can't
# see this team's project, so GitHub is where we watch it.
#
# Usage: scripts/ship/wait-live.sh [sha] [timeout_seconds]
# Exit:  0 success · 1 failure/error · 2 timed out
set -uo pipefail

REPO="redoaktechllc/website"
SHA="${1:-$(git rev-parse HEAD)}"
TIMEOUT="${2:-600}"
deadline=$(( $(date +%s) + TIMEOUT ))
seen_any=0

while :; do
  latest=$(gh api "repos/$REPO/commits/$SHA/statuses" --paginate \
    --jq '.[] | [.context, .state, .target_url] | @tsv' 2>/dev/null \
    | awk -F'\t' '!seen[$1]++')

  if [ -n "$latest" ]; then
    seen_any=1
    if ! printf '%s\n' "$latest" | awk -F'\t' '$2=="pending"{f=1} END{exit !f}'; then
      printf '%s\n' "$latest" | awk -F'\t' '{printf "%-20s %-8s %s\n", $1, $2, $3}'
      printf '%s\n' "$latest" | awk -F'\t' '$2=="failure"||$2=="error"{f=1} END{exit f}' && exit 0
      exit 1
    fi
  fi

  if [ "$(date +%s)" -ge "$deadline" ]; then
    [ "$seen_any" = 0 ] && echo "No deploy statuses appeared for $SHA (is the push on main?)"
    printf '%s\n' "$latest" | awk -F'\t' 'NF{printf "%-20s %-8s %s\n", $1, $2, $3}'
    exit 2
  fi
  sleep 10
done
