'use strict';
// THE STRATEGY INSPECTOR'S DATA (backtest/inspect-day.js, 2026-12-16): one strategy on one date, with every order's
// life and the signal at every 5m close. Pins, on real dataset days:
//   1) the day it runs IS the baselines' day: same result as runDay5m driven the way build-backtest-baselines.js
//      drives it (whole dataset, contexts built in one pass), for plain, state-rule and natural-cover families
//   2) the agg-rows table built from the in-repo 1m capture does not depend on how many earlier days are loaded
//   3) the response adds up: order results sum to the day's result; every mark belongs to an order or a refusal and
//      sits on a 5m close; no position is unexplained; the chart candles are the engine's own bars
//   4) a family whose context is missing says so instead of showing a quiet empty day
//   5) errors carry their codes
//   6) NOTHING UNDER server/src READS OUTSIDE THE REPO (the first version read ~/Downloads and froze the dev server)
// Run: node server/tests/unit/candle-spread-inspect-day.test.js
const fs = require('fs'), path = require('path');
const E = require('../../src/candle-spread/backtest/backtest-v6-5m');
const I = require('../../src/candle-spread/backtest/inspect-day');
const cs = require('../../src/candle-spread');
const SR = require('../../src/candle-spread/signals/state-rule');
const AG = require('../../src/candle-spread/signals/agg-rows');
const TG = require('../../src/candle-spread/backtest/backtest-target');
const { optsFor } = require('../../src/candle-spread/backtest/opts-for');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

