# Bug Registry — v21 Deep-Dive

> Live registry. Fresh P0/P1 sweep of committed code (post-v20 closeout),
> plus re-verification of every deferred item in the v16–v20 registries.
> Excludes the in-flight heir-loans/lineage diff in the working tree.
>
> Severity (v16 convention): **P0** data loss/corruption/player-visible
> breakage · **P1** incorrect simulation semantics · **P2** UI lies/dead
> controls · **P3** debt/latent.
>
> **Supersedes:** `bug-registry-v16/v17/v19/v20.md` — every open item was
> re-verified against current code; survivors carry forward below, resolved
> items are dispositioned in §2. Older registries are frozen history.

## §1 Confirmed — fresh findings (this pass)

Rows are sorted by fix order (severity, then trigger frequency / blast
radius — re-prioritized 2026-11-29). Severity re-assessed against the v16
convention: **V21-03 upgraded P1→P0** — when it fires the session is
bricked (every subsequent command silently drops) and progress since the
last autosave is lost; that is data-loss-adjacent player-visible breakage.
The antecedent (worker crash / null world) is conditional, but the outcome
is unrecoverable in-session. **V21-07** leads the P1s: it fires every
maintenance pass for every save, permanently mis-shapes the talent supply,
and leaves the type-check gate red (meta-risk: a red gate lets the next
regression through unchallenged).

