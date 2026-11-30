#!/usr/bin/env node
'use strict';
// NDX-research study (2026-11-30): (1) reproduce the handoff tables from raw bars, (2) the same tables on NQ vs NDX
// over the same days, (3) the EDGE MAP in the user's design — at each checkpoint take the direction from the
// current price toward the table's median close, and score a centred (cATM) debit spread held to settle at a
// fixed price fraction f of width. Tables are built on TRAIN days only and scored on TEST days (out of sample).
//
// Usage: node scripts/ndx-research/study.js [--split 2023-01-01] [--out data/analysis/ndx-research]
const fs = require('fs'), path = require('path');
const { loadNDX, loadNQ } = require('./load');
const F = require('./features');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SPLIT = arg('--split', '2023-01-01');
const OUT = path.resolve(arg('--out', 'data/analysis/ndx-research'));
fs.mkdirSync(OUT, { recursive: true });

const ndxDays = loadNDX(), nqDays = loadNQ();
const feats = (days) => days.map(F.dayFeatures).filter(Boolean);
const ndx = feats(ndxDays), nq = feats(nqDays);
const lines = [];
const P = (s = '') => { lines.push(s); console.log(s); };
const pc = (x) => (x * 100).toFixed(1), f2 = (x) => (x >= 0 ? '+' : '') + x.toFixed(2);

// ---------- 1) reproduction (all NDX days, like the handoff) ----------
const handoff = {};
for (const l of fs.readFileSync('ndx-research-handoff-v3/close-range-study/tables/close_distribution.csv', 'utf8').split('\n').slice(1)) {
  const p = l.split(','); if (p[1] === 'day_open') handoff[p[0]] = { n: +p[2], p50: +p[5], green: +p[8] };
}
const allT = F.buildTables(ndx, ndxDays);
P(`# NDX research — study and edge map (${new Date().toISOString().slice(0, 10)})`);
P(`\nNDX days with features: ${ndx.length} (${ndx[0].d}..${ndx.at(-1).d}); NQ: ${nq.length} (${nq[0].d}..${nq.at(-1).d}). Split: train < ${SPLIT} <= test.`);
P('\n## 1. Reproduction of the handoff first-candle table (all days)\n');
P('| cell | n ours / handoff | % green ours / handoff | median ours / handoff |\n|---|---|---|---|');
for (const k of ['green_above', 'green_below', 'red_above', 'red_below']) {
  const a = allT.cell[k], h = handoff[k];
  P(`| ${k} | ${a.n} / ${h.n} | ${pc(a.green)} / ${h.green} | ${f2(a.p50)} / ${f2(h.p50)} |`);
}

// ---------- 2) NQ vs NDX on the same days ----------
const both = new Set(nq.map((f) => f.d)); const ndxSame = ndx.filter((f) => both.has(f.d)); const nqSame = nq.filter((f) => new Set(ndxSame.map((x) => x.d)).has(f.d));
const tN = F.buildTables(ndxSame, ndxDays), tQ = F.buildTables(nqSame, nqDays);
P(`\n## 2. Same observations, NDX vs NQ, on the ${ndxSame.length} days both have\n`);
P('NDX = cash index candles and close; NQ = futures RTH candles and 16:00 close, NQ daily bands. % green = close above that series\' own 09:30 open.\n');
P('| read | condition | NDX n | NDX % green | NDX median | NQ n | NQ % green | NQ median |\n|---|---|---|---|---|---|---|---|');
for (const [name, key, order] of [['9:46 first candle', 'cell', ['green_above', 'green_below', 'red_above', 'red_below']], ['10:01 second candle', 'seq', ['G>G', 'G>R held', 'G>R broke', 'R>G reclaimed', 'R>G failed', 'R>R']], ['10:31 hour', 'hour', ['green_above', 'green_below', 'red_above', 'red_below']], ['12:00 ladder (lean:rung)', 'r1200', null]]) {
  const ks = order || [...new Set([...Object.keys(tN[key]), ...Object.keys(tQ[key])])].sort();
  for (const k of ks) { const a = tN[key][k], b = tQ[key][k]; if (!a && !b) continue; P(`| ${name} | ${k} | ${a ? a.n : 0} | ${a ? pc(a.green) : '-'} | ${a ? f2(a.p50) : '-'} | ${b ? b.n : 0} | ${b ? pc(b.green) : '-'} | ${b ? f2(b.p50) : '-'} |`); }
}

