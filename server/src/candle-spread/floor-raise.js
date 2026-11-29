'use strict';
// FLOOR RAISE — the shared planner for the user's standing policy (2026-10-05/06): ALWAYS raise the floor
// when it is cheap to, whether it is negative or already positive, trading a little profit potential for
// a higher floor or locked-in profit. Shared by the backtest (backtest-v6-5m.js) and the live trader so the
// two plan the same structures against the same objective; only the PRICES differ (Black-Scholes with the
// skew correction there, real chain mids here).
//
// The rules, exactly as the user set them:
//   - Search everything near the money: single longs, verticals and flies one and two strikes wide (10/20 on the
//     10-pt grid, 25/50 on a 25-pt one — candidates() takes the grid as `incr`), puts
//     and calls, across [spot - band, spot + band] where band = sigmas x the expected remaining move.
//   - Score = NET lift of the BAND floor (the min P&L the market can plausibly reach, after paying) per
//     dollar spent. Buy the best while it clears minRatio — "risk $500 to raise the floor by at least $500"
//     is ratio 1; the 765-day sweep chose 2 (most locked-profit days, closing floor +$286 fleet-wide).
//   - NEVER TRADE A LOCKED PROFIT FOR A POSSIBLE LOSS: if the book's GLOBAL floor is >= 0, a hedge that
//     would push it below zero anywhere (outside the scored band included) is refused.
//
// Pure: callers pass the book's settlement P&L at the sample points, a structure pricer, and a global-floor
// evaluator. Payoffs are exact at settlement (piecewise-linear, kinks only at strikes).

// Sample points. The BAND [lo, hi] is where valleys are targeted and candidates are built; `bookStrikes`
// (optional) extends the SCORING grid to one strike past the book's outermost strikes, so a valley's outward
// region runs to the true tail of the curve rather than stopping at the band edge (an offset spread lifts the
// whole tail; a fly does not — the difference only shows if the tail is measured).
function samplePoints(spot, band, incr, bookStrikes) {
  const lo = Math.floor((spot - band) / incr) * incr, hi = Math.ceil((spot + band) / incr) * incr;
  let a = lo, b = hi;
  if (bookStrikes && bookStrikes.length) {
    a = Math.min(lo, Math.floor(Math.min(...bookStrikes) / incr) * incr - incr);
    b = Math.max(hi, Math.ceil(Math.max(...bookStrikes) / incr) * incr + incr);
  }
  const xs = [];
  for (let x = a; x <= b; x += incr) xs.push(x);
  // Every book strike is a kink of the payoff, so it is sampled exactly. On a uniform grid they are already in xs; on
  // a sparse day (2026-11-05) a 25-pt sample would step over the 10-pt strikes of positions opened earlier and misread
  // the floor between them.
  if (bookStrikes && bookStrikes.length) {
    const have = new Set(xs);
    const extra = bookStrikes.filter((k) => Number.isFinite(k) && k >= a && k <= b && !have.has(k));
    if (extra.length) { xs.push(...new Set(extra)); xs.sort((p, q) => p - q); }
  }
  return { lo, hi, xs };
}

// Every candidate structure with a strike in [lo, hi]. A fly carries its body twice (one leg per contract);
// order builders merge duplicate legs into quantity 2.
function candidates(lo, hi, incr) {
  const out = [];
  for (let K = lo; K <= hi; K += incr) for (const T of ['P', 'C']) {
    const L = (k) => ({ side: 'long', type: T, strike: k }), S = (k) => ({ side: 'short', type: T, strike: k });
    const dir = T === 'P' ? -1 : 1;   // a put spread's short leg sits BELOW its long; a call spread's above
    out.push({ kind: 'long', legs: [L(K)] });
    for (const w of [incr, 2 * incr]) {   // one and two strikes: 10/20 on the 10-pt grid, 25/50 on a 25-pt one (2026-11-05)
      out.push({ kind: 'vertical', legs: [L(K), S(K + dir * w)] });
      out.push({ kind: 'fly', legs: [L(K - w), S(K), S(K), L(K + w)] });
    }
  }
  return out;
}

