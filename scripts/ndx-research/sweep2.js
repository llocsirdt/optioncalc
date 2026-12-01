#!/usr/bin/env node
'use strict';
// The three follow-ups (user, 2026-11-30), priced with the real-chain curve (pricing.js). Choices are made on TRAIN
// days (< split) and scored on TEST days.
//   S1 SELECTIVE: per checkpoint x condition, the side whose centred debit spread had the best train EV at real
//      side prices (bull ~0.525 W, bear ~0.475 W); trade only if EV > thr. Optional tent cover at entry +- W.
//   S2 OTM TOWARD THE MOVE: same selected side, centre moved beta sigma out of the money, or toward the handoff's
//      median target (alpha of the way), with a reward:risk gate (W - cost) / cost >= R.
//   S3 BUTTERFLIES: long fly centred on the entry price (or the median target), wings W; conditions chosen on train
//      fly EV > 0, or "above the daily midline", or all.
// $ are per day at qty 1, scaled to today's index (a 20W = 20 points at NDX 26,000; $100 per point).
// Usage: node scripts/ndx-research/sweep2.js [--signal ndx|nq] [--sigmaMult 1.0]
const fs = require('fs'), path = require('path');
const { loadNDX, loadNQ } = require('./load'); const F = require('./features'); const PR = require('./pricing');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SPLIT = arg('--split', '2023-01-01'), SIGNAL = arg('--signal', 'ndx'), SM = +arg('--sigmaMult', '1');
const ndxDays = loadNDX(); const ndxBy = new Map(ndxDays.map((d) => [d.d, d]));
const ndxF = ndxDays.map(F.dayFeatures).filter(Boolean);
const trF = ndxF.filter((f) => f.d < SPLIT);
const tbl = F.buildTables(trF, ndxDays);
for (const x of trF) { x.r1130 = F.rung(ndxBy.get(x.d), x, tbl, 685); x.r1200 = F.rung(ndxBy.get(x.d), x, tbl, 715); }
const CPS = F.CHECKPOINTS;
const keyOf = { '09:31 open': (f) => f.zp, '09:46 c1': (f) => f.cell, '10:01 c2': (f) => f.seq, '10:31 hour': (f) => f.hcell, '11:30 ladder': (f) => f.r1130 && `${f.lean > 0 ? 'G' : 'R'}:${f.r1130}`, '12:00 ladder': (f) => f.r1200 && `${f.lean > 0 ? 'G' : 'R'}:${f.r1200}` };
const SCALE = (S) => 26000 / S;   // points at S -> today's points
const Wpts = (S, w) => w / SCALE(S);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const payV = (dir, X, W, c) => (dir > 0 ? clamp(c - (X - W / 2), 0, W) : clamp(X + W / 2 - c, 0, W));
const payFly = (K, W, c) => Math.max(0, W - Math.abs(c - K));
const sig = (S, d, m) => { const s = PR.sigmaPts(S, d, m); return s == null ? null : s * SM; };

// ---- train: per checkpoint x condition EVs (units of W, 20W) ----
const trainEV = {};
for (const cp of CPS) {
  trainEV[cp.id] = {};
  const g = new Map();
  for (const x of trF) { const k = keyOf[cp.id](x); if (k == null) continue; if (!g.has(k)) g.set(k, []); g.get(k).push(x); }
  for (const [k, xs] of g) {
    if (xs.length < 60) continue;
    let eb = 0, er = 0, ef = { 20: 0, 40: 0 }, nf = 0;
    for (const x of xs) {
      const E = cp.price(x), W = Wpts(E, 20);
      eb += payV(1, E, W, x.close) / W - PR.frac('bull', 0); er += payV(-1, E, W, x.close) / W - PR.frac('bear', 0);
      const s = sig(E, x.d, cp.m); if (s) { nf++; for (const w of [20, 40]) { const Wf = Wpts(E, w); ef[w] += (payFly(E, Wf, x.close) - PR.fly(E, Wf, E, s)) / Wf; } }
    }
    trainEV[cp.id][k] = { n: xs.length, bull: eb / xs.length, bear: er / xs.length, fly20: nf ? ef[20] / nf : null, fly40: nf ? ef[40] / nf : null };
  }
}

