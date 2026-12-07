#!/usr/bin/env node
'use strict';
// MARKER SLICES (2026-12-07): every entry time judged ON ITS OWN, trading toward the handoff's median close.
//
//   node scripts/ndx-research/marker-slices.js [--split 2023-01-01] [--w 20]
//
// At each marker the handoff has a "read" that projects where the day closes, as a % from the open:
//   09:31  prior-close Bollinger zone        09:46  first-candle cell (colour x side of the daily midline)
//   10:01  two-candle sequence               10:31+ first-hour cell          11:30 / 12:00  TREND CHECK ladder rung
// The MEDIAN TARGET is open x (1 + that read's median close). "Toward the median" = bull spread when the target is
// above the marker price, bear spread when it is below. The medians are rebuilt from the days BEFORE --split only,
// so the later period is out of sample for them.
//
// The trade everywhere: one debit spread centred on the marker price, held to the close, at real-chain mids
// (bull call 0.53 W / bear put 0.47 W before noon, 0.515 / 0.485 from noon). "Win" = the spread made money, which
// is the day closing on the traded side of the marker price. $ per one spread at today's index level.
//
// Sections: 1 each marker as its own book - 2 toward-the-median by read - 3 where the price sits vs the target -
// 4 gap x colour so far - 5/6 "works X% of the time when A and B are true": slices picked on the training half
// (n >= 60, edge >= 5% of width, |t| >= 2) and scored once on the test half.
const fs = require('fs'), path = require('path');
const F = require('./features');
const { pay } = require('./sim');

