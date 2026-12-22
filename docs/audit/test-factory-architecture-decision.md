# Test factory architecture decision

Date: 2026-12-20. Evidence: `docs/audit/test-factory-census.json` (AST census,
reconciled exactly against the quality scanner: 214 exact-name factory
definitions outside canonical infrastructure, splitting into 123 non-wrapper
duplicates/customs and 91 canonical-named forwarding wrappers, plus 141
non-canonical composition helpers), and direct comparative reading of both
canonical factory sources.

## Decision

**Option 1 — one canonical factory core with a compatibility facade.**

`tests/helpers/utils/MockFactory.ts` becomes the single construction core:
every entity is built in exactly one place, with one documented default
profile and one (`mergeFixture`) override algebra. `tests/unit/engine/utils.ts`
becomes a thin compatibility facade — its factory functions (`mockRikishi`,
`makeMockWorld`, `makeMockHeya`, `makeMockBasho`, …) forward to the core,
initially preserving their historical signatures (flattened stat conveniences,
id-first calling) so existing consumers compile unchanged, then wave-migrated
per the consolidated plan.

Rejected alternatives:

- **Full convergence on MockFactory** — 604 engine/utils consumers vs 399
  MockFactory consumers (111 use both). Rewriting 604 consumer files is the
  largest possible diff for no behavioral gain over the facade, and the
  engine/utils flattened-stat ergonomics are genuinely better for engine
  tests. Cost-rejected, not merely deferred.
- **Deliberately separate factories** — falsified by the world-factory
  evidence below: the two world builders are already structurally identical
  twins maintained in parallel. That is not a deliberate-separation shape;
  it is pure drift. Separation would only be honest if the factories served
  different fixture domains, and they manifestly do not.

## Evidence

### 1. The world factories are already converged twins

`MockFactory.createWorld` and `makeMockWorld` implement the same segmented
`WorldState` assembly with the same override-flattening machinery
(`historyFromOverrides`/`trainingFromOverrides`/`competitionFromOverrides`/
`narrativeFromOverrides`/`decisionsFromOverrides`), the same
`activeRikishiIds` derivation, and the same monkey-patched `rikishi.set`
active-sync. They are near-verbatim copies diverging only in small defaults.
Parallel maintenance of identical machinery is the exact defect class the
architecture must end — every world-shape migration (e.g. the segmentation
migration) had to be performed twice, once per copy, and any missed half is
a silent fixture lie.

### 2. The entity factories diverge in simulation-significant defaults

| field | `MockFactory.createRikishi` | `utils.mockRikishi` |
| --- | --- | --- |
| shikona | `Rikishi ${id}` | `Wrestler-${id}` |
| heyaId | `heya_${id}` | `heya-${id}` |
| nationality | `"Japan"` | `"JP"` |
| birthYear | 2000 | 1995 |
| rankNumber | 1 | 5 |
| condition | 100 | 90 |
| motivation | 70 | 50 |
| stats.stamina | 50 | 100 |
| stats.experience | 10 | 50 |
| combatProfile.archetype | `"oshi"` | `"hybrid"` |
| familyPreferences | push 10, rest 0 | 25/25/25/25 |
| careerWins/careerLosses | 0/0 | 20/10 |
| currentBashoWins/Losses | absent | 3/1 |
| nested potential/economics | not pre-merged | pre-merged against typed bases |
| override algebra | `mergeFixture` deep | `mergeFixture` deep + flattened stat conveniences |

These are not cosmetic: `combatProfile` archetype and family preferences feed
bout physics; stamina/experience/condition feed injury and performance paths.
A test's implicit physics expectations depend on which factory built its
rikishi. Unification must therefore pick defaults deliberately per field
(chosen profile below) and migrate in verified waves — never bulk-swap.

Heya comparison:

| field | `MockFactory.createHeya` | `utils.makeMockHeya` |
| --- | --- | --- |
| name | `Heya ${id}` | `Heya-${id}` |
| facilities | 10/10/10 | 50/50/50 |
| politicalCapital | absent | 50 |
| staffIds | absent | `[]` |
| band fields (stature/prestige/facilities/runway) | present | absent |
| prestige | 50 | absent |
| riskIndicators | lacks `welfare` key | includes `welfare` |
| override algebra | `mergeFixture` deep | shallow `...overrides` spread |

`createOyakata` in MockFactory uses a shallow spread while `mockOyakata` uses
`mergeFixture` — the two canonical sources are not even internally consistent.

### 3. Census shape (exact, reconciled)

- 214 exact-name factory definitions outside canonical infrastructure:
  123 non-wrapper duplicates/customs + 91 canonical-named forwarding wrappers
  (drift adapters — bodies forward to canonical factories, often baking extra
  defaults, e.g. `boutResultApplier.dailyOverride`'s local `makeRikishi`).
Non-wrapper duplicates by entity: world 55, match 15, rikishi 14,
  oyakata 14, candidate 7, bout 5, heya 4, basho 4, sponsor 3, gyoji 1,
  staff 1. **World duplication dominates.**
- **CORRECTION (2026-12-21, measured):** the earlier claim that the two
  canonical world factories are already identical is DISPROVEN. A structural
  probe diffing `MockFactory.createWorld()` vs `utils.makeMockWorld()` with
  no overrides found 6 top-level divergences: `id` ("world_default" vs
  "world-test"), `cyclePhase` ("pre_basho" vs "interim" — simulation-significant,
  selects different pipelines), `calendar` (present-and-shaped vs absent),
  `meta.history` ([] vs absent), `economy.mediaState` (shaped vs absent),
  `rng` (absent vs present with seed "test-seed"). There is NO cheap
  already-identical first entity; every migration wave needs per-field
  behavior-preservation pins and explicit default decisions. Migration
  ordering should instead be driven by drift severity and consumer
  collision risk, measured per entity before each wave.
- Only 37/123 non-wrapper factories accept an overrides parameter; 86 are
  fixed-shape constructors, mechanically replaceable with canonical calls
  plus explicit overrides.
- 170 files carry exact-name factories; the factoryDiscipline allowlist holds
  174 entries, of which 4 are AST-stale (`unit/engine/utils.ts` — canonical
  infrastructure misclassified by the legacy regex gate — plus
  `useSaveSlotManager`, `HistoryPage`, `heyaUI`).

### 4. Consumer gravity

engine/utils 604 consumers, MockFactory 399, both 111. Engine-adjacent tests
already overwhelmingly use engine/utils ergonomics; the facade preserves that
while the construction converges.

## The chosen unified default profile

Per-field choice favors the value production-shaped tests most often need,
documenting every deliberate pick:

| field | chosen | rationale |
| --- | --- | --- |
| shikona | `Rikishi ${id}` | human-readable; id still recoverable |
| heyaId | `heya_${id}` | underscore matches heya factory `Heya ${id}` conventions |
| nationality | `"Japan"` | production-legal value; `"JP"` is not the stored form |
| combatProfile.archetype | `"hybrid"` + 25/25/25/25 | neutral physics — no implicit push bias in tests that do not care |
| stats.stamina | 100 | un-fatigued baseline; fatigue paths opt in explicitly |
| stats.experience | 50 | mid-career neutral |
| condition | 100 | unimpaired baseline |
| motivation | 50 | neutral |
| careerWins/Losses | 0/0 | explicit career construction per test |
| currentBashoWins/Losses | absent (0) | basho state belongs to basho fixtures |
| rankNumber | 1 | deterministic |
| birthYear | 2000 | consistent with genesis-era fixtures |
| heya facilities | 50/50/50 | mid-band neutral |
| heya override algebra | `mergeFixture` deep everywhere | shallow spreads lose nested override merges silently |

Per-test dependence on any divergent legacy default is migrated by writing
the needed value explicitly as an override — which is the honesty upgrade:
the test's actual requirement becomes visible.

## Migration contract

1. Contract tests first (plan phase 2D): complete-shape pins for every entity,
   nested override merge semantics, enum validity, RNG surface fidelity, and
   the unified defaults table above — RED before any core edit.
2. Facade signatures compile-compatible at every step; no consumer file is
   touched in the central-infrastructure wave.
3. Migration waves ordered by measured drift severity and collision risk
   (per the correction above — the world-identical premise is falsified):
   fixed-shape factories first (86 with no overrides param — mechanically
   replaceable regardless of entity), then drift adapters, then duplicates
   per entity after per-entity drift measurement, then custom domain
   fixtures with documented justification or migration.
4. The allowlist shrinks every wave; the 4 stale entries are removed in the
   first wave; the legacy regex gate is superseded by the census AST classification.
5. No production code changes. Ever. In this program.

## Central wave landed (2026-12-21) — migration mechanics validated

`tests/helpers/utils/factoryCore.ts` carries `createRikishiFixture` — the
canonical unified-profile rikishi construction — with 8 contract tests
(`factoryCore.test.ts`, written RED-first) and 13 legacy-facade
characterization pins (`factoryCharacterization.test.ts`) guarding exact
current behavior of both deletion-destined adapters. The facades deliberately
do NOT delegate to the core: the drift probe showed their profiles diverge
from the unified target in both directions, so no behavior-preserving
delegation composition adds value — convergence happens at the consumer
level.

Pilot consumer migration (3 files, 27 tests, zero breakage, zero added
overrides): tsukebitoProjections, uiDigest, dashboardProjections. Validated
mechanics for the consumer waves:

1. **Alias-preserving import swap** — `import { createRikishiFixture as
   mockRikishi } from "@tests/helpers/utils/factoryCore"` — migrates a file
   with zero call-site edits. The alias is transitional noise to be cleaned
   in a final sweep; it keeps wave diffs minimal and reviewable.
2. **Flat stat keys do not compile** against the core — `mockRikishi(id,
   { power: 85 })` is a type error under `FixtureOverrides<Rikishi>`.
   Migration rewrites them nested: `{ stats: { power: 85 } }`. The typecheck
   catches every occurrence mechanically — no silent drift risk.
3. **The legacy-default dependence audit is behavioral, not textual** — a
   call site with explicit overrides for every field the test reads needs
   no new overrides at all. Presenter-layer tests diverge least; engine
   tests reading career/condition/stamina values are the honest audit
   surface for the waves.
4. Utils-facade consumers need no override for the stat fields where utils
   already matched the unified profile (stamina 100, experience 50,
   motivation 50, hybrid archetype) — the migration-relevant legacy deltas
   are the identity/career fields: `Wrestler-x` naming, `heya-x` hyphenated
   heyaId, JP nationality, birthYear 1995, rankNumber 5, careerWins 20/10,
   condition 90, currentBashoWins 3/Losses 1 present.

## Consumer wave 1 landed — failure-informing rate measured

135 files (the 1-2 call-site cohort, ~34% of all utils consumers) migrated
in one codemod wave. Measured mechanics evidence:

- **Behavioral failure rate: 1 in 135 (0.7%)** — and the single failure
  was the designed informative kind: kinboshi.pipeline's mochikyukin math
  silently depended on the legacy basho W/L default. Fixed by writing the
  requirement explicitly. Every other file needed zero added overrides.
- **Compile-error cohort: 16 flat-key sites in 10 files** — all surfaced
  by TS2353 with zero silent escapes in typed channels.
- **`weight` is not a flat stat key** — the legacy destructuring omits it,
  so spread/literal weight routes to `rikishi.weight` top-level and never
  reaches `stats.weight`. Migration must split weight out of stat spreads
  at the boundary (henkaScale pattern).
- **Untyped pass-through channels are the silent-drift vector** — helpers
  typed `Record<string, unknown>` forwarding spreads into the factory let
  flat stat keys through without compile errors; post-migration those keys
  land as inert junk via mergeFixture's unknown-key copy. Audit protocol
  for future waves: grep helper signatures for untyped records BEFORE
  migrating the file, then migrate the helper's callers' stat keys nested.
- Two import shapes resist codemod: inline `type X` members in the braces.
  Migrate manually (2 in this cohort).



## Consumer waves 2-3 landed — the golden-master protocol

Wave 2 (3-4 call-site cohort, 63 files): 558/558 tests green with ZERO
informative failures. Wave 3 (5-6 cohort, 39 files): 340/340 green after
repairing 2 files, and wave 3 produced the protocol for the last
migration-hard case:

- **Golden-master / snapshot files must NOT be retrained onto new fixture
  defaults.** Their entire purpose is pinning production output for fixed
  inputs, so a blind codemod migration silently changes the input data and
  the snapshot mismatch invites `vitest -u` — which destroys the pin's
  continuity (you can no longer tell production drift from input drift).
  The correct migration: write the pre-migration legacy defaults as
  explicit overrides in the fixture construction (a shared `legacyInput`
  constant + thin local helper), verified by iterating on the snapshot diff
  until byte-identical. Measured: banzukePublisher.characterization needed
  exactly the documented legacy deltas — `Wrestler-x` naming, `heya-x`,
  birthYear 1995, careerWins 20/10, condition 90, basho W/L 3/1, rankNumber
  5 — and nothing else; the diff-driven loop converged in two rounds.
  General rule: golden/snapshot/characterization files get explicit-input
  restoration; ordinary behavioral tests get failure-driven explicit
  requirements.
- **Codemod keep-set enforcement matters.** The wave-3 codemod swept
  factoryContracts.test.ts — the file that pins legacy facade behavior BY
  DESIGN — which would have inverted every pin it contains. Caught in
  review, reverted. Permanent keep-set: factoryContracts.test.ts,
  factoryCharacterization.test.ts, factoryCore.test.ts, and any
  golden-master file (handled manually per above).

## Consumer waves 4-9 — migration complete, the narrative-test meta-class

Waves 4-9 (13+33+47+21+13 heavy-tail files) complete the utils-facade
consumer migration: every owned consumer now builds rikishi through
createRikishiFixture. The heavy tail (boutNarrative series, kimariteClassifier,
SparringService) surfaced the deep failure meta-class this migration was
designed to find — tests pinning stream/template-dependent behavior instead
of structural facts:

- **RNG-stream sensitivity** (holisticAlignment): keyword filters over-match
  benign template variants; the fixture-driven branch shift moved the stream
  onto a variant the assertion could not classify. Repair: structural
  assertion (exactly one injury line for minor severity — the warning line
  is moderate/serious-only), template-independent.
- **Proxy-tag over-catching** (preBout T7.2): filtering veteran/rookie tags
  as a proxy for "age narrative" catches career-phase rookie lines (debut at
  <15 career bouts — fired when unified careerWins dropped to 0/0). Repair:
  filter the precise `age_diff` tag.
- **Template-variant phrasing dependence** (dayTwelve): regex matched only
  1 of 3 mid_basho_return_streak variants. Repair: assert the semantic
  payload (the count renders in every variant).

- **Factory-default-format premises** (dayFourteen): same-heya test wrote
  the legacy hyphenated heyaId explicitly while east defaulted to the new
  underscore format — premise silently broken, not the logic. Repair:
  explicit heyaId on both sides.

Every repair leaves the test strictly stronger: less dependent on fixture
defaults, template phrasing, and RNG stream position. This is the migration
dividend the decision doc predicted — the weak tests were invisible while
the legacy defaults happened to keep them green.

## Heya central + consumer migration — the type-incomplete dishonesty was load-bearing

createHeyaFixture landed with characterization pins capturing the sharpest
legacy trap: utils.makeMockHeya omits five required band fields + oyakataId
+ prestige behind an `as Heya` cast, and its shallow-spread merge destroys
sibling keys on nested partial overrides. Consumer migration (133+41+35
files across three waves) measured near-zero compile surface (heya has no
flat-stat channel) but surfaced the deepest informative failure of the
entire migration program:

- **governanceReview benefactor-composition test** — the premise "none of
  the filler heyas are merger candidates" was silently load-bearing on the
  legacy facades type-incompleteness: undefined prestigeBand is ineligible
  for merger targeting. Under the type-complete unified core, fillers
  defaulted to respected (eligible) and the RNG-driven target selection
  (pool[rng.int(0, min(len-1, 3))]) steered the 20M transfer to a filler.
  Repair: explicit prestigeBand struggling on fillers AND on the insolvent
  gift-receiver — the test now states its eligibility premises rather than
  inheriting them from a factory defect. The production composition code
  (builder.effectiveHeya) was correct all along; the test only passed
  by accident of the legacy shape.

- The same filler-loop pattern existed twice in the file with only one
  documented premise — both repaired.

Lesson generalized for remaining waves: **any test whose premise involves
an entity being ineligible/absent/inactive must write that ineligibility
explicitly** — under type-complete factories, everything is present and
defaults are live values.

## MockFactory consumer migration — measured drift and wave evidence

Empirical drift measurement (tsx probe, both factories built with same id)
shows MockFactory is far closer to the unified core than the utils facades
were — deliberate, since the unified profile was production-shaped:

- **createRikishi drift — 4 semantic fields only**: combatProfile archetype
  oshi->hybrid with familyPreferences {10,0,0,0}->{25,25,25,25}; stats.stamina
  50->100 (un-fatigued); stats.experience 10->50; motivation 70->50 (neutral).
  Everything else identical — naming, nationality, birthYear, zeroed career.
- **createHeya drift — 3 fields**: facilities 10/10/10 -> 50/50/50 (the
  documented production-genesis choice), plus type-complete presence of
  staffIds and politicalCapital — MockFactory.createHeya was ALSO
  type-incomplete, omitting both behind its `as Heya` cast. Same
  silent-ineligibility hazard class as the utils facade.
- **Merge algebra identical** (both mergeFixture deep-merge) — no algebra
  trap like the utils shallow-spread. Types exact-compat (both
  FixtureOverrides<T>), so the compile cohort is zero outside codemod
  mechanics.

Wave mechanics that differed from the utils program:

- Call-shape complexity: createRikishi has a dual signature (id, ov) |
  (ov-only). 308 of 916 call sites are ov-only; 270 carry a literal id key
  whose expression must be extracted to preserve shikona/heyaId derivation
  (`Rikishi ${id}` derives from the RESOLVED id in both). Shorthand `{ id,`
  properties are expressions too. Sole-string-arg calls `createRikishi("r1")`
  are the one-arg id form — verbatim, NOT ov-only (codemod initially
  mistransformed 7 sites; repaired, codemod patched, class documented).
- Golden continuity: all five golden-class consumers (swiss goldens, dedup
  characterization, pipelineRunner snapshot) passed UNMODIFIED — the small
  drift never reaches their assertion surfaces.
- testFactoryCensus meta-test embeds factory-call source as string DATA —
  third member of the permanent keep-set class (with factoryContracts /
  factoryCharacterization): files whose TEXT mentions factories as data.

Wave 1: 149 files (144 light + 5 golden), 0 compile errors, 1 informative
(the census meta-test). Wave evidence appended as waves land.

## World central wave — production-shaped structural profile

createWorldFixture lands the hardest convergence: the two legacy world
builders diverged on six structural fields, and the production WorldFactory
evidence arbitrated every one of them:

| field | utils | MockFactory | production | unified |
|---|---|---|---|---|
| cyclePhase | interim | pre_basho | **interim** | interim |
| calendar | absent | present | **present** | present |
| world.rng | present | absent | **absent** | absent |
| meta.history | absent | present-empty | **absent** | absent |
| economy.mediaState | absent | present | **absent** (lazy downstream) | absent |
| id | world-test | world_default | rng uuid | world-test |

Both legacies share byte-identical MockWorldOverrides types and structurally
identical segmented channel synthesizers — convergence copies them verbatim.
Override algebra is the shallow spread both facades agree on (NOT
mergeFixture — the world builder is the exception, documented).

rng evidence: rngForWorld derives from world.seed and never reads world.rng;
the sole consumer (digestProjections) treats it as optional fallback, and
TrainingNarrative documents draining a mutable world.rng as a defect class.
utils including it was the divergence — consumers needing one write it
explicitly.

Migration risk profile differs by population: utils consumers gain calendar
presence and lose rng; MF consumers flip cyclePhase pre_basho->interim and
lose the mediaState/meta.history conveniences. Both surfaces are behavioral
in engine-adjacent tests — expect a richer informative-failure harvest than
the rikishi/heya waves.

## World consumer migration — golden canary findings (14 files, now green)

The golden cohort (migrated first as the program canary) surfaced two
structural failure classes, both killed at the SOURCE in createWorldFixture
rather than per-consumer:

1. **Truncated channel synthesis** — the initial unified historyFromOverrides
   copy missed the default-seeding tail both legacies carry (ledger [],
   records, globalKimariteStats). Engine code reads world.history.ledger.length
   unguarded. Fixed in the core: seeds ledger/records via production's
   createDefaultRecords (verified deep-equal to utils' hand-enumerated boards).
   Lesson: copy channel synthesizers WHOLE — diff the return statements.

2. **The calendar-shadowing class** — engine code reads
   `world.calendar?.currentWeek ?? world.week` with calendar FIRST. Under
   utils-legacy (no calendar), flat `week: 5` overrides were effective; with
   the production-shaped calendar present they are silently shadowed (the
   eventBus golden class — 20 goldens drifting on event ids alone). Fixed in
   the core: calendar derives from the resolved flat year/week values, which
   is both production-consistent (production keeps the channels in sync) and
   utils-legacy-exact. MF-consumer caveat documented: under MF-legacy the
   calendar was FIXED at week 1 regardless of flat week overrides, so
   derivation changes behavior for MF consumers that pass week: — they get
   per-case restoration if any depend on the old inconsistency.

3. **Structural-artifact goldens** — rivalryService's lastMetWeek pins were
   downstream of calendar ABSENCE itself (`world.calendar?.currentWeek || 0`
   has no flat fallback). Restoration via explicit `calendar: undefined` —
   type-legal (calendar is optional), visible, and keeps the golden
   byte-identical without retraining. Documented as the canonical repair for
   pins whose values are artifacts of structural absence rather than logic.

## World consumer migration COMPLETE — 708 files, failure-class harvest

All cohorts landed: 14 golden + 447 light + 141 mid + 104 heavy + 2 collision
manuals. Informative-failure harvest was small and highly concentrated —
every class was a structural-presence consequence, zero logic regressions:

1. **mediaState no-op class** (3 files) — generateGovernanceHeadline and
   handleMediaEvent both early-return unless world.economy.mediaState
   pre-exists. Tests whose subject is headline composition or media-event
   resolution restored presence explicitly, now via the canonical
   emptyMediaState() core helper. phaseOwnership's governance→mediaState
   ownership edge stays pinned byte-identical.
2. **world.rng consumer class** (2 files) — keshoMawashi tests passed
   world.rng! into generateHeyaBrandIdentities. Restored as explicit
   construction-site overrides preserving exact stream semantics (including
   advancement across multiple draws).
3. **Structural-artifact goldens** (1 file) — rivalryService lastMetWeek.
4. **vi.mock coupling** (2 files) — fixture construction must not import
   from mockable modules; default records are hand-enumerated in-core.

The economy-segment algebra note: MF merged mediaState into economy
overrides (`{mediaState, ...economyOverride}`); the unified shallow spread
replaces wholesale. 41 MF-side files pass economy overrides — empirically
only the mediaState-dependent subset cared (3 files), because most keys
(governanceLog, factions) are orthogonal.

## Basho consumer migration COMPLETE — 173 files, zero restorations

The near-identical basho pair (differed only in id default) converged onto
createBashoFixture with the production-aligned profile (day+currentDay both
set, kinboshiThisBasho ledger present). Key design decision: the unified id
default adopts the utils legacy "test-basho" — production is agnostic
(random uuid) and bout rng streams seed from basho.id (boutPhaseLoop.ts:314),
so majority-legacy continuity minimized the restoration surface. Validated
empirically: 173/173 files green across canary+light+mid+heavy cohorts with
ZERO explicit restorations — the first migration program with a completely
clean informative-failure sweep. The structural-presence additions
(currentDay, kinboshiThisBasho) caused zero drift in any tested path.

## Migration program COMPLETE — deletion blocked on foreign in-flight file

Every consumer population is migrated and verified: rikishi/heya/world
(~1360 files across the three programs), basho (173, zero restorations),
oyakata (106, zero restorations), verbatim singles relocation (154),
utils family (32), talent-pool dual pair (34 — the last hidden pair,
production-arbitrated: yearly cadence/large caps/poolType ids), straggler
sweep (16, incl. the aliased-import escape vector `mockOyakata as makeOyakata`
that call-site regex censuses could not see).

Both legacy facades now have ZERO remaining consumers — except the foreign
in-flight tests/unit/engine/tick/basho.pipeline.test.ts, which still imports
both. DELETION IS HARD-BLOCKED on that workstream landing. The deletion wave
(scope ready): delete engine/utils.ts + MockFactory.ts +
factoryCharacterization.test.ts (self-described as deleted-with-the-facades);
rewrite scripts/audit/lib/testFactoryCensus.ts canonical-infrastructure set
onto factoryCore.ts; update the factoryDiscipline gate; sweep transitional
aliases to canonical names; update docs. factoryContracts.test.ts is already
repointed onto the core — its 10 legacy-interface pins (flat-stat channel,
legacy rng surface, MF dual-signature forms) were deleted as intentionally
converged behavior, 21 core-valid contracts retained.

Process lesson recorded: never run concurrent git add/commit shells — the
shared index races (mid commit 97f40e6bc swept the verified heavy cohort;
content all-green, message undercounted). Commits serialized since.

## Deletion wave COMPLETE — facades deleted (2026-12-22, 631cfc0dc)

The foreign basho.pipeline.test.ts workstream landed; the file was migrated
(63886ce2e — its nakabi-leader premise had ridden the legacy 3-1
currentBashoWins default as an accidental tiebreak tie; now explicit and
discriminating at 3-1 vs 2-2). Consumer reach-zero confirmed and the three
files deleted: engine/utils.ts, helpers/utils/MockFactory.ts,
factoryCharacterization.test.ts (2172 lines).

The deletion compile-net validated the program's core thesis — regex
censuses are structurally blind to real escape classes that only the
compiler surfaces:

1. **dynamic await-import consumers** — v7Equivalence.test.ts statically
   imported core fixtures at module scope yet dynamically imported the
   legacy facade inside test bodies (`await import("@tests/unit/engine/utils")`).
2. **relative-path imports** — culturalInteractions.test.ts (`"../utils"`)
   and probe-finance-crossover.ts (`"../../tests/unit/engine/utils"`) —
   invisible to alias-based module-string censuses.
3. **scripts/ consumers outside the tests/ scan root** — 4 measure/sim
   scripts, including live flat-stat hoisting-channel usage (`aggression: 90`
   flat in overrides) migrated to explicit nested `stats:`.
4. **type-position coupling** — 26 files with `ReturnType<typeof
   MockFactory.createX>` type references but zero runtime calls (7c40a572f).

Anti-backsliding: factoryDiscipline now carries a ratchet banning
legacy-facade imports outside the sunset keep-set; the census canonical
infrastructure set is finalized onto factoryCore.ts + fixtureOverrides.ts;
scanner-scope expectations repointed; quality + timings baselines
regenerated HEAD-pinned.

Incident disclosure: a foreign git operation (index.lock contention +
worktree revert during the D17 events landing) silently reverted one batch
of uncommitted migration work (typepos migration, ratchet, census, docs).
Detected by re-verification before the deletion commit; all pieces were
rebuilt from the scripted codemods and committed individually with no
batching — total recovery cost ~20 minutes. Lesson hardened: in a tree with
parallel workstreams, uncommitted work is at risk; commit each verified
piece immediately.

Remaining endgame tail (non-blocking): the transitional alias sweep
(`createRikishiFixture as mockRikishi` → canonical names) and local-factory
allowlist shrinkage audit are deferred polish, tracked in the megaplan.

## Alias sweep + allowlist canonical-backing COMPLETE (2026-12-22, 1436f185b/fc86b2408/66808c25d/fb00b5bcf)

**Alias sweep** — 874 files / 8543 renames: transitional `createXFixture as
mockY` aliases eliminated suite-wide in one wave. Semantics-preserving by
construction (file-local binding rename); typecheck the complete surface —
clean. Sweep-purity proven byte-exactly by in-memory replay of the transform
against HEAD for all 877 files (the one foreign-mixed file excluded). The
transform was pure enough that the committed diffstat is perfectly symmetric
(9408/9408). Keep-set finding: SponsorshipService.test.ts's reverse alias
(`createKoenkai as createKoenkaiFixture`) is genuine disambiguation against
the production function under test — retained deliberately. Codemod-discipline
incident: regex surgery corrupted RosterList/MentorAssignmentPanel mid-wave;
reverted cleanly and redone with exact-boundary edits per the forward-patch
prohibition.

**Allowlist canonical-backing migration** — the honest reframing of the
"shrinkage" program: census classified all 173 entries — 150 already-converged
honest wrappers, 23 canonical-bypassing candidates. 14 migrated across three
verified waves (5 makeOyakata, pipelineRunner pair, initializeBasho,
HoshitoriChart, specialPrizes, RosterList, MentorAssignmentPanel,
BashoStandingsEvolution, actionQueue). The migration harvest — every find a
type-dishonesty artifact invisible behind the legacy `as` casts:

- memoryStore legacy traits included `loyalty`/`charisma` keys that DO NOT
  EXIST in OyakataTraits — dead at runtime, invisible to the type
- RosterList invented `record` (a UIRivalEntry field) and `descriptor`
  (misplaced into perceivedStats) — neither exists on UIRikishiDTO
- specialPrizes passed fake kimarite ids "k1"/"k2"/"k3" — the type violation
  hidden entirely by the cast; replaced with real distinct ids
- pipelineRunner's heyas were `{id, name}`-only literals cast to Heya

Files deliberately NOT migrated (classified legitimate): deliberate-sparse
UI-fallback data (HistoryPage, ExhibitionBout), real-generator delegation
(CandidatePoolService — generateInitialWorld is integration construction,
not fixture dishonesty), domain composites without core equivalents
(BoutCard MatchRowData, physicsTrio BoutContext), presenter-summary shapes
(actionQueue makeTraining/makeFinance), vi.fn mocks miscaught by the name
regex (KeshoEditor). Census false positives corrected: unaliased canonical
delegation (BoutPreMatchOverlay, KeshoEditor) read as bypassing.

Honest count disclosure: the allowlist barely shrinks — file-local ergonomic
wrappers that now delegate to canonical construction are the correct
permanent state, and the gate is purely syntactic. The program's real output
is dishonesty elimination, not count reduction.
