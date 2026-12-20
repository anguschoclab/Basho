# Bug Registry — v22 Deep-Dive

> Live registry. 47 fresh findings from the 2026-12-01 parallel five-domain
> sweep (state/worker/UI seam, UI honesty, bout/lifecycle, economy/governance,
> generation/persistence/tick) + 2 v20 carryovers.
>
> **Last verified:** 2026-12-19 against commit
> `00984b6bbef3274acdaede2a536c8ae119d64bc8` (the worktree was clean before
> this documentation edit).
>
> **Corrective revision:** the previous draft contradicted itself — its header
> claimed “32 of 49 FIXED … 17 open” while §1 claimed “49 FIXED … 0 open” —
> and several disposition rows overclaimed completion. This revision re-audits
> the 49 existing items against current source and tests. No new findings are
> added here.
>
> **Supersedes:** `bug-registry-v21.md` — archived to
> `docs/audit/archive/bug-registry-v21.md` (2026-12-01); all v21 items landed.
> Older registries are frozen history.

Severity (v16 convention): **P0** data loss/corruption/player-visible
breakage · **P1** incorrect simulation semantics · **P2** UI lies/dead
controls · **P3** debt/latent/polish.

Status convention used here:

- **FIXED** — current implementation matches the closing contract. The
  evidence column distinguishes behavioral/source-contract pins from direct
  source inspection; lack of a dedicated pin is called out where relevant.
- **PARTIAL** — part of the reported defect was fixed, but a residual
  in-scope user-visible or simulation defect remains.
- **OPEN** — no meaningful fix landed. No v22 item is currently in this
  category.

## §1 Verified status and prioritized residual queue

**Current count: 45 FIXED · 4 PARTIAL · 0 wholly unfixed.**
Actionable residual queue: **0 P0 · 1 P1 · 3 P2 · 0 P3.**

Severity normalization retained from the prior pass: V22-43 is a fixed P0,
V22-34 a fixed P1, V22-14/15/16 are P2-class UI-honesty items, and
V22-46/47 are fixed P3s. The new reassignments in this revision are V22-30
P3→P1 (it produces incorrect economic settlement, not merely a narrow display
edge case) and V22-19 P2→P3 (the remaining snake_case residue is visible
polish, not a false fact or dead control).

Order is current severity, then trigger frequency × blast radius. Only rows
with residual work appear in this queue.

| # | ID | Current priority | Residual defect | Evidence | Close condition |
| --- | --- | --- | --- | --- | --- |
| 1 | V22-30 | **P1** (re-prioritized from P3) | Kenshō metadata and settlement still diverge for one cross-division orientation. `applyStakesAndKensho` now awards envelopes when either side is makuuchi, but `onBoutResolvedEconomics` still returns unless the **east** rikishi is makuuchi. A juryū east / makuuchi west bout can therefore display or record envelopes without paying the cash/retirement split. | `src/engine/bout/resolution/stakes.ts:135-138` vs `src/engine/economy/economics.ts:50-51`; the orientation remains reachable in leftover cross-division pairings through `assignSides` (`src/engine/matchmaking/MatchmakingPhases.ts:129-150`, consumed by `src/engine/calendar/torikumiHelpers.ts:383-387`) | Use the same either-side makuuchi predicate in settlement and add payout integration pins for both cross-division orientations — especially juryū-east/makuuchi-west, where metadata is already pinned but settlement currently drops. |
| 2 | V22-17 | **P2** | The fabricated backwards history is gone, but the remaining forward projection is still not honest enough: W+1/W+2 are clamped at zero even though negative funds are real simulation states, and the chart renders actual plus projected values as one solid series. The word “proj.” appears only inside a tooltip. | `src/hooks/useFinancesData.ts:25-35`; `src/components/dashboard/FinancesWidget.tsx:49-77` | Visually separate actual and projected segments (for example split/dashed/desaturated projection) and either render negative projections honestly or explicitly label the zero-floor assumption. |
| 3 | V22-20 | **P2** | The two originally cited sponsor surfaces now share `SPONSOR_TIER_LABELS`, but sponsor tier copy still contradicts across screens because `SponsorContractsPanel` keeps a local table: T2 Established vs canonical Notable, T3 Major vs Prominent, T4 National vs Major, T5 Prestige vs Elite. | `src/components/economy/SponsorContractsPanel.tsx:14-21`; `src/constants/ui/labels.ts:134-142`; current source-contract pin only scans the two already-fixed surfaces | Make every sponsor surface consume the canonical labels and widen the source-contract pin to cover all sponsor UI files. |
| 4 | V22-21 | **P2** | The dashboard widget was corrected, but the Global Cup page still hardcodes a five-day round schedule (“Day 1 & 2”, “Day 3 & 4”, “Day 5”) even though the cup is initialized at the year boundary and advanced by the weekly off-season pipeline. | `src/components/economy/GlobalCupSections.tsx:25-46`; `src/engine/tick/phases/phase06_yearly_boundary.ts:48-53`; `src/engine/tick/phases/phase_global_cup.ts`; `src/components/dashboard/GlobalCupWidget.tsx:24-30` | Derive schedule copy from real cup/calendar state or remove the unverifiable day claims. |

