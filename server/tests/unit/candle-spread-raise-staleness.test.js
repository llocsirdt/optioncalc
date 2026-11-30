'use strict';
// A WORKING RAISE EXPIRES ON STALENESS, WITH A 30-MINUTE BACKSTOP (user, 2026-11-29). Replaces the 10-minute TTL
// (09-15, "two candles"), inside which a raise above ~$1.70 could never walk up to its mid.
// Pins (live trader):
//   - right after placement the recheck still wants it (same book, same gates) -> kept, nothing changed
//   - once the book no longer wants it (here: the book is gone, so there is no valley) -> raise-stale, then retired
//     by resolvePendingHedges WITHOUT filling, even if its mark is at its limit
//   - a raise still wanted is NOT expired at 11 minutes (old TTL) but IS at 31 (backstop)
//   - wings / offsets keep the 10-minute TTL
const T = require('../../src/candle-spread/trader');
const fx = require('./fixtures/floor-raise-2026-10-05-1535.json');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const strikeMap = new Map(fx.strikes.map((s) => [s.strike, s]));
const getLeg = (t, k) => { const s = strikeMap.get(k); const q = s && s[t === 'C' ? 'call' : 'put']; return q && q.mid != null ? { ...q, symbol: `NDX_${t}${k}` } : null; };
const A = { '15m': { bbupper: fx.underlying * 1.003, bblower: fx.underlying * 0.997, close: fx.underlying } };
const cfg = { floorRaise: true, floorRaiseMinRatio: 2, spreadWidth: 10, strikeIncrement: 10, tickIncrement: 0.05, quantity: 1, floorRaiseRecheck: true };
const fresh = () => ({ positions: JSON.parse(JSON.stringify(fx.book)), realizedPnl: 0, cashDeployed: 0 });
const t0 = Date.parse(fx.time);
const deps = (now) => ({ getLeg, underlying: fx.underlying, A, nowMs: now, strikeIncrement: 10, placeOrder: async () => ({ orderId: 'x' }) });
const working = (st) => st.positions.filter((p) => p.filled === false && p.pendingHedge && p.pendingHedge.kind === 'raise' && !p.expired);
(async () => {
  {
    const st = fresh(); const d = [];
    const n = await T.raiseFloor(st, cfg, deps(t0), d, '10/05 15:35');
    ok(n > 0 && working(st).length > 0, `a raise is placed (${n})`);
    const d2 = [];
    ok(await T.recheckWorkingRaises(st, cfg, deps(t0 + 60000), d2, '10/05 15:36') === 0 && !working(st).some((p) => p.pendingHedge.staleAt), 'right after placement the same book still wants it');
    // the book changes: every real position is gone, so there is no valley left to lift
    st.positions = st.positions.filter((p) => p.filled === false);
    const d3 = [];
    ok(await T.recheckWorkingRaises(st, cfg, deps(t0 + 120000), d3, '10/05 15:37') > 0 && d3.some((x) => x.action === 'raise-stale' && x.why), `book changed -> raise-stale with a reason (${(d3.find((x) => x.action === 'raise-stale') || {}).why})`);
    const w = working(st)[0];
    const d4 = [];
    const leg = (l) => getLeg(l.type, l.strike);
    const mark = w.legs.reduce((a, l) => a + (l.side === 'long' ? 1 : -1) * leg(l).mid, 0);
    w.pendingHedge.limit = Math.max(w.pendingHedge.limit, mark + 5);   // fillable on price alone
    T.resolvePendingHedges(st, cfg, { ...deps(t0 + 150000) }, d4);
    ok(d4.some((x) => x.action === 'raise-expire' && x.stale) && !d4.some((x) => x.action === 'raise-fill'), 'a stale raise is retired, NOT filled, even at a fillable price');
  }
  {
    const st = fresh(); await T.raiseFloor(st, cfg, deps(t0), [], '10/05 15:35');
    for (const p of working(st)) p.pendingHedge.limit = 0.01;   // never fills on price
    const d11 = []; T.resolvePendingHedges(st, cfg, deps(t0 + 11 * 60000), d11);
    ok(!d11.some((x) => x.action === 'raise-expire'), 'still wanted: NOT expired at 11 minutes (the old TTL)');
    const d31 = []; T.resolvePendingHedges(st, cfg, deps(t0 + 31 * 60000), d31);
    ok(d31.some((x) => x.action === 'raise-expire' && !x.stale), 'expired by the 30-minute backstop');
  }
  {
    const st = { positions: [{ id: 'w1', side: 'wing', filled: false, legs: [{ side: 'long', type: 'C', strike: fx.underlying + 50 - (fx.underlying % 10) }],
      pendingHedge: { kind: 'wing', limit: 0.01, placedEpoch: t0 }, quantity: 1 }], realizedPnl: 0, cashDeployed: 0 };
    const d = []; T.resolvePendingHedges(st, cfg, deps(t0 + 11 * 60000), d);
    ok(d.some((x) => x.action === 'wing-expire'), 'a wing keeps the 10-minute TTL');
  }
  // VALIDATED MARK + WALK (user, 2026-11-29): the hedge is judged and worked at min(direct mid, width - opposite spread)
  {
    const FR = require('../../src/candle-spread/floor-raise');
    const tw = FR.parityTwin([{ side: 'long', type: 'C', strike: 100 }, { side: 'short', type: 'C', strike: 110 }]);
    ok(tw && tw.offset === 10 && tw.legs[0].type === 'P', 'a bull call spread validates against the put spread: fair = width - bear put mark');
    const walk = T.walkCfg({ floorRaiseWalk: true });
    for (const [start, ceil] of [[0.6, 1.55], [1.2, 3.0], [2.4, 6.0]]) {
      const step = T.walkStepFor(walk, start, ceil, 0.05);
      const steps = Math.ceil((ceil - start) / step - 1e-9);
      ok(steps * walk.stepSec <= 8 * 60 && step >= 0.05, `walk ${start} -> ${ceil}: step ${step} reaches the mark in ${steps} min (<= 8)`);
    }
    // placement uses the validated mark: a chain whose direct call-spread mid is inflated but whose put spread says less
    const st = fresh(); const d = [];
    await T.raiseFloor(st, { ...cfg, floorRaiseWalk: true }, deps(t0), d, '10/05 15:35');
    const ph = working(st).map((p) => p.pendingHedge)[0];
    ok(ph && ph.walkStepDollars > 0 && ph.walkStart <= ph.ceiling, `a walking raise carries its own step (${ph && ph.walkStepDollars}) toward its ceiling (${ph && ph.ceiling})`);
    const all = st.positions.filter((p) => p.pendingHedge && p.pendingHedge.directMid != null).map((p) => p.pendingHedge);
    ok(all.length && all.every((h) => h.quotedMid <= h.directMid + 1e-9 && (h.parityMid == null || h.parityMid <= 0 || Math.abs(h.quotedMid - Math.min(h.directMid, h.parityMid)) < 0.011)),
      `the raise is judged at min(direct, parity) (${all.map((h) => `${h.directMid}/${h.parityMid}->${h.quotedMid}`).join(' ')})`);
    ok(all.some((h) => h.parityMid != null && h.parityMid < h.directMid), 'on this real chain parity lowered at least one hedge price');
  }
  // the recheck is OFF unless asked for (user, 2026-11-29): the 30-minute backstop alone
  {
    const st = fresh(); await T.raiseFloor(st, cfg, deps(t0), [], '10/05 15:35');
    st.positions = st.positions.filter((p) => p.filled === false);
    ok(await T.recheckWorkingRaises(st, { ...cfg, floorRaiseRecheck: undefined }, deps(t0 + 120000), [], '10/05 15:37') === 0, 'recheck off by default: nothing is marked stale');
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL: threw ->', e && e.stack); process.exit(1); });
