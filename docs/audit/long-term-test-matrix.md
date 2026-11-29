# Long-Term Test Matrix — systems landed Oct 29 → Nov 29, 2026

Deep-dive of the last month of commits (~4.5k) for features whose failure
modes only surface over 5–25 simulated years. Organized by system: what
landed, what could quietly go wrong, and how to measure it in
`diagnostic-25yr-sim` (instrumentation column says where the signal lives).

Legend: ✅ measured today · 🆕 instrumented 2026-11-29 · ⬜ not yet measured.

---

## A. Demography & lifecycle

| System landed | Long-term failure modes | Measure |
|---|---|---|
| Youth dropout + illness/death (AA16) | Dropout pool drains once and goes silent (was the v4 failure); deaths cluster by age band | 🆕 event histogram (`youth_dropout`, `death`) · existing: dropouts were 71/25y, deaths 4 |
| Retirement channels (stall, ceiling-stall, fallen-salary, dropout, natural, injury, council) | One channel dominates or never fires; channel mix drifts as world ages | 🆕 **retirement-reason histogram** — expect Stall > Ceiling > Fallen > natural; a zero-fire channel is a finding |
| Mid-basho intai (P1) | Announcement fires but rikishi keeps fighting / retires twice; flag never set | 🆕 event histogram (`kyujo` intai reason); retirement reason "…(intai)" |
| Physical maturation spectrum | Nobody debuts ≤17 (still true in v7 — youth-bias bids may shift it); weight curves saturate | maturation table in audit; debutAge column |
| Bust + derailment mechanics | Bust-eligible cohort inflates (31 eligible v7); rate wanders off ~12% | bust audit lines — ✅ |
| CA/PA 0-200 layer | Realization saturates at 1.0 (med=0.95 v6 — high); fog-perceived drift | realization percentiles — ✅ |
| Youth-bias NPC bidding | 15-16yo win bids they shouldn't; debut age under-shoots real ~17 | debutAge column + intake probe medAge |

## B. Foreign pipeline

| System | Failure modes | Measure |
|---|---|---|
| Foreign recruitment + slot rules | Occupancy drift (v5 saturated 90%, v6 crashed 29%, v7 ~75%); slot violations | ✅ foreignOccupancy + violations + Mongolian share (~74% target) |
| Dual-citizen exemption | Exempt signings counted as slot-users (fixed); dual citizens over-produced (7% share) | foreignLower/foreignTotal vs occupancy divergence |
| Foreign stall-attrition | Channel over-kills → occupancy bleeds despite supply | 🆕 reason histogram "Foreign Prospect Stagnation" |
| Withdrawal bands (+3 shift) | Over-drain returns (watch F-occ in v8) | ✅ F-occ |
| Grandfathered slots | `grandfatheredForeignSlots` never decays → permanent +1s | ✅ gf+ counter — should decline as holders retire |

## C. Banzuke & promotion

| System | Failure modes | Measure |
|---|---|---|
| Real division quotas + landing floors | Boundary porosity (J/Ms churn inflates career-sekitori rate); quota drift | ✅ mk/ju counts; sekitori rate line |
| Yokozuna promotion (Cases 1–6) | Terminal droughts (v6: 30 basho); new Case 6 jun-relief — fires? never fires → bar still unreachable | ✅ vacant-basho counter; ever-yokozuna lineage; watch deep-drought windows |
| Ozeki kadoban | Kadoban map growth/leak (fixed once); kadoban churn unrealistic | ✅ kadoban counter per snapshot |
| Committee framework + chairman persona | Chairman bias never visible in rationale; faction suppression wrong archetype | rationale strings on borderline cases (unit-tested) |
| Banzuke-gai + maezumo re-entry | banzuke-gai pile-up (>6 = warn); re-entry loop churns forever | ✅ banzukeGai counter |
| Maezumo 3-bout preliminary | Enrollees stuck un-graduated; intake seam | jonokuchi count + debut flow |
| Conditional sansho day-15 | Committee announces then award mismatches | sansho award logs (UI-level) |

## D. Torikumi & scheduling

| System | Failure modes | Measure |
|---|---|---|
| Hard pairing rules (stablemate/rematch bars, locked cards, cross-division leftovers) | Constraint solver silently relaxes rules in edge weeks → same-heya bouts (illegal outside playoffs) | ⬜ scan bout records for same-heyaId pairs — **high-value probe to add** |
| Rolling posting cadence | Days un-posted / double-posted across the 6-basho cycle | cadence counters exist; edge: senshuraku holds |
| Yokozuna joi back-loading + kore_yori_sanyaku | Pairing order drifts (Y×Y not on D14-15); contender pairing never triggers | ⬜ yokozuna bout-day distribution |
| Juryo→makuuchi crossover | Call-ups spam the same victim; crossover count per basho drifts | ⬜ crossover frequency |
| No-byes fidelity | Odd-count edge weeks produce byes anyway | ⬜ bye count per basho |
| Draws (azukari/itamiwake/mizu-iri) | Draw rate explodes (physics edge) or never fires | 🆕 event histogram — draws should be rare (~1 per several basho) |

