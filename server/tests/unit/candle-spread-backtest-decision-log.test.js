'use strict';
// THE BACKTEST'S DECISION LOG (runDay5m opts.decisionLog, 2026-12-16; the Strategy Inspector reads it). Every signal,
// and every order the run places, fills, cancels or refuses, stamped with its bar. Pins, on real days:
//   1) asking for the log changes NOTHING in the run (same result, same opens, same covers)
//   2) the log adds up: one signal per acted bar; every fill has its placement; every position on the book at the end
//      has an open-fill; every cover fill has a cover-rest for the same position; stamps are inside the day
//   3) with a tracer (opts.traceFn) every signal carries the same trace the live trader records
//   4) nothing is recorded unless an array is supplied
// Run: node server/tests/unit/candle-spread-backtest-decision-log.test.js
const path = require('path'), fs = require('fs');
const E = require('../../src/candle-spread/backtest/backtest-v6-5m');
const cs = require('../../src/candle-spread');
const ST = require('../../src/candle-spread/signals/signal-trace');
const { optsFor } = require('../../src/candle-spread/backtest/opts-for');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

const DIR = path.join(__dirname, '../../../tests/backtest/backtest-data-5m-combined');
if (!fs.existsSync(DIR)) { console.log('  (backtest dataset not present: skipped)'); console.log('decision log: 0 passed, 0 failed'); process.exit(0); }
const by = new Map(cs.buildRuns().map((r) => [r.variant, r]));
const days = E.load5mDays(DIR).slice(-6);
const env = { intradayIV: true, hasPx: days.some((d) => d.bars.some((b) => b.px)), where: 'test', openFillModel: 'ladder', subBarFill: '1m' };
const wrap = (v) => (A, p, ctx) => v.signalFn(A, p, { ...ctx, cfg: v.signalCfg || {} });
const key = (legs) => (legs || []).map((l) => `${l.side[0]}${l.type}${l.strike}`).join(' ');
const seen = {};
let bookedAll = 0, hedgedAll = 0;
for (const name of ['v9-20', 'v7-10', 'v4-40', 'v12-20', 'v20-20']) {
  const v = by.get(name), tracer = ST.traceFor(name);
  for (const d of days) {
    // recordReplay only asks the engine to hand back the day's positions (run-day-record does the same); it decides nothing
    const o = { ...optsFor(v, env), recordReplay: true }, log = [];
    const plain = E.runDay5m(d.bars, wrap(v), o);
    const r = E.runDay5m(d.bars, wrap(v), { ...o, decisionLog: log, traceFn: tracer ? (A, p, ctx) => tracer(A, p, { ...ctx, cfg: v.signalCfg || {} }) : undefined });
    const tag = `${name} ${d.date}`;
    // 1) the run is untouched
    ok(r.terminal === plain.terminal && r.opens === plain.opens && r.filled === plain.filled && r.floor === plain.floor && r.naked === plain.naked, `${tag}: the same run with and without the log (${r.terminal} / ${plain.terminal})`);
    // 2) it adds up
    const of = (a) => log.filter((e) => e.action === a);
    for (const e of log) seen[e.action] = (seen[e.action] || 0) + 1;
    const t0 = Math.min(...d.bars.map((b) => b.dt)), t1 = Math.max(...d.bars.map((b) => b.dt));
    ok(log.every((e) => typeof e.action === 'string' && e.epoch >= t0 && e.epoch <= t1 && typeof e.et === 'string' && e.underlying > 0), `${tag}: every entry is stamped with its bar and the price`);
    ok(of('signal').length > 30 && new Set(of('signal').map((e) => e.epoch)).size === of('signal').length, `${tag}: one signal per acted bar (${of('signal').length})`);
    const placed = of('open'), fills = of('open-fill');
    ok(fills.every((f) => placed.some((p) => p.side === f.side && key(p.legs) === key(f.legs) && p.epoch <= f.epoch && (f.placedEpoch == null || p.epoch === f.placedEpoch))), `${tag}: every open fill has its placement (${fills.length} fills, ${placed.length} placed)`);
    const booked = r.positions.filter((p) => p.side === 'bull' || p.side === 'bear');
    bookedAll += booked.length;
    ok(booked.every((p) => fills.concat(placed.filter((x) => x.filled)).some((f) => f.side === p.side && key(f.legs) === key(p.legs))), `${tag}: every position on the book has an open fill in the log (${booked.length})`);
    const ended = fills.length + placed.filter((x) => x.filled).length + of('cancel-open').length + of('open-restrike').length + of('open-stale').length + of('open-expired').length;
    ok(ended >= placed.length, `${tag}: every placed open ends as a fill, a cancel, a re-strike or an expiry (${placed.length} placed, ${ended} ended)`);
    const cf = of('cover-fill'), cr = of('cover-rest');
    ok(cf.every((c) => cr.some((x) => x.of === c.of && x.epoch <= c.epoch)), `${tag}: every cover fill has a resting cover for the same position (${cf.length} of ${cr.length})`);
    ok(cf.length === r.filled + (r.positions || []).filter((p) => p.hedge && p.covered).length || cf.length === r.filled, `${tag}: cover fills in the log = covered positions (${cf.length} vs ${r.filled})`);
    ok(cf.every((c) => Number.isFinite(c.fill) && Number.isFinite(c.lockedFloor) && c.legs && c.legs.length === 2), `${tag}: a cover fill carries its legs, price and lock`);
    // every hedge, wing or fly on the book was logged when it was bought, with its legs and price. (The sample reaches the
    // offset, wing and floor-raise sites; no roster variant buys flies or harvest hedges, so those two notes are unreached.)
    const hedged = r.positions.filter((p) => p.hedge), hl = of('hedge');
    hedgedAll += hedged.length;
    ok(hl.length === hedged.length && hedged.every((p) => hl.some((h) => key(h.legs) === key(p.legs) && Math.abs(h.limit - p.limit) < 1e-9)), `${tag}: every hedge on the book is in the log (${hl.length} logged, ${hedged.length} held)`);
    // 3) the trace
    if (tracer) ok(of('signal').every((s) => s.trace && s.trace.family && Array.isArray(s.trace.triggers)), `${tag}: every signal carries its trace`);
    const fired = of('signal').filter((s) => s.openSide);
    ok(fired.every((s) => typeof s.reason === 'string' && s.reason.length > 0), `${tag}: a firing signal says why (${fired.length})`);
  }
}
ok(seen.open > 0 && seen['open-fill'] > 0 && seen['cover-rest'] > 0 && seen['cover-fill'] > 0 && seen.signal > 0, `the sample exercises opens, fills and covers (${JSON.stringify(seen)})`);
ok(Object.keys(seen).some((k) => /^open-skip|cancel-open|open-restrike|open-expired/.test(k)), 'and at least one refusal or cancellation');
ok(bookedAll > 100, `the positions checked against the log are real ones (${bookedAll})`);
ok(hedgedAll > 20, `and so are the hedges (${hedgedAll})`);
// 4) off by default, and only an array turns it on
{
  const v = by.get('v9-20'), o = optsFor(v, env), notArray = {};
  const r = E.runDay5m(days[0].bars, wrap(v), { ...o, decisionLog: notArray });
  ok(Object.keys(notArray).length === 0 && r.decisionLog === undefined, 'anything but an array records nothing');
}
console.log(`decision log: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
