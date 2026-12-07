'use strict';
// Day-type study (2026-12-06): which conditions — alone and in combination — shift the odds of how the day closes?
//
//   node scripts/ndx-research/daytype-study.js [--signal ndx|nq] [--split 2023-01-01] [--order 3] [--minN 80]
//
// METHOD (out of sample). Every condition (feature = bucket) and every pair / triple of conditions from different
// features is a "cell". A cell is SELECTED on the training days alone (before --split): at least --minN training
// days, hit rate at least 5 points from the training base rate, and |z| >= 3 against it. Each selected cell is then
// scored once on the test days. A cell is CONFIRMED when the test hit rate is off the test base rate in the same
// direction at one-sided p < 0.05 (z >= 1.645) on at least 25 test days.
// How to read the summary: with pure noise ~5% of selected cells confirm and the mean test lift is ~0. The share
// confirmed and the mean test lift say how much of what training found is real.
//
// Outcomes: see daytype-features.js. "up" break-even at real prices is ~53% before noon and ~51.5% after (a centred
// bull call spread costs 0.53 W, the bear put twin 0.47 W): P(up) above it favours the bull spread, below it the bear.
const fs = require('fs'), path = require('path');
const { loadNDX, loadNQ } = require('./load');
const F = require('./features');
const DT = require('./daytype-features');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const SIGNAL = arg('signal', 'ndx'), SPLIT = arg('split', '2023-01-01'), ORDER = +arg('order', 3), MINN = +arg('minN', 80);
const OUT = path.join(__dirname, '..', '..', 'data', 'analysis', 'ndx-research', `daytype-study-${SIGNAL}.md`);

const ndx = loadNDX();
const sig = SIGNAL === 'nq' ? loadNQ() : ndx;
const rows = DT.buildRows(sig, SIGNAL === 'nq' ? ndx : null);
const isTrain = (r) => r.d < SPLIT;
{ const a = rows.filter(isTrain).length, b = rows.length - a; if (a < 300 || b < 100) { console.error(`Not enough days on one side of --split ${SPLIT} (train ${a}, test ${b}). The /NQ series starts in 2023: pass a later --split, or use daytype-regime.js / daytype-rules.js --signal nq, which fit on NDX.`); process.exit(1); } }
const cuts = DT.applyQuantiles(rows, isTrain);
// ladder rung (handoff 3.4) from training tables only
{ const dayBy = new Map(sig.map((d) => [d.d, d])); const tbl = F.buildTables(rows.filter(isTrain).map((r) => r.f0), sig);
  for (const r of rows) for (const cp of DT.CPS) if (cp.m >= 690 && r.cp[cp.id]) { const g = F.rung(dayBy.get(r.d), r.f0, tbl, cp.m - 5); r.cp[cp.id].ft.rung = g ? `${r.f0.lean > 0 ? 'G' : 'R'}:${g}` : null; } }

const N = rows.length, WORDS = Math.ceil(N / 32);
const mk = () => new Uint32Array(WORDS);
const bitsOf = (pred) => { const b = mk(); for (let i = 0; i < N; i++) if (pred(rows[i], i)) b[i >> 5] |= 1 << (i & 31); return b; };
const pc = (v) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24; };
const cnt2 = (a, b) => { let n = 0; for (let i = 0; i < WORDS; i++) n += pc(a[i] & b[i]); return n; };
const and = (a, b) => { const o = mk(); for (let i = 0; i < WORDS; i++) o[i] = a[i] & b[i]; return o; };
const TR = bitsOf(isTrain), TE = bitsOf((r) => !isTrain(r));
const nTR = cnt2(TR, TR), nTE = cnt2(TE, TE);
const PERIODS = [['2016-19', (r) => r.year <= 2019], ['2020-22', (r) => r.year >= 2020 && r.year <= 2022], ['2023-24', (r) => r.year >= 2023 && r.year <= 2024], ['2025-26', (r) => r.year >= 2025]].map(([n, f]) => [n, bitsOf(f)]);

// range terciles (implied units) from training
const rT = rows.filter(isTrain).map((r) => r.out.rangeN).sort((a, b) => a - b), rLo = rT[Math.floor(rT.length / 3)], rHi = rT[Math.floor(2 * rT.length / 3)];

