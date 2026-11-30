# Long-Term Test Matrix — systems landed Oct 29 → Nov 29, 2026

Deep-dive of the last month of commits (~4.5k) for features whose failure
modes only surface over 5–25 simulated years. Organized by system: what
landed, what could quietly go wrong, and how to measure it in
`diagnostic-25yr-sim` (instrumentation column says where the signal lives).

Legend: ✅ measured today · 🆕 instrumented 2026-11-29 · ⬜ not yet measured.

---

## A. Demography & lifecycle

| System landed | Long-term failure modes | Measure |
| --- | --- | --- |
| Youth dropout + illness/death (AA16) | Dropout pool drains once and goes silent (was the v4 failure); deaths cluster by age band | 🆕 event histogram (`youth_dropout`, `death`) · existing: dropouts were 71/25y, deaths 4 |
| Retirement channels (stall, ceiling-stall, fallen-salary, dropout, natural, injury, council) | One channel dominates or never fires; channel mix drifts as world ages | 🆕 **retirement-reason histogram** — expect Stall > Ceiling > Fallen > natural; a zero-fire channel is a finding |
| Mid-basho intai (P1) | Announcement fires but rikishi keeps fighting / retires twice; flag never set | 🆕 event histogram (`kyujo` intai reason); retirement reason "…(intai)" |
| Physical maturation spectrum | Nobody debuts ≤17 (still true in v7 — youth-bias bids may shift it); weight curves saturate | maturation table in audit; debutAge column |
| Bust + derailment mechanics | Bust-eligible cohort inflates (31 eligible v7); rate wanders off ~12% | bust audit lines — ✅ |
| CA/PA 0-200 layer | Realization saturates at 1.0 (med=0.95 v6 — high); fog-perceived drift | realization percentiles — ✅ |
| Youth-bias NPC bidding | 15-16yo win bids they shouldn't; debut age under-shoots real ~17 | debutAge column + intake probe medAge |
| **Year-end retired-rikishi summarization** (archival, `57548f22`) | **Highest-risk class**: the summarizer can prune fields other systems still read — `careerPeakDivision`, `retirementReason`, `careerHistory`, records, `potential.eliteCeiling`. Any retiree field read post-summary is a latent crash-or-misread. Also: `historicalRikishi` map growth is the memory bound | ⬜ verify a summarized retiree keeps every field the audit + HoF + records + fallen-stall read; 🆕 reason histogram breaks if `retirementReason` is pruned |
| JSA-backed waiver for dead/dying parents (`e4ad80ea`) | Orphan deshi minted without source-heya bookkeeping; waiver spam | 🆕 event histogram |
| Founder-brings-deshi on branch-out (`f7aff52c`) | Deshi-follow transfers desync `rikishiIds` (the orphan class again — this path bypassed once before) | ✅ orphan counter; branch med-roster line |

## B. Foreign pipeline

| System | Failure modes | Measure |
| --- | --- | --- |
| Foreign recruitment + slot rules | Occupancy drift (v5 saturated 90%, v6 crashed 29%, v7 ~75%); slot violations | ✅ foreignOccupancy + violations + Mongolian share (~74% target) |
| Dual-citizen exemption | Exempt signings counted as slot-users (fixed); dual citizens over-produced (7% share) | foreignLower/foreignTotal vs occupancy divergence |
| Foreign stall-attrition | Channel over-kills → occupancy bleeds despite supply | 🆕 reason histogram "Foreign Prospect Stagnation" |
| Withdrawal bands (+3 shift) | Over-drain returns (watch F-occ in v8) | ✅ F-occ |
| Grandfathered slots | `grandfatheredForeignSlots` never decays → permanent +1s | ✅ gf+ counter — should decline as holders retire |

## C. Banzuke & promotion

