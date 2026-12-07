#!/usr/bin/env node
'use strict';
// Day type -> structure (2026-12-06). Uses only CENTRED spreads, whose price (~0.5 W a side) does not depend on the
// volatility model, so this test is free of the VXN-proxy problem.
//
// At each checkpoint buy one bull call spread centred on the price (real-chain side prices). Then either
//   HOLD   leave it uncovered to the close, or
//   TENT   rest a cover one width higher: when price trades up to entry + W, buy the bear put spread centred there.
//          Total cost ~1.0 W, floor ~0, pays up to +1 W if the close lands between the two spreads.
// The walk-forward day-type scores (daytype-rules.js: cells mined on earlier years only) then decide which to use:
//   trend score = how much more likely than usual a 1+ sigma move from here is;  chop score likewise for a quiet close.
// Run AFTER daytype-rules.js.   node scripts/ndx-research/daytype-structure.js [--w 20]
const fs = require('fs'), path = require('path');
const { loadNDX } = require('./load');
const DT = require('./daytype-features');
const { pay } = require('./sim');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const WPTS = +arg('w', 20), WF = WPTS / 26000, DOLLARS = WPTS * 100;
const AN = path.join(__dirname, '..', '..', 'data', 'analysis', 'ndx-research');
const scores = JSON.parse(fs.readFileSync(path.join(AN, 'daytype-rules-ndx-scores.json'), 'utf8'));
const days = loadNDX(), dayBy = new Map(days.map((d) => [d.d, d]));
const rows = DT.buildRows(days).filter((r) => r.year >= 2020);
const CPS = ['09:46', '10:01', '10:31', '11:30', '12:00', '13:00'];
const fBull = (m) => (m < 720 ? 0.53 : 0.515), fBear = (m) => 1 - fBull(m);
const trades = [];
for (const r of rows) for (const id of CPS) {
  const c = r.cp[id]; if (!c) continue; const day = dayBy.get(r.d), E = c.P, W = E * WF;
  const hold = pay(1, E, W, r.settle) - fBull(c.m) * W;
  let cov = null; for (const b of day.bars) { if (b.m < c.m) continue; if (b.h >= E + W) { cov = b.m; break; } }
  const tent = hold + (cov != null ? pay(-1, E + W, W, r.settle) - fBear(cov) * W : 0);
  const sc = (t) => { const v = scores[id][t][r.d]; return v == null ? null : v; };
  trades.push({ d: r.d, year: r.year, id, hold: hold / W * DOLLARS, tent: tent / W * DOLLARS, covered: cov != null, inside: cov != null && Math.abs(r.settle - (E + W / 2)) < W, trend: sc('trend'), chop: sc('chop'), up: sc('up') });
}
const money = (x) => (x == null || Number.isNaN(x) ? '—' : (x < 0 ? '-$' : '$') + Math.abs(Math.round(x)).toLocaleString('en-US'));
const pct = (x) => (Number.isNaN(x) ? '—' : (100 * x).toFixed(0) + '%');
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const L = [];
L.push(`# Day type -> hold or tent (${WPTS}-wide centred spreads)`, '', `Generated ${new Date().toISOString().slice(0, 10)}. Walk-forward 2020-2026, ${new Set(trades.map((t) => t.d)).size} days, entries at ${CPS.join(', ')} (always a bull call spread centred on the price). $ per one spread at today's index level (1 W = ${money(DOLLARS)}).`, '');
const grp = (name, f) => { const o = trades.filter(f); return `| ${name} | ${o.length} | ${money(mean(o.map((x) => x.hold)))} | ${pct(mean(o.map((x) => +(x.hold > 0))))} | ${pct(mean(o.map((x) => +x.covered)))} | ${money(mean(o.map((x) => x.tent)))} | ${pct(mean(o.filter((x) => x.covered).map((x) => +x.inside)))} | ${money(mean(o.map((x) => x.tent - x.hold)))} |`; };
const HEAD = ['| group | trades | HOLD $ / trade | HOLD win % | cover filled | TENT $ / trade | covered tents that settled inside | TENT minus HOLD |', '|---|---|---|---|---|---|---|---|'];
L.push('## 1. By trend score at entry', '', ...HEAD, grp('all', () => true), grp('trend score <= -10 (quiet)', (x) => x.trend != null && x.trend <= -0.10), grp('-10 .. +5', (x) => x.trend != null && x.trend > -0.10 && x.trend < 0.05), grp('+5 .. +15', (x) => x.trend != null && x.trend >= 0.05 && x.trend < 0.15), grp('>= +15 (trend)', (x) => x.trend != null && x.trend >= 0.15), '');
L.push('## 2. By chop score at entry', '', ...HEAD, grp('chop score <= -10', (x) => x.chop != null && x.chop <= -0.10), grp('-10 .. +5', (x) => x.chop != null && x.chop > -0.10 && x.chop < 0.05), grp('>= +5', (x) => x.chop != null && x.chop >= 0.05 && x.chop < 0.10), grp('>= +10 (chop)', (x) => x.chop != null && x.chop >= 0.10), '');
L.push('## 3. By direction score at entry (bull entries only)', '', ...HEAD, grp('bear score <= -10', (x) => x.up != null && x.up <= -0.10), grp('-10 .. +10', (x) => x.up != null && x.up > -0.10 && x.up < 0.10), grp('bull score >= +10', (x) => x.up != null && x.up >= 0.10), '');
L.push('## 4. Per checkpoint: quiet (trend score <= -10) vs trend (>= +10)', '', '| checkpoint | group | trades | HOLD $ | TENT $ | cover filled | settled inside |', '|---|---|---|---|---|---|---|');
for (const id of CPS) for (const [n, f] of [['quiet', (x) => x.trend != null && x.trend <= -0.10], ['trend', (x) => x.trend != null && x.trend >= 0.10]]) { const o = trades.filter((x) => x.id === id).filter(f); L.push(`| ${id} | ${n} | ${o.length} | ${money(mean(o.map((x) => x.hold)))} | ${money(mean(o.map((x) => x.tent)))} | ${pct(mean(o.map((x) => +x.covered)))} | ${pct(mean(o.filter((x) => x.covered).map((x) => +x.inside)))} |`); }
L.push('');
// books
const YEARS = [2020, 2021, 2022, 2023, 2024, 2025, 2026];
const book = (name, pick) => { const byD = new Map(); let n = 0; for (const t of trades) { const v = pick(t); if (v == null) continue; n++; byD.set(t.d, (byD.get(t.d) || 0) + v); }
  const all = [...new Set(trades.map((t) => t.d))].sort(); let eq = 0, pk = 0, dd = 0; const yr = {}; for (const d of all) { const v = byD.get(d) || 0; eq += v; pk = Math.max(pk, eq); dd = Math.min(dd, eq - pk); yr[d.slice(0, 4)] = (yr[d.slice(0, 4)] || 0) + v; }
  return `| ${name} | ${n} | ${money(eq / Math.max(1, n))} | ${money(eq / all.length)} | ${money(eq)} | ${money(dd)} | ${YEARS.map((Y) => money(yr[Y])).join(' | ')} |`; };
