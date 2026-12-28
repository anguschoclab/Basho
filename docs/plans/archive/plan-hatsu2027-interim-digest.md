# W AB — Hatsu-2027 interim digest transcript workstream — VALIDATED + SDD execution-ready

Mine seven verified-real December 2026 sumo news-digest transcripts for inter-basho media texture, officials-scandal, ceremony-coverage, and records features — every claim validated against the codebase with exact contracts, test-first scheduling, and verification gates; analysis-only delivery, implementation deferred to parallel scheduling.

## Status

**ANALYSIS + VALIDATION COMPLETE — implementation NOT started.** User decisions (2026-12-27): analysis-only for now; when implemented, may run parallel with the D25 momentum lane (disjoint surfaces). Validated at HEAD `0b034df6c` + foreign-lane state (L1 ManagerTraits, save 1.27.0). Workstream letter **W AB** — next unused per megaplan §1.

## 1. Transcript provenance — VERIFIED REAL NEWS

Inter-basho press digests + banzuke-day analysis, Hatsu 2027 buildup (Dec 20–27, 2026). Seven pasted files, deduplicated (~8,000 words unique). Web verification confirms verbatim-real events:

| Transcript claim | Real-life verification |
|---|---|
| Kitanowaka → Kitanofuji name inheritance, fan backlash, "winning is how I repay him" | REAL — Dec 20-22, Hakkaku stable, M12w Hatsu 2027; late 52nd yokozuna scouted him in Sakata, died Nov 2024 |
| Gyoji dismissed for dohyo-matsuri equipment embezzlement (~¥550k, boat races) | REAL — Dec 24 emergency board meeting; makushita-below gyoji; full retirement-pay forfeiture; no criminal charges; executive-signoff reform; June-2025 precedent Kimura Ginjiro ¥21.87M rikishi-kai fund |
| Asahifuji fastest makuuchi rise — record 7 tournaments | REAL — broke 9-basho record (Jokoryu/Takerufuji/Aonishiki); 24yo Mongolian Isegahama; **4.5 years as trainee because foreign slot occupied**; 46-4, four straight lower-div titles; master urges +10kg |
| Kotogaume death at 63, last man to beat Chiyonofuji before the 53-streak | REAL — Dec 23, heart attack during back-surgery hospitalization; Hana no Sanpachi-gumi; Hakkaku class-of-'79 tribute; funeral Dec 27 |
| PM Takaichi meets Onosato, won't mount dohyo, Hanshin Tigers bond | REAL — Dec 25, Prime Minister's Office, official government video |
| Kazekeno makuuchi debut | REAL — M15w Hatsu 2027 |

Prior digest coverage already shipped: W AA (AA1–AA18) — pressers, shikona inheritance, pledges, annual-wins board, YDC, illness→death pipeline, interview additions.

## 2. Validation results — verdicts on the draft plan's own assumptions

