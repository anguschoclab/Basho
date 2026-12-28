# Player↔NPC Parity Audit

> Generated 2026-12-08 by the `player-npc-parity` skill — **first full sweep** (75-command union enumerated from `src/engine/worker/types.ts`; prior content was seeded structure). Point-in-time snapshot — rows may be superseded; re-verify before acting on them.

## Method

Every `EngineCommand` union member was classified by tracing its handler in `src/engine/worker/commands/*.ts` and searching the canonical NPC surface for an equivalent reach path: the 8 agents (`src/engine/npc/agents/`), the decision executor (`src/engine/npc/execution.ts` — 7 domains: finance, governance, infrastructure, recruitment, rivalry, narrative, culture), decision workers (`npcAIWorkers.ts`, `weekly/workers.ts`), strategy calculators (`npc/strategy/`), in-phase behaviors (`phase01_week_npc_ai.ts`: `maybeAssignNPCMentors`, `maybeAssignNPCSparringPairs`, `electFactionPostures`, `resolveAgencyRequests`), and NPC recruitment (`TalentPoolNPCRecruitment.ts`).

Gates green at sweep time (8 files / 37 tests): `npcFinanceParity`, `player-advisor-integration`, `npc-legacy-path`, `npc-wiring`, `npcFog`, `aiSurfacing`, `isPlayerOwned`, `npc-ai-integration`.

Statuses: `symmetric` · `player-only-justified` · `npc-only-justified` · `GAP`. Directions: `player→NPC` (player lever, NPC reach) and `npc→player` (NPC capability, player lever/visibility).

## GAP found this sweep

| Lever / capability | Direction | Status | Evidence | Action |
| --- | --- | --- | --- | --- |
| SET_HEYA_DIET / SET_RIKISHI_DIET | player→NPC | **CLOSED** | NPC heyas now manage `activeDiet` weekly through `applyNpcDietManagement` in `src/engine/npc/weekly/agents.ts` — premium when welfare risk enters the 35+ pre-consequence band (council consequences begin at 45) with comfortable finances, austerity when the runway is critical/desperate, maintenance hysteresis on recovery (risk < 20 / runway restored). Regression coverage: `tests/unit/engine/npc/npcDietManagement.test.ts` (6 cases). Verified in simulation: heyas near the consequence band defend themselves; healthy heyas stay on maintenance. heavy_bulk remains player-only by design — its weight-gain tradeoff is roster construction, not welfare management; per-rikishi diet overrides likewise remain a player optimization layer. |

| SET_TRAINING_INTENSITY / SET_TRAINING_FOCUS / SET_TRAINING_RECOVERY (training culture, W6.5) | player→NPC | symmetric (role-appropriate equivalence) | NPC intensity decisions synthesize stable tradition + oyakata personality (`decideTrainingIntensity` rewrite): tradition baseline, tenure/validation-weighted imprint, tradition-coupled crisis response. The player IS the master — unconstrained by house culture — but the INSTITUTION reacts identically on both sides: the basho-end emergence writer (`trainingCultureFeedback.ts` in `concludeBashoCompetition`) accumulates culture drift from ACTUAL practice × results for player and NPC heyas through one universal path (parity pinned in `trainingCultureWiring.test.ts`). Player visibility: `StableCultureCard` on TrainingPage (own tradition, drift, transitions); rival cultures surface in `rivalStablesProjections` — reputation public, drift/transition insider-scouted, no raw numbers. Regime shifts emit canonical feed events (`training` category). All numerics centralized: `constants/engine/trainingCulture.ts`. | — |

## Verified symmetric clusters

