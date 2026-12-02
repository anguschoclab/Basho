# Scribe's Journal

## 2026-12-01 - [AutoSimService] runAutoSim silent non-mutation contract

**Gap:** `runAutoSim(world, config)` JSDoc said only "The starting world state" — nothing told callers the argument is not mutated. Two separate journal entries record callers falling into this trap (reading the input world post-sim and seeing stale state).
**Truth:** The sim runs on an internal shallow copy (`{...world, _autonomousSim: true}`) and every subsequent mutation flows through `resolveImpacts`-built new objects. The post-sim world only exists as `result.finalWorld`.
**Watch:** Other service entry-points that clone-then-sim internally — any function returning `finalWorld`/`result.world` instead of mutating its argument needs that contract in the docblock, not just in journals.

## 2026-11-18 - Phantom tick-phase numbers propagate across agent-facing docs

**Gap:** `.claude/CLAUDE.md`, `.claude/skills/train-rikishi/SKILL.md`, and `.claude/skills/manage-stable/SKILL.md` all described a monolithic numeric tick order with `phase01_economy`, `phase03_progression`, `phase04_welfare`, and `phase05_monthly_*` — none of which exist in `src/engine/tick/phases/` (no `phase03_*`/`phase04_*` files at all). train-rikishi also had the order backwards (training/health before `phase02_context`).
**Truth:** `advanceOneDay` runs `phase00_preflight` → `phase01_daily_micro` (fused econ/welfare/sponsors/drama) → basho tactics+bouts, then on weekly gates spreads in the whole `bashoPipeline`/`offSeasonPipeline` array — both open `phase01_week_economy → phase02_context` and close `phase06_narrative`. Month/year boundary phases (`phase05_monthly_boundary`, `phase01_monthly_market`, `phase06_yearly_boundary`) are appended to the weekly tick that carries the boundary — never standalone cadences.
**Watch:** Phase-number docs anywhere else (skills, plans, audit graphs) may still describe the pre-pipeline-array layout. The `phaseNN_` prefix is a historical numbering, not an execution order — `phase01_week_*` runs after `phase02_context` inside the same pipeline array. `docs/audit/architecture/phase-dependency-graph.md` is the canonical reference; archived graph copies are historical only.

---

## Archived `.Jules/` entries (folded in v20 consolidation)

## 2024-07-06 - [EntityService] ensureNestedState Map initialization gap

**Gap:** The JSDoc claimed it "Automatically determines if the root should be a Map or POJO based on the field name", which implies dynamic detection.
**Truth:** It actually uses a hardcoded array of field names (`["rikishi", "heyas", "oyakata", "staff", "trainingState", "closedHeyas"]`). Other fields intended as Maps (like `sparringPairs` or `historicalRikishi`) will be incorrectly initialized as POJOs.
**Watch:** Anywhere `ensureNestedState` is used for new `WorldState` IdMapRuntime fields that aren't in the allowlist.

## 2025-07-05 - StateImpact Immutability Contract

**Gap:** The StateImpact interface documentation did not explicitly state the deep immutability and absolute state (idempotency) requirements for the provided partials, which are essential for the Collector-Resolver pattern.
**Truth:** ImpactResolver shallow merges the partials. If nested objects or arrays are shared/mutated outside the patch, it breaks determinism and state history tracking.
**Watch:** Other interfaces participating in the Collector-Resolver pattern, like event payloads.

## 2024-07-08 - [tickDaily.ts] Stale Pipeline Order Docs

**Gap:** The JSDoc for `advanceOneDay` contained a legacy 9-step pipeline order (e.g., claiming it handles "Basho tournament day") and was completely duplicated in the file.
**Truth:** The logic was migrated to a Strict Pipeline Architecture that delegates to `bashoPipeline` and `offSeasonPipeline`. Basho combat logic is explicitly not handled within this daily tick.
**Watch:** Other files in `src/engine/tick` that may still have legacy Constitution A3.1 monolithic comments instead of pipeline runner logic.

## 2024-07-06 - [EntityService] ensureNestedState Map initialization gap

**Gap:** The JSDoc claimed it "Automatically determines if the root should be a Map or POJO based on the field name", which implies dynamic detection.
**Truth:** It actually uses a hardcoded array of field names (`["rikishi", "heyas", "oyakata", "staff", "trainingState", "closedHeyas", "sparringPairs"]`). Other fields intended as Maps (like `historicalRikishi` or `heyaBrandIdentities`) will be incorrectly initialized as POJOs.
**Watch:** Anywhere `ensureNestedState` is used for new `WorldState` IdMapRuntime fields that aren't in the allowlist.

