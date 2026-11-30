'use strict';
/**
 * SPREAD QUOTES + MARK VALIDATION.
 *
 * Two jobs, both from the per-leg chain we already snapshot each candle:
 *
 *  1. NET quotes for a spread (bid / ask / mid, and what crossing actually costs over mid) so execution
 *     cost is MEASURED rather than assumed. NOTE: this is the LEGGED net — built from the two legs' own
 *     bid/ask. A native combo usually fills tighter, so `ask` here is an UPPER BOUND on what you pay, not
 *     an estimate. Real fills are the ground truth; capture them when orders start filling.
 *
 *  2. VALIDATION that a mark is real before ordering off it. Sometimes the book's mark is notably higher
 *     than what the position would execute for, almost always because ONE leg has an abnormally wide
 *     bid/ask. Three independent checks (the user's own discipline):
 *
 *     PARITY (strongest, and EXACT — not a heuristic). For the same strikes,
 *         bullCall + bearPut = [C(lo) − C(hi)] + [P(hi) − P(lo)]
 *                            = [C(lo) − P(lo)] − [C(hi) − P(hi)]
 *                            = (S − lo) − (S − hi) = W
 *     at zero rates. So the two MIDs must sum to the width; anything above that is friction or a bad
 *     quote. The CHEAPER side is never under-priced, so anchor on it: fair(expensive) = W − mid(cheap).
 *     Worked example: $20 spread, call marks $16, put marks $8 → sum $24, excess $4 → fair call = $12.
 *
 *     NEIGHBOUR. Price the same structure shifted a strike or two each way. A wide leg rarely affects its
 *     siblings, so a mark far off its neighbours' trend is the bad quote, not the market.
 *
 *     CEILING. Never pay more than ~65% of width for a long debit spread — above that the risk/reward
 *     isn't there. This one is a STRATEGY limit rather than a quote check: the right response is to
 *     decline or move strikes, NOT to book at the cap (booking `min(cap, mark)` pays below market).
 *
 *  WHAT THE LIVE ENGINE ACTUALLY CALLS (trader.js): netQuote, bull/bearPutLegs, verticalSanity, quoteUsable,
 *  chainMonotonic, cheapOutlier, parityDeviation, parityFairCombo. parityCheck / neighbourCheck / validateOpen
 *  (the three-check open gate described above) have no caller outside tests/unit/spread-quote.test.js.
 *  `incr` arguments default to 10 when a caller omits them.
 */

const r2 = (n) => Math.round(n * 100) / 100;

// Net quote of a leg-set from the chain. `bid` = what you'd receive selling it, `ask` = what you'd pay
// buying it (long legs at ask, short legs at bid), `mid` = the mark. crossOverMid = ask − mid = the cost
// of lifting the offer relative to the mark, i.e. the number the user quotes as "$0.05-$0.20 over mark".
function netQuote(legs, getLeg) {
  let bid = 0, ask = 0, mid = 0;
  for (const l of legs) {
    const q = getLeg(l.type, l.strike);
    if (!q || q.mid == null || q.bid == null || q.ask == null) return null;
    if (l.side === 'long') { bid += q.bid; ask += q.ask; mid += q.mid; }
    else { bid -= q.ask; ask -= q.bid; mid -= q.mid; }
  }
  return { bid: r2(bid), ask: r2(ask), mid: r2(mid), width: r2(ask - bid), crossOverMid: r2(ask - mid), perLeg: r2((ask - mid) / legs.length) };
}

const bullCallLegs = (lo, hi) => [{ side: 'long', type: 'C', strike: lo }, { side: 'short', type: 'C', strike: hi }];
const bearPutLegs = (lo, hi) => [{ side: 'long', type: 'P', strike: hi }, { side: 'short', type: 'P', strike: lo }];

/**
 * PARITY CHECK. Returns the two mids, their sum vs the width, and — when the sum exceeds the width by
 * more than `tolFrac` — which side looks inflated and what it should really be worth.
 * `fair` is the price to trust: derived from the cheaper side, which is never under-priced.
 */
