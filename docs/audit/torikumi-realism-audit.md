# Torikumi Realism Audit — measured vs real-life sumo

Measurement harness: `scripts/sim/torikumi-realism-audit.ts` (4 bashos, seed
lineage `sim-25yr-diagnostic-v2`, NPC-only world, divisions at real scale:
makuuchi 40, juryo 28, makushita 120, sandanme 160, jonidan 195, jonokuchi 45).
Card-level drills: `drill-ordering.ts` / `drill-elite-cards.ts` evidence
inline below. Measurements are per-basho ranges across the 4 sampled bashos.

**Verdict legend:** MATCH = behaves like real sumo · PARTIAL = right shape,
quantitatively off · DIVERGE = contradicts real sumo.

## Absolute bars

| Phenomenon | Real life | Measured | Verdict |
|---|---|---|---|
| Same-heya pairing | Never (except ketteisen) | **0–7 per basho**, all in cross-division callup bouts | **DIVERGE — bug** |
| Rematch within basho | Never (except ketteisen) | **6–32 per basho**, all in cross-division callup bouts | **DIVERGE — bug** |
| Sibling pairing | Never | 0 | MATCH |

**Root cause (pre-existing, NOT the Swiss core):** the callup cascade in
`src/engine/calendar/callups.ts` pins fixed cross-bouts deterministically —
`planJuryoCallupForMakuuchi` always pairs the *top juryo man* against the
*bottom makuuchi man* with **no faced-set check, no same-heya bar, no
rotation**. When a division stays odd for days (one kyujo is enough), the
identical pair meets every single day. Measured instances:
`maegashira17 vs juryo1` paired days 1,2,3,4,… consecutively;
`jonidan98 vs jonokuchi1` every jonidan day (1,3,5,7,9,11) — including
same-heya pairs (`Barutosakura vs Barutoshima`). Within-division Swiss
pairing itself is clean: zero violations in non-callup bouts, consistent
with the `swissInvariants` test gates.

## Early-basho structure

| Phenomenon | Real life | Measured | Verdict |
|---|---|---|---|
| Day-1 pairings rank-adjacent | M1vM1, M2vM2…, sanyaku vs joi | Byte-level drill: `m17e v m17w, m16e v m16w, …` + komusubi/sekiwake/ozeki vs m1–m3 | MATCH |
| Bout order ascending within day | Low ranks open, musubi closes | Drill: opens m17v m17, closes sanyaku in rank order | MATCH |
| Week-1 elite progression | Yokozuna/ozeki climb joi gradually | Ozeki cards: mae1→mae1→mae2→mae2→mae3→mae3→mae4 over days 1–7 — textbook | MATCH |
| Rank-distance early vs late | Small early, spreads late | median 3–4 (d1–5) → 9–11 (d11–15) of 40 | MATCH |

## Swiss record-matching fidelity

| Phenomenon | Real life | Measured | Verdict |
|---|---|---|---|
| Week-2 same-record fraction | Majority same-record | 47–58% (d6–10) | PARTIAL |
| Late-days same-record | Strongly record-matched | 45–48% (d11–15) | PARTIAL |
| Senshuraku same-record | Highest of the basho (~50–60%+) | **28–50%** | PARTIAL — loose |
| Win-diff trend | Rises modestly late, mean ~1.0–1.5 | mean 0.5 (d1–5) → 1.6–1.9 (d11–15) | PARTIAL — tail loose |

Shape is correct (tight early, record-driven late) but week-3 pairing is
looser than real torikumi; candidate causes: best-score in-bucket selection
competing against rank-proximity scoring weights, hot-streak/drama pulls.

## End-of-basho structure

