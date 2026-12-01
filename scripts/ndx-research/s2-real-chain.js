#!/usr/bin/env node
'use strict';
// S2 / S1 on the real-chain days with REAL mids (2026-11-30): at each checkpoint snapshot, the side chosen on train
// (sweep2's S1 rule), a W=20 vertical whose centre is nearest entry + dir*beta*sigma_chain; cost = its real mid,
// payoff at the official settle. Also prices the SAME spread with the historical model (pricing.js) so the model's
// bias in this period is visible.
const fs = require('fs'), path = require('path');
const { loadNDX } = require('./load'); const F = require('./features'); const PR = require('./pricing');
const ROOT = path.join(__dirname, '..', '..');
const cal = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/analysis/ndx-research/fill-calibration.json'), 'utf8'));
const days = loadNDX(); const by = new Map(days.map((d) => [d.d, d]));
const all = days.map(F.dayFeatures).filter(Boolean); const tr = all.filter((f) => f.d < '2023-01-01');
const tbl = F.buildTables(tr, days); for (const x of tr) { x.r1130 = F.rung(by.get(x.d), x, tbl, 685); x.r1200 = F.rung(by.get(x.d), x, tbl, 715); }
const keyOf = { '09:46 c1': (f) => f.cell, '10:01 c2': (f) => f.seq, '10:31 hour': (f) => f.hcell, '11:30 ladder': (f) => f.r1130 && `${f.lean > 0 ? 'G' : 'R'}:${f.r1130}`, '12:00 ladder': (f) => f.r1200 && `${f.lean > 0 ? 'G' : 'R'}:${f.r1200}` };
const CPS = F.CHECKPOINTS.filter((c) => keyOf[c.id]);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const side = {};
for (const cp of CPS) { side[cp.id] = {}; const g = new Map(); for (const x of tr) { const k = keyOf[cp.id](x); if (k == null) continue; if (!g.has(k)) g.set(k, []); g.get(k).push(x); }
  for (const [k, xs] of g) { if (xs.length < 60) continue; let eb = 0; for (const x of xs) { const E = cp.price(x), W = 20 * E / 26000; eb += clamp(x.close - (E - W / 2), 0, W) / W - PR.frac('bull', 0); } side[cp.id][k] = eb >= 0 ? 1 : -1; } }
const etMin = (iso) => { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso)); const o = {}; for (const x of p) o[x.type] = +x.value; return (o.hour % 24) * 60 + o.minute; };
const res = {}; const add = (k, v) => { (res[k] = res[k] || []).push(v); };
for (const f of cal.filesUsed) {
  const d = by.get(f.date); if (!d || f.date === '2026-11-27') continue;
  const fx = F.dayFeatures(d); if (!fx) continue; fx.r1130 = F.rung(d, fx, tbl, 685); fx.r1200 = F.rung(d, fx, tbl, 715);
  const rows = cal.rows.filter((r) => r.date === f.date);
  const run = JSON.parse(fs.readFileSync(path.join(ROOT, 'candle-spread-archive', path.basename(f.file)), 'utf8'));
  const evs = (run.events || []).filter((e) => e.chainSnapshot);
  for (const cp of CPS) {
    const k = keyOf[cp.id](fx); const dir = k != null && side[cp.id][k]; if (!dir) continue;
    const row = rows.filter((r) => Math.abs(r.etMin - cp.m) <= 3).sort((a, b) => Math.abs(a.etMin - cp.m) - Math.abs(b.etMin - cp.m))[0]; if (!row) continue;
    const ev = evs.find((e) => Math.abs(etMin(e.time) - Math.round(row.etMin)) <= 0 ); if (!ev) continue;
    const S = row.spot, sg = row.sigmaPts, sm = PR.sigmaPts(S, f.date, cp.m);
    const st = new Map(ev.chainSnapshot.strikes.filter((s) => s.call && s.put && s.call.mid > 0 && s.put.mid > 0).map((s) => [s.strike, s]));
    for (const beta of [0, 0.25, 0.5, 0.75]) {
      const want = S + dir * beta * sg; let bestK = null;
      for (const K of st.keys()) { if (!st.has(K + 20)) continue; const c = K + 10; if (bestK == null || Math.abs(c - want) < Math.abs(bestK + 10 - want)) bestK = K; }
      if (bestK == null || Math.abs(bestK + 10 - want) > 10) continue;
      const lo = st.get(bestK), hi = st.get(bestK + 20);
      const mid = dir > 0 ? lo.call.mid - hi.call.mid : hi.put.mid - lo.put.mid; if (!(mid > 0)) continue;
      const pay = dir > 0 ? clamp(d.settle - bestK, 0, 20) : clamp(bestK + 20 - d.settle, 0, 20);
      const model = sm ? PR.vertical(dir, bestK + 10, 20, S, sm) : null;
      add(`b${beta}`, { date: f.date, pnl: (pay - mid) * 100, real: mid, model, dir });
    }
  }
}
console.log('| placement | trades | days | real-mid P&L total $ | per trade $ | model cost - real cost, mean $ (+ = model dearer) | bull/bear trades |\n|---|---|---|---|---|---|---|');
for (const [k, v] of Object.entries(res)) {
  const tot = v.reduce((a, x) => a + x.pnl, 0), mb = v.filter((x) => x.model != null);
  console.log(`| centre ${k.slice(1)} sigma OTM | ${v.length} | ${new Set(v.map((x) => x.date)).size} | ${Math.round(tot).toLocaleString()} | ${Math.round(tot / v.length)} | ${(100 * mb.reduce((a, x) => a + x.model - x.real, 0) / mb.length).toFixed(0)} | ${v.filter((x) => x.dir > 0).length}/${v.filter((x) => x.dir < 0).length} |`);
}