// ---------- 3) edge map ----------
// Direction = sign(target - price), target = open*(1 + median/100) from the TRAIN table row for this condition.
// cATM spread of width W centred on the entry price, held to settle. W is a % of price (20 / 26,000 = 0.077%,
// 40 / 26,000 = 0.154% — today's 20- and 40-wide in today's index points), so 2017 and 2026 are comparable.
// pnl per spread in units of W: clamp(dir*(close - entry)/W + 0.5, 0, 1) - f.
const WIDTHS = [{ id: '20W', pct: 20 / 26000 }, { id: '40W', pct: 40 / 26000 }];
const FRACS = [0.5, 0.52, 0.55];
function score(testF, tbl, cp, dirRule) {
  const r = { n: 0, hit: 0, reach: 0, pnl: {} };
  for (const w of WIDTHS) for (const f of FRACS) r.pnl[`${w.id}@${f}`] = 0;
  for (const x of testF) {
    const row = cp.row(tbl, x); if (!row || row.n < 15) continue;
    const E = cp.price(x), T = x.o * (1 + row.p50 / 100);
    const dir = dirRule ? dirRule(x, E, T) : Math.sign(T - E) || 1;
    r.n++; if (dir * (x.close - E) > 0) r.hit++; if (dir * (x.close - T) >= 0 && dir * (T - E) > 0) r.reach++;
    for (const w of WIDTHS) { const W = E * w.pct, v = Math.max(0, Math.min(1, dir * (x.close - E) / W + 0.5)); for (const f of FRACS) r.pnl[`${w.id}@${f}`] += v - f; }
  }
  return r;
}
const RULES = [
  ['toward median (research)', null],
  ['always bull (drift baseline)', () => 1],
  ['momentum: with the move from the open', (x, E) => (E >= x.o ? 1 : -1)],
];
function edgeMap(label, trainF, trainDays, testF) {
  const tbl = F.buildTables(trainF, trainDays);
  // rungs on test days must use the TRAIN table's levels
  const byD = new Map(trainDays.map((d) => [d.d, d]));
  for (const x of testF) { const d = byD.get(x.d); if (d) { x.r1130 = F.rung(d, x, tbl, 685); x.r1200 = F.rung(d, x, tbl, 715); } }
  P(`\n### ${label}\n`);
  P('Win% = closes beyond the entry price in the chosen direction. P&L = average per trade in units of width (x $2,000 for a 20W, x $4,000 for a 40W at qty 1), cATM held to settle.\n');
  P(`| checkpoint | rule | n | win % | reach median % | 20W @.50 | 20W @.52 | 20W @.55 | 40W @.50 | 40W @.52 | 40W @.55 |\n|---|---|---|---|---|---|---|---|---|---|---|`);
  for (const cp of F.CHECKPOINTS) for (const [rn, rule] of RULES) {
    const r = score(testF, tbl, cp, rule); if (!r.n) continue;
    const cell = (k) => f2(r.pnl[k] / r.n).replace(/^\+0/, '+0');
    P(`| ${cp.id} | ${rn} | ${r.n} | ${pc(r.hit / r.n)} | ${rule ? '' : pc(r.reach / r.n)} | ${['20W@0.5', '20W@0.52', '20W@0.55', '40W@0.5', '40W@0.52', '40W@0.55'].map(cell).join(' | ')} |`);
  }
}
P('\n## 3. Edge map — out of sample');
const tr = ndx.filter((f) => f.d < SPLIT), te = ndx.filter((f) => f.d >= SPLIT);
edgeMap(`NDX: tables from ${tr.length} days ${tr[0].d}..${tr.at(-1).d}, scored on ${te.length} days ${te[0].d}..${te.at(-1).d}`, tr, ndxDays, te);
edgeMap(`NDX in-sample (tables and scoring on all ${ndx.length} days) — for comparison only`, ndx, ndxDays, ndx.map((x) => ({ ...x })));
// NQ signal: NDX-train tables applied to NQ candles; outcome on NQ itself and on NDX (the series we would trade).
const nqTe = nq.filter((f) => f.d >= SPLIT).map((x) => ({ ...x }));
edgeMap(`NQ signal, NQ outcome: NDX train tables applied to NQ candles, ${nqTe.length} days`, tr, ndxDays.concat(nqDays.filter((d) => d.d >= SPLIT)), nqTe);
const ndxBy = new Map(ndx.map((f) => [f.d, f]));
const nqToNdx = nqTe.filter((x) => ndxBy.has(x.d)).map((x) => { const y = ndxBy.get(x.d), k = y.o / x.o; return { ...x, o: y.o, c1: x.c1 * k, c2: x.c2 * k, hour: x.hour * k, p1130: y.p1130 + (x.p1130 * k - y.p1130) * 0, p1200: y.p1200, close: y.close, _nqPrice: true }; });
// NOTE: for NQ->NDX the decision (cell, seq, rung, direction) comes from NQ; entry prices are NDX's at the same
// checkpoint and the close is NDX's settle.
for (const x of nqToNdx) { const y = ndxBy.get(x.d); x.c1 = y.c1; x.c2 = y.c2; x.hour = y.hour; x.p1130 = y.p1130; x.p1200 = y.p1200; }
edgeMap(`NQ signal, NDX outcome: decision from NQ candles, entry and settle on NDX, ${nqToNdx.length} days`, tr, ndxDays.concat(nqDays.filter((d) => d.d >= SPLIT)), nqToNdx);

fs.writeFileSync(path.join(OUT, `study-${SPLIT}.md`), lines.join('\n') + '\n');
console.error(`wrote ${path.join(OUT, `study-${SPLIT}.md`)}`);