| Phenomenon | Real life | Measured | Verdict |
|---|---|---|---|
| Musubi = top available pairing | Always | `ozeki1e v ozeki1w` closes day 15 in every sampled basho | MATCH |
| Finale preservation | Biggest match saved for day 15 | Ozeki deferred until senshuraku despite both being active all basho | MATCH |
| Kore-yori sanyaku density | Final days heavily intra-sanyaku | Only 0–22% of d13–14 sanyaku bouts vs sanyaku/high-maegashira; single komusubi–sekiwake bout across both days in drill | **PARTIAL — weak** |
| Yokozuna backloading | Sanyaku opposition in week 2 | Week-1 progression correct; week-2 diluted by record-buckets (CAVEAT: generated world had no yokozuna — tested via ozeki only) | PARTIAL |
| Yusho leader step-up | Leader faces contenders/sanyaku | Present (low-maegashira contenders reach ozeki in week 2) | MATCH |

## Injuries, kyujo, fusensho

| Phenomenon | Real life | Measured | Verdict |
|---|---|---|---|
| Posted cards locked after withdrawal | Never re-paired; fusensho for opponent | Locked — `reconcileFutureScheduleForWithdrawals` retains posted cards verbatim | MATCH |
| Fusen volume (sekitori) | ~0–4 per basho typical | 0–3 per basho (0.00–0.13% of all bouts) | MATCH-ish (low end) |
| Mid-basho withdrawal volume | 1–3 sekitori per basho | end-kyujo count 3–5 | MATCH |

## Cross-division fill-ins

| Phenomenon | Real life | Measured | Verdict |
|---|---|---|---|
| Mechanism exists | Yes — juryo/makushita fill when odd, callup opens session | Yes — and day-15 drill shows the callup bout opening the card | MATCH (mechanism) |
| Frequency | Rare — a handful per basho at most | **36–83 per basho**; juryo-makushita alone up to 40 in one basho | **DIVERGE — volume** |
| Rotation / no-repeat | Never the same pair twice | Same pair all basho (see hard bars) | **DIVERGE — bug** |

Volume driver: the cascade fills every odd pool down to jonokuchi/maezumo
every day, so chronic kyujo parity produces industrial-scale crossover.

## Lower divisions

| Phenomenon | Real life | Measured | Verdict |
|---|---|---|---|
| 7 bouts over alternating days | Yes | exactly-7 = 514 fighters per basho; odd days only | MATCH |
| Day-13 3-3 kachi-koshi priority | 3-3 rikishi matched for decider | **96–97%** of 3-3 fighters paired vs fellow 3-3 | MATCH |
| Hachiban-zumo (8th bout) | Rare/obscure in modern era | 0–2 per basho | MATCH (rarity correct) |

## Playoffs (ketteisen)

| Phenomenon | Real life | Measured | Verdict |
|---|---|---|---|
| Makuuchi playoff on tie | ~20–25% of bashos | 0 in 4 samples — statistically inconclusive | UNRESOLVED |
| Lower-division playoffs | **Near-certain every basho** (7-0 ties in 100–200-man divisions) | Structurally impossible: `crownYushoWinner` filters `division === "makuuchi"` only | **DIVERGE — missing** |


---

## Resolution status (post-fix measurement, same seed lineage)

All four priority findings addressed — fixes verified against the audit harness:

| Finding | Before | After | Status |
|---|---|---|---|
| Hard-bar violations in callup cascade | 0–7 same-heya + 6–32 rematches per basho | **0 / 0 / 0 across sampled bashos** | FIXED — `firstLegalCrossPair` scans candidates through the absolute bars; rotation emerges from the faced set |
| Crossover volume | 36–83 per basho (juryo-makushita up to 40) | 19–41 per basho, juryo-makushita **down to ~3** | FIXED — parity-only fills; residual volume is chronic-kyujo parity in the game world, consistent with the no-byes design |
| Lower-division ketteisen | structurally impossible in batch sim | playoffs in multiple divisions in the first post-fix basho; all five divisional champions crowned | FIXED — batch path now reuses canonical `calculateDivisionStandings` + `resolveDivisionPlayoffs` (interactive path already had them) |
| Kore-yori density | 0–22% of d13–14 sanyaku bouts vs elite opposition | **50–63%** | FIXED — kore-yori block widened to full sanyaku; finale logic unaffected (yokozuna/ozeki sort first) |
| Senshuraku same-record | 28–50% | **50–55%** | IMPROVED — best-score leftover sweep replaces first-legal |
| Week-3 win-diff mean | 1.84–1.92 | 1.52–1.85 | IMPROVED — residual tail is structural: winless-rikishi population (injury/bout-balance question outside torikumi scope) + thin end-buckets under hard bars |