| # | Draft claim | Verdict | Evidence + consequence |
|---|---|---|---|
| V1 | careerHistory can derive fewest-basho-to-makuuchi | **V-DISPROVED** | `careerHistory` is bounded to a **6-entry window** (`types/history.ts:48` comment) — a 7-basho riser's debut entry is already gone at first-makuuchi-entry time. AB2 requires a **new persisted counter** `careerBashoCount`. |
| V2 | Practice-bout volumes/scores exist to report honestly | **V-DISPROVED** | `applyWeeklyDegeiko` (`DegeikoService.ts:158-230`) writes only flat stat gains (technique/experience/fatigue) + `practicePartners` links. **No volumes, no scorelines, no session detail.** AB6 as "media reading existing data" would fabricate — requires a real seeded practice-session simulator whose persisted outputs media reports. |
| V3 | Weddings need a generative mechanic; narrative-only small | **V-CORRECTED** | `rikishi_marriage` chain **already exists** (`chainRegistry.ts:2062`) — sekitori-gated (`guard: hasSekitori`), 52-week cooldown, proposal/announcement/resentment stages. AB11 becomes an extension (in-law/media texture), not new machinery. NOTE: the chain carries legacy integer momentum effects (+2/−2/+1/−3) — it is inside the **D25 migration inventory**; AB11 adds bard paths only, never touches `effects`. |
| V4 | Gyoji are abstract (no entities) | **V-DISPROVED** | Gyoji ARE persistent entities: `world.gyojiPool?: Gyoji[]` (`types/world.ts:580`), generated at WorldFactory with `id, name, rank, accuracy, yearsActive, age, hereditaryTitle, boutsOfficiated, callsReversed` (`GyojiService.ts:11-45`). Scandal substrate exists; missing: integrity attribute, **master/heya affiliation** (real texture references protecting the master — v1 omits, see AB13 scope). |
| V5 | "Signed-but-not-yet-materialized" pending state exists for trainee queue | **V-DISPROVED** | No such state — signing ≈ materialization (`materializeCandidateToRikishiInternal` runs in the signing pass, `TalentPoolNPCRecruitment.ts:190-198`). Foreign-blocked candidates simply never sign (`isCandidateForeignBlocked`, `talentPoolReads.ts:211`). AB5 requires new `isTrainee` rikishi status. |
| V6 | Naturalization interacts with foreign slot | **V-CONFIRMED** | `countsAsForeign(r, currentYear)` + `NATURALIZATION_YEARS` (`citizenshipUtils.ts:60-80`) — naturalized rikishi free the slot. AB5's slot-freeing trigger must fire on naturalization as well as retirement/transfer. |
| V7 | Digest emitter pattern | **V-CONFIRMED** | `logEvent("BASHO_STATUS", "promotion", { …, narrative: PbpLine[] }, { importance: "notable" })` — exact surfacing pattern at `sekitoriPresser.ts:148-163`. All AB emitters reuse it. |
| V8 | AB1 integration point | **V-CONFIRMED** | `movements.ts:120` — after `emitSekitoriPresser(world, result.events, builder)`, with `result.events: MovementEvent[]` + `result.deliberations` in scope. |
| V9 | Venue metadata for Tokyo-basho gating | **V-CONFIRMED** | `venue`/`venueJp` on basho metadata (`types/basho.ts:52-54`); basho names `hatsu\|haru\|natsu\|nagoya\|aki\|kyushu`. Tokyo = hatsu/natsu/aki. |
| V10 | Pledge substrate for AB14 | **V-CONFIRMED** | `rikishi.pledge` exists (AA13, read at `sekitoriPresser.ts:144`); extend the goal union. |
| V11 | **LATENT BUG discovered during validation** | **NEW FINDING** | AA11 `brother_pace` reads `sekitoriSiblings[0].careerHistory?.length` (`sekitoriPresser.ts:108`) — bounded to ≤6 by the window, so "my brother took N basho" is wrong (capped) for any veteran sibling. Real transcript value: 11 basho. Fixed by the same `careerBashoCount` counter AB2 introduces → **AB0**. |

## 3. Cross-cutting contracts (pin once, apply to every item)

### 3.1 Type additions

```typescript
// types/rikishi.ts — additive, zero-backcompat authorized (saves reject)
careerBashoCount: number;          // total professional basho entered, never resets;
                                   // incremented at the same site as consecutiveBashoFought
makuuchiDebutBashoCount?: number;  // careerBashoCount at FIRST makuuchi entry; write-once
isTrainee?: true;                  // AB5 — signed foreign recruit awaiting slot; excludes from
                                   // maezumo entry, division rosters, torikumi, foreign-count
traineeSinceYear?: number;
traineeSinceWeek?: number;
minorIllness?: {                   // AB7 — mirrors seriousIllness cluster exactly
  type: string;                    // "influenza" | "fever" | "cellulitis" | "cold"
  onsetYear: number;
  onsetWeek: number;
  weeksRemaining: number;          // 1-2 typical, 3 max
};
pendingDanpatsu?: {                // AB9 — on the RETIRED summary side see §6.9;
  bashoYear: number;               // scheduling happens at retirement processing
  bashoMonth: number;
} | undefined;

// types/gyoji.ts — AB13
integrity: number;                 // 0-100, generated at creation, hidden (no UI exposure
                                   // except post-scandal revelation), drives incident rate
```

`careerBashoCount` increment site: wherever `consecutiveBashoFought` increments (locate exact phase at implementation start — candidate: basho conclusion/publish; the counter increments per basho ENTERED regardless of kyujo, matching the real record semantics "tournaments since debut" — absence-inclusive. Edge: `isEphemeralMaezumo` minted fillers never increment; `isBanzukeGai` years still count since the rikishi is a professional — matches real record-keeping).

`makuuchiDebutBashoCount` write-once detection (exact): at banzuke publish, MovementEvent with `to`-division makuuchi where `divisionRecords.makuuchi` career bouts (wins+losses+absences) == 0 AND no prior makuuchi snapshot in careerHistory AND field not already set. Banzuke-gai/returning cases: the first-write-wins rule means a rikishi who entered makuuchi once never rewrites. Tsukedashi entrants count from their first professional basho (elevated debut counts as basho 1 — real-record semantics since 1958 exclude tsukedashi; the game records them in the same board but the digest copy must not claim cross-era real-world comparisons — game-internal framing only).