const DAY_TARGETS = { upDay: (r) => r.out.upDay, trendDay: (r) => r.out.trendDay, chopDay: (r) => r.out.chopDay, wideDay: (r) => r.out.rangeN >= rHi, narrowDay: (r) => r.out.rangeN <= rLo };
const CP_TARGETS = ['up', 'trend', 'chop', 'upBig', 'dnBig'];

const pct = (x) => (x == null || Number.isNaN(x) ? '—' : (100 * x).toFixed(1));
const sgn = (x) => (x >= 0 ? '+' : '') + (100 * x).toFixed(1);
const L = [];
L.push(`# Day-type study — ${SIGNAL.toUpperCase()} signals, NDX outcomes`, '');
L.push(`Generated ${new Date().toISOString().slice(0, 10)}. ${N} days (${rows[0].d} .. ${rows[N - 1].d}); training = before ${SPLIT} (${nTR} days), test = from ${SPLIT} (${nTE} days).`, '');
L.push('Selection on training days only (n >= ' + MINN + ', lift >= 5 points, |z| >= 3); confirmation = test lift in the same direction at one-sided p < 0.05 on >= 25 test days. Noise confirms ~5%.', '');

// ---------- A. base rates ----------
L.push('## A. Base rates', '', '| checkpoint | up train | up test | trend train | trend test | chop train | chop test | upBig tr | upBig te | dnBig tr | dnBig te |', '|---|---|---|---|---|---|---|---|---|---|---|');
const tgBits = {};   // cpId -> name -> bits
for (const cp of DT.CPS) {
  tgBits[cp.id] = {};
  for (const t of CP_TARGETS) tgBits[cp.id][t] = bitsOf((r) => r.cp[cp.id] && r.cp[cp.id].tg[t]);
  if (cp.m <= 630) for (const [t, f] of Object.entries(DAY_TARGETS)) tgBits[cp.id][t] = bitsOf(f);
  const b = tgBits[cp.id], r = (t, M, n) => pct(cnt2(b[t], M) / n);
  L.push(`| ${cp.id} | ${r('up', TR, nTR)} | ${r('up', TE, nTE)} | ${r('trend', TR, nTR)} | ${r('trend', TE, nTE)} | ${r('chop', TR, nTR)} | ${r('chop', TE, nTE)} | ${r('upBig', TR, nTR)} | ${r('upBig', TE, nTE)} | ${r('dnBig', TR, nTR)} | ${r('dnBig', TE, nTE)} |`);
}
L.push('', `Day-level: ${Object.keys(DAY_TARGETS).map((t) => `${t} ${pct(cnt2(tgBits['09:31'][t], TR) / nTR)} / ${pct(cnt2(tgBits['09:31'][t], TE) / nTE)}`).join(' · ')} (train / test). trendDay = |close-open| >= 60% of the day's range; chopDay = <= 25%; wide/narrow = top/bottom third of (high-low)/implied sigma (cuts ${rLo.toFixed(2)} / ${rHi.toFixed(2)}).`, '');
L.push('trend = settles 1+ implied sigma from the checkpoint price (either way); chop = within 0.4 sigma; upBig/dnBig = 0.5+ sigma up/down. A normal distribution would give 32% / 31% / 31% / 31%: the realized rest-of-day move runs larger than the VXN-based sigma.', '');

// ---------- conditions per checkpoint ----------
function condsAt(cp) {
  const by = new Map();
  const add = (feat, label, i) => { if (label == null) return; const k = `${feat}=${label}`; let c = by.get(k); if (!c) by.set(k, c = { feat, label, key: k, bits: mk() }); c.bits[i >> 5] |= 1 << (i & 31); };
  rows.forEach((r, i) => { for (const [f, v] of Object.entries(r.st)) add(f, v, i); const c = r.cp[cp.id]; if (c) for (const [f, v] of Object.entries(c.ft)) add(f, v, i); });
  return [...by.values()].filter((c) => cnt2(c.bits, TR) >= MINN);
}

