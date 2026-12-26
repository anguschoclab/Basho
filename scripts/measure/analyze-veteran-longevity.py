#!/usr/bin/env python3
"""
analyze-veteran-longevity.py
============================
D26 analyzer — validates the veteran-longevity texture/outcome artifacts and
computes the baseline go/no-go decomposition plus the post-H1 acceptance
metrics. Python-stdlib-only (system Python 3.9.6); malformed input is a
nonzero exit, texture failure is data in the summary.

Usage: python3 scripts/measure/analyze-veteran-longevity.py <outDir>
"""

import json
import math
import os
import sys

WEEKS_PER_YEAR = 52
WINDOW_Y1, WINDOW_Y2 = 15, 20
# elapsedYear = floor((simWeek - 1) / 52) + 1 → window simWeeks 729..1040
WINDOW_START_WEEK = (WINDOW_Y1 - 1) * WEEKS_PER_YEAR + 1  # 729
WINDOW_END_WEEK = WINDOW_Y2 * WEEKS_PER_YEAR              # 1040

AGE_BANDS = ("u25", "25_28", "29_32", "33_36", "37_39", "40_plus")
SALARIED = ("makuuchi", "juryo")


def fail(msg):
    sys.stderr.write("MALFORMED: %s\n" % msg)
    sys.exit(2)


def load_jsonl(path, required=True):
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


def median(vals):
    if not vals:
        return 0.0
    s = sorted(vals)
    return s[math.floor((len(s) - 1) * 0.5)]


def exposure_years(max_sim_week):
    raw = (min(max_sim_week, WINDOW_END_WEEK) - (WINDOW_START_WEEK - 1)) / WEEKS_PER_YEAR
    return max(0.0, min(float(WINDOW_Y2 - WINDOW_Y1 + 1), raw))


def validate_texture(rows, key):
    # Zero texture rows is NOT malformed: texture emits only at basho ends
    # (~every 8-9 weeks), so a probe killed before its first basho end leaves
    # a valid-but-empty artifact. Zero rows → zero window exposure → the run
    # reports insufficient_horizon downstream rather than failing validation.
    if not rows:
        return 0
    prev_week = 0
    ordinals = []
    identities = set()
    for r in rows:
        if r.get("schemaVersion") != 1 or r.get("kind") != "basho_end":
            fail("%s: texture row bad schema/kind" % key)
        sw = r.get("simWeek")
        if not isinstance(sw, int):
            fail("%s: simWeek not int" % key)
        if sw <= prev_week:
            fail("%s: non-increasing simWeek %r after %r" % (key, sw, prev_week))
        prev_week = sw
        bo = r.get("bashoOrdinal")
        ordinals.append(bo)
        ident = (r.get("bashoYear"), r.get("bashoName"))
        if ident in identities:
            fail("%s: duplicate basho identity %r" % (key, ident))
        identities.add(ident)
        a = r.get("active")
        if not isinstance(a, dict):
            fail("%s: missing active object" % key)
        if a.get("total") != a.get("ephemeralMaezumo") + a.get("careerActive"):
            fail("%s week %d: total != ephemeral + careerActive" % (key, sw))
        if a.get("careerActive") != a.get("salaried") + a.get("unsalaried"):
            fail("%s week %d: careerActive != salaried + unsalaried" % (key, sw))
        bands = a.get("salariedAgeBands", {})
        if sum(bands.get(b, 0) for b in AGE_BANDS) != a.get("salaried"):
            fail("%s week %d: salaried age bands do not sum to salaried" % (key, sw))
        seen_stat = set()
        for s in r.get("statAgeSamples", []):
            k = (s.get("age"), s.get("salary"))
            if k in seen_stat:
                fail("%s week %d: duplicate (age,salary) stat row %r" % (key, sw, k))
            seen_stat.add(k)
            if not s.get("n", 0) > 0:
                fail("%s week %d: stat row with non-positive n" % (key, sw))
        seen_wr = set()
        for wr in r.get("winRateByAgeDivision", []):
            k = (wr.get("age"), wr.get("division"))
            if k in seen_wr:
                fail("%s week %d: duplicate (age,division) win-rate row %r" % (key, sw, k))
            seen_wr.add(k)
            if not (wr.get("wins", 0) + wr.get("losses", 0)) > 0:
                fail("%s week %d: win-rate row without bouts" % (key, sw))
    if ordinals != list(range(1, len(ordinals) + 1)):
        fail("%s: bashoOrdinal sequence not exactly 1..n without gaps" % key)
    return rows[-1]["simWeek"]


