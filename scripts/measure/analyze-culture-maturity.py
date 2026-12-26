#!/usr/bin/env python3
"""
analyze-culture-maturity.py
===========================
T0 analyzer — validates the three culture-maturity artifacts per seed and
computes the pre-registered verdict-matrix metrics. Python-stdlib-only
(system Python 3.9.6); malformed input is a nonzero exit, texture failure is
data in the summary.

Usage: python3 scripts/measure/analyze-culture-maturity.py <outDir>
"""

import json
import math
import os
import sys

WEEKS_PER_YEAR = 52
MATURE_Y1, MATURE_Y2 = 4, 10
TRANSIENT_Y1, TRANSIENT_Y2 = 1, 3
SHORT_CENSOR_WEEKS = 26
REGIME_SHIFT_THRESHOLD = 0.4


def fail(msg):
    sys.stderr.write("MALFORMED: %s\n" % msg)
    sys.exit(2)


def probe_year(sim_week):
    return (sim_week - 1) // WEEKS_PER_YEAR + 1


def window_exposure(max_sim_week, y1, y2):
    """Exact exposure in years for window [y1,y2] given a seed watermark."""
    raw = (min(max_sim_week, y2 * WEEKS_PER_YEAR) - ((y1 - 1) * WEEKS_PER_YEAR)) / WEEKS_PER_YEAR
    return max(0.0, min(float(y2 - y1 + 1), raw))


def load_jsonl(path, required=True):
    """Every newline-terminated row must parse or the artifact is malformed.
    At most one unterminated trailing fragment (a kill mid-write) is
    discarded as signal truncation."""
    if not os.path.exists(path):
        if required:
            fail("missing artifact %s" % path)
        return []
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


def validate_weekly(rows, seed):
    if not rows:
        fail("seed %s: no weekly rows" % seed)
    prev_week = 0
    for r in rows:
        if r.get("schemaVersion") != 1 or r.get("kind") != "weekly":
            fail("seed %s: weekly row bad schema/kind" % seed)
        sw = r.get("simWeek")
        if not isinstance(sw, int):
            fail("seed %s: simWeek not int" % seed)
        if prev_week == 0 and sw != 1:
            fail("seed %s: first weekly row simWeek %r != 1" % (seed, sw))
        if prev_week != 0 and sw != prev_week + 1:
            fail("seed %s: non-contiguous simWeek %r after %r" % (seed, sw, prev_week))
        if r.get("probeDay") != sw * 7:
            fail("seed %s: probeDay %r != simWeek*7 at week %r" % (seed, r.get("probeDay"), sw))
        for key in ("compliance", "flow", "culture", "activeIntensity", "injuries", "activeHeyas"):
            if key not in r:
                fail("seed %s: weekly row missing %s" % (seed, key))
        heyas = r["activeHeyas"]
        comp = r["compliance"]
        comp_sum = sum(comp.get(k, 0) for k in ("compliant", "watch", "investigation", "sanctioned", "unknown"))
        if comp_sum != heyas:
            fail("seed %s week %d: compliance sum %d != activeHeyas %d" % (seed, sw, comp_sum, heyas))
        bias = r["culture"]["biasCounts"]
        bias_sum = sum(bias.get(k, 0) for k in ("grueling", "moderate", "scientific", "missing"))
        if bias_sum != heyas:
            fail("seed %s week %d: biasCounts sum %d != activeHeyas %d" % (seed, sw, bias_sum, heyas))
        inten = r["activeIntensity"]
        inten_sum = sum(inten.get(k, 0) for k in ("conservative", "balanced", "intensive", "punishing", "missing"))
        if inten_sum != heyas:
            fail("seed %s week %d: activeIntensity sum %d != activeHeyas %d" % (seed, sw, inten_sum, heyas))
        if r["culture"].get("inTransition", 0) > heyas:
            fail("seed %s week %d: inTransition > activeHeyas" % (seed, sw))
        prev_week = sw
    return rows[-1]["simWeek"]


