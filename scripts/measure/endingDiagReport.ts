/**
 * endingDiagReport.ts — shared D13 extended-instrumentation reporter for the
 * bout-ending probes (probe-bout-endings.ts, probe-bout-endings-invivo.ts).
 *
 * Prints the geometry-aware measurement sections and evaluates the counter
 * closure invariants. Measurement-only counterpart to the production
 * instrumentation in src/engine/bout/boutEndingDiag.ts consumers.
 *
 * Closure invariants (structural — a failure means instrumentation is
 * miscounted, not that physics is wrong):
 *   crisis_entered == crisis_entered_spatial + crisis_entered_teleport
 *   crisis_entered == crisis_from_belt + crisis_from_push
 *   terminal types (forced + suddendeath + escape + reversal) == crisis entries
 *     (multi-tick note: a crisis interrupted by bout timeout is the only
 *     legitimate leak — flagged informational, not failure, at small counts)
 *   crisis length buckets sum == terminal type sum
 */

export interface EndingDiagReportResult {
  closureFailures: string[];
}

const pct = (v: number, of: number) => (of > 0 ? ((v / of) * 100).toFixed(1) : "0.0");

function line(label: string, buckets: Array<[string, number]>, total?: number) {
  const parts = buckets.map(([k, v]) => `${k} ${v}${total ? ` (${pct(v, total)}%)` : ""}`);
  console.log(`    ${label.padEnd(18)} ${parts.join("  ")}`);
}

