import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceDaysFast } from "@/engine/tick/tickDaily";
import type { WorldState } from "@/engine/types/world";

function census(w: WorldState): string {
  const parts: string[] = [];
  const count = (label: string, v: unknown) => {
    let n = -1;
    if (v instanceof Map) n = v.size;
    else if (Array.isArray(v)) n = v.length;
    else if (v && typeof v === "object") n = Object.keys(v).length;
    if (n >= 0) parts.push(`${label}=${n}`);
  };
  count("rikishi", w.rikishi);
  count("oyakata", w.oyakata);
  count("eventsLog", w.narrative.events.log);
  count("sparringPairs", w.training?.sparringPairs);
  count("trainingHeyas", w.training?.heyaStates);
  count("perceptionCache", w.recruitment?.perceptionCache);
  count("talentPool", w.recruitment?.talentPool?.candidates ?? w.recruitment?.talentPool);
  count("candPool", w.recruitment?.candidatePool?.candidates ?? w.recruitment?.candidatePool);
  count("activeChains", w.narrative?.activeChains);
  count("chainCooldowns", w.narrative?.chainCooldowns);
  count("chronicle", w.narrative?.chronicle);
  count("rivalries", (w.narrative?.rivalriesState as { pairs?: Record<string, unknown> })?.pairs);
  count(
    "heyaPairs",
    (w.narrative?.rivalriesState as { heyaRivalryPairs?: Record<string, unknown> })
      ?.heyaRivalryPairs
  );
  count("govLog", w.economy?.governanceLog);
  count("ledger", w.history?.ledger);
  count("awardLog", w.history?.awardLog);
  // oyakata memory total entries
  let mem = 0;
  for (const o of w.oyakata?.values?.() ?? []) {
    const m = (o as { memory?: unknown[] }).memory;
    if (Array.isArray(m)) mem += m.length;
  }
  parts.push(`oyaMemory=${mem}`);
  return parts.join(" ");
}

const base = generateInitialWorld("bench-seed-0001");
let w: WorldState = { ...base, runtime: { ...base.runtime, autonomousSim: true } };
for (let yr = 0; yr < 15; yr++) {
  for (let i = 0; i < 365; i++) w = advanceDaysFast(w, 1, { skipDailyMicroPhases: true });
  if ([1, 4, 9, 14].includes(yr)) console.log(`yr${yr}: ${census(w)}`);
}