function parityCheck(lo, hi, getLeg, opts) {
  const o = opts || {};
  const W = hi - lo;
  const call = netQuote(bullCallLegs(lo, hi), getLeg);
  const put = netQuote(bearPutLegs(lo, hi), getLeg);
  if (!call || !put) return null;
  const sum = r2(call.mid + put.mid);
  const excess = r2(sum - W);
  const tol = (o.tolFrac != null ? o.tolFrac : 0.05) * W;   // the user's "~5%" friction allowance
  const out = { width: W, callMid: call.mid, putMid: put.mid, sum, excess, tol: r2(tol), ok: excess <= tol };
  if (!out.ok) {
    // Anchor on the cheaper side; the expensive one is the suspect.
    out.inflated = call.mid >= put.mid ? 'call' : 'put';
    out.anchorMid = Math.min(call.mid, put.mid);
    out.fair = { call: r2(W - put.mid), put: r2(W - call.mid) };
    out.overstatedBy = out.inflated === 'call' ? r2(call.mid - out.fair.call) : r2(put.mid - out.fair.put);
  }
  return out;
}

/**
 * NEIGHBOUR CHECK. Compare this spread's mid against the same structure shifted +/- k strikes. Returns the
 * neighbours' mids and how far this one sits from the straight line through them — a wide leg shows up as
 * a local outlier, since siblings rarely share the defect.
 */
function neighbourCheck(side, lo, hi, getLeg, opts) {
  const o = opts || {};
  const incr = o.incr || 10, n = o.neighbours || 2;
  const legsFor = (a, b) => (side === 'bull' ? bullCallLegs(a, b) : bearPutLegs(a, b));
  const self = netQuote(legsFor(lo, hi), getLeg);
  if (!self) return null;
  const pts = [];
  for (let k = -n; k <= n; k++) {
    if (k === 0) continue;
    const q = netQuote(legsFor(lo + k * incr, hi + k * incr), getLeg);
    if (q) pts.push({ k, mid: q.mid });
  }
  if (pts.length < 2) return { ok: true, self: self.mid, neighbours: pts, reason: 'too few neighbours' };
  // A vertical's price moves smoothly with strike, so a straight line through the neighbours is a decent
  // local expectation; the residual is what a single wide leg blows out.
  const meanK = pts.reduce((s, p) => s + p.k, 0) / pts.length;
  const meanM = pts.reduce((s, p) => s + p.mid, 0) / pts.length;
  let num = 0, den = 0;
  for (const p of pts) { num += (p.k - meanK) * (p.mid - meanM); den += (p.k - meanK) * (p.k - meanK); }
  const slope = den ? num / den : 0;
  const expected = r2(meanM + slope * (0 - meanK));
  const resid = r2(self.mid - expected);
  const scale = Math.max(0.05, (hi - lo) * (o.tolFrac != null ? o.tolFrac : 0.05));
  return { ok: Math.abs(resid) <= scale, self: self.mid, expected, resid, scale: r2(scale), neighbours: pts };
}

/**
 * TOO-CHEAP OUTLIER — a debit vertical priced BELOW a spread further out of the money.
 *
 * WHY. On 2026-10-05 at 09:45 every 10-wide priced the 30900/30910 bull call at 2.90 off single legs quoted
 * $10-17 wide, while the NEXT spread out (30910/30920) marked 6.25. 14 seconds later the same chain marked
 * it 6.55. v7-10 sent a real order at 2.90 that could never fill; every simulated 10-wide BOOKED it. The
 * skew is structural: adaptive placement takes the most-ITM spread whose mark fits under the cap, so a
 * noisy quote that LOOKS cheap is exactly the one selected.
 *
 * THE INVARIANT, not a fit. A debit vertical's value is the integral of P(S_T past x) across its strikes,
 * so it can only FALL as the spread moves out of the money: a bull call is worth no more one strike higher,
 * a bear put no more one strike lower. A mark below a further-OTM sibling (by more than tolFrac x W of
 * quote noise) is impossible. A straight-line neighbour fit was tried first and refused a perfectly good
 * near-the-money quote on a steep S-curve (18.40, 9.99, [1.60], 0.01) — the shape is not linear, the
 * ordering always holds.
 *
 * Debit shapes only (long lower call / short higher call; long higher put / short lower put). Abstains
 * (ok:true) on anything else or when no further-OTM sibling is quoted — a thin chain is not a bad one.
 */