export function reportEndingDiagD13(d: Record<string, number>, boutCount: number): EndingDiagReportResult {
  const g = (k: string) => d[k] ?? 0;
  const failures: string[] = [];

  const entered = g("crisis_entered");
  const spatial = g("crisis_entered_spatial");
  const teleport = g("crisis_entered_teleport");
  const forced = g("crisis_terminal_forced");
  const sudden = g("crisis_terminal_suddendeath");
  const escapeT = g("crisis_terminal_escape");
  const reversalT = g("crisis_terminal_reversal");

  console.log(`\n═══ D13 CRISIS GEOMETRY ═══`);
  line("entry reason", [
    ["spatial", spatial],
    ["teleport", teleport],
  ], entered);
  line("entry position", [
    ["center", g("crisis_entrypos_center")],
    ["mid", g("crisis_entrypos_mid")],
    ["nearedge", g("crisis_entrypos_nearedge")],
    ["atedge", g("crisis_entrypos_atedge")],
  ], entered);
  line("initial toe", [
    ["zero", g("crisis_inittoe_zero")],
    ["low", g("crisis_inittoe_low")],
    ["mid", g("crisis_inittoe_mid")],
    ["high", g("crisis_inittoe_high")],
  ], entered);
  line("pressure scale", [
    ["low", g("crisis_pressure_low")],
    ["mid", g("crisis_pressure_mid")],
    ["high", g("crisis_pressure_high")],
    ["vhigh", g("crisis_pressure_vhigh")],
  ], entered);
  const marginTotal = g("crisis_margin_bigneg") + g("crisis_margin_neg") + g("crisis_margin_close") + g("crisis_margin_pos");
  line("escape margin", [
    ["bigneg", g("crisis_margin_bigneg")],
    ["neg", g("crisis_margin_neg")],
    ["close", g("crisis_margin_close")],
    ["pos", g("crisis_margin_pos")],
  ], marginTotal);
  line("escape power", [
    ["low", g("crisis_escapepower_low")],
    ["mid", g("crisis_escapepower_mid")],
    ["high", g("crisis_escapepower_high")],
    ["vhigh", g("crisis_escapepower_vhigh")],
  ], marginTotal);
  const terminals = forced + sudden + escapeT + reversalT;
  line("terminal type", [
    ["forced", forced],
    ["suddendeath", sudden],
    ["escape", escapeT],
    ["reversal", reversalT],
  ], terminals);
  line("crisis length", [
    ["1tick", g("crisis_len_1")],
    ["2tick", g("crisis_len_2")],
    ["3plus", g("crisis_len_3plus")],
  ], terminals);

  // Closure assertions
  if (entered !== spatial + teleport) {
    failures.push(`entry-reason closure: entered ${entered} != spatial ${spatial} + teleport ${teleport}`);
  }
  if (entered !== g("crisis_from_belt") + g("crisis_from_push")) {
    failures.push(`entry-family closure: entered ${entered} != belt ${g("crisis_from_belt")} + push ${g("crisis_from_push")}`);
  }
  const lenSum = g("crisis_len_1") + g("crisis_len_2") + g("crisis_len_3plus");
  if (lenSum !== terminals) {
    failures.push(`length closure: len buckets ${lenSum} != terminals ${terminals}`);
  }
  const leak = entered - terminals;
  if (leak !== 0) {
    // Multi-tick futures can leak via bout timeout mid-crisis — informational.
    console.log(`    (terminal/entry leak: ${leak} — nonzero only legitimately via mid-crisis timeout)`);
  }

  console.log(`\n═══ D13 RACE GEOMETRY ═══`);
  const beltFalls = g("belt_fall");
  line("belt fall pos", [
    ["center", g("beltfall_pos_center")],
    ["mid", g("beltfall_pos_mid")],
    ["nearedge", g("beltfall_pos_nearedge")],
    ["atedge", g("beltfall_pos_atedge")],
  ], beltFalls);
  const pushFalls = g("push_fall");
  line("push fall pos", [
    ["center", g("pushfall_pos_center")],
    ["mid", g("pushfall_pos_mid")],
    ["nearedge", g("pushfall_pos_nearedge")],
    ["atedge", g("pushfall_pos_atedge")],
  ], pushFalls);
  console.log(`    same-tick fall+boundary: belt ${g("sametick_fall_boundary")}  push ${g("sametick_fall_boundary_push")}`);
  line("push fall engage", [
    ["square", g("pushfall_square")],
    ["glancing", g("pushfall_glancing")],
  ], pushFalls);
  const pushExits = g("pushexitentry_square") + g("pushexitentry_glancing");
  line("push exit engage", [
    ["square", g("pushexitentry_square")],
    ["glancing", g("pushexitentry_glancing")],
  ], pushExits);
  line("clinch conversion", [
    ["center", g("clinch_center")],
    ["at_edge", g("clinch_at_edge")],
  ]);
  line("beltfall fatigue", [
    ["fresh", g("beltfall_fatigue_fresh")],
    ["mid", g("beltfall_fatigue_mid")],
    ["tired", g("beltfall_fatigue_tired")],
  ], beltFalls);
  line("beltfall duration", [
    ["short", g("beltfall_dur_short")],
    ["med", g("beltfall_dur_med")],
    ["long", g("beltfall_dur_long")],
  ], beltFalls);

  console.log(`\n═══ D13 ATTEMPT GEOMETRY ═══`);
  const foAtrope = g("attempt_forceout_atrope");
  const foPrerope = g("attempt_forceout_prerope");
  line("forceout attempts", [
    ["atrope", foAtrope],
    ["prerope", foPrerope],
  ], foAtrope + foPrerope);

  console.log(`\n═══ D13 GEOMETRY-AWARE EDGE INVOLVEMENT ═══`);
  // Physical rope involvement, independent of kimarite labels:
  //   endings at rope  = crisis terminal exits + falls at edge + forceout
  //                      attempts resolved at the rope
  //   involvement      = endings at rope + escapes (rope contact, ended elsewhere)
  const fallsAtEdge = g("beltfall_pos_atedge") + g("pushfall_pos_atedge");
  const endingsAtRope = forced + sudden + fallsAtEdge + foAtrope;
  const involvement = endingsAtRope + escapeT;
  console.log(`    endings at rope: ${endingsAtRope} (${pct(endingsAtRope, boutCount)}% of bouts)`);
  console.log(`      crisis exits ${forced + sudden}  falls-at-edge ${fallsAtEdge}  forceout-attempts-at-rope ${foAtrope}`);
  console.log(`    edge involvement incl. escapes: ${involvement} (${pct(involvement, boutCount)}% of bouts)`);
  // Plan-operational acceptance metric: physical rope crossings PLUS endings
  // where the loser was within near-edge distance (|foot| > 2.55) at the
  // decisive moment — per the validated plan, yorikiri/oshidashi attempts can
  // correctly end bouts before literal crossing inside that band.
  const foNearedge = g("attempt_forceout_nearedge");
  // Edge-adjacent falls: decisive falls landing in the near-edge band
  // (|x| in [2.55, 3.8)) — per the validated plan text these are rope-region
  // action (rope-edge throws/collapses are core edge drama in real sumo).
  const nearedgeFalls = g("beltfall_pos_nearedge") + g("pushfall_pos_nearedge");
  const planMetricEndings = forced + sudden + fallsAtEdge + nearedgeFalls + foNearedge;
  console.log(`    plan-operational endings-in-rope-region: ${planMetricEndings} (${pct(planMetricEndings, boutCount)}% of bouts)`);
  console.log(`      crisis exits ${forced + sudden}  falls-at-edge ${fallsAtEdge}  falls-near-edge ${nearedgeFalls}  forceout-attempts-near-edge ${foNearedge}`);
  console.log(`    reference: real-world force-out-family anchor ~54%; legacy belt_exit channel ${pct(g("belt_exit"), boutCount)}%`);

  if (failures.length > 0) {
    console.log(`\n  [closure FAIL]`);
    for (const f of failures) console.log(`    ✗ ${f}`);
  } else {
    console.log(`\n  closure: all counter invariants hold`);
  }
  return { closureFailures: failures };
}
