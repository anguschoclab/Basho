"""
analyze-momentum-equilibrium.py
===============================
D25 analyzer — validates the momentum-equilibrium weekly artifacts and
computes the pre-migration baseline texture plus the post-migration
acceptance gates. Python-stdlib-only (system Python 3.9.6); malformed input
is a nonzero exit, texture failure is data in the summary.

Usage: python3 scripts/measure/analyze-momentum-equilibrium.py <outDir>
"""

import json
import os
import sys

WEEKS_PER_YEAR = 52
REQUEST_TYPES = (
    "request_rest",
    "request_intensity",
    "seek_transfer",
    "retirement_consideration",
    "tactic_dispute",
    "mentor_request",
)
MOMENTUM_KEYS = ("n", "mean", "min", "p25", "p50", "p75", "max", "missing",
                 "belowMin", "aboveMax", "atMinus5", "atPlus5", "absAtLeast0_5")
SAT_BANDS = ("loyal", "wavering", "restless", "discontent")


def fail(msg):
    sys.stderr.write("MALFORMED: %s\n" % msg)
    sys.exit(2)


def load_jsonl(path):
    if not os.path.exists(path):
        fail("missing artifact %s" % path)
    with open(path) as f:
        content = f.read()
    terminated = content.endswith("\n") or content == ""
    lines = [ln for ln in content.split("\n") if ln]
    rows = []
    for i, line in enumerate(lines):
        is_last = i == len(lines) - 1
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError:
            if is_last and not terminated:
                sys.stderr.write("warning: discarded unterminated trailing fragment in %s\n" % path)
                break
            fail("%s: invalid JSON at line %d" % (path, i + 1))
    return rows


def validate_row(row, path, lineno):
    tag = "%s:%d" % (path, lineno)
    if row.get("schemaVersion") != 1:
        fail("%s schemaVersion != 1" % tag)
    if row.get("kind") != "weekly":
        fail("%s kind != weekly" % tag)
    for k in ("seed", "label", "simWeek", "year", "week", "phase", "isBashoEnd",
              "active", "momentum", "satisfaction", "stress", "requestsDelta", "incidentsDelta"):
        if k not in row:
            fail("%s missing key %s" % (tag, k))
    act = row["active"]
    if act["total"] != act["ephemeralMaezumo"] + act["careerActive"]:
        fail("%s active.total != ephemeralMaezumo + careerActive" % tag)
    ca = act["careerActive"]
    mom = row["momentum"]
    for k in MOMENTUM_KEYS:
        if k not in mom:
            fail("%s momentum missing key %s" % (tag, k))
    if mom["n"] + mom["missing"] != ca:
        fail("%s momentum.n + momentum.missing != careerActive" % tag)
    sat = row["satisfaction"]
    if sat["n"] + sat["missing"] != ca:
        fail("%s satisfaction.n + satisfaction.missing != careerActive" % tag)
    if sum(sat[b] for b in SAT_BANDS) != sat["n"]:
        fail("%s satisfaction bands do not sum to satisfaction.n" % tag)
    if row["stress"]["n"] != ca:
        fail("%s stress.n != careerActive" % tag)
    for t in REQUEST_TYPES:
        v = row["requestsDelta"].get(t)
        if not isinstance(v, int) or v < 0:
            fail("%s requestsDelta.%s not a nonnegative integer" % (tag, t))
    for k in ("scandal", "welfare"):
        v = row["incidentsDelta"].get(k)
        if not isinstance(v, int) or v < 0:
            fail("%s incidentsDelta.%s not a nonnegative integer" % (tag, k))


def phase_class(row):
    if row["isBashoEnd"]:
        return "basho_end"
    if row["phase"] == "active_basho":
        return "intra_basho"
    return "other"


def dist_metrics(rows, dist_key):
    """Pooled distribution evidence for one key across rows. Row artifacts
    carry quartile summaries, not raw samples, so the pooled median is the
    n-weighted mean of per-row p50 values (documented estimator; exact raw
    concatenation is impossible by artifact design). Totals are exact."""
    tot_n = sum(r[dist_key]["n"] for r in rows)
    out = {
        "samples": tot_n,
        "rows": len(rows),
    }
    if tot_n > 0:
        out["medianEstimate"] = sum(r[dist_key]["p50"] * r[dist_key]["n"] for r in rows) / tot_n
        out["meanEstimate"] = sum(r[dist_key]["mean"] * r[dist_key]["n"] for r in rows) / tot_n
        out["minRowMedian"] = min(r[dist_key]["p50"] for r in rows)
        out["maxRowMedian"] = max(r[dist_key]["p50"] for r in rows)
    for k in rows[0][dist_key] if rows else ():
        if k in ("n", "mean", "min", "p25", "p50", "p75", "max"):
            continue
        out["sum_" + k] = sum(r[dist_key][k] for r in rows)
    return out


