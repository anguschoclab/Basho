## Execution Rules

When running shell commands or passing file paths, **always wrap paths in double quotes**. Never use backslash-escaped spaces. For example, you must use "src/folder with spaces/file.ts" instead of src/folder\ with\ spaces/file.ts.

---

# Basho — Codebase Reference

## Stack

- **Vite + React 19 + TypeScript** (NOT Next.js — never add "use client")
- **TanStack Router** (app/routes.tsx), **shadcn/ui + Tailwind**, **Recharts**, **Framer Motion**
- **Vitest** (unit), **Playwright** (E2E), `bun run test` to run all tests (NOT `bun test` — that invokes Bun's native runner, which doesn't understand vitest)
- **Python** is installed and available

## Directory Map

```text
src/
├── app/             Entry: App.tsx, main.tsx, bootstrap.tsx, routes.tsx, index.css
├── engine/          Deterministic simulation core — uniform domain dirs:
│   ├── types/       All interfaces (WorldState, Rikishi, Heya, BashoState, BoutResult)
│   ├── tick/        advanceOneDay + phase runners + pipelines (tick/phases/phase0x_*)
│   ├── core/        world.ts, queries.ts, selectors.ts, rng.ts, EntityCollection, SimulationRunner
│   ├── bout/        Bout simulation (physics/, kimarite/, boutNarrative, h2h, archetype)
│   ├── economy/     economics, awards, facilities, loans, mergers, staff, sponsorship
│   ├── governance/  GovernanceService, ceremonies/, myosekiMarket
│   ├── npc/         NPC brains (weekly/, strategies/, execution/, decision/, agency/, personas/)
│   ├── history/     hallOfFame, history(Cache|Index), archival, records, prestige
│   ├── narrative/   crisis/rivalry/press services, descriptions, descriptorBands, glossary
│   ├── lifecycle/   BashoHistory, retirement, rookieFactory, succession
│   ├── persistence/ storage/, saveload, storageProvider, SerializationService
│   ├── almanac, basho, bookmark, banzuke, bard, calendar, events, generation,
│   ├── health, keshoMawashi, legacy, matchmaking, media, officials, recruitment,
│   ├── rikishi, shikona, simulation, training, tutorial, welfare, worker,
│   ├── worldCircuit, utils — domain-per-dir
├── pages/           React page components (one page per route, lazy-loaded)
├── components/      UI components by domain (basho, banzuke, governance, stable,
│                    economy, ceremony, menu, kesho, training, scouting, recruitment,
│                    rikishi, history, media, shared, app-shell, layout, ui, avatar,
│                    charts, dashboard, academy, almanac, bookmark, exhibition, hof,
│                    myoseki, npc, officials, onboarding, oyakata, recap, rivalries,
│                    settings, staff, worker, wizard)
├── presenters/      engine→UI translation: uiDigest.ts (re-export facade),
│                    selectors.ts, reads.ts, actions.ts, types.ts, format.ts,
│                    constants.ts, interactive.ts, utils.ts + projections/ + rikishi/
│                    (the grab-bag barrels uiModels/engineAccess/worldAccess/
│                    uiFormatters/uiUtilities/entityLinks/uiDigestTypes were
│                    dissolved into these seven intentional modules in 37b67bd97)
├── state/           game/ (GameContext + reducer slices + provider/) + stores/ (gameStore, eventReadStore)
└── lib/             a11y, audio, engineUtils, sortUtils, storageKeyValidation, utils, validatePath

tests/               All tests: unit/, slow/, perf/, e2e/, helpers/, setup/
```

## Key Types (src/engine/types/)

| Type | File | Critical Fields |
| ------ | ------ | ---------------- |
| `WorldState` | world.ts | `id`, `seed`, `year`, `week`, `dayIndexGlobal`, `cyclePhase`, `rikishi: Map`, `heyas: Map`, `currentBasho`, `events`, `governanceLog`, `trainingState: Map` |
| `Rikishi` | rikishi.ts | `id`, `shikona`, `heyaId`, `division`, `rank`, `side` (east/west), `stats`, `injured`, `marketability?` |
| `Heya` | heya.ts | `id`, `funds`, `scandalScore`, `governanceStatus`, `welfareState`, `politicalCapital`, `ichimon`, `rikishiIds`, `activeLoans` |
| `BashoState` | basho.ts | `bashoName`, `day` (1–15), `matches[]`, `standings: Map` |
| `BoutResult` | basho.ts | `boutId`, `winnerRikishiId`, `kimarite`, `kimariteName`, `upset`, `isKinboshi`, `kenshoEnvelopes`, `pbp[]`, `narrative[]` |
| `GovernanceStatus` | economy.ts | `"good_standing" \| "warning" \| "probation" \| "sanctioned"` |
| `WelfareState` | economy.ts | `welfareRisk` (0–100), `complianceState` |