// ---------- B. single-feature table, before/at the open ----------
{
  const cp = DT.CPS[0], conds = condsAt(cp), b = tgBits[cp.id];
  L.push('## B. Before and at the open — every single condition', '', 'Hit rates are train / test. "green" = close above the open (the 09:31 "up").', '');
  L.push('| feature | bucket | n train | n test | green | up day (vs prior close) | trend day | chop day | wide day | narrow day |', '|---|---|---|---|---|---|---|---|---|---|');
  const base = (t) => `${pct(cnt2(b[t], TR) / nTR)} / ${pct(cnt2(b[t], TE) / nTE)}`;
  L.push(`| ALL | | ${nTR} | ${nTE} | ${base('up')} | ${base('upDay')} | ${base('trendDay')} | ${base('chopDay')} | ${base('wideDay')} | ${base('narrowDay')} |`);
  for (const c of conds.sort((x, y) => (x.feat < y.feat ? -1 : x.feat > y.feat ? 1 : 0))) {
    const tr = and(c.bits, TR), te = and(c.bits, TE), a = cnt2(tr, tr), e = cnt2(te, te);
    const h = (t) => `${pct(cnt2(tr, b[t]) / a)} / ${pct(cnt2(te, b[t]) / e)}`;
    L.push(`| ${c.feat} | ${c.label} | ${a} | ${e} | ${h('up')} | ${h('upDay')} | ${h('trendDay')} | ${h('chopDay')} | ${h('wideDay')} | ${h('narrowDay')} |`);
  }
  L.push('');
}

// ---------- C/D. combination search ----------
const Phi = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
const summary = [], selected = [];
for (const cp of DT.CPS) {
  const conds = condsAt(cp), names = Object.keys(tgBits[cp.id]);
  const T = names.map((t) => ({ t, tr: and(tgBits[cp.id][t], TR), te: and(tgBits[cp.id][t], TE) }));
  for (const x of T) { x.bTr = cnt2(x.tr, x.tr) / nTR; x.bTe = cnt2(x.te, x.te) / nTE; x.s = [1, 2, 3].map(() => ({ cells: 0, sel: 0, nullSel: 0, conf: 0, confable: 0, lTr: 0, lTe: 0, same: 0 })); }
  const best = new Map();   // sub-cell key -> {t -> train lift}, for the "adds over its parts" check
  const evalCell = (order, keys, feats, bits, parents) => {
    let nTr = 0, nTe = 0; for (let i = 0; i < WORDS; i++) { nTr += pc(bits[i] & TR[i]); nTe += pc(bits[i] & TE[i]); }
    if (nTr < MINN) return false;
    const key = keys.join(' & '), mine = {};
    for (const x of T) {
      let hTr = 0, hTe = 0; for (let i = 0; i < WORDS; i++) { hTr += pc(bits[i] & x.tr[i]); hTe += pc(bits[i] & x.te[i]); }
      const pTr = hTr / nTr, lift = pTr - x.bTr, se = Math.sqrt(x.bTr * (1 - x.bTr) / nTr), z = lift / se, S = x.s[order - 1];
      mine[x.t] = lift; S.cells++;
      S.nullSel += 2 * (1 - Phi(Math.max(3, 0.05 / se)));
      if (Math.abs(lift) < 0.05 || Math.abs(z) < 3) continue;
      const dir = Math.sign(lift), pTe = nTe ? hTe / nTe : NaN, lTe = pTe - x.bTe, zTe = nTe ? lTe / Math.sqrt(x.bTe * (1 - x.bTe) / nTe) : 0;
      S.sel++; S.lTr += Math.abs(lift);
      const confable = nTe >= 25, conf = confable && dir * zTe >= 1.645;
      if (confable) { S.confable++; S.lTe += dir * lTe; if (dir * lTe > 0) S.same++; if (conf) S.conf++; }
      // does it add over its parts? best parent lift in the same direction
      let par = 0; for (const p of parents) { const b = best.get(p); if (b && b[x.t] != null && dir * b[x.t] > par) par = dir * b[x.t]; }
      selected.push({ cp: cp.id, t: x.t, order, key, nTr, nTe, pTr, pTe, bTr: x.bTr, bTe: x.bTe, lift, lTe, z, zTe, conf, adds: Math.abs(lift) - par, bits });
    }
    best.set(key, mine); return true;
  };
  const C = conds.length;
  for (let i = 0; i < C; i++) evalCell(1, [conds[i].key], [conds[i].feat], conds[i].bits, []);
  if (ORDER >= 2) for (let i = 0; i < C; i++) for (let j = i + 1; j < C; j++) {
    if (conds[i].feat === conds[j].feat) continue;
    const bij = and(conds[i].bits, conds[j].bits);
    if (!evalCell(2, [conds[i].key, conds[j].key], null, bij, [conds[i].key, conds[j].key])) continue;
    if (ORDER >= 3) for (let k = j + 1; k < C; k++) {
      if (conds[k].feat === conds[i].feat || conds[k].feat === conds[j].feat) continue;
      const b3 = and(bij, conds[k].bits);
      evalCell(3, [conds[i].key, conds[j].key, conds[k].key], null, b3, [`${conds[i].key} & ${conds[j].key}`, `${conds[i].key} & ${conds[k].key}`, `${conds[j].key} & ${conds[k].key}`, conds[i].key, conds[j].key, conds[k].key]);
    }
  }
  for (const x of T) x.s.forEach((S, o) => summary.push({ cp: cp.id, t: x.t, order: o + 1, ...S }));
  process.stderr.write(`${cp.id}: ${C} conditions, ${selected.length} selected so far\n`);
}

