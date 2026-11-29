# Mega-plan — Day-15 Kyushu + news digests transcripts (workstream AA) — VALIDATED

Mine the Kyushu senshuraku/playoff broadcast transcript plus two news digests (banzuke-eve promotions/retirements/death; post-basho YDC/etiquette/lower-division champions) for commentary enrichment and feature seeds — every claim audited against the codebase and every file:line citation re-verified in a dedicated validation pass, emitting workstream AA (AA1–AA18) covering conditional-sansho stakes, playoff/jun-yusho press, henka backfire, sekitori shikona inheritance, promotion pressers/pledges, annual-wins records, YDC variants, youth dropout, and a rare illness→death pipeline. Zero backwards-compatibility constraints: new record boards and summary fields are required, not optional.

## Mega-plan — Day-15 Kyushu + two news digests (workstream AA) — VALIDATED

Transcript sources: (a) banzuke-eve news digest — Juryo promotions, shikona
inheritance, retirements, active-rikishi death; (b) Grand Sumo Highlights
Kyushu **day 15** (senshuraku + playoff); (c) post-basho digest — YDC
assessment, fan-etiquette deliberation, lower-division champions.

**Status: VALIDATED against codebase — twice.** First pass audited transcript
claims; second pass re-verified every file:line citation and integration
assumption in this plan. Corrections are marked **[V-CORRECTED]**, disproved
assumptions **[V-DISPROVED]** with the true state cited.

The day-14 transcript in the same paste is already shipped as **W Z**
(`88d2f8fd`+`b590b051`, `docs/plans/archive/plan-day13-14-kyushu.md`) —
excluded. Day-15 conditional committee announcement shipped as `ea838905`;
its event emission is APPROVED, its *bout-narrative consumption* is the AA1
gap.

Scope confirmed with user: **all validated items**, all four heavy feature
seeds, and **rare illness → death pipeline** approved. Compatibility: none
required — new boards/fields are REQUIRED, not optional-migration.

## Validation results (delta from first draft)

| Draft claim | Verdict | True state / correction |
| --- | --- | --- |
| AA1: TournamentSimulator also fails to expose conditional events | [V-DISPROVED] | `TournamentSimulator.ts:107-111` already calls `resolveImpacts(workingWorld, [announceConditionalSansho(...)])` — the sim path DOES land events in `workingWorld.events` before bouts resolve. Only the tick path (`phase01_basho_bouts.ts:44-46`) merges-without-applying. This is a **tick-vs-sim divergence** today. |
| AA1: fix = "mirror the intervention applyImpact pattern" | [V-CORRECTED] | `applyImpact` (`ImpactResolver.ts:286-322`) applies collections/fields/arrayAppends but **does NOT log `impact.events`** — only `resolveImpacts` does (`:621-654`). Interventions work via entity writes, not events — wrong pattern to mirror. Correct fix: `currentWorld = resolveImpacts(currentWorld, [announceConditionalSansho(currentWorld, basho)])` and **remove** `builder.merge` (the `"events"` passthrough at `phase01_basho_bouts.ts:112` re-exports `currentWorld.events`; keeping merge would double-log). |
| AA5: `data.controversial` edge exits go unreviewed | [V-DISPROVED] | `resultBuilders.ts:87-94` derives `monoii` directly from `controversial === true` in boutLog — a controversial exit ALWAYS produces a mono-ii; the unreviewed-controversial state cannot exist. Corrected gate below. |
| AA10: need `rikishi.doubtedEntry` field | [V-DISPROVED] | `world._preBashoAssessment.rikishiAssessments` (`phase_pre_basho_assessment.ts:92-99`) persists `withdrawalRecommended` per rikishi through the basho. "Recommended but competed" is derivable — no new field. Keep only the NPC-defiance roll. |
| AA14: year-boundary hook needed for annual wins board | [V-CORRECTED] | `history/records.ts` `onBashoEnded`→`updateRikishiBoards` (:94-172) already runs per-basho and `updateLeaderboard` upgrades same-rikishi entries — board updates continuously; no phase06 hook needed. Value = `currentBashoWins + Σ careerHistory[e.year === year].wins` (Kyushu entry is appended at publish *after* onBashoEnded, so `currentBashoWins` must carry the just-finished basho). `copyBoards` must be extended in BOTH `onBashoEnded` (:103-115) and `onRikishiRetired` (:196-208) + the removal list (:214-228). |
| AA4: `BoutResult.isPlayoff` plumbing | [V-CONFIRMED] | `BoutResult` lacks the field (`types/basho.ts:180-282`); playoff bouts pass `isPlayoff: true` in context to `resolveBout` (`PlayoffResolver.ts:81,149`); copy at `boutResolver.ts` post-physics before `generateBoutNarrative` (:333). |
| AA9: failed henka leaves no trace | [V-CONFIRMED + extension] | `attemptHenka` returns false silently (`tachiai.ts:291-307`). Also: `boutMetrics.lastHenkaDay` only stamps on `henka_success` (`boutResultApplier.ts:179-187`) — extend to `henka_failed`/`henka_backfire` (the trick was still shown → repeat-vigilance reads it at `resolution/tactics.ts:65-66` + `tachiai.ts:279` + `stakes.ts:900`). |
| AA11: sibling-sekitori pair counting incl. history | [V-CORRECTED] | `RetiredRikishiSummary` has no `siblingIds` (`types/history.ts:126-156`) — count covers `world.rikishi` + full-Rikishi `historicalRikishi` entries only; template should read "%N%th sibling pairing" where N = tracked pairs (honest count, not claimed global truth). |
| AA12: `checkShikonaChange` gate | [V-CORRECTED] | `history.ts:178-179` early-returns when `oyakata.formerShikona` is absent — under current code NO oyakata-legacy-less rikishi can ever change shikona. The sekitori predicate must bypass this for generated-name changes (inheritance path still requires formerShikona). Call site passes POST-update shape (`newRanks.ts:49-59`) — the sekitori predicate sees `division: "juryo"` + `prevRank` not containing "juryo". |
| AA15: `evaluateActiveYokozuna` emits statements | [V-CORRECTED] | Per-yokozuna emitter is `evaluateOneYokozuna` (`YokozunaService.ts:181-313`); `evaluateActiveYokozuna` is the loop (:323-334). Early-loss detection reuses the `currentBasho.matches` day-field pattern already proven at :203-208 (`m.day <= 5` + `result.loserRikishiId === id`). |
| AA17: new types slot "inside cascade" | [V-CORRECTED] | `selectInterviewType` (`interview.ts:53-172`) has unconditional OVERRIDE blocks at :135-165 (`seven_seven`/`weight_journey`/`career_highlight`/`fighting_name_meaning`) that clobber any else-branch pick — marquee `title_playoff` must go at the TOP of the marquee chain (`result.isPlayoff` before `isKinboshi`, :61-70) and bypass the `INTERVIEW_CHANCE` gate (:404-405) — playoff winners are always interviewed. `sansho_at_stake` goes AFTER :165 as a further override (outranks all else-branch picks). `energy_source`/`final_day_momentum` inside the else-branch chain. |
| AA18: `reenteredOnDay` on boutMetrics | [V-CORRECTED] | It lives on `BashoState` (`types/basho.ts:432`, `Record<Id, number>`), written by `phase01_week_health.ts:72-81` — not `boutMetrics`. |
| Path: `PrizeDistribution.ts` in `bout/` | [V-CORRECTED] | `src/engine/lifecycle/PrizeDistribution.ts`; `determineSpecialPrizes` in `src/engine/banzuke/specialPrizes.ts`; `movements.ts` in `src/engine/banzuke/publish/`; `boutContention.ts` in `src/engine/bout/` (not narrative/). |
| `specialPrizes` counter shape | [V-CORRECTED] | `{ shukunSho, kantoSho, ginoSho }` (capital-S camel, `PrizeDistribution.ts:190-198`) — post-increment value IS the career ordinal. |
| Compat: optional board/migration hedges | [V-CORRECTED] | Zero-compat per user: `RecordBoards.mostWinsInYear` REQUIRED (add to `createDefaultRecords` boards() at `types/records.ts:113-122` + all three copy sites). Conditional markers stay optional because they're conditional (no illness ⇒ no `seriousIllness` field), not for migration. |