// VALLEY-SIZED STRUCTURES (2026-10-07). The fixed menu above (1-2 strike wings) cannot cover a WIDE valley:
// v7-10 at 13:50 had a flat 60-point stretch (31060-31120) at -1,538, and the best fly lifted one point of it
// and sank the rest by its premium. The user's rule: size the fly / condor to the valley AND look a strike or
// two WIDER, so the cost is absorbed by the rising profit slope beyond the valley's edges.
//   condor: shorts at the valley edges pushed out 0/1/2 strikes, wings 1 or 2 strikes beyond them
//   fly:    body at each strike in the valley, wings reaching the far edge + 0/1/2 strikes
// Both put and call forms (same payoff, different quotes). Generated from the CURRENT curve, so a caller
// re-asks after each structure it buys. Only valleys that touch the band [lo, hi] are sized.
function valleyCandidates(xs, base, incr, lo, hi) {
  const out = [], seen = new Set();
  const snapDn = (x) => Math.floor(x / incr + 1e-9) * incr, snapUp = (x) => Math.ceil(x / incr - 1e-9) * incr;
  const add = (kind, legs) => {
    const k = legs.map((l) => l.side[0] + l.type + l.strike).join(' ');
    if (!seen.has(k)) { seen.add(k); out.push({ kind, legs, sized: true }); }
  };
  // SPANS, not just single valleys: a "wide valley" is often several adjacent lows at the same depth split by
  // small bumps where earlier tents pay (v7-10 13:50: 31050-31080, 31100, 31120, all at -1,538). A structure
  // sized to one of them lifts it and sinks the others by its premium; the one that helps spans them all.
  // So each valley is also joined with the next one or two.
  const vs = valleys(base).filter((v) => !((lo != null && xs[v.b] < lo) || (hi != null && xs[v.a] > hi)));
  const spans = [];
  for (let i = 0; i < vs.length; i++) for (let j = i; j < Math.min(vs.length, i + 3); j++) spans.push({ a: vs[i].a, b: vs[j].b });
  for (const v of spans) {
    const a = snapDn(xs[v.a]), b = snapUp(xs[v.b]);
    for (const T of ['P', 'C']) {
      const L = (k) => ({ side: 'long', type: T, strike: k }), S = (k) => ({ side: 'short', type: T, strike: k });
      for (let e = 0; e <= 2; e++) {
        const s1 = a - e * incr, s2 = b + e * incr;
        if (s2 > s1) for (const w of [incr, 2 * incr]) add('condor', [L(s1 - w), S(s1), S(s2), L(s2 + w)]);
        for (let c = a; c <= b; c += incr) {
          const w = Math.max(c - a, b - c) + e * incr;
          if (w >= incr) add('fly', [L(c - w), S(c), S(c), L(c + w)]);
        }
      }
    }
  }
  return out;
}
// NEAR THE CAP THE TRADE CHANGES (user, 2026-10-07). With the book floor within nearCapFrac x W of -lossMax the
// governor is blocking (or about to block) opens, so a hedge that lifts the floor buys back the strategy's ability
// to trade, not just insurance — the ratio can drop to nearCapRatio (default 1:1). One hard condition replaces the
// lost margin: in that mode the hedge may NOT lower the book's global floor at all (floorMin = gNow).
// Returns { minRatio, floorMin, nearCap } for the caller to pass to pickBestMulti.
function capAwareRatio({ minRatio, floorMin, gNow, lossMax, width, nearCapFrac, nearCapRatio }) {
  if (nearCapFrac == null || !(lossMax > 0) || !(width > 0) || gNow == null) return { minRatio, floorMin, nearCap: false, globalRatio: null };
  const near = -gNow >= lossMax - nearCapFrac * width * 100;
  if (!near) return { minRatio, floorMin, nearCap: false, globalRatio: null };
  return { minRatio: 0, globalRatio: nearCapRatio != null ? nearCapRatio : 1, floorMin: floorMin != null ? Math.max(floorMin, gNow) : gNow, nearCap: true };
}