| System | Failure modes | Measure |
| --- | --- | --- |
| Real division quotas + landing floors | Boundary porosity (J/Ms churn inflates career-sekitori rate); quota drift | ✅ mk/ju counts; sekitori rate line |
| Yokozuna promotion (Cases 1–6) | Terminal droughts (v6: 30 basho); new Case 6 jun-relief — fires? never fires → bar still unreachable | ✅ vacant-basho counter; ever-yokozuna lineage; watch deep-drought windows |
| Ozeki kadoban | Kadoban map growth/leak (fixed once); kadoban churn unrealistic | ✅ kadoban counter per snapshot |
| Committee framework + chairman persona | Chairman bias never visible in rationale; faction suppression wrong archetype | rationale strings on borderline cases (unit-tested) |
| Banzuke-gai + maezumo re-entry | banzuke-gai pile-up (>6 = warn); re-entry loop churns forever | ✅ banzukeGai counter |
| Maezumo 3-bout preliminary | Enrollees stuck un-graduated; intake seam | jonokuchi count + debut flow |
| Conditional sansho day-15 | Committee announces then award mismatches | sansho award logs (UI-level) |

## D. Torikumi & scheduling

| System | Failure modes | Measure |
| --- | --- | --- |
| Hard pairing rules (stablemate/rematch bars, locked cards, cross-division leftovers) | Constraint solver silently relaxes rules in edge weeks → same-heya bouts (illegal outside playoffs) | ⬜ scan bout records for same-heyaId pairs — **high-value probe to add** |
| Rolling posting cadence | Days un-posted / double-posted across the 6-basho cycle | cadence counters exist; edge: senshuraku holds |
| Yokozuna joi back-loading + kore_yori_sanyaku | Pairing order drifts (Y×Y not on D14-15); contender pairing never triggers | ⬜ yokozuna bout-day distribution |
| Juryo→makuuchi crossover | Call-ups spam the same victim; crossover count per basho drifts | ⬜ crossover frequency |
| No-byes fidelity | Odd-count edge weeks produce byes anyway | ⬜ bye count per basho |
| Draws (azukari/itamiwake/mizu-iri) | Draw rate explodes (physics edge) or never fires | 🆕 event histogram — draws should be rare (~1 per several basho) |

## E. Economy

| System | Failure modes | Measure |
| --- | --- | --- |
| Roster-scaled overhead + grant re-size | Chronic insolvency core (v8: ~6 same-name heyas every year incl. Isegahama at 34 roster — income-side bug?); new branches go broke fast | ✅ insolvency WARN names — **the recurring names ARE the finding** |
| Era-keyed JSA compensation | Salary/prize drift vs world era | earnings med/p90 trend line |
| Debt-settlement on succession | Handover masks insolvency → zombie heyas | closureReasons mix — mergers should stay > deaths |
| Founding fragility grace + FOUNDING_CHANCE | Founding drought (v6: 12 foundings/25y, bench 10) or spam | ✅ founding funnel line |
| Kensho / tsukebito / sponsor economy | Wealth Gini drift (0.795 last); sponsor concentration in top heyas | fund quartiles |
| Kinboshi economics + hoshitori (`0dfe9ba2`) | Kinboshi payout inflation feeding the rich; ginboshi/hoshitori records corrupt | earnings p90/max; hoshitori spot-check |
| Exhibition basho + jungyo tour-days (`1a0e5738`, `c15e5081`) | Fatigue/injury accumulation from tours compounds yearly; jungyo revenue drift; the 2027 tour reduction actually applies | ✅ jungyo tour-days line; injury-rate trend |

## E2. Youth academies (new section)

| System | Failure modes | Measure |
| --- | --- | --- |
| Academy staff hiring + budget + weekly dev (`7e6ca7b0`) | Prospect production over/under-flows the pool over 25y; academy grads bypass normal intake gates; staff churn dead-ends | ⬜ academy-graduates-per-year count; pool-source mix |
| Foreign academy buildings (e.g. Mongolia) | Foreign academies mint rikishi outside the slot rules or the origin table | ⬜ foreign intake by source (academy vs pool) |

## F. Governance, succession & heya lifecycle