| ID | Sev | Location | Bug | Fix direction |
| --- | --- | --- | --- | --- |
| V21-03 | **P0** | `worker/commands/lifecycle.ts:106-114` + `state/stores/gameStore.ts:144,190-200` | **pendingTick stuck-forever (V20-I1 residual)**: `onerror`/`onmessageerror` half fixed, but `TICK_DAY`/`TICK_MULTIPLE_DAYS`/`GO_ON_HOLIDAY` still silently no-op when `rt.world === null` — main thread already set `pendingTick: true`, nothing clears it → all later commands dropped = session soft-lock. Reachable post-crash (`onerror` clears flag but leaves `worker` non-null → next tick posts to dead worker). Smoking gun: worker posts `READY { worldExists }` (`engine.worker.ts:72`) and the READY case ignores it — the anticipated READY-path reset was never wired. | honor `READY.worldExists` / post `clearsPendingTick` when a tick arrives with `!rt.world` |
| V21-07 | P1 | `types/talent.ts` (`TalentCandidate`, no `poolType`) ← `generation/CandidateGenerator.ts:97-280` + `generation/TalentPoolMaintenance.ts:156-158` + `tests/unit/engine/recruitment/talentPoolSupply.test.ts:186,195` | **Dropped field + dead eligibility shift + red type-check on HEAD**: `CandidateGenerator` takes `poolType` (drives birthYear/schoolOrigin/tsukedashi/PA-floor) but never writes it onto the returned candidate; `TalentCandidate` has no `poolType`. `TalentPoolMaintenance`'s band-shift `candidate.poolType === "university" ? 2 : "foreign" ? 3 : 0` is `undefined === x` → always false → university +2 and foreign +3 eligibility windows NEVER fire → those candidates withdraw ~2-3 years early, shrinking the pools' supply. `talentPoolSupply.test.ts` builds candidates with `poolType:` — dead shape. Commit `addfc82a` ("Refactor types into domains") dropped the field; **type-check is RED on HEAD** (`TS2339` poolType + `TS2353` in test + `diagnostic-25yr-sim.ts` stale `WorldState.basho`/`Gyoji.birthYear` refs) — the gate that should have caught this is itself broken. | add `poolType: TalentPoolType` to `TalentCandidate`, write it in `CandidateGenerator`'s return, backfill from pool membership on save-load; fix stale script refs (`currentBasho`, narrow Gyoji) |
| V21-01 | P1 | `basho/conditionalSansho.ts:36-43` | **E1-family survivor**: provisional `yushoId` picked by max-wins over the flat cross-division `basho.standings`. When a lower-division rikishi out-wins the makuuchi leader (juryo zensho vs 13-1 makuuchi — common), `determineSpecialPrizes`'s shukun-sho "beat the yusho winner" check tests against a rikishi no makuuchi candidate ever fought. The real path `concludeBashoCompetition` scopes to makuuchi with the explicit comment "a lower-division zensho must never outrank it" — the AM committee diverges from the PM verdict. | scope the provisional-leader scan via `calculateDivisionStandings(basho, world, "makuuchi")` |
| V21-02 | P1 | `tick/phases/phase05_monthly_boundary.ts:109,140-147` → `economy/SponsorContractService.ts:50-77` | **Stale-base clobber in the sequenced chain**: `collectSponsorRenewals` snapshots `sponsor`+`relIndex` from the BASE world; `renewSponsorContract` prefers `hints.sponsor` over the progressively-resolved pool and writes the whole `relationships` array + `loyalty` from it. (a) `tickMonthlyKoenkaiDemands` runs earlier in the same chain and churns `sponsor.relationships` (`koenkaiDemands.ts:223`) — the renewal resurrects the removed relationship. (b) Two same-sponsor renewals in one month: the second's stale array reverts the first's `endsAtTick`/`strength`. The `sequenceImpacts` machinery is defeated by the hint. | read `pool.sponsors.get(sponsorId)` in `renewSponsorContract` (hint only as findIndex fast-path) |
| V21-05 | P1 | `lifecycle/concludeBasho.ts:199-203` | **Kuji fallback crowns the wrong division champion**: `resolveDivisionPlayoffs` returns the true `winner` (for a stalled tomoe-sen, `resolveTomoeSen` draws lots — `rng.pick(order)`), but `divisionYushoMap[division]` reads `lastMatch.result.winnerRikishiId` — the bout-12 winner, not the lot-drawn one. The victory narrative line already uses the correct `winner` (`PlayoffResolver.ts:345-349`), so the feed can announce rikishi A while the record books rikishi B. Makuuchi path is correct (`:82` uses `playoffResult.winner`). Lowest trigger frequency of the P1s (needs a stalled division tomoe-sen reaching kuji) — but the record is permanent when it fires. | `divisionYushoMap[division] = divResult.winner` |
| V21-06 | P2 | `state/game/bashoSlice.ts:131-149` ← `hooks/useBashoPageState.ts:73-76,117` + `hooks/useKeyboardShortcuts.ts:104` | **Index-domain mixing on the sim path**: `nextBoutIndex` is an index into `bashoDigest.matches` (all of today's bouts, played+unplayed), but `simulateSingleBout` uses `action.boutIndex` against `todays` (unplayed-only). The `boutId` findIndex rescue fixes the button path, but keyboard **'N'** passes `state.currentBoutIndex` with NO boutId → display-domain index applied to the unplayed list → simulates a bout `playedCount` slots ahead (out-of-order cards) or silently no-ops when the index overruns the unplayed list. Root cause: `currentBoutIndex = action.boutIndex + 1` conflates the two domains — any out-of-order sim (boutId path) corrupts it permanently. Top of the P2s — reachable via normal keyboard play. | store `unplayedIndex + 1` in `currentBoutIndex`, or drop the index arg and always resolve via boutId/first-unplayed |
| V21-04 | P2 | `worker/commands/economy.ts` (12 handlers), `worker/commands/governance.ts:98-140`, `worker/commands/heya.ts:94-112` | **Missing ownership-gate convention**: siblings gate every heya-scoped command (`cmd.heyaId !== playerHeyaId → return`; "commands can arrive from any caller"). Ungated: `BUY_MYOSEKI`/`LEASE_MYOSEKI` (debit arbitrary `buyerHeyaId`), `HIRE/FIRE_STAFF` + `HIRE_STAFF_CANDIDATE` (mutate rival rosters), `PREPAY_LOAN`/`REQUEST_BAILOUT`, `SPEND_POLITICAL_CAPITAL` (burn a rival's capital), `CHANGE_ICHIMON` (rewrite a rival's clan), `APPLY_PRESS_CONFERENCE` (deltas on any heya + bypasses resolveImpacts via manual world spread for mediaState), `SET_RIKISHI_DIET`/`SET_RIKISHI_EFFORT` (no `rikishiOwnedByPlayer` where neighbors carry it). Defense-in-depth: inert under correct UI input; gates matter under malformed/hostile commands or UI bugs. | add the same early-return gates; route mediaState write through an impact |

## §2 Carried forward — re-verified OPEN (from v16–v20)

Sorted by fix order: real-behavior items first (wrong outcomes, divergent
semantics), then latent/edge, then cosmetic/dead-code/docs.

| Orig | Sev | Location | Bug (verified this pass) |
| --- | --- | --- | --- |
| V20-E8 | P2 | `committee/committee.ts:143-155`; rendered via `NarrativeSummarySections.tsx` `committee[].votesFor` | Vote record contradicts outcome: `votesAgainst` derives from `abs(bounded)/cap`, not the decision — a promoted rikishi can display "0-23". Model votes as support-for-decision or clamp display. |
| V20-E18 | P3 | `lifecycle/PlayoffResolver.ts:141-143` | tomoe-sen both-missing: `east ? eastId : westId` names the missing `westId` yusho winner when BOTH east/west are absent — should fall to the idle rikishi or bail. Same wrong-champion class as V21-05, rarer edge. |
| V20-E12 | P3 | `calendar/schedule.ts:1056` vs `matchmaking/MatchmakingPhases.ts:207` | Empty-heyaId predicate still divergent: `x !== undefined && x === y` treats `""`===`""` as same-heya (blocks pairing); truthiness treats `""` as no-heya (allows). Normalize — two pairing bars disagree on the same input. |
| V20-E10 | P3 | `economy/economics.ts:117,142` | `marketability` uncapped (+5/+2 per kinboshi/ginboshi, `popularity` clamps 100). Impact bounded — `outsideIncomeStarFactor` saturates at 1.3 (m≥80) — so stat-drift/design-note, not income exploit. Clamp to band or document intentional unbounded. |
| V20-E17 | P3 | `generation/FamilyBondService.ts:62-79` | `mintSibling` clones `avatarConfig` verbatim (identical faces) + `birthYear+gap` unclamped → under-age debutants. |
| V20-E11 | P3 | `calendar/schedule.ts:816-828` | Legacy `scheduleJuryoWithCrossover` self-selection path (`slice(0, min(oddSlots,5,len))`) lacks the `planDivisionCallups` parity; reachable when `callupIds` not supplied (`extraPoolIds` undefined). |
| V20-E3 | P3 | `constants/engine/health.ts:96-100`; `health/InjuryService.ts:357` | `AGGRAVATION_CHANCE_BY_SEVERITY` lacks `"none"` key → `?? 0.12` gives severity-none injuries the moderate rate (latent — needs `r.injured` with severity "none"). Add `none: 0`. |
| V20-E20 | P3 | `simulation/TournamentSimulator.ts:96-101` | Autosim has NPC morning-kyujo but no player-side equivalent — player entrants compete injured while tick-mode resolves `kyujo_decision` (dev tooling, bounded). |
| V20-UI3 | P3 | `constants/engine/geography.ts:24` | `Yamanashi: "kanto"` contradicts file's own Chūbu definition (Yamanashi is Kōshin'etsu → Chūbu). One-line value fix. |
| V20-UI4 | P3 | `presenters/projections/heyaUI.ts:116` | `targetStyle: "neutral"` hardcoded literal + `recruitment` DTO block has zero component readers (test-only). Remove or wire. |
| V20-UI5 | P3 | `state/game/provider/useCommandActions.ts:200`; `state/game/gameContextInstance.ts:67` | `requestDegeiko` context method — composed but zero call sites (DegeikoPanel dispatches sendCommand directly). Wire or remove. |
| V20-I2 | P3 | `constants/engine/rankDisplay.ts` `.salary` field | Static 2026 schedule still in registry — now a dead/trap field: all UI reads era-aware `salaryBreakdown` (`jsaSekitoriSalary`), so the stale-2027 symptom is gone but the field still lies to any new consumer. Route through era fn or drop. |
| V20-D1 | P3 | exports: `ALL_COMMITTEES`, `YDC_COMMITTEE` (self-ref only), `RING_DIAMETER_METERS`, `KENSHO_SPLIT.jsaFee`; milestone kinds `"oldest_in_division"`/`"career_bouts"` (union members, no writers) | Dead exports verified still unconsumed (0 external refs). `SENSURAKU_*`/`fifthScore`/`practicePartners` either removed or live — dropped from list. Knip/orphan gate candidates. |
| V20-J2 | P3 | `.windsurf/audit/` | ORPHAN-CATALOG.md still drifted: 177 ORPH- refs vs 184 baseline-orphans entries (JSON + tracker.csv consistent at 184 — the gated artifact is fine, companion doc stale). |

