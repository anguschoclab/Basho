# Bug Registry — v21 Deep-Dive

> Fresh P0/P1 sweep of committed code (post-v20 closeout). Excludes the
> in-flight heir-loans/lineage diff in the working tree — that code is under
> active edit by the owner.
>
> Severity (v16 convention): **P0** data loss/corruption/player-visible
> breakage · **P1** incorrect simulation semantics · **P2** UI lies/dead
> controls · **P3** debt.

## Confirmed

| ID | Sev | Location | Bug | Fix direction |
|----|-----|----------|-----|---------------|
| V21-01 | P1 | `basho/conditionalSansho.ts:36-43` | **E1 family survivor**: provisional `yushoId` picked by max-wins over the flat cross-division `basho.standings`. When a lower-division rikishi out-wins the makuuchi leader (juryo zensho vs 13-1 makuuchi — common), `determineSpecialPrizes`'s shukun-sho "beat the yusho winner" check tests against a rikishi no makuuchi candidate ever fought. Real path `concludeBashoCompetition` uses `calculateDivisionStandings(basho, world, "makuuchi")` with the explicit comment "a lower-division zensho must never outrank it" — the AM announcement diverges from the PM verdict. | scope the provisional-leader scan to `division === "makuuchi"` (reuse `calculateDivisionStandings`) |

## Under investigation

- `.sort()` on possibly-shared state arrays (111 unscoped candidates)
- `standings` consumers: tenure.ts (intentionally global — sekitori filter), PlayoffResolver (division-filtered, ok)
