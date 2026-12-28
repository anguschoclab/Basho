#!/usr/bin/env python3
"""Compare pre/post-D27 retention decomposition runs.

Reads scratch/measure/d22/retention-decomp.jsonl (pre-fix, 4yr) and
scratch/measure/d22/postfix-decomp.jsonl (post-fix, 4yr) and prints the
ledger/events/heap trajectories aligned by simWeek.

Segment rows serialize as [objects, arrays, strings, stringChars, mapEntries].
"""

import json
import sys

BEFORE = "scratch/measure/d22/retention-decomp.jsonl"
AFTER = "scratch/measure/d22/postfix-decomp.jsonl"


def load(path):
    rows = {}
    for line in open(path):
        r = json.loads(line)
        rows[r["simWeek"]] = r
    return rows


def seg(row, key):
    return row["segments"].get(key, [0, 0, 0, 0, 0])


def basho_chars(row):
    return row["segments"].get("competition.basho", [0, 0, 0, 0, 0])[3]


def transient_note(row):
    chars = basho_chars(row)
    if chars > 1e6:
        day = row.get("bashoDay", "?")
        return f" [TRANSIENT: mid-basho day {day}, {chars/1e6:.1f}M live-basho chars]"
    return ""


def persistent_chars(row):
    return row["walkerStringChars"] - basho_chars(row)


def main():
    before = load(BEFORE)
    after = load(AFTER)
    weeks = sorted(set(before) & set(after))
    if not weeks:
        print("no overlapping weeks — is the post-fix run complete?")
        sys.exit(1)

    print(f"{'wk':>4} | {'ledger objs B→A':>18} | {'ledger chars B→A (M)':>22} | "
          f"{'durable ev B→A':>16} | {'ev dataJson B→A (M)':>20} | {'heapMiB B→A':>13}")
    for wk in weeks:
        b, a = before[wk], after[wk]
        lb, la = seg(b, "history.ledger"), seg(a, "history.ledger")
        eb, ea = b["events"], a["events"]
        print(f"{wk:>4} | {lb[0]:>8}→{la[0]:<8} | {lb[3]/1e6:>10.2f}→{la[3]/1e6:<10.2f} | "
              f"{eb['durable']:>7}→{ea['durable']:<7} | {eb['dataJsonChars']/1e6:>9.1f}→{ea['dataJsonChars']/1e6:<9.1f} | "
              f"{b['heapSizeMiB']:>5}→{a['heapSizeMiB']:<5}")

    # Plateau verdicts
    last = max(weeks)
    a_last = after[last]
    la = seg(a_last, "history.ledger")
    # ledger plateau: chars at final week vs one year earlier (if available)
    yr_earlier = last - 52
    print()
    if yr_earlier in after:
        la_prev = seg(after[yr_earlier], "history.ledger")
        growth = la[3] - la_prev[3]
        print(f"ledger chars growth final-year (after): {growth/1e6:+.3f}M "
              f"({'PLATEAU' if abs(growth) < 0.15e6 else 'STILL GROWING'})")
    if yr_earlier in before:
        lb_final = seg(before[last], "history.ledger")
        lb_prev = seg(before[yr_earlier], "history.ledger")
        print(f"ledger chars growth final-year (before): {(lb_final[3]-lb_prev[3])/1e6:+.3f}M")
    # durable events plateau
    if yr_earlier in after:
        ed = a_last["events"]["durable"] - after[yr_earlier]["events"]["durable"]
        edj = a_last["events"]["dataJsonChars"] - after[yr_earlier]["events"]["dataJsonChars"]
        print(f"durable events growth final-year (after): {ed:+d} entries, {edj/1e6:+.2f}M chars "
              f"({'PLATEAU' if abs(ed) < 500 else 'STILL GROWING'})")
    if yr_earlier in before:
        ed = before[last]["events"]["durable"] - before[yr_earlier]["events"]["durable"]
        print(f"durable events growth final-year (before): {ed:+d} entries")
    # heap totals
    hb = before[last]["heapSizeMiB"] if last in before else -1
    ha = a_last["heapSizeMiB"]
    print(f"heap at wk{last}: {hb} → {ha} MiB ({ha-hb:+d})")

    # transient-state warnings — walker mass comparisons across rows with
    # mismatched basho-phase state are noise-dominated (±15-18M chars of
    # live tournament state; see the D27 post-fix audit section)
    for tag, rows in (("before", before), ("after", after)):
        r = rows.get(last)
        if r is not None and basho_chars(r) > 1e6:
            print(f"WARNING: {tag} wk{last} row is mid-basho{transient_note(r)}")
            print(f"  persistent walker chars: {persistent_chars(r)/1e6:.1f}M "
                  f"(total {r['walkerStringChars']/1e6:.1f}M)")


if __name__ == "__main__":
    main()