## §3 Dispositioned — verified RESOLVED this pass (do not re-open)

| Orig | Item | Proof |
| --- | --- | --- |
| V20-E15 | NPC signing age-gate asymmetry | `isCandidateAgeEligible` gates bids at `TalentPoolNPCRecruitment.ts:124,303,458` (labeled "V20-E15") + `resolveCandidateSuitor` at `TalentPoolOffers.ts:114-121` + `offerCandidate:43` |
| V20-E16 | citizenshipStatus flip | `RosterFactory.ts:377-379` sets `citizenshipStatus="native"` with the nationality flip |
| V17-D01 | duplicate MH-* headline ids | salted ids: `headlineMintSeq(world.mediaState)` + week + dayIndex + caller salt (`MediaEventService.ts:47`, `MediaPreBashoService.ts:31`) |
| V17-D02 | myoseki ownerId dangle | resolve-time sweep `sweepMyosekiRefsToRemovedOwners` (`ImpactResolver.ts:347-370`) + `releaseElderStockToPool` at merger site |
| V17-D03 | advisor foreign-slot divergence | canonical usage at `AdvisorService.ts:367` (labeled V17-D03) |
| V17-D04 | getHeyaRoster memo staleness | `impactAffectsRosterQueries` → `clearQueryCaches()` per-impact at `ImpactResolver.ts:19-42,636` |
| V19 S6-5b | loan-id seq jump | cleared v20 (loan seq salted) — `loans.ts:143` includes week+count salt |
| V16 debt | all P0/P1 items | registry's own disposition — all fixed post-verdict |