def validate_outcomes(rows, key):
    prev_day = 0
    seen_retirements = set()
    for r in rows:
        if r.get("schemaVersion") != 1:
            fail("%s: outcome row bad schemaVersion" % key)
        kind = r.get("kind")
        if kind not in ("retirement_outcome", "salaried_demotion_outcome"):
            fail("%s: outcome row bad kind %r" % (key, kind))
        for k in ("rikishiId", "detectedProbeDay", "detectedSimWeek", "detectedElapsedYear", "age"):
            if k not in r:
                fail("%s: outcome row missing %s" % (key, k))
        d = r["detectedProbeDay"]
        if d < prev_day:
            fail("%s: nondecreasing detectedProbeDay violated at %r" % (key, d))
        prev_day = d
        if kind == "retirement_outcome":
            rid = r["rikishiId"]
            if rid in seen_retirements:
                fail("%s: duplicate retirement row for %s" % (key, rid))
            seen_retirements.add(rid)
            if not isinstance(r.get("reason"), str):
                fail("%s: retirement row missing string reason for %s" % (key, rid))


def in_window_week(sim_week):
    return WINDOW_START_WEEK <= sim_week <= WINDOW_END_WEEK


def in_window_year(elapsed_year):
    return WINDOW_Y1 <= elapsed_year <= WINDOW_Y2


