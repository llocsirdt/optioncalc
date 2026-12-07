'use strict';
// Day-type composite model (2026-12-06): one regularised logistic regression per checkpoint x outcome over every
// condition bucket from daytype-features.js, scored strictly out of sample two ways:
//   WALK-FORWARD  each year 2020..2026 is predicted by a model fitted on all earlier years
//   FIXED SPLIT   fitted on days before 2023, scored on 2023-2026 (the split the cell search uses)
// Bucket cut points, the ladder table and the ridge strength come from pre-2020 days only, so no fold sees its future.
//
//   node scripts/ndx-research/daytype-model.js [--signal ndx|nq]
//
// --signal nq: the SAME NDX-fitted models are fed features computed from /NQ regular-session bars (NDX outcomes and
// prices), on the days both series have, next to the NDX-fed result on those same days.
//
// TRADE TEST (direction): a 20-wide debit spread centred on the checkpoint price, held to the close, at the real-chain
// side prices (bull call 0.53 W / bear put 0.47 W before noon, 0.515 / 0.485 from noon). Bull when the model's P(up)
// is at least `margin` above the break-even (= the bull price), bear when at least `margin` below, else no trade.
// $ are per one spread at today's index level (1 W = $2,000).
const fs = require('fs'), path = require('path');
const { loadNDX, loadNQ } = require('./load');
const F = require('./features');
const DT = require('./daytype-features');
const { pay } = require('./sim');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const SIGNAL = arg('signal', 'ndx');
const OUT = path.join(__dirname, '..', '..', 'data', 'analysis', 'ndx-research', `daytype-model-${SIGNAL}.md`);
const BASE = '2020-01-01', SPLIT = '2023-01-01';
const TARGETS = ['up', 'dnBig', 'upBig', 'trend', 'chop'];
const DAY_T = { trendDay: (r) => r.out.trendDay, chopDay: (r) => r.out.chopDay };

function prep(sig, px, preset, tblFrom) {
  const rows = DT.buildRows(sig, px);
  const cuts = DT.applyQuantiles(rows, (r) => r.d < BASE, preset);
  const dayBy = new Map(sig.map((d) => [d.d, d]));
  const tbl = tblFrom || F.buildTables(rows.filter((r) => r.d < BASE).map((r) => r.f0), sig);
  for (const r of rows) for (const cp of DT.CPS) if (cp.m >= 690 && r.cp[cp.id]) { const g = F.rung(dayBy.get(r.d), r.f0, tbl, cp.m - 5); r.cp[cp.id].ft.rung = g ? `${r.f0.lean > 0 ? 'G' : 'R'}:${g}` : null; }
  return { rows, cuts, tbl };
}
const ndx = loadNDX();
const A = prep(ndx, null);
const rows = A.rows;
let nqRows = null;
if (SIGNAL === 'nq') nqRows = new Map(prep(loadNQ(), ndx, A.cuts, A.tbl).rows.map((r) => [r.d, r]));

// ---------- sparse one-hot design ----------
const keysOf = (r, cpId) => { const k = []; for (const [f, v] of Object.entries(r.st)) if (v != null) k.push(`${f}=${v}`); const c = r.cp[cpId]; if (c) for (const [f, v] of Object.entries(c.ft)) if (v != null) k.push(`${f}=${v}`); return k; };
function vocab(trainRows, cpId) { const n = new Map(); for (const r of trainRows) for (const k of keysOf(r, cpId)) n.set(k, (n.get(k) || 0) + 1); const v = new Map(); for (const [k, c] of n) if (c >= 30) v.set(k, v.size + 1); return v; }   // 0 = intercept
const rowIdx = (r, cpId, V) => { const a = [0]; for (const k of keysOf(r, cpId)) { const j = V.get(k); if (j) a.push(j); } return a; };