def collapse_episodes(rows, watermark, seed):
    """Collapse in file order by episodeId. Returns (collapsed, trailing_count)."""
    trailing = 0
    opened_order = []
    state = {}  # episodeId -> {"opened": row, "terminal": row|None}
    for r in rows:
        if r.get("schemaVersion") != 1 or r.get("kind") != "sanction_episode":
            fail("seed %s: episode row bad schema/kind" % seed)
        if r.get("seed") != seed:
            fail("seed %s: episode row foreign seed %r" % (seed, r.get("seed")))
        for key in ("episodeId", "episodeEvent", "emissionSimWeek", "entry", "terminalState"):
            if key not in r:
                fail("seed %s: episode row missing %s" % (seed, key))
        if r["emissionSimWeek"] > watermark:
            trailing += 1
            continue
        eid = r["episodeId"]
        ev = r["episodeEvent"]
        if ev == "opened":
            if eid in state:
                fail("seed %s: duplicate opened row for %s" % (seed, eid))
            state[eid] = {"opened": r, "terminal": None}
            opened_order.append(eid)
        else:
            if eid not in state:
                fail("seed %s: terminal row %s without prior opened row for %s" % (seed, ev, eid))
            if state[eid]["terminal"] is not None:
                fail("seed %s: duplicate terminal rows for %s" % (seed, eid))
            opened = state[eid]["opened"]
            if r["entry"] != opened["entry"]:
                fail("seed %s: contradictory entry timestamps for %s" % (seed, eid))
            if r["episodeEvent"] != r["terminalState"]:
                fail("seed %s: episodeEvent %r != terminalState %r for %s" % (seed, r["episodeEvent"], r["terminalState"], eid))
            state[eid]["terminal"] = r
    collapsed = []
    for eid in opened_order:
        st = state[eid]
        term = st["terminal"]
        if term is not None:
            collapsed.append(term)
        else:
            collapsed.append(st["opened"])
    return collapsed, trailing, len(opened_order)


def percentile_nearest(vals, q):
    if not vals:
        return 0.0
    s = sorted(vals)
    return s[math.floor((len(s) - 1) * q)]