L.push('## C. How much of what training finds holds up (all cells)', '');
L.push('Per outcome, summed over checkpoints. "by chance" = how many cells would pass the training screen on noise alone. "confirmed" is out of the selected cells with >= 25 test days.', '');
L.push('| outcome | cells in | tested | selected in training | by chance | confirmed in test | % confirmed (noise = 5%) | % same direction (noise = 50%) | mean lift train | mean lift test |', '|---|---|---|---|---|---|---|---|---|---|');
const tNames = [...new Set(summary.map((s) => s.t))];
for (const t of tNames) for (const o of [1, 2, 3]) {
  const ss = summary.filter((s) => s.t === t && s.order === o); if (!ss.length || !ss.some((s) => s.cells)) continue;
  const sum = (k) => ss.reduce((a, s) => a + s[k], 0), sel = sum('sel'), cf = sum('confable');
  L.push(`| ${t} | ${['single', 'pair', 'triple'][o - 1]} | ${sum('cells')} | ${sel} | ${sum('nullSel').toFixed(0)} | ${sum('conf')} / ${cf} | ${cf ? pct(sum('conf') / cf) : '—'} | ${cf ? pct(sum('same') / cf) : '—'} | ${sel ? sgn(sum('lTr') / sel) : '—'} | ${cf ? sgn(sum('lTe') / cf) : '—'} |`);
}
L.push('');
L.push('### C2. The same, per checkpoint (pairs + triples together)', '', '| checkpoint | outcome | selected | by chance | % confirmed | mean lift train | mean lift test |', '|---|---|---|---|---|---|---|');
for (const cp of DT.CPS) for (const t of tNames) {
  const ss = summary.filter((s) => s.cp === cp.id && s.t === t && s.order >= 2); const sum = (k) => ss.reduce((a, s) => a + s[k], 0); const sel = sum('sel'), cf = sum('confable');
  if (!sel) continue;
  L.push(`| ${cp.id} | ${t} | ${sel} | ${sum('nullSel').toFixed(0)} | ${cf ? pct(sum('conf') / cf) : '—'} | ${sgn(sum('lTr') / sel)} | ${cf ? sgn(sum('lTe') / cf) : '—'} |`);
}
L.push('');

