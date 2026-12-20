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

**Current count: 47 FIXED · 0 PARTIAL · 0 wholly unfixed** (all V22-01
through V22-47; the prior revision's “45 FIXED · 4 PARTIAL” summed to 49
against a 47-row matrix — an arithmetic slip, since corrected by counting
the rows themselves).
Actionable residual queue: **0 P0 · 0 P1 · 0 P2 · 0 P3 — the queue is empty.**

The final four residual rows closed in the 2026-12-20 batch: V22-30 (shared
either-side kenshō eligibility predicate consumed by metadata and
settlement), V22-17 (canonical debt-floor forward projection with visually
separated recorded/projected series), V22-20 (sponsor vertical slice —
canonical digest fields, truthful open-ended representation, correct
active/expired/departed derivation, canonical kōenkai keying, genesis mirror
invariant, week-unit `startedAtTick`, mirror-consistent renewal, all-surface
canonical labels), and V22-21 (truthful Global Cup cadence copy plus
completed-cup visibility through one shared viewability predicate). Evidence
is on each §2 row.

Severity normalization retained from the prior pass: V22-43 is a fixed P0,
V22-34 a fixed P1, V22-14/15/16 are P2-class UI-honesty items, and
V22-46/47 are fixed P3s. V22-30 was re-prioritized P3→P1 before its fix
because it produced incorrect economic settlement, and V22-19 P2→P3 before
its fix because the remaining snake_case residue was visible polish.

No rows have residual work; the prioritized queue table is removed rather
than left as an empty shell.

## §2 Master disposition matrix

Commit hashes are provenance where the prior registry recorded them; they are
not themselves proof of current health. “Targeted green” means the five-file
v22 regression command in §4 passed on 2026-12-20.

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
| V22-17 — finance sparkline fabrication/projection honesty | FIXED | Forward projection is now canonical and honest: W+1 is the FinanceCalculator-produced `finances.nextFunds` verbatim (debt floor and negative states preserved), W+2 chains one more weekly calculation forward from it, and with no weekly breakdown available the series stays flat at current funds instead of inventing a trend. The widget visually separates the single recorded Now point (solid ReferenceDot) from the forward recurring-model line (dashed/desaturated Area) with a visible legend and explicit tooltip language (“recorded balance” vs “projected — recurring weekly model”). Negative/debt-floor pins in `tests/unit/hooks/useFinancesData.test.tsx`; visual-contract pins (dashed forward Area, zero ReferenceLine, Now ReferenceDot, tooltip truth labels, legend copy) in `tests/unit/components/dashboard/FinancesWidget.test.tsx`; canonical-source architecture pins in `tests/unit/audit/economy-surface.test.ts`. |
| V22-18 — invented intraday phase chrome | FIXED | Morning/Afternoon/End-of-Day copy is absent from the top navigation; pin in `tests/unit/components/layout/TopNavBar.test.tsx`. |
| V22-19 — user-facing `East_Asia` snake_case | FIXED | Region-label formatting is centralized at the boundary: `projectExhibitions` emits display copy in the DTO (covers `ExhibitionInvitationsPanel` + `JungyoInvitationCard`), `GlobalStrategicHubSections.InfluenceCard` formats presence keys at render, and all ten engine-composed event strings in `WorldCircuitService`/`manageAcademy` (invitation cards, exhibition result reason, academy unlock/established copy, style-drift detail, academy investment reason) format at composition. Machine data fields stay raw enum keys. Pins: `tests/unit/presenters/exhibitionProjections.test.ts`, `tests/unit/pages/RegionalHubPage.test.tsx` (end-to-end through the real projection), `tests/unit/components/stable/GlobalStrategicHubSections.test.tsx`, six engine-copy pins in `tests/unit/engine/systems/worldCircuit/WorldCircuitService.test.ts`. Adjacent fixed defect: the International Pipeline filter in `useGlobalStrategicDerived` used raw country keys against exhibition-region presence, hiding every non-Mongolia/Georgia foreign candidate — now uses canonical `resolveForeignRegionalPresence` (pins in `tests/unit/hooks/useGlobalStrategicDerived.test.tsx`). |
| V22-20 — sponsor tier-label contradiction | FIXED | Repaired as a vertical slice beyond the original label scope. `sponsorProjection` now emits canonical digest fields with composite `targetType:targetId` cache keys reading only the `heya:<playerHeyaId>` bucket, `weeksRemaining` typed `number \| null` (null = open-ended), and total T5→T0 ordering. `useSponsorsDerived` treats open-ended relationships as active, keys kōenkai through `heya.koenkaiId` never the heya id, and derives departures via canonical `departedHeyaId`. The genesis mirror is restored — `mirrorKoenkaiMembershipsIntoSponsors` runs once in WorldFactory after the kōenkai loop (probe evidence: 186 sponsor-side relationships = 186 kōenkai memberships in a fresh world), and `startedAtTick` is normalized to week units across genesis/mutations/renewal. Renewal writes are mirror-consistent in both directions. All sponsor surfaces (ContractsPanel, HubSections, SatisfactionChart, RecruitmentWidget) consume canonical `SPONSOR_TIER_LABELS`, and the widened source-contract sweep pins this. Pins: `tests/unit/presenters/projections/sponsorProjection.test.ts`, `tests/unit/hooks/useSponsorsDerived.test.tsx`, mirror + unit-normalization pins in `tests/unit/engine/economy/SponsorshipService.test.ts`, renewal mirror pin in `tests/unit/engine/economy/SponsorContractService.test.ts`, surface sweep in `tests/unit/audit/sponsors-surface.test.ts`, payload/behavior pins in `tests/unit/components/economy/SponsorContractsPanel.behavior.test.tsx` and the rebuilt `GamePanelsEmptyState.test.tsx`. Incidental hygiene: the SponsorshipHub renewal-window/static-badge copy was corrected in passing (not a new registry item). |
| V22-21 — hardcoded Global Cup schedule copy | FIXED | The fabricated five-day round windows (“Day 1 & 2”, “Day 3 & 4”, “Day 5”), the `世界大相橲` typo, and the hardcoded Ryōgoku Kokugikan venue (the cup state carries no venue field) are removed from `GlobalCupSections`; cadence copy is truthful about the weekly off-season pipeline. The stats-bar progress now derives from bracket state (`winnerRikishiId`) instead of invented numbers. The deeper defect — completed inactive cups invisible everywhere — is fixed through one shared exported viewability predicate (`isGlobalCupViewable` in `globalCupProjections.ts`) consumed by the projection, `GlobalCupPage`, and `GlobalCupWidget`, so `phase: "complete", isActive: false` cups render on all three surfaces. Pins: `tests/unit/presenters/projections/globalCupProjections.test.ts`, `tests/unit/components/dashboard/GlobalCupWidget.test.tsx`, `tests/unit/pages/GlobalCupPage.test.tsx`, copy/format pins in `tests/unit/audit/globalcup-surface.test.ts`. |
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
| V22-30 — east-side-only kenshō gate | FIXED | One shared exported predicate `isKenshoEligibleBout(east, west, isDraw)` (decisive bout AND either side makuuchi) in `KenshoService.ts` is now consumed by both the metadata path (`applyStakesAndKensho` in `bout/resolution/stakes.ts`) and the money settlement path (`onBoutResolvedEconomics` in `economy/economics.ts`), so the juryū-east/makuuchi-west orientation pays out exactly as the makuuchi-east/juryū-west orientation does. Orientation × winner payout matrix pins (cash and retirement split, both cross-division orientations, ineligibility controls) in `tests/unit/engine/economy/kenshoSplit.test.ts`. |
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