Scope note: V22-20 is counted **PARTIAL** under a
defect-class standard. If each row were scoped only to the exact lines cited
in the first audit, some could be closed; that narrower reading would leave
the same user-facing defect visible elsewhere and is not useful as a registry
verdict.

## §2 Master disposition matrix

Commit hashes are provenance where the prior registry recorded them; they are
not themselves proof of current health. “Targeted green” means the five-file
v22 regression command in §4 passed on 2026-12-19.

### §2a state/worker/UI seam items

| ID | Status | Current verification |
| --- | --- | --- |
| V22-01 — mid-tick save-load race | FIXED | `useWorkerSync` tracks UI revision and drops stale worker worlds instead of reverting a newer imported save; pins in `tests/unit/state/v22WorkerLoadSync.test.ts` (targeted green). Landed in `0eaca18da`. |
| V22-02 — sync commands dropped mid-tick | FIXED | `SYNC_WORLD` bumps `uiWorldRevision` without resetting phase, and `updateWorld` + `syncWorld` retry until the worker receives the current world; reducer/retry pins in `v22WorkerLoadSync.test.ts` (targeted green). Landed in `c8b7b0f19`. |
| V22-03 — action queue counted rival/expired invitations | FIXED | `actionQueue` now counts only player-heya, unexpired invitations; boundary/rival/expired pins in `tests/unit/presenters/actionQueue.test.ts`. Landed in `5fb59f595`. |
| V22-04 — recap kinboshi disappeared after `currentBasho` cleared | FIXED | `eventProjections` and recap projections fall back to persisted `BashoResult.keyBouts`; pins in `tests/unit/presenters/eventProjections.test.ts` and `tests/unit/presenters/recapProjections.test.ts`. |
| V22-05 — exhibition commands ungated/non-canonical | FIXED | Worker ownership and payload-consistency gates prevent accepting/declining rival invitations; invitation removal uses impact writes. Pins in `tests/unit/engine/worker/v22CommandSeams.test.ts` (targeted green). |
| V22-06 — governance/media commands could resolve rival rulings | FIXED | Worker and service guards scope pending crises/rulings to their addressed heya; rival-ruling and unprompted-registry pins in `v22CommandSeams.test.ts` (targeted green). |
| V22-07 — succession forceable on any heya | FIXED | `TRIGGER_SUCCESSION` is ownership-gated; rival no-op pin in `v22CommandSeams.test.ts` (targeted green). |
| V22-08 — retirement no-op in player-less worlds | FIXED | Undefined `playerHeyaId` intentionally follows the unguarded tooling convention; historical-archive pin in `v22CommandSeams.test.ts` (targeted green). |
| V22-09 — dead in-place diet presenter mutator | FIXED | `setHeyaDietAction`/dead presenter mutation exports are gone; source-contract pin in `tests/unit/engine/economy/SponsorContractService.hints.test.ts`. |
| V22-10 — MatchDayViewer dead props | FIXED | Unused simulation/control/highlight/player-id props are absent from the current component interface and callers (`src/components/basho/MatchDayViewer.tsx:49-57`). Render/API coverage exists in `tests/unit/components/game/MatchDayViewer.test.tsx`, but no dedicated source-contract pin for those removed prop names was found. |
| V22-11 — training state used `syncWorld` | FIXED | `SET_TRAINING_STATE` uses digest synchronization rather than world-only sync; source/behavior pin in `v22CommandSeams.test.ts` (targeted green). |
| V22-12 — exhibition rikishi selection unvalidated | FIXED | Explicit and automatic selections must belong to the invited heya and satisfy `requiresRank`; foreign/low-rank pins in `v22CommandSeams.test.ts` (targeted green). |
| V22-13 — care toasts fired on dropped commands | FIXED | Effort/physio toasts require an accepted `sendCommand` result; dropped/accepted pins in `tests/unit/components/rikishi/RikishiCarePanelSections.test.tsx`. |