def main():
    out_dir = sys.argv[1] if len(sys.argv) > 1 else "scratch/measure/w65"
    weekly_files = sorted(
        f for f in os.listdir(out_dir)
        if f.startswith("culture-maturity-") and f.endswith(".jsonl")
        and not f.startswith("culture-maturity-episodes-") and not f.startswith("culture-maturity-transitions-")
    )
    if not weekly_files:
        fail("no weekly artifacts in %s" % out_dir)

    seeds = {}
    for wf in weekly_files:
        seed = wf[len("culture-maturity-"):-len(".jsonl")]
        weekly = load_jsonl(os.path.join(out_dir, wf))
        watermark = validate_weekly(weekly, seed)
        ep_rows = load_jsonl(os.path.join(out_dir, "culture-maturity-episodes-%s.jsonl" % seed))
        tr_rows = load_jsonl(os.path.join(out_dir, "culture-maturity-transitions-%s.jsonl" % seed))
        collapsed, ep_trailing, opened_count = collapse_episodes(ep_rows, watermark, seed)
        tr_valid = [r for r in tr_rows if r.get("detectedWeek", 10**9) <= watermark]
        tr_trailing = len(tr_rows) - len(tr_valid)
        for r in tr_rows:
            if r.get("schemaVersion") != 1 or r.get("kind") != "transition_start":
                fail("seed %s: transition row bad schema/kind" % seed)
        seeds[seed] = {
            "weekly": weekly,
            "watermark": watermark,
            "episodes": collapsed,
            "ep_trailing": ep_trailing,
            "opened_count": opened_count,
            "transitions": tr_valid,
            "tr_trailing": tr_trailing,
        }

    # ── cross-checks: diag flow vs episode evidence, per seed ──
    for seed, d in seeds.items():
        wm = d["watermark"]
        flow_entries = sum(r["flow"]["entries"] for r in d["weekly"] if r["simWeek"] <= wm)
        flow_exits = sum(r["flow"]["exits"] for r in d["weekly"] if r["simWeek"] <= wm)
        distinct_opened = len(d["episodes"])
        exited = sum(1 for ep in d["episodes"] if ep["terminalState"] == "exited")
        if flow_entries != distinct_opened:
            fail("seed %s: flow.entries %d != distinct episodes %d" % (seed, flow_entries, distinct_opened))
        if flow_exits != exited:
            fail("seed %s: flow.exits %d != exited episodes %d" % (seed, flow_exits, exited))

    # ── window metrics ──
    def in_window(row_week, y1, y2):
        py = probe_year(row_week)
        return y1 <= py <= y2

    def window_metrics(y1, y2):
        per_seed = {}
        pooled_entries = 0
        pooled_exits = 0
        pooled_exposure = 0.0
        state_sum = {"watch": 0, "investigation": 0, "sanctioned": 0, "compliant": 0}
        heya_sum = 0
        in_transition_sum = 0
        transitions_in_window = []
        entries_in_window = []
        exits_in_window = []
        drift_samples = []
        intensity_counts = {"conservative": 0, "balanced": 0, "intensive": 0, "punishing": 0, "missing": 0}
        injury_sum = 0
        rikishi_rows = 0

        for seed, d in seeds.items():
            wm = d["watermark"]
            exposure = window_exposure(wm, y1, y2)
            pooled_exposure += exposure
            entries = [ep for ep in d["episodes"] if in_window(ep["entry"]["simWeek"], y1, y2)]
            exits = [ep for ep in d["episodes"]
                     if ep["terminalState"] == "exited" and ep.get("exit") and in_window(ep["exit"]["simWeek"], y1, y2)]
            entries_in_window.extend(entries)
            exits_in_window.extend(exits)
            pooled_entries += len(entries)
            pooled_exits += len(exits)
            rows = [r for r in d["weekly"] if in_window(r["simWeek"], y1, y2)]
            seed_state = {"watch": 0, "investigation": 0, "sanctioned": 0, "compliant": 0}
            seed_heyas = 0
            seed_trans = 0
            for r in rows:
                h = r["activeHeyas"]
                seed_heyas += h
                heya_sum += h
                seed_trans += r["culture"]["inTransition"]
                in_transition_sum += r["culture"]["inTransition"]
                for k in seed_state:
                    seed_state[k] += r["compliance"].get(k, 0)
                    state_sum[k] += r["compliance"].get(k, 0)
                drift_samples.append(r["culture"]["driftMean"])
                for k2 in intensity_counts:
                    intensity_counts[k2] += r["activeIntensity"].get(k2, 0)
                inj = r["injuries"]
                injury_sum += inj.get("minor", 0) + inj.get("moderate", 0) + inj.get("serious", 0)
                rikishi_rows += r["activeRikishi"]
            trs = [t for t in d["transitions"] if in_window(t["detectedWeek"], y1, y2)]
            transitions_in_window.extend(trs)
            per_seed[seed] = {
                "exposure": exposure,
                "entries": len(entries),
                "exits": len(exits),
                "entriesPerYear": (len(entries) / exposure) if exposure > 0 else 0.0,
                "exitsPerYear": (len(exits) / exposure) if exposure > 0 else 0.0,
                "watchShare": (seed_state["watch"] / seed_heyas) if seed_heyas else 0.0,
                "investigationShare": (seed_state["investigation"] / seed_heyas) if seed_heyas else 0.0,
                "sanctionedShare": (seed_state["sanctioned"] / seed_heyas) if seed_heyas else 0.0,
                "inTransitionShare": (seed_trans / seed_heyas) if seed_heyas else 0.0,
                "transitionStarts": len(trs),
                "weeklyRows": len(rows),
            }
        rates = [v["entriesPerYear"] for v in per_seed.values()]
        return {
            "perSeed": per_seed,
            "pooledEntriesPerYear": (pooled_entries / pooled_exposure) if pooled_exposure > 0 else 0.0,
            "pooledExitsPerYear": (pooled_exits / pooled_exposure) if pooled_exposure > 0 else 0.0,
            "meanSeedEntriesPerYear": (sum(rates) / len(rates)) if rates else 0.0,
            "pooledExposure": pooled_exposure,
            "watchShare": (state_sum["watch"] / heya_sum) if heya_sum else 0.0,
            "investigationShare": (state_sum["investigation"] / heya_sum) if heya_sum else 0.0,
            "sanctionedShare": (state_sum["sanctioned"] / heya_sum) if heya_sum else 0.0,
            "inTransitionShare": (in_transition_sum / heya_sum) if heya_sum else 0.0,
            "transitionStarts": len(transitions_in_window),
            "transitionStartsByOrigin": {
                o: sum(1 for t in transitions_in_window if t.get("origin") == o)
                for o in ("succession", "emergence", "ambiguous")
            },
            "entriesRows": entries_in_window,
            "exitsRows": exits_in_window,
            "driftMeanSeriesP50": percentile_nearest(drift_samples, 0.5),
            "activeIntensityCounts": intensity_counts,
            "meanInjuredPerWeek": (injury_sum / len(rows) / max(1, len(seeds))) if rows else 0.0,
            "meanActiveRikishi": (rikishi_rows / len(rows) / max(1, len(seeds))) if rows else 0.0,
        }

    # episodes: completion with exact censoring rules
    all_eps = []
    for seed, d in seeds.items():
        for ep in d["episodes"]:
            all_eps.append((seed, ep, d["watermark"]))

    total = len(all_eps)
    exited_eps = [ep for _, ep, _ in all_eps if ep["terminalState"] == "exited"]
    removed = [ep for _, ep, _ in all_eps if ep["terminalState"] == "stable_removed"]
    open_rows = [(seed, ep, wm) for seed, ep, wm in all_eps if ep["terminalState"] in ("open", "open_at_end")]

    censored_open_short = 0
    long_open = 0
    adj_denominator = total
    for seed, ep, wm in open_rows:
        if ep["terminalState"] == "open_at_end":
            censor_dur = ep["emissionSimWeek"] - ep["entry"]["simWeek"]
        else:
            censor_dur = wm - ep["entry"]["simWeek"]
        if censor_dur <= SHORT_CENSOR_WEEKS:
            censored_open_short += 1
            adj_denominator -= 1
        else:
            long_open += 1

    raw_share = (len(exited_eps) / total) if total else 0.0
    adj_share = (len(exited_eps) / adj_denominator) if adj_denominator > 0 else None

    durations_days = [ep["durationDays"] for ep in exited_eps if ep.get("durationDays") is not None]
    durations_weeks = [ep["durationWeeks"] for ep in exited_eps if ep.get("durationWeeks") is not None]

    # entry cross-tabs
    def is_negligence_involved(ep):
        return (ep.get("negligenceCount") or 0) > 0

    entries_all = [ep for _, ep, _ in all_eps]
    negligence_entries = [ep for ep in entries_all if is_negligence_involved(ep)]
    pure_negligence = [ep for ep in negligence_entries if str(ep.get("entryCause", "")).startswith("negligence") and "+" not in str(ep.get("entryCause", ""))]
    effective_grueling_negligence = [ep for ep in negligence_entries if ep.get("effectiveIntensityBiasAtEntry") == "grueling"]
    caretaker_or_newtrad = []
    known_caretaker_tenure = []
    for ep in negligence_entries:
        caretaker = ep.get("oyakataIsCaretakerAtEntry")
        tenure = ep.get("yearsInChargeAtEntry")
        archetype = ep.get("oyakataArchetypeAtEntry")
        if caretaker is None and tenure is None and archetype is None:
            continue
        known_caretaker_tenure.append(ep)
        if caretaker is True or (archetype == "traditionalist" and tenure is not None and tenure <= 4):
            caretaker_or_newtrad.append(ep)

    mature = window_metrics(MATURE_Y1, MATURE_Y2)
    transient = window_metrics(TRANSIENT_Y1, TRANSIENT_Y2)

    # insufficient horizon: no mature exposure at all
    if mature["pooledExposure"] <= 0:
        summary = {
            "schemaVersion": 1,
            "status": "insufficient_horizon",
            "rowCounts": {s: len(d["weekly"]) for s, d in seeds.items()},
        }
        out_path = os.path.join(out_dir, "culture-maturity-summary.json")
        with open(out_path, "w") as f:
            json.dump(summary, f, indent=2, sort_keys=True)
        print(json.dumps(summary, indent=2, sort_keys=True))
        sys.exit(0)

    # ── verdict-matrix gates ──
    seed_rates = [v["entriesPerYear"] for v in mature["perSeed"].values()]
    mean_entries = mature["meanSeedEntriesPerYear"]
    pooled_entries_rate = mature["pooledEntriesPerYear"]
    entries_high = sum(1 for r in seed_rates if r > 3.0) >= 2 or pooled_entries_rate > 3.0
    negligence_share = (len(negligence_entries) / len(entries_all)) if entries_all else 0.0
    effective_grueling_share = (len(effective_grueling_negligence) / len(negligence_entries)) if negligence_entries else 0.0
    caretaker_newtrad_ratio = (len(caretaker_or_newtrad) / len(known_caretaker_tenure)) if known_caretaker_tenure else 0.0
    tr_mature = mature["transitionStarts"]
    tr_origin = mature["transitionStartsByOrigin"]
    emergence_share = (tr_origin["emergence"] / tr_mature) if tr_mature else 0.0
    succession_share = (tr_origin["succession"] / tr_mature) if tr_mature else 0.0

    gates = {
        "entries": {
            "meanSeedEntriesPerYear": mean_entries,
            "pooledEntriesPerYear": pooled_entries_rate,
            "close_inBand": 1.0 <= mean_entries <= 3.0,
            "openTuning_high": entries_high,
            "humanJudgment_low": mean_entries < 1.0,
        },
        "everExit": {
            "rawEverExitShare": raw_share,
            "censoredAwareEverExitShare": adj_share,
            "censoredOpenShort": censored_open_short,
            "longOpenEpisodes": long_open,
            "close_complete": (adj_share is not None and adj_share >= 0.8 and long_open == 0),
            "humanJudgment_incomplete": (adj_share is not None and adj_share < 0.8) or adj_share is None,
        },
        "watchPrevalence": {
            "matureShare": mature["watchShare"],
            "close_low": mature["watchShare"] < 0.4,
            "humanJudgment_high": mature["watchShare"] >= 0.4,
        },
        "transitionChurn": {
            "matureShare": mature["inTransitionShare"],
            "starts": tr_mature,
            "emergenceShare": emergence_share,
            "successionShare": succession_share,
            "close_calm": mature["inTransitionShare"] <= 0.2 or tr_origin["emergence"] == 0,
            "openTuning_churn": (tr_mature >= 12 and emergence_share > 0.25 and mature["inTransitionShare"] > 0.2),
            "humanJudgment_sparse": tr_mature < 12,
        },
        "emergenceEvidence": {
            "driftMeanP50mature": mature["driftMeanSeriesP50"],
        },
        "negligenceConcentration": {
            "negligenceInvolvedEntries": len(negligence_entries),
            "negligenceShareOfEntries": negligence_share,
            "effectiveGruelingShareOfNegligence": effective_grueling_share,
            "pureNegligenceEntries": len(pure_negligence),
            "concentrated": (len(negligence_entries) >= 10 and negligence_share >= 0.5 and effective_grueling_share >= 0.6),
            "broadCrossCulture": (entries_high and len(negligence_entries) >= 10 and (negligence_share < 0.5 or effective_grueling_share < 0.6)),
            "insufficientEvidence": len(negligence_entries) < 10,
        },
        "successionArtifact": {
            "caretakerOrNewTraditionalistRatio": caretaker_newtrad_ratio,
            "knownRows": len(known_caretaker_tenure),
            "artifact": (len(known_caretaker_tenure) >= 10 and caretaker_newtrad_ratio >= 0.6),
        },
        "successionDominatedChurn": {
            "dominated": (tr_mature >= 12 and succession_share > 0.5 and emergence_share <= 0.25),
        },
    }

    # entries split cross-tab (mature window entries)
    cross_tab = {}
    for ep in mature["entriesRows"]:
        key = "%s|%s|%s|%s|%s|%s" % (
            ep.get("entryCause"),
            ep.get("effectiveIntensityBiasAtEntry"),
            ep.get("practiceIntensityAtEntry"),
            ep.get("oyakataArchetypeAtEntry") if ep.get("oyakataArchetypeAtEntry") is not None else "unknown",
            "caretaker" if ep.get("oyakataIsCaretakerAtEntry") is True else (
                "not_caretaker" if ep.get("oyakataIsCaretakerAtEntry") is False else "unknown"),
            "tenure<=4" if (ep.get("yearsInChargeAtEntry") is not None and ep["yearsInChargeAtEntry"] <= 4) else (
                "tenure>4" if ep.get("yearsInChargeAtEntry") is not None else "unknown"),
        )
        cross_tab[key] = cross_tab.get(key, 0) + 1

    summary = {
        "schemaVersion": 1,
        "status": "ok",
        "rowCounts": {
            "weekly": {s: len(d["weekly"]) for s, d in seeds.items()},
            "episodes": {s: len(d["episodes"]) for s, d in seeds.items()},
            "transitions": {s: len(d["transitions"]) for s, d in seeds.items()},
            "trailingEpisodeRowsIgnored": {s: d["ep_trailing"] for s, d in seeds.items()},
            "trailingTransitionRowsIgnored": {s: d["tr_trailing"] for s, d in seeds.items()},
        },
        "seeds": sorted(seeds.keys()),
        "windows": {
            "transient": {k: v for k, v in transient.items() if k not in ("entriesRows", "exitsRows")},
            "mature": {k: v for k, v in mature.items() if k not in ("entriesRows", "exitsRows")},
        },
        "metrics": {
            "episodes": {
                "total": total,
                "exited": len(exited_eps),
                "stableRemoved": len(removed),
                "openOrOpenAtEnd": len(open_rows),
                "durationDays": {
                    "n": len(durations_days),
                    "p10": percentile_nearest(durations_days, 0.1),
                    "p50": percentile_nearest(durations_days, 0.5),
                    "p90": percentile_nearest(durations_days, 0.9),
                    "max": max(durations_days) if durations_days else 0,
                },
                "durationWeeks": {
                    "n": len(durations_weeks),
                    "p10": percentile_nearest(durations_weeks, 0.1),
                    "p50": percentile_nearest(durations_weeks, 0.5),
                    "p90": percentile_nearest(durations_weeks, 0.9),
                    "max": max(durations_weeks) if durations_weeks else 0,
                },
                "entryCrossTab": cross_tab,
            },
        },
        "gates": gates,
    }
    out_path = os.path.join(out_dir, "culture-maturity-summary.json")
    with open(out_path, "w") as f:
        json.dump(summary, f, indent=2, sort_keys=True)
    print(json.dumps({k: summary[k] for k in ("schemaVersion", "status", "gates")}, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