**`cyclePhase` values:** `"pre_basho" | "active_basho" | "post_basho" | "interim" | "banzuke_reveal"`
**Basho names:** `"hatsu" | "haru" | "natsu" | "nagoya" | "aki" | "kyushu"` (Jan/Mar/May/Jul/Sep/Nov)

## Tick Pipeline (src/engine/tick/tickDaily.ts)

`advanceOneDay(world)` returns early if `world.gameOver` or (interactive only) `active_basho` is past senshuraku — the day is not consumed. Otherwise it runs `phase00_preflight` unconditionally (increments `dayIndexGlobal`, decrements interim/post-basho counters, flags month/year boundaries in `transientContext.boundaries`, checks phase transitions), then pushes onto `activePhases` in this order:

1. **phase01_daily_micro** — fused daily economy → welfare → sponsors → drama in one StateImpact; skipped by `advanceDaysFast` via `skipDailyMicroPhases` (the individual `phase01_daily_*` phases only run inside the fusion)
2. **phase01_basho_npc_tactics → phase01_basho_bouts** — NPC day-of kyujo/posture + bout resolution (`active_basho` days only; NOT gated by `skipDailyMicroPhases`, so fast advance still resolves bouts)
3. **weekly gate** (`_daysSinceLastWeeklyTick + 1 >= 7`): spreads in the full `bashoPipeline` (active_basho) or `offSeasonPipeline` array, then appends boundary phases — `phase05_monthly_boundary` + `phase01_monthly_market` on month boundary, `phase06_yearly_boundary` on year boundary. Boundaries falling between weekly ticks are deferred via `pendingMonthBoundary`/`pendingYearBoundary` and folded into the next weekly tick — monthly/yearly work only ever runs inside a weekly tick.

**Pipeline arrays** (tick/pipelines/) — both open `phase01_week_economy → phase02_context` (context derives `transientContext.activeModifiers` consumed by downstream phases) and close `phase06_narrative` (reads `transientContext.deltas` → Inbox/news events):

- `offSeasonPipeline` (non-basho weeks): `phase_pre_basho_assessment`, `phase01_week_{training, health, welfare, staff, scouting, governance, rikishi_agency, npc_ai, talent_pool, candidate_pool, recruitment, rivalries, world_circuit, academy}`, `phase_global_cup_advance`
- `bashoPipeline` (tournament weeks): `phase01_week_{staff, scouting, health, welfare, governance, rikishi_agency, npc_ai, talent_pool, candidate_pool, recruitment, rivalries}` — no training during competition; `phase01_week_health` is recovery-only (new injury rolls skipped while `cyclePhase === "active_basho"`)

**Boundary phases:** `phase05_monthly_boundary` — JSA salaries, overhead, loans, facility wear, jungyo exhibitions, staff contracts, sponsor renewals, NPC monthly loops; `phase01_monthly_market` — myoseki price drift; `phase06_yearly_boundary` — Hall of Fame, era drift, bi-annual JSA elections, aging, records, `year` increment. Note: no `phase03_*`/`phase04_*` files exist — progression is `phase01_week_training`/`phase01_week_health`, welfare is `phase01_week_welfare` (+ `phase01_daily_welfare` inside daily micro).
**Halts:** after preflight, `shouldBlockTick` can stop the rest of the tick (interactive only; day already consumed, weekly counter still advanced). `advanceDays(world, days)` / `advanceDaysFast(world, days)` are capped at `MAX_DAYS_ADVANCE` (365) — chunk multi-year sims in a loop.
**Entry for worker/slices:** `src/engine/tick/tickOrchestrator.ts` — `tickOrchestrator()` / `advanceDaysFastOrchestrator()` pass-throughs to `advanceOneDay`/`advanceDaysFast` (world cloning now happens at the worker boundary)