### §2b UI-honesty items

| ID | Status | Current verification |
| --- | --- | --- |
| V22-14 — fabricated attendance chrome | FIXED | Attendance UI is conditional: no attendance section when no persisted summary exists, exact recorded figures when one does. Pins in `tests/unit/components/almanac/PastBashosTab.test.tsx`. Note: the correct current contract is conditional rendering, not the older row’s simplified “stat removed” description. |
| V22-15 — fake founding year from id slice | FIXED | Established row is hidden when `foundedYear` is absent; genesis uses the deterministic non-RNG backfill. Pins in `tests/unit/components/HeyaPreview.test.tsx` and `tests/unit/engine/generation/rosterTargets.test.ts`. Landed in `5fb59f595`. |
| V22-16 — absolute week mislabeled as countdown | FIXED | `weeksRemaining` is computed as `expiresAtWeek - world.week`, zero means “expires this week”, and dead letters are filtered. Pins in `tests/unit/presenters/exhibitionProjections.test.ts` and `tests/unit/components/basho/JungyoInvitationCard.test.tsx`. Landed in `5fb59f595`. |
| V22-17 — finance sparkline fabrication/projection honesty | **PARTIAL** | Backcast fixed; zero-clamping and visually indistinct projection remain. See §1 row 2. |
| V22-18 — invented intraday phase chrome | FIXED | Morning/Afternoon/End-of-Day copy is absent from the top navigation; pin in `tests/unit/components/layout/TopNavBar.test.tsx`. |
| V22-19 — user-facing `East_Asia` snake_case | FIXED | Region-label formatting is centralized at the boundary: `projectExhibitions` emits display copy in the DTO (covers `ExhibitionInvitationsPanel` + `JungyoInvitationCard`), `GlobalStrategicHubSections.InfluenceCard` formats presence keys at render, and all ten engine-composed event strings in `WorldCircuitService`/`manageAcademy` (invitation cards, exhibition result reason, academy unlock/established copy, style-drift detail, academy investment reason) format at composition. Machine data fields stay raw enum keys. Pins: `tests/unit/presenters/exhibitionProjections.test.ts`, `tests/unit/pages/RegionalHubPage.test.tsx` (end-to-end through the real projection), `tests/unit/components/stable/GlobalStrategicHubSections.test.tsx`, six engine-copy pins in `tests/unit/engine/systems/worldCircuit/WorldCircuitService.test.ts`. Adjacent fixed defect: the International Pipeline filter in `useGlobalStrategicDerived` used raw country keys against exhibition-region presence, hiding every non-Mongolia/Georgia foreign candidate — now uses canonical `resolveForeignRegionalPresence` (pins in `tests/unit/hooks/useGlobalStrategicDerived.test.tsx`). |
| V22-20 — sponsor tier-label contradiction | **PARTIAL** | Two original surfaces fixed; `SponsorContractsPanel` still contradicts canonical labels. See §1 row 3. |
| V22-21 — hardcoded Global Cup schedule copy | **PARTIAL** | Widget copy fixed; page sections still hardcode false day windows. See §1 row 4. |
| V22-22 — dossier fallbacks fabricated facts | FIXED | Unknown PA/origin/side/rank now render `—` or omit the row instead of invented “average”/“East”/“Japan” facts. Unknown-PA pin in `tests/unit/components/OpponentScoutingTab.test.tsx`; current source inspected at `src/components/scouting/OpponentScoutingSections.tsx:116-130`, `src/components/menu/HeyaPreviewSections.tsx:151-165`, `src/components/menu/RikishiDetailDialogSections.tsx:136-141`, and `src/components/dashboard/KenshoManagementWidget.tsx:112-117`. |
| V22-23 — numeric stat blocks in proportional display type | FIXED | Sweep completed to zero scanner violations: 34 sites across 20 files converted to `font-mono tabular-nums` (stat values, counts, yen totals, records, h2h wins, leaderboard ordinals, compare scores). The `numeric-in-display-font` rule in `scripts/audit/designScan.ts` was strengthened first — it empirically missed all 14 real violation shapes (bare camelCase, member chains, formatter calls, optional chaining) — so the designBible gate now mechanically guards the sweep. Documented exceptions verified legitimate: the rank watermark (`RikishiDetailDialogSections.tsx:38`) is decorative text, not numeric. Gate: `tests/unit/audit/designBible.test.ts` green (3/3). |