| Lever / capability | Direction | Status | Evidence | Action |
| --- | --- | --- | --- | --- |
| LIST_FOR_TRANSFER / MAKE_TRANSFER_OFFER / WITHDRAW_TRANSFER | player→NPC | symmetric | L4B/C10 transfer market — one canonical state machine (`src/engine/transfers/stateMachine.ts`) serves both directions: player commands route through `worker/commands/transfers.ts` (ownership-gated, resolveImpacts + syncAndDigest); NPCs evaluate through `cognition/transferCognition.ts` (buyer interest / proactive listing / cold-feet withdrawal), arbitrate transfer intents in the same portfolio kernel, and execute through `execution.ts` — `makeTransferOffer`/`createTransferListing` are the identical functions the player commands call, including the silent-no-op detection. Seller acceptance of player offers uses the same `evaluateSellerAcceptance` arithmetic as for NPC offers. Market visibility is fog-appropriate for both: the presenter projection (`transferMarketProjections.ts`) bands asking prices and exposes exact terms only to parties; NPC buyers never read hidden talent or exact seller internals (npcFog-scanned). | — |
| Torikumi influence (matchmaking_avoid favor / rivalry influence intent) | player↔NPC | symmetric | L5/C11.4 — one canonical registration (`src/engine/matchmaking/torikumiInfluence.ts` `registerTorikumiInfluence`) serves both paths: the player configures direction/target/bouts in GovernancePoliticsTab and commands through REQUEST_POLITICAL_FAVOR; NPCs assemble appetite in RivalryAgent, arbitrate through the same portfolio kernel (domain cooldown), and execute in `tryTorikumiInfluence` — identical validation (cap 2/heya/basho, one-per-basho, target validity), identical cost (8 capital/bout debited at registration), identical SCHEDULING_WHISPERS visibility event. Legal-reordering-only application in the swiss builder — hard pairing rules invariant for both. | — |
| OFFER_CONTRACT / SCOUT_CANDIDATE / SCOUT_POOL / SEND_SCOUT / POACH_CANDIDATE / PROMOTE_INTAKE | player→NPC | symmetric | `src/engine/generation/TalentPoolNPCRecruitment.ts` — NPC bidding with `recruitment.shouldBid`/`bidStrategy`/`maxBid` decisions in `execution.ts`; RecruitmentAgent. L4A: SEND_SCOUT now genuinely symmetric — NPCs dispatch canonical scout missions (identical cost table/staff validation/concurrency) via `scoutMissionCognition.ts` evaluation + `tryScoutMissionDispatch` execution; NPC scout hiring through canonical staff machinery; bidding attention bounded by the cap-8 portfolio. | — |
| HIRE_STAFF / FIRE_STAFF / HIRE_STAFF_CANDIDATE / INVEST_IN_FACILITY / BUILD_INFRASTRUCTURE / REPAIR_INFRASTRUCTURE / BUY_PHYSIO / RECRUIT_SPONSOR / RENEW_SPONSOR / PREPAY_LOAN / BUY_MYOSEKI / LEASE_MYOSEKI / LIST_MYOSEKI_FOR_SALE / RETURN_MYOSEKI_LEASE / REQUEST_BAILOUT | player→NPC | symmetric | FinanceAgent + `decisions.finance`/`decisions.infrastructure` in `execution.ts` (shouldBuyMyoseki, shouldInvestInFacilities, shouldSeekRescue + `tryMyosekiPurchase`); sponsor re-acquisition fixed `5107e1543`; `npcFinanceParity` gate proves same-calculator rules | — |
| ISSUE_RULING / SPEND_POLITICAL_CAPITAL / REQUEST_POLITICAL_FAVOR / RESOLVE_CRISIS / CHANGE_ICHIMON / TRIGGER_SUCCESSION | player→NPC | symmetric | GovernanceAgent + `decisions.governance` (shouldReduceScandal, shouldUsePoliticalFavor); CrisisAgent (`agents/CrisisAgent.ts`); factions.ts ichimon politics; succession in StrategicPlanner | — |
| PROPOSE_COUNCIL_MOTION / VOTE_COUNCIL_MOTION | player→NPC | symmetric (mechanism differs) | `RikishiCouncilService.ts:207` — council votes resolve through committee deliberation at convening time (`CommitteeCase` weights: kaicho endorsement, proposer status); NPC delegates participate structurally. `buildDefaultMotion` auto-proposes when the player doesn't. The player's VOTE is a weight input, not a ballot NPCs lack. | — |
| HANDLE_MEDIA_EVENT / APPLY_PRESS_CONFERENCE | player→NPC | symmetric | MediaAgent (`agents/MediaAgent.ts`); `PostBashoPressService.ts:48` explicitly generates press-conference lines for NPC rikishi — NPCs get press outcomes automatically, the player responds interactively. Same effect channel. | — |
| CONSULT_URANAI / PERFORM_RITUAL / SET_RITUAL_POLICY / SCHEDULE_CULTURAL_EVENT | player→NPC | symmetric | CulturalAgent + `decisions.culture` execution (`execution.ts:350` — `shouldAct`/`targetPersonId`/`action` with oyakata-memory cooldown) | — |
| SET_TSUKEBITO / REMOVE_TSUKEBITO | player→NPC | symmetric (auto-assignment) | Initially mis-classified as a GAP in this sweep, then re-verified: `phase01_week_training.ts:97-160` iterates ALL active rikishi heya-agnostically — any senior sekitori without assignments gets `assignTsukebito` auto-assignment in the weekly tick, benefits included. The player command only sets the `tsukebitoPlayerSet` override flag. Since senior benefit (`count × TSUKEBITO_TRAINING_BOOST`) and junior benefit are identity-independent — no affinity/matching mechanic exists in `assignTsukebito` — manual selection confers no mechanical edge over auto-assignment. The lever is cosmetic roleplay control. | — |
| ASSIGN_MENTOR / REMOVE_MENTOR / ADD_SPARRING_PAIR / REMOVE_SPARRING_PAIR / REQUEST_DEGEIKO | player→NPC | symmetric | `phase01_week_npc_ai.ts` in-phase behaviors: `maybeAssignNPCMentors` (:334), `maybeAssignNPCSparringPairs` (:399), `resolveAgencyRequests` (:206); degeiko in LoopDecisionEngine + weekly/agents | — |
| SET_TRAINING_STATE / SET_RIKISHI_EFFORT / WITHDRAW_RIKISHI / RETIRE_RIKISHI | player→NPC | symmetric | `npcAIWorkers.ts:47,121` — NPC training-focus proposals; kyujo withdrawal logic (:166); `npc/strategy/npcRetirementStrategy.ts` | — |
| BUILD_YOUTH_ACADEMY / INVEST_ACADEMY / MANAGE_ACADEMY / HIRE_ACADEMY_STAFF / UPGRADE_YOUTH_ACADEMY / BUILD_FOREIGN_ACADEMY | player→NPC | symmetric | Academy references in `StrategicPlanner.ts` / `TacticalCoordinator.ts` / npcTypes — academy investment is part of NPC strategic planning | deepen verification: confirm execution path reaches `HIRE_ACADEMY_STAFF`-equivalent effects, not just planning |
| ACCEPT_EXHIBITION / DECLINE_EXHIBITION | player→NPC | symmetric | Exhibition handling in `npcAIWorkers.ts` / `weekly/workers.ts` / `weekly/agents.ts` | — |
| SET_KESHO_CONFIG | player→NPC | npc-only-justified-inverse | Cosmetic/aesthetic configuration (kesho-mawashi presentation). No mechanical effect — NPCs not needing it is correct. Verify: if any sponsor/merch effect derives from kesho config, reclassify. | verify cosmetic-only |
| SET_SCOUTING_INVESTMENT | player→NPC | symmetric | Scouting investment folds into recruitment strategy evaluation (RecruitmentAgent context) | — |

