#!/usr/bin/env node
'use strict';
/**
 * BACKTEST BASELINES — the per-variant "expected daily P&L" the live runs are graded against.
 *
 * Runs every LIVE variant (imported straight from server/.../index.js VARIANTS, so the config the server
 * trades IS the config measured here) through the validated 5m engine over the full NQ 24h history with
 * rthActionOnly (the faithful live model: 24h signal bands, RTH-only action). Emits avg daily TERMINAL
 * P&L + dispersion per variant to server/src/candle-spread/backtest-baselines.json, which the status
 * endpoint diffs today's live terminal against (vsBacktest).
 *
 * Anchor: v6 $20 reproduces the known $1,412,935 total ($1,532/day) — the byte-identical baseline.
 *
 * Usage: node scripts/candle-spread/build-backtest-baselines.js [--dataDir <5m dir>] [--dry]
 */
const path = require('path');
const fs = require('fs');
const { runDay5m, load5mDays } = require('./backtest-v6-5m');
const { makeGeo, makeAdaptiveGeo } = require('./backtest-width');
const { buildRuns, VARIANTS } = require('../../server/src/candle-spread/index');
const VC = require('../../server/src/candle-spread/variant-contract');
// Grade against the ACTUAL merged runs (BASE_RUNS defaults × VARIANTS) the server trades — so shared
// defaults like capital-recapture + leg-uniqueness are reflected in the baseline, not just per-variant knobs.
// --only <regex>: build just the variants whose name matches (e.g. a new family: --only '^v3[012]-'). A partial build is
// never the baseline, so it must come with --tag (checked where TAG is parsed) and writes its own files.
const _oi = process.argv.indexOf('--only');
const ONLY = _oi >= 0 ? new RegExp(String(process.argv[_oi + 1] || '')) : null;
const RUNS = ONLY ? buildRuns().filter((r) => ONLY.test(r.variant)) : buildRuns();
if (ONLY && !RUNS.length) { console.error(`--only ${ONLY} matches no roster variant`); process.exit(2); }

// A FLAG AND ITS VALUE MUST ARRIVE AS TWO ARGUMENTS. zsh does not word-split an unquoted $var, so a loop that built
// "--coverFillCloses 1" in a variable passed it as ONE argument: indexOf('--coverFillCloses') missed it and every arm
// silently ran the control (2026-11-28, a whole 3-arm sweep came back byte-identical). Refuse such an argument.
const _glued = process.argv.slice(2).filter((x) => /^--\S+\s/.test(x));
if (_glued.length) { console.error(`argument(s) with a flag and value glued together (quote/word-split problem): ${_glued.map((x) => JSON.stringify(x)).join(', ')}`); process.exit(2); }
const di = process.argv.indexOf('--dataDir');
const DIR = di >= 0 ? process.argv[di + 1] : path.join(__dirname, '..', '..', 'tests', 'backtest', 'backtest-data-5m-nq');
const DRY = process.argv.includes('--dry');
// OPEN FILL MODEL — 'ladder' is THE BASELINE MODEL since 2026-10-05: an open rests as one working order
// (walked by the open ladder, fillable from the next bar), the way v7-10's real opens work. The old
// instant-fill assumption overstated every baseline by ~half (fleet 129,249 -> 61,641/day, together with
// the roster's 1-tick cover rule). `--openFillModel immediate` reproduces the pre-2026-10-05 baselines.
const ofi = process.argv.indexOf('--openFillModel');
const OPEN_FILL = ofi >= 0 ? process.argv[ofi + 1] : 'ladder';
const OPEN_FILL_ENV = OPEN_FILL === 'immediate' ? {} : { openFillModel: OPEN_FILL };
// SUB-BAR FILL MODEL — the default since 2026-10-12 (accuracy rule): live places the cover on the open's fill
// (30s worker), so a new cover may only fill on prices AFTER that fill — 1m candles where we have them
// (--sub1m, NDX/NQ raw 1m), the inferred bar path elsewhere. The old model let it fill anywhere in the bar it
// was placed in (~30% of same-bar cover fills were look-ahead). `--subBarFill none` reproduces the old model.
const sbi = process.argv.indexOf('--subBarFill');
const SUB_FILL = sbi >= 0 ? process.argv[sbi + 1] : '1m';
const s1i = process.argv.indexOf('--sub1m');
const SUB1M_DIR = s1i >= 0 ? process.argv[s1i + 1] : path.join(__dirname, '..', '..', 'signal-lab-data', 'raw-1m');
if (SUB_FILL !== 'none') OPEN_FILL_ENV.subBarFill = SUB_FILL;
// INTRADAY-IV CORRECTION is now CANONICAL (2026-09-04). It reprices every leg with the calibrated
// time-of-day IV multiplier (shared/intraday-iv-correction.json via runDay5m opts.intradayIV), measured off
// the REAL captured chains — band-IV runs ~30% below real ATM IV at the open. Validated on 765 NQ days ×
// 60 variants: Spearman rho 0.990 vs the plain-BS baselines, 59/60 variants gain (median +9.3%), worst-day
// unchanged. STANDING RULE (user): any change that improves BACKTEST ACCURACY becomes the new baseline,
// even if it lowers the headline numbers — accuracy is the point of the backtest. `--noIntradayIV` runs
// the legacy flat-band-IV pricing for A/B only, into a separate file.
const INTRADAY_IV = !process.argv.includes('--noIntradayIV');
// A NON-DEFAULT dataset writes its own baselines file. The NQ history is the canon the live runs are
// graded against; an NDX validation run must never overwrite it just because it was pointed elsewhere.
const DEFAULT_DIR = path.join(__dirname, '..', '..', 'tests', 'backtest', 'backtest-data-5m-nq');
// --noWings: build the WINGS-OFF CONTROL for the whole roster. Wings are on for every variant, so the
// committed baseline alone cannot say what they are worth — "this run vs the previous run" only shows the
// variants that changed BETWEEN those runs, which is not the same question. This produces the other arm of
// the comparison. It writes to its own `-nowings` files and does NOT archive: it is a control, not a
// baseline, and must never be mistaken for (or overwrite) the real one.
const NO_WINGS = process.argv.includes('--noWings');
// --tag <name>: any other CONTROL arm (e.g. `CANDLE_SPREAD_GIVEUP=none ... --tag giveupoff`). Same rule as
// --noWings: its own `-<name>` files, never archived, never mistaken for the committed baseline.
const ti = process.argv.indexOf('--tag');
const TAG = ti >= 0 ? String(process.argv[ti + 1] || '').replace(/[^a-z0-9_-]/gi, '') : null;
if (ONLY && !TAG) { console.error('--only builds part of the roster and needs --tag <name> (it must not overwrite the baseline)'); process.exit(2); }
const suffix = (path.resolve(DIR) === path.resolve(DEFAULT_DIR) ? '' : '-' + path.basename(DIR).replace(/^backtest-data-5m-/, ''))
  + (NO_WINGS ? '-nowings' : '') + (TAG ? '-' + TAG : '');