// STRUCTURE PRICE SANITY (2026-10-08). The 2-leg quote gates do not cover 4-leg structures, and the valley-sized
// menu reaches deep-ITM strikes whose quotes go stale: v7-10 12:00 placed a C30670/30680/31000/31010 condor at
// \$0.75 (mid 0.65) with NDX inside its 320-point body. Benchmark = the structure's EXPECTED payoff under a
// deliberately WIDE normal around spot (sigma = max(2 x the expected-move sigma, 40 pts)): wide on purpose, so a
// peaked fly is not over-valued (the user's 10-05 fly at \$2.93 passes) while a wide plateau priced at a fraction
// of its value is caught. Refused: mid above the most it can pay, or below minFrac x that expected payoff.
// OPEN-ENDED STRUCTURES (2026-11-28 fix). A payoff is piecewise linear, so its maximum is at a strike, at 0, or
// it is unbounded above the top strike (net long calls). The old check sampled spot, the strikes and ONE point past
// the outer strikes, so a naked long call "could ever pay" 1 point and every OTM naked raise/wing above ~$0.05 was
// refused (51k refusals 11-13..11-25; the 11-17 +26880C/+26910C the backtest bought settled +$20.8k). Now:
//   - unbounded above -> no max-pay cap; long puts are capped exactly at their value at 0;
//   - the expected-payoff floor uses the HONEST sigma for an open-ended shape. The wide sigma exists so a peaked fly
//     is not over-valued; on a convex naked leg it does the opposite (26910C at $1.99, spot 26891: wide EV 8.22 ->
//     refused; honest sigma 30 -> EV 4.79, passes).
function structureQuoteSane(legs, mid, spot, { sigmaPts, minFrac = 0.35 } = {}) {
  if (!(mid > 0) || !(spot > 0)) return { ok: true };
  const ks = legs.map((l) => l.strike);
  const top = Math.max(...ks);
  const openEnded = payoff(legs, top + 1000, 1) > payoff(legs, top, 1) + 1e-9;
  if (!openEnded) {
    const maxPay = Math.max(...[0, spot, ...ks].map((x) => payoff(legs, x, 1))) / 100;
    if (mid > maxPay + 0.05) return { ok: false, reason: `mid ${mid} above the most it can ever pay (${maxPay})` };
  }
  // PEAKED vs MONOTONE (2026-11-29). The wide sigma exists so a PEAKED shape (a fly / condor, whose payoff falls on
  // both sides) is not over-valued. On a MONOTONE shape (a single leg or a vertical) it does the opposite: it fattens
  // the tail the shape pays in and refuses fair OTM quotes (7,927 "far below its expected payoff" refusals on
  // 11-09..11-27, 7,831 of them fully-OTM put verticals / naked long puts; a naked long put at $0.30 was refused at
  // sigma 50 against an EV of 1.22). Monotone shapes use the honest sigma, like the open-ended ones above.
  const lo = Math.min(...ks), hi = Math.max(...ks);
  const pLo = payoff(legs, Math.max(0, lo - 1000), 1), pHi = payoff(legs, hi + 1000, 1);
  const pMax = Math.max(...ks.map((x) => payoff(legs, x, 1)));
  const peaked = pMax > pLo + 1e-9 && pMax > pHi + 1e-9;
  const honest = sigmaPts > 0 ? sigmaPts : 20;
  const sd = openEnded || !peaked ? honest : Math.max(2 * honest, 40);
  let w = 0, ev = 0;
  for (let x = spot - 4 * sd; x <= spot + 4 * sd; x += 2.5) {
    const z = (x - spot) / sd, p = Math.exp(-0.5 * z * z);
    w += p; ev += p * payoff(legs, x, 1) / 100;
  }
  ev /= w;
  if (ev > 1 && mid < minFrac * ev) return { ok: false, reason: `mid ${mid} far below its expected payoff (${ev.toFixed(2)})` };
  return { ok: true };
}