| System | Failure modes | Measure |
| --- | --- | --- |
| Kabu market (105-cap, jun/ichidai, sanyo advisory) | Kabu saturation → 100% blocks succession → oyakata shortage; sanyo seats never vacate | ✅ myosekiSaturation line (v8: **100% saturated** — watch whether jun_toshiyori churn keeps elder life moving); jun/ichidai mix |
| Clan-quota elections + chairman | Board never turns over (v6/v8: 12/25y ≈ biennial ✓); chairman archetype skews banzuke | ✅ election count; clan seat distribution |
| Custody/azukari mergers | Custody orphans (fixed once via resolve-first); suspended heyas never resolve | ✅ custody count + orphans |
| Ichimon defection | Never fires or mass-defection cascades | 🆕 event histogram |
| Rikishi-kai council | Council business zero-fires | event histogram |
| Merger cascade | Same-pass chains (fixed); watch residual orphans | ✅ orphan counter |

### F2. Master succession (65-rule)

| System | Failure modes | Measure |
| --- | --- | --- |
| Forced succession at 65 (`tickSuccessionCheck`) | Masters surviving past 65 (was V16-B33 class bug — oyakata lived forever); readiness events fire but no transition | ✅ v10: all 47 exits at exactly **66** — systematic +1yr lag (check ran before `ageOyakata` in phase06) → FIXED: aging now precedes the gate; v11 must show all-at-65 |
| Heir promotion (`findEligibleSuccessors`→`triggerSuccession`) | Summarized heirs skipped → no full candidate → falls to trustee; heir rate collapses under retiree pruning | ✅ v10: heir=31 / trustee=16 — pool covers same-heya+alumni+historical-Y/O; residual gap = zero qualifying heir league-wide → `phase06_oyakata_prep` heir loans added (JSA sister-stable heir borrowing) |
| Trustee fallback (`oyakata_trustee_*`) | Zombie heyas accumulate — a generated trustee has no career, no kabu cost, no persona drift; high trustee share = broken elder pipeline | ✅ v10: 16/47 = 34%, clustered 2028-2030 (genesis cohort hit 65 before heirs matured) — heir loans should cut this to low single digits |
| Jun-toshiyori expiry | Temporary elders never step down (elderExpiryYear ignored) → kabu-blocked veterans hold chairs forever | ✅ v10: zero under-65 exits — no leak observed; probe keeps watching |
| Board-mandated ouster (underperformance) | Fires too often (churn) or never; check vs successionRisk fractions | ✅ v10: zero non-age exits in first-gen window — fund-settle fix prevents insolvency churn loop |
| Legacy ledger (`heya.lineage`) | Succession paths wrote `oyakataId` directly → ledger stayed empty (v10: 46/47 transitions unrecorded) → HistoryDashboard showed nothing | 🆕 v11: `reconcileOyakataLineage` at the resolveImpacts chokepoint + genesis/founding tenure-1 seeds — ledger stat must show ≥1 tenure/heya, transitions ≈ closed tenures |

### F3. Founding, closing & merging

| System | Failure modes | Measure |
| --- | --- | --- |
| Branch founding gate (`evaluateFoundingEligibility`) | Elite-bar collapse (no sekitori-retirees qualify); headroom closure at soft target looks like a dead pipeline but is **by design** (v8: felig→0 at 46 heyas) | ✅ fcand/felig lines + founder funnel (v8: 52 bar → 32 eligible → 13 foundings) |
| Founding RNG (`effectiveChance` ~6%) | Founding floods or starves vs HEYA_SOFT_TARGET; JSA-backed waiver spam below floor | ✅ founded count; heya drift 45→45 (v8 ✓) |
| Branch deshi-follow | Branches launch with empty rosters or drain parents dry (v8: med roster 6 [4,6] — plausible) | ✅ branch roster med; died ≤3y count |
| Closure paths (succession_no_heir / financial_insolvency / disciplinary) | One reason dominates (v8: 11 succession / 1 financial / 0 disciplinary — heir supply is THE closure driver); closures outpace foundings → league shrinks | ✅ closureReasons histogram |
| Merger absorption | grandfatheredForeignCount drift beyond limit; veteran retire-instead-of-transfer rule (30+, unsalaried) drains absorbed rosters silently | ✅ gf+ counter; post-merger roster diff |
| Net league size | Closed+merged > founded+jSA-underwritten → heya count bleeds below floor | ✅ heyaCount trend + HEYA_COUNT_FLOOR trips |