## Audit — Digest 1 (banzuke-eve news)

| Claim in transcript | Verdict | Evidence |
| --- | --- | --- |
| Juryo promotion announcement | ✅ APPROVED | `banzuke_movement_sekitori_promotion` (`events.json:517-523`), `MovementEvent.isSekitoriPromotion` surfaced (`publish/movements.ts:112`) |
| Shikona change at *sekitori* promotion | ⚠️ PARTIAL → GAP | `checkShikonaChange` fires only juryo→makuuchi + →sanyaku (`history.ts:156-168`) → **AA12** |
| Son assumes father's exact ring name | ❌ GAP | `generateShikona` legacy-*patterns* only (`history.ts:199-208`); no verbatim inheritance → **AA12** |
| "25th sibling pairing to make salary level" | ⚠️ PARTIAL | `siblingIds` (`rikishi.ts:110`); no sekitori-pair milestone → **AA11** (tracked-pairs count, [V-CORRECTED]) |
| Promotion presser (promotee + master + family quotes) | ❌ GAP | `generateBanzukeMovementNarrative` single bard lines (`publish/movements.ts:91-116`) → **AA11** |
| "Brother took only 11 basho — I'm disappointed" | ❌ GAP | basho-to-sekitori = `(world.year − debutYear) × 6 + bashoIndex`; `debutYear` at `rikishi.ts:107` → presser variant **AA11** |
| Master's weight directive ("needs another 10kg") | ⚠️ PARTIAL | `weightJourney` (`rikishi.ts:410`) + `interview.questions.weight_journey`; no oyakata directive → presser variant **AA11** |
| Pledge to supporters ("pledged salary level — delivered") | ❌ GAP | no pledge state → **AA13** |
| Re-promotion after gap / second stint | ⚠️ PARTIAL | earlier `careerHistory` juryo entries → presser variant **AA11** |
| Passed over despite record | ✅ APPROVED | committee bounded discretion + deliberation events (`publish/movements.ts:121-143`) |
| Demotion foreshadowing / lucky escape | ⚠️ PARTIAL | `demotion_watch` is in-basho only → **AA18** bubble_watch |
| Veteran "this is my level; injury-free year" | ⚠️ PARTIAL | `declinePhase` union (`rikishi.ts:393`) + `career_twilight` questions → **AA18** |
| Retirement w/ reasons + tributes | ✅ APPROVED | `retireRikishiFully` + `generateRetirementNarrative` (7 sections) |
| "First drink with master at 20" | ⚠️ PARTIAL | `retirement_favorite_memory_summary` exists; toast variant → **AA18** |
| Named-for-greatness fell short | ⚠️ PARTIAL | needs `shikonaInheritedFrom` (AA12) → **AA18** namesake variant |
| "12+ years never cleared division 5" | ⚠️ PARTIAL | `careerPeakDivision` read at `retirementCheck.ts:203` → **AA18** never_rose |
| 16-year-old retirement | ❌ GAP | `checkLowerDivisionStall` gated ≥21 (`retirementCheck.ts:198`), under-28 block :66-79 → **AA16** |
| Active-rikishi death mid-basho | ❌ GAP | no illness/death model; `kyujoReason` `"voluntary"\|"injury"\|"personal"` (`rikishi.ts:159`) → **AA16** |
| Stable YouTube fame | ⚠️ PARTIAL | `marketability` (`rikishi.ts:371`) → **AA18** media_star |
| Amateur-final pedigree | ⚠️ PARTIAL | `tsukedashi` stays on candidates; elevated-debut proxy = `careerHistory[0].division ≥ sandanme` → presser variant **AA11** |

## Audit — Day 15 broadcast

| Claim | Verdict | Evidence |
| --- | --- | --- |
| Co-leaders 12-2, one back | ✅ APPROVED | `beatLeaderboard`/`beatCoLeader` division-scoped |
| "If he wins → Fighting Spirit prize" | ⚠️ PARTIAL → GAP | `announceConditionalSansho` (`basho/conditionalSansho.ts`) emits events — but tick path merges without applying (`phase01_basho_bouts.ts:44-46`); `needs_win` carries no prize (:97-106) → **AA1** |
| "Winner takes prize, loser empty-handed" | ❌ GAP | same → **AA1** |
| "His second/third Fighting-Spirit prize" | ⚠️ PARTIAL | counters incremented `PrizeDistribution.ts:196-198` (`{shukunSho,kantoSho,ginoSho}`), never read → **AA2** |
| Oldest double-digit record (42) | ⚠️ PARTIAL | `OLDEST_KACHI_KOSHI_MIN_AGE = 38` (`narrative.ts:202`) → **AA2** oldest-10 variant |
| "11 wins yet no prize" | ❌ GAP | `topScorers` minScore 10 + top-only (`specialPrizes.ts:23-31,136`) makes snubs real → **AA2** |
| Henka backfire | ❌ GAP | `attemptHenka` silent failure (`tachiai.ts:291-307`) → **AA9** |
| Senpai/kohai schoolmates | ⚠️ PARTIAL | `pre_bout.schoolmates` on shared `schoolOrigin` (`stakes.ts:704-716`); no senior/junior split via `debutYear` → **AA18** |
| "Perfect since return — might have contended" | ⚠️ PARTIAL | `mid_basho_return*` + `reenteredOnDay` (`basho.ts:432`) → **AA18** counterfactual |
| "Must win to force playoff" | ❌ GAP | `isPlayoffScenario` needs both at maxWins (`boutContention.ts:71-87`) → **AA3** |
| Playoff rematch/revenge | ✅ APPROVED | `playoff_rematch` (W P), `playoff_win` |
| "Review? No — decision stands" | ⚠️ PARTIAL [V-CORRECTED] | `clean_call` gate = `hairDown && !monoii` (`postbout.ts:1898-1915`); `controversial` always → monoii (`resultBuilders.ts:87-94`); correct gate = clean forced `edge_crisis` → **AA5** |
| Playoff title pedigree | ✅ APPROVED | `title_defense`/`first_title_bid` (Z1) + `pre_bout.playoff_bout` (`PlayoffResolver.ts:217`) |
| Emperor's Cup presentation | ⚠️ PARTIAL | trophy-return line exists; no presentation → **AA6** |
| "First championship at Kyushu" | ❌ GAP | `CareerSnapshot.isYusho` + `bashoName` (`history.ts:19-42`) → **AA6** |
| "Aim for 14 wins / perfect record" | ❌ GAP | → **AA6** |
| "Sumo looked more yokozuna-worthy" | ⚠️ PARTIAL | `kihakuIsenScore` field (`YokozunaService.ts:193`) → **AA6** |
| Playoff loser interviewed | ❌ GAP | `junYushoIds` never consumed (`PostBashoPressService.ts:21-30,35-107`) → **AA4** |
| Playoff winner interview | ❌ GAP | no `BoutResult.isPlayoff` + cascade slot → **AA4/AA17** |
| "Final-day win worth a tournament" | ⚠️ PARTIAL | `pre_bout.senshuraku`/`final_day` exist (`stakes.ts:227-247`) → **AA17** |
| "First yokozuna showdown on senshuraku since Jan" | ⚠️ PARTIAL | `MatchResultLog{day,year,bashoId,opponentId}` (`records.ts:27-41`) → **AA8** |
| In-bout injury aftermath | ✅ APPROVED | `inBoutInjury`→`onBoutResolvedInjury`, `bout_injury`, `injury_kyujo_warning` |
| H2H breakthrough / dokisei / come-from-behind / marathon / fan-favorite Ura / hometown win | ✅ APPROVED | `beatH2HBreakthrough`, `same_class`, `comeback_win`+`edge_drama`, `valiant_loser`+`boutOfTheBasho`, `fan_favorite`, `beatHometownWin` |
| "Did you know the prize was at stake?" | ❌ GAP | → **AA17** sansho_at_stake |
| "Source of your energy" (42yo) | ⚠️ PARTIAL | `OLDEST_KACHI_KOSHI_MIN_AGE=38` → **AA17** energy_source |
| Stablemate-playoff legality | ✅ APPROVED (rule correct) | `resolvePlayoffs` does not bar same-heya — real JSA kettei-sen exception preserved; relief line → **AA7** |