// STRIKE RANGE FOR HEDGES (user, 2026-10-13). A fly or condor out past the book only moves the risk point beyond its
// own strikes — it is for raising the floor INSIDE the curve we already hold. So a structure of more than two legs
// must sit entirely within the strike range of the REAL positions (opens and covers, not hedges). Out past that
// range only a clean vertical or single long may go (the wing concept), and only inside the expected-move band.
// realLo/realHi null (no real positions) -> no fly/condor at all.
function inHedgeRange(legs, { realLo, realHi, bandLo, bandHi }) {
  const ks = legs.map((l) => l.strike);
  const lo = Math.min(...ks), hi = Math.max(...ks);
  if (realLo != null && realHi != null && lo >= realLo && hi <= realHi) return true;
  if (legs.length > 2) return false;
  return (bandLo == null || lo >= bandLo) && (bandHi == null || hi <= bandHi);
}
// PUT/CALL (IRON) TWIN of an all-call / all-put fly or condor (user, 2026-10-13): long put at the low wing, short put
// at the low body strike, short call at the high body strike, long call at the high wing. It pays the same shape,
// shifted down by a constant `offset` (points): debit-equivalent = the iron's net + offset. Null when the structure
// is not a 4-leg long fly/condor or the shift is not constant. Shared by the live trader and the backtest.
function ironTwin(legs) {
  if (!legs || legs.length !== 4 || new Set(legs.map((l) => l.type)).size !== 1) return null;
  const ls = legs.slice().sort((a, b) => a.strike - b.strike);
  if (!(ls[0].side === 'long' && ls[1].side === 'short' && ls[2].side === 'short' && ls[3].side === 'long')) return null;
  const iron = [{ side: 'long', type: 'P', strike: ls[0].strike }, { side: 'short', type: 'P', strike: ls[1].strike },
    { side: 'short', type: 'C', strike: ls[2].strike }, { side: 'long', type: 'C', strike: ls[3].strike }];
  const lo = ls[0].strike - 1000, hi = ls[3].strike + 1000;
  const offLo = (payoff(legs, lo, 1) - payoff(iron, lo, 1)) / 100, offHi = (payoff(legs, hi, 1) - payoff(iron, hi, 1)) / 100;
  if (Math.abs(offLo - offHi) > 1e-6 || !(offLo > 0)) return null;
  return { legs: iron, offset: Math.round(offLo * 100) / 100 };
}
// SAME-PAYOFF TWIN IN THE OTHER OPTION TYPE (user, 2026-11-29): a hedge's direct mid is often far above what it would
// really sell for, so validate it against the structure with the same payoff built from the other side's quotes —
// a far-OTM bull call spread against the deep-ITM bear put spread at the same strikes, the user's "width minus that
// mark". Generic: swap every leg's type; if the payoff difference is CONSTANT in the underlying, that constant is the
// offset (a vertical: its width; a fly / condor: 0), and fair = twin mid + offset. Null when the difference is not
// constant (a single leg: C - P = S - K moves with the underlying).
function parityTwin(legs) {
  if (!legs || !legs.length) return null;
  const twin = legs.map((l) => ({ ...l, type: l.type === 'C' ? 'P' : 'C' }));
  const ks = legs.map((l) => l.strike);
  const pts = [Math.min(...ks) - 1000, ...ks, Math.max(...ks) + 1000];
  const diffs = pts.map((x) => (payoff(legs, x, 1) - payoff(twin, x, 1)) / 100);
  if (diffs.some((d) => Math.abs(d - diffs[0]) > 1e-6)) return null;
  return { legs: twin, offset: Math.round(diffs[0] * 100) / 100 };
}
function realStrikeRange(positions) {
  let lo = Infinity, hi = -Infinity;
  for (const p of positions || []) {
    if (!p || p.hedge || p.raise || p.wing || p.fly || p.offset || p.filled === false) continue;
    for (const l of p.legs || []) { lo = Math.min(lo, l.strike); hi = Math.max(hi, l.strike); }
    if (p.covered) for (const l of p.coverLegs || []) { lo = Math.min(lo, l.strike); hi = Math.max(hi, l.strike); }
  }
  return Number.isFinite(lo) ? { realLo: lo, realHi: hi } : { realLo: null, realHi: null };
}

// The full menu for one planning step: the fixed structures plus the ones sized to today's valleys.
function candidatesFor(lo, hi, incr, xs, base) { return candidates(lo, hi, incr).concat(valleyCandidates(xs, base, incr, lo, hi)); }

// Settlement value of a leg set at underlying x, in dollars for `qty` contracts.
function payoff(legs, x, qty) {
  let v = 0;
  for (const l of legs) {
    const intr = l.type === 'C' ? Math.max(0, x - l.strike) : Math.max(0, l.strike - x);
    v += (l.side === 'long' ? 1 : -1) * intr;
  }
  return v * 100 * (qty || 1);
}

// VALLEYS — every local low stretch of the sampled curve: a run of points (a plateau counts as one) whose
// neighbours on both sides are higher, or that touches the edge of the band. Returns [{ a, b, min }] index
// ranges into xs. A monotone slope to the band edge is a valley at that edge (a tail is the lowest
// reachable ground on that side).
function valleys(base) {
  const out = [];
  const n = base.length;
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && Math.abs(base[j + 1] - base[i]) < 1e-9) j++;   // plateau [i, j]
    const leftHigher = i === 0 || base[i - 1] > base[i] + 1e-9;
    const rightHigher = j === n - 1 || base[j + 1] > base[i] + 1e-9;
    if (leftHigher && rightHigher) out.push({ a: i, b: j, min: base[i] });
    i = j + 1;
  }
  return out;
}

