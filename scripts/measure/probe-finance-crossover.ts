/**
 * probe-finance-crossover.ts — measure the structural weekly net position of
 * synthetic stables by sekitori count x roster size. Measurement input for
 * the Commit-7 pinning test: documents what the economy currently yields so
 * the guardrail test pins truth, and the tuning envelope is chosen from data.
 *
 * NOTE: measures structural weekly flow only — tournament income (prize
 * money, kensho) is event-driven and NOT in calculateHeyaWeeklyFinances.
 */
import { calculateHeyaWeeklyFinances } from "@/engine/economy/FinanceCalculator";
import {createHeyaFixture as makeMockHeya, createWorldFixture as makeMockWorld, createRikishiFixture as mockRikishi} from "@tests/helpers/utils/factoryCore";
import { toIdMap } from "@/engine/utils/index";

const RANKS_LOWER = ["makushita", "makushita", "sandanme", "sandanme", "jonidan", "jonidan", "jonokuchi", "jonokuchi", "jonidan", "sandanme", "makushita", "jonokuchi", "jonidan", "sandanme", "makushita"];

function measure(sekitori: number, rosterSize: number): number {
  const roster = [];
  for (let i = 0; i < rosterSize; i++) {
    const isSekitori = i < sekitori;
    const rank = isSekitori ? "maegashira" : RANKS_LOWER[(i - sekitori) % RANKS_LOWER.length];
    const div = isSekitori ? "makuuchi" : rank;
    roster.push(mockRikishi(`r${i}`, { rank, division: div, heyaId: "h" } as never));
  }
  const heya = makeMockHeya("h", {
    funds: 10_000_000,
    facilities: { training: 50, recovery: 50, nutrition: 50 },
    staffIds: [],
    rikishiIds: roster.map((r) => r.id),
    koenkaiBand: "none",
  });
  const world = makeMockWorld({ heyas: new Map([["h", heya]]), rikishi: toIdMap(roster) });
  const res = calculateHeyaWeeklyFinances(heya, world);
  return res.revenue - res.expenses;
}

console.log("structural weekly net (yen/week, excl. tournament income):");
console.log("sekitori\\roster    5        10       15");
for (const s of [0, 1, 2, 3]) {
  const row = [5, 10, 15].map((size) => String(Math.round(measure(s, size))).padStart(8));
  console.log(`${s} sekitori   ${row.join(" ")}`);
}