// ---------- pure helpers (unit-tested) ----------
// median target price for a read, or null when the training table has fewer than 15 days for it
function targetOf(tbl, tab, key, open) { const row = key == null ? null : tbl[tab] && tbl[tab][key]; return row && row.n >= 15 ? open * (1 + row.p50 / 100) : null; }
// where the target sits relative to the entry price, in implied full-day sigmas (+ = target above the price)
function targetBucket(dist) {
  if (dist == null || Number.isNaN(dist)) return null;
  const a = Math.abs(dist), s = dist >= 0 ? 'above' : 'below';
  return a >= 0.5 ? `target 0.5+ sigma ${s}` : a >= 0.2 ? `target 0.2-0.5 sigma ${s}` : `target within 0.2 sigma ${s}`;
}
// first-candle colour -> first-hour colour, with the handoff's flip strength (|hour move| >= 0.20% of the open = decisive)
function transition(c1Green, hourGreen, hourMovePct) {
  const t = `${c1Green ? 'G' : 'R'}>${hourGreen ? 'G' : 'R'}`;
  return c1Green === hourGreen ? `${t} persisted` : `${t} ${Math.abs(hourMovePct) >= 0.20 ? 'decisive flip' : 'marginal flip'}`;
}
const { loadNDX } = require('./load');
const DT = require('./daytype-features');
const rungKey = (r, g) => (g ? `${r.f0.lean > 0 ? 'G' : 'R'}:${g}` : null);
const MARK = [
  { id: '09:31', read: 'prior-close band zone', key: (r) => r.f0.zp, tab: 'open' },
  { id: '09:46', read: 'first-candle cell', key: (r) => r.f0.cell, tab: 'cell' },
  { id: '10:01', read: 'two-candle sequence', key: (r) => r.f0.seq, tab: 'seq' },
  { id: '10:31', read: 'first-hour cell', key: (r) => r.f0.hcell, tab: 'hour' },
  { id: '11:00', read: 'first-hour cell', key: (r) => r.f0.hcell, tab: 'hour' },
  { id: '11:30', read: 'ladder rung (11:30)', key: (r) => rungKey(r, r.r1130), tab: 'r1130' },
  { id: '12:00', read: 'ladder rung (noon)', key: (r) => rungKey(r, r.r1200), tab: 'r1200' },
  { id: '13:00', read: 'first-hour cell', key: (r) => r.f0.hcell, tab: 'hour' },
  { id: '14:00', read: 'first-hour cell', key: (r) => r.f0.hcell, tab: 'hour' },
  { id: '15:00', read: 'first-hour cell', key: (r) => r.f0.hcell, tab: 'hour' },
  { id: '15:30', read: 'first-hour cell', key: (r) => r.f0.hcell, tab: 'hour' },
];
// ---------- one record per day x marker ----------
// Everything fitted (quantile cuts, the handoff medians, the ladder levels) comes from the days before `split`.
// Returns { rows, REC: { markerId: [record] }, MARK, tbl, isTrain }. record.bull = the bull spread's result in widths.
function buildRecords(split = '2023-01-01', wpts = 20) {
const WF = wpts / 26000;
const ndx = loadNDX(), dayBy = new Map(ndx.map((d) => [d.d, d]));
const rows = DT.buildRows(ndx), isTrain = (r) => r.d < split;
DT.applyQuantiles(rows, isTrain);
const tbl = F.buildTables(rows.filter(isTrain).map((r) => r.f0), ndx);
for (const r of rows) { const d = dayBy.get(r.d); r.r1130 = F.rung(d, r.f0, tbl, 685); r.r1200 = F.rung(d, r.f0, tbl, 715); }
// second-candle body terciles (training cuts)
const c2cut = (() => { const v = rows.filter(isTrain).map((r) => (r.f0.c2 - r.f0.c1) / r.sigDay).sort((a, b) => a - b); return [v[Math.floor(v.length / 3)], v[Math.floor(2 * v.length / 3)]]; })();
const REC = {};
for (const mk of MARK) {
  const cpm = DT.CPS.find((c) => c.id === mk.id).m, list = REC[mk.id] = [];
  for (const r of rows) {
    const c = r.cp[mk.id]; if (!c) continue;
    const E = c.P, W = E * WF, f = cpm < 720 ? 0.53 : 0.515, bull = (pay(1, E, W, r.settle) - f * W) / W;
    const key = mk.key(r), T = targetOf(tbl, mk.tab, key, r.open), dir = T == null ? 0 : Math.sign(T - E);
    const dist = T == null ? null : (T - E) / r.sigDay;
    const B = { ...r.st, ...c.ft };
    delete B.cell; delete B.seq; delete B.hcell; delete B.rung;      // the reads themselves live in `read`
    B.toTarget = targetBucket(dist);
    if (cpm >= 600) { const b = (r.f0.c2 - r.f0.c1) / r.sigDay; B.c2body = b < c2cut[0] ? `Q1(<${c2cut[0].toFixed(2)})` : b < c2cut[1] ? `Q2(${c2cut[0].toFixed(2)}..${c2cut[1].toFixed(2)})` : `Q3(>=${c2cut[1].toFixed(2)})`; B.firstTwo = r.f0.seq; }
    if (cpm >= 585) B.firstCandle = r.f0.cell;
    if (cpm >= 630) { B.firstHour = r.f0.hcell; B.transition = transition(r.f0.cell.startsWith('green'), r.f0.hcell.startsWith('green'), (r.f0.hour / r.f0.o - 1) * 100); }
    const side = cpm === 570 ? (['.5-.75', '.75-1', '>1'].includes(r.st.openZ) ? 'above' : 'below') : c.ft.vsMid;
    const state = cpm === 570 ? `open ${side} midline` : `${side} midline, ${c.ft.color} so far`;
    list.push({ r, train: isTrain(r), bull, up: r.settle > E, key, T, dir, dist, B, state, E, m: cpm,
      half: dir ? dir * (r.settle - (E + T) / 2) > 0 : null, reach: dir ? dir * (r.settle - T) >= 0 : null });
  }
}
return { rows, REC, MARK, tbl, isTrain };
}

// Every "A and B" slice of one marker's records. A = nothing, one value of the marker's read, or the
// side-of-midline/colour state; B = one bucket of any other detail. Slices where B adds nothing to A (>90% of A's
// days) are dropped. Returns [{ name, match(record), members, parent }].
function slicesOf(list, mk) {
  const A = [['', () => true]];
  for (const k of new Set(list.map((x) => x.key).filter((k) => k != null))) A.push([`${mk.read} = ${k}`, (x) => x.key === k]);
  // the state is the same set of days as a read value at 09:46 and 10:31 (cell = side x colour): list it once
  const sig = (f) => list.filter(f).map((x) => x.r.d).join(), seen = new Set(A.slice(1).map(([, f]) => sig(f)));
  for (const s of new Set(list.map((x) => x.state))) { const f = (x) => x.state === s; if (!seen.has(sig(f))) A.push([s, f]); }
  const feats = new Map(); for (const x of list) for (const [f, v] of Object.entries(x.B)) { if (v == null) continue; const k = `${f}=${v}`; if (!feats.has(k)) feats.set(k, { f, v, l: [] }); feats.get(k).l.push(x); }
  const out = [];
  for (const [an, af] of A) { const pa = an ? list.filter(af) : null;
    for (const [bk, b] of feats) { const o = an ? b.l.filter(af) : b.l; if (!o.length || (an && o.length > 0.9 * pa.length)) continue;
      out.push({ name: an ? `${an} AND ${bk}` : bk, match: (x) => x.B[b.f] === b.v && af(x), members: o, parent: pa }); } }
  return out;
}
const tstat = (v) => { const n = v.length, m = v.reduce((s, x) => s + x, 0) / n, sd = Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, n - 1)); return sd > 0 ? m / (sd / Math.sqrt(n)) : 0; };