// Pick the best structure, or null.
//   objective: 'valley' (default, the user's choice 2026-10-06) — score each candidate against EACH valley:
//              NET lift of that valley's lowest point per dollar; the best valley fix that clears minRatio
//              wins. Fixing one of two equal valleys counts (the lowest-point rule could not see it).
//              'band'  — the original rule: NET lift of the lowest point of the whole band per dollar.
//   xs, base       — sample points and the book's settlement P&L at each (base[j] = book at xs[j])
//   cands          — from candidates()
//   price(legs)    — { debit } per contract (already tick-rounded, slip included) or null when unquotable
//   qty            — contracts
//   minRatio       — NET band-floor lift per dollar required
//   budget         — dollars still spendable (Infinity = no cap)
//   gNow           — the book's current GLOBAL floor
//   globalFloorWith(legs, debit) — the book's global floor if this structure were added
//   skip(legs)     — optional veto (leg-uniqueness)
// DISTANCE-SCALED RATIO (the user, 2026-10-06): the further from the money a fix lands, the less likely that
// range comes into play, so the more reward per dollar it must offer. Required ratio at a valley =
// minRatio + (minRatioFar - minRatio) x min(1, distance / farSigmas), distance = |spot - nearest point of the
// valley| in units of ONE expected remaining move (sigmaPts). minRatioFar unset = flat minRatio everywhere.
function requiredRatio(minRatio, minRatioFar, farSigmas, dist, sigmaPts) {
  if (minRatioFar == null || !(sigmaPts > 0)) return minRatio;
  const f = Math.min(1, dist / sigmaPts / (farSigmas || 2));
  return minRatio + (minRatioFar - minRatio) * f;
}

// TREND-SIDED RATIO (user, 2026-10-14, after live v7-10 bought two OTM call raises against a falling 15m trend):
// a valley on the side the trend is moving TOWARD is likely to come into play, so its fix may be cheaper per dollar
// of lift; a valley on the side the market is moving AWAY from must pay more. trendRatio = { dir (+1 bull / -1 bear),
// withMin, withFar, againstMin, againstFar }. A valley touching spot, or no trend (dir 0 / null), keeps the plain
// minRatio / minRatioFar. Returns [min, far] for requiredRatio.
function trendSidedRatios(trendRatio, minRatio, minRatioFar, valleyAbove, dist) {
  if (!trendRatio || !trendRatio.dir || !(dist > 0)) return [minRatio, minRatioFar];
  const withTrend = (trendRatio.dir > 0) === valleyAbove;
  const mn = withTrend ? trendRatio.withMin : trendRatio.againstMin;
  const mf = withTrend ? trendRatio.withFar : trendRatio.againstFar;
  return [mn != null ? mn : minRatio, mf != null ? mf : minRatioFar];
}

