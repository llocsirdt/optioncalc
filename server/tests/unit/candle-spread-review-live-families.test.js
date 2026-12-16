'use strict';
// LIVE REVIEW, EVERY VARIANT (scripts/candle-spread/review-live-families.js, 2026-12-16). The pure pieces the report
// rests on, on a hand-built run record:
//   bookAt / floorPath   the book as it stood at a moment (a cover counts only once it has FILLED), and the floor
//                        minute by minute from it
//   dayFacts             a settled run -> result, end floor, opens / covered / uncovered, minutes to cover, opens the
//                        cap refused, and where the result came from (covered pairs, uncovered opens, hedges) with the
//                        cover effect: the pair's result minus what its open alone settles at
//   summarize / rank     a variant's days -> its row; rows ordered by days ending with a positive floor first
// Run: node server/tests/unit/candle-spread-review-live-families.test.js
const path = require('path');
const RV = require(path.join(__dirname, '..', '..', '..', 'scripts', 'candle-spread', 'review-live-families.js'));
const BV = require('../../src/candle-spread/book-value');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

ok(RV.famOf('v9sg-20-unc') === 'v9sg' && RV.famOf('v31tp-10') === 'v31tp' && RV.famOf('v21-10-f55-unc') === 'v21' && RV.famOf('v4-40') === 'v4' && RV.famOf('junk') === null, 'family = the name before the width');
ok(RV.median([3, 1, 2]) === 2 && RV.median([4, 1, 2, 3]) === 2.5 && RV.median([]) === null, 'median');

// ── a day: one bull pair locked by a tent, one bull left uncovered, one hedge ───────────────────────────────────
const T0 = Date.UTC(2026, 11, 15, 15, 0);                       // 10:00 ET
const C = (side, strike) => ({ side, type: 'C', strike }), P = (side, strike) => ({ side, type: 'P', strike });
const A = { id: 'a', side: 'bull', legs: [C('long', 100), C('short', 120)], limit: 10, quantity: 1, filled: true, fillEpoch: T0, openEpoch: T0,
  covered: true, coverLegs: [P('short', 120), P('long', 140)], coverLimit: 4, coverEpoch: T0 + 30 * 60000 };   // locks 20 - 10 - 4 = 6 -> $600
const B = { id: 'b', side: 'bull', legs: [C('long', 200), C('short', 220)], limit: 11, quantity: 1, filled: true, fillEpoch: T0 + 10 * 60000, openEpoch: T0 + 10 * 60000, covered: false };
const H = { id: 'h', side: 'raise', hedge: true, raise: true, legs: [P('long', 90), P('short', 80)], limit: 1, quantity: 1, filled: true, fillEpoch: T0 + 20 * 60000, covered: false };
const W = { id: 'w', side: 'bull', legs: [C('long', 300), C('short', 320)], limit: 9, quantity: 1, filled: false };   // a working open: not a position
const recOf = (settle, extra = {}) => {
  const rec = { tradeDate: '2026-12-15', config: { variant: 'vX-20', quantity: 1 }, state: { positions: [A, B, H, W], peakCashDeployed: 2600 }, events: [
    { type: 'candle_close', decisions: [{ action: 'open' }, { action: 'open-skip-governor' }, { action: 'open-skip-ceiling' }, { action: 'open-skip-pending' }, { action: 'cover-fill' }] },
    { type: 'candle_close', decisions: [{ action: 'open-skip-governor' }, { action: 'neutral' }] }], ...extra };
  const t = BV.terminalAt(rec, settle);
  rec.events.push({ type: 'eod_settlement', time: new Date(T0 + 6 * 3600000).toISOString(), settle, terminalPnl: t.total, floorPnl: 600, positions: t.positions });
  return rec;
};