### §2c bout/matchmaking/lifecycle items

| ID | Status | Current verification |
| --- | --- | --- |
| V22-24 — san’yaku allowance zeroed by patronage | FIXED | `concludeBasho` progressively resolves allowance, patronage, and mochikyūkin writes; composition pin in `tests/unit/engine/consolidation/v22Regressions.test.ts` (targeted green). Landed in `ba8c21904`. |
| V22-25 — belt counter scaled signed torque advantage | FIXED | Countering reduces the non-countering side’s torque term before differencing; magnitude pin in `tests/unit/engine/consolidation/v22OpenRegressions.test.ts` (targeted green). |
| V22-26 — lower-division kachi-koshi dead/mislabeled | FIXED | Priority/drama now fire on `EIGHTH_BOUT_DAY` (day 13), with positive day-13 and negative day-7 pins in `v22OpenRegressions.test.ts` (targeted green). |
| V22-27 — upset compared `rankNumber` only | FIXED | Shared rank-position comparator handles cross-division and cross-tier cases in result building and mono-ii flips; pins in `v22OpenRegressions.test.ts` (targeted green). |
| V22-28 — hansoku flips hardcoded upset | FIXED | Upset is recomputed from relative rank; lower/higher-ranked victim pins in `tests/unit/engine/bout/foulReview.test.ts`. |
| V22-29 — playoff advanced/crowned missing rikishi | FIXED | Missing-pair path advances only the present rikishi in either orientation; pin in `tests/unit/engine/consolidation/v22P3Regressions.test.ts` (targeted green). |
| V22-30 — east-side-only kenshō gate | **PARTIAL** | Metadata gate fixed either-side; money settlement remains east-only. See §1 row 1. |
| V22-31 — contender posture scanned flat cross-division standings | FIXED | Contender comparison is scoped to the entrant’s division; pin in `v22P3Regressions.test.ts` (targeted green). |

### §2d economy/governance/legacy items