## Audit — Digest 2 (post-basho news)

| Claim | Verdict | Evidence |
| --- | --- | --- |
| YDC post-basho assessment | ✅ APPROVED | `evaluateOneYokozuna` — praise/encouragement/warning/demand_reflection/kinboshi/absence/private_cynicism (`YokozunaService.ts:181-313`) |
| Chairman's "laughably obvious preference" | ❌ GAP | `getChairmanName` seeded name only (:42) → **AA15** |
| "Resolve after those early losses" | ❌ GAP | day-slice losses derivable from `currentBasho.matches` (:203-208 pattern) → **AA15** |
| "Two yokozuna contesting crown as norm" | ❌ GAP | → **AA15** aspiration |
| "Fulfilled yokozuna duties" | ✅ APPROVED | `ydc_accountability.praise` (:236-246) |
| Pundit counterpoint ("far short") | ❌ GAP | → **AA15** dissent variant |
| Fan-heckle etiquette deliberation | ❌ GAP | → **AA15** council agenda item |
| "80+ wins/year — first since…" | ❌ GAP | no yearly board in `RecordBoards` (`records.ts:97-109`) → **AA14** |
| Lower-division champion press lines | ✅ APPROVED | `lower_division.first_honor/career_goal/coach_gratitude` |
| Injury-comeback title | ⚠️ PARTIAL | `consecutiveKyujo`/`absences`/`recentlyReturnedFromInjury` → **AA7** |
| "Mulling sitting out until late stage" | ⚠️ PARTIAL [V-CORRECTED] | `withdrawalRecommended` auto-withdraws NPCs (`phase_pre_basho_assessment.ts:70-87`); `_preBashoAssessment` map persists — read it, no new field → **AA10** |
| Self-critical winner ("awful, frankly") | ❌ GAP | personas exist; no strict-self line → **AA7** |
| "Won D2 on first try 50 months ago" | ⚠️ PARTIAL | `careerHistory.isYusho`+`division`+`year` → **AA7** |
| Debut-basho champion | ⚠️ PARTIAL | `careerHistory ≤ 1` + `origin` → **AA7** |
| "Gifted a decider vs stablemate avoided" | ⚠️ PARTIAL | plumb `divisionTopCandidates` out of `resolveDivisionPlayoffsBlock` (`concludeBasho.ts:163-236`) → **AA7** |
| Sibling gift/support | ⚠️ PARTIAL | `siblingIds` → **AA6** sibling_thanks |
| Master technique tweak | — | coach variant → **AA7** |

## Workstream AA — validated items

### AA1 — Day-15 sanshō stakes beat ✅ SHIPPED `a0faa28c`

- **Fix the tick-path divergence** (`phase01_basho_bouts.ts:44-46`): replace
  `builder.merge(announceConditionalSansho(currentWorld, basho))` with
  `currentWorld = resolveImpacts(currentWorld, [announceConditionalSansho(currentWorld, basho)])`.
  The `"events"` passthrough (:112) re-exports `currentWorld.events` so the
  SANSHO_CONDITIONAL events still reach the final delta exactly once — no
  merge (would double-log), not `applyImpact` (doesn't log events).
- **Prize-named `needs_win`:** for each 7-win candidate, run
  `determineSpecialPrizes` (`banzuke/specialPrizes.ts:45`) on `resolved` + a
  synthetic day-15 `MatchSchedule` whose `result` = `{winnerRikishiId: id,
  loserRikishiId: oppId, kimarite: "yorikiri", isDraw: false}` (only
  isDraw/winner/loser/kimarite are read, :62-75). **Emit the event only when
  the synthetic run awards him a prize** — the committee does not announce
  conditionals that can't cash (Kantō needs ≥10 wins at :136, so realistic
  prizes are Shukun — beat leader/yokozuna — or Ginō — 3+ kimarite). Attach
  `prize` to the event data. Same `sansho_committee_am` RNG domain.
- **Beats** (`stakes.ts`/`postbout.ts`, `push(text, phase, tags)` pattern):
  `pre_bout.sansho_on_line` (either rikishi holds a today's `SANSHO_CONDITIONAL`
  event — query `world.events`), `post_bout.sansho_clinched` /
  `post_bout.sansho_missed` (needs_win holder's result). New `PbpTag`
  `sansho_stakes`. Bard: `pre_bout.json`, `post_bout.json`.
- **Event query path:** beats read `world.events` — the fix above is what
  makes them visible mid-day.

### AA2 — Sanshō ordinals + snub + oldest-10 ✅ SHIPPED `89f15081`

- `awardSansho` (`lifecycle/PrizeDistribution.ts:142-263`): compute career
  ordinal from `updatedSp.{shukunSho,kantoSho,ginoSho}` post-increment →
  `%ORDINAL%` token; new template variants `sansho_ceremony.kantosho_repeat`
  (etc.) used when ordinal ≥ 2 ("his second Fighting Spirit prize").
- `post_basho_press.prize_winner.repeat_honor` — `generatePrizeWinnerLines`
  reads `winner.stats.achievements.specialPrizes` directly (no signature
  change — rikishi carries the counters).
- `post_basho_press.sansho_snub` — inside `emitPostBashoPress`
  (`concludeBasho.ts:386-421`): makuuchi sub-`ozeki` (`isYokozunaOrOzekiRank`)
  with `currentBashoWins ≥ SANSHO_SNUB_MIN_WINS (10)` and absent from all three
  prize lists → "goes home empty-handed despite %WINS% wins".
- `post_bout.double_digit` "oldest" variant — `beatDoubleDigit` extension:
  `winnerAge ≥ OLDEST_KACHI_KOSHI_MIN_AGE` reaching 10 wins → "the oldest to
  post double digits".

### AA3 — Title-decider beat ("must win to force a playoff") ✅ SHIPPED `639a9e23`

- `isTitleDecider` in `bout/boutContention.ts` (next to `isPlayoffScenario`):
  `basho.day === FINAL_DAY`, same division, and `contenderCanTie` (=
  `standings.wins + 1 === getLeaderWins(div)`) true for **exactly one** side —
  covering both "contender vs non-contender" and "contender vs the leader
  himself". (Both-tied stays `isPlayoffScenario`'s lane; both-can-tie is a
  mutual decider — include via `bothCanTie` flag for a `three_way` variant.)
- Beats in `beatPlayoffImplications` (`stakes.ts:370-399`):
  `pre_bout.yusho_decider` (%LEADER% token = leader's shikona, looked up from
  standings), `post_bout.playoff_forced` / `post_bout.title_decided` (postbout
  reads the updated standings).

### AA4 — Jun-yūshō press + playoff interview + `BoutResult.isPlayoff` ✅ SHIPPED `65808c69`

- `types/basho.ts`: add `BoutResult.isPlayoff?: boolean`; `boutResolver.ts`
  copy `result.isPlayoff = bout.isPlayoff` post-physics, before
  `generateBoutNarrative` (:313-341).
