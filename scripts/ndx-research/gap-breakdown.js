#!/usr/bin/env node
'use strict';
// Breakdown of the "toward the median" call by (a) whether reaching the median needs a REVERSAL of the move from the
// open or a CONTINUATION, and (b) how far the median is from the entry (% of price). Train < split <= test, NDX.
const { loadNDX, loadNQ } = require('./load'); const F = require('./features');
const SPLIT = '2023-01-01', src = process.argv[2] === 'nq' ? 'nq' : 'ndx';
const days = loadNDX(); const all = days.map(F.dayFeatures).filter(Boolean);
const tr = all.filter((f) => f.d < SPLIT); const tbl = F.buildTables(tr, days);
let te = all.filter((f) => f.d >= SPLIT);
const byD = new Map(days.map((d) => [d.d, d]));
for (const x of te) { x.r1130 = F.rung(byD.get(x.d), x, tbl, 685); x.r1200 = F.rung(byD.get(x.d), x, tbl, 715); }
const B = [[0, 0.1], [0.1, 0.2], [0.2, 0.35], [0.35, 0.6], [0.6, 99]];
console.log('| checkpoint | needs | gap to median | n | win % (close beyond entry toward median) | reach median % | median close move toward, % |\n|---|---|---|---|---|---|---|');
for (const cp of F.CHECKPOINTS.slice(1)) for (const kind of ['continuation', 'reversal']) for (const [lo, hi] of B) {
  const xs = [];
  for (const x of te) {
    const row = cp.row(tbl, x); if (!row || row.n < 15) continue;
    const E = cp.price(x), T = x.o * (1 + row.p50 / 100), dir = Math.sign(T - E) || 1, mv = Math.sign(E - x.o) || 1;
    const g = Math.abs(T - E) / E * 100; if (g < lo || g >= hi) continue;
    if ((dir === mv) !== (kind === 'continuation')) continue;
    xs.push({ win: dir * (x.close - E) > 0, reach: dir * (x.close - T) >= 0, mv: dir * (x.close - E) / E * 100 });
  }
  if (xs.length < 10) continue;
  const m = xs.map((v) => v.mv).sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  console.log(`| ${cp.id} | ${kind} | ${lo}-${hi === 99 ? '' : hi}% | ${xs.length} | ${(100 * xs.filter((v) => v.win).length / xs.length).toFixed(1)} | ${(100 * xs.filter((v) => v.reach).length / xs.length).toFixed(1)} | ${m >= 0 ? '+' : ''}${m.toFixed(3)} |`);
}