function cheapOutlier(legs, getLeg, opts) {
  const o = opts || {};
  const tolFrac = o.tolFrac != null ? o.tolFrac : 0.10;
  const incr = o.incr || 10;
  if (!legs || legs.length !== 2 || legs[0].type !== legs[1].type) return { ok: true };
  const L = legs.find((l) => l.side === 'long'), S = legs.find((l) => l.side === 'short');
  if (!L || !S) return { ok: true };
  const lo = Math.min(L.strike, S.strike), hi = Math.max(L.strike, S.strike);
  let legsFor = null, dir = 0;
  if (L.type === 'C' && L.strike === lo) { legsFor = bullCallLegs; dir = +1; }        // OTM = higher strikes
  else if (L.type === 'P' && L.strike === hi) { legsFor = bearPutLegs; dir = -1; }    // OTM = lower strikes
  if (!legsFor) return { ok: true };
  const self = netQuote(legsFor(lo, hi), getLeg);
  if (!self) return { ok: true };
  const W0 = hi - lo;
  // IN-THE-MONEY FLOOR (the user's rule): a spread whose MIDPOINT strike is in the money is worth more than
  // half its width; near the money a 10-wide sits ~$4.50-5.50. So one whose midpoint is at least a full
  // strike ITM and marks under itmFloorFrac x W (default 40%) is a bad quote, even if its siblings are noisy
  // too. Needs the underlying; a midpoint less than one strike ITM is left to the ordering check below
  // (measured: barely-ITM spreads mark around half the width +/- noise, e.g. 3.90 at 8 points ITM).
  if (o.underlying != null && Number.isFinite(o.underlying)) {
    const mid = (lo + hi) / 2;
    const itmBy = dir > 0 ? o.underlying - mid : mid - o.underlying;
    const floor = (o.itmFloorFrac != null ? o.itmFloorFrac : 0.40) * W0;
    if (itmBy >= incr && self.mid < floor) {
      return { ok: false, mark: self.mid, floor: r2(floor), itmBy: r2(itmBy),
        reason: `mark ${self.mid} is under ${r2(floor)} (${Math.round(floor / W0 * 100)}% of ${W0}) for a spread whose midpoint is ${Math.round(itmBy)} points in the money — a bad quote, not a cheap spread` };
    }
  }
  let worst = null;
  for (const k of [1, 2]) {
    const q = netQuote(legsFor(lo + dir * k * incr, hi + dir * k * incr), getLeg);
    if (q && (worst == null || q.mid > worst.mid)) worst = { k, mid: q.mid };
  }
  if (!worst) return { ok: true };
  const W = hi - lo;
  if (self.mid < worst.mid - tolFrac * W) {
    return { ok: false, mark: self.mid, otherMid: worst.mid,
      reason: `mark ${self.mid} is below ${worst.mid}, the spread ${worst.k} strike(s) further out of the money — a bad quote, not a cheap spread` };
  }
  return { ok: true };
}

/**
 * The full gate for an OPEN. Combines all three checks and returns the price to actually use.
 * (Not called by the engine today — unit tests only; live opens use trader.buildOpenAtStrikes' own gates.)
 *   ok:false + reason 'ceiling'  → the trade itself is too expensive (decline, or move strikes)
 *   ok:false + reason 'parity'/'neighbour' → the MARK is suspect; `limit` is the parity-derived fair price
 * `limit` is never above the observed mid — we do not invent a better price than the market shows, and we
 * never return a capped price for a trade we would still take (booking below market is the artifact this
 * whole module exists to avoid).
 */
function validateOpen(side, lo, hi, getLeg, opts) {
  const o = opts || {};
  const W = hi - lo;
  const maxFrac = o.maxDebitFrac != null ? o.maxDebitFrac : 0.65;
  const q = netQuote(side === 'bull' ? bullCallLegs(lo, hi) : bearPutLegs(lo, hi), getLeg);
  if (!q) return { ok: false, reason: 'no-quote' };
  const parity = parityCheck(lo, hi, getLeg, o);
  const neigh = o.neighbours === 0 ? null : neighbourCheck(side, lo, hi, getLeg, o);
  const reasons = [];
  let limit = q.mid;
  if (parity && !parity.ok) {
    const fair = side === 'bull' ? parity.fair.call : parity.fair.put;
    if (fair < limit) { limit = fair; reasons.push('parity'); }
  }
  if (neigh && !neigh.ok && neigh.expected < limit) { limit = neigh.expected; reasons.push('neighbour'); }
  limit = r2(Math.max(0.05, limit));
  const ceilingOk = limit <= maxFrac * W + 1e-9;
  return {
    ok: ceilingOk,
    reason: ceilingOk ? (reasons[0] || null) : 'ceiling',
    limit, quotedMid: q.mid, ask: q.ask, crossOverMid: q.crossOverMid, perLegCross: q.perLeg,
    maxAllowed: r2(maxFrac * W), fracOfWidth: r2(limit / W),
    adjusted: limit !== q.mid, checks: { parity, neighbour: neigh },
  };
}