- `postBashoPress/runnerUp.ts` (new, follows `champion.ts`/`emit.ts`
  conventions — `emitLine(lines, res, baseId, suffix)`):
  `generateRunnerUpLines(runnerUp, rng, bashoName, year, wonPlayoffShikona)` —
  first-playoff reflection, "still a long way to go", sanshō-consolation
  variant when the runner-up also holds a prize.
- Consume `junYushoIds` in `generatePressConference`
  (`PostBashoPressService.ts:35-107`): `junYusho =
  context.junYushoIds.filter(id => id !== context.yushoId)` → runner-up lines
  after champion lines. (Non-empty only when a playoff ran — `topCandidates`
  = tied leaders at `concludeBasho.ts:71-80`.)
- `PressConferenceContext.wonViaPlayoff` (new) ← `topCandidates.length > 1` —
  plumbed at `emitPostBashoPress` (:396-405) → `champion.playoff_win` variant
  via the `extras` param below.

### AA5 — Clean-call extension (controversial-but-clean) [V-CORRECTED] ✅ SHIPPED `41b5d985`

- `beatCleanCall` (`postbout.ts:1898-1915`): widen gate to
  `!result.monoii && (result.hairDown === true || hasCleanForcedEdge)` where
  `hasCleanForcedEdge = result.log.some(e => e.phase === "edge_crisis" &&
  e.data?.forced === true && e.data?.controversial !== true)` — a forced-out
  the judges let stand without convening ("the judges saw no need to confer").
  Do NOT gate on `controversial` — it always implies monoii.
- Must still run after `beatHairDown`; add a `clean_edge` template variant so
  the line text fits edge finishes vs down-type finishes.

### AA6 — Champion press enrichments ✅ SHIPPED `39a18ecf`

- Extend `generateChampionLines` (`postBashoPress/champion.ts:13-17`) with a
  5th param `extras?: { wonViaPlayoff?, venueFirstTitle?, doubtedEntry?,
  yearWinsPace? }` computed in `generatePressConference` (which has `world`):
  - `venue_first_title`: no `careerHistory` entry with `isYusho &&
    bashoName === context.bashoName` → "first Kyushu crown".
  - `next_year_goals`: "aim for %TARGET% wins and a perfect record"
    (`TARGET = min(15, wins+1)`).
  - `cup_presentation`: Emperor's Cup ceremony line.
  - `strict_self`: seeded variant for `pressPersona ∈ {stoic, firebrand}`.
  - `doubted_entry`: `world._preBashoAssessment?.rikishiAssessments
    .get(champion.id)?.withdrawalRecommended === true && !champion.isKyujo` —
    reads the persisted assessment, **no rikishi field** ([V-CORRECTED]).
  - `sibling_thanks`: `siblingIds` non-empty → brother's support mention.
  - `form_assessment`: `kihakuIsenScore ≥ 75` → "more yokozuna-worthy —
    fiercer attacks" (variant of AA15's praise, press-side).
  - `playoff_win`: `wonViaPlayoff` flag.

### AA7 — Lower-division champion enrichments ✅ SHIPPED `57136c7b`

- `generateLowerDivisionChampionLines(divChamp, rng, bashoName, year,
  division, extras?)` — same `extras` pattern; plumb through
  `PressConferenceContext`:
  - `injury_comeback`: `consecutiveKyujo ≥ 1` or recent `careerHistory` entry
    with `absences ≥ 5` → "a year of adversity — the injury, the rehab".
  - `prior_title_arc`: earlier `isYusho` in a different `division` → "%MONTHS%
    months after his %DIVISION% title" (months = (year−y)*12 + (month−m)).
  - `self_critical`: seeded strict-self variant.
  - `playoff_path`: division won via playoff — `resolveDivisionPlayoffsBlock`
    (`concludeBasho.ts:163-236`) currently returns only `divisionYushoMap`;
    extend to return `{ divisionYushoMap, divisionHadPlayoff: Set<string>,
    divisionTopCandidates: Record<string, Id[]> }` → context fields
    `playoffDivisions` + `divisionTopCandidates`.
  - `debut_champion`: `careerHistory.length ≤ 1` (+ `%ORIGIN%` variant for
    foreign debutants).
  - `stablemate_decider`: another `divisionTopCandidates[division]` member
    shares `heyaId` → "spared a playoff with a stablemate".
  - `doubted_entry` shared extras read (AA6 mechanism).

### AA8 — Yokozuna showdown recall ✅ SHIPPED `424c6cd7`

- `pre_bout.yokozuna_showdown` (new beat in `narrateStakes`, after
  `beatTournamentDay`): `east.rank === "yokozuna" && west.rank === "yokozuna"
  && day ≥ 13` → scan winner-side `rikishi.history` (`MatchResultLog`) for the
  latest entry with `day ≥ 13` whose `opponentId` resolves to a rikishi
  currently `rank === "yokozuna"` → "the first yokozuna showdown this deep
  into a basho since %BASHO% %YEAR%" (basho name parsed from `bashoId`,
  e.g. `hatsu-2024` → hatsu). Fall back to a no-recall variant when none
  found. Tag `yusho_race`.

### AA9 — Henka backfire (physics + narrative + metrics) ✅ SHIPPED `81ad0471`