### 3.2 Codec/persistence

All new rikishi fields: `rikishiCodec.ts` — `careerBashoCount`/`makuuchiDebutBashoCount` as `optNum`→required-or-optional matching zero-backcompat choice (recommend: `careerBashoCount` required with decode-default 0 for genesis-generated worlds ONLY via migration-free rejection — user authorized zero backcompat: **save version does not need bumping for W AB alone IF fields are optional-with-defaults; DECISION: make them optional-with-defaults, no version bump**, since all additions are additive-optional and genesis paths populate them going forward). `minorIllness` cluster codec mirrors `seriousIllness` codec shape. `gyojiPool` integrity: gyoji codec location to be confirmed at implementation (pool may serialize inside world codec — grep `gyojiPool` in persistence at implementation start; if pool is regenerated deterministically per-load instead of persisted, integrity must derive from the gyoji seed, NOT a stored field — **escalation gate G4**).

### 3.3 Bard contract

- New domain paths: `media.banzuke_digest.*`, `media.signing.*`, `media.keiko.*`, `media.physique.*`, `media.committee.*`, `media.yokozuna_belt.*`, `events.narrative.tribute.*`, `events.narrative.danpatsu.*`, `institutional.gyoji_scandal.*`
- Token discipline per edit-bard-templates skill: a token is valid only where the call site supplies the key. Every resolve call supplies `%SHIKONA%` + rikishiId minimum; call sites must be written literal-path (token-integrity audit classification).
- Gate: `bun run test -- tests/unit/engine/bard/templateTokenIntegrity.test.ts` must pass after every bard edit.
- Hand-edited JSON only (no orchestrator run needed); `typos` pass on edited files.

### 3.4 Test-first protocol (per write-engine-test skill)

- Placement: `tests/unit/engine/<domain>/` mirroring src. NO unit test may simulate months+ — multi-basho sequencing tests use fixture-constructed worlds at the target state, not simulated time. Any determinism double-run verification is a script (`scripts/sim/determinism-double-run.ts` harness), not a vitest.
- Factories: `tests/helpers/utils/factoryCore.ts` only; `trainingState` as `new Map(...)`; minimal-patch overrides.
- Assertions: exact payloads, wrong-target controls where id-confusion is the defect class; no `expect.any`; capture-and-`toBeInstanceOf` for internally-constructed deps.
- Red captures: `scratch/redcaptures/` per repo protocol, before production edits, in-commit.
- Timings: `bun run test:timings -- fast` regen in the same commit that adds test files.
- Quality ratchet: pin foreign in-flight files at exact HEAD-scanned values when regenerating.

### 3.5 Verification battery (exact commands, per implementation commit)

```bash
bun run type-check          # node node_modules/typescript/bin/tsc --build --force — NOT bunx tsc
bun run lint                # oxlint --type-aware
bun run build               # required before any slow-suite run
bun run test                # fast suite, must stay green
bun run test -- tests/unit/engine/bard/templateTokenIntegrity.test.ts   # after bard edits
typos <edited files>        # after prose/template edits
```

Mechanic items (AB5/AB7/AB9/AB13) additionally: `scripts/sim/determinism-double-run.ts` byte-identical over the harness's standard horizon before merge; narrative-only items need one determinism run at workstream close. Slow suite (`bun run test:slow`) before the workstream-closing commit.

### 3.6 Escalation gates — halt for human sign-off

