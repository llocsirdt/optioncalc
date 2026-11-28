'use strict';
// BACKTEST 1m-CLOSE COVER DWELL (opts.coverFillCloses; experiment 2026-11-28, default off), on real days with 1m candles.
//   - unset / 0 must be byte-identical: the experiment must not leak into the baseline;
//   - on, it must refuse fills that the bar-extreme test takes (counter > 0) and change some days;
//   - it can only remove fills: N=1 covers <= extreme covers, N=2 refuses at least as often as N=1;
//   - a day without 1m candles is untouched (the extreme test stands);
//   - the roster default leaves it off, and env.coverFillCloses reaches optsFor.
const path = require('path'), fs = require('fs');
process.env.CANDLE_SPREAD_RUNS_DIR = fs.mkdtempSync(path.join(require('os').tmpdir(), 'cs-bcc-'));
const DIR = path.join(process.cwd(), 'tests/backtest/backtest-data-5m-combined');
const RAW = path.join(process.cwd(), 'signal-lab-data/raw-1m');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
if (!fs.existsSync(DIR) || !fs.existsSync(RAW)) { console.log('dataset absent — skipped\n\n0 passed, 0 failed'); process.exit(0); }
const E = require('../../src/candle-spread/backtest/backtest-v6-5m');
const { optsFor } = require('../../src/candle-spread/backtest/opts-for');
const { buildRuns } = require('../../src/candle-spread/index');
const all = E.load5mDays(DIR);
E.attachSub1m(all, RAW);
const with1m = all.filter((d) => d.has1m).slice(-12);
const no1m = all.filter((d) => !d.has1m).slice(-3);
const v = buildRuns().find((r) => r.variant === 'v7-10');
const fn = (A, p, ctx) => v.signalFn(A, p, { ...ctx, cfg: v.signalCfg || {} });
const base = optsFor(v, { intradayIV: true, hasPx: true, where: 'test', openFillModel: 'ladder', subBarFill: '1m' });
ok(base.coverFillCloses === undefined, 'roster default: the close dwell is off');
ok(optsFor(v, { intradayIV: true, hasPx: true, where: 'test', coverFillCloses: 2 }).coverFillCloses === 2, 'env.coverFillCloses reaches the engine options');
const covers = (r) => r.filled - r.naked;   // opens that filled and did not end the day naked
let same0 = 0, refused1 = 0, refused2 = 0, changed = 0, c0 = 0, c1 = 0, c2 = 0;
for (const d of with1m) {
  const a = E.runDay5m(d.bars, fn, base);
  const z = E.runDay5m(d.bars, fn, { ...base, coverFillCloses: 0 });
  const r1 = E.runDay5m(d.bars, fn, { ...base, coverFillCloses: 1 });
  const r2 = E.runDay5m(d.bars, fn, { ...base, coverFillCloses: 2 });
  if (a.terminal === z.terminal && JSON.stringify(a.lock) === JSON.stringify(z.lock)) same0++;
  ok(a.coverFillCloses === undefined && r1.coverFillCloses && r1.coverFillCloses.closes === 1, 'stats only when on');
  refused1 += r1.coverFillCloses.refused; refused2 += r2.coverFillCloses.refused;
  if (r1.terminal !== a.terminal) changed++;
  c0 += covers(a); c1 += covers(r1); c2 += covers(r2);
}
ok(same0 === with1m.length, `coverFillCloses 0 is byte-identical to unset (${same0}/${with1m.length})`);
ok(refused1 > 0, `N=1 refuses extreme-touch fills that no 1m close reached (${refused1} bar tests)`);
ok(c1 <= c0 && c2 <= c1, `the dwell only removes covers (extreme ${c0} >= N=1 ${c1} >= N=2 ${c2})`);
ok(refused2 >= refused1, `N=2 refuses at least as often as N=1 (${refused2} vs ${refused1})`);
ok(changed > 0, `the dwell changes the result on some 1m days (${changed}/${with1m.length})`);
console.log(`  (covers booked over ${with1m.length} days: extreme ${c0}, N=1 ${c1}, N=2 ${c2})`);
for (const d of no1m) {
  const a = E.runDay5m(d.bars, fn, base), r = E.runDay5m(d.bars, fn, { ...base, coverFillCloses: 2 });
  ok(a.terminal === r.terminal && r.coverFillCloses.refused === 0, `a day without 1m candles is untouched (${d.date})`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