def metrics_for(rows):
    """Compute the full metric object for a set of rows (one seed/label)."""
    classes = {"basho_end": [], "intra_basho": [], "other": []}
    for r in rows:
        classes[phase_class(r)].append(r)
    out = {
        "weeklyRows": len(rows),
        "maxSimWeek": max((r["simWeek"] for r in rows), default=0),
        "observedYears": max((r["simWeek"] for r in rows), default=0) / WEEKS_PER_YEAR,
        "phaseClasses": {},
        "requestsGenerated": {},
        "incidents": {},
    }
    for cls, clsrows in classes.items():
        out["phaseClasses"][cls] = {
            "rows": len(clsrows),
            "momentum": dist_metrics(clsrows, "momentum") if clsrows else {},
            "satisfaction": dist_metrics(clsrows, "satisfaction") if clsrows else {},
            "stress": dist_metrics(clsrows, "stress") if clsrows else {},
        }
    req = {}
    for t in REQUEST_TYPES:
        req[t] = sum(r["requestsDelta"][t] for r in rows)
    out["requestsGenerated"] = req
    sc = sum(r["incidentsDelta"]["scandal"] for r in rows)
    we = sum(r["incidentsDelta"]["welfare"] for r in rows)
    yrs = out["observedYears"] or 1
    out["incidents"] = {
        "scandal": sc,
        "welfare": we,
        "total": sc + we,
        "annualizedTotal": (sc + we) / yrs if yrs else 0,
    }
    # corruption texture (gate-1 evidence): missing + out-of-band samples
    out["momentumCorruptSamples"] = sum(
        r["momentum"]["missing"] + r["momentum"]["belowMin"] + r["momentum"]["aboveMax"]
        for r in rows
    )
    out["momentumFiniteSamples"] = sum(r["momentum"]["n"] for r in rows)
    return out


def pooled_metrics(series_list):
    """Pool rows across seeds — denominator-aware concatenation of weekly
    samples (per plan: distributions concatenate across seeds)."""
    allrows = []
    for rows in series_list:
        allrows.extend(rows)
    return metrics_for(allrows)


