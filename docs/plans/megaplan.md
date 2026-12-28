# Basho — Consolidated Mega-Plan (living document)

The single living index of shipped workstreams, open findings, and deferred items across all mega-plan cycles. This file is the **priority dashboard and index** — detail lives in `docs/plans/deferred-sumo-backlog.md` (deferred-item ledger) and the verbatim archived session plans. Update this file in place at the end of every mega-plan session; archive each completed session plan verbatim under `docs/plans/archive/` (historical records — never rewrite their findings); keep priorities consistent with the companion register.

Last harmonized: **2026-12-24** at HEAD `18903707c` (sources: the 23 plans in `docs/plans/archive/` + zero-TS6 migration completion + perf/write-volume campaign + D4 program closure + e2e harness repairs + the 2026-12-24 full consistency sweep).

---

## 1. Current priority board (gameplay-first ordering)

| Tier | Item | Why |
| --- | --- | --- |
| **P0 — gate-health triage lane** ✅ **RESOLVED 2026-12-24** | Slow-suite red signals triaged and repaired | Five classes triaged at HEAD with measurement-first discrimination (probe-sanction-trap, HEAD vs Dec-13 green control): **(1)** advanceCalendarDays = test-design defect (unlike execution semantics compared; like-for-like pure-interim control converges exactly) — slow test retired, controlled-fixture equivalence matrix now in unit tier; **(2)** sanction ratchet = genuine engine defect — phantom-injury deep-merge survival in the recovery clear path (healed rikishi kept `injuryStatus.isInjured` forever; league injury prevalence grew monotonically to 60% of roster) — fixed in `RecoveryService` with canonical-shape consolidation across all three clearing paths; gate green, sanctioned share halved in vivo, determinism byte-identical; **(3)** attrition = stale evidence (already ≥0.08 post-D16); **(4)** cultural perf = runner noise (ratio rewrite green three nights); **(5)** orphan-audit already fixed, knipGuard = one-line allowlist for the vite-alias render-stubs file. Residual structural finding registered as **D23** (sanction-exit margin thinness — calibration, not gate-blocking). Full evidence: `docs/audit/slow-suite-triage-2026-12-24.md`. |
| ~~**P1 — gameplay mechanism**~~ | ~~**D18** — kimarite state-conditional finish selection~~ ✅ RESOLVED 2026-12-24 | State-conditional finish escalation shipped and measurement-converged: arm-lock integrator substrate + victim-arch keying + `stateEscalation` selection hook; kimedashi 0.3x→0.8x, abisetaoshi 0.7x→1.2x, guardrails stable, determinism byte-identical both horizons. Evidence: `docs/audit/d18-lock-census.md` (four-iteration log); resolution in the backlog register. Follow-up candidate registered: lock-conditional conversion scaling. |
| **P2 — product decision** | **D22** — long-horizon state-retention policy (new, §2) | User-decision territory: career/narrative depth vs long-horizon save growth. The decision is cheap, shapes all implementation, and the memory tail is real but not urgent (~10MB/yr steady-state). |
| **P3 — cheap enabling** | **D19** — test type-erasure migration tail | 3 files / 5 occurrences with concrete per-file plans already in the register. |
| **P4 — test infrastructure** | **D20** — mutation-testing stage-3 PR gate | ~~First repair the stale `@stryker-mutator/typescript-checker` plugin reference~~ (done 2026-12-24, swept commit `9a30b9afc`). Stage-3 gate implemented and committed: blocking mutator filtering, changed-lines scoping, `mutation-pr-gate.yml` piloted on the bout shard — audit doc `docs/audit/mutation-stage3-pr-gate.md`; first-run cost measurement pending environment. |
| **Horizon** | D8 family-life depth · D9 seasonal/shrine breadth · D21 unsafe-* lint family | Large expansions needing their own design workstreams. D21 note: re-evaluate against the zero-TS6 strict-gate burn-down — 265 type-aware warnings were fixed verbatim, which may have partially mooted the deferred evaluation. |
| **Watch only** | Late-run NPC wealth accumulation · batch-harness compression · non-null assertion reduction · worker-bundle non-narrative weight · rivalry heat-spike residual redesign | Monitor; no scheduled work. Rivalry heat-spike *noise* itself was repaired 2026-12-22 (`985675b94` — importance re-tier, census-tier elimination); the residual redesign direction (sustained-presence or escalation-velocity semantics) is documented in `docs/audit/rivalry-heat-spike-review.md`. Worker-bundle pressure post-D4 is non-narrative: npc 120.2kB, bout-physics/kimarite 117.6kB, generation 93.1kB. |