const OUT = path.join(__dirname, '..', '..', 'server', 'src', 'candle-spread',
  (INTRADAY_IV ? 'backtest-baselines' : 'backtest-baselines-flativ') + suffix + '.json');
const usd = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');

// Live variant config -> 5m-engine opts. The engine reads caps/flags directly; width/shift/capFrac go
// through makeGeo; the signal's cfg (fiveMin/beWrong) is merged into ctx exactly as the live trader does.
// The mapping lives in server/src/candle-spread/backtest/opts-for.js so every consumer shares it —
// see the note there on why hand-copied versions of this kept silently dropping capabilities.
const { optsFor: buildOpts } = require('../../server/src/candle-spread/backtest/opts-for');
// The slip is folded in HERE, not at the call site. This wrapper took ONE argument, so a second argument
// passed by a caller was silently discarded — a 5-arm, 50-minute sweep returned byte-identical tables for
// slip 0 through 4 because every arm was really the control. Exactly the local-wrapper-swallows-the-option
// failure this repo keeps meeting. One place to set it means no call site can forget it.
// ORDER_SLIP is declared below; this body only runs when called, long after.
// OPEN_FILL_ENV folded in HERE for the same reason (2026-10-05: passing it at the call sites was swallowed by
// this one-argument wrapper, and a full rebuild came back labelled "opens ladder" with instant-fill numbers).
const optsFor = (v) => buildOpts(v, { intradayIV: INTRADAY_IV, hasPx: HAS_PX, noWings: NO_WINGS,
  where: 'build-backtest-baselines optsFor', ...OPEN_FILL_ENV,
  ...(typeof ORDER_SLIP !== 'undefined' && ORDER_SLIP != null ? { orderSlipTicks: ORDER_SLIP } : {}),
  ...(typeof GIVEUP_TRAIL !== 'undefined' && GIVEUP_TRAIL > 0 ? { giveUpTrail: GIVEUP_TRAIL } : {}),
  ...(typeof COVER_CLOSES !== 'undefined' && COVER_CLOSES > 0 ? { coverFillCloses: COVER_CLOSES } : {}),
  ...(typeof LOCK_STOP !== 'undefined' && LOCK_STOP != null ? { lockStopFloor: LOCK_STOP } : {}) });

const wrap = (v) => (A, p, ctx) => v.signalFn(A, p, { ...ctx, cfg: v.signalCfg || {} });

function stats(vals) {
  const n = vals.length, total = vals.reduce((a, b) => a + b, 0), avg = total / n;
  const variance = vals.reduce((a, b) => a + (b - avg) * (b - avg), 0) / n;
  const sorted = [...vals].sort((a, b) => a - b);
  // WIN/LOSS SPLIT. avgDaily alone cannot distinguish "wins often, small" from "wins rarely, big" —
  // two strategies with the same average and the same win rate can have completely different shapes, and
  // the shape is what determines whether a losing streak is survivable. Flat days (exactly 0 — no trade,
  // or a true scratch) belong to NEITHER bucket, which is why winRate and negDays need not sum to n.
  const wins = vals.filter(x => x > 0), losses = vals.filter(x => x < 0);
  const avgWin = wins.length ? wins.reduce((a, b) => a + b, 0) / wins.length : null;
  const avgLoss = losses.length ? losses.reduce((a, b) => a + b, 0) / losses.length : null;
  return {
    days: n, total: Math.round(total), avgDaily: Math.round(avg), stdevDaily: Math.round(Math.sqrt(variance)),
    median: Math.round(sorted[Math.floor(n / 2)]), worst: Math.round(sorted[0]), best: Math.round(sorted[n - 1]),
    negDays: losses.length, winRate: Math.round(wins.length / n * 100) / 100,
    flatDays: n - wins.length - losses.length,
    avgWin: avgWin == null ? null : Math.round(avgWin),
    avgLoss: avgLoss == null ? null : Math.round(avgLoss),
    // Payoff ratio: how many dollars a winning day makes per dollar a losing day costs. Combined with the
    // win rate this is the whole edge — winRate x avgWin + lossRate x avgLoss must reconstruct avgDaily.
    payoff: (avgWin != null && avgLoss) ? Math.round(avgWin / Math.abs(avgLoss) * 100) / 100 : null
  };
}

// Largest drawdown (peak-to-trough equity decline) confined to any rolling window of <= W consecutive days
// — i.e. the worst loss you could take over any W-day stretch. Returned NEGATIVE (a loss), 0 if never down.
// `daily` must be chronological (load5mDays sorts files by YYYY-MM-DD date).
function rollingDD(daily, W) {
  const cum = [0];
  for (let i = 0; i < daily.length; i++) cum.push(cum[i] + daily[i]);
  let maxDrop = 0;
  for (let b = 1; b < cum.length; b++) {
    let peak = -Infinity;
    for (let a = Math.max(0, b - W); a < b; a++) if (cum[a] > peak) peak = cum[a];
    if (peak - cum[b] > maxDrop) maxDrop = peak - cum[b];
  }
  return -Math.round(maxDrop);
}