def main():
    out_dir = sys.argv[1] if len(sys.argv) > 1 else "scratch/measure/d25"
    if not os.path.isdir(out_dir):
        fail("outDir %s does not exist" % out_dir)

    artifacts = sorted(
        f for f in os.listdir(out_dir)
        if f.startswith("momentum-equilibrium-") and f.endswith(".jsonl")
    )
    if not artifacts:
        fail("no momentum-equilibrium artifacts in %s" % out_dir)

    series = {}  # (seed, label) -> rows
    counts = {}
    for fname in artifacts:
        path = os.path.join(out_dir, fname)
        rows = load_jsonl(path)
        if not rows:
            fail("%s: no valid rows — insufficient horizon" % path)
        seed = rows[0]["seed"]
        label = rows[0]["label"]
        key = "%s/%s" % (seed, label)
        for i, row in enumerate(rows):
            validate_row(row, path, i + 1)
            if row["seed"] != seed or row["label"] != label:
                fail("%s: mixed seed/label identity at line %d" % (path, i + 1))
        # first weekly row must be exactly simWeek 1; ordering contiguous
        weeks = [r["simWeek"] for r in rows]
        if weeks[0] != 1:
            fail("%s: first weekly row simWeek %d != 1 — no valid partial artifact may start late" % (path, weeks[0]))
        if weeks != list(range(1, len(weeks) + 1)):
            fail("%s: simWeek ordering non-contiguous or duplicated" % path)
        series[key] = rows
        counts[key] = len(rows)

    per_series = {k: metrics_for(v) for k, v in sorted(series.items())}
    pre_rows = [v for k, v in series.items() if k.endswith("/pre")]
    post_rows = [v for k, v in series.items() if k.endswith("/post")]
    pooled = {}
    if pre_rows:
        pooled["pre"] = pooled_metrics(pre_rows)
    if post_rows:
        pooled["post"] = pooled_metrics(post_rows)

    # ── gates — scope exact: 1-4 and 6 evaluate pooled post only; gate 5 is
    # the sole comparative gate. With no post rows the gates are
    # unevaluatable and reported null (baseline-only analysis). ──
    gates = {k: None for k in (
        "gate1_zeroCorruptSamples", "gate2_bashoEndMedianInBand", "gate3_dynamismGte10pct",
        "gate4_saturationWithinCaps", "gate5_incidentVolumeBounded", "gate6_tacticDisputesAlive")}
    gate_detail = {}
    if post_rows:
        p = pooled["post"]
        be = p["phaseClasses"]["basho_end"]
        ib = p["phaseClasses"]["intra_basho"]
        be_mom = be["momentum"]
        ib_mom = ib["momentum"]

        g1 = p["momentumCorruptSamples"] == 0
        gates["gate1_zeroCorruptSamples"] = g1
        gate_detail["gate1"] = {"corruptSamples": p["momentumCorruptSamples"]}

        med = be_mom.get("medianEstimate")
        g2 = med is not None and -1 <= med <= 1
        gates["gate2_bashoEndMedianInBand"] = g2
        gate_detail["gate2"] = {"bashoEndMedianEstimate": med, "band": [-1, 1]}

        n_be = be_mom.get("samples", 0)
        dyn_num = be_mom.get("sum_absAtLeast0_5", 0)
        dyn_share = dyn_num / n_be if n_be else 0
        g3 = n_be > 0 and dyn_share >= 0.10
        gates["gate3_dynamismGte10pct"] = g3
        gate_detail["gate3"] = {"dynamismShare": dyn_share, "numerator": dyn_num, "denominator": n_be}

        def share(num, den):
            return num / den if den else 0
        be_plus = share(be_mom.get("sum_atPlus5", 0), n_be)
        be_minus = share(be_mom.get("sum_atMinus5", 0), n_be)
        n_ib = ib_mom.get("samples", 0)
        ib_plus = share(ib_mom.get("sum_atPlus5", 0), n_ib)
        ib_minus = share(ib_mom.get("sum_atMinus5", 0), n_ib)
        g4 = be_plus <= 0.20 and be_minus <= 0.20 and ib_plus <= 0.30 and ib_minus <= 0.30
        gates["gate4_saturationWithinCaps"] = g4
        gate_detail["gate4"] = {
            "bashoEnd": {"atPlus5Share": be_plus, "atMinus5Share": be_minus, "cap": 0.20},
            "intraBasho": {"atPlus5Share": ib_plus, "atMinus5Share": ib_minus, "cap": 0.30},
        }

        if pre_rows:
            pre_inc = pooled["pre"]["incidents"]["annualizedTotal"]
            post_inc = p["incidents"]["annualizedTotal"]
            cap = 1.25 * pre_inc + 2
            g5 = post_inc <= cap
            gates["gate5_incidentVolumeBounded"] = g5
            gate_detail["gate5"] = {"preAnnualized": pre_inc, "postAnnualized": post_inc, "cap": cap}

        disputes = p["requestsGenerated"]["tactic_dispute"]
        gates["gate6_tacticDisputesAlive"] = disputes > 0
        gate_detail["gate6"] = {"postTacticDisputes": disputes}

    summary = {
        "schemaVersion": 1,
        "generatedFrom": {"weeklyRows": counts},
        "perSeries": per_series,
        "pooled": pooled,
        "gates": gates,
        "gateDetail": gate_detail,
        "gateScope": "gates 1-4,6 evaluate pooled post only; gate 5 comparative post-vs-pre; null when post rows absent",
        "status": "ok",
    }
    out_path = os.path.join(out_dir, "momentum-equilibrium-summary.json")
    with open(out_path, "w") as f:
        json.dump(summary, f, indent=1, sort_keys=True)

    print("momentum-equilibrium summary written to %s" % out_path)
    print("series: %s" % ", ".join("%s(%d rows)" % (k, counts[k]) for k in sorted(counts)))
    for lbl in sorted(pooled):
        inc = pooled[lbl]["incidents"]
        print("%s: incidents annualized %.2f/yr (scandal %d + welfare %d), corrupt momentum samples %d, tactic disputes %d" % (
            lbl, inc["annualizedTotal"], inc["scandal"], inc["welfare"],
            pooled[lbl]["momentumCorruptSamples"], pooled[lbl]["requestsGenerated"]["tactic_dispute"]))
    if post_rows:
        print("gates: %s" % json.dumps(gates, sort_keys=True))
    else:
        print("gates: unevaluated — no post-label rows (baseline-only analysis)")
    sys.exit(0)


main()