| ID | Status | Current verification |
| --- | --- | --- |
| V22-32 — `runElections` after every basho | FIXED | `runPostBashoResolution` no longer calls elections; the biennial yearly-boundary path is canonical. Not-called pin in `tests/unit/engine/core/SimulationRunner.test.ts`; surface pin in `tests/unit/audit/governance-surface.test.ts`. Landed in `d048dcb7b`. |
| V22-33 — ichimon bailout minted money from deleted heya | FIXED | `escalateDistressRescue` gates both receiver and benefactors against queued `deletedEntities`; zero-gift pin in `v22Regressions.test.ts` (targeted green). Landed in `d2208144b`. |
| V22-34 — heir-loan ghost roster resurrection | FIXED | Donor/receiver roster writes read queued `heyaUpdates.rikishiIds`; two-loan pin in `v22Regressions.test.ts` (targeted green). Landed in `9345c968d`. |
| V22-35 — elections read frozen pre-succession world | FIXED | Yearly boundary resolves the queued succession batch before `runElections`; successor-director pin in `v22OpenRegressions.test.ts` (targeted green). |
| V22-36 — retired sanyo elders kept caucus votes | FIXED | `computeClanElectorate` counts active stockless elders and excludes retired elders; pin in `v22OpenRegressions.test.ts` (targeted green). |
| V22-37 — committee vote tally inverted at cap | FIXED | Dissent is minority-capped and recorded in `votesAgainst`; positive and negative discretion-cap pins in `v22OpenRegressions.test.ts` (targeted green). |
| V22-38 — chaired legends counted as available heirs | FIXED | `planHeirLoans` excludes legends already holding another chair and selects a real donor heir; pin in `v22OpenRegressions.test.ts` (targeted green). |
| V22-39 — Global Cup bracket object mutation | FIXED | `advanceTournament` clones bracket entries before resolution; input-world immutability pin in `tests/unit/engine/economy/globalCupImmutability.test.ts`. |
| V22-40 — mochikyūkin schedule ambiguity | FIXED | Implementation semantics are now explicit and intentional: payouts occur in post-basho even months (2/4/6/8/10/12); stale zero-indexed comment/test inputs corrected. Current contract visible at `src/engine/economy/MochikyukinService.ts:96-105`; payout tests in `tests/unit/engine/economy/mochikyukinPoints.test.ts`. |
| V22-41 — same-heya myoseki self-buyback burned money | FIXED | Canonical `buyMyoseki` no-ops self-purchase and same-heya purchase; `leaseMyoseki` also blocks self-lease, and the weekly tick skips same-heya rent movement. Pins in `tests/unit/audit/dedup-characterization.test.ts` and `tests/unit/engine/governance/myosekiTrading.test.ts`. |
| V22-42 — tenure re-promotion double count | FIXED | Durable `careerPeakRank` is honored by tenure accumulation and serialized with rikishi; returning-ōzeki pin in `v22P3Regressions.test.ts` (targeted green). |

### §2e generation/persistence/tick items

| ID | Status | Current verification |
| --- | --- | --- |
| V22-43 — tick-driven basho start never scheduled Day 1 | FIXED | `phase00_preflight` merges `ensureRollingTorikumi` into the pre-basho → active-basho transition; day-1 pin in `v22Regressions.test.ts` (targeted green). Landed in `bbd2bb479`. |
| V22-44 — jungyo stale economics spread | FIXED | Exhibition simulation re-reads live rikishi before stipend/attendance/fatigue writes; live-base pin in `v22Regressions.test.ts` (targeted green). Landed in `e7606b3c6`. |
| V22-45 — fast advance skipped basho daily micro | FIXED | `advanceDaysFast` keeps daily micro effects during `active_basho`; fast/stepped fatigue-equivalence pin in `v22OpenRegressions.test.ts` (targeted green). |
| V22-46 — `reenteredOnDay` never serialized | FIXED | Field round-trips through `SerializedBashoState` and the codec; pins in `tests/unit/engine/persistence/kinboshiSerialization.test.ts` and `tests/unit/engine/bout/boutNarrative.dayEleven.test.ts`. Landed in `5fb59f595`. |
| V22-47 — matchmaking favor leaked past day 1 | FIXED | Override is cleared as day 1 ends, re-exported through tick passthrough diffing, and mid-basho `matchmaking_avoid` purchases are refused; pins in `tests/unit/engine/tick/phases/phase01_basho_bouts.test.ts`, `tests/unit/engine/basho/morningOfDay.test.ts`, and `tests/unit/engine/governance/GovernanceService.test.ts`. Landed in `5fb59f595`. |

### §2f carried-forward items

| ID | Status | Current verification |
| --- | --- | --- |
| V20-E20 — autosim lacked player-side morning kyūjo parity | FIXED | `TournamentSimulator` enters `active_basho` internally and runs autonomous morning decisions for player-owned entrants; balanced-policy withdrawal pin in `tests/unit/engine/simulation/tournamentSimulator.harmonization.test.ts`. |
| V20-D1 — `KENSHO_SPLIT.jsaFee` unconsumed | FIXED | `KENSHO_AMOUNT_PER_ENVELOPE` derives from cash + retirement + JSA fee; settlement credits winner cash/retirement and leaves the JSA fee out of heya income. Behavioral and source pins in `tests/unit/engine/economy/kenshoSplit.test.ts`. |

## §3 Systemic hazards still worth watching

These are latent defect classes, not additional v22 queue items:

- **`mergeImpacts` shallow same-entity merges.** Nested objects such as
  `economics` can still be wholesale-replaced when two impacts write the same
  entity without progressive resolution. The loss-warning instrumentation in
  `src/engine/core/impactMerge.ts` helps detect this, but it is not a deep
  merge. V22-24/V22-44 are fixed instances, not proof the class is extinct.
- **Whole-object `worldFields` replacement remains last-wins.** In
  particular, `ageStaff` still writes the whole staff map at the yearly
  boundary (`src/engine/tick/phases/phase06_yearly_boundary.ts`). A future
  same-pass staff writer can be clobbered.
- **Frozen-base/snapshot reads.** The queued-write/queued-deletion read
  pattern fixed V22-33/34/35/38/44 in their instances, but any new batch loop
  over scarce mutable pools needs the same scrutiny.
- **Flat cross-division standings.** Known consumers were division-scoped,
  but any new min/max/leader calculation over flat `basho.standings` should
  be treated as suspicious by default.

## §4 Verification performed on 2026-12-19

Verification base: `00984b6bbef3274acdaede2a536c8ae119d64bc8`.

### Targeted v22 pins — PASS

```bash
bun run test tests/unit/engine/consolidation/v22Regressions.test.ts \
  tests/unit/engine/consolidation/v22OpenRegressions.test.ts \
  tests/unit/engine/consolidation/v22P3Regressions.test.ts \
  tests/unit/engine/worker/v22CommandSeams.test.ts \
  tests/unit/state/v22WorkerLoadSync.test.ts
```

Result: **5 files passed · 34 tests passed**.

### Full fast suite — RED for meta hygiene gates, not v22 behavior

`bun run test` result: **1,314 files passed / 2 failed (1,316 total)**;
**12,134 tests passed / 3 failed / 1 skipped (12,138 total)**.

The three failures are all meta/baseline gates:

- `tests/unit/meta/factoryDiscipline.test.ts` — one new local factory in
  `unit/components/narration.test.ts`, plus stale allowlist entries for
  `unit/audit/rngDeterminism.test.ts` and
  `unit/pages/HistoryDashboard.retiredSummary.test.tsx`.
- `tests/unit/meta/testQualityRatchet.test.ts` — committed test-quality
  baseline no longer matches the current test tree.

No v22 behavioral regression file failed. These meta failures do not prove a
v22 regression, but they do mean the repository cannot currently claim a
clean fast-suite gate.

### Typecheck — RED outside the v22 surface

`bun run type-check` currently fails with duplicate TS2352 reports at
`scripts/measure/bench-autosim-hash.ts:36` (`WorldState` cast to an
`EvRecord` event-log shape). This is outside the v22 items in this registry,
but it means “FIXED” above must not be read as “the whole repo gate is
green.”

## §5 Registry/documentation hygiene notes

- `tests/unit/engine/consolidation/v22OpenRegressions.test.ts` still has a
  stale header describing its cases as OPEN bugs expected to fail. The tests
  are now green regression pins and should not be weakened; the header is
  historical RED-first language, not current status.
- `tests/unit/engine/consolidation/v22Regressions.test.ts` also uses
  RED-first historical language. That is acceptable as implementation history
  but should not be copied into status reporting.
- The prior version of this registry left the §1 queue and several detail
  tables empty while claiming full completion. This revision makes the
  actionable queue and disposition matrix explicit so those claims can be
  checked.

## §6 Historical landing batches and re-baseline warning

Recorded provenance from the prior registry:

- 2026-12-01 top batch: V22-43 `bbd2bb479`, V22-32 `d048dcb7b`, V22-24
  `ba8c21904`, V22-44 `e7606b3c6`, V22-33 `d2208144b`, V22-34 `9345c968d`,
  V22-01 `0eaca18da`, V22-02 `c8b7b0f19`.
- 2026-12-02 batch `5fb59f595`: V22-03, V22-14, V22-15, V22-16, V22-46,
  V22-47.
- Later waves were marked only as “current batch” in the prior registry; no
  commit provenance is invented here.

**Re-baseline warning remains valid:** V22-43 invalidated every pre-2026-12-01
headless diagnostic. Prior 25-year numbers (rank distributions, earnings,
promotion velocity, upset rates) were measured on 14-day makuuchi tournaments;
post-fix bashos fight 15 makuuchi bout-days and are not directly comparable.
