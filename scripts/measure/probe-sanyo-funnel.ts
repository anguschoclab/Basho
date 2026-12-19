/**
 * probe-sanyo-funnel.ts — measure why the sanyo advisory path "appears
 * unused" (heya-economy-structural-analysis item 507): masters exit at 65
 * median, yet the 5-year sanyo grace rarely fires.
 *
 * The eligibility rule is: age >= 65 AND elderStatus !== jun_toshiyori.
 * Three candidate explanations, not mutually exclusive:
 *   (a) FORCED-EARLY dominance — most master exits are board-mandated or
 *       insolvency-driven at ages <65, so the age gate never engages
 *       (closure autopsy: 13/13 closures forced-early),
 *   (b) jun prevalence — most masters are jun_toshiyori at retirement, so
 *       the stock gate excludes them,
 *   (c) machinery breakage — full-toshiyori 65+ exits happen but produce
 *       no sanyo entries (the unit pins in sanyoAdvisory.test.ts say the
 *       machinery is correct in isolation, so this would mean wiring).
 *
 * Detection: year-over-year oyakata-registry diffing. A master id flipping
 * to elderStatus "sanyo" = advisory entry; an id vanishing = removal,
 * classified by its last-seen age band and elder status; a retirementYear
 * stamp appearing = advisory expiry.
 *
 * Run: bun scripts/measure/probe-sanyo-funnel.ts [years] [seed]
 */
import { setupSimWorld } from "../lib/simSetup";
import { runAutoSim } from "@/engine/simulation/AutoSimService";

interface OyaSnap {
  age: number;
  elderStatus: string;
  retirementYear?: number;
  isEmeritus?: boolean;
}

function snap(world: { oyakata?: Map<string, unknown> }): Map<string, OyaSnap> {
  const m = new Map<string, OyaSnap>();
  for (const [id, o] of world.oyakata ?? []) {
    const rec = o as OyaSnap;
    m.set(id, {
      age: rec.age,
      elderStatus: rec.elderStatus ?? "(undefined)",
      retirementYear: rec.retirementYear,
      isEmeritus: rec.isEmeritus,
    });
  }
  return m;
}

async function main() {
  const years = Number(process.argv[2] ?? 10);
  const seed = process.argv[3] ?? "sim-25yr-diagnostic-v2";
  let world = await setupSimWorld(seed);

  console.log(`\n═══ SANYO FUNNEL PROBE (${years} years, seed ${seed}) ═══`);
  console.log(`year  masters  sanyoLive  sanyoNew  removals65+full  removals65+jun  removals<65  expiries`);

  let prev = snap(world);

  const totals = {
    sanyoNew: 0,
    removals65plusFull: 0,
    removals65plusJun: 0,
    removalsUnder65: 0,
    expiries: 0,
  };
  const removals65plusFullDetail: string[] = [];

  for (let y = 0; y < years; y++) {
    const result = runAutoSim(world, {
      duration: { type: "years", count: 1 },
      stopConditions: [],
      verbosity: "minimal",
      delegationPolicy: "balanced",
      observerMode: true,
    });
    world = result.finalWorld;

    const now = snap(world);
    let sanyoNew = 0;
    let removals65plusFull = 0;
    let removals65plusJun = 0;
    let removalsUnder65 = 0;
    let expiries = 0;

    // New sanyo entries: an id now sanyo that was not sanyo before.
    for (const [id, o] of now) {
      const before = prev.get(id);
      if (o.elderStatus === "sanyo" && before && before.elderStatus !== "sanyo") {
        sanyoNew++;
      }
      // Expiry: retirementYear newly stamped on a sanyo.
      if (
        o.elderStatus === "sanyo" &&
        o.retirementYear !== undefined &&
        before &&
        before.retirementYear === undefined
      ) {
        expiries++;
      }
    }

    // Removals: ids present before, absent now.
    for (const [id, before] of prev) {
      if (now.has(id)) continue;
      if (before.elderStatus === "sanyo") continue; // sanyo removal is not a master exit
      if (before.age >= 65) {
        if (before.elderStatus === "jun_toshiyori") {
          removals65plusJun++;
        } else {
          removals65plusFull++;
          removals65plusFullDetail.push(
            `${id} age=${before.age} status=${before.elderStatus}`
          );
        }
      } else {
        removalsUnder65++;
      }
    }

    // Live population stats.
    let masters = 0;
    let sanyoLive = 0;
    const statusCount = new Map<string, number>();
    for (const [, o] of now) {
      if (o.elderStatus === "sanyo") {
        sanyoLive++;
      } else {
        masters++;
        statusCount.set(o.elderStatus, (statusCount.get(o.elderStatus) ?? 0) + 1);
      }
    }

    totals.sanyoNew += sanyoNew;
    totals.removals65plusFull += removals65plusFull;
    totals.removals65plusJun += removals65plusJun;
    totals.removalsUnder65 += removalsUnder65;
    totals.expiries += expiries;

    console.log(
      `${world.year}  ${String(masters).padEnd(9)}${String(sanyoLive).padEnd(10)}${String(sanyoNew).padEnd(10)}${String(removals65plusFull).padEnd(17)}${String(removals65plusJun).padEnd(16)}${String(removalsUnder65).padEnd(13)}${expiries}`
    );

    prev = now;
  }

  console.log(`\n── ${years}yr totals ──`);
  console.log(`sanyo entries:            ${totals.sanyoNew}`);
  console.log(`removals age65+ full:     ${totals.removals65plusFull}  <- sanyo-eligible exits that produced NO advisory entry`);
  console.log(`removals age65+ jun:      ${totals.removals65plusJun}  (correctly excluded — borrowed stock)`);
  console.log(`removals under-65:        ${totals.removalsUnder65}  (forced-early / pre-window exits — never eligible)`);
  console.log(`advisory expiries:        ${totals.expiries}`);
  if (removals65plusFullDetail.length > 0) {
    console.log(`\neligible-but-vanished detail (first 10):`);
    for (const d of removals65plusFullDetail.slice(0, 10)) console.log(`  ${d}`);
  }
  const elder = totals.sanyoNew + totals.removals65plusFull + totals.removals65plusJun;
  if (elder > 0) {
    console.log(
      `\nfunnel ratio: sanyo entries / all 65+ exits = ${totals.sanyoNew}/${elder} = ${((100 * totals.sanyoNew) / elder).toFixed(0)}%`
    );
  }
}

await main();