// ridge logistic by Newton steps on sparse binary rows (intercept unpenalised)
function fit(X, y, P, lambda) {
  const w = new Float64Array(P); const n = X.length;
  const mu = y.reduce((a, b) => a + b, 0) / n; w[0] = Math.log(mu / (1 - mu));
  for (let it = 0; it < 12; it++) {
    const g = new Float64Array(P), H = Array.from({ length: P }, () => new Float64Array(P));
    for (let i = 0; i < n; i++) {
      const xi = X[i]; let z = 0; for (const j of xi) z += w[j]; const p = 1 / (1 + Math.exp(-z)), s = Math.max(1e-6, p * (1 - p)), e = y[i] - p;
      for (const a of xi) { g[a] += e; const Ha = H[a]; for (const b of xi) Ha[b] += s; }
    }
    for (let j = 1; j < P; j++) { g[j] -= lambda * w[j]; H[j][j] += lambda; }
    // Cholesky solve H d = g
    const Lm = H; for (let j = 0; j < P; j++) { for (let k = 0; k < j; k++) { const f = Lm[j][k]; if (f) for (let i = j; i < P; i++) Lm[i][j] -= Lm[i][k] * f; } const d = Math.sqrt(Math.max(1e-12, Lm[j][j])); for (let i = j; i < P; i++) Lm[i][j] /= d; }
    const d = Float64Array.from(g); for (let i = 0; i < P; i++) { for (let k = 0; k < i; k++) d[i] -= Lm[i][k] * d[k]; d[i] /= Lm[i][i]; }
    for (let i = P - 1; i >= 0; i--) { for (let k = i + 1; k < P; k++) d[i] -= Lm[k][i] * d[k]; d[i] /= Lm[i][i]; }
    let mx = 0; for (let j = 0; j < P; j++) { w[j] += d[j]; mx = Math.max(mx, Math.abs(d[j])); }
    if (mx < 1e-5) break;
  }
  return w;
}
const predict = (w, xi) => { let z = 0; for (const j of xi) z += w[j]; return 1 / (1 + Math.exp(-z)); };
const logloss = (ps, ys) => -ps.reduce((a, p, i) => a + (ys[i] ? Math.log(Math.max(1e-9, p)) : Math.log(Math.max(1e-9, 1 - p))), 0) / ps.length;
function auc(ps, ys) { const idx = ps.map((p, i) => i).sort((a, b) => ps[a] - ps[b]); let rank = 0, pos = 0, i = 0; while (i < idx.length) { let j = i; while (j < idx.length && ps[idx[j]] === ps[idx[i]]) j++; const r = (i + j + 1) / 2; for (let k = i; k < j; k++) if (ys[idx[k]]) { rank += r; pos++; } i = j; } const neg = ys.length - pos; return pos && neg ? (rank - pos * (pos + 1) / 2) / (pos * neg) : NaN; }

const yOf = (t, cpId) => (DAY_T[t] ? (r) => (DAY_T[t](r) ? 1 : 0) : (r) => (r.cp[cpId].tg[t] ? 1 : 0));
function chooseLambda(cpId, t) {
  const tr = rows.filter((r) => r.d < BASE && r.cp[cpId]), V = vocab(tr, cpId), P = V.size + 1, y = yOf(t, cpId);
  const X = tr.map((r) => rowIdx(r, cpId, V)), Y = tr.map(y); let best = null;
  for (const lam of [30, 100, 300, 1000]) {
    let ll = 0; for (let f = 0; f < 4; f++) { const lo = Math.floor(f * tr.length / 4), hi = Math.floor((f + 1) * tr.length / 4); const w = fit(X.filter((_, i) => i < lo || i >= hi), Y.filter((_, i) => i < lo || i >= hi), P, lam); ll += logloss(X.slice(lo, hi).map((x) => predict(w, x)), Y.slice(lo, hi)); }
    if (!best || ll < best.ll) best = { lam, ll };
  }
  return best.lam;
}