## Presenter Layer

- **`uiDigest.ts`** — re-export facade (no logic of its own) over `projections/` + utilities; `buildWeeklyDigest(world)` → `UIDigest` (news items grouped by category). Also re-exports helpers: `formatFinePenalty`, `getStatusColor`, `getStatusLabel`, `spendPoliticalCapital`, `toPrizeBand`, `toScandalBand`, `projectMergerWarnings`
- **`selectors.ts`** — memoized selectors via `createSelector()` wrapper. Key exports: `selectInjuredRikishi`, `selectRecentEvents`, `selectPromotionCandidates`, `selectKadobanRikishi`, `selectTopRivals`, `selectRetiredRikishi`, `selectHeyasWithCriticalWelfare`, `selectMergerCandidates`
- **`rikishi/`** — `UIRikishi`/`UIRikishiDTO` shape (types.ts) + `projectRikishi(rikishi, world)` projection (index.ts) + transformers/
- **`reads.ts`/`actions.ts`** — world-state accessors/derivations incl. the fog-of-war channel (reads) and write-side operations (actions); **`interactive.ts`** — the ADR-002 interactive-session lease surface

## State Management

- **`GameContext`** (state/game/GameContext.tsx) — single React context with `useReducer`
- **`GameState`** shape: `{ phase, world, digest, … }`
- **Slices:** `coreSlice` (inside `gameReducer.ts`) and `bashoSlice` — `timeSlice`/`heyaSlice` were removed in v9 as dead paths; `financeSlice`/`rosterSlice`/`bookmarkSlice` never existed

### Command path convention

- **Engine mutations go through the Web Worker** (`src/engine/worker/engine.worker.ts` `COMMAND_HANDLERS` + `src/engine/worker/types.ts`), dispatched from the UI via `useGameStore((s) => s.sendCommand)`.
- **The reducer (`src/state/game/*Slice.ts`) is only for:** transient UI state (`setPhase`) and the synchronous bout-simulation/time-advance path that drives match animation (`bashoSlice`).
- Do NOT add new engine-mutating actions to the reducer slices — they will not be reachable from the canonical command path.
- **`gameReducer`** combines slices + calls engine functions
- **`issueRuling`** is exposed via `GameContext` and sends `ISSUE_RULING` command to the worker (used by GovernancePage).

## RNG — Critical Convention

**ALWAYS use seeded RNG. Never `Math.random()`.**

```typescript
// From world (preferred in tick code):
const rng = rngForWorld(world, "subsystem", "label");

// From explicit seed (UI / tests / one-off):
const rng = rngFromSeed(`nat_${r.id}_${world.year}`, "naturalization", "chance");

// Direct class (replay, worker):
const rng = new SeededRNG("seed-string");

// API: rng.next() → [0,1), rng.int(min,max), rng.bool(p), rng.uuid("prefix")
```

## EventBus Pattern

```typescript
// Log an event:
logEngineEvent(world, { type: "rikishi_injury", category: "health", phase: "weekly",
  importance: "major", heyaId, rikishiId, title, summary, data: {…}, truthLevel: "public" });

// EventBus shortcuts (for governance/basho/media):
EventBus.governanceRuling(world, heyaId, { incident, reason, score }, "major");

// Query events:
queryEvents(world, { category: "health", limit: 50 });
```

## BardEngine Narrative

- Templates live in `src/engine/bard/domains/*.json` (26 domain files; domain.subdomain.type hierarchy — e.g. `kyujo.json` holds `kyujo.*` paths). No `archive.json` exists.
- `BardEngine.resolve(rng, "path.to.template", { heya, severity, amount })` → `{ text, id, path }`
- Token format in templates: `%HEYA%`, `%AMOUNT%`, `%INTENSITY_LABEL%`, `%HEYA_NAME%`, `%SHIKONA%` — a token is valid wherever that context key is actually supplied; missing keys warn and render `[MISSING: KEY]`
- **generateGovernanceHeadline** (defined in `src/engine/media/MediaEventService.ts`) takes a **named-args object**: `{ world, heyaId, templatePath, severity?, salt? }` — NOT positional args

## generateGovernanceHeadline — Correct Call Signature