def main():
    out_dir = sys.argv[1] if len(sys.argv) > 1 else "scratch/measure/d26"

    # discover seed/label pairs from texture filenames
    texture_files = sorted(
        f for f in os.listdir(out_dir)
        if f.startswith("veteran-longevity-") and f.endswith(".jsonl")
        and not f.startswith("veteran-longevity-outcomes-")
    )
    if not texture_files:
        fail("no texture artifacts in %s" % out_dir)

    series = {}  # (seed, label) -> data
    for tf in texture_files:
        stem = tf[len("veteran-longevity-"):-len(".jsonl")]
        # label is the final dash segment; seeds may themselves contain dashes
        seed, label = stem.rsplit("-", 1)
        key = (seed, label)
        texture = load_jsonl(os.path.join(out_dir, tf))
        watermark = validate_texture(texture, "%s/%s" % key)
        outcomes_path = os.path.join(out_dir, "veteran-longevity-outcomes-%s-%s.jsonl" % (seed, label))
        outcomes = load_jsonl(outcomes_path)
        validate_outcomes(outcomes, "%s/%s outcomes" % key)
        in_wm = [o for o in outcomes if o["detectedSimWeek"] <= watermark]
        trailing = len(outcomes) - len(in_wm)
        series[key] = {
            "texture": texture,
            "watermark": watermark,
            "outcomes": in_wm,
            "outcomesTrailing": trailing,
        }

    # ── per-series window metrics ──
    def series_metrics(d):
        rows = [r for r in d["texture"] if in_window_year(r["elapsedYear"])]
        salaried_samples = sum(r["active"]["salaried"] for r in rows)
        band_sum = {b: sum(r["active"]["salariedAgeBands"].get(b, 0) for r in rows) for b in AGE_BANDS}
        career_sum = sum(r["active"]["careerActive"] for r in rows)
        unsal30_sum = sum(r["active"]["unsalaried30Plus"] for r in rows)
        raw_total_rows = [r["active"]["total"] for r in rows]
        career_rows = [r["active"]["careerActive"] for r in rows]
        vet37_ids = set()
        for r in rows:
            for rid in r["active"].get("salaried37PlusRikishiIds", []):
                vet37_ids.add(rid)
        age45_violations = sum(1 for r in rows if r["active"]["activeAge45"] != 0)
        over45_violations = sum(1 for r in rows if r["active"]["activeOver45"] != 0)
        exposure = exposure_years(d["watermark"])

        outcomes = [o for o in d["outcomes"] if in_window_year(o["detectedElapsedYear"])]
        retirements = [o for o in outcomes if o["kind"] == "retirement_outcome"]
        demotions = [o for o in outcomes if o["kind"] == "salaried_demotion_outcome"]
        sekitori_retirees = [o for o in retirements if o.get("careerPeakDivision") in SALARIED]
        r33 = sum(1 for o in sekitori_retirees if o["age"] >= 33)
        r38 = sum(1 for o in sekitori_retirees if o["age"] >= 38)
        cohort = [o for o in demotions if 29 <= o["age"] <= 36]
        cohort_wr = [o for o in cohort if o.get("priorBashoWinRate", -1) >= 0]

        mean_raw = (sum(raw_total_rows) / len(raw_total_rows)) if raw_total_rows else 0.0
        mean_career = (sum(career_rows) / len(career_rows)) if career_rows else 0.0
        return {
            "bashoEndRows": len(rows),
            "exposureYears": exposure,
            "salariedSamples": salaried_samples,
            "band33_36Share": (band_sum["33_36"] / salaried_samples) if salaried_samples else 0.0,
            "band37PlusShare": ((band_sum["37_39"] + band_sum["40_plus"]) / salaried_samples) if salaried_samples else 0.0,
            "salaried37PlusDistinctIds": sorted(vet37_ids),
            "unsalaried30PlusShare": (unsal30_sum / career_sum) if career_sum else 0.0,
            "retirementsInWindow": len(retirements),
            "sekitoriPeakRetirements": len(sekitori_retirees),
            "age33PlusRetirementShare": (r33 / len(sekitori_retirees)) if sekitori_retirees else 0.0,
            "age38PlusRetirementShare": (r38 / len(sekitori_retirees)) if sekitori_retirees else 0.0,
            "meanRawActiveInWindow": mean_raw,
            "meanCareerActiveInWindow": mean_career,
            "rawComparableAttritionRate": (len(retirements) / (mean_raw * exposure)) if mean_raw * exposure > 0 else 0.0,
            "careerActiveAttritionRate": (len(retirements) / (mean_career * exposure)) if mean_career * exposure > 0 else 0.0,
            "activeAge45Violations": age45_violations,
            "activeOver45Violations": over45_violations,
            "demotionCohort": cohort,
            "demotionCohortWithWinRate": cohort_wr,
        }

    per_series = {}
    for key, d in series.items():
        per_series["%s/%s" % key] = series_metrics(d)

    # ── pooled metrics per label ──
    def pooled(label_filter):
        texture_rows = []
        outcomes = []
        exposures = []
        weighted_raw = []
        weighted_career = []
        retirements_total = 0
        vet37_ids = set()
        salaried_samples = 0
        band33 = 0
        band37 = 0
        career_sum = 0
        unsal30_sum = 0
        age45_viol = 0
        over45_viol = 0
        sekitori_retirees = []
        cohort = []
        for (seed, label), d in series.items():
            if label != label_filter:
                continue
            m = series_metrics(d)
            exposures.append(m["exposureYears"])
            weighted_raw.append(m["meanRawActiveInWindow"] * m["exposureYears"])
            weighted_career.append(m["meanCareerActiveInWindow"] * m["exposureYears"])
            rows = [r for r in d["texture"] if in_window_year(r["elapsedYear"])]
            texture_rows.extend(rows)
            for r in rows:
                salaried_samples += r["active"]["salaried"]
                band33 += r["active"]["salariedAgeBands"].get("33_36", 0)
                band37 += r["active"]["salariedAgeBands"].get("37_39", 0) + r["active"]["salariedAgeBands"].get("40_plus", 0)
                career_sum += r["active"]["careerActive"]
                unsal30_sum += r["active"]["unsalaried30Plus"]
                age45_viol += 1 if r["active"]["activeAge45"] != 0 else 0
                over45_viol += 1 if r["active"]["activeOver45"] != 0 else 0
                for rid in r["active"].get("salaried37PlusRikishiIds", []):
                    vet37_ids.add(rid)
            outs = [o for o in d["outcomes"] if in_window_year(o["detectedElapsedYear"])]
            outcomes.extend(outs)
            rets = [o for o in outs if o["kind"] == "retirement_outcome"]
            retirements_total += len(rets)
            sekitori_retirees.extend([o for o in rets if o.get("careerPeakDivision") in SALARIED])
            cohort.extend([o for o in outs if o["kind"] == "salaried_demotion_outcome" and 29 <= o["age"] <= 36])

        cohort_wr = [o for o in cohort if o.get("priorBashoWinRate", -1) >= 0]
        no_bout = len(cohort) - len(cohort_wr)
        r33 = sum(1 for o in sekitori_retirees if o["age"] >= 33)
        r38 = sum(1 for o in sekitori_retirees if o["age"] >= 38)
        denom_raw = sum(weighted_raw)
        denom_career = sum(weighted_career)
        return {
            "exposureYearsTotal": sum(exposures),
            "salaried33_36Share": (band33 / salaried_samples) if salaried_samples else 0.0,
            "salaried37PlusShare": (band37 / salaried_samples) if salaried_samples else 0.0,
            "salaried37PlusDistinctCount": len(vet37_ids),
            "unsalaried30PlusShare": (unsal30_sum / career_sum) if career_sum else 0.0,
            "retirementsInWindow": retirements_total,
            "sekitoriPeakRetirements": len(sekitori_retirees),
            "age33PlusRetirementShare": (r33 / len(sekitori_retirees)) if sekitori_retirees else 0.0,
            "age38PlusRetirementShare": (r38 / len(sekitori_retirees)) if sekitori_retirees else 0.0,
            "rawComparableAttritionRate": (retirements_total / denom_raw) if denom_raw > 0 else 0.0,
            "careerActiveAttritionRate": (retirements_total / denom_career) if denom_career > 0 else 0.0,
            "activeAge45Violations": age45_viol,
            "activeOver45Violations": over45_viol,
            "demotionCohortN": len(cohort),
            "demotionWinRateN": len(cohort_wr),
            "noBoutDemotions": no_bout,
            "medianPowerEffectiveCeiling": median([o["powerEffectiveCeiling"] for o in cohort]),
            "medianSpeedEffectiveCeiling": median([o["speedEffectiveCeiling"] for o in cohort]),
            "medianPriorBashoWinRate": median([o["priorBashoWinRate"] for o in cohort_wr]),
        }

    # insufficient horizon: no window exposure in any series
    any_exposure = any(series_metrics(d)["exposureYears"] > 0 for d in series.values())
    if not any_exposure:
        summary = {
            "schemaVersion": 1,
            "status": "insufficient_horizon",
            "rowCounts": {"%s/%s" % k: len(d["texture"]) for k, d in series.items()},
        }
        with open(os.path.join(out_dir, "veteran-longevity-summary.json"), "w") as f:
            json.dump(summary, f, indent=2, sort_keys=True)
        print(json.dumps(summary, indent=2, sort_keys=True))
        sys.exit(0)

    pre = pooled("pre")
    post = pooled("post")

    # ── post-H1 acceptance gates (evaluated on the post label when present,
    #    pre otherwise — the audit narrates which) ──
    gate_source = post if post["exposureYearsTotal"] > 0 else pre
    gates = {
        "salaried33_36_inBand": 0.08 <= gate_source["salaried33_36Share"] <= 0.18,
        "salaried37Plus_inBand": 0.005 <= gate_source["salaried37PlusShare"] <= 0.05,
        "salaried37PlusDistinctGte3": gate_source["salaried37PlusDistinctCount"] >= 3,
        "age33PlusRetirementShare_inBand": 0.20 <= gate_source["age33PlusRetirementShare"] <= 0.45,
        "age38PlusRetirementShare_inBand": 0.02 <= gate_source["age38PlusRetirementShare"] <= 0.12,
        "unsalaried30Plus_inBand": 0.02 <= gate_source["unsalaried30PlusShare"] <= 0.08,
        "attritionRawComparable_inBand": 0.115 <= gate_source["rawComparableAttritionRate"] <= 0.185,
        "age45_exactlyZero": gate_source["activeAge45Violations"] == 0 and gate_source["activeOver45Violations"] == 0,
    }

    baseline_go_no_go = {
        "premiseAlreadyFalse": pre["salaried33_36Share"] >= 0.08,
        "performanceIndependentDemotionEvidence": (
            pre["medianPowerEffectiveCeiling"] >= 55
            and pre["medianSpeedEffectiveCeiling"] >= 55
            and pre["medianPriorBashoWinRate"] >= 0.48
        ) if pre["demotionCohortN"] > 0 else False,
        "insufficientDemotionEvidence": pre["demotionCohortN"] < 20 or pre["demotionWinRateN"] < 10,
        "curveBindingEvidence": (
            pre["medianPowerEffectiveCeiling"] < 55 or pre["medianSpeedEffectiveCeiling"] < 55
        ) if pre["demotionCohortN"] > 0 else False,
        "demotionCohortN": pre["demotionCohortN"],
        "demotionWinRateN": pre["demotionWinRateN"],
        "noBoutDemotions": pre["noBoutDemotions"],
        "medianPowerEffectiveCeiling": pre["medianPowerEffectiveCeiling"],
        "medianSpeedEffectiveCeiling": pre["medianSpeedEffectiveCeiling"],
        "medianPriorBashoWinRate": pre["medianPriorBashoWinRate"],
    }

    summary = {
        "schemaVersion": 1,
        "status": "ok",
        "generatedFrom": {
            "textureRows": {"%s/%s" % k: len(d["texture"]) for k, d in series.items()},
            "outcomeRows": {"%s/%s" % k: len(d["outcomes"]) for k, d in series.items()},
            "outcomeRowsTrailingBeyondWatermark": {"%s/%s" % k: d["outcomesTrailing"] for k, d in series.items()},
        },
        "perSeries": {
            k: {kk: vv for kk, vv in v.items() if kk not in ("demotionCohort", "demotionCohortWithWinRate")}
            for k, v in per_series.items()
        },
        "pooled": {"pre": pre, "post": post},
        "gates": gates,
        "gateSource": "post" if post["exposureYearsTotal"] > 0 else "pre",
        "baselineGoNoGo": baseline_go_no_go,
    }
    with open(os.path.join(out_dir, "veteran-longevity-summary.json"), "w") as f:
        json.dump(summary, f, indent=2, sort_keys=True)
    print(json.dumps({
        "schemaVersion": 1,
        "status": "ok",
        "gates": gates,
        "baselineGoNoGo": baseline_go_no_go,
    }, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