// liftMetric (valley objective):
//   'avg' (default, the user's preference 2026-10-06) — the RATIO is the AVERAGE lift across the valley's points
//         per dollar: a fly is credited for most of what it pays where the valley is, not only its weakest edge
//         (the 31060/31080/31100 fly on the 2026-10-05 31070-31090 valley: avg 3.4:1 vs 2.3:1 on the edge).
//         The fix must STILL raise the lowest point of the valley's outward region — that keeps far valleys on
//         offset spreads (a fly there leaves the tail beyond it low) — but the ratio is judged on the average.
//   'min' — the conservative original: the ratio is the lift of that lowest point.
function pickBest({ xs, base, cands, price, qty, minRatio, budget, gNow, globalFloorWith, skip, objective, spot, bandLo, bandHi,
  minRatioFar, farSigmas, sigmaPts, liftMetric, floorMin, sideGuard, globalRatio, lockedMustLift, trendRatio }) {
  const avgMetric = (liftMetric || 'avg') === 'avg';
  // The 'band' objective keeps its original meaning: the lowest point INSIDE the band.
  const bandIdx = xs.map((x, j) => j).filter((j) => (bandLo == null || xs[j] >= bandLo) && (bandHi == null || xs[j] <= bandHi));
  const floorB = Math.min(...bandIdx.map((j) => base[j]));
  const byValley = (objective || 'valley') === 'valley';
  // EACH VALLEY IS SCORED ON ITS OUTWARD REGION (the user, 2026-10-06): from the valley to the edge of the
  // band on the side AWAY from the money. A fly lifts only its own neighbourhood and leaves the lower ground
  // beyond it; an offset spread lifts the valley AND everything past it. Scoring the valley alone could not
  // tell them apart. With the outward region:
  //   - a far valley prefers an offset spread (a fly there leaves the tail beyond it low);
  //   - a near valley's region contains the far valleys, so it only gets its fly once the far side has been
  //     lifted — offsets for the outer valleys first, flies for the near ones, without hard-coding an order.
  // A valley straddling spot (or with no spot given) is scored on itself.
  // Valleys are TARGETED only where they touch the band; the outward region is scored across the whole grid.
  const inBand = (v) => (bandLo == null || xs[v.b] >= bandLo) && (bandHi == null || xs[v.a] <= bandHi);
  const vs = byValley ? valleys(base).filter(inBand).map((v) => {
    if (spot == null) return { ...v, ra: v.a, rb: v.b };
    if (xs[v.b] < spot) return { ...v, ra: 0, rb: v.b };                       // below the money: down to the edge
    if (xs[v.a] > spot) return { ...v, ra: v.a, rb: xs.length - 1 };           // above the money: up to the edge
    return { ...v, ra: v.a, rb: v.b };
  }) : null;
  // NEGATIVE VALLEYS FIRST, STRICTLY: while any targeted valley is below zero, valleys already at or above zero
  // are not fixed — spending to polish ground that is already positive while a deeper hole stays (and gets
  // deeper by the premium) is backwards. Once every valley is >= 0 the pass may lock in more profit.
  // (2026-10-06 replay, distance-scaled ratio: the near fly fell short of its ratio and the planner bought the
  // far offset a SECOND time on a valley already at +\$115, sinking the floor from -885 to -990.)
  if (vs && vs.some((v) => v.min < 0)) for (let i = vs.length - 1; i >= 0; i--) if (vs[i].min >= 0) vs.splice(i, 1);
  const regionMin = (v) => { let m = Infinity; for (let j = v.ra; j <= v.rb; j++) if (base[j] < m) m = base[j]; return m; };
  const ok = [];
  for (const c of cands) {
    if (skip && skip(c.legs)) continue;
    const pr = price(c.legs);
    if (!pr || !(pr.debit > 0)) continue;
    const cost = pr.debit * 100 * (qty || 1);
    if (cost > budget) continue;
    // NEVER FIGHT THE TREND (sideGuard, 2026-10-07): in a bull trend a hedge may not lower the floor to the
    // RIGHT of spot (higher strikes) — a put hedge pays nothing there and drops the whole right side by its
    // premium; in a bear trend, the mirror on the left. A hedge that LIFTS the trend-threatened side (a call
    // spread over a book short the rally) passes. dir 0 / no guard = no bias.
    if (sideGuard && sideGuard.dir && sideGuard.spot != null) {
      const onSide = (x) => (sideGuard.dir > 0 ? x >= sideGuard.spot : x <= sideGuard.spot);
      let before = Infinity, after = Infinity;
      for (let j = 0; j < xs.length; j++) {
        if (!onSide(xs[j])) continue;
        before = Math.min(before, base[j]);
        after = Math.min(after, base[j] + payoff(c.legs, xs[j], qty) - cost);
      }
      if (Number.isFinite(before) && after < before - 1e-9) { if (sideGuard.blocked) sideGuard.blocked.n++; continue; }
    }
    if (byValley) {
      const pay = xs.map((x) => payoff(c.legs, x, qty));
      // One entry per (candidate, valley) it fixes at the required ratio — the valley ORDER is decided below.
      for (const v of vs) {
        let after = Infinity;
        for (let j = v.ra; j <= v.rb; j++) { const val = base[j] + pay[j] - cost; if (val < after) after = val; }
        const minLift = after - regionMin(v);
        if (!(minLift > 0)) continue;                       // must raise the low point of its outward region
        let lift = minLift;
        if (avgMetric) {                                    // ratio judged on the AVERAGE lift across the valley
          let sum = 0; for (let j = v.a; j <= v.b; j++) sum += pay[j] - cost;
          lift = sum / (v.b - v.a + 1);
          if (!(lift > 0)) continue;
        }
        const ratio = lift / cost;
        const dist = spot == null ? 0 : (xs[v.b] < spot ? spot - xs[v.b] : xs[v.a] > spot ? xs[v.a] - spot : 0);
        const [mnR, mfR] = trendSidedRatios(trendRatio, minRatio, minRatioFar, spot != null && xs[v.a] > spot, dist);
        const need = requiredRatio(mnR, mfR, farSigmas, dist, sigmaPts);
        if (ratio >= need) ok.push({ ...c, ...pr, cost, lift, ratio, valley: { from: xs[v.a], to: xs[v.b], min: Math.round(v.min) }, need: Math.round(need * 100) / 100, _vmin: v.min });
      }
    } else {
      let after = Infinity;
      for (const j of bandIdx) { const v = base[j] + payoff(c.legs, xs[j], qty) - cost; if (v < after) after = v; }
      const lift = after - floorB;
      if (!(lift > 0)) continue;
      const ratio = lift / cost;
      if (ratio >= minRatio) ok.push({ ...c, ...pr, cost, lift, ratio });
    }
  }
  // LOWEST VALLEY FIRST (valley objective): the deepest low point that has a fix at the required ratio gets
  // that fix — the best ratio among the fixes for IT — before any shallower valley is touched. Pure best-ratio
  // kept polishing a cheap far valley (a \$0.40 fly at 24:1 on a valley already at +\$150) while the deeper one
  // next to the price sat at -\$890 (2026-10-05 15:35 replay). Band objective: best ratio, as before.
  ok.sort((a, b) => (byValley ? (a._vmin - b._vmin) : 0) || (b.ratio - a.ratio));
  let blockedLocked = 0, blockedFloor = 0;
  // NEAR THE CAP (globalRatio set, see capAwareRatio): the governor reads the GLOBAL floor, so that is what a hedge
  // must lift — by at least globalRatio per dollar — and the best is the one that buys the most room per dollar.
  // A valley-only lift is not enough: 2026-10-07 13:50 a \$950 put vertical lifted v7-10's valley \$1,050 but its
  // global floor only \$50 (the upside tail fell by the premium) — no room bought for the money.
  if (globalRatio != null) {
    const room = [];
    for (const c of ok) {
      const g = globalFloorWith(c.legs, c.debit);
      if (gNow >= 0 && g < 0) { blockedLocked++; continue; }
      const gr = (g - gNow) / c.cost;
      if (!(g > gNow) || gr < globalRatio) { blockedFloor++; continue; }
      room.push({ ...c, ratio: gr, lift: g - gNow, globalAfter: g });
    }
    room.sort((a, b) => b.ratio - a.ratio);
    return { best: room[0] || null, blockedLocked, blockedFloor };
  }
  let blockedNoLift = 0;
  for (const c of ok) {
    // LOCKED BOOK: LIFT THE REAL FLOOR OR DO NOTHING (lockedMustLift, user 2026-10-13). Once the floor is >= 0 the
    // valley pass may target ANY valley, so v7-10 bought the same C30580/30590 three times (13:00 x2, 13:45) on ground
    // already +$1,331 / +$2,171 while the true floor sat at +$331 / +$171 — each premium LOWERED the floor it exists to
    // raise. With this on, a locked book's raise must lift the global floor itself, at the valley's own required ratio.
    if (lockedMustLift && gNow >= 0) {
      const g = globalFloorWith(c.legs, c.debit);
      if (!(g > gNow) || (g - gNow) / c.cost < (c.need != null ? c.need : minRatio)) { blockedNoLift++; continue; }
    }
    // Two hard rules on the GLOBAL floor: never put a locked profit at risk (the user's rule), and never push
    // the book past the day-loss cap (floorMin = -lossMax) — a floor-raising hedge is still an order the
    // governor bounds. Spreads-first fixes one valley at a time and its premium lowers the rest of the curve;
    // without this a v7-10 day ended at -1,870 against a 1,500 cap (open-ladder test, 2026-10-06).
    const g = (gNow >= 0 || floorMin != null) ? globalFloorWith(c.legs, c.debit) : null;
    if (gNow >= 0 && g < 0) { blockedLocked++; continue; }
    if (floorMin != null && g < floorMin && g < gNow) { blockedFloor++; continue; }
    return { best: c, blockedLocked, blockedFloor, blockedNoLift };
  }
  return { best: null, blockedLocked, blockedFloor, blockedNoLift };
}