## Player-only commands (documented exemptions)

| Lever | Direction | Status | Evidence | Action |
| --- | --- | --- | --- | --- |
| START_WORLD / LOAD_WORLD / PAUSE_SIM / RESUME_SIM / TICK_DAY / TICK_MULTIPLE_DAYS / GO_ON_HOLIDAY | player→NPC | player-only-justified | session/time-control meta commands (`worker/commands/meta.ts`); GO_ON_HOLIDAY is player fast-forward UX | — |
| BOOKMARK_ENTITY / UNBOOKMARK_ENTITY / UPDATE_BOOKMARK_NOTE | player→NPC | player-only-justified | pure UI state | — |
| ADVANCE_TUTORIAL_STEP / SET_TUTORIAL_FLAG / COMPLETE_TUTORIAL / FINISH_EXHIBITION / PLAYER_FOUND_STABLE | player→NPC | player-only-justified | tutorial/game-setup flow | — |
| RESOLVE_LOOP_DECISION | player→NPC | player-only-justified | shared decision queue; NPCs resolve their own loop decisions in-engine | — |

## Sweep B — NPC capability visibility

The `aiSurfacing` gate enforces that NPC agent activity emits canonical events mapped by `npcAgentProjections.ts` into `NPCAgentFeed`. All 7 decision domains in `execution.ts` push executed-domain markers (`executedDomains`) that surface through the feed. No silent NPC capability found in this sweep beyond the GAP row (an absence, not a hidden power).

## Sweep C — shared rules + fog symmetry

Enforced by green gates: `npcFinanceParity` (same calculators), `npcFog` (perceived-channel only — `talentSeed`/`potentialStats` never reach agents), `player-advisor-integration` (advisor builds through the same perception builders), `isPlayerOwned` (ownership derives from `world.playerHeyaId` only). `selectNPCHeyasForWeek` rotation (~1/3 skip per interim week) verified as a perf lever, not structural unreachability — skipped heyas are re-evaluated on subsequent weeks.

## Follow-ups

1. ~~Decide the diet GAP (low)~~ — RESOLVED: implemented NPC diet management (heya-level welfare lever); see the SET_HEYA_DIET row.
2. Deepen verification on academy execution paths (planning references confirmed; execution-level evidence thinner).
3. Verify kesho config is truly cosmetic-only.
4. Update `worker-command-surface.md` — it still documents 67 commands; the union now has 75.