## 2025-07-06 - [EntityCollection] Stale asMap Query Option Trap

**Gap:** The JSDoc for `EntityQueryOptions.asMap` claimed it "returns a Map instead of an Array for O(1) specific lookup."
**Truth:** The implementation of `EntityCollection.getRikishi` ignores this option entirely and unconditionally returns a `Rikishi[]` array, leading to potential runtime crashes if a caller uses `.get()`.
**Watch:** Other options in query interfaces that might have been abandoned during performance optimizations.

## 2025-07-06 - [README] Dead determinism command

**Gap:** The README instructed developers to run `bun run check:determinism` to verify determinism.
**Truth:** There is no such script in `package.json`. The correct static analysis command is `bun scripts/engine-reviewer.ts`.
**Watch:** Other onboarding commands in the README that may have drifted from `package.json`.

## 2024-07-13 - [logEngineEvent] Direct state mutation contract

**Gap:** The JSDoc for `logEngineEvent` (and by extension `EventBus`) didn't mention that it mutates `world.events` in-place, which violates the strict pure-pipeline architecture if called directly.
**Truth:** `logEngineEvent` mutates `world.events.log` and `world.events.dedupe`. Pure simulation phases must queue events in `StateImpact.events` instead of calling this or `EventBus` directly.
**Watch:** Legacy simulation phases that might still be importing and calling `EventBus` directly instead of using the `StateImpact` collector.

## 2024-07-15 - [tickDaily.ts] Stale Constitution Top-Level Comment

**Gap:** The top-level documentation block incorrectly referred to "Canon Daily Tick Pipeline (A3.1 / A4.1)" and "Basho Constitution v1.2", listing a monolithic 9-step sequence that had been removed.
**Truth:** The logic was migrated to a Strict Pipeline Architecture that delegates to `bashoPipeline` and `offSeasonPipeline`.
**Watch:** Other files in `src/engine/tick` that may still have legacy monolithic comments in their top-level summaries instead of mentioning the pipeline runner.

## 2026-07-19 - [ImpactResolver] Mutable Accumulator JSDoc Trap

**Gap:** The JSDoc for `resolveImpacts` claimed it "Uses a single mutable accumulator to avoid redundant WorldState copies."
**Truth:** `resolveImpacts` uses `_applyImpact` which sequentially returns shallow copies of `result` and internal maps for each impact applied, making multiple O(N) allocations instead of mutating an accumulator.
**Watch:** Other parts of the Collector-Resolver pattern or performance-focused comments claiming "no redundant copies" without verifying the internal logic.

## 2026-07-19 - [ImpactResolver] Mutable Accumulator JSDoc Trap

**Gap:** The JSDoc for `_applyImpact` claimed it uses a "mutable accumulator to avoid redundant WorldState copies."
**Truth:** `_applyImpact` does not mutate a single accumulator in-place. Through its internal operations and `applyEntityUpdates`, it sequentially creates and returns multiple shallow copies of the result and its internal Maps, leading to multiple allocations per impact.
**Watch:** Other parts of the Collector-Resolver pattern or performance-focused comments claiming "no redundant copies" without verifying the internal logic.

## 2025-07-29 - [tickDaily.ts] Stale Basho Bouts and Monthly Market Pipeline Docs

**Gap:** The JSDoc for `advanceOneDay` claimed daily micro-phases include the market phase, and explicitly stated that Basho combat resolution is NOT handled in the tick pipeline.
**Truth:** The monthly market phase now only runs weekly on month boundaries (P3.7). Furthermore, `phase01_basho_bouts` is explicitly injected into the daily pipeline during `active_basho` to handle combat simulation internally.
**Watch:** Other high-level orchestration comments that haven't been updated since the P3.7 and active_basho bout injection changes.

## 2026-07-31 - [DramaMatchmaker] Stale ApplyDramaBudget Swaps Count

**Gap:** The JSDoc for `applyDramaBudget` claimed it "uses a greedy algorithm that tries up to 3 swaps" and didn't document the `rivalryState` parameter.
**Truth:** It actually scales the swap limit to 5 when there are active rivalry pairs provided via the undocumented `rivalryState` map, maximizing drama where grudges are involved.
**Watch:** Anywhere hardcoded limits are stated in algorithmic documentation, they might have been made dynamic for later narrative features (like rivalries).