## §3 Systemic hazards — extinction wave (2026-12-20, commits 4b3c77435/726f304e3+)

The four latent defect classes tracked here are now extinct-by-construction,
each with a type-level or scan-gate enforcement mechanism. What remains is a
short residual watch list.

**Extinct classes:**

- **Shallow same-entity merges — EXTINCT.** Entity channels deep-compose in
  the builder fold, across batch merges, and at apply-time resolution
  (`impactFieldApplication`). Arrays/Maps/class instances always replace
  wholesale (never object-spread-corrupted); disjoint nested writes compose;
  non-prefix array collisions on the same entity key raise the repurposed
  loss warning. Entity patches may safely be minimal.
- **Whole-object `worldFields` entity writes — EXTINCT at the type level.**
  `WritableWorldFields` no longer admits staff/rikishi/heyas/oyakata/
  personIdentities; `ageStaff` writes per-entity updates. A literal-source
  scan in the engine-reviewer catches cast-based circumvention.
- **Frozen-base/snapshot reads — extinct for incremental writers.** The
  builder carries the queued-read API (`effectiveHeya`/`effectiveRikishi`/
  `queued*`/`isQueuedForDeletion`/`queuedDeletions`); all ~11 hand-rolled
  sites migrated. RESIDUAL: same-leaf dependent computation off a frozen
  base is information-theoretically ambiguous in ANY merge policy — writers
  computing complete snapshots from base state still need
  `sequenceImpacts`. See the four progressive-composition patterns in
  `impactMerge.ts`'s header.
- **Flat cross-division standings — EXTINCT with scan-gate enforcement.**
  `src/engine/basho/scopedStandings.ts` is the canonical division-scoped
  read (leaderWinsByDivision/maxWinsInDivision/scopedEntries, keyed off
  rikishi division — never pool membership). All consumers migrated
  (LowerDivisionSwiss/SwissAlgorithm/DramaMatchmaker/planOutcomes/
  KihakuService/UI leaderboard surfaces). Two LIVE bugs died here:
  lower-division yusho-decider drama labels (dead-on-arrival under the flat
  scan) and juryo basho-leader invisibility in NPC plan evaluation. The
  engine-reviewer's Flat Standings Scan (for-of + sort-based shapes) gates
  src/engine+presenters+components+pages; legitimate whole-table passes
  carry `@standings-whole-table`.