```typescript
// CORRECT:
generateGovernanceHeadline({ world, heyaId, templatePath: 'institutional.governance.scandal', severity: "major" });
// WRONG (breaks silently — severity ends up as undefined):
generateGovernanceHeadline(world, heyaId, severity, reason);
```

## Test Setup

- **Runner:** `bun run test` (Vitest, jsdom environment). Do NOT use `bun test` — that invokes Bun's native test runner, which doesn't understand vitest's jsdom environment or setup files.
- **Fast-by-default philosophy:** the default `bun run test` suite must stay fast enough to run on every change. Tests that spawn subprocesses (eslint/knip/madge/tsx), require a prior `bun run build`, or simulate months/years of game time do NOT belong in `tests/unit/` — put them in `tests/slow/` instead.
- **Test suites:**

  | Command | Suite | When to run |
  | --------- | ----- | ------------- |
  | `bun run test` | Fast unit tests (`tests/unit/**`) | Every change / every PR |
  | `bun run test:slow` | Slow gates (`tests/slow/**` — subprocess audits: lintStrictGate, knipGuard, circularDependency, orphan-audit, engineReviewerGate; repo-scaling scans: commandSurfaceCoverage; long sims: headless-playthrough, simulationInvariants, yokozunaPromotionAutoSim, yokozunaPresence, autoSimCoreLoop, junYushoIdBug, TournamentSimulatorJunYusho; build-dependent: bundleBudget) | Adhoc / nightly CI (`slow-tests.yml`); needs `bun run build` first |
  | `bun run test:perf` | Perf benchmarks (`tests/perf/**`) | Adhoc |
  | `bun run test:all` | All three vitest suites | Pre-release verification |
  | `bun run test:e2e:smoke` | Playwright smoke (golden-path, reload-restore) | Adhoc, ~2–4 min |
  | `bun run test:e2e:soak` | Playwright soak (full-basho-lifecycle, year-of-bashos) | Adhoc, ~8–10 min |
  | `bun run test:e2e` | All e2e specs | Adhoc |
  | `bun run test:timings -- <suite>` | Regenerate `docs/audit/test-timings.json` baseline | After suite reorgs / perf work |

- **Runner pool:** all vitest configs use `pool: "vmThreads"` — the jsdom environment is created once per worker (~5x faster suite-wide) while each file still gets an isolated vm context. The fast config also enables `fileParallelism` (no shared-state writers in unit/) and `fsModuleCache` (persistent transform cache — vitest always re-executes tests; it only skips re-transforming unchanged files). Caveat: under vm contexts `globalThis.window` is a non-configurable getter (the jsdom `window.window` self-reference) — tests must never `Object.defineProperty`/`delete`/`stubGlobal` the `window` global itself; set properties *on* the existing window or spy its methods instead.
- **Meta gates** (`tests/unit/meta/`): `noSubprocessInUnitTests` (no `child_process`/`runAutoSim`/`generateInitialWorld`+`simulateEntireBasho` pairing in unit/), `testTimingsBudget` (per-file duration budget vs `test-timings.json`), `factoryDiscipline` (allowlisted local factories only), `testTimeoutBudget` (>5s per-test timeouts in unit/, `vitest.setTimeout` >30s anywhere), `weakAssertionAudit`. See `docs/TESTING.md` for the full tier matrix.
- **Test fixtures:** canonical core is `tests/helpers/utils/factoryCore.ts` — `createRikishiFixture`/`createHeyaFixture`/`createWorldFixture`/`createBashoFixture`/`createOyakataFixture`/`createTalentPoolFixture` plus the relocated singles (`createCandidate`, `mockBoutResult`, `scriptedRng`, …), all on `mergeFixture` deep-merge algebra. The two legacy facades (`MockFactory.ts`, `engine/utils.ts`) are DELETED — the factoryDiscipline ratchet bans reintroduction. Many consumers use transitional aliases (`createRikishiFixture as mockRikishi`) pending the final sweep. Architecture decision: `docs/audit/test-factory-architecture-decision.md`
- **trainingState in mocks** must be `new Map([["heyaId", {...}]])` — it's a Map, not a plain object
- **Coverage thresholds:** lines 73%, branches 61%, functions 64%, statements 75% (v8 provider) — ratchet floor re-baselined v10-R06 after `.tsx`/constants were added to `include`; measured run: 74.0/61.96/64.84/75.91
- **Suite counts drift** — `docs/audit/test-timings.json` is the source of truth (regen via `bun run test:timings -- <suite>`); `docs/TESTING.md` documents the tier matrix. Perf gate: baseline re-seeds on every main push (`always()`), so PR comparisons stay fresh.
- **Command-path note:** engine mutations go through the worker via `sendCommand`. The interactive basho path (`SIMULATE_BOUT` etc.) still resolves on the main thread for match animation, but tactics live on `world.boutTactics` and every world-mutating slice case bumps `state.uiWorldRevision`, which GameContext syncs back to the worker via `LOAD_WORLD`. Never reintroduce a world write that skips this sync.

