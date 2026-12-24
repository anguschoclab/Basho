import { generateInitialWorld } from "@/engine/generation/WorldFactory";
import { advanceOneDay } from "@/engine/tick/tickDaily";
import { resolveBout } from "@/engine/bout/boutResolver";
import { generateBoutNarrative } from "@/engine/bout/boutNarrative";
import { wrapReadLogger, type ReadSet } from "../../tests/helpers/boutNarrative/readSetProbe";
import type { BashoState } from "@/engine/types/basho";
import type { BoutContext } from "@/engine/bout/boutPhysics";

let world = generateInitialWorld("readset-probe");
for (let i = 0; i < 60 && world.cyclePhase !== "active_basho"; i++) world = advanceOneDay(world);
const basho = world.competition.basho as BashoState;
const roster = [...world.rikishi.values()].filter((r) => !r.isRetired);
const east = roster[0], west = roster[1];
const bout = { id: "pb-1", rikishiEastId: east.id, rikishiWestId: west.id, day: 5, division: east.division } as BoutContext;
const { result } = resolveBout(bout, east, west, basho, undefined, world);

const reads: ReadSet = new Map();
const pEast = wrapReadLogger(east, "east", reads);
const pWest = wrapReadLogger(west, "west", reads);
const pWorld = wrapReadLogger(world, "world", reads);
const r2 = { ...result, pbpLines: undefined };
generateBoutNarrative(r2, pEast, pWest, basho.bashoName, 5, "pb-1-pbp", pWorld);

// Which h2h keys does east read beyond the opponent's?
const h2hKeys = [...reads.keys()].filter((k) => /^east\.h2h\.RK-/.test(k)).map((k) => k.split(".")[2]);
const uniqueH2h = [...new Set(h2hKeys)];
console.log(`east.h2h keys read: ${uniqueH2h.length} — opponent is ${west.id}`);
console.log(`  opponent key read: ${uniqueH2h.includes(west.id)}; non-opponent keys: ${uniqueH2h.filter((k) => k !== west.id).length}`);

// boutMetrics keys per single bout
const bmKeys = [...new Set([...reads.keys()].filter((k) => /boutMetrics\.RK-/.test(k)).map((k) => k.split(".")[3]))];
console.log(`boutMetrics keys read in ONE bout: ${bmKeys.length}; participants: east=${east.id} west=${west.id}`);
console.log(`  non-participant metric keys: ${bmKeys.filter((k) => k !== east.id && k !== west.id).length}`);

// culture keys
const cultureKeys = [...new Set([...reads.keys()].filter((k) => /culture\.heyas\.HY-/.test(k)).map((k) => k.split(".")[3]))];
console.log(`culture.heyas keys: ${cultureKeys.length} (east heya ${east.heyaId}, west heya ${west.heyaId})`);

// world.rikishi map reads?
const rikishiMapReads = [...reads.keys()].filter((k) => /^world\.rikishi/.test(k));
console.log(`world.rikishi reads: ${rikishiMapReads.length ? rikishiMapReads.slice(0, 5).join(", ") : "none"}`);

// standings container reads
const standingsReads = [...reads.keys()].filter((k) => /standings/.test(k));
console.log(`standings reads: ${standingsReads.join(", ") || "none"}`);

// events log — which entries matched vs scanned (sample of data keys beyond status)
const logDataKeys = [...new Set([...reads.keys()].filter((k) => /events\.log\.\d+\.data\./.test(k)).map((k) => k.replace(/events\.log\.\d+\.data\./, "data.").replace(/\.\d+\./g, ".N.")))];
console.log(`events.log data fields read: ${logDataKeys.slice(0, 12).join(", ")}`);