- `attemptHenka` (`tachiai.ts:266-308`): on `henkaScore <= defenseScore` —
  push `{phase:"tachiai", clock:0, data:{event:"henka_failed", attackerSide}}`;
  when `defenseScore − henkaScore > HENKA_BACKFIRE_MARGIN` — push
  `henka_backfire` log + `st.phase = {tag:"resolved", winner: <opponent side>,
  technique:"hatakikomi", exitVector:{x: mirror, z:0}}` (defender slaps the
  lunging trickster down — the anti-henka finish IS hatakikomi; "down on his
  hands" per transcript).
- `boutResultApplier.ts:179-187`: extend `eastDidHenka`/`westDidHenka` scans
  to match `henka_success|henka_failed|henka_backfire` — a shown trick counts
  for next-day vigilance (`tachiai.ts:279`, `resolution/tactics.ts:65-66`,
  `stakes.ts:900` all read `lastHenkaDay`).
- Narrative: `combat.phases.tachiai.henka_failed` ("the sidestep was read —
  nothing doing"), `post_bout.henka_backfire`. Tag reuse `henka`.
- Constants: `HENKA_BACKFIRE_MARGIN` → `constants/engine/physics.ts` (with the
  `HENKA_*` block :397-566).
- Symmetric — explicit `HENKA` tactic (player AND NPC) and spontaneous henka
  both backfire; the tactic's price is unchanged AI-side.

### AA10 — NPC withdrawal defiance [V-CORRECTED — no rikishi field] ✅ SHIPPED `acee628a`

- `phase_pre_basho_assessment.ts:75-86`: inside the NPC auto-withdraw branch,
  seeded `rngForWorld(world, "health", "pre_basho_defy")` — skip the kyujo
  write with `NPC_DEFY_WITHDRAWAL_CHANCE` (~0.12; constants →
  `constants/engine/healthAssessment.ts`). The assessment map still records
  `withdrawalRecommended` → the "mulling sitting out" read in AA6/AA7 comes
  from `_preBashoAssessment` — same derivation covers the player path (player
  declines via UI → recommended && competed ⇒ doubted).

### AA11 — Sekitori promotion presser ✅ SHIPPED `0d32fb23`

- New emitter `src/engine/banzuke/publish/sekitoriPresser.ts`, called from
  `applyMovementEvents` (`publish/movements.ts`) after the movement narratives
  block (:116): for each `evt.kind === "promotion" && evt.isSekitoriPromotion`
  → `BASHO_STATUS`/`promotion` event (`status: "sekitori_presser"`, follows
  the `ozeki_promotion` event shape :43-56) carrying presser `narrative`
  PbpLines:
  - `quote` — promotee statement (`events.narrative.sekitori_presser.quote`).
  - `master` — `heya.oyakataId → world.oyakata.get(id).name` (pattern at
    `history.ts:175-179`); `weight_directive` variant when
    `weightJourney` active.
  - `sibling_pair` — sibling in `siblingIds` currently sekitori (division
    juryo/makuuchi) or in full-`Rikishi` `historicalRikishi` → "%N%th sibling
    pairing to make salary level" — N = tracked pairs count
    ([V-CORRECTED] — `RetiredRikishiSummary` lacks siblingIds).
  - `brother_pace` — sibling's own basho-to-sekitori computed from
    `debutYear` → "my brother took %N% basho — I'm a little disappointed".
  - `second_stint` — earlier `careerHistory` juryo+ entry → "returns to the
    paid ranks".
  - `father_coach` — `isSonOfStablemaster` (`rikishi.ts:221`) → father's
    comment (pairs with AA12 inherited name).
  - `amateur_pedigree` — `careerHistory[0].division ∈ {sandanme, makushita}`
    (elevated debut proxy — tsukedashi enters above jonokuchi,
    `TalentPoolMaterialization.ts:66-89`).
  - `pledge_honored` — `rikishi.pledge` set (AA13) → "the pledge, delivered".

### AA12 — Shikona change at sekitori + exact-name inheritance ✅ SHIPPED `22d2d2d1`

- `checkShikonaChange` (`history.ts:144-214`): add `promotedToSekitori` =
  `!prevRank?.includes("juryo") && rikishi.division === "juryo"` — the call
  site passes the POST-update shape (`newRanks.ts:49-59`), so `division` is
  the new one. Probability `SHIKONA_CHANGE_SEKITORI_PROBABILITY` (suggest
  0.45 — sekitori debut is the most common real rename threshold).
- **[V-CORRECTED] gate restructure** (`:170-179`): today a missing
  `oyakata.formerShikona` kills ALL changes. New order: (1) sekitori +
  `isSonOfStablemaster` + `formerShikona` unclaimed → **verbatim inherit**
  (`ensureUniqueShikona` at `shikona/uniqueness.ts:38` — if claimed, fall to
  legacy pattern); (2) `formerShikona` present → existing legacy-pattern path;
  (3) no `formerShikona` → generated-name change at the same probability
  (sekitori renames needn't be legacy-flavored).
- Write `rikishi.shikonaInheritedFrom?: string` (the donor shikona) beside the
  `shikonaHistory` entry via `recordShikonaChange` → feeds AA11
  `father_coach` and AA18 `namesake_expectation`. Milestone: "assumed his
  father's ring name".

### AA13 — Promotion pledges ✅ SHIPPED `0d32fb23`

- `rikishi.pledge?: { goal: "sekitori"; madeYear: number; madeBasho: string }`.
- Post-basho hook inside `processPostBashoCouncil`
  (`phase01_week_governance.ts:88-105`, runs at `cyclePhase === "post_basho"`
  :51): seeded chance (`PLEDGE_CHANCE` ~0.15) for a `division === "makushita"`,
  `rankNumber ≤ 5` rikishi with consecutive kachi-koshi careerHistory tail
  and no existing pledge → `events.narrative.pledge_made` event.
- Consumed by AA11 `pledge_honored` (reads pre-clear rikishi state — the
  reset below happens in the same publish batch, queued, so
  `applyMovementEvents` still sees the old `pledge`).
- Cleared at `newRanks.ts:86-109` reset block — add `pledge: undefined` —
  honored or expired, it doesn't survive the publish.

### AA14 — Annual-wins records board [V-CORRECTED — no boundary hook] ✅ SHIPPED `87cb1930`

- `RecordBoards.mostWinsInYear: RecordEntry[]` — **REQUIRED** (zero-compat):
  `types/records.ts:97-109` + `createDefaultRecords.boards()` (:113-122) +
  `copyBoards` in BOTH `onBashoEnded` (`records.ts:103-115`) and
  `onRikishiRetired` (:196-208) + the removal loop (:214-228).
- `updateRikishiBoards` (:134-172): `both("mostWinsInYear",
  (rikishi.currentBashoWins ?? 0) + Σ careerHistory[e.year === year].wins)` —
  the `updateLeaderboard` same-rikishi upgrade path (:30-58) keeps the board
  climbing mid-year; the Kyushu value is the year's final total
  (careerHistory's 6-entry window covers exactly the 6-basho year).
- `RECORD_BROKEN` event when a new #1 lands on the board at the final basho
  (`bashoName === "kyushu"` in `onBashoEnded`) — "most wins in a year —
  first since %NAME%".
- `post_basho_press.champion.year_pace` — champion's running total ≥
  `YEAR_WINS_PACE_MIN` (72) → "on pace for %N% wins this year" (AA6 extras).

### AA15 — YDC variants, chairman preference, etiquette ✅ SHIPPED `c2fc7548`

- `ydc_accountability.comeback_resolve` — in `evaluateOneYokozuna`
  (`YokozunaService.ts:181-313`): `earlyLosses = currentBasho.matches.filter(
  m => m.day <= 5 && m.result?.loserRikishiId === rikishi.id).length ≥ 2` +
  `isKachiKoshi` → "the resolve to turn it around after those early losses";
  push "early losses" into `references` (:211-218 pattern).
- `ydc_accountability.aspiration` — in `evaluateActiveYokozuna` (:323-334):
  ≥2 active yokozuna both KK → one shared agenda event ("may two yokozuna
  contesting the crown on senshuraku be the norm again").
- Chairman preference — `getChairmanFavorite(world)` helper (seeded off the
  same `year-bashoName` key as `getChairmanName` :327, picks among active
  yokozuna): favorite's praise branch fires at `kihaku ≥ 50` with a
  `biased_praise` template variant; when a non-favorite yokozuna is KK with
  kihaku ≥ 50 and the favorite drew biased praise → a `dissent` private
  variant ("the council's leniency raised eyebrows" — pundit counterpoint).
  Bounded: statement-level only, no promotion-vote effects.
- `ydc_accountability.fan_etiquette` — seeded rare (`YDC_ETIQUETTE_P ~0.08`)
  council-level event in `processYDCCouncil` (:339-375): "preserve the
  special silence before the wrestlers collide".

### AA16 — Youth dropout + serious-illness/death pipeline ✅ SHIPPED `cb92a16b` (ability-gated dropout per user spec; 25-yr probe running)

- **Youth dropout** — `checkYouthDropout` called at `retirementCheck.ts:63`
  alongside `checkLowerDivisionStall` (MUST run before the `age <
  RETIREMENT_MIN_AGE` block :66-79): `age ≤ DROPOUT_MAX_AGE` (18–20 window
  const), `division ∈ {jonokuchi, jonidan, sandanme}`, last careerHistory
  entry `wins ≤ losses` OR `isBanzukeGai` → `DROPOUT_PROB` (~0.03–0.05) →
  `"Left the sport (youth attrition)"`. Constants →
  `constants/engine/career.ts` (with the `RETIREMENT_STALL_*` block :103-109).
  `retirementNarrative` variant `retirement_youth_dropout`.
- **Serious illness** — `Rikishi.seriousIllness?: { type: string; onsetYear;
  onsetMonth; weeksSinceOnset; terminal?: true }`; `kyujoReason` union +=
  `"illness"` at `rikishi.ts:159` **and** the parallel union at
  `types/media.ts:122`; `rikishi.deceased?: true` + `deceasedYear?: number`.
  - New `src/engine/health/SeriousIllnessService.ts`; called inside
    `phase01_week_health.ts:46-70` loop — **outside** the `!active_basho`
    injury-roll gate (:63): illness onsets mid-basho (the Kaizen case).
  - Onset: `ILLNESS_ONSET_WEEKLY_P` ≈ 1e-5/rikishi-week age-scaled
    (~0.4/world-year across the roster) → set `seriousIllness` + `isKyujo` +
    `kyujoReason: "illness"` + `illness_diagnosis` event (active_basho → the
    existing withdrawal reconciliation keeps him off the card).
  - Progression (ill rikishi only): seeded `recover` (clear flag +
    `recentlyReturnedFromInjury`-style return), `persist` (weeksSinceOnset++),
    `worsen` (→ `terminal` after `ILLNESS_WEEKS_TO_TERMINAL`), and for
    terminal entries `ILLNESS_FATAL_WEEKLY_P` → death.
  - **Death path** — `deceasedRikishi(world, rikishi, builder)` in
    `processRetirements.ts` beside `retireRikishiFully`, sharing its shape
    except: `builder.retireRikishi(id, year, "Deceased — %ILLNESS%")` +
    `deceased: true, deceasedYear`; LIFECYCLE_EVENT `status: "deceased"`
    (headline); intai-kin credit kept (condolence payment to the family);
    records cleanup (`onRikishiRetired`); cold archive; legacy trait kept;
    **SKIP `processRetireeOyakataConversion`** (the dead take no elder
    stock); `vacanciesByHeyaId` counted; memorial `generateRetirementNarrative`
    variant — the section union at `retirementNarrative.ts:16-22` gains
    `"memorial"`, skipping `oyakata_conversion`/`post_retirement_path` and
    emitting `events.narrative.memorial_*` (master tribute "fighting until
    the end", stable mourns, career summary).
  - `RetiredRikishiSummary.deceased?: true` + `deathYear?: number` —
    `types/history.ts:126-156` + copy in `buildRetiredRikishiSummary.ts`.
  - `deceased`/`deceasedYear`/`seriousIllness`/`pledge`/`shikonaInheritedFrom`
    optional (conditional markers — not migration hedges); the `kyujoReason`
    union widening is additive (consumers: `publicInjury.ts:180-186`
    `?? "personal"` display fallback, `newRanks.ts:62` `=== "injury"` checks —
    illness falls to the personal-band label; acceptable, noted).
  - Constants → new `constants/engine/illness.ts` (onset/progression/fatal
    probs, terminal week count, illness type list: cancer, cardiac).

### AA17 — Interview type additions [V-CORRECTED cascade slots] ✅ SHIPPED `615137fa`

- `title_playoff` — TOP of the marquee chain in `selectInterviewType`
  (`interview.ts:61-70`): `if (result.isPlayoff)` before `isKinboshi`;
  **bypasses** the `INTERVIEW_CHANCE` gate at `beatInterview` (:404-405) —
  playoff winners always interviewed.
- `sansho_at_stake` — new override AFTER the existing block (:165): winner
  held a today's `needs_win` SANSHO_CONDITIONAL event and won (query
  `world.events` — same read AA1 enables) → "did you know the prize was at
  stake?" Outranks all else-branch picks.
- `energy_source` — inside the else-branch chain after `sanyaku_streak`:
  `winnerAge ≥ OLDEST_KACHI_KOSHI_MIN_AGE` + seeded
  `ENERGY_SOURCE_INTERVIEW_CHANCE` (~0.25 via a dedicated
  `rngFromSeed(seed, "pbp", "interview-type-extra")` stream — deterministic).
- `final_day_momentum` — late else-branch before `general_loss`:
  `day === FINAL_DAY && winnerWins + 1 ≥ 7` + `BardEngine.has(...)`.
- All new `interview.questions.*` entries in `interview.json`.

### AA18 — Misc press/interview/retirement variants ✅ SHIPPED `7015bb1a`

- `pre_bout.schoolmates` senpai/kohai variants (`stakes.ts:704-716`):
  `debutYear` differs → senior/junior tokens (`%SENPAI%`/`%KOHAI%`);
  `post_bout.kohai_upset` when the junior wins.
- `post_basho_press.counterfactual_contender` — `reenteredOnDay` set on
  `BashoState` ([V-CORRECTED] — `basho.ts:432`, not boutMetrics) + unbeaten
  since return + within `CONTENTION_WINDOW` of yusho wins → "had it not been
  for the injury…".
- `post_basho_press.twilight_assessment` — `declinePhase ∈
  {"late-decline","twilight"}` (`rikishi.ts:393`) + age ≥ 31 → "this is my
  level; the goal is an injury-free year".
- `post_basho_press.bubble_watch` — floor-division rikishi with heavy
  make-koshi → "%N% losses — headed down; %M% — a lucky escape".
- `retirementNarrative` variants (`retirementNarrative.ts` +
  `events.json`): `first_drink` favorite-memory variant; `never_rose`
  (`careerPeakDivision` ∈ bottom two + `yearsActive ≥ 10`); `media_star`
  (`marketability ≥ 75`, peak < sekitori); `namesake_expectation`
  (`shikonaInheritedFrom` set + peak below sekitori — reads the AA12 field).

## STRICT TEST-FIRST ORDER (mandatory — validated completeness)

**Phase A — write ALL failing tests, verify each fails for the
missing-feature reason, commit as `test(narrative): day-15 Kyushu + digests
AA — RED tests`. NO implementation edits in Phase A** — no constants, no
types, no bard templates. `BardEngine.has()` guards in existing code mean
production must check template existence; tests assert on tags/line presence
so they fail RED on absent beats, not missing templates. Phase B makes them
green.

Per-item RED requirements: every item below needs ≥1 positive-fire test AND
≥1 negative guard. Tests asserting a mechanics change must also pin the
divergence discovered in validation (marked ◆).

### Phase A — test files (RED)

Main: `tests/unit/engine/bout/boutNarrative.dayFifteen.test.ts` — conventions
copied verbatim from `boutNarrative.dayFourteen.test.ts`:
`generateBoutNarrative` + `makeBoutResult`/`makeBoutWorld`
(`@tests/helpers/boutTestHelpers`) + `mockRikishi`
(`@tests/unit/engine/utils`) + `MockFactory`,
`BardEngine.resetCache()` in `beforeEach`, `narrate()` +
`tagged()`/`allText()` helpers, `trainingState` as `new Map([...])`.

| Item | Positive fire | Negative guards |
| --- | --- | --- |
| AA1 | `sansho_on_line` on day-15 needs_win holder (event injected into world.events); clinched/missed post-lines named by synthetic prize | silent off day-15; silent without event; **needs_win NOT emitted when synthetic run awards nothing** (◆ new fidelity rule); **events appear exactly once in world.events after phase** (◆ double-log regression); **sim-path parity**: TournamentSimulator day-15 events visible to bout narrative (◆ divergence test) |
| AA2 | `%ORDINAL%` line on 2nd+ sansho (pre-seeded `specialPrizes`); snub at ≥10 wins & zero prizes; oldest-10 `double_digit` variant | first-prize has no ordinal; <10 wins → no snub; ozeki+ → no snub |
| AA3 | `yusho_decider` when only contender can tie (incl. contender-vs-leader pairing) | silent when both tied (isPlayoffScenario lane — existing test), silent both-can-tie→`three_way` variant distinct, silent day<15 |
| AA4 | `title_playoff` interview on `isPlayoff` result — **fires despite INTERVIEW_CHANCE failure** (◆ gate bypass); runner-up lines in press event | absent on regulation bout; absent when `junYushoIds` ⊆ {yusho}; `isPlayoff` not set on normal bouts |
| AA5 | `clean_call` on forced `edge_crisis` non-controversial exit | silent when monoii true; silent when `controversial: true` (◆ — proves monoii linkage); unchanged hairDown path |
| AA6 | each champion variant fires at its gate (venue-first/goals/cup/strict-self/doubted-entry-via-`_preBashoAssessment`/sibling/form/playoff) | no venue-first when prior `isYusho` at same `bashoName`; no doubted-entry when assessment says not-recommended or rikishi actually kyujo |
| AA7 | comeback/prior-title-arc/self-critical/playoff-path/debut/stablemate variants | no comeback without absences history; no stablemate without shared `heyaId` candidate; no playoff-path when sole leader |
| AA8 | `yokozuna_showdown` day≥13 both-Y with %BASHO% %YEAR% recall from `history` | silent mixed ranks; silent day<13; no-recall fallback when history empty |
| AA9 | `henka_failed` log + tachiai line on failed henka; `henka_backfire` → bout resolved with OPPONENT winner + hatakikomi + post line; **`lastHenkaDay` stamped on failed/backfire** (◆) | no backfire below margin (bout continues); `henka_success` path byte-unchanged |
| AA10 | NPC defiance roll skips auto-withdraw at seeded rate; assessment still records recommendation | recommendation ⇒ withdraw remains default (~88%); player-stable untouched |
| AA11 | presser event per `isSekitoriPromotion` promotee; sibling-pair count; each context variant at gate | absent for non-sekitori moves; pair count excludes non-sekitori + summary-only historical siblings (◆) |
| AA12 | sekitori promotion triggers `checkShikonaChange`; verbatim `formerShikona` inherit when `isSonOfStablemaster` + unclaimed; generated-name change with NO formerShikona (◆ gate fix) | no verbatim inherit when name claimed (falls to legacy pattern); non-son promotee never inherits verbatim |
| AA13 | `pledge_made` event for eligible makushita bubble | ineligible divisions no pledge; single active pledge; `pledge` cleared at publish reset |
| AA14 | board climbs mid-year via same-rikishi upgrade; kyushu final total lands; `RECORD_BROKEN` at final-basho #1; `onRikishiRetired` strips from new board (◆ removal list) | board inert for `isMaezumo`; zero-yearWins not recorded (`value <= 0` bail at records.ts:22) |
| AA15 | `comeback_resolve` on ≥2 early losses + KK; `aspiration` with ≥2 KK yokozuna; `biased_praise` only for seeded favorite; `dissent` for overlooked KK rival; `fan_etiquette` rare-fire | silent without early-loss pattern; non-favorite never gets biased praise; etiquette gated below seed threshold |
| AA16 | dropout fires only `age ≤ DROPOUT_MAX_AGE` + eligible division + losing/banzuke-gai — **asserts it runs before the under-28 block** (◆ ordering); illness onset → `kyujoReason: "illness"` → progression → death bookkeeping: historical move, `deceased` flag, records cleanup, archive, vacancy counted, **NO oyakata conversion** (◆), memorial event | no dropout age 21+ or makuuchi; ill rikishi unschedulable; `kyujoReason` union accepts "illness" (type test); recovered illness clears flag |
| AA17 | each new question type at its gate + slot-order assertions vs neighbors (◆ title_playoff above kinboshi; sansho_at_stake above else-branch picks) | general fallback unchanged when templates absent |
| AA18 | senpai/kohai split via `debutYear`; counterfactual via `reenteredOnDay`; twilight/bubble/retirement variants | each negative guard per variant |

Per-area targeted files: `conditionalSansho.test.ts` (extend —
synthetic-prize gating + double-log), `henkaBackfire.test.ts` (new —
physics + metrics), `shikonaChange.sekitori.test.ts` (new), `youthDropout.test.ts`
(new), `seriousIllness.test.ts` (new — onset/progression/death through
`phase01_week_health` + `deceasedRikishi`), `annualWins.test.ts` (new),
`yokozunaService.ydc.test.ts` (extend), `postBashoPress.test.ts` (extend —
runner-up + variants), `sekitoriPresser.test.ts` (new), `pledges.test.ts`
(new), interview coverage inside the dayFifteen file.

### Phase B — implementation order (corrected paths) ✅ COMPLETE

All eight steps landed across commits `81ad0471` → `88239a8f` (AA9 → AA1/AA3/AA5/AA8/AA17/AA2/AA4/AA6/AA7/AA10/AA12/AA11+13/AA14/AA15/AA16/AA18 + surfacing pass `88239a8f`). Notable deviations from the lettered order: AA17 shipped before AA4 (its `isPlayoff` plumbing was a shared dependency); the deferred-extras review held (mid-basho intai timing + heckle gameplay stayed out by design).

1. **Constants** — `constants/engine/physics.ts` (`HENKA_BACKFIRE_MARGIN`,
   `TITLE_DECIDER_DAY` reuse `FINAL_DAY`), `narrative.ts`
   (`SANSHO_SNUB_MIN_WINS`, `ENERGY_SOURCE_INTERVIEW_CHANCE`,
   `YEAR_WINS_PACE_MIN`), `career.ts` (`DROPOUT_MAX_AGE`, `DROPOUT_PROB`),
   `healthAssessment.ts` (`NPC_DEFY_WITHDRAWAL_CHANCE`), `generation.ts`
   (`SHIKONA_CHANGE_SEKITORI_PROBABILITY`, `PLEDGE_CHANCE`), NEW
   `constants/engine/illness.ts`.
2. **Types** — `pbpTypes.ts` (`sansho_stakes` tag), `types/basho.ts`
   (`BoutResult.isPlayoff`), `types/rikishi.ts` (`seriousIllness`,
   `pledge`, `shikonaInheritedFrom`, `deceased`, `deceasedYear`,
   `kyujoReason` +"illness"), `types/media.ts:122` parallel union,
   `types/records.ts` (`mostWinsInYear` REQUIRED + `createDefaultRecords`),
   `types/history.ts` (`RetiredRikishiSummary.deceased`/`deathYear`).
3. **Mechanics** — conditionalSansho (synthetic-prize `needs_win` naming +
   emit-only-when-awardable) + `phase01_basho_bouts` resolveImpacts fix;
   henka backfire physics + `boutResultApplier` metrics; `isTitleDecider`;
   NPC defiance; `checkShikonaChange` sekitori predicate + gate restructure +
   `shikonaInheritedFrom`; pledge hook; `SeriousIllnessService` +
   `phase01_week_health` wiring + `deceasedRikishi`; `mostWinsInYear` board
   (both `records.ts` sites); `resolvePlayoffs`-side `BoutResult.isPlayoff`
   copy in `boutResolver`; `resolveDivisionPlayoffsBlock` return extension.
4. **Beats + registration** — AA1/AA3/AA8 in `stakes.ts` (inside/after
   `beatPlayoffImplications` :370-399 and `beatTournamentDay` :227+);
   AA5 `beatCleanCall` gate (`postbout.ts:1898`); AA9 frames + post line;
   AA17 cascade edits (`interview.ts` marquee top + :165 override +
   else-branch slots); interview gate bypass for `isPlayoff`.
5. **Bard templates** — `pre_bout.json` (yusho_decider, sansho_on_line,
   yokozuna_showdown, schoolmates variants), `post_bout.json` (playoff_forced,
   title_decided, sansho_clinched/missed, henka_backfire, clean_edge,
   kohai_upset, double_digit oldest), `combat.json` (tachiai.henka_failed),
   `interview.json` (4 new questions), `events.json` (`sekitori_presser.*`,
   pledge_made, `memorial_*`, retirement variants), `post_basho_press.json`
   (`champion.*` + runner-up + sansho_snub + `lower_division.*` + twilight +
   bubble + counterfactual), `ydc_accountability.json` (comeback_resolve,
   aspiration, biased_praise, dissent, fan_etiquette), `sansho_ceremony`
   variants (`*_repeat` + %ORDINAL%).
6. **Press service** — `runnerUp.ts` new + `PressConferenceContext` extras +
   `emitPostBashoPress` plumbing (`concludeBasho.ts:386-421`).
7. **YDC** — `evaluateOneYokozuna`/`evaluateActiveYokozuna` variants +
   `getChairmanFavorite` + etiquette agenda.
8. **Retirement variants** — `retirementNarrative.ts` section union +
   memorial path + AA18 variant gates.

### Phase C — battery 〔COMPLETE except running probe — status below〕

`bun run type-check` ✅ clean · `bun run lint:commit` ✅ (pre-commit hook,
all commits pass) · `bun run build` ✅ green · `bun run test` ✅
1167/1170 files — avatar×6 fail identically on clean main (pre-existing);
HistoryDashboard×2 were my new card's count assertions, fixed
`affa9010`; snap drift updated -u (`9e767bf7`) ·
`bun run test:timings` regen ✅ (baseline merged in `9e767bf7`) ·
`boutNarrative.golden.test.ts.snap` ✅ clean — 10 tests pass, zero snap
drift from the AA1 ordering change ·
`scripts/sim/determinism-double-run.ts` ✅ PASS — byte-identical runs
(21,527,656 bytes, horizon=basho) with henka physics + illness + defiance
in the build · `bun run test:slow` ✅ 18/19 — lintStrictGate "failure" is a
240s execSync timeout under parallel load; standalone `eslint . --format
json` = zero errors · e2e smoke ✅ 6/6 (golden-path + workstream) · 25-yr
AA16 probe ✅ DONE — population plateaus ~527 (collapse fixed
post-close-out: `d87776fe` insolvency-merger viability gate +
`651406f3` succession debt settlement; league stays at 45→39-45 heyas,
was 45→10); deaths ~1/10yr in band; dropouts front-loaded then
low churn via debut window; kyujo steady 0-7 · close-out ✅
`704ba9f4` — `docs/plans/megaplan.md` §1 `W AA` row + §3 deferred items +
this plan → `docs/plans/archive/plan-day15-kyushu.md`.

### Attrition tuning pass ✅ `9e767bf7` + surfacing `d165a691`

`ILLNESS_ONSET_WEEKLY_P` 1e-5 → 3e-5 against real-world data (~1
active-rikishi death per 5-7 yrs modern ōzumō: Shobushi 2020,
Wakatozakura Apr 2025, Kaizen Nov 2026 — Kaizen died banzuke-gai while
still contracted, matching the illness→kyūjō→banzuke-gai flow);
RECOVER 0.08→0.10, WEEKS_TO_TERMINAL 26→24. `checkYouthDropout` gains a
debut-window clause (≤2 career years, age ≤24) so churn persists past the
initial cohort. Probe now tallies kyujo + seriousIllness per year.

### Surfacing/parity pass ✅ SHIPPED `88239a8f`

YDC variant statuses routed into the recap accountability section +
tones; `† Deceased` badge on RetiredRikishiProfile; `kyujo_reason_format`
names the actual illness type. All new mechanics are world-level (player
heya included), beats/events flow through the standard feed + pbpLines —
players and NPCs share every system; `isPlayoff` plumbed PlayoffResolver →
BoutResult → interview marquee.

### Extras — deliberately skipped (validation rationale stands)

Mid-basho intai *timing* (post-basho batch matches the digest framing) and
heckles-as-gameplay (covered by AA15 `fan_etiquette` agenda flavor) — kept
out per "Deliberately skipped after validation" below.

## Player/NPC parity notes

- Henka backfire is symmetric physics — the player's `HENKA` tactic shares
  the catastrophic-fail risk; no parity gap.
- Withdrawal defiance: NPCs defy seeded; the player's decline-path is the
  same persisted-assessment read — identical press semantics.
- Illness/death/dropout apply to every heya including the player's — events
  surface through the standard feed; a player-stable rikishi can fall ill.
- Conditional-sansho + decider beats narrate NPC bouts identically to
  player-involved ones.

## Out of scope (APPROVED — do not re-plan)

- **Entire day-14 transcript** — shipped W Z (`b590b051`); see
  `archive/plan-day13-14-kyushu.md`.
- Day-15 conditional sansho **announcement emission** — shipped `ea838905`;
  AA1 only fixes visibility + prize naming.
- W N/O/P/Q sets (henka dignity/scrutiny/repeat-defense, pull charms,
  hurt-lower-body, sibling leads, phase-two, H2H set, chase-pack, spoiler,
  demotion-watch, playoff-rematch, slapathon, valiant-loser, near-miss,
  followup, alternating-records, edge bonus/letdown, week-two surge,
  mid-basho-return, replay cascade, road_back/closing_days/win-streak
  interviews, Kyushu articles).
- Y×Y back-loading, torikumi cadence, maezumo, draws, council, board size,
  hair-down, banzuke-gai, sanyo (W R + JSA rows).
- Sansho committee deliberation feed (`distributePrizes`).
- `retireRikishiFully` bookkeeping + narrative sections.

## Deliberately skipped after validation

- Mid-basho *timing* of retirement announcements — post-basho batch matches
  the digest's framing; mid-meet intai adds churn for no gain.
- Chairman as a *systemic* promotion-vote bias actor — AA15 keeps him
  statement-level only (bounded, per committee spec).
- Heckles as a gameplay mechanic — rare agenda flavor only (AA15).
- Stablemate *playoff-legality* change — `resolvePlayoffs` already permits
  same-heya pairing (matches the real JSA kettei-sen exception); only the
  relief line lands (AA7).
- `doubtedEntry` rikishi field — [V-DISPROVED], `_preBashoAssessment` already
  persists the data.

## Residual risks

- AA1's resolveImpacts swap changes `world.events` ordering slightly inside
  the phase (events land in `currentWorld` before bout-resolution events
  instead of after in the merged delta) — ordering is cosmetic for the feed
  but the determinism double-run is mandatory anyway; watch the golden snap.
- NPC defiance (AA10) changes kyujo rates — 25-yr diagnostic gate required.
- Illness/death + dropout shift roster churn — diagnostic gate required;
  tune `ILLNESS_*`/`DROPOUT_*` constants against its output before final.
- `careerHistory` 6-entry bound makes `sibling_pair` counts and venue-first
  detection approximate on long careers — documented as such.
- The `title_playoff` INTERVIEW_CHANCE bypass adds one guaranteed interview
  per playoff — acceptable (marquee fidelity) but pinned by a dedicated test.

## Post-close-out: 25-yr population collapse — FOUND & FIXED (d87776fe + cd042dbf)

Probe-attrition exposed a pre-existing league die-off (45 -> ~10 heyas in 5
years) that permanently zeroed recruitment: every closure removed its
rosterTarget from the league population target; survivors absorbed rosters
and sat at/over target, so computeReplacementGap stayed <= 0 forever.

- Driver: reviewFinancialInsolvency folded NPC stables on terminal equity
  alone (31/35 closures). Early-game small stables run a structural deficit
  (subsidy+grant < overhead+fixed burn) and hit MERGER_THRESHOLD in ~3y.
- Fix: insolvency mergers now also require roster collapse
  (<= min(SUCCESSION_COLLAPSE_MAX_ROSTER, rosterTarget/2)) — viable rooms
  escalate via insolvencyEvents/forced-succession instead (the designed
  player path; improves parity).
- Secondary door (closeIfHeirlessAndDying): viability now relative to each
  stable's own design target, same bound — the absolute 8/15 floors folded
  healthy 5-9-man stables at first heirless succession.
- Validation: 3-yr heyas=45 closed=0 (was 14/31). 10-yr: population 621
  stable (was ~400 falling to 165), deaths 1/10yr on target, dropouts
  tapering. 25-yr confirmation running.

### Follow-up: insolvency succession churn — FIXED (651406f3)

Watch item resolved: a stable handed over for insolvency kept terminal
debt, so the new master instantly re-ticked the forced-succession trigger
(~3yr churn cycle); heirless rolls converted churn into ~13 folds/10yr.
Now insolvency-driven transfers settle the debt (funds ->
LOAN_ISSUANCE_THRESHOLD) on both named-successor and trustee paths, parity
for the player heya. 10-yr re-probe: folds 13 -> 9 (remaining are the
designed heirless+collapsed-roster death path, ~1/yr), population ~620.
Note: RECRUITMENT_MIN_BID floor (5M) already means broke stables bid and
get leftover intake — rosters do not drain from a bidding blackout.