// MULTI-STEP OBJECTIVES (the user, 2026-10-06: "it's usually not a single hedge that achieves the desired
// result"). Layered on pickBest so the measured objectives stay byte-identical.
//   'spreadFirst' (B) — verticals and single longs may fix a valley on their own (valley objective, scored on
//                       the valley's OUTWARD region's lowest point — they lift the tail beyond it); only when
//                       none qualifies may anything (flies included) be bought, and then only if it raises the
//                       band's lowest point ('band'). A fly can never be bought while it sinks the rest of the
//                       curve; once an offset has lifted an outer valley, the near one becomes the lowest point
//                       and its fly qualifies on the band rule.
//   'pair'        (C) — the band rule over singles AND two-structure combinations (an offset/long + a fly, or two
//                       of either), scored TOGETHER: the combined band-floor lift per combined dollar. Judges the
//                       joint effect honestly — a sequence can clear a ratio step by step that the pair does not.
// Returns { best, companion?, blockedLocked }; a companion is a second structure to place alongside best.
function pickBestMulti(args) {
  const obj = args.objective || 'valley';
  if (obj === 'spreadFirst') {
    const spreads = args.cands.filter((c) => c.kind === 'vertical' || c.kind === 'long');
    const r1 = pickBest({ ...args, cands: spreads, objective: 'valley', liftMetric: 'min' });
    if (r1.best) return r1;
    const r2 = pickBest({ ...args, objective: 'band' });
    return { best: r2.best, blockedLocked: r1.blockedLocked + r2.blockedLocked, blockedFloor: (r1.blockedFloor || 0) + (r2.blockedFloor || 0),
      blockedNoLift: (r1.blockedNoLift || 0) + (r2.blockedNoLift || 0) };
  }
  if (obj !== 'pair') return pickBest(args);
  const { xs, base, cands, price, qty, minRatio, budget, gNow, globalFloorWith, skip, bandLo, bandHi } = args;
  const bandIdx = xs.map((x, j) => j).filter((j) => (bandLo == null || xs[j] >= bandLo) && (bandHi == null || xs[j] <= bandHi));
  const floorB = Math.min(...bandIdx.map((j) => base[j]));
  // Price + payoff every candidate once; keep the ones that lift SOME low point (pay > cost where the band is
  // at its floor or within one premium of it), best 12 of each family by that lift per dollar.
  const priced = [];
  for (const c of cands) {
    if (skip && skip(c.legs)) continue;
    const pr = price(c.legs);
    if (!pr || !(pr.debit > 0)) continue;
    const cost = pr.debit * 100 * (qty || 1);
    if (cost > budget) continue;
    const pay = xs.map((x) => payoff(c.legs, x, qty));
    let best = -Infinity;
    for (const j of bandIdx) if (base[j] <= floorB + cost) best = Math.max(best, pay[j] - cost);
    if (best > 0) priced.push({ ...c, ...pr, cost, pay, score: best / cost });
  }
  const top = (fly) => priced.filter((c) => (c.kind === 'fly' || c.kind === 'condor') === fly).sort((a, b) => b.score - a.score).slice(0, 12);
  const pool = top(false).concat(top(true));
  const options = [];
  const evalSet = (set) => {
    const cost = set.reduce((t, c) => t + c.cost, 0);
    if (cost > budget) return;
    let after = Infinity;
    for (const j of bandIdx) { let v = base[j] - cost; for (const c of set) v += c.pay[j]; if (v < after) after = v; }
    const lift = after - floorB;
    if (!(lift > 0)) return;
    const ratio = lift / cost;
    if (ratio >= minRatio) options.push({ set, cost, lift, ratio });
  };
  for (const c of pool) evalSet([c]);
  for (let i = 0; i < pool.length; i++) for (let k = i + 1; k < pool.length; k++) evalSet([pool[i], pool[k]]);
  options.sort((a, b) => b.ratio - a.ratio || a.set.length - b.set.length);
  let blockedLocked = 0;
  for (const o of options) {
    if (gNow >= 0 || args.floorMin != null) {
      const legs = o.set.reduce((l, c) => l.concat(c.legs), []);
      const g = globalFloorWith(legs, o.set.reduce((t, c) => t + c.debit, 0));
      if ((gNow >= 0 && g < 0) || (args.floorMin != null && g < args.floorMin && g < gNow)) { blockedLocked++; continue; }
    }
    const strip = ({ pay, score, ...c }) => c;
    // Report the pair's JOINT lift/ratio on both members (the honest number); cost stays per structure.
    const best = { ...strip(o.set[0]), lift: o.lift, ratio: o.ratio, pairCost: o.cost };
    const companion = o.set[1] ? { ...strip(o.set[1]), lift: o.lift, ratio: o.ratio, pairCost: o.cost } : null;
    return { best, companion, blockedLocked };
  }
  return { best: null, blockedLocked };
}

module.exports = { parityTwin, ironTwin, inHedgeRange, realStrikeRange, structureQuoteSane, capAwareRatio, valleyCandidates, candidatesFor, samplePoints, candidates, payoff, valleys, requiredRatio, trendSidedRatios, pickBest, pickBestMulti };
