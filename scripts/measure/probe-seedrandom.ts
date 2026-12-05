import seedrandom from "seedrandom";
const t0 = performance.now();
const N = 200000;
for (let i = 0; i < N; i++) seedrandom(`probe_seed_${i % 200}`);
console.log(`seedrandom construction: ${((performance.now() - t0) / N * 1000).toFixed(2)}µs per instance`);
const t1 = performance.now();
for (let i = 0; i < N; i++) { const r = seedrandom(`probe_seed_${i % 200}`); r(); }
console.log(`construct+first-call: ${((performance.now() - t1) / N * 1000).toFixed(2)}µs per instance`);