- **G1**: any item whose implementation reveals the spec's integration point has moved/renamed (foreign-lane drift) — re-validate, don't improvise.
- **G2**: AB5 scope confirmation at implementation start (full mechanic vs defer — the user already leaning-parallel; the mechanic is 3-4x the median item cost).
- **G3**: any temptation to emit unverifiable precision in media copy (e.g. practice scorelines not backed by the simulator's persisted output) — stop; honesty violations are the ui-honesty-audit defect class.
- **G4**: if `gyojiPool` is regenerated rather than persisted, the integrity-attribute design changes (seed-derived vs stored) — confirm before writing AB13 tests.
- **G5**: momentum-adjacent prose — if any bard copy references momentum/form bands, classify per the D25 freeze inventory BEFORE writing (prose is exclusion-class, but the inventory must not desync).

## 4. Workstream items — executable specifications

Scheduling note: item dependency order is **AB0/AB2 → AB1 → rest arbitrary**; AB5 and AB13 are the two mechanics-heavy items and may be peeled into their own mini-lanes without blocking the texture items (decision G2/scope). Suggested commit granularity: one item per commit, tests-first inside each.

### AB0 — fix AA11 brother_pace window bug (prerequisite, tiny)
- **Defect**: `sekitoriPresser.ts:108` reads `careerHistory?.length` — 6-capped. Fix: use `careerBashoCount` of the sibling at sekitori arrival — but that timestamp isn't stored. Exact contract: brother-pace line uses the sibling's `careerBashoCount` **only when** the sibling has never been demoted from sekitori (continuous rise ⇒ count-at-arrival == count-now is still wrong). Correct exact semantics: compute pace as basho-from-debut-to-first-sekitori-entry using the same write-once pattern — add `sekitoriDebutBashoCount?: number` written at first juryo-or-makuuchi entry (same detection shape as §3.1). Line suppressed when the field is absent (legacy-generated rikishi) — never emit a wrong number.
- **Tests** (`tests/unit/engine/banzuke/sekitoriPresser.test.ts` extension): fixture sibling with `sekitoriDebutBashoCount: 11` → emitted line contains "11"; fixture with absent field → no brother_pace line; fixture with count 4 → "4" (not window-capped garbage).

### AB1 — banzuke-day analysis digest emitter
- **Integration**: new `src/engine/media/banzukeDigest.ts`, `emitBanzukeDigest(world, result.events, builder)` called from `movements.ts` immediately after the `emitSekitoriPresser` call (:120).
- **Inputs**: `result.events: MovementEvent[]` (fields: rikishiId/from/to/kind/moveDistance/isJumpPromotion/isSekitoriPromotion/isSanyakuPromotion), world records (`world.records` active boards), per-rikishi state.
- **Headline classes, exact priority order** (emit at most 6 per publish, first-match-wins per class, one headline per rikishi):
  1. `hat_trick_watch` — any rikishi with `consecutiveYusho === 2` entering the basho (yokozuna or not; copy variant for ozeki-and-below)
  2. `kadoban_math` — ozeki with kadoban status (read existing kadoban derivation — grep `kadoban` consumers at implementation; `selectKadobanRikishi` presenter selector exists)
  3. `ozeki_run` — sekiwake with ≥2 consecutive double-digit basho (derivable from careerHistory window — 2-3 entries suffice, no counter needed)
  4. `record_watch` — hooks AB2/AB3 outputs when present (fastest-rise pace detection: `careerBashoCount ≤ 12` at first makuuchi entry)
  5. `career_high_risers` — MovementEvents whose `to` rank exceeds all careerHistory ranks (rank comparison via existing rank-ordering utils — grep `rankUtils` at implementation)
  6. `dark_horse_return` — re-entering sanyaku/makuuchi after ≥4 basho absence from that tier (careerHistory division scan)
  7. `debutants` — first-time makuuchi entries (the `makuuchiDebutBashoCount` write population of this very publish)
  8. `plummet_watch` — MovementEvents kind `demotion` with drop ≥ 8 rank-positions or division exit after 10+ losses (loss count from latest careerHistory snapshot)
  9. `lucky_escape` — lateral/small-demotion despite 9+ losses (same source)
- **Copy honesty**: numbers must derive from the stated sources; no invented quotes in digest lines (quotes belong to presser items). Bard `media.banzuke_digest.<class>` with `%SHIKONA%`, `%N%` numeric tokens supplied.
- **Tests** (`tests/unit/engine/media/banzukeDigest.test.ts`): one fixture world per headline class asserting exact class selection + priority ordering (fixture with both hat-trick and kadoban candidates → hat-trick first); zero-candidate world → zero events; per-rikishi dedup (a rikishi matching two classes appears in exactly one); exact `%N%` values in emitted text.
- **Out of scope**: UI surfacing changes (events flow through the existing BASHO_STATUS/news surface); any ranking-logic changes.

### AB2 — fastest-rise record board (+ counters)
- **Counter**: `careerBashoCount` per §3.1; `makuuchiDebutBashoCount` write-once at publish.
- **Board**: add `fewestBashoToMakuuchi: []` to `createDefaultRecords` (`records.ts:305-318` — both allTime and active scope initializers); `RecordBoards` type extension at `types/records.ts:107`. Consume in `updateRikishiBoards`: `if (rikishi.makuuchiDebutBashoCount) both("fewestBashoToMakuuchi", rikishi.makuuchiDebutBashoCount)` — BUT leaderboard direction is ascending-best (fewest wins) — check `updateLeaderboard` sort direction at implementation: if boards are descending-only, either add a direction param or store as negative-ascending — **pin: extend `updateLeaderboard` with an `ascending` option defaulting false; fewestBashoToMakuuchi passes true**. copyBoards + removal-list extensions at both sites per the AA14 pattern (`records.ts:103-115`, `:196-228`, `:214-228`).
- **Tests**: board entry written with exact count for a fixture fast-riser; ascending ordering (count 7 outranks count 9); retired-rikishi removal from active board; copyBoards independence (mutation isolation).
- **Edge**: worldgen veterans have no `makuuchiDebutBashoCount` — absent ⇒ no board entry (honest; board fills going forward). Document in digest copy never claiming all-time-real-world framing.

### AB3 — nationality + stable-production milestones
- **Frame**: game-internal history only (fictional universe). Counts: active rikishi + `historicalRikishi` full records + `RetiredRikishiSummary` entries **where `nationality` present** (`types/history.ts:138` — optional). Honest-copy rule: milestone lines fire only at ordinal crossings computable from the counted set (e.g. "the Nth Mongolian to reach makuuchi" where N counts game-world entries since world start).
- **Stable production**: consecutive-basho debutant streak per heya — detection at publish: heya has a first-time-makuuchi debutant this publish AND had one in the publish of the immediately preceding basho (track `lastMakuuchiDebutBashoId` per heya — small additive heya field or derivation from prior publish events; **pin: derive from prior `BASHO_STATUS` publish events in `world.events` if retained long enough — verify retention at implementation; fallback additive heya field `makuuchiDebutStreak: { count, lastBashoId }`** — recommend the additive field, exact).
- **Emission**: hooks into AB1's `record_watch`/debutant classes — no separate event stream.
- **Tests**: nationality counting across active+archive fixture mix; streak increment/reset arithmetic; absence-of-nationality fallback produces no ordinal claim.

### AB4 — signing announcements with legacy texture
- **Integration**: emission inside `materializeCandidateToRikishiInternal` success path (`TalentPoolMaterialization.ts:28+`) OR the signing-resolution pass — **pin: emit at materialization**, since materialization is the moment the recruit becomes world-real; both player and NPC signings flow through it (verify the player path reaches the same internal at implementation — parity test exists in the npc-wiring group).
- **Variants** (first-match-wins): `family_legacy` (recruit has family-network edge to a figure at the signing heya — father/brother/relative active or retired there; data: `rikishi.personId` family relations via FamilyNetworkService reads), `sibling_in_stable` (sibling already rostered), `master_prediction` (oyakata quote — ambition/personality-flavored), `recruit_goal` (first-person goal quote), base `signing` line otherwise.
- **School-alumni pipeline**: requires school-origin data on candidates — verify `schoolOrigin` availability on materialized rikishi at implementation; if absent, drop the variant (do not fabricate).
- **Frequency discipline**: only emit for signings of candidates above a quality bar (e.g. perceived high-pedigree or tsukedashi) OR all signings at most one line — real media covers notable signings, not every jonokuchi entrant. **Pin: emit only when (a) tsukedashi/elevated debut, (b) family-legacy/sibling variant matches, or (c) scout-rated top-tier — otherwise silent.**
- **Tests**: variant selection per fixture; token integrity; the no-emission case for ordinary recruits; wrong-target control (sibling at a DIFFERENT heya does not trigger sibling_in_stable).

### AB5 — foreign-slot trainee queue (MECHANIC — escalation gate G2)
- **New status**: `isTrainee` per §3.1. Materialization path: when a foreign candidate signs while the slot is blocked, materialize with `isTrainee` + timestamps instead of rejecting the signing. **Signing-gate change**: `isCandidateSignable`/`isCandidateForeignBlocked` no longer hard-block foreign candidates — they route to trainee signing. OUT OF SCOPE: changing NPC bid competition for trainees.
- **Trainee semantics** (exact): excluded from maezumo entry, banzuke, torikumi, division rosters; does NOT count toward `getHeyaForeignUsage` (not banzuke-registered — matches real rule); counts toward heya roster size for roster-cap purposes; trains at reduced rate — **pin: 50% of normal weekly stat growth, no bout-experience gains** (constant `TRAINEE_GROWTH_MULT = 0.5` in `constants/engine/recruitment.ts`); ages normally; visible in heya roster UI with trainee badge (UI item — small); fog-of-war: trainee status is public information (real trainee situations are public).
- **Slot-free trigger**: weekly check in the recruitment phase — when `getHeyaForeignUsage` drops below limit (incumbent retires, transfers, or **naturalizes** per `countsAsForeign`), the longest-waiting trainee clears `isTrainee` and enters the next maezumo intake; media line for waits ≥ 2 years (`media.signing.trainee_debut` — the Asahifuji texture).
- **Departure risk**: after `TRAINEE_DEPARTURE_YEARS = 4` years waiting, annual seeded departure check (`TRAINEE_DEPARTURE_BASE = 0.25`) — trainee leaves (candidate removed, small media note). Exact constants pinned here, tune only with measurement.
- **Tests**: materialization-with-trainee flag; exclusion invariants (never on a torikumi card, never counted foreign); clearing on retirement-triggered slot-free; clearing on naturalization-triggered slot-free; departure-roll determinism; growth-halving; codec round-trip.
- **Stop condition**: if the maezumo-intake integration reveals ordering conflicts with the ephemeral-maezumo minting flow, halt and report rather than improvising precedence.

### AB6 — practice-session simulator + keiko media (CORRECTED — mechanic required)
- **Simulator** (honest substrate — no fabricated reporting): new `src/engine/training/practiceReports.ts`. For each completed degeiko session (the `applySession` population) plus intra-heya weeks for high-heat sekitori: resolve a seeded practice series per visitor-partner pairing. Exact contract:
  - Bout count per pairing: `rng.int(5, 15)` — seeded `rngForWorld(world, "keiko", ...)`
  - Per-bout outcome: lightweight strength comparison — `winProb = 0.5 + (visitorStrength − partnerStrength) / 400` clamped to `[0.1, 0.9]` where strength = sum of the three primary stats (power/speed/technique) — cosmetic resolution, NO stat/fatigue effects (degeiko's existing flat gains remain the only mechanical effect)
  - Persisted shape: `world.training.keikoReports` — capped ring buffer, `KEIKO_REPORT_CAP = 40` sessions, each `{ week, year, hostHeyaId, visitorHeyaId|null, pairings: [{ aId, bId, aWins, bouts }] }` — wholesale-replace array discipline per impact rules
- **Media emitter**: weekly interim note picking at most one report — highest total-bouts session involving at least one sanyaku/ozeki/yokozuna; copy reports the ACTUAL persisted scoreline ("X went 13-3 against Y in practice") — DOMINANT-scoreline variant when win share ≥ 75%, base variant otherwise. Chest-lending/pole-slap color lines are generic flavor WITHOUT numeric claims.
- **Tests**: simulator determinism (same seed → same series); winProb clamp edges (strength diff ±200 → 0.9/0.1); cap enforcement; emitter gating (interim only, not active_basho weeks); media number exactly matches persisted number (honesty invariant — assert equality, not presence).
- **Out of scope**: practice injuries, form effects, player-visible practice UI (events surface only).

### AB7 — seasonal minor illness
- **Mechanic**: weekly seeded incidence in `phase01_week_health` — per-rikishi base `MINOR_ILLNESS_WEEKLY_CHANCE = 0.004` (≈1 in 5 rikishi-years), winter multiplier `MINOR_ILLNESS_WINTER_MULT = 2.0` for basho months Nov–Feb (use world month — verify month availability in the phase), only when `!injured && !seriousIllness && !minorIllness` (no stacking). Duration `rng.int(1, 2)` weeks, 3 cap not needed since max roll is 2.
- **Effect** (exact, v1): while `minorIllness.weeksRemaining > 0` — weekly training stat growth multiplied by `MINOR_ILLNESS_TRAINING_MULT = 0.0` (training suspended — matches the fever-misses-training texture); NEVER forces kyujo, never affects bout resolution directly; condition channel untouched in v1. Recovery decrements per weekly health tick; expiry clears the field entirely (deletion-by-explicit-undefined per impact rules).
- **Media**: single line when a sekitori first contracts during the 3 weeks before basho opening (`media.committee.illness` or `kyujo`-adjacent domain — place in `media.keiko.illness` since it surfaces through training coverage); no per-week spam.
- **Tests**: incidence gating (no stacking, winter multiplier application — assert the multiplier input, not distribution shape); suspension of weekly growth (train one week with fixture, assert zero stat delta); expiry clears field; codec round-trip; media line fires once per illness onset.
- **Constants**: `constants/engine/health.ts` — names exactly as above.

### AB8 — weight-drift media + physique extremes
- **Reads only**: `rikishi.weight` (kg, `types/rikishi.ts:74/122`), `rikishi.height` (cm, optional :83). Extremes computed live over active sekitori: heaviest/lightest/tallest — ties copy variant ("ties with").
- **Drift**: compare current weight vs latest `careerHistory` snapshot `weight` (CareerSnapshot.weight exists, `types/history.ts:44`); report when |Δ| ≥ 5kg. If no snapshot (debutantes), skip — no fabrication.
- **Cadence**: once per basho cycle — emit at banzuke publish inside the AB1 digest as a `physique` class line (single line, lowest priority) — NOT a separate weekly stream.
- **Tests**: extremes correctness with fixture weights incl. exact-tie copy; drift threshold boundary (4.9kg silent, 5kg reported); no-snapshot silence.

### AB9 — retirement-event scheduling + danpatsu coverage
- **Scheduling**: in `processRetirements` batch — for sekitori-career retirees (criterion: any sekitori division in careerHistory OR careerWins ≥ 200), write `pendingDanpatsu` entries into a NEW world-level array `world.lifecycle.pendingDanpatsu: { rikishiId, personId?, scheduledYear, scheduledMonth, prestige: "yokozuna"|"ozeki"|"sekitori"|"popular" }[]` — scheduling offset `rng.int(2, 6)` months. Capped, wholesale-replace array. Verify `world.lifecycle` segment exists at implementation — otherwise pin the hosting segment (candidate: `world.history` or top-level additive field — escalation G1 if unclear).
- **Firing**: weekly phase scan (piggyback an existing weekly lifecycle/narrative phase — locate at implementation; candidate `phase06_narrative` weekly or a small addition to the governance week) — entries due (`year/month` reached) emit coverage lines: scale by prestige — yokozuna/ozeki get multi-line coverage incl. guest-texture (ichimon/alma mater flavor WITHOUT fabricated named attendees); sekitori one line. Entries then removed.
- **Tests**: scheduling eligibility matrix; offset bounds; firing correctness at the exact month; removal-after-fire; no-fire-before-date; codec round-trip.
- **Out of scope**: player-attended ceremony UI, danpatsu as interactive event.

### AB10 — funeral/tribute coverage
- **Trigger**: extends the AA16 death path — inside `deceasedRikishi` processing (`processRetirements.ts:101+`) or `SeriousIllnessService` terminal transition (:103): after the existing memorial write, emit tribute lines for notable deceased (criterion: careerWins ≥ 200 OR yushoCount ≥ 1 OR oyakata/elder).
- **Variants** (data-gated, honest fallback): `master_tribute` (stablemaster quote — heya's current oyakata), `chairman_cohort` (only when deceased shares debutYear ±1 with the serving chairman's generation — verify chairman has a derivable generation/era at implementation; if not, DROP the variant), `legacy_recall` (uses `careerHighlights`/records where present — e.g. kinboshi/yusho facts; never invented), base `tribute` otherwise.
- **Tests**: variant gating per fixture; no-fabrication fallback (fixture without highlights → base only); chairman-variant absence when generation data missing.
- **Stop condition**: if the deceased pipeline has foreign-lane edits in flight (D25 or succession work touches processRetirements), rebase expectations before writing tests.

### AB11 — marriage-chain media extension (CORRECTED scope)
- **Base**: `rikishi_marriage` chain exists — do NOT add mechanics. Extension: on the `announcement` stage completion, emit a media line; when the marrying rikishi's family network includes a sibling-in-law who is also an active rikishi (checkable via FamilyNetworkService edges — verify query API at implementation), the `in_law` variant with the brother-in-law's reaction quote. Master commentary variant always available.
- **Hard constraint**: never touch the chain's `effects` block — those momentum integers are D25 migration inventory items; bard additions only.
- **Tests**: emission on announcement completion; in-law variant gating; no emission on the resentment/forbid branches.

### AB12 — yokozuna belt renewal + shrine unveiling
- **Emission**: pre-basho media line in the week before a Tokyo basho opens (hatsu/natsu/aki — gate on `bashoName` of the upcoming basho; verify the pre-basho phase has the upcoming identity available — `currentBasho` may be the concluded one; escalation G1 if not derivable). One line per active yokozuna (rank check: division makuuchi + rank string `yokozuna` — confirm exact rank encoding at implementation), copy variants renewal/unveiling.
- **Tests**: Tokyo-gating (nagoya silent); per-yokozuna emission count matches active yokozuna fixture count; no-yokozuna silence.

### AB13 — officials integrity + scandal pipeline (MECHANIC)
- **Type**: `Gyoji.integrity` per §3.1 — generation distribution `rng.int(30, 95)` at creation inside `generateGyoji` (seeded, deterministic — extend the existing rng use). Gate G4: confirm gyoji persistence first.
- **Incident generation**: weekly scan (governance phase), per-gyoji annualized target ≈ one incident league-wide per 2–4 years. Exact: pool size N (count gyojiPool), per-gyoji weekly probability `p = 1 / (N × 52 × 3)` scaled by `(100 − integrity)/65` — pin `GYOJI_SCANDAL_BASE_PERIOD_YEARS = 3` constant. Incident types v1: `embezzlement` only (single type, the real texture). Only gyoji below the top ranks eligible (`rank` not in `["tate", "fuku-tate"]` — verify exact rank union in types/gyoji.ts at implementation).
- **Pipeline**: incident → concealment period `rng.int(2, 8)` weeks (hidden state on the gyoji) → discovery → emergency-board-meeting event + dismissal (remove from pool, regenerate replacement at same rank via `generateGyoji` with incremented index seed — verify replacement indexing doesn't collide; escalation G1 if pool indices are identity-bearing) + institutional-response line (oversight strengthening) + no-criminal-charges tradition line + retirement-pay forfeiture note. All media through `institutional.gyoji_scandal.*` bard paths + governance log.
- **Player parity**: observe-only v1 — the player has no gyoji management surface; events surface through the standard news surface. No NPC divergence issue (no one controls gyoji).
- **Tests**: generation determinism with integrity; incident-rate ceiling (fixture high-integrity pool over long simulated weekly loop in a SLOW test if months+ simulation needed — else probability-input assertion in unit); dismissal removes correct gyoji (wrong-target control: other pool members retained); replacement rank matches; concealment-to-discovery state transitions; codec round-trip of hidden state.
- **Out of scope**: yobidashi/tokoyama generalization, master-affiliation, criminal-charge branching, oversight-metric mechanics.

### AB14 — committee pressers + season pledges + initiation texture
- **Emission points**: (a) the week a basho ends (post-basho) and (b) the week before a basho opens — season-turn resolution quotes. Council delegates (`world.economy.rikishiCouncil.delegates`) provide honest "committee" framing — lines attribute to named delegates when the council exists, generic "wrestlers' committee" otherwise.
- **Classes**: `injury_transparency` (a sekitori with `injured`/recovery state or `withdrawalRecommended` in `_preBashoAssessment` speaks honestly about status — read-only use, no new fields), `yokozuna_resolve` / `ozeki_resolve` (quantified goals: yusho target / perfect-score aspiration — highest-tier active rikishi, seeded variant pick), `veteran_time` (age ≥ 33 sekitori reflecting on limited time), `media_dismissal` (rare personality-gated variant — verify a suitable personality/hidden trait exists at implementation; otherwise drop), `initiation` (newly-salaried committee-welcome flavor — hooks the same population as AB1 debutants/presser promoteees).
- **Pledge extension**: `rikishi.pledge.goal` union extension `"yusho" | "perfect_score"` for the quantified-goal texture — verify pledge type location (`types/rikishi.ts` per AA13) and codec. Reading/honoring existing pledge logic unchanged.
- **Tests**: class-selection fixtures; injury-honesty consistency (a healthy rikishi NEVER emits injury_transparency); council-absence fallback; pledge union codec round-trip.

## 5. Explicit deferrals (register in deferred-sumo-backlog at implementation close)

- Venue/calendar-month performance affinity ("11 wins in four successive Januaries") — measure-first question for a sim lane
- Rank-curse memory (M3 hoodoo) — measurement-dependent
- Post-retirement where-are-they-now tracking — coordinate with D22 retention-policy decision
- Sophomore-adjustment media — fold into npc-cognition surfacing
- Unofficial media awards, season sansho-sweep board, trainee-departure-to-other-sports (WWE texture), PM/celebrity trophy presentation, museum exhibitions, master-death anniversaries, revenge-visit planning texture
- `sumo-transcript` skill refresh (name-mangle additions from §6, digest-format coverage) — separate small task, previously requested

## 6. Name-mangle table additions (for the skill refresh when it happens)

Asanofuji→Asanoyama · Asahiryu/Asahi Fuji→Asahifuji · Hakunofuji→Hakuofuji · Hiradomi→Hiradoumi · Waka no Sho→Wakanosho · Kazekeo/Kazakeno→Kazekeno · Kitamofuji→Kitanofuji · Kotogahama→Kotogaume · Sadatake→Sadogatake · Takakuma→Takekuma · Shikohyama→Shikoroyama · Hono Saro→Onosato. Unresolved garbles (do not key logic on them): mustiru, Asasuiryu/Asasuidyu, Gojinyu/Gorjinu, Matsunosato, Chiyosoma, Fujizakura/Fujiseun, Daisezan.

## 7. Close-out protocol (when implementation finishes)

1. Land this document as `docs/plans/plan-hatsu2027-interim-digest.md` in the FIRST implementation commit, then execute
2. Megaplan §1 row + archive plan verbatim under `docs/plans/archive/`; deferrals → register
3. `docs/plans/deferred-sumo-backlog.md` entries for §5 items
4. Full `bun run test:slow` + determinism double-run + `bun run type-check && bun run lint && bun run build` green at the closing commit