L.push('## 5. Books (all six entries a day)', '', `| book | trades | $ / trade | $ / day | total | max drawdown | ${YEARS.join(' | ')} |`, `|---|---|---|---|---|---|${YEARS.map(() => '---').join('|')}|`,
  book('HOLD every entry', (t) => t.hold),
  book('TENT every entry', (t) => t.tent),
  book('TENT when quiet (trend <= -10), else HOLD', (t) => (t.trend != null && t.trend <= -0.10 ? t.tent : t.hold)),
  book('HOLD when trend (>= +10), else TENT', (t) => (t.trend != null && t.trend >= 0.10 ? t.hold : t.tent)),
  book('bull score >= +10 only, HOLD', (t) => (t.up != null && t.up >= 0.10 ? t.hold : null)),
  book('bull score >= +10 only, TENT', (t) => (t.up != null && t.up >= 0.10 ? t.tent : null)),
  book('skip bear score <= -10, HOLD', (t) => (t.up != null && t.up <= -0.10 ? null : t.hold)),
  book('skip bear score <= -10, TENT when quiet else HOLD', (t) => (t.up != null && t.up <= -0.10 ? null : (t.trend != null && t.trend <= -0.10 ? t.tent : t.hold))), '');
fs.writeFileSync(path.join(AN, `daytype-structure-w${WPTS}.md`), L.join('\n'));
console.log(L.join('\n'));
