#!/usr/bin/env node
'use strict';
// Sweep the checkpoint debit-spread design (sim.js) on the TEST period, tables from the TRAIN period.
// Usage: node scripts/ndx-research/sweep.js [--signal ndx|nq] [--f 0.52] [--fc 0.5] [--split 2023-01-01]
const fs = require('fs'), path = require('path');
const { loadNDX, loadNQ } = require('./load'); const F = require('./features'); const S = require('./sim');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SPLIT = arg('--split', '2023-01-01'), SIGNAL = arg('--signal', 'ndx'), FOPEN = +arg('--f', '0.52'), FC = +arg('--fc', '0.5');
const SKEW = process.argv.includes('--skew');   // real-chain side prices: bull 0.53 / bear 0.47 before noon, 0.515 / 0.485 after
const ndxDays = loadNDX(); S.annotateBB(ndxDays);
const ndxF = ndxDays.map(F.dayFeatures).filter(Boolean);
const trF = ndxF.filter((f) => f.d < SPLIT);
const tbl = F.buildTables(trF, ndxDays);
const rules = S.makeRules(tbl, trF);
const ndxBy = new Map(ndxDays.map((d) => [d.d, d]));
let sigDays = ndxDays;
if (SIGNAL === 'nq') { sigDays = loadNQ(); S.annotateBB(sigDays); }
const sigBy = new Map(sigDays.map((d) => [d.d, d]));
// test days: features from the SIGNAL series (cells/rungs from its candles, rungs on TRAIN levels); entry prices
// and settle from NDX.
const SAME = process.argv.includes('--sameDays');   // NDX signal restricted to the days the NQ set has (like-for-like)
const nqSet = SAME ? new Set(loadNQ().map((d) => d.d)) : null;
const tests = [];
for (const d of sigDays) {
  if (d.d < SPLIT || !ndxBy.has(d.d) || (nqSet && !nqSet.has(d.d))) continue;
  const fx = F.dayFeatures(d); if (!fx) continue;
  fx.r1130 = F.rung(d, fx, tbl, 685); fx.r1200 = F.rung(d, fx, tbl, 715);
  const px = ndxBy.get(d.d); const fn = F.dayFeatures(px); if (!fn) continue;
  // entry prices on NDX at the same checkpoints
  Object.assign(fx, { o: fn.o, c1: fn.c1, c2: fn.c2, hour: fn.hour, p1130: fn.p1130, p1200: fn.p1200, close: fn.close });
  if (SIGNAL === 'nq') { fx._sigOpen = d.open; }
  tests.push({ sig: d, px, fx });
}
// for the NQ signal the "median" rule compares NQ's own target to NQ's price: rebuild rows on NQ prices
if (SIGNAL === 'nq') for (const t of tests) { const n = F.dayFeatures(t.sig); t.fxSig = { ...t.fx, o: n.o, c1: n.c1, c2: n.c2, hour: n.hour, p1130: n.p1130, p1200: n.p1200 }; }

const ALL = ['09:31 open', '09:46 c1', '10:01 c2', '10:31 hour', '11:30 ladder'];
const grid = [];
for (const rule of ['median', 'anchored', 'bull', 'bear']) for (const confirm of ['none', 'break', 'bbhalf', 'both']) for (const cover of ['none', 'width', 'target', 'both2']) for (const resting of cover === 'none' ? [false] : [false, true])
  grid.push({ cps: ALL, rule, confirm, maxWait: 6, cover, resting, W: 20 / 26000, f: FOPEN, fc: FC, ...(SKEW ? { fBull: 0.53, fBear: 0.47, fBullLate: 0.515, fBearLate: 0.485 } : {}) });

const rows = [];
for (const p of grid) {
  const dayPnl = [], dayFloor = []; let trades = 0, covered = 0, wins = 0;
  for (const t of tests) {
    let fx = t.fx;
    if (SIGNAL === 'nq' && p.rule === 'median') {   // direction from NQ's own price vs NQ target; entries on NDX
      fx = { ...t.fx }; const fs2 = t.fxSig;
      const dirOf = {}; for (const cp of F.CHECKPOINTS) dirOf[cp.id] = rules.median(cp, fs2, cp.price(fs2));
      const tr = S.simDay(t.sig, t.px, fx, { ...rules, median: (cp) => dirOf[cp.id] }, p);
      push(tr); continue;
    }
    push(S.simDay(t.sig, t.px, fx, rules, p));
    function push(tr) { let s = 0, fl = 0; for (const x of tr) { s += x.pnlW; fl += x.floorW; trades++; if (x.covered) covered++; if (x.pnlW > 0) wins++; } dayPnl.push(s); dayFloor.push(fl); }
  }
  const n = dayPnl.length, tot = dayPnl.reduce((a, b) => a + b, 0);
  let peak = 0, cum = 0, dd = 0; for (const v of dayPnl) { cum += v; peak = Math.max(peak, cum); dd = Math.min(dd, cum - peak); }
  rows.push({ p, n, trades, avg: tot / n, winDays: dayPnl.filter((v) => v > 0).length / n, worst: Math.min(...dayPnl), dd, covPct: covered / Math.max(1, trades), tradeWin: wins / Math.max(1, trades), floorPos: dayFloor.filter((v) => v >= -1e-9).length / n });
}
rows.sort((a, b) => b.avg - a.avg);
const $ = (w) => Math.round(w * 2000).toLocaleString('en-US');   // 1 W unit = $2,000 for a 20-wide, qty 1
const out = [];
out.push(`# Checkpoint debit-spread sweep — signal ${SIGNAL.toUpperCase()}, NDX pricing, ${SKEW ? 'real-chain side prices (bull 0.53 / bear 0.47 before noon, 0.515 / 0.485 after)' : `open f=${FOPEN}, cover fc=${FC}`}`);
out.push(`Test ${tests.length} days ${tests[0].px.d}..${tests.at(-1).px.d}; tables from ${trF.length} train days (< ${SPLIT}). 20-wide, qty 1 per open, 5 checkpoints (09:31, 09:46, 10:01, 10:31, 11:30). $ = per day.\n`);
out.push('| rule | confirm | cover | resting | trades/day | trade win % | covered % | avg $/day | win days % | worst day $ | max DD $ | days ending with floor >= 0 % |\n|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) out.push(`| ${r.p.rule} | ${r.p.confirm} | ${r.p.cover} | ${r.p.cover === 'none' ? '' : r.p.resting ? 'yes' : 'no'} | ${(r.trades / r.n).toFixed(1)} | ${(100 * r.tradeWin).toFixed(1)} | ${(100 * r.covPct).toFixed(0)} | ${$(r.avg)} | ${(100 * r.winDays).toFixed(1)} | ${$(r.worst)} | ${$(r.dd)} | ${(100 * r.floorPos).toFixed(1)} |`);
const txt = out.join('\n') + '\n';
const dir = path.resolve('data/analysis/ndx-research'); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, `sweep-${SIGNAL}${SAME ? '-samedays' : ''}-${SKEW ? 'skew' : `f${FOPEN}-fc${FC}`}.md`), txt);
console.log(txt);