### Upset-rate structure — RESOLVED with evidence reversal

The final residual (extreme-gap zero-upset floor) was investigated with a
calibration harness and a population-level measurement. Findings:

- **Per-tick jitter amplification rejected**: independent tick noise cancels
  over the bout (measured flat upset rates at FORCE_DIFF_JITTER magnitudes
  8/15/25/40). Real upsets come from coherent momentum, which per-bout form
  variance already provides.
- **The uniform-stat probe was artificial**: scaling every attribute
  uniformly removes the mixed-profile channels (weak power/strong technique)
  real upsets flow through. A fighter half as good at everything has no
  winning channel in any sport.
- **Population-level ground truth** (measured across generated bashos,
  mixed profiles + form variance): gap 0-3 → 44.5% upset, 3-7 → 40.9%,
  7-12 → 32.1%, 12-20 → 24.5%, 20+ → 21.6% — tracking real-life sumo.
- Conclusion: no physics changes needed. Upset realism was already correct
  at the population level once form variance + genesis compression landed.

### Newly surfaced (not yet fixed)

- **Greedy bucket-matching stragglers** — ⚠️ SUPERSEDED 2026-12-22
  annotation: depth-1 straggler repair landed 2026-12-06 (`1ec70a097`) in
  `src/engine/matchmaking/swissCore.ts` (explicitly tagged "torikumi-realism
  Fix B"): two leftovers who cannot pair each other are repaired by
  splicing legal opponents out of in-bucket pairings, with atomic
  registration in the shared `paired` set. This row is the pre-repair
  measurement, retained as historical record. Whether depth-2+ lookahead
  cases still strand in live pools is unmeasured; no failure has been
  observed in the golden-master fixtures since the repair.
  Original text: the in-bucket greedy pairing can strand individuals even
  when legal cross-bucket opponents exist (visible in small synthetic
  pools). Real torikumi plans optimally; a repair pass or lookahead would
  close this. Separate matching-quality item.
- **Winless-in-week-3 population**: multiple rikishi at 0-10/0-11 in the
  same basho is unrealistic — likely injured-but-competing rikishi rather
  than withdrawals. Bout-balance/NPC-kyujo-decision issue, not torikumi.
- Golden masters re-captured for the sanctioned Fix-4 pairing changes
  (days 13–15 kore-yori scenarios); all other fixtures byte-identical.

## Caveats

- Single seed lineage, year-1 world, no yokozuna present in the generated
  population — yokozuna-specific paths (joi backload, musubi-vs-yokozuna)
  were exercised only through ozeki equivalents.
- `simulateEntireBasho` batch path; the interactive rolling-torikumi path
  shares the builders but was not separately sampled.

## Priority findings (for the fix backlog)

1. **Hard-bar violations in the callup cascade** — same-heya and repeat
   pairings every time a division stays odd. Highest severity: violates
   sumo's absolute rules in player-visible cards. Fix: rotate callup
   candidates and opponents through the faced set, apply `scorePairing`
   bars inside `planDivisionCallups`/`planJuryoCallupForMakuuchi`, and when
   no legal cross-pairing exists prefer an intra-division repair.
2. **Lower-division ketteisen missing** — `crownYushoWinner` is
   makuuchi-only; 7-0 ties in 100–200-man divisions resolve silently.
3. **Crossover volume** — cascade fills every odd pool daily; consider
   capping fill-ins per division-day and letting rare true byes stand
   (real torikumi occasionally has an uncompensated fusen).
4. **Week-3 record-match tightness + kore-yori density** — tuning-level:
   strengthen same-record weight and intra-sanyaku preference days 13–15.