const allDays = load5mDays(DIR);
if (!allDays.length) { console.error('no days loaded from', DIR); process.exit(1); }
const SUB1M_DAYS = SUB_FILL === '1m' && fs.existsSync(SUB1M_DIR) ? require('./backtest-v6-5m').attachSub1m(allDays, SUB1M_DIR) : 0;
// Does this dataset carry a separate NDX price series? (the dual NQ-signal/NDX-priced set does)
const HAS_PX = allDays.some(d => d.bars.some(b => b.px));

// A day is TRADEABLE only if it has a real RTH cash session (a bar in 09:30–16:00 ET). The 24h NQ feed
// includes Sunday-evening/holiday futures sessions with no cash session — untradeable for 0DTE NDX, they
// contribute $0 and would dilute the per-day average. Grade only against real trading days.
const etMin = ms => { const d = new Date(new Date(ms).toLocaleString('en-US', { timeZone: 'America/New_York' })); return d.getHours() * 60 + d.getMinutes(); };
const hasRth = d => d.bars.some(b => { const m = etMin(b.dt); return m >= 570 && m < 960; });
// ... AND THE CASH INDEX MUST HAVE BEEN OPEN (2026-12-17, the user's rule: the signals read every day with /NQ data, but
// no trading session on a day NDX was not open). /NQ trades the morning of most market holidays; the 2022-2025 history
// has 22 such days, which this build used to trade, priced off /NQ. load5mDays marks them (dataset-days.cashShut), the
// engine takes no action on them, and they are left out of the day list here. The state rule still reads their session.
const DD = require('../../server/src/candle-spread/backtest/dataset-days');
const days = allDays.filter(DD.tradeable);
const cashShutDays = allDays.filter(d => hasRth(d) && d.noCash).length;
const excluded = allDays.length - days.length;

const out = { generatedAt: new Date().toISOString(), dataDir: path.basename(DIR), days: days.length, calendarDays: allDays.length, nonTradingDays: excluded, cashShutDays, model: `rthActionOnly (24h bands, RTH action), QTY=1, tradeable days only, live config (recapture + leg-uniqueness), opens ${OPEN_FILL}, sub-bar cover fill ${SUB_FILL}${SUB_FILL === '1m' ? ` (1m on ${SUB1M_DAYS} days, bar path elsewhere)` : ''}, cover fill-through per roster`, variants: {} };
const mean = arr => Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
const mean2 = arr => Math.round(arr.reduce((a, b) => a + b, 0) / arr.length * 100) / 100;

// ── PARALLELISM (--workers N) ───────────────────────────────────────────────────────────────────────
// The variants are completely independent and runDay5m is pure given (bars, opts), so splitting them
// across processes yields BYTE-IDENTICAL results — only the wall clock changes. Node is single-threaded
// for this workload, so one process pins one core; the dataset is ~0.35 GB resident per process, which is
// what makes forking cheap enough to be worth it. Default 1 = the original sequential behaviour.
// A worker computes a strided slice (i, i+N, i+2N…) so the widths — and therefore the cost per variant —
// spread evenly across workers instead of one worker landing all the slow $40s.
const wi = process.argv.indexOf('--workers');
const WORKERS = wi >= 0 ? Math.max(1, Math.min(16, Number(process.argv[wi + 1]) || 1)) : 1;
const si = process.argv.indexOf('--_slice');
const SLICE = si >= 0 ? Number(process.argv[si + 1]) : null;      // set only in a forked worker
const SLICE_OF = si >= 0 ? Number(process.argv[si + 2]) : null;
const soi = process.argv.indexOf('--_out');
const SLICE_OUT = soi >= 0 ? process.argv[soi + 1] : null;

// --orderSlipTicks N — pay N ticks over the CEILED mark on every open, fleet-wide, mirroring the live
// engine's trader.buildOpenAtStrikes. Absent = this engine's historical rounding, so the committed
// baselines still reproduce exactly. Set here rather than on the roster so one sweep can move all 80
// variants without editing the variant contract.
// --giveUpTrail F — the trailing give-up experiment (fraction of W), fleet-wide. A sweep arm, never the baseline:
// it requires --tag, so its files get their own suffix and are not archived.
const gti = process.argv.indexOf('--giveUpTrail');
const GIVEUP_TRAIL = gti >= 0 ? Number(process.argv[gti + 1]) : null;
if (gti >= 0 && !(GIVEUP_TRAIL > 0 && TAG)) {
  console.error('--giveUpTrail needs a positive fraction of W AND --tag <name> (a sweep arm must not overwrite the baseline)');
  process.exit(1);
}
// --coverFillCloses N — the 1m-close cover dwell experiment, fleet-wide. A sweep arm: requires --tag.
const cci = process.argv.indexOf('--coverFillCloses');
const COVER_CLOSES = cci >= 0 ? Number(process.argv[cci + 1]) : null;
if (cci >= 0 && !(COVER_CLOSES >= 1 && TAG)) {
  console.error('--coverFillCloses needs N >= 1 AND --tag <name> (a sweep arm must not overwrite the baseline)');
  process.exit(1);
}
// --lockStopFloor N — LOCK-AND-STOP ($ book floor; 2026-11-18) fleet-wide: once the floor first reaches N, no new opens
// for the rest of the day. A sweep arm, never the baseline: requires --tag. A roster value (v9ls) wins over it.
const lsi = process.argv.indexOf('--lockStopFloor');
const LOCK_STOP = lsi >= 0 ? Number(process.argv[lsi + 1]) : null;
if (lsi >= 0 && !(Number.isFinite(LOCK_STOP) && TAG)) {
  console.error('--lockStopFloor needs a $ number AND --tag <name> (a sweep arm must not overwrite the baseline)');
  process.exit(1);
}
const osi = process.argv.indexOf('--orderSlipTicks');
const ORDER_SLIP = osi >= 0 ? Number(process.argv[osi + 1]) : null;
if (osi >= 0 && !(Number.isFinite(ORDER_SLIP) && ORDER_SLIP >= 0)) {
  console.error(`--orderSlipTicks ${process.argv[osi + 1]} is not a non-negative number`);
  process.exit(2);
}