module.exports = { targetOf, targetBucket, transition, buildRecords, slicesOf, tstat, MARK };
if (require.main !== module) return;

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const SPLIT = arg('split', '2023-01-01'), WPTS = +arg('w', 20), DOLLARS = WPTS * 100;
const OUT = path.join(__dirname, '..', '..', 'data', 'analysis', 'ndx-research', `marker-slices-ndx${WPTS === 20 ? '' : `-w${WPTS}`}.md`);
const { rows, REC, tbl } = buildRecords(SPLIT, WPTS);

// ---------- reporting helpers ----------
const money = (x) => (x == null || Number.isNaN(x) ? '—' : (x < 0 ? '-$' : '$') + Math.abs(Math.round(x)).toLocaleString('en-US'));
const pct = (x) => (x == null || Number.isNaN(x) ? '—' : (100 * x).toFixed(1));
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const YEARS = [...new Set(rows.map((r) => r.year))].sort();
const two = (o, f, fmt) => `${fmt(f(o.filter((x) => x.train)))} / ${fmt(f(o.filter((x) => !x.train)))}`;
const L = [];
L.push(`# Marker slices — each entry time on its own (${WPTS}-wide, NDX)`, '', `Generated ${new Date().toISOString().slice(0, 10)}. ${rows.length} days (${rows[0].d} .. ${rows[rows.length - 1].d}). Two numbers separated by " / " are 2016-22 / 2023-26 (the medians and every pick are made on the first; the second is out of sample). Break-even win rate: bull 53% / bear 47% before noon, 51.5% / 48.5% from noon.`, '');

