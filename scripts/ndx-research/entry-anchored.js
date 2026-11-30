#!/usr/bin/env node
'use strict';
// Per condition: P(close > ENTRY price) and median close-vs-entry, train (<2023) vs test (>=2023), NDX and NQ->NDX.
// The question each table row must answer for a debit spread bought at the checkpoint price: which way from HERE.
const { loadNDX, loadNQ } = require('./load'); const F = require('./features');
const SPLIT = '2023-01-01';
const days = loadNDX(); const all = days.map(F.dayFeatures).filter(Boolean);
const tr = all.filter((f) => f.d < SPLIT), te = all.filter((f) => f.d >= SPLIT);
const tbl = F.buildTables(tr, days); const byD = new Map(days.map((d) => [d.d, d]));
for (const x of all) { x.r1130 = F.rung(byD.get(x.d), x, tbl, 685); x.r1200 = F.rung(byD.get(x.d), x, tbl, 715); }
const keyOf = { '09:46 c1': (f) => f.cell, '10:01 c2': (f) => f.seq, '10:31 hour': (f) => f.hcell, '11:30 ladder': (f) => f.r1130 && `${f.lean > 0 ? 'G' : 'R'}:${f.r1130}`, '12:00 ladder': (f) => f.r1200 && `${f.lean > 0 ? 'G' : 'R'}:${f.r1200}` };
const stat = (xs, cp) => { const v = xs.map((x) => (x.close / cp.price(x) - 1) * 100).sort((a, b) => a - b); return { n: v.length, up: v.filter((a) => a > 0).length / (v.length || 1), med: v[Math.floor(v.length / 2)] }; };
console.log('| checkpoint | condition | train n | train P(up from entry) | train median | test n | test P(up from entry) | test median |\n|---|---|---|---|---|---|---|---|');
for (const cp of F.CHECKPOINTS.slice(1)) {
  const k = keyOf[cp.id]; const ks = [...new Set(all.map(k).filter(Boolean))].sort();
  for (const c of ks) { const a = stat(tr.filter((f) => k(f) === c), cp), b = stat(te.filter((f) => k(f) === c), cp); if (a.n < 20) continue;
    const p = (x) => (x * 100).toFixed(1), m = (x) => (x == null ? '-' : (x >= 0 ? '+' : '') + x.toFixed(3));
    console.log(`| ${cp.id} | ${c} | ${a.n} | ${p(a.up)} | ${m(a.med)} | ${b.n} | ${p(b.up)} | ${m(b.med)} |`); }
}
const base = (xs) => (100 * xs.filter((x) => x.close > x.hour).length / xs.length).toFixed(1);
console.log(`\nunconditional P(up from 10:30): train ${base(tr)}  test ${base(te)}`);