// PROVE THE ARM IS ARMED BEFORE SPENDING TEN MINUTES ON IT. The sweep above produced five identical
// tables and looked like a clean null result; it was a plumbing bug. An experiment that cannot show its
// treatment reached the engine has not produced a null result, it has produced nothing.
// SAY WHAT WAS ACTUALLY USED, not what was typed. This read the CLI flag, so once the DEFAULT became the
// live rule (slip 0, ceil the mark) an unflagged run still announced "order slip OFF (legacy rounding)" —
// a header describing the opposite of what it did, in the file that gets archived as the record of the
// run. Probe optsFor instead: it is the thing that decides.
function effectiveSlip() {
  try { return optsFor(RUNS[0]).orderSlipTicks; } catch (e) { return undefined; }
}
function slipLabel() {
  const n = effectiveSlip();
  if (n == null) return 'LEGACY rounding (round to nearest, no slip) — NOT what the live engine does';
  if (n === 0) return 'order slip 0 — the LIVE rule (ceil the mark, add nothing)';
  return `ORDER SLIP ${n} tick(s) over the ceiled mark — live has this lever OFF`;
}

function assertSlipArmed() {
  if (ORDER_SLIP == null) return;
  const probe = optsFor(RUNS[0]);
  if (OPEN_FILL !== 'immediate' && probe.openFillModel !== OPEN_FILL) {
    throw new Error(`open fill model '${OPEN_FILL}' did not reach the engine options (got ${probe.openFillModel}) — refusing to build mislabelled baselines`);
  }
  if (probe.orderSlipTicks !== ORDER_SLIP) {
    console.error(`\n  ✗ --orderSlipTicks ${ORDER_SLIP} did not reach optsFor (got ${probe.orderSlipTicks}).`);
    console.error('    Every arm would be the control. Refusing to run. Exiting 2.\n');
    process.exit(2);
  }
  const g = probe.geo && probe.geo.buildOpen && probe.geo.buildOpen('bull', 30000, 0.02, 0.18);
  const base = buildOpts(RUNS[0], { intradayIV: INTRADAY_IV, hasPx: HAS_PX, noWings: NO_WINGS, where: 'arm-check', orderSlipTicks: 0 });
  const b = base.geo && base.geo.buildOpen && base.geo.buildOpen('bull', 30000, 0.02, 0.18);
  console.log(`  ARM CHECK: ${RUNS[0].variant} open at S=30000 prices ${b && b.limit} -> ${g && g.limit} with ${ORDER_SLIP} tick(s)`);
  if (ORDER_SLIP > 0 && g && b && g.limit <= b.limit) {
    console.error(`\n  ✗ ${ORDER_SLIP} ticks of slip did not RAISE the open price. Refusing to run. Exiting 2.\n`);
    process.exit(2);
  }
}

// NDX-RTH CONTEXT for the natural-cover families (v12 / v13, opts.natural): 8 prior RTH sessions of the pricing series per
// day, the SAME construction the v12/v13 sweep used (backtest-target.rthContextsForDataset). Built once, only when a
// natural variant is on the roster, and passed ONLY to those runs — every other variant's opts are untouched.
let _rthCtx = null;
function rthCtxFor(d) {
  if (!_rthCtx) {
    const TG = require('../../server/src/candle-spread/backtest/backtest-target');
    const priceOf = (b) => b.px || { open: b.analysis['5m'].open, close: b.analysis['5m'].close, high: b.analysis['5m'].high, low: b.analysis['5m'].low };
    const isoOf = (x) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(x.date); return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; };
    const built = TG.rthContextsForDataset(days, { dir: DIR, sub1mDir: SUB1M_DIR, priceOf, isoOf });
    _rthCtx = { get: (x) => built.ctx.get(isoOf(x)) };
  }
  return _rthCtx.get(d);
}

// DAILY CONTEXT for the state-rule families (v30-v32, opts.stateRule; signals/state-rule.js): the 20 regular sessions
// of the SIGNAL series before each day — midline, bands, yesterday's close, average range. Built once from this
// dataset's own days in date order, so a day never sees its own close; a day without 20 recent sessions behind it
// (the start of the set, or just after a hole in it) gets null and the signal opens nothing that day.
// The sessions are EVERY regular session of the signal series (dataset-days.signalSessions): the traded days, the days
// the cash index was shut (/NQ traded and the live engine counts them), and /NQ sessions the 1m capture has for dates
// the dataset has no day for. Only the traded days are run.
let _stateDaily = null;
function stateDailyFor(d) {
  if (!_stateDaily) {
    const SR = require('../../server/src/candle-spread/signals/state-rule');
    const sessions = DD.signalSessions(allDays, { rawDir: SUB1M_DIR });
    _stateDaily = new Map();
    for (const x of days) _stateDaily.set(x, SR.dailyFor(sessions, DD.isoOfDay(x)));
  }
  return _stateDaily.get(d) || null;
}

// AGG ROWS (v40-v42, 2026-12-16): the day's 1m Aggregated-Analysis table. The 5m datasets carry no 1-minute history, so
// it comes from the research loader (scripts/ndx-research/agg-rows-data.js: Kaggle /NQ 1m 2022-12..2025-12 + the 2026
// capture), built once per process. A day the loader does not have (or the first day after a hole in it) gets none,
// and the signal then does nothing that day and says why.
let _agg = null;
function aggDayFor(d) {
  if (_agg === null) {
    try {
      const { load } = require('../ndx-research/agg-rows-data');
      const AG = require('../../server/src/candle-spread/signals/agg-rows');
      const { c1, days: ad } = load();
      _agg = { b: AG.build(c1), c1, by: new Map(ad.map((x) => [x.d, x])) };
    } catch (e) { console.error('agg rows: 1m history unavailable —', e && e.message); _agg = false; }
  }
  if (!_agg) return null;
  const SR = require('../../server/src/candle-spread/signals/state-rule');
  const rb = d.bars.find((b) => { const m = etMin(b.dt); return m >= 570 && m < 960; });
  const x = rb ? _agg.by.get(SR.etOf(rb.dt).date) : null;
  return x && x.warm ? { b: _agg.b, c: _agg.c1, s: x.s, e: x.e } : null;
}