## Routing (src/app/routes.tsx — TanStack Router)

`routes.tsx` is the source of truth (~45 paths). Highlights: `/` Dashboard, `/stable` (+ `/stable/$id`, `/stable/roster|training|medical|staff|oyakata|infrastructure`), `/basho`, `/banzuke`, `/office/finances`, `/jsa/governance`, `/rikishi/$rikishiId`, `/hall-of-fame`, `/records/*` (history/awards namespace). `/history` and `/museum` are redirect routes into `/records/*` — do not link to them directly.
**Lazy loading:** All page components except `MainMenu`, `NewGameWizard`, and `Dashboard` are lazy-loaded via `React.lazy()` + `Suspense` with a spinner fallback. This splits the bundle into per-route chunks.
**Vendor chunks:** `vite.config.ts` defines manual chunks for `vendor-react`, `vendor-recharts`, `vendor-framer`, `vendor-lucide`.

## Skills (.claude/skills/)

Invoke the matching skill before starting work — they carry repo-specific traps and canonical paths. Rule of thumb: **mechanical loop → a daily-driver command skill; domain work → a specialist; before claiming done → `verify-implementation`.**

**Daily drivers** (command skills, `/name` — the low-friction mechanical loops):

| Skill | Use when |
| ----- | -------- |
| `test` | Running tests — fast suite, domain filters, coverage (slow/perf/e2e pointers included) |
| `check` | Pre-commit hygiene — type-check + lint + format |
| `build` | Production build + bundle analysis |
| `e2e` | Playwright smoke/soak browser tests |
| `sim` | Determinism, autosim, 25-yr diagnostic, bout-physics validation + every scripts/ harness |
| `run-electron` | Electron desktop dev/preview/packaging |

**Domain specialists** (deep-craft advisory — spend energy here, not on boilerplate):

| Skill | Use when |
| ----- | -------- |
| `add-engine-command` | Adding a player-triggered gameplay action (worker command path end-to-end) |
| `ai-agent` | NPC AI / advisor work; AI test groups incl. the player↔NPC parity invariant (specs: `docs/npc-agent-specs/`) |
| `banzuke-torikumi` | Banzuke publishing, promotion/ozeki logic, division quotas, torikumi pairing rules |
| `bout-combat` | Bout physics, tactics, kimarite, kinjite/hiwaza/shinitai/yaocho, SIMULATE_BOUT path |
| `edit-bard-templates` | Editing `engine/bard/domains/*.json`, %TOKEN% placeholders, bard-orchestrator regeneration |
| `manage-stable` | Heya finances, sponsors, facilities, governance/welfare, founding, mergers, elections |
| `scout-recruit` | Scouting, fog-of-war CA/PA, talent pool, foreign limit, NPC bidding, academies |
| `sumo-transcript` | Mining a real sumo broadcast transcript for PBP/feature seeds |
| `train-rikishi` | Training profiles, drills, stats growth, injury/recovery, weight journey |
| `write-engine-test` | Adding any test (tier placement + meta-gate survival) |

**Verification discipline** (the honesty loop):