## §4 New-file audit notes

- `sort()` on state arrays: audited — all hits sort locally-built arrays; the
  one scary-looking site (`npc/handlers.ts:194`) sorts a freshly-built array
  on a shallow-cloned object. No input-world mutation.
- `deepMerge` in `updateRikishi` treats Maps as plain objects (would corrupt
  to `{}`); entity types carry no Map-valued fields → latent trap only.
- JSON save codec: Map/Set tagged, 128MB cap — sound. `Infinity`→`null`
  hazard checked: no state field can hold non-finite (all Infinity uses are
  runtime-only).

## §5 Platform & best-practice research (2026-11 pass)

Findings from reviewing sim/management-game conventions and current
runtime/dependency state. Items marked **[fix]** land with this pass;
**[backlog]** are recorded for later.

### Best-practice conventions — where this codebase violates its own rules

| Convention (industry + repo's own) | Status | Violations |
| --- | --- | --- |
| Commands at the trust boundary get ownership/authority validation | Convention exists in most `worker/commands/*` files | **V21-04** — 17 ungated handlers across economy/governance/heya |
| Every worker-posted command yields a terminal response (ack/error) — a command that can no-op silently is a soft-lock vector | Mostly held | **V21-03** — `!rt.world` ticks post nothing; `READY.worldExists` never honored |
| Derived facts have a single source of truth; consumers scope data to the domain they claim | Enforced for yusho (makuuchi-scoped at conclude) | **V21-01** (provisional leader uses flat standings), **V20-E12** (empty-heyaId pairing predicate diverges between schedule.ts and MatchmakingPhases) |
| Resolved winners come from the resolver's return value, not re-derived from inputs | Held for makuuchi playoff | **V21-05** (division path reads `lastMatch` winner, not `divResult.winner`) |
| Producers in a progressive-resolution chain read the chain's world, never the base snapshot | `sequenceImpacts` machinery exists and is used correctly elsewhere | **V21-02** (`hints.sponsor` stale-base reuse) |
| Index arguments carry one domain; cross-domain indices get explicitly translated | — | **V21-06** (display vs unplayed bout index mixing) |
| Derived stats clamp to their display/semantic band | `popularity` clamps to 100 | **V20-E10** (`marketability` unbounded) |
| Player commands are idempotent / guarded at the handler | Held for recruitment spends | ok |
| Deterministic: seeded RNG only, no `Math.random`, no wall-clock in engine | Held repo-wide (checked) | ok |
| World updates are immutable impacts through `resolveImpacts` | Held — one bypass remains | V21-04 `APPLY_PRESS_CONFERENCE` mediaState manual spread |
| Save schema is versioned + size-capped; storage degrades gracefully | Held (`CURRENT_SAVE_VERSION`, 128MB cap, sticky failure latches, LZ fallback) | ok |

### Bun / dependency state

- **Bun runtime: 1.4.5 installed = latest stable** (security release, Nov 19).
  `packageManager` pin still says `bun@1.3.14` — stale. **[fix]** bump pin
  to `bun@1.4.5`.
- `bun outdated`: only safe patch/minor drift — `vitest 5.1.0→5.1.2`,
  `vite 8.3.5→8.4.0`, `typescript-eslint 8.72.2→8.74.0`, `recharts` patch,
  `postcss`, `@types/react`, `@testing-library/user-event 14.6.13`,
  `@vitest/coverage-v8 5.1.2`, `@rolldown/plugin-babel 0.3.2`,
  `tailwind-merge` patch. **✅ APPLIED** (pins bumped + `bun install` clean;
  `lucide-react 1.64→1.84` included per user direction).
- **`bun run type-check` is RED on HEAD** — `TS2339` `poolType` (V21-07) +
  `TS2353` dead-shape test objects + `diagnostic-25yr-sim.ts` stale
  `WorldState.basho`/`Gyoji.birthYear` refs. Pre-existing on committed code,
  unrelated to the dep bumps — the type-check gate is currently broken,
  which is how V21-07 slipped in. **[fix]** restore green gate (V21-07 fix
  and script refs), then keep it enforced.
- **Skipped deliberately**: `typescript 6→7` (the `typescript` package
  feeds eslint/IDE — TS7 via `@typescript/native` is already used for
  type-check; bumping the lib copy would break typescript-eslint 8.x).
- **Bun 1.4 features applicable here** (Bun only runs scripts + package
  management — the shipped runtime is Chromium/Electron, so runtime APIs
  like CompressionStream do NOT replace the lz-string browser path):
  - `Bun.Glob` — replaces hand-rolled `readdirSync` recursion in
    `scripts/audit/*` (perf-hotspots, engine-reviewer, measureFunctions,
    designScan, duplicateExports). **[backlog]** cosmetic simplification.
  - `node:zlib` zlib-ng `gzipSync`/`zstdCompressSync` — archiving large
    sim outputs / save-analysis tooling. **[backlog]**
  - `Bun.sql`/`bun:sqlite` (reworked in 1.4.4, ~48% less CPU per query) —
    candidate store for diagnostic/sim-run history instead of ad-hoc JSON
    files. **[backlog]** architectural.
  - `fetch` `compress` option, `CompressionStream` native — not needed by
    current scripts; noted for completeness.
- **ES2024 modernization debt** (target is ES2024): zero uses of
  `toSorted`/`toSpliced`/`Object.groupBy`/`Map.groupBy`;
  `structuredClone` only 7×. Low-risk adopt-as-you-touch policy.
  **[backlog]**

## §6 Implementation status (2026-11-29 — all items landed)

Every §1/§2 row is implemented and pinned. Per-workstream commits:

| Item | Commit | Notes |
| --- | --- | --- |
| Phase 0 RED pins | `e697b55d` | 31 failing pins + 18 green controls across 5 files; committed before any production edit |
| V21-03 (P0) | `2c3f9d50` | `TICK_COMPLETED.digest` optional; worker posts null-digest completion on `!rt.world`; `READY.worldExists` honored; store preserves digest when absent |
| V21-07 | `bf8bca8f5` | `poolType` restored required; backfill covers BOTH `world.talentPool` + `world.candidatePool` (both live, serialized); type-check gate restored green |
| V21-01 | `0a59d87f3` | provisional leader via `calculateDivisionStandings(basho, world, "makuuchi")` (PlayoffResolver import) |
| V21-02 | `82de59252` | `pool.sponsors.get(sponsorId) ?? hints?.sponsor` |
| V21-05 | `b3c302f89` | `divisionYushoMap[div] = divResult.winner` |
| V21-06 | `f49b020dc` (with E10) | no-boutId resolves `todays[0]`; `currentBoutIndex` progress-only |
| E10 | `f49b020dc` | marketability ≤100 clamp in economics.ts |
| V21-04 | `e8e7e71f8` | 18 ownership gates across economy/governance/heya commands |
| §C batch | `c21611bf8` | E3/E8/E10/E11/E12/E17/E18/E20/UI3/UI4/UI5/I2/D1/J2 |
| §D platform | `38a5915a2` | Bun.Glob `sourceWalk` (7 scripts), zstd archive, Bun.sql diagnostics store, orphan baseline regen 184→208 + 28-entry triage |
| Function splits | `876ed39d1` | see V21-08 below |
| Gate repairs | `6d1f82d9` | see V21-09/V21-10 below |

### New findings surfaced during implementation (all fixed)

| ID | Sev | Finding | Resolution |
| --- | --- | --- | --- |
| V21-08 | P2 | **function-length ratchet stale** — 5 functions past the 150-LOC budget (`tickWeekTalentPool` 182, `reviewFinancialInsolvency` 161, `KeshoMawashiDisplay` 155, `generateCandidate` 155, `tickSuccessionCheck` 152); gate red on HEAD before this sweep | split into phase helpers (`876ed39d1`); rng draw order preserved verbatim in `generateCandidate` |
| V21-09 | P2 | **avatarCoverage svg-only selector** — counted `svg[shape-rendering=crispEdges]` only, blind to the polished-PNG path after `97fcdc6f1` made ~99% of rosters resolve to `<img>` | selector → `[data-avatar]` (both media marked); 6/6 green (`6d1f82d9`) |
| V21-10 | P3 | **HistoryDashboard stale fixtures** — tests expected lineage-less heyas to render; the lineage-coverage commit (`7aa0f64b5c`, parallel work) filters the section to `lineage.length > 0` | fixtures given a tenure; empty-heya test now asserts filtered-out rendering (intent preserved) |
| V21-11 | P3 | **orphan baseline drift** — `baseline-orphans.json` at 184 vs 208 fresh detections (28 new + 4 re-resolved); catalog hand-maintained at 177 | regen via `audit-orphans.ts`, 28 triaged intentional w/ per-symbol verdicts, 4 stale map keys pruned; `generate-orphan-catalog.ts` added so the catalog is now generated, not hand-maintained |
| V21-12 | P3 | **test-timings baseline** missing the 5 new v21 pin files (permanent-green escape) | `bun run test:timings -- fast` regen |

### Final verification (post-implementation)

- `bun run type-check` — clean (gate restored by V21-07)
- `bun run lint` — clean
- `bun run test` (full fast suite) — **1175 files / 11109 tests / 0 failures**
- Audit gates green: unreferenced-exports (208 classified), designBible, functionLengthBudget, testTimingsBudget
- `audit-orphans.ts` output identical under `tsx` and `bun` (walker contract)

### Deferred / backlog (recorded, not landed)

- ES2024 modernization debt (`toSorted`/`toSpliced`/`Object.groupBy`/`structuredClone`) — adopt-as-you-touch policy
- `typescript` 6→7 lib bump — deliberately skipped (typescript-eslint 8.x compat; TS7 already powers type-check via `@typescript/native`)
- **Resolved (v15→probe, P2): same-heya "leak" was a scan artifact** — the 73
  day-1-14 flags were `heyaAtWeek` falling back to live `heyaId` when no
  heyaHistory window covered the bout week (post-transfer reads). Dedicated
  5y probe with the fix: **0 real violations** / 0 day-15 / 34 transfer
  artifacts. Card builder's `avoidSameHeya` is clean.
- **Fixed (v15, P2): dangling `heya.oyakataId → oyakata_promoted_*` refs** —
  root cause: the legends-pool branch of `findEligibleSuccessors` re-pooled
  a retired Y/O already promoted to oyakata; the same scarce candidate was
  picked as successor for 3 heyas in one `tickSuccessionCheck` batch,
  minting the same deterministic id (`a8134b7bf`: chaired-rikishi exclusion
  via `formerRikishiId` + back-ref on the OY-* conversion path). Verified:
  0 dangling through 2037, past the 2030 reproduction.
- **Resolved (v15, P3): `plan types: none=46` was a scan artifact** — the
  scan read `h.trainingState` (nonexistent on Heya); real state is
  `world.trainingState` keyed by heyaId. Actual NPC distribution:
  conservative=16, intensive=4, balanced=20 — seeded and varied.
- **Dispositioned (v15, P3): juryo→makuuchi crossovers ~3.9/basho are
  mechanism-faithful** — makuuchi=42 members, odd-parity days ≈ absences-odd
  at ~8 league injuries → ~5 expected; observed 3.9-6.2 is in-range.
| V21-13 | P3 | **headless-playthrough `injury` category is seed-fragile** — the 8-rikishi mock world produces ~2-5 expected injury events/yr (advanceDaysFast skips daily micro-phases; injuries only roll on weekly gates + bout days). Commit `21fc8b30b` (pre-session, candidate age skew) changed mid-sim recruit ids → their salt space redrew → 0 hits. Per-salt RNG streams are independent (`rngFromSeed(seed, system, salt)`), so no production regression — the assertion was luck-dependent. | fixture now includes an injured rikishi (`r9`, weeks=1) → guaranteed `recovery` injury-category event on the first weekly tick |

### Verification appendix — 25-yr diagnostic (post-sweep, seed `sim-25yr-diagnostic-v1`)

All 25 years clean. Standing-watch outcomes:

- **O8 yokozuna drought — satisfied.** Y=0 for exactly 1 year (2044); vacancy
  relief fired → Y=2 by 2045 (7 rikishi ever held the rank). The deep-drought
  fix works; no recurring drought observed.
- **D3 insolvency — trajectory downward.** Transient 26-27/45 WARN (2027-28,
  initial-world settle) → ~14 closures by 2030 → chronic core **2-3/46 by
  2046+** — better than the documented ~7-10/36 band. The grant bump + regime
  is working; the remaining WARN is a small hard core, not a growing deficit.
- Sanity: rikishi ~515-545, retirement 27.0yr, mak=42, F-occ 72-75%, stat
  avgs 44-49 (no inflation), 85 distinct kimarite, succession closures
  (~10/yr heir-gaps) dominate insolvency (~5-6/yr). Mild yorikiri drift
  24.5→29.9% — pre-existing trend, not this sweep's edits.
| V21-14 | P3 | **e2e `reload-restore` flake under parallel load** — `expect(#root).not.toBeEmpty()` can't see `PageLoader` (text-less spinner divs read as empty), so the assertion only resolves once real route text paints. World restore → React render lag exceeds the default 5s expect timeout under 5-worker vite contention (failed 2/2 parallel runs, passed isolated). | expect timeout 5s → 30s matching the test's own restore budget; 6/6 green under same load |

### Verification appendix — v15 diagnostic (belt-deadlock fix `f69ea8036`)

- **Hikiwake draws: 77,433 → 0.** The seeded belt-torque drift eliminated
  the symmetric-clinch deadlock at scale (1-yr A/B: 22.04% → 0.00%; real
  rate ~0.1%, so slight overshoot — occasional true stalemates are still
  reachable via mizu-iri when the random walk stays near zero).
- **Same-heya pairings, refined split.** days 1-14 (hard-rule): **73** —
  all below sekitori: `{makushita:21, sandanme:29, jonidan:16, jonokuchi:7}`,
  zero in makuuchi/juryo. Day-15 (playoff-legal): 0. Post-transfer
  artifacts: 0. The hard rule leaks only in lower divisions — suspect the
  non-sekitori card builder (Swiss/fallback pairing) skips the same-heya
  check that the sekitori torikumi enforces.
- Succession steady-state: 58 transitions / heir=57 / trustee=1
  (Takadagawa@2034); exits min=65 med=65 max=66 (3 genesis artifacts);
  legacy ledger 93 tenures, 0 empty.
- Mid-run probes passed: save→serialize→reload at 2036 (0 field losses,
  sim continued on reloaded world); migration strip at 2041 (jsaBoard
  etc. removed — board re-seated afterward: 11 elections over 25y vs ~12
  expected). **New finding:** serialization flagged dangling
  `heya.oyakataId → oyakata_promoted_*` refs (promoted oyakata absent from
  `world.oyakata`) — worth its own registry entry.
- Residuals: crossovers 591 (~3.9/basho, still high); byes 3143 (+351
  ambiguous — likely maezumo-cell semantics); retiree-field misses 13;
  foreign-slot bypasses 6; plan types `none=46` (NPC `activeProfile`
  unseeded); insolvency chronic core ~8-14/46; Gini 0.722.

Post-run follow-ups (fixed-code probes): dedicated 5y diagnostic
re-classified all same-heya flags as transfer-window scan artifacts
(0 real violations); 12y live-world scan found **0** dangling
`oyakata_promoted_*` refs through 2037 (bug reproduced at 2030 on
pre-fix code — 3 heyas sharing `oyakata_promoted_RK-8456D21B`).
