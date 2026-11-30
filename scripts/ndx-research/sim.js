'use strict';
// Checkpoint debit-spread simulator (the user's 2026-11-30 design). Standalone: no candle-spread signals, covers
// or hedges from the live engine.
//
// At each checkpoint: pick a direction (rule), optionally wait for a confirmation bar, buy a debit spread CENTRED on
// the entry price (cATM) at f x width, and optionally cover it into a tent by buying the opposite cATM spread,
// centred where price reaches the cover level, at fc x width. Everything settles at the official close.
//
// PRICING MODEL: a cATM vertical at a fixed fraction of width; with p.fBull/fBear(/Late) the fraction is by side and
// time (real-chain calibration 2026-11-30: centred call spreads 0.52-0.545 W, put spreads 0.455-0.49 W, both nearer
// 0.50 after noon). The real-chain calibration (fill-calibration.js)
// sets f by side and time. Held to settle, the open's payoff is exact from the close; only the two prices are
// assumed.
//   bull centred X: clamp(close - (X - W/2), 0, W)        bear centred X: clamp((X + W/2) - close, 0, W)
const F = require('./features');

const pay = (dir, X, W, close) => (dir > 0 ? Math.max(0, Math.min(W, close - (X - W / 2))) : Math.max(0, Math.min(W, X + W / 2 - close)));

// 5m Bollinger (20, 2 pop) mid per bar, continuous across sessions (handoff intraday definition).
function annotateBB(days) {
  const win = [];
  for (const d of days) for (const b of d.bars) {
    win.push(b.c); if (win.length > 20) win.shift();
    b.bbMid = win.length === 20 ? win.reduce((a, x) => a + x, 0) / 20 : null;
  }
}

// direction rules — return +1 / -1 / 0 (0 = no trade)
function makeRules(tbl, trainF) {
  // entry-anchored: sign of the TRAIN median of (close - entry) for this checkpoint condition
  const keyOf = { '09:31 open': (f) => f.zp, '09:46 c1': (f) => f.cell, '10:01 c2': (f) => f.seq, '10:31 hour': (f) => f.hcell, '11:30 ladder': (f) => f.r1130 && `${f.lean > 0 ? 'G' : 'R'}:${f.r1130}`, '12:00 ladder': (f) => f.r1200 && `${f.lean > 0 ? 'G' : 'R'}:${f.r1200}` };
  const anch = {};
  for (const cp of F.CHECKPOINTS) {
    const g = new Map();
    for (const x of trainF) { const k = keyOf[cp.id](x); if (k == null) continue; if (!g.has(k)) g.set(k, []); g.get(k).push(x.close / cp.price(x) - 1); }
    anch[cp.id] = {}; for (const [k, v] of g) if (v.length >= 20) anch[cp.id][k] = F.q(v, 0.5);
  }
  return {
    median: (cp, x, E) => { const row = cp.row(tbl, x); if (!row || row.n < 15) return 0; return Math.sign(x.o * (1 + row.p50 / 100) - E) || 1; },
    anchored: (cp, x) => { const m = anch[cp.id][keyOf[cp.id](x)]; return m == null ? 0 : Math.sign(m) || 1; },
    bull: () => 1,
    bear: () => -1,
    target: (cp, x) => { const row = cp.row(tbl, x); return row && row.n >= 15 ? x.o * (1 + row.p50 / 100) : null; },
  };
}

// one day. sig = the day whose candles drive decisions (NDX or NQ); px = the NDX day (entry, covers, settle).
// p: { cps:[ids], rule, confirm:'none'|'break'|'bbhalf'|'both', maxWait (bars), W (% of price), f, fc,
//      cover:'none'|'width'|'target'|'both2', resting:boolean }
function simDay(sig, px, fx, rules, p) {
  const trades = [];
  const pxAt = new Map(px.bars.map((b) => [b.m, b]));
  const sigBars = sig.bars;
  const W = px.open * p.W;
  for (const cp of F.CHECKPOINTS) {
    if (!p.cps.includes(cp.id)) continue;
    const E0 = cp.price(fx);
    const dir = rules[p.rule](cp, fx, E0); if (!dir) continue;
    // confirmation: scan bars that START at or after the checkpoint minute (the checkpoint bar itself has closed)
    let entryM = cp.m - 5;   // the bar whose close is the checkpoint price
    if (p.confirm !== 'none') {
      let ok = false;
      for (let i = 0; i < sigBars.length; i++) {
        const b = sigBars[i]; if (b.m < cp.m - 5) continue; if (b.m > cp.m - 5 + 5 * p.maxWait) break;
        const prev = sigBars[i - 1]; if (!prev) continue;
        const brk = dir > 0 ? b.c > prev.h : b.c < prev.l;
        const half = b.bbMid != null && (dir > 0 ? b.c > b.bbMid : b.c < b.bbMid);
        if ((p.confirm === 'break' && brk) || (p.confirm === 'bbhalf' && half) || (p.confirm === 'both' && brk && half)) { ok = true; entryM = b.m; break; }
      }
      if (!ok) continue;
    }
    const eb = pxAt.get(entryM); if (!eb) continue;
    const E = eb.c;
    const T = rules.target(cp, fx);
    const fOf = (d, m) => (p.fBull == null ? p.f : (d > 0 ? (m < 720 ? p.fBull : p.fBullLate) : (m < 720 ? p.fBear : p.fBearLate)));
    const legs = [{ dir, X: E, cost: fOf(dir, entryM) * W, coverable: p.cover !== 'none' }];
    if (p.cover === 'both2') legs.push({ dir, X: E, cost: fOf(dir, entryM) * W, coverable: false });
    for (const leg of legs) {
      let coverAt = null;
      if (leg.coverable) {
        const dist = p.cover === 'target' ? (T != null && dir * (T - E) > 0 ? Math.abs(T - E) : null) : W;
        if (dist != null) {
          const L = E + dir * Math.max(dist, p.minCoverDist ? W : 0);
          for (const b of px.bars) {
            if (b.m <= entryM) continue;
            const hit = p.resting ? (dir > 0 ? b.h >= L : b.l <= L) : (dir > 0 ? b.c >= L : b.c <= L);
            if (hit) { coverAt = { X: p.resting ? L : b.c, m: b.m }; break; }
          }
        }
      }
      let v = pay(dir, E, W, px.settle) - leg.cost, floor = -leg.cost;
      if (coverAt) {
        const fc = p.fBull == null ? p.fc : fOf(-dir, coverAt.m);
        v += pay(-dir, coverAt.X, W, px.settle) - fc * W;
        // worst-case settle of the tent: scan closes across the payoff's kinks
        const ks = [E - W, E - W / 2, E + W / 2, coverAt.X - W / 2, coverAt.X + W / 2, E + W * 3, E - W * 3, coverAt.X + 3 * W, coverAt.X - 3 * W];
        floor = Math.min(...ks.map((s) => pay(dir, E, W, s) + pay(-dir, coverAt.X, W, s))) - leg.cost - fc * W;
      }
      trades.push({ cp: cp.id, dir, E, pnlW: v / W, floorW: floor / W, covered: !!coverAt });
    }
  }
  return trades;
}

module.exports = { simDay, makeRules, annotateBB, pay };
