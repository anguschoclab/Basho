#!/usr/bin/env bash
# attrition-iteration-round.sh — one W5.2 calibration iteration round.
#
# Runs probe-attrition-decomposition across the three verification seeds in
# parallel and prints the per-seed decompositions plus a pooled channel table.
# Usage: scripts/measure/attrition-iteration-round.sh <years> <label>
# Output evidence lands in ~/d23-evidence/w52-round-<label>-<seed>.txt
#
# Iteration discipline (docs/audit/d24-attrition-decomposition.md §3):
# one lever per round, multi-seed verification, record in the iteration log.
set -uo pipefail

YEARS="${1:-6}"
LABEL="${2:-round}"
EVDIR="${HOME}/d23-evidence"
mkdir -p "$EVDIR"

cd "$(dirname "$0")/../.." || exit 1

for s in alpha beta gamma; do
  DECOMP_ROUND="$LABEL" bun scripts/measure/probe-attrition-decomposition.ts "$YEARS" "d23-verify-seed-$s" \
    > "$EVDIR/w52-round-${LABEL}-${s}.txt" 2>&1 &
done
wait

echo "══ iteration round '${LABEL}' (${YEARS}y) — pooled channel table ══"
python3 - "$EVDIR" "$LABEL" <<'PYEOF'
import re, sys, os
evdir, label = sys.argv[1], sys.argv[2]
seeds = ["alpha", "beta", "gamma"]
channels = {}
agg = []
pops = []
for seed in seeds:
    path = os.path.join(evdir, f"w52-round-{label}-{seed}.txt")
    try:
        text = open(path).read()
    except FileNotFoundError:
        print(f"  {seed}: MISSING")
        continue
    m = re.search(r"aggregate rate ([\d.]+)%/yr", text)
    if m:
        agg.append(float(m.group(1)))
    pm = re.search(r"mean active population: ([\d.]+)", text)
    if pm:
        pops.append(float(pm.group(1)))
    for line in text.splitlines():
        mm = re.match(r"\s{2}(.+?): (\d+) total, [\d.]+/yr, ([\d.]+)%/yr", line)
        if mm:
            reason, count, rate = mm.group(1), int(mm.group(2)), float(mm.group(3))
            channels.setdefault(reason, []).append(rate)

print(f"aggregate rates: {' / '.join(f'{a:.2f}' for a in agg)}%/yr  "
      f"(mean {sum(agg)/max(1,len(agg)):.2f}, spread {max(agg)-min(agg):.2f}pt)" if agg else "no data")
print(f"mean populations: {' / '.join(f'{p:.0f}' for p in pops)}")
print()
print(f"{'channel':<48} {'alpha':>6} {'beta':>6} {'gamma':>6} {'mean':>6}")
for reason, rates in sorted(channels.items(), key=lambda kv: -sum(kv[1])):
    while len(rates) < 3:
        rates.append(0.0)
    mean = sum(rates) / len(rates)
    print(f"{reason:<48} {rates[0]:>5.2f}% {rates[1]:>5.2f}% {rates[2]:>5.2f}% {mean:>5.2f}%")
PYEOF
