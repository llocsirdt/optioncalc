#!/usr/bin/env node
'use strict';
// Realized rest-of-day move vs the move VXN (prior close) implies, by checkpoint and condition.
// implied sd of ln(close/entry) = VXN/100 * sqrt(minutesLeft / (252*390)). Ratio = RMS realized / implied sd.
const fs = require('fs');
const { loadNDX } = require('./load'); const F = require('./features');
const vxn = new Map(); let prev = null;
for (const l of fs.readFileSync('data/ndx-research/VXN_History.csv', 'utf8').split('\n').slice(1)) {
  const p = l.split(','); if (p.length < 5) continue; const [m, d, y] = p[0].split('/'); vxn.set(`${y}-${m}-${d}`, +p[4]);
}
const vxDates = [...vxn.keys()].sort(); const prevVxn = (d) => { let lo = 0, hi = vxDates.length - 1, r = null; while (lo <= hi) { const mid = (lo + hi) >> 1; if (vxDates[mid] < d) { r = vxDates[mid]; lo = mid + 1; } else hi = mid - 1; } return r && vxn.get(r); };
const days = loadNDX(); const all = days.map(F.dayFeatures).filter(Boolean);
const tbl = F.buildTables(all, days); const by = new Map(days.map((d) => [d.d, d]));
for (const x of all) { x.r1130 = F.rung(by.get(x.d), x, tbl, 685); x.r1200 = F.rung(by.get(x.d), x, tbl, 715); }
const keyOf = { '09:31 open': (f) => f.zp, '09:46 c1': (f) => f.cell, '10:01 c2': (f) => f.seq, '10:31 hour': (f) => f.hcell, '11:30 ladder': (f) => f.r1130 && `${f.lean > 0 ? 'G' : 'R'}:${f.r1130}`, '12:00 ladder': (f) => f.r1200 && `${f.lean > 0 ? 'G' : 'R'}:${f.r1200}` };
console.log('| checkpoint | condition | period | n | realized / VXN-implied (RMS) | median abs move % | share inside +-0.5 implied sd |\n|---|---|---|---|---|---|---|');
for (const cp of F.CHECKPOINTS) {
  const left = 960 - cp.m;
  for (const per of [['all', () => true], ['<2023', (d) => d < '2023'], ['>=2023', (d) => d >= '2023']]) {
    const g = new Map();
    for (const x of all) { if (!per[1](x.d)) continue; const v = prevVxn(x.d); if (!v) continue; const sd = v / 100 * Math.sqrt(left / (252 * 390)); const r = Math.log(x.close / cp.price(x));
      for (const k of ['ALL', keyOf[cp.id](x)]) { if (k == null) continue; if (!g.has(k)) g.set(k, []); g.get(k).push({ r, sd }); } }
    for (const [k, v] of [...g].sort()) { if (v.length < 40 || (per[0] !== 'all' && k !== 'ALL')) continue;
      const rms = Math.sqrt(v.reduce((a, x) => a + (x.r / x.sd) ** 2, 0) / v.length);
      const med = F.q(v.map((x) => Math.abs(x.r) * 100), 0.5), inside = v.filter((x) => Math.abs(x.r) < 0.5 * x.sd).length / v.length;
      console.log(`| ${cp.id} | ${k} | ${per[0]} | ${v.length} | ${rms.toFixed(2)} | ${med.toFixed(3)} | ${(100 * inside).toFixed(1)} |`); }
  }
}