// ── 6) first, because it needs no data: no server code reaches outside the repo ──────────────────────────────────
{
  const SRC = path.join(__dirname, '..', '..', 'src');
  const files = [];
  (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (f.name === 'node_modules') continue; const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.js$/.test(f.name)) files.push(p); } })(SRC);
  const bad = [];
  for (const f of files) {
    const code = fs.readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
    if (/homedir\(|['"]Downloads['"]|['"]scripts['"]|\.\.\/scripts\/|\/scripts\//.test(code)) bad.push(path.relative(SRC, f));
  }
  ok(files.length > 50 && bad.length === 0, `no server file reads the home directory or loads from scripts/ (${files.length} files; offenders: ${bad.join(', ') || 'none'})`);
}

const DIR = path.join(__dirname, '../../../tests/backtest/backtest-data-5m-combined');
if (!fs.existsSync(DIR)) { console.log('  (backtest dataset not present: the data checks are skipped)'); console.log(`inspect day: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }

(async () => {
  const by = new Map(cs.buildRuns().map((r) => [r.variant, r]));
  const etMin = (ms) => SR.etOf(ms).min;
  const hasRth = (d) => d.bars.some((b) => { const m = etMin(b.dt); return m >= 570 && m < 960; });
  const isoOf = (d) => SR.etOf(d.bars.find((b) => { const m = etMin(b.dt); return m >= 570 && m < 960; }).dt).date;
  // ── the baselines' recipe, over the whole dataset ──
  const all = E.load5mDays(DIR);
  if (fs.existsSync(I.RAW_1M)) E.attachSub1m(all, I.RAW_1M);
  // the day list and the state rule's sessions, as build-backtest-baselines.js takes them (dataset-days.js): traded days
  // are those the cash index was open; the sessions are every regular /NQ session, over the WHOLE dataset
  const DD = require('../../src/candle-spread/backtest/dataset-days');
  const days = all.filter(DD.tradeable);
  const env = { intradayIV: true, hasPx: all.some((d) => d.bars.some((b) => b.px)), noWings: false, where: 'test', openFillModel: 'ladder', subBarFill: '1m' };
  const stateDaily = new Map(); { const sessions = DD.signalSessions(all, { rawDir: I.RAW_1M }); for (const x of days) stateDaily.set(x, SR.dailyFor(sessions, isoOf(x))); }
  const priceOf = (b) => b.px || { open: b.analysis['5m'].open, close: b.analysis['5m'].close, high: b.analysis['5m'].high, low: b.analysis['5m'].low };
  const rth = TG.rthContextsForDataset(days, { dir: DIR, sub1mDir: I.RAW_1M, priceOf, isoOf }).ctx;
  const wrap = (v) => (A, p, ctx) => v.signalFn(A, p, { ...ctx, cfg: v.signalCfg || {} });
  const baseline = (v, d) => { const o = optsFor(v, env);
    return E.runDay5m(d.bars, wrap(v), o.natural ? { ...o, rthCtx: rth.get(isoOf(d)) } : o.stateRule ? { ...o, stateDaily: stateDaily.get(d) } : o); };

  // ── 1) the same day as the baselines ──
  const mid = days.findIndex((d) => isoOf(d) >= '2024-05-01'), afterHoliday = days.findIndex((d) => isoOf(d) >= '2024-05-28');
  const sample = days.slice(-4).concat(days.slice(mid, mid + 2), [days[afterHoliday]]);   // 2024-05-28: the day after Memorial Day
  const kept = [];
  for (const name of ['v9-20', 'v7-10', 'v4-40', 'v20-20', 'v30-20', 'v31tp-10', 'v12-20', 'v13-10']) {
    const v = by.get(name);
    for (const d of sample) {
      const iso = isoOf(d), r = baseline(v, d), x = await I.inspectDay({ date: iso, variant: name });
      ok(x.summary.result === r.terminal && x.summary.floor === r.floor && x.summary.opensFilled === r.opens && x.summary.covered === r.filled && x.summary.uncovered === r.naked,
        `${name} ${iso}: the inspector's day is the baselines' day (${x.summary.result} / ${r.terminal}, opens ${x.summary.opensFilled} / ${r.opens})`);
      if (x.orders.length) kept.push(x);
    }
  }
  ok(kept.length > 30, `the sample trades (${kept.length} days with orders)`);
  // ... and the CONTEXT handed to the engine is the baselines' own, value for value: a day's result can survive a context
  // that is one session off (the mutation check found exactly that), so the contexts are compared directly
  for (const d of sample) {
    const iso = isoOf(d), win = I.loadWindow(iso);
    const st = I.runInputs(by.get('v30-20'), win, iso).opts.stateDaily, want = stateDaily.get(d);
    ok(want && st && JSON.stringify(st) === JSON.stringify(want), `${iso}: the state rule's 20-session context is the baselines' (${st && st.asOf} / ${want && want.asOf}, mid ${st && Math.round(st.mid)} / ${want && Math.round(want.mid)})`);
    const rc = I.runInputs(by.get('v12-20'), win, iso).opts.rthCtx, wr = rth.get(iso);
    ok(wr && rc && rc.priorIso === wr.priorIso && rc.priorClose === wr.priorClose && rc.priorBars.length === wr.priorBars.length && JSON.stringify(rc.priorBars) === JSON.stringify(wr.priorBars),
      `${iso}: the natural-cover context is the baselines' (${rc && rc.priorBars.length} prior bars through ${rc && rc.priorIso})`);
  }
  { const x = await I.inspectDay({ date: isoOf(days[days.length - 2]), variant: 'v30-20' });
    ok(x.contexts.length === 1 && x.contexts[0].present && /through \d{4}-\d\d-\d\d/.test(x.contexts[0].detail), 'a state-rule day reports its 20-session context');
    const y = await I.inspectDay({ date: isoOf(days[days.length - 2]), variant: 'v12-20' });
    ok(y.contexts.length === 1 && y.contexts[0].present, 'a natural-cover day reports its prior-session context'); }

  // ── 2) the agg-rows table from the capture: the same rows however many earlier days are loaded ──
  const capDate = isoOf(days[days.length - 3]);
  const a6 = I.aggDayOf(capDate), a40 = I.aggDayOf(capDate, 40);
  if (a6.day && a40.day) {
    let same = 0, n = 0, coloured = 0;
    for (let k = 0; k <= a6.day.e - a6.day.s; k++) {
      n++;
      const r6 = AG.rowAt(a6.day.b, a6.day.s + k), r40 = AG.rowAt(a40.day.b, a40.day.s + k);
      const seen6 = AG.bbSumAt(a6.day.b, a6.day.s + k, a6.day.s + k), seen40 = AG.bbSumAt(a40.day.b, a40.day.s + k, a40.day.s + k);
      if (JSON.stringify(r6) === JSON.stringify(r40) && seen6 === seen40) same++;
      if (r6.colour) coloured++;
    }
    ok(n >= 380 && same === n, `${capDate}: every row of the 1m table is the same from 6 and from 40 earlier files (${same} of ${n})`);
    ok(coloured > 20, `and the table has coloured rows (${coloured})`);
    ok(a6.day.e - a6.day.s === a40.day.e - a40.day.s && a6.day.c[a6.day.s].m === 570, 'the day starts at 09:30 in both');
    const x = await I.inspectDay({ date: capDate, variant: 'v41-20' });
    ok(x.contexts[0].present && x.warnings.every((w) => !/needs/.test(w)), 'an agg-rows day on a captured date has its table');
    ok(x.bars.every((b) => b.trace && b.trace.family === 'agg-rows'), 'and every close carries the agg-rows trace');
  } else ok(!fs.existsSync(I.RAW_1M), `the capture has ${capDate} (${a6.error || a40.error})`);

  // ── 3) the response adds up ──
  const KINDS = new Set(['open-placed', 'open-fill', 'open-end', 'cover-placed', 'cover-fill', 'hedge', 'refused']);
  let marks = 0, covers = 0, hedges = 0, refused = 0, ended = 0;
  for (const x of kept) {
    const tag = `${x.variant} ${x.date}`;
    const sum = x.orders.reduce((a, o) => a + (o.result ? o.result.atSettle : 0), 0);
    ok(Math.abs(sum - x.summary.result) <= x.orders.length, `${tag}: the orders' results sum to the day's result (${sum} / ${x.summary.result})`);
    ok(x.orders.every((o) => o.kind !== 'other'), `${tag}: no position is on the book without an entry in the decision log`);
    ok(x.orders.filter((o) => o.status === 'filled').every((o) => o.result && o.fill && o.fill.epoch > 0), `${tag}: every filled order has its fill time and its result`);
    ok(x.orders.filter((o) => o.kind === 'open' && o.status !== 'filled').every((o) => o.end && !o.result && !o.covers.length), `${tag}: an open that never filled has an end and no result`);
    const epochs = new Set(x.bars.map((b) => b.epoch)), oid = new Set(x.orders.map((o) => o.id)), rid = new Set(x.refusals.map((r) => r.id));
    ok(x.markers.every((m) => KINDS.has(m.kind) && epochs.has(m.epoch) && (m.order ? oid.has(m.order) : rid.has(m.refusal)) && typeof m.text === 'string' && m.text.length > 5),
      `${tag}: every mark is of a known kind, on a 5m close, and belongs to an order or a refusal (${x.markers.length})`);
    ok(x.bars.reduce((a, b) => a + b.markers.length, 0) === x.markers.length, `${tag}: every mark is listed on its close`);
    ok(x.bars.every((b) => typeof b.held.bull === 'boolean' && typeof b.held.bear === 'boolean') && x.bars.some((b) => b.held.bull || b.held.bear), `${tag}: each close says which sides were held uncovered going in`);
    for (const o of x.orders) {
      if (o.kind !== 'open') continue;
      const mk = x.markers.filter((m) => m.order === o.id).map((m) => m.kind);
      const want = (o.fill ? 1 : 0) + (o.end ? 1 : 0) + (o.fill && o.fill.epoch === o.placed.epoch ? 0 : 1)
        + o.covers.reduce((a, c) => a + (c.fill ? 1 : 0) + (c.rest && !(c.fill && c.fill.epoch === c.rest.epoch) ? 1 : 0), 0);
      if (mk.length !== want) { ok(false, `${tag}: ${o.id} has ${mk.length} marks, its life has ${want} steps`); break; }
      if (o.fill && !(o.fill.epoch >= o.placed.epoch)) { ok(false, `${tag}: ${o.id} filled before it was placed`); break; }
      if (o.covers.some((c) => c.fill && o.fill && c.fill.epoch < o.fill.epoch)) { ok(false, `${tag}: ${o.id} covered before it filled`); break; }
    }
    marks += x.markers.length; covers += x.markers.filter((m) => m.kind === 'cover-fill').length; hedges += x.markers.filter((m) => m.kind === 'hedge').length;
    refused += x.refusals.length; ended += x.markers.filter((m) => m.kind === 'open-end').length;
    // the chart is the engine's input: each close of the day has its 5m candle, stamped at its START, same close
    const c5 = new Map(x.series['5m'].map((c) => [c.datetime, c]));
    ok(x.bars.every((b) => c5.has(b.epoch - 300000) && c5.get(b.epoch - 300000).close === b.signalClose), `${tag}: every close has its 5m candle on the chart, with the close the signal read`);
    const asc = (s) => s.every((c, i) => i === 0 || c.datetime > s[i - 1].datetime);
    ok(['5m', '15m', '60m'].every((tf) => x.series[tf].length > 0 && asc(x.series[tf])) && x.series['15m'].every((c) => c.datetime % 900000 === 0) && x.series['60m'].every((c) => c.datetime % 3600000 === 0),
      `${tag}: 5m / 15m / 60m series, in time order, on their own grid`);
    const b = x.bars[Math.floor(x.bars.length / 2)], i5 = b.indicators.find((r) => r.tf === '5m');
    ok(b.indicators.length === 4 && i5 && Math.abs(i5.bandPos - (b.signalClose - i5.bbLower) / (i5.bbUpper - i5.bbLower)) < 0.006 && c5.get(b.epoch - 300000).bbUpper === i5.bbUpper,
      `${tag}: the indicator table at a close is the same snapshot the chart draws`);
    ok(Math.abs(b.basis - (b.signalClose - b.underlying)) < 0.011 && (x.source.priced === 'NDX') === (Math.abs(b.basis) > 0.011), `${tag}: the basis is /NQ minus the pricing series (${x.source.priced})`);
  }
  ok(marks > 1500 && covers > 150 && hedges > 10 && refused > 10 && ended > 10, `the sample exercises fills, covers, hedges, refusals and cancellations (${marks} marks: ${covers} cover fills, ${hedges} hedges, ${refused} refusals, ${ended} ended unfilled)`);

  // ── 4) a missing context is said, not hidden ──
  { const x = await I.inspectDay({ date: isoOf(days[mid]), variant: 'v41-20' });
    ok(x.contexts[0].present === false && x.warnings.some((w) => /needs the day's 1-minute Aggregated Analysis table/.test(w)) && x.orders.length === 0,
      'an agg-rows strategy on a date before the 1m capture: no table, a warning, and no orders');
    ok(x.bars.length > 60 && x.bars.every((b) => !b.openSide), 'and the closes are still listed, each with no signal');
    ok(x.source.priced === '/NQ' && x.warnings.some((w) => /priced and settled off \/NQ/.test(w)), 'a date with no NDX series says it is priced off /NQ'); }

  // a day built on demand (the deployed server: no datasets) has no earlier sessions, and says which strategies that stops
  { const RDR = require('../../src/candle-spread/backtest/run-day-record'), real = RDR.resolveDay;
    const full = days.slice().reverse().find((d) => d.bars.length > 70);   // not the half day the set ends on
    RDR.resolveDay = async () => ({ day: full, partial: true });
    try {
      const x = await I.inspectDay({ date: '2030-01-07', variant: 'v30-20' });
      ok(x.source.onDemand && x.contexts[0].present === false && x.orders.length === 0 && x.warnings.some((w) => /needs the 20 regular sessions/.test(w)), 'on demand, a state-rule strategy has no 20-session context and says so');
      ok(x.warnings.some((w) => /still in progress/.test(w)) && x.warnings.some((w) => /Built on demand/.test(w)), 'and a session still running is flagged as the day so far');
      const y = await I.inspectDay({ date: '2030-01-07', variant: 'v9-20' });
      ok(y.source.onDemand && y.contexts.length === 0 && y.bars.length > 60 && y.series['5m'].length === full.bars.filter((b) => !b.officialClose).length && !y.series['1m'], `a strategy that needs no context runs on the built day alone (chart: that day's ${y.series['5m'].length} candles only)`);
    } finally { RDR.resolveDay = real; } }

  // ── 5) errors ──
  const code = async (args) => { try { await I.inspectDay(args); return 'none'; } catch (e) { return e.code; } };
  ok(await code({ date: '11/19/2026', variant: 'v9-20' }) === 'BAD_DATE', 'a malformed date');
  ok(await code({ date: isoOf(days[days.length - 1]), variant: 'v99-10' }) === 'NO_VARIANT', 'an unknown strategy');
  ok(await code({ date: '2019-01-02', variant: 'v9-20' }) === 'NO_DATASET', 'a date no dataset has, with nothing to build it from');
  const dates = I.availableDates();
  const sunday = dates.find((d) => new Date(d + 'T12:00:00Z').getUTCDay() === 0);
  if (sunday) ok(['NO_SESSION', 'NO_DATASET'].includes(await code({ date: sunday, variant: 'v9-20' })), `a date with no regular session (${sunday})`);
  ok(dates.length > 900 && dates[0] < '2023-01-01' && dates.every((d, i) => i === 0 || d > dates[i - 1]), `the dates list, oldest first (${dates.length})`);

  console.log(`inspect day: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