// ---- test days ----
let sigDays = ndxDays; if (SIGNAL === 'nq') sigDays = loadNQ();
const tests = [];
for (const d of sigDays) {
  if (d.d < SPLIT || !ndxBy.has(d.d)) continue;
  const fx = F.dayFeatures(d); if (!fx) continue;
  fx.r1130 = F.rung(d, fx, tbl, 685); fx.r1200 = F.rung(d, fx, tbl, 715);
  const px = ndxBy.get(d.d), fn = F.dayFeatures(px); if (!fn) continue;
  const sigPrices = { o: fx.o, c1: fx.c1, c2: fx.c2, hour: fx.hour, p1130: fx.p1130, p1200: fx.p1200 };
  Object.assign(fx, { o: fn.o, c1: fn.c1, c2: fn.c2, hour: fn.hour, p1130: fn.p1130, p1200: fn.p1200, close: fn.close });
  tests.push({ px, fx, sigPrices, bbMid: px.bb.mid });
}

function run(p) {
  const days = [];
  for (const t of tests) {
    const { fx, px } = t; let pnl = 0, n = 0, floor = 0;
    for (const cp of CPS) {
      if (!p.cps.includes(cp.id)) continue;
      const k = keyOf[cp.id](fx); const ev = k != null && trainEV[cp.id][k]; if (!ev) continue;
      const E = cp.price(fx), sc = SCALE(E);
      if (p.kind === 'fly') {
        const Wf = Wpts(E, p.W);
        const ok = p.sel === 'all' || (p.sel === 'above' && E >= t.bbMid) || (p.sel === 'train' && ev[`fly${p.W}`] > 0);
        if (!ok) continue;
        const s = sig(E, px.d, cp.m); if (!s) continue;
        let K = E;
        if (p.at === 'target') { const row = cp.row(tbl, fx); if (!row) continue; K = fx.o * (1 + row.p50 / 100); }
        const cost = PR.fly(K, Wf, E, s);
        pnl += (payFly(K, Wf, fx.close) - cost) * sc * 100; floor += -cost * sc * 100; n++;
        continue;
      }
      // verticals
      const best = ev.bull >= ev.bear ? 1 : -1, bestEV = Math.max(ev.bull, ev.bear);
      if (bestEV <= p.thr) continue;
      const dir = best, W = Wpts(E, 20);
      let X = E;
      if (p.kind === 'otm') {
        const s = sig(E, px.d, cp.m); if (!s) continue;
        if (p.place === 'beta') X = E + dir * p.beta * s;
        else { const row = cp.row(tbl, fx); if (!row) continue; const T = fx.o * (1 + row.p50 / 100); if (dir * (T - E) <= 0) { if (p.needTarget) continue; } else X = E + dir * p.alpha * Math.abs(T - E); }
        const cost = PR.vertical(dir, X, W, E, s);
        if (p.R && (W - cost) / cost < p.R) continue;
        pnl += (payV(dir, X, W, fx.close) - cost) * sc * 100; floor += -cost * sc * 100; n++;
        continue;
      }
      // S1 centred
      const cost = W * PR.frac(dir > 0 ? 'bull' : 'bear', 0);
      let v = payV(dir, E, W, fx.close) - cost, fl = -cost;
      if (p.tent) {
        const L = E + dir * W; const bars = px.bars.filter((b) => b.m >= cp.m);
        const hit = bars.find((b) => (dir > 0 ? b.c >= L : b.c <= L));
        if (hit) { const cc = W * PR.frac(dir > 0 ? 'bear' : 'bull', 0); v += payV(-dir, hit.c, W, fx.close) - cc; fl = Math.min(...[E - 2 * W, E, E + dir * W / 2, hit.c, E + 3 * dir * W].map((c) => payV(dir, E, W, c) + payV(-dir, hit.c, W, c))) - cost - cc; }
      }
      pnl += v * sc * 100; floor += fl * sc * 100; n++;
    }
    days.push({ pnl, n, floor });
  }
  const N = days.length, tot = days.reduce((a, x) => a + x.pnl, 0);
  let pk = 0, cum = 0, dd = 0; for (const x of days) { cum += x.pnl; pk = Math.max(pk, cum); dd = Math.min(dd, cum - pk); }
  const active = days.filter((x) => x.n > 0);
  const yrs = {}; tests.forEach((t, i) => { const y = t.px.d.slice(0, 4); yrs[y] = (yrs[y] || 0) + days[i].pnl; });
  return { trades: days.reduce((a, x) => a + x.n, 0) / N, active: active.length / N, avg: tot / N, winDays: active.filter((x) => x.pnl > 0).length / Math.max(1, active.length), worst: Math.min(...days.map((x) => x.pnl)), dd, floorOK: active.filter((x) => x.floor >= -1).length / Math.max(1, active.length), yrs };
}