---

## 2. D22 — long-horizon state-retention policy 🔶 DECISION REQUIRED (registered 2026-12-24)

Split out of the closed D6/D12 memory-attribution tail. Measured evidence (corrected figures — the generation-stacking 900MB–1GB projection in the D12 notes was retracted in the same document):

- Serialized world **4.2MB → 106.6MB over 6 consecutive autosim years**; marginal growth *decelerating* (+38/+18/+13/+14/+11/+9 MB/yr). Corrected steady-state ≈ **~10MB/year** → 25-year sim ≈ 250–300MB serialized. Significant but a factor 3–4 below the original alarm projection.
- yr-1 composition (42.3MB): rikishi 18.3, narrative 11.1, oyakata 4.3, recruitment 4.2, history 1.8, historicalRikishi 0.49.
- Persistent growth drivers: **(1)** permanent-population accumulation (person identities, oyakata, candidates — structurally referenced by history); **(2)** `rivalriesState.pairs` — 17,613 entries by yr6, growing ~+2k/year with **no cleanup even after both members retire** — the clearest mechanical accumulation; **(3)** durable-event tail in the capped log (slow).
- Per-rikishi `history`/`h2h` are **not** the active-map drivers they appeared to be: retirement already cold-stores full career records (`archiveRikishiToColdStorage` / `loadFullRikishiRecord`; year-end summarization in `processRetirements`), and world-level ledgers are capped at `HISTORY_MAX_ENTRIES=500` via `boundHistoryArrays`. Per-rikishi logs have no caps but equilibrate as population stabilizes.
- Probe harness exists: `scripts/measure/probe-memory-attribution.ts` (consecutive 1-year autosims, per-year RSS/heap/serialized/count attribution).

**Decision questions (user-decision territory):**

1. **Cold rivalry pairs** — prune dead pairs, archive-summarize them, or retain all? Do any consumers (matchmaking/media/HOF) need retired-pair data?
2. **Permanent-population retention** — which entity classes must stay live vs cold-referenceable as the decades accumulate?
3. **Durable-event retention** — what does folk memory / career retrospectives actually need, given cold storage already exists?

**Hard constraint:** exact historical prose was ruled *part of the game's soul* in the D4 closure (2026-12-23) — pruning narrative depth is a user decision, never an agent one. Any implementation is test-first, determinism-preserving, save-format-versioned, and happens only after the decision. First implementation slice after decision: extend the probe per-section + a consumer audit of retired-pair/retired-entity readers, then the chosen retention policy.

---

## 3. Deferred register summary

Canonical detail: `docs/plans/deferred-sumo-backlog.md`. States as of 2026-12-24:

- **D4 — engine worker bundle weight** ✅ **CLOSED 2026-12-23** — events relocation landed (`ab39a7e82`, −19,997 bytes net, render-time resolution, structured-only event contract); bout-narrative relocation **declined by user decision** (`e9bf8df77` — capture weighs ~22KB/bout vs ~4–5KB/bout frozen text, inverting the premise; exact historical prose is part of the game's soul). Cap re-baselined 1.25→1.35MB; ~150kB headroom at ~3kB/day growth = months of runway. `narrativeSnapshot.ts`/`boutNarrativeResolution.ts` machinery committed but UNWIRED, oracle-verified, as the documented implementation path if the calculus changes. Full resolution: `docs/audit/d4-worker-bundle-audit.md`.
- **D6 — StateImpact write-volume** ✅ **CLOSED 2026-12-24** — arc exhausted: 1,591,676 → 23,427 entity leaves/week (−98.5%); culture channel foreclosed as structural statics (exact duplicates 0.7%; wholesale-merge semantics make them irreducible) and accepted as-is; no resolver rewrite (D12 batching solved the collection-scale copy class); memory-attribution tail split into **D22**.
- **D18** — resolved 2026-12-24. **D19 / D20** — implementation committed, closeout tail in flight. **D8 / D9 / D21** — horizon. **D22** — new decision item, §2.
- All other D-items (D1–D3, D5, D7, D10–D17) resolved — see the register's resolved sections.

### JSA real-rule gaps — all LANDED

Yokozuna joi back-loading (`kore_yori_sanyaku` ordering + drama-matchmaker swap guards) · oyakata sanyo advisory extension to age 70 (`b54358f7`) · real 3-bout maezumo preliminary (`maezumoPrelims.ts`) · azukari / itamiwake / mizu-iri / hikiwake outcomes (`DRAW_OUTCOME_METADATA`) · rikishi-ken wrestler council (`RikishiCouncilService`) · rolling torikumi posting cadence (`postedThroughDay`, `ensureRollingTorikumi`) · JSA board size 5→10 riji (`8ec9336c`) · hair-down automatic loss (`8ec9336c`) · banzuke-gai (`isBanzukeGai`, kyujo/overflow reasons).

### Documented intentional deviations (keep, tagged)

Minted maezumo + 8th-bout + unpaired-odd-man edge · kensho fame-envelope mechanics (heat bonus + star-upset minimums) · ginboshi informal status (no ledger/mochikyukin) · banzuke-committee faction discretion within merit bounds · recruitment windows · mandatory retirement ages (45/40) · myoseki market formalization · welfare/scandal/political-capital meters · Global Cup · drama matchmaker · era drift · dynamic division sizes · travel-allowance flattening · 50/50 prize splits · NPC appetite targets (`MAX_ROSTER_SIZE`/`ROSTER_VACANCY_TARGET` = discretion, not caps) vs `TARGET_ROSTER_SIZE` demographic floor · tsukebito ¥ cost.

### Verified non-items (closed — nothing to build)

- **Stablemate playoff-legality** (W AA7) — `resolvePlayoffs` already permits same-heya pairing, matching the real JSA kettei-sen exception.
- **`doubtedEntry` rikishi field** (W AA10) — V-DISPROVED: `_preBashoAssessment.rikishiAssessments` already persists `withdrawalRecommended` through the basho; the press reads it directly.

**Do not duplicate:** the 42-domain rules audit (code vs docs vs real JSA) lives in `docs/audit/rules-divergence-report.md` — consult it before planning rule work. The 2026-11-29 deferred batch (O8 yokozuna-count zero, mid-basho intai, chairman vote weighting, heckles) is resolved — historical detail in the pre-rewrite megaplan (git history) and the register.

---

## 4. Shipped workstream index

Recent workstreams get individual rows; older workstreams are grouped by era with their W-IDs kept inline for searchability. Full detail lives in the archived plans (§7) — never rewrite those.

### Recent (Dec-23 → Dec-24)

| Workstream | Scope | Source |
| --- | --- | --- |
| zero-TS6 migration | oxlint+tsrs replaces the entire eslint ecosystem; TS7 AST adapter (`scripts/audit/lib/ts7ast.ts`) for all scanner libs; ts-morph + stryker typescript-checker removed; `typescript@7.1.2` canonical; 265 newly-surfaced type-aware lint warnings fixed verbatim (none suppressed); react-compiler warnings 27→0; `react/exhaustive-effect-dependencies` enabled and burned 6→0 (`18903707c`). Terminal state: lint gate exit 0 zero findings repo-wide; 12,830 tests passing; guarded by `tests/unit/meta/noTs6Dependency.test.ts` + lint-config drift test | `archive/plan-28e26b6ce823ca03.md` (completion record inside); commits `9bbd8edba`…`18903707c` |
| perf / write-volume campaign | Per-day `BoutDayContext` replacing per-bout world scans in narrative beats (`83164c351`); bard multiset-mirrored anti-repetition lanes (`47d10a025`); incremental torikumi day index + hoisted swiss pool map (`e4c0eb5cd`); deferred entity search (`5af2e0706`); D6 minimal-patch conversions 1.59M → 23,427 leaves/week (−98.5%); D12 rivalry loop-carried delta accumulation (`96a9e5515`); rivalry heat-spike noise repair (`985675b94`). Test-first throughout (`a6ba90c4c` characterization/equivalence oracles) | `archive/plan-43714ae0040655f5.md`; backlog D6/D12 sections |
| D4 events relocation + program closure | Phase 1 events surface: structured-only event contract across the worker boundary, render-time text resolution, −19,997 bytes (`ab39a7e82`); program closed by user decision — bout relocation declined (`e9bf8df77`); capture/resolution machinery committed unwired as the documented path | `archive/plan-1fc6e2650ff47190-d4.md`; `docs/audit/d4-worker-bundle-audit.md` resolution section |
| e2e harness repairs | Type-complete standalone narrative world fixing the worldless-bout crash chain (siblinged exhibition pairs threw inside narrative generation and stalled onboarding); cultural seed v2→v30 realignment; stale search placeholder repair (`422ecab4a`). E2E green at HEAD | `archive/plan-ea229c055093c7be.md` |
| tsconfig review + hygiene | External tsconfig critique validated; `vitest/globals` scoping + Electron module isolation landed (`30ed12986`) | `archive/plan-41432472a2e937b7.md` |
| deps refresh | fast-check v5, zustand, vite/Babel plugin updates (`6dba53251` et al.) | commit sweep |

### Historical (grouped by era)

| Era | Workstreams (IDs inline) | Source |
| --- | --- | --- |
| Bout/torikumi foundational realism (Nov-17→18) | W0 bout-path harmonization · C+D honest mono-ii · W A playing hurt · W B juryo→makuuchi crossover · W E home region · W J venue/dohyo conditions · W F superlatives/records · W G grip PBP depth · W H family/school/practice bonds · W I degeiko · W K day-recap headlines · W L no-byes scheduling · W M grip-reputation/lifetime-ID/maezumo fixes | `archive/plan-af555887c15103ee.md` |
| Kyushu commentary campaign (Nov-18→29) | W N day-10 · W O day-11 · W P day-12 · W Q Kyushu-article beats · W Z days-13/14 · W AA day-15 + news digests (AA1–AA18, incl. youth dropout/illness pipeline, YDC variants, sekitori pressers) | `archive/plan-day10-kyushu.md`, `plan-day12-kyushu.md`, `plan-day13-14-kyushu.md`, `plan-day15-kyushu.md` |
| Dedup/harmonization | W S–Y dead parallels (loans/barrels, band/map triples), NPC/player parity consolidation | `archive/plan-af555887c15103ee.md` provenance |
| JSA realism v1→v2 | F1–F15 + A1–A12: kinboshi-hansoku exclusion, ginboshi both senses, mochikyukin, committee machinery — all landed or consciously deviated (§3) | `archive/plan-767fdce733b588d4.md` (superseded), `archive/plan-2aaf5befcc416c43.md`; `docs/audit/rules-divergence-report.md` |
| Search + oyakata + avatars + ID hygiene (Nov-18) | Global search buckets + WS7 gating; `/oyakata` directory; retired-avatar propagation; tombstone aged-out prospects | `archive/plan-a067c57ca8e4de02.md`, `plan-avatar-system-polish.md`, `plan-86f2a021cad4384b.md` |
| v20/v21 consolidation + calibration (Dec-19→20) | 441-file delta audit, 21 findings; foreign-pool region-key bridge + seeded search-oyakata (W R); 25-yr diagnostic calibration cycle v14→v15 | closeout detail in pre-rewrite megaplan (git history) + register |
| Torikumi realism | Measurement-driven torikumi/bout realism cycle (`scripts/sim/torikumi-realism-audit.ts`) | register + audit docs |
| e2e + pool cadence (Dec-20) | E2E smoke repair + fortnightly talent-pool refresh cadence | `archive/plan-c23c58f82727cbca.md` (superseded), `archive/plan-0bfa4497f7fafa38.md` |
| §3 impact composition (Dec-20) | Deep-union batch composition defect-class extinction — composition rules now canonical in AGENTS.md | `archive/plan-0a98b4a9d045d819.md` |
| Event presentation (Dec-20) | Central type+status presentation policy; edge closeout `dd8aa5ede` — superseded in part by D4 Phase-1 render-time resolution | `archive/plan-ff183a3f829e0a9c.md` |
| Test honesty program (Dec-22) | Positive-bare extinction, scanner/type-erasure/factory/invocation/existence arcs, mutation stages 1–2 | `archive/plan-1fc6e2650ff47190.md` (original), `archive/plan-2b0769737ef2baa5.md` (consolidated closeout) |
| Bout kimarite calibration (Dec-22) | D13 terminal arc: hiwaza collapse-predicate repair, per-leg substrate, terminal-mult solve; residuals → D18 | `archive/plan-89d78f3df6232a2b.md`; `docs/audit/d13-terminal-residuals.md` |
| Lifecycle throughput + training-culture calibration (Dec-24→26) | Residual-fixes campaign: W1 probe repair · W2 physio/injury cleanup · W3 retirement-consideration wiring (`retirement_consideration` → `pendingIntaiReason`) · W4 stress activation + canonical-age extinction · W5.0 attrition decomposition · W5.1 uniform basho-end retirement cadence (exposure-asymmetry extinction, 5.49%→11.87%) · W5.2 calibration to band (14.76% measured, ceiling-exposure semantics fix) · W5.3 population-metabolism verification (overshoot convergence, not erosion) · W6+W6.5 training-culture synthesis — tradition baseline + tenure-weighted personality imprinting, universal emergence writer, genesis culture init, negligence-with-teeth sanction texture (3.06 entries/yr, negligence entries live, exits complete) | `899d8b34a`·`22a603856`·`fde562c77`·`20e71cfe1`·`6a08f16b3`·`07b6c1b4a`·`b8b8f4561`·`61d681e9d`; `docs/audit/d24-attrition-decomposition.md`; backlog D24 RESOLVED |
| Hatsu-2027 interim-digest media campaign (Dec-26) | W AB0–AB14 — career-basho counter substrate + fast-rise records board (inclusive-ordinal semantics) · banzuke-day digest with kadoban/extremes/debutant classes + weight-drift/physique texture · signing announcements · practice-session simulator + honest keiko scorelines · seasonal minor illness · danpatsu scheduling/coverage (+ segment-channel persistence defect repair — wholesale read-modify-write) · funeral/tribute extended coverage · marriage-chain media extension · yokozuna belt renewal · committee pressers + season pledges/initiation · foreign-slot trainee queue (signing-gate routing, exclusion invariants, clearing/departure pipeline) · gyoji integrity + scandal pipeline | `archive/plan-hatsu2027-interim-digest.md`; backlog W AB residual deferrals — **DF follow-through complete Dec-28: all residuals resolved or measured-null** |
| Hatsu-2027 residual-deferral sweep (Dec-28) | DF1–DF15 — keiko-collision regression guard (already-extinct invariant) · offer-time trainee transparency (dialog preview + quota copy) · NPC trainee-queue cognition (single exceptional queue admission) · venue-affinity + rank-curse measured NULL (22,259-snapshot probe — no implementation, honesty preserved) · reflection/press-corps-awards/sansho-sweep texture · trophy presentation · museum exhibitions + Buddhist-cadence memorials at year-turn · where-are-they-now personId-tracked column · revenge-visit keiko · other-sports trainee departures · sumo-transcript skill refresh (mangles + digest coverage) | `docs/plans/deferred-sumo-backlog.md` resolution annotations; `scripts/sim/probe-venue-rank-memory.ts` |
| Session-plan sweeps (Dec-22, Dec-24) | Register consolidation, archive verification, D18–D21 registration (Dec-22); archive of six completed plans incl. `-d4` collision rename, D22 registration, priority repose (Dec-24) | `archive/plan-3a8b6d5b43753956.md` (Dec-22); this document + register (Dec-24) |

---

## 5. Institutional knowledge (validated gotchas worth keeping)

- **`sendCommand` drops non-tick commands while `pendingTick` is set** (`gameStore.ts:171-179`) — serialize e2e dispatches with `pendingTick` waits.
- **`page.goto` performs a full document reload** → autosave→deserialize→`RequireWorld` restore; `__BASHO_WORLD__` is briefly null during restore; `talentPool` round-trips wholesale via `SerializationService`.
- **Cross-pool candidate grafts must keep single pool membership** — `idIntegrity` flags a candidate listed in two pools.
- **`isSanyaku` covers Y/O/S/K** — "first cross into sanyaku" fires only once; tenure counters use explicit first-time-rank checks (`newRanks.ts`).
- **Test-mock surface traps:** search mocks need every bucket or `.map` crashes; router mocks need `useSearch`; `factoryDiscipline` meta-gate bans local `make*`/`create*` factory names — use the canonical fixtures in `tests/helpers/utils/factoryCore.ts`; `trainingState` must be a `Map`; never stub `window` under vmThreads.
- **`lint:commit` is the real gate** (pre-commit hook — now oxlint type-aware post zero-TS6); regenerate `docs/audit/test-timings.json` whenever test files are added/moved.
- **`AVATAR_VERSION` bump regenerates every stored face** — pixel-diff avatar tests are brittle-by-design — assert *where* output differs, not whole-map inequality.
- **Presenter/service projections must tolerate non-Map collections** — post-deserialize or partially-shaped worlds can reach projections with `world.heyas`/`world.rikishi`/`activeRikishiIds` absent or non-`Map`; guard with `x instanceof Map ? … : fallback`.
- **Determinism contract:** zero `Math.random`/`Date.now` in `src/engine`; seeded RNG only; world-RNG consumption is reviewable in every PR. Never change Map iteration order or seeded-RNG call order in perf work.
- **Equivalence proofs bound their fixture's state space** (D6 repair-semantics lesson, `eb35e3d3c`): byte-identical equivalence harnesses complement the full suite, never replace it — corrupted-state repair semantics were invisible to the harness and caught only by the full suite.
- **Exact historical prose is part of the game's soul** (user ruling, D4 closure 2026-12-23) — do not propose narrative-depth degradation as a cost-saving measure; surface the tradeoff instead.
- **Perf-gate S3 variance is infra noise** — 10–40% run-to-run on shared runners against a 15% threshold; verify across multiple runs before treating perf regressions as real (AGENTS.md).

---

## 6. Standing verification battery (applies to any future mega-plan phase)

`bun run type-check` (native TS7 `--build --force` — never `bunx tsc --noEmit`, a different compiler/config surface) · `bun run lint` / `bun run lint:commit` (oxlint `--type-aware`; the eslint ecosystem was removed in the zero-TS6 migration — do not reintroduce it) · `bun run lint:strict` for the zero-warning gate · `bun run build` · `bun run test` full fast suite + `bun run test:timings` regen for new test files · `bun run test:quality` ratchet (`test:quality:update` to regenerate intentionally) · determinism double-run (basho + year horizons, byte-identical) · `bun run test:slow` gates (lintStrict, knipGuard, circularDependency, orphan-audit, engineReviewerGate, commandSurfaceCoverage, simulationInvariants, headless-playthrough, bundleBudget — needs `bun run build` first; currently red, see §1 P0) · `bun run test:perf` adhoc · `bun run test:e2e:smoke` + `test:e2e:soak` for UI-touching work · `bun scripts/sim/diagnostic-25yr-sim.ts` when economy/promotion/scheduler semantics change · `typos` after editing docs/prose · `actionlint` after editing workflows · `shellcheck` after editing shell scripts.

Zero-TS6 invariant: nothing in the repo may depend on TypeScript 6 or the classic compiler API — no ts-morph, no `@typescript-eslint/*`, no `@stryker-mutator/typescript-checker` (the stale `stryker.config.mjs` plugin-listing was removed in D20.0 and is now guard-tested against reintroduction); AST tooling uses `scripts/audit/lib/ts7ast.ts`. Guarded by `tests/unit/meta/noTs6Dependency.test.ts`.

---

## 7. Archive manifest

| Archived file (this dir) | Era | Final status | Where its output lives |
| --- | --- | --- | --- |
| `archive/plan-af555887c15103ee.md` | Nov-17 | All workstreams shipped | §4 bout/torikumi era row |
| `archive/plan-767fdce733b588d4.md` | Nov-17 | Superseded — F-items shipped via 2aaf5 | `docs/audit/rules-divergence-report.md`; §3 |
| `archive/plan-2aaf5befcc416c43.md` | Nov-18 | COMPLETE (all P0–P3) | `docs/audit/rules-divergence-report.md`; §3 deviations |
| `archive/plan-a067c57ca8e4de02.md` | Nov-18 | Executed + verified | §4 search/oyakata row |
| `archive/plan-day10-kyushu.md` | Nov-18 | Executed (`8473ad78`+`2548085f`) | §4 Kyushu row (W N) |
| `archive/plan-avatar-system-polish.md` | Nov-18 | Executed (`81c1ee15`) | §4 search/avatar row |
| `archive/plan-86f2a021cad4384b.md` | Nov-18 | Executed — verification pass | §4 search row (verify) |
| `archive/plan-day12-kyushu.md` | Nov-20 | Executed (`223622ed`) | §4 Kyushu row (W P) |
| `archive/plan-day13-14-kyushu.md` | Nov-20 | Executed (`88d2f8fd`+`b590b051`) | §4 Kyushu row (W Z) |
| `archive/plan-c23c58f82727cbca.md` | Dec-20 | Superseded by 0bfa4497 — early fixes landed | §4 e2e + pool cadence row |
| `archive/plan-0bfa4497f7fafa38.md` | Dec-20 | COMPLETE — cadence + harness + autosave waits | §4 e2e + pool cadence row |
| `archive/plan-0a98b4a9d045d819.md` | Dec-20 | COMPLETE — impact-composition extinction | §4 impact composition row; AGENTS.md composition rules |
| `archive/plan-ff183a3f829e0a9c.md` | Dec-20 | COMPLETE incl. edge closeout (`dd8aa5ede`) | §4 event presentation row |
| `archive/plan-day15-kyushu.md` | Nov-29 | W AA day-15 + digests (AA1–AA18) shipped | §4 Kyushu row (W AA) |
| `archive/plan-1fc6e2650ff47190.md` | Dec-22 | COMPLETE — original test-honesty source plan, absorbed into the consolidated closeout | §4 test honesty row |
| `archive/plan-2b0769737ef2baa5.md` | Dec-22 | COMPLETE — consolidated closeout of the five workstream plans | §4 test honesty row; backlog D19/D20/D21 + nonNull watch |
| `archive/plan-89d78f3df6232a2b.md` | Dec-22 | COMPLETE — hiwaza/susotori/per-leg substrate + terminal-mult solve | §4 kimarite calibration row; backlog D18 |
| `archive/plan-hatsu2027-interim-digest.md` | Dec-26 | COMPLETE — W AB0–AB14 all shipped test-first; determinism byte-identical year horizon, zero FATALs | §4 Hatsu-2027 row; backlog W AB residual deferrals |
| `archive/plan-3a8b6d5b43753956.md` | Dec-22 | COMPLETE — session-plan sweep; D18–D21 registered | §4 sweeps row; register sweep sections |
| `archive/plan-43714ae0040655f5.md` | Dec-23 | COMPLETE — per-bout narrative scan removal + toolchain refresh; all five impl commits in ancestry (`83164c351`/`47d10a025`/`e4c0eb5cd`/`5af2e0706` + test-first `a6ba90c4c`) | §4 perf/write-volume row |
| `archive/plan-ea229c055093c7be.md` | Dec-23 | COMPLETE — worldless-bout standalone narrative world + harness repairs (`422ecab4a`); e2e green at HEAD | §4 e2e harness repairs row |
| `archive/plan-41432472a2e937b7.md` | Dec-23 | COMPLETE — tsconfig review validated; hygiene landed (`30ed12986`) | §4 tsconfig row |
| `archive/plan-28e26b6ce823ca03.md` | Dec-24 | COMPLETE — zero-TS6 migration, all phases, all gates green (completion record inside) | §4 zero-TS6 row |
| `archive/plan-1fc6e2650ff47190-d4.md` | Dec-23 | CLOSED — D4 narrative-relocation design: events phase landed, bout relocation declined by user decision 2026-12-23. **Filename note:** archived with the `-d4` suffix because `plan-1fc6e2650ff47190.md` already exists in this archive as the *different* original test-honesty plan (different SHA) — collision-safe rename, no history rewrite | §4 D4 closure row; `docs/audit/d4-worker-bundle-audit.md` resolution |
