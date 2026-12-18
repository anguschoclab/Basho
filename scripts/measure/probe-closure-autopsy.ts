/**
 * probe-closure-autopsy.ts — classify every stable closure by trigger path.
 *
 * Context: the heir-loan funnel fires at the age cliff (probe-heirloan-funnel)
 * yet succession_no_heir closures persist at ~7/decade in the 10-yr diagnostic.
 * The loan only engages for masters age >= 64 / jun-expiry — forced successions
 * (insolvency, scandal, underperformance) at younger ages never see a rescue
 * window. This probe answers: for each closure, what did the stable look like
 * the year before it died?
 *
 * Per closure: prior-year master age, elder status, roster size, funds,
 * prestige band, and whether a forced_succession warning preceded it. The
 * output classifies the funnel failure: age-cliff (loan had its chance) vs
 * forced-early (loan never engaged) vs trustee-collapse (a trustee-led stable
 * decayed below the fold line).
 *
 * Run: bun scripts/measure/probe-closure-autopsy.ts [years] [seed]
 */
import { setupSimWorld } from "../lib/simSetup";
import type { WorldState } from "@/engine/types/world";
import type { Heya } from "@/engine/types/heya";
import { runAutoSim } from "@/engine/simulation/AutoSimService";

interface HeyaSnap {
  name: string;
  masterAge: number;
  elderStatus: string;
  roster: number;
  funds: number;
  prestigeBand: string;
  trustee: boolean;
  compliance: string;
  weeksInState: number;
  tenureInsolvency: number;
  tenureScandals: number;
  underperfBasho: number;
}

function snapHeyas(world: WorldState): Map<string, HeyaSnap> {
  const out = new Map<string, HeyaSnap>();
  for (const [id, heya] of world.heyas as Map<string, Heya>) {
    const o = world.oyakata?.get(heya.oyakataId ?? "");
    out.set(id, {
      name: heya.name,
      masterAge: o?.age ?? -1,
      elderStatus: o?.elderStatus ?? "toshiyori",
      roster: new Set(heya.rikishiIds ?? []).size,
      funds: heya.funds ?? 0,
      prestigeBand: heya.prestigeBand ?? "?",
      trustee: (heya.oyakataId ?? "").includes("trustee") || o?.isCaretaker === true,
      compliance: heya.welfareState?.complianceState ?? "good",
      weeksInState: heya.welfareState?.weeksInState ?? 0,
      tenureInsolvency: o?.tenure?.insolvencyEvents ?? 0,
      tenureScandals: o?.tenure?.majorScandals ?? 0,
      underperfBasho: heya.consecutiveUnderperformanceBasho ?? 0,
    });
  }
  return out;
}

async function main() {
  const years = Number(process.argv[2] ?? 10);
  const seed = process.argv[3] ?? "probe-autopsy";
  let world = await setupSimWorld(seed);

  console.log(`\n═══ CLOSURE AUTOPSY (${years} years) ═══`);

  let prior = snapHeyas(world);
  const seenEventIds = new Set<string>();
  const closures: string[] = [];
  const successions: string[] = [];
  let totalClosures = 0;

  for (let y = 0; y < years; y++) {
    const result = runAutoSim(world, {
      duration: { type: "years", count: 1 },
      stopConditions: [],
      verbosity: "minimal",
      delegationPolicy: "balanced",
      observerMode: true,
    });
    world = result.finalWorld;

    // Disappearance detection — a heya in last year's snap but absent now
    // closed or merged this year. The official reason comes from the
    // closedHeyas registry; the trigger path is reconstructed from the
    // prior-year master snapshot (event scanning proved unreliable:
    // economic mergers never log stable_closure, only stable_merger).
    const currentIds = new Set<string>((world.heyas as Map<string, Heya>).keys());
    for (const [id, snap] of prior) {
      if (currentIds.has(id)) continue;
      totalClosures++;
      const rec = world.closedHeyas?.get(id) as { closureReason?: string } | undefined;
      const reason = rec?.closureReason ?? "unknown";
      const age = snap.masterAge;
      const path =
        snap.trustee
          ? "TRUSTEE-COLLAPSE"
          : age >= 65
            ? "age-cliff"
            : snap.elderStatus === "jun_toshiyori"
              ? "jun-expiry"
              : age >= 0
                ? "FORCED-EARLY"
                : "unknown";
      closures.push(
        `y${world.year} ${snap.name}: path=${path} masterAge=${age} ` +
          `priorRoster=${snap.roster} funds=${Math.round(snap.funds / 1e6)}M ` +
          `prestige=${snap.prestigeBand} elder=${snap.elderStatus} reason=${reason} ` +
          `compliance=${snap.compliance}+${snap.weeksInState}w tenureIns=${snap.tenureInsolvency} ` +
          `scandals=${snap.tenureScandals} underperf=${snap.underperfBasho}`
      );
    }

    // Forced-succession scan — these events ARE emitted reliably.
    const events = world.narrative?.events?.log ?? [];
    const fresh = events.filter((e) => e.id && !seenEventIds.has(e.id));
    for (const e of fresh) if (e.id) seenEventIds.add(e.id);
    for (const ev of fresh) {
      const incident = (ev as { data?: { incident?: string } }).data?.incident ?? "";
      if (incident === "forced_succession") {
        const snap = prior.get(ev.heyaId ?? "");
        successions.push(
          `y${world.year} ${snap?.name ?? ev.heyaId}: forced masterAge=${snap?.masterAge ?? "?"} roster=${snap?.roster ?? "?"}`
        );
      }
    }

    prior = snapHeyas(world);
  }

  console.log(`\nclosures (${totalClosures}):`);
  for (const c of closures) console.log(`  ${c}`);
  console.log(`\nforced successions (${successions.length}):`);
  for (const s of successions.slice(0, 20)) console.log(`  ${s}`);
  console.log(`\nfinal league: heyas=${world.heyas.size} oyakata=${world.oyakata?.size ?? 0}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