// ---------- 1. books ----------
const bestSide = {};   // marker -> read value -> side picked on training (needs |edge| >= 2% of width)
for (const mk of MARK) { bestSide[mk.id] = {}; const g = new Map(); for (const x of REC[mk.id]) { if (!x.train || x.key == null) continue; if (!g.has(x.key)) g.set(x.key, []); g.get(x.key).push(x.bull); } for (const [k, v] of g) if (v.length >= 40) { const m = mean(v); bestSide[mk.id][k] = Math.abs(m) >= 0.02 ? Math.sign(m) : 0; } }
const RULES = [
  ['always bull', () => 1],
  ['toward the median', (x) => x.dir],
  ['toward the median, target 0.2+ sigma away', (x) => (x.dist != null && Math.abs(x.dist) >= 0.2 ? x.dir : 0)],
  ['AGAINST the median, target 0.2+ sigma away', (x) => (x.dist != null && Math.abs(x.dist) >= 0.2 ? -x.dir : 0)],
  ['side picked per read on 2016-22', (x, id) => bestSide[id][x.key] || 0],
  ['state rule (above+green bull, below+red bear)', (x) => (/above midline, green/.test(x.state) ? 1 : /below midline, red/.test(x.state) ? -1 : 0)],
  ['bull only when above midline', (x) => (/above midline/.test(x.state) ? 1 : 0)],
  ['bear only when below midline and red', (x) => (/below midline, red/.test(x.state) ? -1 : 0)],
];
function book(list, pick) {
  const t = []; for (const x of list) { const d = pick(x); if (d) t.push({ x, v: d * x.bull * DOLLARS }); }
  let eq = 0, pk = 0, dd = 0; const yr = {}; for (const { x, v } of t) { eq += v; pk = Math.max(pk, eq); dd = Math.min(dd, eq - pk); yr[x.r.year] = (yr[x.r.year] || 0) + v; }
  const tr = t.filter((o) => o.x.train), te = t.filter((o) => !o.x.train), ys = Object.values(yr);
  return { n: t.length, win: mean(t.map((o) => +(o.v > 0))), tr: mean(tr.map((o) => o.v)), te: mean(te.map((o) => o.v)), winTr: mean(tr.map((o) => +(o.v > 0))), winTe: mean(te.map((o) => +(o.v > 0))), all: mean(t.map((o) => o.v)), total: eq, dd, yp: ys.filter((v) => v > 0).length, yn: ys.length, yr };
}
L.push('## 1. Each marker as its own book (one spread a day at that time only)', '', '"side picked per read" chooses bull or bear for each read value from 2016-22 results, so only its 2023-26 column is a fair test.', '');
L.push('| marker | rule | trades | win % 2016-22 / 2023-26 | $ / trade 2016-22 | $ / trade 2023-26 | $ / trade all | total | max drawdown | years positive |', '|---|---|---|---|---|---|---|---|---|---|');
for (const mk of MARK) for (const [name, pick] of RULES) { const b = book(REC[mk.id], (x) => pick(x, mk.id)); if (!b.n) continue; L.push(`| ${mk.id} | ${name} | ${b.n} | ${pct(b.winTr)} / ${pct(b.winTe)} | ${money(b.tr)} | ${money(b.te)} | ${money(b.all)} | ${money(b.total)} | ${money(b.dd)} | ${b.yp} / ${b.yn} |`); }
L.push('', '### 1b. By year: toward the median vs always bull vs the state rule ($ total for the year, one spread a day)', '', `| marker | rule | ${YEARS.join(' | ')} |`, `|---|---|${YEARS.map(() => '---').join('|')}|`);
for (const mk of MARK) for (const i of [0, 1, 5]) { const b = book(REC[mk.id], (x) => RULES[i][1](x, mk.id)); L.push(`| ${mk.id} | ${RULES[i][0]} | ${YEARS.map((Y) => money(b.yr[Y] || 0)).join(' | ')} |`); }
L.push('');

// ---------- 2. toward the median, by read ----------
L.push('## 2. Toward the median, by what the read says', '', 'One row per read value. "median close" is the training median, as % from the open. "median says bull" = share of days the target was above the marker price.', '');
L.push('| marker | read | value | days | median close % from open | median says bull | toward-median win % | toward-median $ / trade | closes above the marker price % | bull $ / trade |', '|---|---|---|---|---|---|---|---|---|---|');
for (const mk of MARK) { const g = new Map(); for (const x of REC[mk.id]) { if (x.key == null) continue; if (!g.has(x.key)) g.set(x.key, []); g.get(x.key).push(x); }
  for (const [k, o] of [...g].sort((a, b) => b[1].length - a[1].length)) { if (o.length < 60) continue; const row = tbl[mk.tab][k], t = o.filter((x) => x.dir);
    L.push(`| ${mk.id} | ${mk.read} | ${k} | ${o.filter((x) => x.train).length} / ${o.filter((x) => !x.train).length} | ${row ? (row.p50 >= 0 ? '+' : '') + row.p50.toFixed(2) : '—'} | ${pct(mean(t.map((x) => +(x.dir > 0))))} | ${two(t, (s) => mean(s.map((x) => +(x.dir * x.bull > 0))), pct)} | ${two(t, (s) => mean(s.map((x) => x.dir * x.bull * DOLLARS)), money)} | ${two(o, (s) => mean(s.map((x) => +x.up)), pct)} | ${two(o, (s) => mean(s.map((x) => x.bull * DOLLARS)), money)} |`); } }
L.push('');