// ---------- E. the cells ----------
const perLine = (c) => PERIODS.map(([, b]) => { const m = and(c.bits, b), n = cnt2(m, m); return n >= 10 ? `${pct(cnt2(m, tgBits[c.cp][c.t]) / n)} (${n})` : `— (${n})`; }).join(' | ');
const rowOf = (c) => `| ${c.cp} | ${c.key} | ${c.nTr} | ${pct(c.pTr)} (${sgn(c.lift)}) | ${c.nTe} | ${pct(c.pTe)} (${sgn(c.lTe)}) | ${c.zTe.toFixed(1)} | ${perLine(c)} |`;
const HEAD = ['| checkpoint | condition(s) | n train | hit train (lift) | n test | hit test (lift) | z test | 2016-19 | 2020-22 | 2023-24 | 2025-26 |', '|---|---|---|---|---|---|---|---|---|---|---|'];
L.push('## D. Single conditions that passed the training screen (every one, with its test result)', '');
for (const t of tNames) {
  const s = selected.filter((c) => c.t === t && c.order === 1).sort((a, b) => Math.abs(b.z) - Math.abs(a.z)); if (!s.length) continue;
  L.push(`### ${t}`, '', ...HEAD, ...s.map(rowOf), '');
}
L.push('## E. Combinations that passed training, add 3+ points over their parts, AND confirmed in test', '', 'Ranked by the smaller of the training and test lift (a cell is only as good as its weaker half). Up to 30 per outcome; hit rate by period on the right (n in brackets).', '');
for (const t of tNames) {
  const s = selected.filter((c) => c.t === t && c.order >= 2 && c.conf && c.adds >= 0.03).sort((a, b) => Math.min(Math.abs(b.lift), Math.abs(b.lTe)) - Math.min(Math.abs(a.lift), Math.abs(a.lTe)));
  if (!s.length) { L.push(`### ${t}`, '', 'None.', ''); continue; }
  L.push(`### ${t} — ${s.length} cells`, '', ...HEAD, ...s.slice(0, 30).map(rowOf), '');
}
// ---------- G. level bets: is "closes above the open / prior close / candle close" already in the price? ----------
{
  const NAMES = { pc: 'prior close', o: 'the open', c1: '9:45 close', c2: '10:00 close', hr: '10:30 close' };
  const EDG = [-1, -0.5, -0.2, 0.2, 0.5, 1], LAB = ['1+ sigma below it', '0.5-1 below', '0.2-0.5 below', 'at it (within 0.2)', '0.2-0.5 above', '0.5-1 above', '1+ sigma above it'];
  L.push('## G. Level bets: "the day closes above X" vs what a spread at X costs', '', 'Later in the day the price has usually moved away from the level, so "closes above the open" is no longer a coin flip — and neither is the spread. Each row pools every checkpoint from 10:31 to 14:00, all days. "realized" = how often the day closed above the level; "priced" = cost of a narrow bull spread centred on the level as a fraction of its width (real-chain curve on the VXN-based sigma — a proxy before 08-2026). The edge columns are what is left after paying: for the bull spread at the level, and for the bear twin.', '');
  L.push('| level | price is ... | day-checkpoints | realized: closes above | priced (bull) | bull edge | bear edge |', '|---|---|---|---|---|---|---|');
  for (const k of Object.keys(NAMES)) { const b = LAB.map(() => ({ n: 0, hit: 0, pb: 0, pr: 0 }));
    for (const r of rows) for (const cp of DT.CPS) { if (cp.m < 630 || cp.m > 840) continue; const c = r.cp[cp.id]; if (!c || !c.tg.lv[k]) continue; const v = c.tg.lv[k]; let i = 0; while (i < EDG.length && v.dz >= EDG[i]) i++; b[i].n++; b[i].hit += v.gt ? 1 : 0; b[i].pb += v.pBull; b[i].pr += v.pBear; }
    b.forEach((x, i) => { if (x.n >= 50) L.push(`| ${NAMES[k]} | ${LAB[i]} | ${x.n} | ${pct(x.hit / x.n)} | ${pct(x.pb / x.n)} | ${sgn(x.hit / x.n - x.pb / x.n)} | ${sgn(1 - x.hit / x.n - x.pr / x.n)} |`); }); }
  L.push('');
}
L.push('## F. Quantile cut points (training)', '', '```', JSON.stringify(Object.fromEntries(Object.entries(cuts).map(([k, v]) => [k, v.map((x) => +x.toFixed(3))])), null, 0).replace(/],/g, '],\n'), '```', '');
fs.writeFileSync(OUT, L.join('\n'));
console.log(`wrote ${OUT} (${selected.length} selected cells)`);