// predictions: pred[cpId][t] = Map(date -> { wf, fx }) ; with --signal nq also { wfNq, fxNq }
const pred = {}, lamOf = {}, topW = {};
const years = [2020, 2021, 2022, 2023, 2024, 2025, 2026];
for (const cp of DT.CPS) {
  pred[cp.id] = {};
  const tlist = cp.m <= 630 ? [...TARGETS, ...Object.keys(DAY_T)] : TARGETS;
  for (const t of tlist) {
    const lam = chooseLambda(cp.id, t); lamOf[`${cp.id}/${t}`] = lam;
    const y = yOf(t, cp.id), m = new Map(); pred[cp.id][t] = m;
    const run = (trainRows, testRows, key) => {
      const V = vocab(trainRows, cp.id), w = fit(trainRows.map((r) => rowIdx(r, cp.id, V)), trainRows.map(y), V.size + 1, lam);
      for (const r of testRows) { const o = m.get(r.d) || {}; o[key] = predict(w, rowIdx(r, cp.id, V)); if (nqRows && nqRows.has(r.d) && nqRows.get(r.d).cp[cp.id]) o[`${key}Nq`] = predict(w, rowIdx(nqRows.get(r.d), cp.id, V)); m.set(r.d, o); }
      return { V, w };
    };
    const ok = rows.filter((r) => r.cp[cp.id]);
    for (const Y of years) run(ok.filter((r) => r.year < Y), ok.filter((r) => r.year === Y), 'wf');
    const fx = run(ok.filter((r) => r.d < SPLIT), ok.filter((r) => r.d >= SPLIT), 'fx');
    topW[`${cp.id}/${t}`] = [...fx.V.entries()].map(([k, j]) => [k, fx.w[j]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 12);
  }
  process.stderr.write(`${cp.id} fitted\n`);
}

// ---------- report ----------
const pct = (x) => (x == null || Number.isNaN(x) ? '—' : (100 * x).toFixed(1));
const money = (x) => (x < 0 ? '-$' : '$') + Math.abs(Math.round(x)).toLocaleString('en-US');
const L = [];
L.push(`# Day-type composite model — ${SIGNAL.toUpperCase()} signals, NDX outcomes`, '', `Generated ${new Date().toISOString().slice(0, 10)}. ${rows.length} NDX days. Walk-forward = each year 2020-2026 predicted from all earlier years; fixed = fitted before ${SPLIT}, scored from ${SPLIT}.`, '');
const KEY = SIGNAL === 'nq' ? ['wf', 'wfNq'] : ['wf'];
const evalSet = (cpId, t, key, filt) => { const y = yOf(t, cpId), ps = [], ys = [], rs = []; for (const r of rows) { const o = pred[cpId][t].get(r.d); if (!o || o[key] == null || !r.cp[cpId] || (filt && !filt(r, o))) continue; ps.push(o[key]); ys.push(y(r)); rs.push(r); } return { ps, ys, rs }; };

L.push('## 1. Can the outcome be ranked at all? (AUC: 0.50 = coin flip, 0.55 = weak, 0.60+ = useful)', '');
L.push(`| checkpoint | ${[...TARGETS, ...Object.keys(DAY_T)].map((t) => `${t} wf / fixed`).join(' | ')} |`, `|---|${[...TARGETS, ...Object.keys(DAY_T)].map(() => '---').join('|')}|`);
for (const cp of DT.CPS) L.push(`| ${cp.id} | ${[...TARGETS, ...Object.keys(DAY_T)].map((t) => { if (!pred[cp.id][t]) return '—'; const a = evalSet(cp.id, t, 'wf'), b = evalSet(cp.id, t, 'fx'); return `${auc(a.ps, a.ys).toFixed(3)} / ${auc(b.ps, b.ys).toFixed(3)}`; }).join(' | ')} |`);
L.push('');

if (SIGNAL === 'nq') {
  L.push('## 1b. Same models fed /NQ features vs NDX features, on the days both have (walk-forward AUC)', '', `| checkpoint | days | ${TARGETS.map((t) => `${t} NDX / NQ`).join(' | ')} |`, `|---|---|${TARGETS.map(() => '---').join('|')}|`);
  for (const cp of DT.CPS) { let n = 0; const cells = TARGETS.map((t) => { const a = evalSet(cp.id, t, 'wf', (r, o) => o.wfNq != null), b = evalSet(cp.id, t, 'wfNq'); n = a.ps.length; return `${auc(a.ps, a.ys).toFixed(3)} / ${auc(b.ps, b.ys).toFixed(3)}`; }); L.push(`| ${cp.id} | ${n} | ${cells.join(' | ')} |`); }
  L.push('');
}

// calibration by predicted bucket
function bucketTable(t, title, edges, key) {
  L.push(`## ${title}`, '', `Rows = the model's predicted probability; cells = realized hit rate (days). Walk-forward 2020-2026${key === 'wfNq' ? ', /NQ features' : ''}.`, '');
  const lab = edges.map((e, i) => (i === 0 ? `< ${pct(e)}` : `${pct(edges[i - 1])}-${pct(e)}`)).concat(`>= ${pct(edges[edges.length - 1])}`);
  L.push(`| checkpoint | base | ${lab.join(' | ')} |`, `|---|---|${lab.map(() => '---').join('|')}|`);
  for (const cp of DT.CPS) { if (!pred[cp.id][t]) continue; const { ps, ys } = evalSet(cp.id, t, key); const b = lab.map(() => [0, 0]); ps.forEach((p, i) => { let k = 0; while (k < edges.length && p >= edges[k]) k++; b[k][0]++; b[k][1] += ys[i]; });
    L.push(`| ${cp.id} | ${pct(ys.reduce((a, v) => a + v, 0) / ys.length)} | ${b.map(([n, h]) => (n >= 15 ? `${pct(h / n)} (${n})` : `— (${n})`)).join(' | ')} |`); }
  L.push('');
}
for (const key of KEY) {
  bucketTable('up', `2${key === 'wfNq' ? 'b' : ''}. Direction from the checkpoint price: P(close above it)`, [0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70], key);
  bucketTable('dnBig', `3${key === 'wfNq' ? 'b' : ''}. Big down from here (close 0.5+ sigma lower)`, [0.20, 0.25, 0.30, 0.35, 0.40, 0.50], key);
  bucketTable('upBig', `4${key === 'wfNq' ? 'b' : ''}. Big up from here (close 0.5+ sigma higher)`, [0.25, 0.30, 0.35, 0.40, 0.45, 0.50], key);
  bucketTable('trend', `5${key === 'wfNq' ? 'b' : ''}. Trend from here (close 1+ sigma away, either way)`, [0.25, 0.30, 0.35, 0.40, 0.45, 0.50, 0.60], key);
  bucketTable('chop', `6${key === 'wfNq' ? 'b' : ''}. Chop from here (close within 0.4 sigma)`, [0.15, 0.20, 0.25, 0.30, 0.35, 0.40], key);
}
bucketTable('trendDay', '7. Trend day (body >= 60% of the range), read at the early checkpoints', [0.20, 0.30, 0.40, 0.50, 0.60], 'wf');
bucketTable('chopDay', '8. Chop day (body <= 25% of the range), read at the early checkpoints', [0.15, 0.20, 0.25, 0.30, 0.35], 'wf');

// ---------- trade test ----------
const WF = 20 / 26000, DOLLARS = 2000;
function trade(cpId, key, margin, mode) {   // mode: 'model' | 'bull' | 'bear-only' | 'bull-only'
  const cp = DT.CPS.find((c) => c.id === cpId), fBull = cp.m < 720 ? 0.53 : 0.515, fBear = 1 - fBull;
  const out = [];
  for (const r of rows) { const o = pred[cpId].up.get(r.d); if (!o || o[key] == null || !r.cp[cpId]) continue;
    let dir = 0; if (mode === 'bull') dir = 1; else { if (o[key] >= fBull + margin && mode !== 'bear-only') dir = 1; else if (o[key] <= fBull - margin && mode !== 'bull-only') dir = -1; }
    if (!dir) { out.push({ r, pnl: 0, traded: false }); continue; }
    const P = r.cp[cpId].P, W = P * WF, v = (pay(dir, P, W, r.settle) - (dir > 0 ? fBull : fBear) * W) / W;
    out.push({ r, pnl: v * DOLLARS, traded: true, dir, win: v > 0 }); }
  return out;
}
const stats = (o) => { const t = o.filter((x) => x.traded), tot = o.reduce((a, x) => a + x.pnl, 0); let eq = 0, pk = 0, dd = 0; for (const x of o) { eq += x.pnl; pk = Math.max(pk, eq); dd = Math.min(dd, eq - pk); }
  return { days: o.length, trades: t.length, bulls: t.filter((x) => x.dir > 0).length, win: t.length ? t.filter((x) => x.win).length / t.length : NaN, perTrade: t.length ? tot / t.length : 0, perDay: tot / o.length, total: tot, dd }; };
for (const key of KEY) {
  L.push(`## 9${key === 'wfNq' ? 'b' : ''}. Trade test — direction model vs always-bull, walk-forward 2020-2026${key === 'wfNq' ? ' (/NQ features)' : ''}`, '', 'One 20-wide centred debit spread per checkpoint per day, held to the close. $/day is over ALL days (no-trade days count as $0).', '');
  L.push('| checkpoint | rule | trades | % bull | win % | $ / trade | $ / day | total | max drawdown |', '|---|---|---|---|---|---|---|---|---|');
  for (const cp of DT.CPS) for (const [name, mg, mode] of [['always bull', 0, 'bull'], ['model, any edge', 0, 'model'], ['model, edge >= 3 pts', 0.03, 'model'], ['model, edge >= 6 pts', 0.06, 'model'], ['model, edge >= 10 pts', 0.10, 'model'], ['bear side only, edge >= 6', 0.06, 'bear-only'], ['bull side only, edge >= 6', 0.06, 'bull-only']]) {
    const s = stats(trade(cp.id, key, mg, mode)); L.push(`| ${cp.id} | ${name} | ${s.trades} | ${pct(s.bulls / Math.max(1, s.trades))} | ${pct(s.win)} | ${money(s.perTrade)} | ${money(s.perDay)} | ${money(s.total)} | ${money(s.dd)} |`);
  }
  L.push('');
  L.push(`### 9${key === 'wfNq' ? 'b' : ''}.1 By year — "model, edge >= 6 pts" ($ total / trades / win %), with always-bull $ total in brackets`, '', `| checkpoint | ${years.join(' | ')} |`, `|---|${years.map(() => '---').join('|')}|`);
  for (const cp of DT.CPS) { const o = trade(cp.id, key, 0.06, 'model'), b = trade(cp.id, key, 0, 'bull');
    L.push(`| ${cp.id} | ${years.map((Y) => { const s = stats(o.filter((x) => x.r.year === Y)), sb = stats(b.filter((x) => x.r.year === Y)); return s.days ? `${money(s.total)} / ${s.trades} / ${pct(s.win)} (${money(sb.total)})` : '—'; }).join(' | ')} |`); }
  L.push('');
  // combined book: the mid-morning-to-early-afternoon checkpoints together
  for (const set of [['10:31', '11:00', '11:30', '12:00', '13:00'], ['09:46', '10:01', '10:31', '11:30'], DT.CPS.map((c) => c.id)]) {
    L.push(`### Combined book: ${set.join(', ')}`, '', '| rule | trades | win % | $ / trade | $ / day | total | max drawdown | worst year | years positive |', '|---|---|---|---|---|---|---|---|---|');
    for (const [name, mg, mode] of [['always bull', 0, 'bull'], ['model, any edge', 0, 'model'], ['model, edge >= 3 pts', 0.03, 'model'], ['model, edge >= 6 pts', 0.06, 'model'], ['model, edge >= 10 pts', 0.10, 'model']]) {
      const byD = new Map(); let tr = 0, wn = 0;
      for (const id of set) for (const x of trade(id, key, mg, mode)) { byD.set(x.r.d, (byD.get(x.r.d) || 0) + x.pnl); if (x.traded) { tr++; if (x.win) wn++; } }
      const ds = [...byD.keys()].sort(); let eq = 0, pk = 0, dd = 0; const yr = {}; for (const d of ds) { eq += byD.get(d); pk = Math.max(pk, eq); dd = Math.min(dd, eq - pk); yr[d.slice(0, 4)] = (yr[d.slice(0, 4)] || 0) + byD.get(d); }
      const ys = Object.entries(yr).sort((a, b) => a[1] - b[1]);
      L.push(`| ${name} | ${tr} | ${pct(wn / Math.max(1, tr))} | ${money(eq / Math.max(1, tr))} | ${money(eq / ds.length)} | ${money(eq)} | ${money(dd)} | ${ys[0][0]} ${money(ys[0][1])} | ${ys.filter((y) => y[1] > 0).length} / ${ys.length} |`);
    }
    L.push('');
  }
}
L.push('## 10. What the direction model leans on (largest weights, fixed-split fit; + = more likely to close above the checkpoint price)', '');
for (const cp of DT.CPS) L.push(`- **${cp.id}** (ridge ${lamOf[`${cp.id}/up`]}): ${topW[`${cp.id}/up`].map(([k, w]) => `${k} ${w >= 0 ? '+' : ''}${w.toFixed(2)}`).join(', ')}`);
L.push('', '## 11. What the big-down and trend models lean on', '');
for (const cp of DT.CPS) L.push(`- **${cp.id}** dnBig: ${topW[`${cp.id}/dnBig`].slice(0, 8).map(([k, w]) => `${k} ${w >= 0 ? '+' : ''}${w.toFixed(2)}`).join(', ')}`, `- **${cp.id}** trend: ${topW[`${cp.id}/trend`].slice(0, 8).map(([k, w]) => `${k} ${w >= 0 ? '+' : ''}${w.toFixed(2)}`).join(', ')}`);
L.push('');
fs.writeFileSync(OUT, L.join('\n'));
console.log(`wrote ${OUT}`);