/**
 * STRUCTURAL SANITY — is this quote even POSSIBLE for this structure?
 *
 * Parity and neighbour checks ask whether a mark is FAIR. This asks the cruder question first: whether
 * it can exist at all. It needs no second quote, so it works when the opposing side is also garbage —
 * which is exactly the case that got through on 2026-09-16.
 *
 * WHAT HAPPENED. Around 14:00, volatility knocked holes in the chain snapshot and legs came back with
 * inverted, absurdly wide quotes: a 40-wide put spread quoted bid -373.3 / ask 140.0, a 513-point range
 * on a structure that cannot be worth more than 40. Netting those legs produced marks like -116.65 and
 * -32.20. A debit vertical can never be worth less than zero, and no vertical of any kind can be worth
 * more than its width, so both are impossible rather than merely unfair.
 *
 * Nothing rejected them. markFill only asked `mark > limit`, which a negative mark trivially passes, and
 * the limit itself had been derived from the same bad mark and clamped to one tick by Math.max(tick, …).
 * So 154 covers across 55 variants "filled" at $5 on 40-wide spreads, booking roughly $188,425 of locked
 * value that was never actually captured — and INFLATING the recorded floor, since a cover that costs
 * nothing looks like a free lock.
 *
 * The bounds, for a vertical (two legs, same type):
 *   |mark| <= W            no vertical is worth more than the distance between its strikes
 *   debit  => mark >= 0    long the more valuable strike: you pay, you never receive
 *   credit => mark <= 0    the mirror
 * For anything with more legs (flies, condors) only the width bound applies, since the sign depends on
 * the structure. Returns { ok, reason, width, isDebit } — `reason` names the violated bound, so a refusal
 * can be logged as a BAD QUOTE rather than as a decision the strategy made.
 */
function verticalSanity(legs, mark, opts) {
  const o = opts || {};
  if (mark == null || !Number.isFinite(mark)) return { ok: false, reason: 'no mark', width: null, isDebit: null };
  const ks = (legs || []).map((l) => l.strike).filter((k) => k != null);
  if (ks.length < 2) return { ok: true, reason: null, width: null, isDebit: null };
  const width = Math.max(...ks) - Math.min(...ks);
  if (!(width > 0)) return { ok: true, reason: null, width, isDebit: null };
  // The width bound applies to every structure built on one underlying.
  if (Math.abs(mark) > width + (o.tol || 0)) {
    return { ok: false, reason: `|mark| ${r2(mark)} exceeds width ${width}`, width, isDebit: null };
  }
  if (legs.length !== 2 || legs[0].type !== legs[1].type) return { ok: true, reason: null, width, isDebit: null };
  const long = legs.find((l) => l.side === 'long'), short = legs.find((l) => l.side !== 'long');
  if (!long || !short) return { ok: true, reason: null, width, isDebit: null };
  // Which strike is worth more? Calls gain value as the strike FALLS, puts as it RISES. Holding the more
  // valuable strike is a debit; holding the cheaper one is a credit.
  const isDebit = long.type === 'C' ? long.strike < short.strike : long.strike > short.strike;
  if (isDebit && mark < -(o.tol || 0)) return { ok: false, reason: `debit spread marked ${r2(mark)} (below zero)`, width, isDebit };
  if (!isDebit && mark > (o.tol || 0)) return { ok: false, reason: `credit spread marked ${r2(mark)} (above zero)`, width, isDebit };
  return { ok: true, reason: null, width, isDebit };
}