// ---------- 3. where the price is vs the target ----------
L.push('## 3. Does it matter where the price is relative to the median target?', '', 'Per marker, all reads pooled, then the read values with enough days. "past halfway" and "reaches the target" are measured in the direction of the target, all years.', '');
L.push('| marker | read value | target is ... | days | closes above the marker price % | toward-median win % | toward-median $ / trade | closes past halfway to the target % | closes at or past the target % |', '|---|---|---|---|---|---|---|---|---|');
const TB = ['target 0.5+ sigma above', 'target 0.2-0.5 sigma above', 'target within 0.2 sigma above', 'target within 0.2 sigma below', 'target 0.2-0.5 sigma below', 'target 0.5+ sigma below'];
for (const mk of MARK.slice(0, 7)) {
  const vals = ['ALL', ...new Set(REC[mk.id].map((x) => x.key).filter((k) => k != null))];
  for (const k of vals) for (const tb of TB) { const o = REC[mk.id].filter((x) => (k === 'ALL' || x.key === k) && x.B.toTarget === tb); if (o.length < (k === 'ALL' ? 60 : 100)) continue;
    L.push(`| ${mk.id} | ${k} | ${tb.replace('target ', '')} | ${o.filter((x) => x.train).length} / ${o.filter((x) => !x.train).length} | ${two(o, (s) => mean(s.map((x) => +x.up)), pct)} | ${two(o, (s) => mean(s.map((x) => +(x.dir * x.bull > 0))), pct)} | ${two(o, (s) => mean(s.map((x) => x.dir * x.bull * DOLLARS)), money)} | ${pct(mean(o.map((x) => +x.half)))} | ${pct(mean(o.map((x) => +x.reach)))} |`); }
}
L.push('');

// ---------- 3b. first-candle size ----------
L.push('## 3b. Does the SIZE of the first candle matter? (09:46, by cell)', '', 'First-candle body in implied full-day sigmas (training quintiles).', '', '| cell | first-candle body | days | closes above the 9:45 price % | bull $ / trade |', '|---|---|---|---|---|');
for (const cell of ['green_above', 'green_below', 'red_above', 'red_below']) { const vals = [...new Set(REC['09:46'].map((x) => x.B.c1b))].filter(Boolean).sort();
  for (const v of vals) { const o = REC['09:46'].filter((x) => x.key === cell && x.B.c1b === v); if (o.length < 50) continue; L.push(`| ${cell} | ${v} | ${o.filter((x) => x.train).length} / ${o.filter((x) => !x.train).length} | ${two(o, (q) => mean(q.map((x) => +x.up)), pct)} | ${two(o, (q) => mean(q.map((x) => x.bull * DOLLARS)), money)} |`); } }
L.push('');

// ---------- 4. gap x colour ----------
L.push('## 4. The opening gap x colour so far', '', 'Gap size is in units of the 20-day average daily range (bigUp / bigDown = half a range or more; up / down = 0.15-0.5). "green" = price above the open at the marker.', '');
L.push('| marker | gap | colour so far | days | closes above the marker price % | bull $ / trade |', '|---|---|---|---|---|---|');
for (const id of ['09:46', '10:01', '10:31']) for (const g of ['bigDown', 'down', 'flat', 'up', 'bigUp']) for (const col of ['green', 'red']) { const o = REC[id].filter((x) => x.B.gap === g && x.B.color === col); if (o.length < 60) continue;
  L.push(`| ${id} | ${g} | ${col} | ${o.filter((x) => x.train).length} / ${o.filter((x) => !x.train).length} | ${two(o, (s) => mean(s.map((x) => +x.up)), pct)} | ${two(o, (s) => mean(s.map((x) => x.bull * DOLLARS)), money)} |`); }
L.push('');