function computeVariant(run) {
  const fn = wrap(run), opts = optsFor(run);
  const results = days.map(d => runDay5m(d.bars, fn, opts.natural ? { ...opts, rthCtx: rthCtxFor(d) }
    : opts.stateRule ? { ...opts, stateDaily: stateDailyFor(d) }
    : opts.aggRule ? { ...opts, aggDay: aggDayFor(d) } : opts));
  const daily = results.map(r => r.terminal);
  const s = stats(daily);
  // RISK/POTENTIAL metrics averaged across days: risk-curve extremes + trades/day + real capital deployed.
  const avgBestCase = mean(results.map(r => r.bestCase));
  const avgWorstCase = mean(results.map(r => r.worstCase));
  // LOCKED-FLOOR DAYS — the user's headline (2026-10-08): how often a day ENDS with a positive book floor, i.e.
  // a profit no settlement can take away. Traded days only (a day with no positions has floor 0 by default).
  const traded = results.filter(r => r.lock && r.opens > 0);
  const lockedDays = traded.filter(r => r.lock.endBookFloor > 0).length;
  const lockedPct = traded.length ? lockedDays / traded.length : null;
  const avgEndFloor = traded.length ? mean(traded.map(r => r.lock.endBookFloor)) : null;
  const avgTerminalPotential = mean(results.map(r => r.avgTerminalPotential));
  const avgTradesPerDay = mean2(results.map(r => r.opens));
  const avgPeakCapital = mean(results.map(r => (r.capital ? r.capital.peakReal : 0)));
  const avgDeployedCapital = mean(results.map(r => (r.capital ? r.capital.avgReal : 0)));
  const maxDD7 = rollingDD(daily, 7), maxDD30 = rollingDD(daily, 30);
  // SIZE-NORMALIZED / SIZE-INDEPENDENT scores so strategy quality can be separated from position size
  // (the 10/20/40 width dial). widthNorm = 20/W puts $-metrics on a $20-equivalent basis (exact here — all
  // sweep widths share capFrac 0.8, so per-spread risk scales linearly with width). Efficiency & ret-on-cap
  // are ratios (width cancels). profitScore/riskScore = the $20-normalized avgDaily / worst-month drawdown.
  const W = run.spreadWidth || 20, widthNorm = Math.round(20 / W * 1000) / 1000;
  const profitScore = Math.round(s.avgDaily * widthNorm);
  const riskScore = Math.round(maxDD30 * widthNorm);
  const efficiency = maxDD30 ? Math.round(s.total / Math.abs(maxDD30) * 10) / 10 : null;   // Calmar-like return/DD
  const returnOnCapital = avgPeakCapital > 0 ? Math.round(s.avgDaily / avgPeakCapital * 1000) / 1000 : null; // daily $/$ peak cap
  // WING CONVERSION activity, computed OUTSIDE the governor aggregate. The baseline table alone could not
  // answer "did wings actually run on this variant?" — a row unchanged from the previous build looks the
  // same whether wings are firing or silently disabled, which is exactly how the ivSkew NaN bug hid. It
  // must not hang off `gov`, which is null for every `-unc` twin: that reported no wing activity on 30
  // variants that were in fact running wings.
  const wingAgg = {
    count: results.reduce((a, r) => a + ((r.wings && r.wings.count) || 0), 0),
    spent: results.reduce((a, r) => a + ((r.wings && r.wings.spent) || 0), 0),
    days: results.filter(r => ((r.wings && r.wings.count) || 0) > 0).length,
  };
  // GOVERNOR telemetry + the BOUND CHECK that matters: `capExceeded` counts days whose REALIZED terminal
  // came in worse than −lossMax. It must be 0 — that is the whole claim of the governor (the old hardCap
  // could not make it, routinely realizing ~2× the cap). worstHeldFloor = the worst book floor actually
  // held intraday across all days; it should sit at or inside −lossMax.
  const gov = run.lossMax != null ? {
    lossTarget: run.lossTarget, lossMax: run.lossMax,
    worstHeldFloor: Math.min(...results.map(r => r.governor.worstFloor)),
    worstFloorPreReduction: Math.min(...results.map(r => r.governor.worstFloorPre)),
    capExceeded: daily.filter(x => x < -run.lossMax).length,
    avgBreachBars: mean2(results.map(r => r.governor.breaches)),
    floorCovers: results.reduce((a, r) => a + r.governor.covers, 0),
    coversDeferred: results.reduce((a, r) => a + r.governor.coverDeferred, 0),
    offsets: results.reduce((a, r) => a + r.governor.offsets, 0),
    offsetSpent: results.reduce((a, r) => a + r.governor.offsetSpent, 0),
    opensBlocked: results.reduce((a, r) => a + r.governor.blocked, 0),
  } : null;
  // LOCK-AND-STOP telemetry (only when the flag ran: an arm, or the v9ls roster copies) — latched days, the average
  // ET minute it latched, opens + reopens refused per day.
  const lsRes = results.filter(r => r.lockStop);
  const lockStop = lsRes.length ? {
    threshold: lsRes[0].lockStop.threshold,
    latchedDays: lsRes.filter(r => r.lockStop.latchedAt != null).length,
    avgLatchMin: lsRes.some(r => r.lockStop.latchedAt != null) ? mean2(lsRes.filter(r => r.lockStop.latchedAt != null).map(r => r.lockStop.latchedAt)) : null,
    opensBlockedPerDay: mean2(lsRes.map(r => r.lockStop.opensBlocked + r.lockStop.reopensBlocked)),
  } : undefined;
  return { label: run.variantLabel, daily, dates: days.map(d => d.date), ...s, lockStop, avgBestCase, avgWorstCase, lockedPct, lockedDays, tradedDays: traded.length, avgEndFloor, avgTerminalPotential, avgTradesPerDay, avgPeakCapital, avgDeployedCapital, maxDD7, maxDD30, widthNorm, profitScore, riskScore, efficiency, returnOnCapital, governor: gov, wings: wingAgg };
}

function printRow(run, v) {
  const s = v, avgWorstCase = v.avgWorstCase, gov = v.governor;
  console.log(run.variant.padEnd(16) + usd(s.avgDaily).padEnd(11) + usd(s.median).padEnd(11) + usd(s.stdevDaily).padEnd(11) + usd(s.worst).padEnd(12) + usd(avgWorstCase).padEnd(12) + `${s.negDays}/${days.length} · ${Math.round(s.winRate * 100)}%` + (gov ? `  gov held ${usd(gov.worstHeldFloor)}/${usd(-gov.lossMax)}${gov.capExceeded ? "  ✗ EXCEEDED x" + gov.capExceeded : "  ✓"}` : "  (uncapped)"));
}