/**
 * QUOTE USABILITY — only what is EXACTLY wrong, never what merely looks wide.
 *
 * An inverted book (ask below bid) is impossible and is refused. A WIDE book is not: NDX 0DTE spreads
 * quote very wide and still trade near the mid, so width says nothing about whether a fill is real.
 *
 * WHY NO WIDTH TEST, measured on the 1,339 covers of 2026-09-16. Quoted span is not a property of
 * whether a quote is broken -- it is driven by MONEYNESS and by market-wide widening, so it cannot
 * separate the two:
 *
 *   By moneyness (healthy covers only, span as a multiple of the spread's width):
 *     mark/W < 0.10   n=48    median 5.17x      far-OTM covers quote widest, and legitimately so
 *     mark/W 0.25-0.50 n=939  median 0.70x
 *     mark/W 0.50-0.75 n=34   median 0.39x
 *   Covering a deep-ITM position puts the cover far OTM, where a wide relative quote is normal.
 *
 *   By hour (healthy covers only):
 *     11:xx  median 0.37x  max 1.37x
 *     14:xx  median 0.91x  p90 5.17x  max 12.75x     <- the whole book widened
 *     15:xx  median 0.71x  max 1.78x
 *
 * And the one that settles it: the 463 HEALTHY covers in the 14:xx hour have the same span profile as
 * every one of the 154 broken ones (median 0.91x, p90 5.17x, max 12.75x). Inside the window where the
 * failures happened, span distinguishes nothing at all.
 *
 * Structural sanity catches 150 of the 154 with ZERO false positives out of 1,185, needs no threshold,
 * and is immune to both confounds. A width test would refuse hundreds of real fills to add nothing.
 * See feedback_ndx_spreads_fill_near_mid.
 */
function quoteUsable(legs, q) {
  if (!q || q.mark == null || q.bid == null || q.ask == null) return { ok: false, reason: 'incomplete quote' };
  if (q.ask < q.bid) return { ok: false, reason: `inverted book (bid ${r2(q.bid)} > ask ${r2(q.ask)})` };
  return { ok: true, reason: null };
}

/**
 * PARITY DEVIATION — the two-sided version, for gating an order rather than repricing one.
 *
 * parityCheck() above only flags a sum ABOVE the width, because its job is to find an INFLATED side and
 * it leans on "the cheaper side is never under-priced". That assumption holds when both sides are really
 * quoted. It breaks when a leg comes back as garbage: on 2026-09-16 four covers showed a call spread
 * marked $0.05 with a legged book of -147.9 / 148.0 — a symmetric ±148 around zero, two broken legs that
 * happened to net to something plausible. Structural bounds cannot see that ($0.05 is a legal price for a
 * 20-wide debit spread) and neither can a one-sided parity test (the sum comes out BELOW the width).
 *
 * Put-call parity is exact physics, not a heuristic: C(lo) - C(hi) + P(hi) - P(lo) = W at zero rates. So
 * |sum - W| is a real distance from an identity, and a large one means at least one leg is not a price.
 *
 * TOLERANCE IS DELIBERATELY LOOSE (25% of width by default, against the ~5% friction the reprice path
 * allows). It is here to catch a book that has fallen apart, NOT to judge whether a fill is realistic —
 * NDX 0DTE quotes wide and still trades near the mid, and a tight gate here would repeat the mistake the
 * width test already made. UNMEASURED on live data: run records store the NET quote, not the per-leg
 * quotes, so the residual distribution cannot be recovered after the fact. The plan was to record
 * parityResidual on orders, measure it over a few sessions, then tighten — nothing records parityResidual
 * yet. Until then it should only ever catch the obvious.
 */
function parityDeviation(lo, hi, getLeg, opts) {
  const o = opts || {};
  const W = hi - lo;
  if (!(W > 0)) return null;
  const call = netQuote(bullCallLegs(lo, hi), getLeg);
  const put = netQuote(bearPutLegs(lo, hi), getLeg);
  if (!call || !put) return null;          // one side unquoted -> this check abstains, it does not refuse
  const sum = r2(call.mid + put.mid);
  const residual = r2(sum - W);
  const tol = r2((o.tolFrac != null ? o.tolFrac : 0.25) * W);
  return { width: W, callMid: call.mid, putMid: put.mid, sum, residual, tol, ok: Math.abs(residual) <= tol };
}

/**
 * CHAIN MONOTONICITY — the arbitrage invariant that actually broke on 2026-09-16.
 *
 * Call mids must FALL as the strike rises; put mids must RISE. Violating that is a free arbitrage and
 * cannot be a real market — it is a corrupt quote by definition, no threshold or judgement involved.
 *
 * WHY THIS AND NOT PER-LEG VALIDATION. Of 201,144 individual leg quotes that session, ZERO were
 * impossible: no negative mid, no inverted book, no missing side. Every leg passed inspection on its own.
 * The damage was entirely in ADJACENT PAIRS — 1,185 of them, e.g. C29080 mid 95 beside C29090 mid 170,
 * and P29100 mid 81.9 beside P29110 mid 52. A pair like that makes a vertical mark negative while both
 * legs look perfectly healthy, which is how $5 covers and a $995 credit got priced.
 *
 * The signal is unusually clean — violations by ET hour that day:
 *     09:00-13:00   0 of 67,000 pairs   0.00%
 *     14:00         1,185 of 15,168     7.81%
 *     15:00         0 of 12,512         0.00%
 * All of it inside the single hour every bad fill was booked in, and nothing outside it. A detector with
 * no false positives across 94,656 pairs, so it can gate pricing without costing good trades.
 *
 * Checks the two strikes of the spread against their immediate neighbours, which is where a spread's own
 * mark comes from. Returns { ok, violations } — `ok` is true when the chain nearby is self-consistent, and
 * ABSTAINS (true) wherever a neighbour is simply not quoted, so a thin chain is never mistaken for a
 * broken one.
 */