// the book at a moment
{
  const pos = [A, B, H];
  ok(RV.bookAt(pos, T0 - 1).length === 0, 'before the first fill there is no book');
  const b1 = RV.bookAt(pos, T0 + 5 * 60000);
  ok(b1.length === 1 && b1[0].id === 'a' && b1[0].covered === false, 'at 10:05 only A is held, and its cover has not filled yet');
  const b2 = RV.bookAt(pos, T0 + 30 * 60000);
  ok(b2.length === 3 && b2.find((p) => p.id === 'a').covered === true, 'at 10:30 all three are held and A is covered');
  ok(A.covered === true && RV.bookAt(pos, T0)[0] !== A, 'the record itself is never changed');
  ok(RV.isHedge(H) && !RV.isHedge(A) && RV.isHedge({ wing: true }) && RV.isHedge({ fly: true }) && RV.isHedge({ manual: true }), 'raise / wing / fly / manual are hedges, not opens');
}
// the floor path, with a floor function that is easy to check by hand: $ at risk of the uncovered opens
{
  const risk = (b) => -b.filter((p) => !p.covered && !p.hedge).reduce((s, p) => s + p.limit * 100, 0);
  const fp = RV.floorPath([A, B, H], T0 + 59 * 60000, risk);
  // minutes 0-9: A alone (-1000); 10-29: A + B (-2100); 30-59: A covered, B open (-1100)
  ok(fp.minutes === 60 && near(fp.avg, (10 * -1000 + 20 * -2100 + 30 * -1100) / 60) && fp.peak === -1000 && fp.nonNegShare === 0, `floor path: time-weighted average, peak, minutes (${JSON.stringify(fp)})`);
  const lone = RV.floorPath([A], T0 + 59 * 60000, (b) => (b[0].covered ? 600 : -1000));
  ok(near(lone.nonNegShare, 30 / 60) && lone.peak === 600 && near(lone.avg, (30 * -1000 + 30 * 600) / 60), 'the share of minutes at or above zero starts when the cover FILLS');
  ok(RV.floorPath([], T0, risk) === null && RV.floorPath([W], T0, risk) === null, 'no filled position, no path');
  const real = RV.floorPath([A], T0 + 59 * 60000);
  ok(near(real.peak, 600) && near(real.avg, (30 * -1000 + 30 * 600) / 60), 'with the engine\'s bookFloor: -$1,000 until the tent fills, +$600 after');
}
// a settled day
{
  const d = RV.dayFacts(recOf(500));   // far above every strike: A's calls 20, its puts 0; B's calls 20; the hedge 0
  ok(near(d.terminal, 600 + 900 - 100), `result = pair $600 + uncovered $900 - hedge $100 (${d.terminal})`);
  ok(d.opens === 2 && d.covered === 1 && d.uncovered === 1 && d.hedges === 1, 'two opens (one covered), one hedge; the working order is not counted');
  ok(d.coverMins.length === 1 && near(d.coverMins[0], 30), 'cover time = cover fill minus open fill (30 minutes)');
  ok(d.refused === 3 && d.signals === 5, `the cap refused 3 opens out of 5 open decisions (${d.refused}, ${d.signals})`);
  ok(near(d.endFloor, 600 - 1100 - 100), `end floor = the lock, less everything still at risk (${d.endFloor})`);
  const s = d.src;
  ok(s.pairN === 1 && near(s.pair, 600) && s.pairLossN === 0 && near(s.held, 1000) && s.heldWinN === 1, 'the pair settled $600; its open alone would have settled $1,000');
  ok(s.costN === 1 && near(s.cost, -400) && s.helpN === 0, 'so that cover COST $400');
  ok(s.uncN === 1 && near(s.unc, 900) && s.uncWinN === 1 && s.hedgeN === 1 && near(s.hedge, -100), 'the uncovered open and the hedge are booked on their own lines');
  ok(d.peakCash === 2600 && d.path && d.path.minutes > 300, 'capital and the floor path come along');
  // the same book on a day that collapses: the tent SAVES the pair, the uncovered open loses everything
  const x = RV.dayFacts(recOf(50)).src;
  ok(near(x.pair, 600) && near(x.held, -1000) && x.helpN === 1 && near(x.help, 1600) && x.costN === 0, 'below every strike the cover helped by $1,600');
  ok(near(x.unc, -1100) && x.uncWinN === 0 && near(x.hedge, 900), 'the uncovered open loses its whole cost; the put hedge pays');
  // on the shared strike the pair is worth its peak
  ok(near(RV.dayFacts(recOf(120)).src.pair, 2600), 'on the shared strike the pair settles at its peak ($2,600)');
}
// a run with no priced settlement is not a day
{
  const r = recOf(500); r.events = r.events.filter((e) => e.type !== 'eod_settlement');
  ok(RV.dayFacts(r) === null, 'no settlement -> left out');
  const u = recOf(500); u.events[u.events.length - 1].terminalPnl = null;
  ok(RV.dayFacts(u) === null, 'a settlement that could not be priced -> left out');
}
// a variant's row
{
  const day = (date, terminal, endFloor, opens, covered, extra = {}) => ({ date, terminal, endFloor, opens, covered, uncovered: opens - covered, hedges: 0, coverMins: extra.mins || [], refused: extra.refused || 0,
    peakCash: 1000, path: opens ? { avg: extra.avg != null ? extra.avg : endFloor, nonNegShare: extra.nn != null ? extra.nn : 0, peak: 0, minutes: extra.minutes || 100 } : null, src: extra.src || { pairN: covered, pair: 0 } });
  const s = RV.summarize([day('2026-12-03', -300, -500, 2, 1, { mins: [10], refused: 2, avg: -400, nn: 0.25, minutes: 100 }), day('2026-12-01', 500, 200, 2, 2, { mins: [20, 40], avg: 100, nn: 1, minutes: 300 }),
    day('2026-12-02', 0, 0, 0, 0), day('2026-12-04', -400, -100, 1, 0)]);
  ok(s.days === 4 && s.traded === 3 && s.win === 1 && s.loss === 2, 'days, traded days, wins and losses (a flat day is neither)');
  ok(s.net === -200 && near(s.avg, -50) && s.best === 500 && s.worst === -400, 'net, average per day, best, worst');
  ok(s.maxDD === -700, `max drawdown is read in DATE order: +500, then down to -200 (${s.maxDD})`);
  ok(s.endFloorPos === 1 && s.endFloorNonNeg === 1 && near(s.endFloorAvg, (200 - 500 - 100) / 3), 'days ending with a positive floor, counted over traded days');
  ok(near(s.intradayFloorAvg, (-400 * 100 + 100 * 300 + -100 * 100) / 500) && near(s.intradayNonNeg, (0.25 * 100 + 1 * 300 + 0) / 500), 'intraday floor is weighted by the minutes a book was held');
  ok(near(s.opensPerDay, 5 / 4) && near(s.coveredShare, 3 / 5) && near(s.uncoveredPerDay, 2 / 4) && s.coverMinMedian === 20 && near(s.refusedPerDay, 0.5), 'opens a day, share covered, uncovered a day, median minutes to cover, refusals a day');
  ok(s.src.pairN === 3, 'the where-it-came-from lines add up across the days');
  const none = RV.summarize([day('2026-12-01', 0, 0, 0, 0)]);
  ok(none.traded === 0 && none.intradayFloorAvg === null && none.coveredShare === null && none.endFloorAvg === 0, 'a variant that never traded has no floor to report');
}
// the order
{
  const row = (v, endFloorPos, traded, endFloorAvg, net) => ({ v, s: { endFloorPos, traded, endFloorAvg, net } });
  const got = RV.rank([row('lots-of-money', 0, 10, -900, 9000), row('half', 5, 10, -50, -100), row('two-of-three', 2, 3, -400, -300), row('half-better-floor', 5, 10, 20, -500), row('half-same-floor-more-net', 5, 10, -50, 400), row('never-traded', 0, 0, 0, 0)]).map((r) => r.v);
  ok(got.join() === 'two-of-three,half-better-floor,half-same-floor-more-net,half,lots-of-money,never-traded', `floor days first, then the end floor, then the net (${got.join()})`);
}
console.log(`review live families: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