**Residual watch items:**

- **Reset-to-constant nested writes must be complete shapes.** Entity
  patches deep-merge at resolution, so a nested-object patch omits nothing:
  optional fields left out survive from the base. The exposed instance was
  the injuryStatus cleared shape (`clearInjury`/`HealthActions` — fixed with
  explicit `isInjured: false`/`location: undefined`/`weeksToHeal:
  undefined`). Any writer resetting a nested object to a constant shape must
  write every field of that shape. The sweep found no other instances
  (economics writers are spread-complete), but new reset writers need the
  same discipline — documented in AGENTS.md.
- **Deletion-by-omission is segment-channel only.** It never works in entity
  patches or batch merges — write explicit `undefined` to clear.
- **Same-key array writes across a batch still lose the first write** — by
  design (arrays replace); the warning instrumentation detects collisions.
- **`TournamentSimulator` batch path** holds a sekitori-only standings table
  with correct division-aware crowning; the scanner does not cover its
  shape (no max-var loop), and it is a harness rather than the live path.

## §4 Verification performed on 2026-12-20

Verification base: `472dc3966` — the closeout wave (`ef6be27bc`) plus the
type-check repair, all committed. Static gates and the full fast suite were
re-verified at this HEAD on 2026-12-20.

### Targeted pins for this wave — PASS

The seventeen files carrying the wave's behavioral pins (kenshō payout
matrix, finance hook/widget/audit pins, sponsor projection/hook/service/
contract/labels/behavior/surface pins, Global Cup projection/widget/page/
surface pins) pass **17 files · 200 tests · 0 failures**.

### Existing v22 regression pins — PASS

```bash
bun run test tests/unit/engine/consolidation/v22Regressions.test.ts \
  tests/unit/engine/consolidation/v22OpenRegressions.test.ts \
  tests/unit/engine/consolidation/v22P3Regressions.test.ts \
  tests/unit/engine/worker/v22CommandSeams.test.ts \
  tests/unit/state/v22WorkerLoadSync.test.ts
```

Result: **5 files passed · 34 tests passed**.

### Full fast suite — PASS (clean repo gate)

`bun run test` result: **1,323 files passed / 0 failed**; **12,220 tests
passed / 0 failed / 1 skipped (12,221 total)** — exit 0. Unlike the
2026-12-19 verification, no meta/baseline gate fails: the wave regenerated
`docs/audit/test-timings.json` (fast: 1,323 files, 78.1s) and
`docs/audit/test-quality-baseline.json` (1,385 files, 0 as-any, 0 positive
bare calls) intentionally, and fixed the one ratchet regression the wave
itself introduced (`FinancesWidget` exceeded the 150-line function budget
after the visual separation landed — split into `FinanceTooltipContent` +
`FinanceStatsGrid` subcomponents rather than allowlisted).

### Static gates

- `bun run lint` — exit 0.
- `bun run build` — exit 0.
- `typos` — exit 0.
- `bun run type-check` — exit 0 (0 errors). The pre-existing TS2352 at
  `scripts/measure/bench-autosim-hash.ts:36` was repaired in `472dc3966`:
  the `WorldState` casts were redundant — `narrative.events.log` is already
  typed `EngineEvent[]` carrying both `id` and `causalEventId` — so direct
  typed access replaced them, and the harness was re-run end-to-end (1-year
  autosim, hashes produced) as the runtime check. This was the last red
  static gate; type-check, lint, build, typos, and the fast suite are all
  green at the verification base.

### Genesis mirror probe — PASS

Post-fix worldgen probe: 336 sponsors, 186 sponsor-side relationships exactly
matching 186 kōenkai memberships across 45 kōenkais (pre-fix: 0 vs 171), with
`startedAtTick` week-based at genesis. The sponsor-side and kōenkai-side
mirrors now agree from world creation, which is what makes the repaired
derived surfaces non-empty in real play.

## §5 Registry/documentation hygiene notes

- `tests/unit/engine/consolidation/v22OpenRegressions.test.ts` still has a
  stale header describing its cases as OPEN bugs expected to fail. The tests
  are now green regression pins and should not be weakened; the header is
  historical RED-first language, not current status.
- `tests/unit/engine/consolidation/v22Regressions.test.ts` also uses
  RED-first historical language. That is acceptable as implementation history
  but should not be copied into status reporting.
- The prior version of this registry left the §1 queue and several detail
  tables empty while claiming full completion. The 2026-12-19 revision made
  the actionable queue and disposition matrix explicit so those claims could
  be checked; the 2026-12-20 closeout removes the queue table only because
  every row is verifiably FIXED with named pins, not as a repeated claim of
  completion without evidence.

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