// TOLERANCE (2026-11-29, user): an inversion of up to $0.50 is quote noise, not a broken chain. Measured on 11-09..11-27
// against the same cover's next clean look: refusals on inversions <= $0.50 were confirmed real 57-83% of the time
// (677 refusals; a look that passed every check is confirmed 61%), those over $1.00 only 5%. The 09-16 breakage this
// check exists for was dollars wide. opts.tol overrides; 0 restores the strict rule.
const MONOTONIC_TOL = 0.50;
function chainMonotonic(legs, getLeg, incr, opts) {
  const step = incr || 10;
  const tol = opts && opts.tol != null ? opts.tol : MONOTONIC_TOL;
  const violations = [];
  for (const l of legs || []) {
    if (l.strike == null || !l.type) continue;
    const here = getLeg(l.type, l.strike);
    if (!here || here.mid == null) continue;
    for (const dir of [-1, 1]) {
      const k = l.strike + dir * step;
      const nb = getLeg(l.type, k);
      if (!nb || nb.mid == null) continue;                       // not quoted -> abstain, do not accuse
      // A call is worth MORE at the lower strike; a put is worth more at the higher one.
      const cheaperSide = l.type === 'C' ? (dir > 0) : (dir < 0);
      const ok = cheaperSide ? nb.mid <= here.mid + tol : nb.mid >= here.mid - tol;
      if (!ok) violations.push({ type: l.type, at: l.strike, mid: here.mid, neighbour: k, neighbourMid: nb.mid });
    }
  }
  return { ok: violations.length === 0, violations };
}

/**
 * PARITY-FAIR COMBO — each IN-THE-MONEY leg revalued from the OTHER option type at its strike.
 *
 * Put-call parity at 0DTE (r ~ 0): C(K) - P(K) = S - K. So an ITM call is worth P(K) + (S - K) and an ITM put
 * C(K) + (K - S), where the other-type quote is the OTM one — the liquid, frequently-updated side. OTM legs keep
 * their own mid. Returns { fair, mark, width, anyItm } in the engine's sign convention (long +, short -), or null
 * when spot is unknown or any ITM leg lacks the other-type quote (ABSTAIN — a thin chain is not a bad one).
 *
 * WHY (2026-10-17). Stale deep-ITM leg mids dragged cheap ITM debit covers to ~W/2 on a 0..2W natural (10/16
 * v9-20 10:42:50: +C29630 -C29650 quoted 1.0 / 9.85 / 18.7, parity fair ~13.7). cheapOutlier's 40%-of-W floor
 * caught 22 of 751 such covers because the dips land at 47-58% of W. This targets the stale leg, not the width.
 */
function parityFairCombo(legs, getLeg, spot) {
  if (!(spot > 0) || !legs || !legs.length) return null;
  let fair = 0, mark = 0, anyItm = false;
  for (const l of legs) {
    const q = getLeg(l.type, l.strike);
    if (!q || q.mid == null) return null;
    const sgn = l.side === 'long' ? 1 : -1;
    mark += sgn * q.mid;
    const itm = l.type === 'C' ? l.strike < spot : l.strike > spot;
    if (!itm) { fair += sgn * q.mid; continue; }
    const o = getLeg(l.type === 'C' ? 'P' : 'C', l.strike);
    if (!o || o.mid == null) return null;
    anyItm = true;
    fair += sgn * (o.mid + Math.abs(spot - l.strike));
  }
  const ks = legs.map((l) => l.strike);
  return { fair: r2(fair), mark: r2(mark), width: Math.max(...ks) - Math.min(...ks), anyItm };
}

module.exports = { parityFairCombo, netQuote, parityCheck, parityDeviation, chainMonotonic, neighbourCheck, cheapOutlier, validateOpen, bullCallLegs, bearPutLegs, verticalSanity, quoteUsable };
