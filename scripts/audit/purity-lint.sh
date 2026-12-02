#!/bin/bash
# Phase purity lint — flags direct Map.set/Map.delete on world.* maps
# outside of ImpactBuilder and ImpactResolver.
#
# Escape hatch: a line bearing the `@world-builder` annotation (with an
# inline justification comment) is a documented intentional write in a
# synchronous non-impact path — e.g. world-building/ownership boundaries
# or the playoff highlight write. Exceptions stay greppable for review:
#   grep -rn "@world-builder" src/engine/
#
# Usage: bash scripts/purity-lint.sh
# Exit code: 0 if no violations, 1 if violations found

set -euo pipefail

VIOLATIONS=0

# Search for world.heyas.set, world.rikishi.set, etc. in engine code
# Exclude ImpactBuilder.ts and ImpactResolver.ts (authorized mutation sites)
# Exclude test files

# Wave 6 item 4 expansion: the pattern list now covers every Map/Set-typed
# WorldState field, not just the original hardcoded handful. Scope note: this
# lint catches direct `world.X.set` literal mutation only — writes through
# local aliases (including legitimate clone-then-set patterns) are invisible
# to it by design.
# DELIBERATE EXCLUSION: world.personIdentities is not yet linted —
# PersonIdentityService.ensurePersonIdentity mutates it directly and the
# correct impact channel (personIdentityUpserts) exists but is unwired.
# That is a live decision in active feature work; see the Wave 6 progress
# log before adding the pattern.
for pattern in \
  "world.heyas.set" \
  "world.rikishi.set" \
  "world.staff.set" \
  "world.oyakata.set" \
  "world.sponsorPool.sponsors.set" \
  "world.activeRikishiIds.add" \
  "world.activeRikishiIds.delete" \
  "world.trainingState.set" \
  "world.historicalRikishi.set" \
  "world.closedHeyas.set" \
  "world.sparringPairs.set" \
  "world.heyaBrandIdentities.set" \
  "world.rikishi.delete" \
  "world.heyas.delete" \
  "world.staff.delete" \
  "world.oyakata.delete"; do
  matches=$(grep -rn "$pattern" src/engine/ \
    --include="*.ts" \
    --exclude="ImpactBuilder.ts" \
    --exclude="ImpactResolver.ts" \
    --exclude-dir="tests" \
    --exclude-dir="__tests__" \
    2>/dev/null | grep -v "@world-builder" || true)
  if [ -n "$matches" ]; then
    echo "VIOLATION: Direct mutation '$pattern' found:"
    echo "$matches"
    echo ""
    VIOLATIONS=$((VIOLATIONS + 1))
  fi
done

if [ "$VIOLATIONS" -gt 0 ]; then
  echo "❌ $VIOLATIONS purity violation(s) found"
  exit 1
else
  echo "✅ No phase purity violations found"
  exit 0
fi
