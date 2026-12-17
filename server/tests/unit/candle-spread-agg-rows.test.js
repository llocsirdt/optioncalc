'use strict';
// AGGREGATED-ANALYSIS ROWS, server side (signals/agg-rows.js, 2026-12-16) and the study's event rules
// (scripts/ndx-research/agg-rows-study.js). Pins:
//   1) the module reproduces the table the page shows: every row of 2026-12-16 from production's /candleanalysis
//      (BB Σ, Trend Σ, each timeframe's score, the colour), from the 1m candles alone
//   2) the scores by hand: BB score sign and scale, trend score steps, colour thresholds
//   3) REPAINT: a row's 5m / 15m score as seen at minute T is the forming candle's, and settles when the bucket closes;
//      rowAt(.., T) never reads a candle after T
//   4) runStopped and the study's event stream: wait, minimum run, one event per run, the slack, today only
//   5) the spread placements on the anchor and their payoff
// Run: node server/tests/unit/candle-spread-agg-rows.test.js
const path = require('path'), fs = require('fs');
const AG = require('../../src/candle-spread/signals/agg-rows');
const ST = require(path.join(__dirname, '..', '..', '..', 'scripts', 'ndx-research', 'agg-rows-study.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

// ── 1) the served table ─────────────────────────────────────────────────────────────────────────────────────────
{
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'agg-rows-served-nq-2026-12-16.json'), 'utf8'));
  const c = fx.rows.map((r) => ({ day: r[0], m: r[1], open: r[2], high: r[3], low: r[4], close: r[5] }));
  const b = AG.build(c);
  let n = 0, bad = 0, badCol = 0, badTr = 0, badParts = 0; const cols = {};
  for (let i = 0; i < c.length; i++) { if (c[i].day !== '2026-12-16') continue; n++;
    const r = AG.rowAt(b, i), s = fx.rows[i];
    if (!near(r.bbSum, s[6], 1e-6)) bad++;
    if (r.trendSum !== s[7]) badTr++;
    if (!near(r.bb1, s[8], 1e-6) || !near(r.bb5, s[9], 1e-6) || !near(r.bb15, s[10], 1e-6) || r.tr1 !== s[11] || r.tr5 !== s[12] || r.tr15 !== s[13]) badParts++;
    if (AG.colourOf(s[6]) !== r.colour) badCol++; cols[r.colour || 'none'] = (cols[r.colour || 'none'] || 0) + 1; }
  ok(n === 390, `a full session of served rows (${n})`);
  ok(bad === 0 && badTr === 0, `BB Σ and Trend Σ equal the served values on every row (${bad} / ${badTr} differ)`);
  ok(badParts === 0, `each timeframe's BB and trend score equals the served one (${badParts} rows differ)`);
  ok(badCol === 0 && cols.green > 0 && cols.red > 0 && cols.blue > 0, `the row colours are the page's (${JSON.stringify(cols)})`);
}
// ── 2) the scores ───────────────────────────────────────────────────────────────────────────────────────────────
{
  const flat = Array(19).fill(100);
  ok(AG.bbScore(flat) === 0 && AG.bbScore(Array(20).fill(100)) === 0, 'fewer than 20 closes, or no spread at all -> 0');
  const up = AG.bbScore(flat.concat([110])), dn = AG.bbScore(flat.concat([90]));
  ok(up < 0 && dn > 0 && near(up, -dn), `ABOVE the middle band is negative, below is positive (${up.toFixed(3)}, ${dn.toFixed(3)})`);
  // 19 x 100 and one 110: mean 100.5, population sd = sqrt((19 x 0.25 + 90.25) / 20); score = (mid - close) / (2 sd)
  ok(near(up, (100.5 - 110) / (2 * Math.sqrt((19 * 0.25 + 90.25) / 20))), 'the scale: (middle - close) / (2 x population sigma), so -1 is the upper band');
  ok(near(AG.bbScore([1, 2, 3].concat(flat, [110])), up), 'only the last 20 closes are read');
  const k = (h, l, c) => ({ high: h, low: l, close: c });
  ok(AG.trendScore([k(10, 5, 8)]) === 0, 'one candle: nothing to compare');
  ok(AG.trendScore([k(10, 5, 8), k(11, 6, 9)]) === 4 && AG.trendScore([k(10, 5, 8), k(9, 4, 7)]) === -4, 'a higher high, low and close is +1 +1 +2; the mirror is -4');
  ok(AG.trendScore([k(10, 5, 8), k(11, 5, 8)]) === 1 && AG.trendScore([k(10, 5, 8), k(10, 5, 9)]) === 2, 'each part counts on its own; an equal value counts nothing');
  const rising = Array.from({ length: 30 }, (_, i) => k(10 + i, 5 + i, 8 + i));
  ok(AG.trendScore(rising) === 40 && AG.trendScore(rising.slice(0, 6)) === 20, 'at most the last 10 steps (range +-40)');
  ok(AG.colourOf(2) === 'green' && AG.colourOf(1.99) === null && AG.colourOf(-2) === 'red' && AG.colourOf(-1.99) === null, 'green at 2 or more, red at -2 or less');
  ok(AG.colourOf(0.5) === 'blue' && AG.colourOf(-0.5) === 'blue' && AG.colourOf(0.51) === null && AG.colourOf(0) === 'blue', 'blue within 0.5 of zero');
}
// ── 3) repaint ──────────────────────────────────────────────────────────────────────────────────────────────────
{
  // two flat days, then a third day that drops in its first 15-minute candle and recovers inside it
  const mk = (day, f) => Array.from({ length: 390 }, (_, i) => { const p = f(i); return { day, m: 570 + i, open: p, high: p + 0.5, low: p - 0.5, close: p }; });
  const wob = (i) => 1000 + (i % 7) - 3;
  const path3 = (i) => (i < 6 ? 1000 - 8 * (i + 1) : i < 15 ? 952 + 6 * (i - 5) : 1006 + (i % 5));
  const c = [...mk('2026-01-05', wob), ...mk('2026-01-06', wob), ...mk('2026-01-07', path3)], s = 780;
  const b = AG.build(c);
  ok(b.e5[s] === s + 4 && b.e5[s + 4] === s + 4 && b.e5[s + 5] === s + 9 && b.e15[s] === s + 14 && b.e15[s + 15] === s + 29, 'each row knows the last minute of its 5m and 15m candle');
  ok(b.e5[c.length - 1] === c.length - 1 && b.e15[c.length - 3] === c.length - 1, 'the last, still-open candles end at the last row');
  // the row at minute 5 of the day (price at its low): as seen then, and once its 15m candle has closed higher
  const i = s + 5, seen = AG.rowAt(b, i, i), later = AG.rowAt(b, i, s + 14), final = AG.rowAt(b, i);
  ok(seen.bb1 === later.bb1 && later.bb1 === final.bb1, 'a row\'s own 1m score never changes');
  ok(seen.bb15 > final.bb15 + 0.5, `its 15m score as seen at the low is far more stretched than the settled one (${seen.bb15.toFixed(2)} -> ${final.bb15.toFixed(2)})`);
  ok(near(later.bb15, final.bb15) && near(AG.rowAt(b, i, s + 9).bb5, final.bb5), 'once the candle has closed, the as-seen value IS the settled value');
  ok(seen.colour === 'green' && final.colour !== 'green', `so the row was green when it appeared and is not green in the settled table (${seen.colour} -> ${final.colour})`);
  ok(near(AG.bbSumAt(b, i, i), seen.bbSum) && near(AG.bbSumAt(b, i), final.bbSum), 'bbSumAt is the same number as rowAt');
  // no look-ahead: changing every candle AFTER T leaves every row as seen at T untouched
  const T = s + 7, c2 = c.map((x, k) => (k > T ? { ...x, open: x.open + 300, high: x.high + 300, low: x.low + 300, close: x.close + 300 } : x)), b2 = AG.build(c2);
  let same = true; for (let k = s - 30; k <= T; k++) if (!near(AG.bbSumAt(b, k, T), AG.bbSumAt(b2, k, T)) || AG.rowAt(b, k, T).trendSum !== AG.rowAt(b2, k, T).trendSum) same = false;
  ok(same, 'rows as seen at T do not depend on any candle after T');
  ok(!near(AG.bbSumAt(b, T, Infinity), AG.bbSumAt(b2, T, Infinity)), '...while the settled value of the same row does');
}
// ── 4) a run that has stopped, and the event stream ─────────────────────────────────────────────────────────────
{
  // a table we control: bb1 carries the whole sum; the 5m / 15m parts are zero
  const tbl = (sums) => { const n = sums.length; const z = () => new Float64Array(n); const e = Int32Array.from({ length: n }, (_, i) => i);
    return { n, bb1: Float64Array.from(sums), tr1: z(), p5bb: z(), p5tr: z(), p15bb: z(), p15tr: z(), e5: e, e15: e }; };
  const G = 2.5, R = -2.5, B = 0, U = 1.2;
  //          0  1  2  3  4  5  6  7  8  9 10 11 12 13 14
  const t = tbl([U, G, G, G, U, U, U, U, B, B, U, U, R, U, U]);
  ok(AG.runStopped(t, 4, 'green', { wait: 2 }) === null, 'one uncoloured row is not two');
  const r = AG.runStopped(t, 5, 'green', { wait: 2, minRun: 2 });
  ok(r && r.anchor === 3 && r.run === 3, 'two rows after a three-row green run: anchored on the last green row');
  ok(AG.runStopped(t, 5, 'green', { wait: 2, minRun: 4 }) === null && AG.runStopped(t, 5, 'green', { wait: 2, minRun: 3 }), 'the run must be long enough');
  ok(AG.runStopped(t, 6, 'green', { wait: 2 }) === null && AG.runStopped(t, 6, 'green', { wait: 3 }).anchor === 3, 'runStopped is exact: the 3rd row is wait 3, not wait 2');
  ok(AG.runStopped(t, 5, 'green', { wait: 2, minRun: 2, from: 3 }) === null && AG.runStopped(t, 5, 'green', { wait: 2, minRun: 1, from: 3 }).run === 1, 'rows before `from` (yesterday) never count toward the run');
  ok(AG.runStopped(t, 11, 'blue', { wait: 2 }).anchor === 9 && AG.runStopped(t, 14, 'red', { wait: 2, minRun: 1 }).anchor === 12 && AG.runStopped(t, 14, 'red', { wait: 2, minRun: 2 }) === null, 'the same rule for blue and red');
  ok(ST.lastRun(ST.coloursBack(t, 6, 0, false), 'green').n0 === 3 && ST.lastRun(ST.coloursBack(t, 6, 0, false), 'green').run === 3 && ST.lastRun(ST.coloursBack(t, 6, 0, false), 'red') === null, 'lastRun: rows since the colour last showed, and that run\'s length');
  ok(ST.coloursBack(t, 6, 4, false).length === 3 && ST.coloursBack(t, 14, 0, false, 5).length === 5, 'the look-back stops at the day\'s first row and at its limit');
  // the stream: one event per run and wait; minuteOf puts row 0 at 09:30
  const ev = ST.dayEvents(t, 0, 14, (i) => 570 + i);
  const of = (colour, N) => ev.filter((x) => x.colour === colour && x.N === N);
  ok(of('green', 1).length === 1 && of('green', 1)[0].T === 4 && of('green', 2)[0].T === 5 && of('green', 3)[0].T === 6, 'the green run fires once per wait, at its Nth uncoloured row');
  ok(of('green', 2)[0].anchor === 3 && of('green', 2)[0].run === 3 && of('green', 2)[0].tc === 576, 'the event carries the anchor, the run length and the minute it closes');
  ok(of('blue', 2).length === 1 && of('blue', 2)[0].T === 11 && of('red', 1)[0].T === 13, 'blue and red runs fire the same way');
  ok(ev.every((x) => x.n0 >= x.N && x.n0 <= x.N + 2), 'an event is never more than two rows late');
  // a run first seen late (the rows before it are outside the entry hours) fires only the waits it is still within two rows of
  const g = (list, N) => list.filter((x) => x.colour === 'green' && x.N === N);
  const late3 = ST.dayEvents(t, 0, 14, (i) => 564 + i);   // row 6 closes 09:31: three rows after the green run
  ok(g(late3, 1).length === 1 && g(late3, 1)[0].T === 6 && g(late3, 1)[0].n0 === 3 && g(late3, 2).length === 1 && g(late3, 3).length === 1, 'three rows late: waits 1, 2 and 3 all fire on the first row inside the entry hours');
  const late5 = ST.dayEvents(t, 0, 14, (i) => 562 + i);   // row 8 closes 09:31: five rows after it
  ok(g(late5, 1).length === 0 && g(late5, 2).length === 0 && g(late5, 3).length === 1 && g(late5, 5).length === 1, 'five rows late: too stale for waits 1 and 2, still inside the slack for 3, 4 and 5');
  ok(late3.every((x) => x.tc >= 571), 'nothing fires before 09:31');
  ok(ST.dayEvents(t, 0, 14, (i) => 570 + i, { lastMin: 575 }).every((x) => x.tc <= 575), 'no event after the last entry minute');
  // repaint: a row that is green only as seen, not once settled
  const rp = tbl([U, U, U, U, U, U]); rp.p5bb[1] = 1.5; rp.p5bb[2] = 0; rp.e5[1] = 2;   // row 1: as seen 2.7 (green), settled 1.2
  ok(ST.dayEvents(rp, 0, 5, (i) => 570 + i).some((x) => x.colour === 'green') === false, 'a single green row is too short for the default streams to matter here');
  ok(AG.colourOf(AG.bbSumAt(rp, 1, 1)) === 'green' && AG.colourOf(AG.bbSumAt(rp, 1, 2)) === null && ST.coloursBack(rp, 1, 0, false)[0] === 'green' && ST.coloursBack(rp, 1, 0, true)[0] === null, 'coloursBack reads the view it is asked for');
}
// ── 5) placements on the anchor ─────────────────────────────────────────────────────────────────────────────────
{
  const A = 20000, W = 20;
  ok(ST.centreOf(A, 1, -0.5, W) === 19990 && ST.centreOf(A, 1, 0, W) === 20000 && ST.centreOf(A, 1, 0.5, W) === 20010, 'bull: short leg on the anchor = strikes 19980 / 20000; centred; long leg on it = 20000 / 20020');
  ok(ST.centreOf(A, -1, -0.5, W) === 20010 && ST.centreOf(A, -1, 0.5, W) === 19990, 'bear: the mirror (short leg on the anchor = puts 20020 / 20000)');
  const sig = 60, far = ST.tradeOf(1, A, -0.5, W, 20030, 20100, sig), near0 = ST.tradeOf(1, A, 0.5, W, 20030, 20100, sig);
  ok(near(far.payoff, 1) && near(near0.payoff, 1) && far.price > near0.price && near(far.pnl, 1 - far.price), 'a close above both pays the full width; the lower strikes cost more');
  ok(near(ST.tradeOf(1, A, -0.5, W, 20030, 19990, sig).payoff, 0.5) && near(ST.tradeOf(1, A, 0, W, 20030, 19990, sig).payoff, 0) && near(ST.tradeOf(-1, A, -0.5, W, 19970, 20010, sig).payoff, 0.5), 'a close between the strikes pays its share');
  ok(ST.PLACES.length === 3 && ST.CAP[1] === 0.55 && ST.CAP[-1] === 0.5 && ST.WAITS.join() === '1,2,3,4,5', 'three placements, waits 1-5, the price rule 0.55 / 0.50');
}
console.log(`agg rows: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