## E. Economy

| System | Failure modes | Measure |
|---|---|---|
| Roster-scaled overhead + grant re-size | Chronic insolvency core (v8: ~6 same-name heyas every year incl. Isegahama at 34 roster — income-side bug?); new branches go broke fast | ✅ insolvency WARN names — **the recurring names ARE the finding** |
| Era-keyed JSA compensation | Salary/prize drift vs world era | earnings med/p90 trend line |
| Debt-settlement on succession | Handover masks insolvency → zombie heyas | closureReasons mix — mergers should stay > deaths |
| Founding fragility grace + FOUNDING_CHANCE | Founding drought (v6: 12 foundings/25y, bench 10) or spam | ✅ founding funnel line |
| Kensho / tsukebito / sponsor economy | Wealth Gini drift (0.795 last); sponsor concentration in top heyas | fund quartiles |

## F. Governance & succession

| System | Failure modes | Measure |
|---|---|---|
| Kabu market (105-cap, jun/ichidai, sanyo advisory) | Kabu saturation → 100% blocks succession → oyakata shortage; sanyo seats never vacate | ✅ myosekiSaturation line; jun/ichidai mix |
| Clan-quota elections + chairman | Board never turns over (v6: 12/25y ≈ biennial ✓); chairman archetype skews banzuke | ✅ election count; clan seat distribution |
| Custody/azukari mergers | Custody orphans (fixed once via resolve-first); suspended heyas never resolve | ✅ custody count + orphans |
| Ichimon defection | Never fires or mass-defection cascades | 🆕 event histogram |
| Rikishi-kai council | Council business zero-fires | event histogram |
| Merger cascade | Same-pass chains (fixed); watch residual orphans | ✅ orphan counter |

## G. Bout physics (week-level, but drift matters)

| System | Failure modes | Measure |
|---|---|---|
| Playing-hurt + morning-of decisions | Kyujo rate inflates; injured compete rate too high | injuredCount trend + kyujo events |
| Venue dohyo conditions | One condition dominates (seed bug) | ⬜ condition distribution |
| Home-region effect | Bonus applies to foreigners or stacks | spot-check home wins |
| Henka backfire | Catastrophic-fail rate off design | event histogram (`henka` narrative) |
| Mono-ii/shimpan reviews | Overturn rate drifts; review spam | 🆕 event histogram |
| Grip-battle depth | PBP only — no sim signal (unit tests) | — |

## H. NPC AI & world agents

| System | Failure modes | Measure |
|---|---|---|
| StrategicPlanner plans | One plan wins every heya (score degenerate); plans never complete | ⬜ plan-type distribution |
| Withdrawal defiance | NPCs defy at wrong rate | 🆕 event histogram |
| Degeiko cross-heya | Requests never granted | event histogram |
| Bonds (family/school/practice) | Bond accumulation unbounded | ⬜ bonds-per-rikishi dist |
| Advisor/rivalry heat | Rivalry clusters saturated | league.rivalryClusters size trend |

## I. Officials & personnel

| System | Failure modes | Measure |
|---|---|---|
| Shinpan-bu + gyoji hierarchy | Officials never retire/replenish → same cohort ages 25y | ⬜ official age/count drift |
| JSA board 5→10 riji | Seat overflow / clan monopoly | ✅ chair clan seats |

## J. Records, chronicle, HoF

| System | Failure modes | Measure |
|---|---|---|
| Annual-wins board + champion pace | Record rows double-count or drop basho | spot-check year records |
| HoF induction | Rate drifts vs eligibility (936 inductees v6 felt high) | ✅ inductee count vs retirees |
| Chronicle topChampions | Identity capture at crown time (fixed twice — watch regressions) | unique winners + lineage |

## K. Cross-cutting

| Area | Failure modes | Measure |
|---|---|---|
| Determinism | Any new system with `Math.random`/`Date.now` breaks replays | double-run hash compare (determinism harness exists) |
| Perf drift | Tick time inflation as world history grows (events.log unbounded?) | elapsed per year trend |
| Save/load | New fields (pendingIntaiReason, eliteCeiling, jsaBoard…) missing from save schema | saveLoadIntegrity tests + a mid-run save/reload probe |
| Event-log growth | `world.events.log` is append-only — 25y could be 100k+ entries; memory + serialization weight | log size print (add) |

---

## Priority instrumentation gaps (ranked)

1. **Retirement-reason + event-family histograms** — 🆕 landed this commit; the
   single highest-information-density addition: every new mechanic announces
   its firing rate here.
2. **Same-heya bout scan** — hard-rule violation detector: scan bout records
   for shared heyaId (legal only in playoffs). ⬜ TODO next instrumentation pass.
3. **Bye count + yokozuna bout-day distribution + crossover frequency** —
   torikumi integrity trio. ⬜ TODO.
4. **Plan-type distribution / bond accumulation / officials age drift** —
   secondary. ⬜ TODO.
5. **events.log size** — one line; guards the append-only growth concern. ⬜ TODO.
