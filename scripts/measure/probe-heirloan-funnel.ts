/**
 * probe-heirloan-funnel.ts — measure why heir loans never fire.
 *
 * Context: planHeirLoans (phase06_oyakata_prep) ran zero times in the 10-year
 * diagnostic despite 9 succession_no_heir closures. The loan is the only
 * mechanism redistributing the eligible-heir bench (31 eligible actives)
 * to dying stables. Firing requires, in the same yearly pass:
 *   1. oyakata age >= 64 (or jun expiry)
 *   2. no qualified heir — internal sekitori/makushita-top10/alumni, or ANY
 *      unchaired yokozuna/ozeki legend in the historical pool
 *   3. heya roster viable (above collapse floor)
 *   4. a donor: active domestic rikishi meeting the inherit bar, age 26-58,
 *      in a heya that keeps depth
 *
 * This probe evaluates stages 1-3 externally per year (donor analysis is
 * approximated by counting league-wide inherit-bar actives). Read-only.
 *
 * Run: bun scripts/measure/probe-heirloan-funnel.ts [years] [seed]
 */
import { setupSimWorld } from "../lib/simSetup";
import { runAutoSim } from "@/engine/simulation/AutoSimService";
import { isSekitoriDivision } from "@/constants/engine/rankDisplay";
import { HEIRLOAN_DIAG } from "@/engine/legacy/heirLoans";

function isSummary(entry: unknown): boolean {
  return !!entry && typeof entry === "object" && !("careerHistory" in entry);
}

async function main() {
  const years = Number(process.argv[2] ?? 8);
  const seed = process.argv[3] ?? "probe-loan";
  let world = await setupSimWorld(seed);

  console.log(`\n═══ HEIR-LOAN FUNNEL (${years} years) ═══`);
  console.log(`year  masters64+  heirless  viableRoster  legends  inheritBarActives  oyakataCount`);

  for (let y = 0; y < years; y++) {
    const result = runAutoSim(world, {
      duration: { type: "years", count: 1 },
      stopConditions: [],
      verbosity: "minimal",
      delegationPolicy: "balanced",
      observerMode: true,
    });
    world = result.finalWorld;

    // Legend pool: unchaired retired yokozuna/ozeki in historical map
    const chairedIds = new Set<string>();
    for (const o of world.oyakata?.values() ?? []) {
      if (o.formerRikishiId) chairedIds.add(o.formerRikishiId);
    }
    let legends = 0;
    for (const [id, r] of world.historicalRikishi ?? new Map()) {
      if (chairedIds.has(id) || isSummary(r)) continue;
      const peak = (r as { peakRank?: string }).peakRank ?? "";
      if (peak === "yokozuna" || peak === "ozeki") legends++;
    }

    // Inherit-bar actives league-wide — reads the LIFETIME counters
    // (careerHistory is truncated to the last 6 basho and can never reach the bar).
    let inheritBar = 0;
    for (const rid of world.activeRikishiIds) {
      const r = world.rikishi.get(rid);
      if (!r) continue;
      if ((r.makuuchiBashoCount ?? 0) >= 12 || (r.sekitoriBashoCount ?? 0) >= 20) inheritBar++;
    }

    // Masters at/near the age cliff
    let masters64 = 0, heirlessViable = 0, heirlessTotal = 0;
    for (const [, heya] of world.heyas) {
      const o = world.oyakata?.get(heya.oyakataId || "");
      if (!o || o.retirementYear) continue;
      if ((o.age ?? 0) < 64) continue;
      masters64++;
      // Rough internal-heir check: sekitori member/alumnus or makushita-top10 member
      let hasHeir = false;
      for (const rid of world.activeRikishiIds) {
        const r = world.rikishi.get(rid);
        if (!r) continue;
        const member = r.heyaId === heya.id;
        const alumnus = r.heyaHistory?.some((h) => h.heyaId === heya.id) ?? false;
        const bar = (r.makuuchiBashoCount ?? 0) >= 12 || (r.sekitoriBashoCount ?? 0) >= 20;
        if (member && isSekitoriDivision(r.division) && bar) { hasHeir = true; break; }
        if (!member && alumnus && bar) { hasHeir = true; break; }
        if (member && r.division === "makushita" && (r.rankNumber ?? 99) <= 10) { hasHeir = true; break; }
      }
      if (!hasHeir) {
        heirlessTotal++;
        const rosterSize = new Set(heya.rikishiIds ?? []).size;
        if (rosterSize > 4) heirlessViable++;
      }
    }

    console.log(
      `${world.year}  ${String(masters64).padEnd(11)}${String(heirlessTotal).padEnd(10)}${String(heirlessViable).padEnd(13)}${String(legends).padEnd(8)}${String(inheritBar).padEnd(18)}${world.oyakata?.size ?? 0}`
    );

    // Engine-internal funnel counters — the authoritative rejection breakdown
    const keys = Object.keys(HEIRLOAN_DIAG).sort();
    if (keys.length > 0) {
      console.log(`  engine funnel: ${keys.map((k) => `${k}=${HEIRLOAN_DIAG[k]}`).join(" ")}`);
    }
  }
}

await main();