// ── WORKER MODE: compute this slice, hand the results back via a FILE, done. ─────────────────────────
// NOT via stdout: process.exit() truncates a pending async write, so a payload past the ~64KB pipe buffer
// arrives as invalid JSON. That is exactly what happened once the per-day series was added to the result
// (765 numbers x 80 variants) — the parent died on `Expected ',' or ']' at position 65529`. A file has no
// such boundary and the failure mode if it goes wrong is a missing file, which is obvious.
if (SLICE != null) {
  const mine = RUNS.filter((_, i) => i % SLICE_OF === SLICE);
  const res = {};
  for (const run of mine) { const v = computeVariant(run); delete v.dates; res[run.variant] = v; }   // dates are identical for every variant; the parent holds them once
  fs.writeFileSync(SLICE_OUT, JSON.stringify(res), 'utf8');
  process.exit(0);
}

assertSlipArmed();
if (LOCK_STOP != null) {   // PROVE THE ARM IS ARMED (see assertSlipArmed): a dropped flag would make every arm the control
  const probe = optsFor(RUNS.find((r) => r.lockStopFloor == null) || RUNS[0]);
  if (probe.lockStopFloor !== LOCK_STOP) { console.error(`--lockStopFloor ${LOCK_STOP} did not reach optsFor (got ${probe.lockStopFloor}). Exiting 2.`); process.exit(2); }
  console.log(`  ARM CHECK: lock-and-stop at book floor >= ${usd(LOCK_STOP)} reaches the engine options`);
}
if (SUB_FILL !== 'none' && optsFor(RUNS[0]).subBarFill !== SUB_FILL) throw new Error(`sub-bar fill '${SUB_FILL}' did not reach the engine options — refusing to build mislabelled baselines`);
console.log(`  sub-bar cover fill: ${SUB_FILL}${SUB_FILL === '1m' ? ` — 1m candles on ${SUB1M_DAYS} days, bar path elsewhere` : ''}`);
console.log(`  pricing: ${HAS_PX ? 'cash NDX (px series) — signals off /NQ' : 'the signal series itself (single-instrument dataset)'}`);
console.log(`BACKTEST BASELINES — ${RUNS.length} variants × ${days.length} trading days (${excluded} non-trading calendar entries excluded${cashShutDays ? `, ${cashShutDays} of them days /NQ traded while NDX was shut` : ''})${WORKERS > 1 ? ` · ${WORKERS} workers` : ''}`
  + ` · ${slipLabel()}\n`);
console.log('variant'.padEnd(16) + 'avg/day'.padEnd(11) + 'median'.padEnd(11) + 'stdev'.padEnd(11) + 'worstDay'.padEnd(12) + 'avgWorst'.padEnd(12) + 'neg/win');
console.log('-'.repeat(78));