## G. Bout physics (week-level, but drift matters)

| System | Failure modes | Measure |
| --- | --- | --- |
| Playing-hurt + morning-of decisions | Kyujo rate inflates; injured compete rate too high | injuredCount trend + kyujo events |
| Venue dohyo conditions | One condition dominates (seed bug) | ⬜ condition distribution |
| Home-region effect | Bonus applies to foreigners or stacks | spot-check home wins |
| Henka backfire | Catastrophic-fail rate off design | event histogram (`henka` narrative) |
| Mono-ii/shimpan reviews | Overturn rate drifts; review spam | 🆕 event histogram |
| Grip-battle depth | PBP only — no sim signal (unit tests) | — |
| Edge tactics — nekodamashi, shini-tai timeout, kinjite, yaocho (`d9444804`) | Rare-occurrence rates drift (kinjite should be ~1/1000 bouts, yaocho ~never legit); timeout logic loops | 🆕 event histogram rates |
| Yokozuna attendants / kanreki ceremony (`fd4409dc`) | Ceremonies fire for wrong retirees; attendant eligibility leaks | event histogram |

## H. NPC AI & world agents

| System | Failure modes | Measure |
| --- | --- | --- |
| StrategicPlanner plans | One plan wins every heya (score degenerate); plans never complete | ⬜ plan-type distribution |
| Withdrawal defiance | NPCs defy at wrong rate | 🆕 event histogram |
| Degeiko cross-heya | Requests never granted | event histogram |
| Bonds (family/school/practice) | Bond accumulation unbounded | ⬜ bonds-per-rikishi dist |
| Advisor/rivalry heat | Rivalry clusters saturated | league.rivalryClusters size trend |
| 31 event-chain families (`53826b8a`) | Whole families never trigger (dead content) or fire back-to-back spam | 🆕 event histogram — **the direct measure**: any family at 0 over 25y is dead; top-N review catches spam |
| JSA yearly objectives (`33d08a3a`) | Objective completion drifts trivial/impossible as worlds diverge | ⬜ objectives-completed rate |
| Heya parity surface (koenkai/harmony/diet/dorm, `61929cf4`) | Harmony/diet states drift to extremes; koenkai band monopolizes | ⬜ band distribution |

## I. Officials & personnel

| System | Failure modes | Measure |
| --- | --- | --- |
| Shinpan-bu + gyoji hierarchy | Officials never retire/replenish → same cohort ages 25y | ⬜ official age/count drift |
| Tsukebito system (`e20e1a21`, `fd4409dc`) | Attendant count desyncs sekitori count; tsukebito removal leaves ghosts; bulk-attendant cost scaling | ⬜ tsukebito/sekitori ratio |
| JSA board 5→10 riji | Seat overflow / clan monopoly | ✅ chair clan seats |

## J. Records, chronicle, HoF

| System | Failure modes | Measure |
| --- | --- | --- |
| Annual-wins board + champion pace | Record rows double-count or drop basho | spot-check year records |
| HoF induction | Rate drifts vs eligibility (936 inductees v6 felt high) | ✅ inductee count vs retirees |
| Chronicle topChampions | Identity capture at crown time (fixed twice — watch regressions) | unique winners + lineage |
| All-time kimarite stats + calibration (`8bb6a9a3`) | Stat accumulation across 500k+ bouts drifts the observed-% away from real rates | ✅ kimarite drift table — watch convergence, not just ranking |
| Gomenfuda / kachi-nokori win-streak tracking | Streaks reset wrong across basho boundaries | spot-check streak records |
| Manager tenure scorecard / achievementsInReign (`a1013a94`) | Achievement counters desync actual reign events | ⬜ achievement counts vs history |

## K. Cross-cutting

