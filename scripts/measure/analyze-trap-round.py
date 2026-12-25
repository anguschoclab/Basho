#!/usr/bin/env python3
"""analyze-trap-round.py — compare sanction trap-probe outputs across seeds/arms.

Reads ~/d23-evidence/<prefix>-<seed>.txt files written by probe-sanction-trap.ts
and extracts the W6 verification surface: entries/yr, exit completion rate,
max prevalence, episode durations. Usage:

  python3 scripts/measure/analyze-trap-round.py <prefix> [seeds...]
"""
import re
import os
import sys
from collections import defaultdict

def analyze(path):
    text = open(path).read()
    out = {}
    m = re.search(r"TOTAL FLOW: \+(\d+) entries / −(\d+) exits over (\d+)y", text)
    if m:
        out["entries"] = int(m.group(1))
        out["exits"] = int(m.group(2))
        out["years"] = int(m.group(3))
    m = re.search(r"RATCHET VERDICT: (\d+) exits / (\d+) episodes \((\d+)% ever exit\)", text)
    if m:
        out["ratchet_exits"] = int(m.group(1))
        out["ratchet_episodes"] = int(m.group(2))
        out["ratchet_pct"] = int(m.group(3))
    # prevalence: max SANCT and watch counts across weekly lines
    sanct_max = watch_max = inv_max = 0
    for line in text.splitlines():
        mm = re.match(r"y\d+w\d+: compliant=\d+ watch=(\d+) inv=(\d+) SANCT=(\d+)/", line)
        if mm:
            watch_max = max(watch_max, int(mm.group(1)))
            inv_max = max(inv_max, int(mm.group(2)))
            sanct_max = max(sanct_max, int(mm.group(3)))
    out["sanct_max"] = sanct_max
    out["watch_max"] = watch_max
    out["inv_max"] = inv_max
    # episodes: extract durations
    eps = []
    for line in text.splitlines():
        mm = re.match(r"(\w+): y\d+w(\d+) → y\d+w(\d+) \|", line)
        if mm:
            eps.append((mm.group(1), int(mm.group(3)) - int(mm.group(2))))
    out["episodes"] = eps
    return out

def main():
    prefix = sys.argv[1]
    seeds = sys.argv[2:] or ["alpha", "beta", "gamma"]
    rows = []
    for seed in seeds:
        path = os.path.expanduser(f"~/d23-evidence/{prefix}-{seed}.txt")
        if not os.path.exists(path):
            rows.append((seed, None))
            continue
        rows.append((seed, analyze(path)))
    print(f"══ trap-round analysis: {prefix} ══")
    total_entries = total_years = 0
    for seed, r in rows:
        if r is None:
            print(f"  {seed}: MISSING/incomplete")
            continue
        ep_str = ", ".join(f"{n}({d}w)" for n, d in r.get("episodes", [])[:5])
        print(f"  {seed}: +{r.get('entries', '?')} entries / −{r.get('exits', '?')} exits over {r.get('years', '?')}y"
              f" | ratchet {r.get('ratchet_pct', '?')}% ({r.get('ratchet_exits', '?')}/{r.get('ratchet_episodes', '?')})"
              f" | maxPrev sanct={r.get('sanct_max', 0)} watch={r.get('watch_max', 0)} inv={r.get('inv_max', 0)}"
              f" | eps: {ep_str}")
        total_entries += r.get("entries", 0)
        total_years += r.get("years", 0)
    if total_years:
        print(f"  pooled entry frequency: {total_entries}/{total_years}y = {total_entries/total_years:.2f} entries/yr league-wide")

if __name__ == "__main__":
    main()