(async () => {
if (WORKERS > 1) {
  // Fan out, then print rows in the CANONICAL order once everything is back — workers finish out of
  // order, and a table whose row order depends on scheduling is not comparable between runs.
  const { spawn } = require('child_process');
  const os = require('os');
  const base = process.argv.slice(2).filter((a, i, arr) => a !== '--workers' && arr[i - 1] !== '--workers');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-baselines-'));
  const merged = {};
  try {
    await Promise.all(Array.from({ length: WORKERS }, (_, k) => new Promise((resolve, reject) => {
      const outFile = path.join(tmp, `slice-${k}.json`);
      const ch = spawn(process.execPath, [__filename, ...base,
        ...(ORDER_SLIP != null ? ['--orderSlipTicks', String(ORDER_SLIP)] : []),
        '--_slice', String(k), String(WORKERS), '--_out', outFile], { stdio: ['ignore', 'inherit', 'inherit'] });
      ch.on('error', reject);
      ch.on('close', (code) => {
        if (code !== 0) return reject(new Error(`worker ${k} exited ${code}`));
        if (!fs.existsSync(outFile)) return reject(new Error(`worker ${k} produced no result file`));
        Object.assign(merged, JSON.parse(fs.readFileSync(outFile, 'utf8')));
        resolve();
      });
    })));
  } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  const allDates = days.map(d => d.date);
  for (const v of Object.values(merged)) if (!v.dates) v.dates = allDates;
  for (const run of RUNS) { out.variants[run.variant] = merged[run.variant]; printRow(run, merged[run.variant]); }
} else {
  for (const run of RUNS) { const v = computeVariant(run); out.variants[run.variant] = v; printRow(run, v); }
}

// ── SUMMARY CSV ─────────────────────────────────────────────────────────────────────────────────────
// Emitted on EVERY build, from the SAME run as the JSON, so the table we review can never drift from the
// baselines. (It used to live in generate-strategy-csv.js, which carried its own hardcoded caps/variants
// and silently went stale once the governor + continuous covering landed.) Aggregate block on top, then
// one row per date. Windowed losses/streaks need the per-day series, which is why they live here.
function writeSummaryCsv(file) {
  const names = RUNS.map(r => r.variant).filter(n => out.variants[n] && out.variants[n].daily);
  const S = {};
  for (const n of names) {
    const d = out.variants[n].daily, dates = out.variants[n].dates;
    const cum = [0]; d.forEach((x, i) => cum.push(cum[i] + x));
    // worst N-day window (rolling sum), with the date it ENDS on
    const worstWin = (N) => { let v = Infinity, at = ''; for (let i = N; i < cum.length; i++) { const s2 = cum[i] - cum[i - N]; if (s2 < v) { v = s2; at = dates[i - 1]; } } return { v: v === Infinity ? 0 : v, d: at }; };
    // longest consecutive losing / winning streak
    let ls = 0, lsBest = 0, ls$ = 0, lsEnd = '', cur$ = 0, ws = 0, wsBest = 0, ws$ = 0, cw$ = 0;
    for (let i = 0; i < d.length; i++) {
      if (d[i] < 0) { ls++; cur$ += d[i]; if (ls > lsBest) { lsBest = ls; ls$ = cur$; lsEnd = dates[i]; } } else { ls = 0; cur$ = 0; }
      if (d[i] > 0) { ws++; cw$ += d[i]; if (ws > wsBest) { wsBest = ws; ws$ = cw$; } } else { ws = 0; cw$ = 0; }
    }
    // true max drawdown (peak-to-trough over the whole series, unwindowed)
    let peak = -Infinity, mdd = 0;
    for (const c of cum) { if (c > peak) peak = c; if (peak - c > mdd) mdd = peak - c; }
    const wi2 = d.indexOf(Math.min(...d)), bi = d.indexOf(Math.max(...d));
    S[n] = { ...out.variants[n], w5: worstWin(5), w10: worstWin(10), lsBest, ls$, lsEnd, wsBest, ws$, mdd: -mdd,
      worstDate: dates[wi2], bestDate: dates[bi] };
  }
  const R2 = Math.round;
  const lines = [['', ...names].join(',')];
  const row = (label, fn) => lines.push([label, ...names.map(n => fn(S[n]))].join(','));
  row('TOTAL terminal $', s2 => R2(s2.total));
  row('LOCKED-FLOOR DAYS %', s2 => (s2.lockedPct == null ? '' : Math.round(s2.lockedPct * 1000) / 10));
  row('AVG end-of-day floor $', s2 => (s2.avgEndFloor == null ? '' : Math.round(s2.avgEndFloor)));
  row('AVG terminal/day $', s2 => R2(s2.avgDaily));
  row('MEDIAN terminal/day $', s2 => R2(s2.median));
  row('RETURN / worst-10day-loss', s2 => s2.w10.v < 0 ? (s2.total / -s2.w10.v).toFixed(1) : '');
  row('WORST 5-day loss $ (~1wk)', s2 => R2(s2.w5.v));
  row('  worst 5-day END date', s2 => s2.w5.d);
  row('WORST 10-day loss $ (~2wk)', s2 => R2(s2.w10.v));
  row('  worst 10-day END date', s2 => s2.w10.d);
  row('MAX LOSING STREAK (days)', s2 => s2.lsBest);
  row('  losing-streak $', s2 => R2(s2.ls$));
  row('  losing-streak END date', s2 => s2.lsEnd);
  row('MAX WINNING STREAK (days)', s2 => s2.wsBest);
  row('  winning-streak $', s2 => R2(s2.ws$));
  row('WORST single day $', s2 => R2(s2.worst));
  row('  worst day DATE', s2 => s2.worstDate);
  row('BEST single day $', s2 => R2(s2.best));
  row('  best day DATE', s2 => s2.bestDate);
  row('opens/day', s2 => s2.avgTradesPerDay);
  row('NEG days', s2 => `${s2.negDays}/${days.length}`);
  row('WIN %', s2 => Math.round(s2.winRate * 100) + '%');
  // The SHAPE of the average: what a good day pays vs what a bad day costs. avgDaily alone hides this.
  row('AVG WIN day $', s2 => R2(s2.avgWin));
  row('AVG LOSS day $', s2 => R2(s2.avgLoss));
  row('PAYOFF (win/loss)', s2 => (s2.payoff == null ? '' : s2.payoff));
  row('(context) true MAX DRAWDOWN $', s2 => R2(s2.mdd));
  row('maxDD 7-day $', s2 => R2(s2.maxDD7));
  row('maxDD 30-day $', s2 => R2(s2.maxDD30));
  row('ret / maxDD30', s2 => s2.maxDD30 ? (s2.total / Math.abs(s2.maxDD30)).toFixed(1) : '');
  row('avg peak capital $', s2 => R2(s2.avgPeakCapital));
  row('ret on capital (daily $/$)', s2 => s2.returnOnCapital != null ? s2.returnOnCapital : '');
  row('profitScore ($20-norm)', s2 => R2(s2.profitScore));
  row('riskScore ($20-norm)', s2 => R2(s2.riskScore));
  // GOVERNOR block — the cap and whether it actually held. capExceeded MUST be 0.
  row('GOV lossMax $', s2 => s2.governor ? -s2.governor.lossMax : '');
  row('GOV worst floor HELD $', s2 => s2.governor ? s2.governor.worstHeldFloor : '');
  row('GOV days over cap', s2 => s2.governor ? s2.governor.capExceeded : '');
  row('GOV covers deferred', s2 => s2.governor ? s2.governor.coversDeferred : '');
  row('GOV offsets bought', s2 => s2.governor ? s2.governor.offsets : '');
  row('GOV offset spend $', s2 => s2.governor ? s2.governor.offsetSpent : '');
  row('GOV opens blocked', s2 => s2.governor ? s2.governor.opensBlocked : '');
  row('WING conversions', s2 => s2.wings ? s2.wings.count : '');
  row('WING spend $', s2 => s2.wings ? Math.round(s2.wings.spent) : '');
  row('WING days active', s2 => s2.wings ? s2.wings.days : '');
  if (names.some(n => S[n].lockStop)) {   // lock-and-stop rows only when the flag ran (keeps a control CSV unchanged)
    row('LOCKSTOP threshold $', s2 => s2.lockStop ? s2.lockStop.threshold : '');
    row('LOCKSTOP days latched', s2 => s2.lockStop ? s2.lockStop.latchedDays : '');
    row('LOCKSTOP avg latch ET min', s2 => s2.lockStop && s2.lockStop.avgLatchMin != null ? s2.lockStop.avgLatchMin : '');
    row('LOCKSTOP opens refused/day', s2 => s2.lockStop ? s2.lockStop.opensBlockedPerDay : '');
  }
  lines.push('');
  lines.push(['DATE', ...names].join(','));
  const dates = out.variants[names[0]].dates;
  for (let i = 0; i < dates.length; i++) lines.push([dates[i], ...names.map(n => R2(out.variants[n].daily[i]))].join(','));
  fs.writeFileSync(file, lines.join('\n') + '\n', 'utf8');
  return file;
}

// ENGINE-INTEGRITY anchor: the PURE v6 signal (no recapture/leg-uniqueness) must still reproduce the known
// $1,136,230 total — proves the engine + signal are unchanged.
// RE-BASELINED 2026-09-05, $1,412,935 -> $1,136,230, by commit 89b10ec: the base engine's buildOpen stopped
// booking below the market (it capped the price at 0.525 of width instead of declining) and now enforces
// the user's 0.65 ceiling as a GATE. That is a deliberate change to the engine's core geometry, so the
// fingerprint is supposed to move and the check firing was it doing its job. NOTE what the anchor does and
// does not cover: it takes NO pricing flags (no intradayIV, no ivSkew), so an accuracy change to PRICING
// leaves it alone — but GEOMETRY is core math and does move it. Re-baseline only with a stated reason. The graded v6 above carries the ~0.6% leg-
// uniqueness cost now that it's a live default, so the anchor is checked separately on the pure config.
// The v6 family was renamed to per-width variants (v6-10/-20/-40); they all share the same v6 signalFn +
// signalCfg, and the anchor forces the DEFAULT $20 ATM geometry (no geo opt) regardless, so any v6-family
// member reproduces the pure anchor. Use v6-20.
// The anchor is a FINGERPRINT OF THE ENGINE, not a performance figure: the pure v6 signal with almost no
// config, summed over the dataset. The expected value is a constant for ONE dataset — the 765-day NQ set —
// so it is only meaningful there. Run it on any other dataset and you are comparing a different instrument
// over a different number of days to a hardcoded NQ number, which fails every time and means nothing (the
// 34-day NDX set gives $72,600). Skip it, say so, and do not fail the build over it.
const pureV6 = VARIANTS.find(v => v.variant === 'v6-20');
const isCanonical = path.resolve(DIR) === path.resolve(DEFAULT_DIR);
let anchorOK = true, anchorTotal = null;
if (isCanonical) {
  anchorTotal = Math.round(days.reduce((a, d) => a + runDay5m(d.bars, wrap(pureV6), { rthActionOnly: true }).terminal, 0));
  anchorOK = anchorTotal === 1136230;
  console.log(`\nengine anchor (pure v6, no recap/leg-uniq) = ${usd(anchorTotal)}  ${anchorOK ? '✓ matches $1,136,230' : '✗ EXPECTED $1,136,230 — the engine\'s core math has changed'}`);
} else {
  console.log(`\nengine anchor: SKIPPED — it is a constant for ${path.basename(DEFAULT_DIR)} only, so it says nothing about ${path.basename(DIR)}.`);
}
if (out.variants['v6-20']) console.log(`graded v6-20 (live config) total = ${usd(out.variants['v6-20'].total)}  avg/day ${usd(out.variants['v6-20'].avgDaily)}`);
if (anchorTotal != null) out.engineAnchorPureV6Total = anchorTotal;

// RUN HISTORY. The two output files are OVERWRITTEN every build, so without this the only record of how
// the strategies moved is git — which shows the diff but not a progression you can read across runs. Each
// build is archived under data/baselines-history/ (OUTSIDE server/, so it never enters the deploy zip)
// with the git commit it was built from, plus one summary row appended to index.csv: the at-a-glance
// "did that change help" view across every rebuild.
function archiveRun(jsonPath, csvPath, result) {
  try {
    const root = path.join(__dirname, '..', '..');
    const dir = path.join(root, 'data', 'baselines-history');
    fs.mkdirSync(dir, { recursive: true });
    let sha = 'nogit', dirty = '';
    try {
      sha = require('child_process').execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim();
      if (require('child_process').execSync('git status --porcelain', { cwd: root }).toString().trim()) dirty = '-dirty';
    } catch (e) { /* not a repo, or git missing — the archive is still worth keeping */ }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
    const tag = `${stamp}_${sha}${dirty}`;
    fs.copyFileSync(csvPath, path.join(dir, `baselines_${tag}.csv`));
    fs.copyFileSync(jsonPath, path.join(dir, `baselines_${tag}.json`));

    // One row per run. Track the variants worth watching plus the anchor, so a regression in the engine
    // and a regression in a strategy are distinguishable at a glance.
    const idx = path.join(dir, 'index.csv');
    const watch = ['v0-20', 'v1-20', 'v2-20', 'v3-20', 'v6-20', 'v7-10', 'v7-20'];
    const retDD = (v) => (v && v.maxDD30 ? Math.round(v.total / -v.maxDD30 * 10) / 10 : '');
    if (!fs.existsSync(idx)) {
      fs.writeFileSync(idx, 'generatedAt,commit,days,variants,anchor,'
        + watch.map((w) => `${w}_total,${w}_retDD`).join(',') + ',note\n', 'utf8');
    }
    const row = [result.generatedAt, sha + dirty, result.days, Object.keys(result.variants).length,
      result.engineAnchorPureV6Total != null ? result.engineAnchorPureV6Total : '']
      .concat(watch.flatMap((w) => [result.variants[w] ? result.variants[w].total : '', retDD(result.variants[w])]))
      .concat([process.env.BASELINE_NOTE || '']).join(',');
    fs.appendFileSync(idx, row + '\n', 'utf8');
    console.log('archived', path.relative(process.cwd(), path.join(dir, `baselines_${tag}.csv`)), '+ index.csv row');
    console.log('history:  data/baselines-history/index.csv — one row per rebuild');
  } catch (e) {
    console.error('archive failed (build itself is fine):', e && e.message);
  }
}

if (DRY) { console.log('\n--dry: not written'); process.exit(anchorOK ? 0 : 2); }
const CSV = OUT.replace(/\.json$/, '.csv');
writeSummaryCsv(CSV);
for (const v of Object.values(out.variants)) { delete v.daily; delete v.dates; }   // keep the JSON lean
fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log('\nwrote', path.relative(process.cwd(), OUT));
console.log('wrote', path.relative(process.cwd(), CSV), '(aggregate summary block + per-date rows)');
if (!NO_WINGS && !TAG) archiveRun(OUT, CSV, out);   // a control is not a baseline — never archive it
process.exit(anchorOK ? 0 : 2);
})().catch(e => { console.error('baseline build failed:', e.message); process.exit(1); });
