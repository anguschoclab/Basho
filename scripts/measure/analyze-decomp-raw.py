#!/usr/bin/env python3
"""analyze-decomp-raw.py — post-hoc analysis of decomposition raw records.

Reads decomp-raw-<label>-<seed>.jsonl files written by
probe-attrition-decomposition.ts and computes arbitrary windowed channel
tables without re-simming. Usage:

  python3 scripts/measure/analyze-decomp-raw.py <label> [startYear endYear]

Defaults: window years 2-6 (post-transient), seeds alpha/beta/gamma.
"""
import json
import os
import sys
from collections import defaultdict

def load(label, seed):
    path = os.path.expanduser(f"~/d23-evidence/decomp-raw-{label}-d23-verify-seed-{seed}.jsonl")
    if not os.path.exists(path):
        return []
    return [json.loads(line) for line in open(path) if line.strip()]

def main():
    label = sys.argv[1] if len(sys.argv) > 1 else "baseline-v2"
    y0 = int(sys.argv[2]) if len(sys.argv) > 2 else 2
    y1 = int(sys.argv[3]) if len(sys.argv) > 3 else 6

    seeds = ["alpha", "beta", "gamma"]
    print(f"══ post-hoc analysis: label={label} window years {y0}-{y1} ══")

    pooled_channels = defaultdict(lambda: [0, 0, 0])
    pooled_ages = defaultdict(lambda: [0, 0, 0])
    totals = [0, 0, 0]

    for si, seed in enumerate(seeds):
        records = load(label, seed)
        windowed = [r for r in records if y0 <= r["simYear"] <= y1]
        totals[si] = len(windowed)
        for r in windowed:
            pooled_channels[r["reason"]][si] += 1
            age = r["age"]
            bucket = ("16-21" if age < 22 else "22-27" if age < 28 else "28-32" if age < 33
                      else "33-37" if age < 38 else "38+") if age >= 0 else "?"
            pooled_ages[bucket][si] += 1

    years = y1 - y0 + 1
    print(f"windowed retirements per seed: {totals} over {years}y")
    print(f"\n{'channel':<48} {'a/yr':>5} {'b/yr':>5} {'g/yr':>5}")
    for reason, counts in sorted(pooled_channels.items(), key=lambda kv: -sum(kv[1])):
        per = [c / years for c in counts]
        print(f"{reason:<48} {per[0]:>5.1f} {per[1]:>5.1f} {per[2]:>5.1f}")

    print(f"\n{'age bucket':<12} {'alpha':>6} {'beta':>6} {'gamma':>6}")
    for bucket in ["16-21", "22-27", "28-32", "33-37", "38+", "?"]:
        counts = pooled_ages.get(bucket, [0, 0, 0])
        if sum(counts):
            print(f"{bucket:<12} {counts[0]:>6} {counts[1]:>6} {counts[2]:>6}")

if __name__ == "__main__":
    main()