const CP5 = ['09:46 c1', '10:01 c2', '10:31 hour', '11:30 ladder', '12:00 ladder'];
const grid = [];
for (const thr of [0, 0.02, 0.04]) for (const tent of [false, true]) grid.push({ S: 'S1', label: `selective thr ${thr}${tent ? ' + tent' : ''}`, kind: 'centred', cps: CP5, thr, tent });
for (const thr of [0, 0.02]) for (const beta of [0.25, 0.5, 0.75, 1.0]) grid.push({ S: 'S2', label: `OTM ${beta} sigma, thr ${thr}`, kind: 'otm', place: 'beta', beta, cps: CP5, thr });
for (const alpha of [0.5, 1]) for (const R of [0, 1.5, 2, 3]) grid.push({ S: 'S2', label: `toward target x${alpha}, R>=${R}`, kind: 'otm', place: 'target', alpha, R, needTarget: true, cps: CP5, thr: 0 });
for (const W of [20, 40]) for (const sel of ['all', 'above', 'train']) for (const at of ['entry', 'target']) grid.push({ S: 'S3', label: `fly ${W}W at ${at}, ${sel}`, kind: 'fly', W, sel, at, cps: CP5 });

const $ = (x) => Math.round(x).toLocaleString('en-US');
const out = [`# Follow-ups S1-S3 — signal ${SIGNAL.toUpperCase()}, NDX pricing via the real-chain curve, sigma x${SM}`,
  `Test ${tests.length} days ${tests[0].px.d}..${tests.at(-1).px.d}; choices from ${trF.length} train days (< ${SPLIT}). Checkpoints 09:46, 10:01, 10:31, 11:30, 12:00. Qty 1, $ at today's index level.`, '',
  '| strategy | variant | trades/day | days traded % | avg $/day | win % of traded days | worst day $ | max DD $ | traded days with floor >= 0 % | 2023 | 2024 | 2025 | 2026 |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
for (const p of grid) { const r = run(p); out.push(`| ${p.S} | ${p.label} | ${r.trades.toFixed(2)} | ${(100 * r.active).toFixed(0)} | ${$(r.avg)} | ${(100 * r.winDays).toFixed(1)} | ${$(r.worst)} | ${$(r.dd)} | ${(100 * r.floorOK).toFixed(0)} | ${['2023', '2024', '2025', '2026'].map((y) => $(r.yrs[y] || 0)).join(' | ')} |`); }
// selected conditions (S1, thr 0)
out.push('', '## Conditions selected on train (S1): side and train EV per spread (units of W)', '', '| checkpoint | condition | n | bull EV | bear EV | chosen | fly20 EV | fly40 EV |', '|---|---|---|---|---|---|---|---|');
for (const cp of CPS) for (const [k, e] of Object.entries(trainEV[cp.id]).sort()) out.push(`| ${cp.id} | ${k} | ${e.n} | ${e.bull.toFixed(3)} | ${e.bear.toFixed(3)} | ${Math.max(e.bull, e.bear) > 0 ? (e.bull >= e.bear ? 'bull' : 'bear') : '-'} | ${e.fly20 == null ? '-' : e.fly20.toFixed(3)} | ${e.fly40 == null ? '-' : e.fly40.toFixed(3)} |`);
const txt = out.join('\n') + '\n';
fs.writeFileSync(path.resolve(`data/analysis/ndx-research/sweep2-${SIGNAL}-sigma${SM}.md`), txt);
console.log(txt);