// ---------- 5/6. slices ----------
const PERIODS = [['2016-19', (r) => r.year <= 2019], ['2020-22', (r) => r.year >= 2020 && r.year <= 2022], ['2023-24', (r) => r.year >= 2023 && r.year <= 2024], ['2025-26', (r) => r.year >= 2025]];
const agg = [], lists = {};
for (const mk of MARK) {
  const found = lists[mk.id] = []; let tested = 0;
  for (const sl of slicesOf(REC[mk.id], mk)) {
    const o = sl.members, tr = o.filter((x) => x.train), te = o.filter((x) => !x.train);
    if (tr.length < 60) continue;
    tested++;
    const mTr = mean(tr.map((x) => x.bull)), side = Math.sign(mTr) || 1, t = tstat(tr.map((x) => side * x.bull));
    if (Math.abs(mTr) < 0.05 || t < 2) continue;
    const mTe = mean(te.map((x) => side * x.bull)), tTe = te.length >= 30 ? tstat(te.map((x) => side * x.bull)) : null;
    const per = PERIODS.map(([, f]) => { const p = o.filter((x) => f(x.r)); return p.length >= 10 ? { n: p.length, w: mean(p.map((x) => +(side * x.bull > 0))) } : { n: p.length, w: null }; });
    const be = side > 0 ? (mk.id < '12:00' ? 0.53 : 0.515) : (mk.id < '12:00' ? 0.47 : 0.485), pa = sl.parent;
    found.push({ name: sl.name, side, nTr: tr.length, nTe: te.length, wTr: mean(tr.map((x) => +(side * x.bull > 0))), wTe: mean(te.map((x) => +(side * x.bull > 0))), mTr: side * mTr, mTe, tTe,
      parentTr: pa ? mean(pa.filter((x) => x.train).map((x) => +(side * x.bull > 0))) : null, parentTe: pa ? mean(pa.filter((x) => !x.train).map((x) => +(side * x.bull > 0))) : null, per, allPer: per.every((p) => p.w != null && p.w > be), conf: tTe != null && tTe >= 1.645 });
  }
  const sc = found.filter((s) => s.tTe != null);
  agg.push({ id: mk.id, tested, sel: found.length, scored: sc.length, mTr: mean(sc.map((s) => s.mTr)), mTe: mean(sc.map((s) => s.mTe)), pos: mean(sc.map((s) => +(s.mTe > 0))), conf: sc.filter((s) => s.conf).length, bull: found.filter((s) => s.side > 0).length });
}
L.push('## 5. "Works X% of the time when A and B are true" — how much of it holds, per marker', '', 'A = nothing, or one value of the marker\'s read, or the side-of-midline/colour state. B = one bucket of any other detail (prior-day candle, gap, band zone, VXN, where the price is vs the target, ...). A slice is PICKED when, on 2016-22, it has 60+ days and the better side earned 5%+ of the width per trade with |t| >= 2. Every picked slice is then scored once on 2023-26. "Confirmed" = that side also earned in 2023-26 at one-sided p < 0.05; about 5% of picked slices would confirm by luck.', '');
L.push('| marker | slices tried | picked on 2016-22 | of those, bull side | mean edge 2016-22 ($ / trade) | mean edge 2023-26 ($ / trade) | share still positive in 2023-26 | confirmed | expected by luck |', '|---|---|---|---|---|---|---|---|---|');
for (const a of agg) L.push(`| ${a.id} | ${a.tested} | ${a.sel} | ${a.bull} | ${money(a.mTr * DOLLARS)} | ${money(a.mTe * DOLLARS)} | ${pct(a.pos)} | ${a.conf} of ${a.scored} | ${(0.05 * a.scored).toFixed(0)} |`);
L.push('');
L.push('## 6. The slices, per marker', '', 'Every slice that was picked on 2016-22 AND confirmed on 2023-26, strongest first by its weaker half. "parent" = the win rate of A alone (so you can see what B adds). The four right-hand columns are the win rate by period; "all 4" marks slices above break-even in every period.', '');
for (const mk of MARK) {
  const s = lists[mk.id].filter((x) => x.conf).sort((a, b) => Math.min(b.mTr, b.mTe) - Math.min(a.mTr, a.mTe));
  L.push(`### ${mk.id} — ${s.length} confirmed of ${lists[mk.id].filter((x) => x.tTe != null).length} picked`, '');
  if (!s.length) { L.push('None.', ''); continue; }
  L.push('| when ... | trade | days 2016-22 / 2023-26 | win % | parent win % | $ / trade | 2016-19 | 2020-22 | 2023-24 | 2025-26 | all 4 |', '|---|---|---|---|---|---|---|---|---|---|---|');
  for (const x of s.slice(0, 40)) L.push(`| ${x.name} | ${x.side > 0 ? 'bull' : 'bear'} | ${x.nTr} / ${x.nTe} | ${pct(x.wTr)} / ${pct(x.wTe)} | ${x.parentTr == null ? '—' : `${pct(x.parentTr)} / ${pct(x.parentTe)}`} | ${money(x.mTr * DOLLARS)} / ${money(x.mTe * DOLLARS)} | ${x.per.map((p) => (p.w == null ? `— (${p.n})` : `${pct(p.w)} (${p.n})`)).join(' | ')} | ${x.allPer ? 'yes' : ''} |`);
  L.push('');
}
fs.writeFileSync(OUT, L.join('\n'));
console.log(`wrote ${OUT}`);