| Area | Failure modes | Measure |
| --- | --- | --- |
| Determinism | Any new system with `Math.random`/`Date.now` breaks replays | double-run hash compare (determinism harness exists) |
| Perf drift | Tick time inflation as world history grows (events.log unbounded?) | elapsed per year trend |
| Save/load | New fields (pendingIntaiReason, eliteCeiling, jsaBoard…) missing from save schema | saveLoadIntegrity tests + a mid-run save/reload probe |
| Event-log growth | `world.events.log` is append-only — 25y could be 100k+ entries; memory + serialization weight | log size print (add) |
| ID-integrity system (`3ee46409`) | ID collisions after 25y of minting (rk/CD/beya ids) | ⬜ duplicate-id scan in audit |
| IndexedDB read-through cache (`102eae27`) | Save/load fidelity for the new fields (pendingIntaiReason, eliteCeiling, jsaBoard…) | saveLoadIntegrity suite + mid-run reload probe |
| Migration v1.3.0 optional fields (`61e2241f`) | Optional fields absent in old saves → undefined-path crashes deep in ticks | load a pre-migration save through 25y |

---

## Priority instrumentation gaps (ranked)

1. **Retirement-reason + event-family histograms** — 🆕 landed; every new
   mechanic announces its firing rate here (31 event-chain families —
   0 over 25y = dead).
2. **Same-heya bout scan** — 🆕 landed: per-year scan of `world.basho.matches`
   for shared heyaId (legal only in playoffs); also counts cross-division
   callups + 8th-bout odd-card handling.
3. **Succession transitions + legacy-ledger coverage** — 🆕 landed:
   `heya.oyakataId` diffed per year; audit prints heir/trustee split,
   outgoing-age distribution (65-rule: cluster AT 65, zero over), and total
   `heya.lineage` tenures vs empty ledgers.
4. **Retiree-field integrity after year-end summarization** — 🆕 landed:
   per-year scan counts summaries missing `peakDivision`/`careerPeakDivision`,
   `retirementReason` (incl. "Unknown"), and potential-verdict inputs
   (`potentialAbility` on summaries, `eliteCeiling`/`careerPeakCA` on full
   entries). `careerHistory` itself legitimately drops into the archive.
5. **Officials age drift + events.log size + activeRikishiIds↔map delta** —
   🆕 landed (gyoji/shimpan 65-rule, memory growth, zombie-ID drift).
6. **Bye count + yokozuna bout-day distribution + crossover frequency** —
   🆕 landed via careerHistory `dayResults` joins: a per-basho
   id→{division,rank} lookup resolves each cell's opponent at bout time
   (currentBasho clears at publish). Crossovers counted juryo-side only;
   yokozuna sanyaku-faced split at day 13; byes = cells short of division
   expectation, split definite (no absences) vs ambiguous.
7. **Academy-graduate rate / foreign-academy slot bypass** — 🆕 landed:
   `Σ youthAcademy.totalGraduated` cumulative; per-heya count of
   slot-consuming foreigners > `FOREIGN_RIKISHI_LIMIT_PER_HEYA` per year.
8. **Tsukebito-sekitori ratio / plan-type distribution / objectives rate /
   bond accumulation** — 🆕 landed: tsukebito:sekitori headcount ratio,
   `trainingState.activeProfile` distribution, `objectivesState.active`
   count; bonds confirmed narrative-only (no counter to measure).
9. **Mid-basho intai (P1)** — 🆕 landed: `pendingIntaiReason` still set at
   year-end = announced but never retired (keeps-fighting signal).
10. **Draws (azukari/itamiwake/mizu-iri)** — 🆕 landed: `outcome:"draw"`
    cells tallied by `drawType`.
11. **Save/load new fields + Migration v1.3.0** — 🆕 landed as mid-run
    probes: at start+10 the world round-trips through
    `serializeWorld`/`deserializeWorld`, spot-checks
    `pendingIntaiReason`/`eliteCeiling`/`jsaBoard` survival, and the sim
    CONTINUES on the reloaded world (undefined-path crashes surface as
    CRASH errors). At start+15 the same serialized world is stripped of
    the v1.3.0-era optional fields and simmed on — a pre-migration save.
12. **ID collisions** — 🆕 landed: per-year cross-namespace duplicate scan
    (rikishi / historicalRikishi / oyakata / heyas).