| Skill | Use when |
| ----- | -------- |
| `verify-implementation` | Before claiming any change "done" — empirical verification discipline |
| `honest-assessment` | Brutally honest, measured codebase/game status checks |
| `ui-honesty-audit` | Auditing UI for fake/hardcoded values and legibility problems |
| `safe-codemod` | Sweeping mechanical edits across many files |
| `perf-audit` | Engine/UI performance measurement and the perf-gate baseline |
| `player-npc-parity` | Full-repo player↔NPC parity sweep — NPC reach for player levers, player visibility for NPC capabilities, fog symmetry |
| `system-surfacing` | Full-repo wired → surfaced → usable sweep — dead services, write-only state, unrouted UI, dead commands |
| `more-better` | High-throughput feature work — route mechanical steps through command skills, protect craft loops |

## Workflow skills (.devin/skills/)

Workflow skills govern how Devin sessions, plans, and shared-tree commits are operated. They complement — and do not replace — the domain/verification skills above.

| Skill | Use when |
| ----- | -------- |
| `session-contract` | Starting or closing any non-trivial implementation, validation, measurement, or audit session |
| `shared-tree-lanes` | Before staging/committing or interpreting owned versus foreign state in the shared tree |
| `plan-lifecycle` | Creating, checkpointing, auditing, resuming, or closing Devin execution plans |

## Agents (.claude/agents/)

The repo's coding personas — each ships ONE small, verified improvement in its lane and commits directly to `main`. Journals live in `docs/agent-journals/`.

| Agent | Lane |
| ----- | ---- |
| `bard` | One small content/narrative enrichment (templates, flavor text) |
| `bolt` | One small measurable performance improvement |
| `curator` | Surface one already-tracked datum in the UI (stat, table, or chart) |
| `mason` | One structural improvement — type tightening, dead code, dedup, zero behavior change |
| `polish` | One small UX improvement — a11y, missing states, copy, edge cases, micro-delight |
| `scout` | Close one meaningful test gap or fix one flaky/broken test |
| `scribe` | One docs improvement — JSDoc, stale comments, module overviews |
| `sentinel` | One small security fix or hardening improvement |

**Journal discipline (mandatory on every agent run):** each persona maps to `docs/agent-journals/<name>.md`. When executing an agent spec — whether as a dedicated subagent or an ad-hoc persona run — (1) read its journal BEFORE starting, and (2) append a dated entry AFTER the work, in that journal's own format (`bard`: Discovery/Rule/Check · `bolt`/`scout`/`scribe`: Learning-or-Gap/Action-or-Pattern · `curator`: Data/Learning/Pattern · `mason`: Finding/Learning/Constraint · `polish`: Issue/Learning/Rule · `sentinel`: Vulnerability/Learning/Prevention). Only journal non-obvious learnings per the agent spec's criteria — never routine "added X" entries — and commit the journal file with the agent's change.

The seven `*Agent.md` design specs for the in-game NPC oyakata brains (`src/engine/npc/agents/*.ts`) live in `docs/npc-agent-specs/` — they are not coding agents.

## Known Issues & Gotchas

1. **`economics.ts`** — `processHeyaFinances()`/`tickWeekEconomics()` were removed (replaced by FinanceCalculator + `tick/phases/monthly/economics/`); `scripts/audit/engine-reviewer.ts` flags any reintroduced call site.
2. **BardEngine token mismatches** — a `%TOKEN%` is only valid where its context key is supplied by the production `resolve()` call site. `tests/unit/engine/bard/templateTokenIntegrity.test.ts` resolves every production path with real context keys — run it when adding templates.
3. **History pages** — `src/pages/HistoryDashboard.tsx` renders under `/records/history`; `/history` and `/museum` are redirect routes into the `/records/*` namespace — link to the `/records/*` paths, not the redirects.
4. **`FogOfWarService.ts`** lives at `src/engine/recruitment/` and imports BardEngine from `"../bard/BardEngine"`. `src/engine/narrative/` holds crisis/rivalry/press services, descriptions, descriptorBands and glossary; the template engine is `engine/bard/`.
5. **`rivalriesProjections`** — reads `world.rivalriesState.heyaRivalryPairs` (structured `Record<string, RivalryPairState>`). Do NOT confuse with the old flat `world.heyaRivalryPairs` field which was removed.
6. **`engine/index.ts` barrel removed** — import directly from subsystem files (e.g. `@/engine/recruitment/ScoutingService`).
7. **Basho termination is interactive** — the tick pipeline never calls `endBasho`; the player clicks "End Basho" (`bashoSlice`). Multi-day advance halts at `day > 15` (`shouldHaltAdvance`).
