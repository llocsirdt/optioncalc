'use strict';
/**
 * inspect-day.js — the Strategy Inspector's data (2026-12-16): ONE strategy on ONE date, run through the backtest
 * engine, with everything the page needs to show WHAT the strategy did and WHY at each 5-minute close.
 *
 * The user: "I can pick any date and any strategy and it will produce our normal multi timeframe candle chart, and
 * place on it markers for every buy/cover order placed and markers for when they would have filled. And clicking a
 * marker shows the detail ... order strikes and the status of each signal/indicator at that point. I trust your work
 * but often wonder if our strategies/signals are actually triggering when I expect they would."
 *
 * So this returns, for the day:
 *   series   the candles + Bollinger bands + 9EMA of the SIGNAL series, taken from the bars the engine itself read
 *            (5m / 15m / 60m: the snapshot at each 5m close; nothing recomputed, so the chart IS the engine's input)
 *   bars     every 5m close the engine acted on: the signal it got (side, reason), the signal trace (the same
 *            signal-trace.js record the live trader stores on the candle) and every timeframe's indicator values
 *   orders   every order's life: placed -> walked -> filled / cancelled / re-struck / expired; its covers placed and
 *            filled; its result at the settle. Built from the engine's decision log (runDay5m opts.decisionLog).
 *   markers  the same, flattened for the chart: one per placement, fill, cancellation and refusal
 *
 * THE RUN IS THE BASELINES' RUN. Same shared opts mapping (opts-for.js), same fill models (open ladder, 1m sub-bar
 * fills where the 1m capture has the day), same per-family context (state rule: the 20 sessions before; natural
 * covers: the 8 NDX sessions before; agg rows: the day's 1m table). build-backtest-baselines.js builds those contexts
 * over the whole dataset in one pass; this builds them from the days just before the one asked for. The unit test
 * pins that both give the same day.
 *
 * EVERYTHING READ HERE IS INSIDE THE REPO (tests/backtest, signal-lab-data). Nothing under the user's home directory.
 *
 * Data: the pre-built 5m datasets (repo-root tests/backtest, local only: the deploy package ships server/ alone),
 * else a day built on demand from Schwab 1m history (about 48 days back) with NO prior-session context: a family
 * that needs one says so in `warnings` and its signal does nothing, which the page must show rather than hide.
 *
 * Throws Error with .code = 'BAD_DATE' | 'NO_VARIANT' | 'NO_DATASET' | 'NO_SESSION'.
 */
const fs = require('fs');
const path = require('path');
const E = require('./backtest-v6-5m');
const { optsFor: buildOpts } = require('./opts-for');
const ST = require('../signals/signal-trace');
const SR = require('../signals/state-rule');
const IND = require('../signals/indicators');

const ROOT = path.join(__dirname, '..', '..', '..', '..');
// Preference order. `combined` first: 2022-12 .. 2026-11, the set the newer families' baselines are built on (2026
// days carry the NDX price series; earlier days have /NQ only and are priced off it, which the response states).
const DATASETS = ['backtest-data-5m-combined', 'backtest-data-5m-nq-ndx', 'backtest-data-5m-nq']
  .map((name) => ({ name, dir: path.join(ROOT, 'tests', 'backtest', name) }));
const RAW_1M = path.join(ROOT, 'signal-lab-data', 'raw-1m');
const BACK_FILES = 45;        // calendar files loaded before the day: at least the 20 sessions the state rule needs
const CHART_DAYS = 3;         // the day itself + the two before it, for context on the chart
const DAY_FILE = /^backtest-[A-Z]+-(\d{4}-\d{2}-\d{2})\.json$/;

const DD = require('./dataset-days');
const round2 = (x) => Math.round(x * 100) / 100;
const { inRth, hasRth, isoOfDay } = DD;
const strikesOf = (legs) => (legs || []).map((l) => l.strike).join('/');
const posKey = (side, legs, epoch) => `${side}:${strikesOf(legs)}:${epoch}`;
// "+C27020 -C27040": bought first, the way the engine lists a spread's legs
const legsText = (legs) => (legs || []).map((l) => `${l.side === 'long' ? '+' : '-'}${l.type}${l.strike}`).join(' ');
const widthOf = (legs) => { const k = (legs || []).map((l) => l.strike); return k.length >= 2 ? Math.abs(k[0] - k[k.length - 1]) : null; };
// intrinsic value of a spread at a settlement price, in dollars per contract
const legsAt = (legs, x) => (legs || []).reduce((a, l) => a + (l.side === 'long' ? 1 : -1) * (l.type === 'C' ? Math.max(0, x - l.strike) : Math.max(0, l.strike - x)) * 100, 0);

// ── the days ─────────────────────────────────────────────────────────────────────────────────────────────────
function filesOf(dir) {
  let names;
  try { names = fs.readdirSync(dir); } catch (e) { return []; }
  return names.map((f) => { const m = DAY_FILE.exec(f); return m ? { f, d: m[1] } : null; }).filter(Boolean).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
}
// The day asked for plus the files before it, from the first dataset that has the date. null when none does.
function loadWindow(date) {
  for (const ds of DATASETS) {
    const files = filesOf(ds.dir);
    const k = files.findIndex((x) => x.d === date);
    if (k < 0) continue;
    const keep = new Set(files.slice(Math.max(0, k - BACK_FILES), k + 1).map((x) => x.f));
    const days = E.load5mDays(ds.dir, (f) => keep.has(f));
    const day = days.find((d) => isoOfDay(d) === date);
    if (!day) continue;
    let settles = {};
    try { settles = JSON.parse(fs.readFileSync(path.join(ds.dir, 'settles.json'), 'utf8')); } catch (e) { /* none */ }
    return { dataset: ds.name, dir: ds.dir, day, prior: days.filter((d) => d !== day && isoOfDay(d) < date), settles };
  }
  return null;
}
// Every date a pre-built dataset has a file for, oldest first (file names only: nothing is parsed).
function availableDates() {
  const out = new Set();
  for (const ds of DATASETS) for (const x of filesOf(ds.dir)) out.add(x.d);
  return [...out].sort();
}

// ── per-family context, built the way build-backtest-baselines.js builds it ─────────────────────────────────
// The sessions the signals read (dataset-days.signalSessions): every regular /NQ session before the day, the ones the
// cash index was shut for included, plus /NQ sessions the 1m capture has for dates the dataset has no day for.
function stateDailyOf(win, date) {
  const sessions = DD.signalSessions(win.prior.concat([win.day]), { rawDir: RAW_1M }).filter((s) => s.date < date);
  return { daily: SR.dailyFor(sessions, date), sessions: sessions.length };
}
function rthCtxOf(win, date) {
  const TG = require('./backtest-target');
  const priceOf = (b) => b.px || { open: b.analysis['5m'].open, close: b.analysis['5m'].close, high: b.analysis['5m'].high, low: b.analysis['5m'].low };
  const sessions = [], have = new Set();
  for (const d of win.prior.concat([win.day])) {
    if (!DD.tradeable(d)) continue;                                // an NDX context: a day the index was shut has no session
    const iso = isoOfDay(d), s = TG.sessionFromBars(iso, d.bars, priceOf, win.settles);
    if (s) { sessions.push(s); have.add(iso); }
  }
  // NDX sessions the 1m capture has and the dataset does not, inside the same window (the baselines add every one)
  const from = win.prior.length ? isoOfDay(win.prior.find(DD.tradeable) || win.prior[0]) : date;
  let names = [];
  try { names = fs.readdirSync(RAW_1M); } catch (e) { /* no capture on this host */ }
  for (const f of names) {
    const m = /^NDX-(\d{4}-\d{2}-\d{2})\.json$/.exec(f);
    if (!m || have.has(m[1]) || m[1] < from || m[1] > date) continue;
    try { const s = TG.sessionFrom1m(m[1], JSON.parse(fs.readFileSync(path.join(RAW_1M, f), 'utf8')).candles, win.settles); if (s) sessions.push(s); } catch (e) { /* skip */ }
  }
  return TG.buildRthContexts(sessions, 8).get(date) || null;
}
// The 1m Aggregated-Analysis table, from the 1-minute capture INSIDE the repo (signal-lab-data/raw-1m, 2026-07-20 on).
// The table is built on regular-session minutes only and every value in it is a short window (20 candles of 1m / 5m /
// 15m, ten steps of trend), so the day plus the few sessions before it give the same rows as the whole history does.
//
// NOT the research loader the baselines build uses (scripts/ndx-research/agg-rows-data.js): that one reads a file in
// ~/Downloads for 2022-2025, and A SERVER MUST NOT READ OUTSIDE THE REPO. The first version of this module did, and
// the local dev server froze inside open() on that file while macOS waited for a folder-access answer nobody was
// there to give (2026-12-16). A date before the capture has no table here, and the response says so.
const AGG_BACK = 6;
function aggDayOf(date, back = AGG_BACK) {
  const AG = require('../signals/agg-rows');
  let names = null;
  try { names = fs.readdirSync(RAW_1M).filter((f) => /^NQ-\d{4}-\d\d-\d\d\.json$/.test(f)).sort(); } catch (e) { /* no capture on this host */ }
  if (!names) return { error: 'this server has no 1-minute capture (it lives in the repo, not in the deploy package)' };
  const k = names.indexOf(`NQ-${date}.json`);
  if (k < 0) return { error: `the 1-minute capture in this repo does not have this date (it runs ${names.length ? names[0].slice(3, 13) : '—'} to ${names.length ? names[names.length - 1].slice(3, 13) : '—'})` };
  const by = new Map();
  for (const f of names.slice(Math.max(0, k - back), k + 1)) {
    let candles = [];
    try { candles = JSON.parse(fs.readFileSync(path.join(RAW_1M, f), 'utf8')).candles || []; } catch (e) { continue; }
    for (const c of candles) {
      const { date: d, min: m } = SR.etOf(c.datetime);
      if (m < 570 || m >= 960 || !(c.close > 0)) continue;
      if (!by.has(d)) by.set(d, new Map());
      by.get(d).set(m, { day: d, m, open: c.open, high: c.high, low: c.low, close: c.close });
    }
  }
  const c1 = [];
  let span = null, prev = null, warm = false;
  for (const d of [...by.keys()].sort()) {
    const rows = [...by.get(d).values()].sort((a, b) => a.m - b.m);
    if (rows.length < 200) continue;                               // a broken day stays out of the series (as in the loader)
    if (d === date) { span = { s: c1.length, e: c1.length + rows.length - 1 }; warm = prev != null && (Date.parse(d) - Date.parse(prev)) / 864e5 <= 5; }
    for (const r of rows) c1.push(r);
    prev = d;
  }
  if (!span) return { error: 'the 1-minute capture for this date is incomplete' };
  if (!warm) return { error: 'no 1-minute session within five days before this date to warm the 15m bands' };
  return { day: { b: AG.build(c1), c: c1, s: span.s, e: span.e } };
}

// ── the chart: the engine's own bars as candle series ───────────────────────────────────────────────────────
// A 5m bar is stamped at its CLOSE and carries, per timeframe, the last candle CLOSED by then. So the 5m candle is on
// every bar, the 15m candle on the :00/:15/:30/:45 marks and the 60m candle on the :00 marks. The chart stamps a
// candle at its START.
function chartSeries(days) {
  const out = { '5m': [], '15m': [], '60m': [] };
  const row = (a, start) => (a && a.close > 0 ? { datetime: start, open: a.open, high: a.high, low: a.low, close: a.close, volume: 0,
    bbUpper: a.bbupper != null ? a.bbupper : null, bbMiddle: a.bbmiddle != null ? a.bbmiddle : null, bbLower: a.bblower != null ? a.bblower : null,
    ema9: a.ema != null ? a.ema : null } : null);
  for (const d of days) {
    for (const b of d.bars) {
      if (b.officialClose) continue;                 // the loader's synthetic 16:00 settle bar repeats the last candle
      const A = b.analysis, min = new Date(b.dt).getUTCMinutes();
      const c5 = row(A['5m'], b.dt - 5 * 60000); if (c5) out['5m'].push(c5);
      if (min % 15 === 0) { const c = row(A['15m'], b.dt - 15 * 60000); if (c) out['15m'].push(c); }
      if (min === 0) { const c = row(A['60m'], b.dt - 60 * 60000); if (c) out['60m'].push(c); }
    }
  }
  return out;
}
// 1m candles where the capture has the day (the day before warms the bands). Recomputed here: the engine reads the 1m
// timeframe only through the snapshot on each 5m bar, so this series is for looking, and the response says so.
function oneMinuteSeries(date, priorIso) {
  const read = (iso) => { try { return JSON.parse(fs.readFileSync(path.join(RAW_1M, `NQ-${iso}.json`), 'utf8')).candles || []; } catch (e) { return []; } };
  const today = read(date);
  if (!today.length) return null;
  const all = (priorIso ? read(priorIso) : []).concat(today).filter((c) => c && c.close > 0).sort((a, b) => a.datetime - b.datetime);
  return IND.withIndicators(all).map((c) => ({ datetime: c.datetime, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0,
    bbUpper: c.bbUpper, bbMiddle: c.bbMiddle, bbLower: c.bbLower, ema9: c.ema9 }));
}

// Where the signal close sits against each timeframe's bands and average, at one 5m close.
function indicatorsAt(A) {
  const px = A['5m'] && A['5m'].close;
  return ['1m', '5m', '15m', '60m'].map((tf) => {
    const a = A[tf];
    if (!a || !(a.close > 0)) return { tf, missing: true };
    const span = a.bbupper - a.bblower;
    return { tf, open: a.open, high: a.high, low: a.low, close: a.close, green: a.close > a.open, red: a.close < a.open,
      bbUpper: a.bbupper, bbMiddle: a.bbmiddle, bbLower: a.bblower, ema9: a.ema,
      // 0 = on the lower band, 0.5 = the middle, 1 = the upper band; of the price at this close, not of the candle's own close
      bandPos: span > 0 && px > 0 ? round2((px - a.bblower) / span) : null,
      vsEma: a.ema != null && px > 0 ? round2(px - a.ema) : null };
  });
}

// ── the decision log -> orders ───────────────────────────────────────────────────────────────────────────────
const END_OF = { 'cancel-open': 'cancelled', 'open-restrike': 're-struck', 'open-stale': 'stale', 'open-expired': 'expired' };
const SKIP_TEXT = {
  'open-skip-pending': 'another open was already working',
  'open-skip-price': 'no strikes inside the price rule',
  'open-skip-leg': 'the strikes clash with legs already traded today',
  'open-skip-governor': 'the day-loss cap would be breached',
  'open-skip-cap': 'a risk cap refused it',
  'open-skip-lockStop': 'the lock-stop latch is set: no more opens today',
  'open-skip-cutoff': 'past the open cutoff',
  'open-skip-underwater': 'the book is under water: no adds',
  'open-skip-floor': 'the floor gate refused it',
  'open-skip-gate': 'an open gate refused it',
};
// what the run buys besides opens and covers, by the engine's own name for it
const HEDGE_TEXT = { offset: 'floor offset', wing: 'wing', 'floor-raise': 'floor-raise hedge', fly: 'butterfly', harvest: 'risk-harvest hedge' };
function buildOrders(log, positions, settle) {
  const orders = [], refusals = [], byPos = new Map(), hedges = new Map();
  let working = null;
  const at = (e) => ({ epoch: e.epoch, et: e.et, underlying: e.underlying });
  const same = (o, e) => o && o.side === e.side && strikesOf(o.legs) === strikesOf(e.legs);
  const fill = (o, e, price) => { o.status = 'filled'; o.fill = { ...at(e), price }; byPos.set(posKey(o.side, o.legs, e.epoch), o); };
  for (const e of log) {
    if (e.action === 'open') {
      const w = widthOf(e.legs);
      const o = { id: `o${orders.length + 1}`, kind: 'open', side: e.side, legs: e.legs, legsText: legsText(e.legs), width: w,
        placed: { ...at(e), price: e.limit, fracOfWidth: w ? round2(e.limit / w) : null },
        reason: e.reason || null, anchor: e.anchor != null ? e.anchor : null, reopen: !!e.reopen, restingAtCeiling: !!e.overCap,
        status: 'working', fill: null, end: null, covers: [], result: null };
      orders.push(o);
      if (e.filled) fill(o, e, e.limit); else working = o;
    } else if (e.action === 'open-fill') {
      const o = same(working, e) ? working : orders.slice().reverse().find((x) => x.status === 'working' && same(x, e));
      if (o) { fill(o, e, e.limit); o.walkedFrom = e.placedLimit != null && e.placedLimit !== e.limit ? e.placedLimit : null; o.ceiling = e.cap != null ? e.cap : null; }
      if (o === working) working = null;
    } else if (END_OF[e.action]) {
      const o = same(working, e) ? working : orders.slice().reverse().find((x) => x.status === 'working' && same(x, e));
      if (o) { o.status = END_OF[e.action]; o.end = { ...at(e), price: e.limit != null ? e.limit : null, why: e.note || null }; }
      if (o === working) working = null;
    } else if (e.action === 'cover-rest') {
      const o = byPos.get(e.of);
      if (o) o.covers.push({ legs: e.legs, legsText: legsText(e.legs), source: e.source || null, rest: { ...at(e), price: e.target != null ? round2(e.target) : null }, fill: null });
    } else if (e.action === 'cover-fill') {
      const o = byPos.get(e.of);
      if (o) {
        let c = o.covers.slice().reverse().find((x) => !x.fill);
        if (!c) { c = { legs: e.legs, legsText: legsText(e.legs), source: e.source || null, rest: null, fill: null }; o.covers.push(c); }
        // the cover can fill on strikes one step from where it rested (a slide at constant width): show what filled
        c.filledLegs = e.legs; c.filledLegsText = legsText(e.legs);
        c.fill = { ...at(e), price: round2(e.fill), lockedFloor: e.lockedFloor, giveUp: !!e.giveUp };
      }
    } else if (e.action === 'hedge') {
      const o = { id: `h${orders.length + 1}`, kind: e.kind || 'hedge', side: 'neutral', legs: e.legs, legsText: legsText(e.legs), width: widthOf(e.legs),
        placed: null, reason: HEDGE_TEXT[e.kind] || 'hedge', anchor: null, reopen: false, restingAtCeiling: false,
        status: 'filled', fill: { ...at(e), price: round2(e.limit) }, end: null, covers: [], result: null };
      orders.push(o);
      if (!hedges.has(o.legsText)) hedges.set(o.legsText, []);
      hedges.get(o.legsText).push(o);
    } else if (/^open-skip/.test(e.action)) {
      refusals.push({ id: `r${refusals.length + 1}`, ...at(e), side: e.side || null, action: e.action, why: SKIP_TEXT[e.action] || e.action,
        legs: e.legs || null, legsText: e.legs ? legsText(e.legs) : null, price: e.limit != null ? e.limit : null,
        detail: e.action === 'open-skip-governor' ? `the book's floor would be ${e.floorIfOpened}; the cap is -${e.lossMax}` : (e.reason || e.note || null) });
    }
  }
  // the result at the settle, from the engine's own book. A position the log does not explain is still listed (kind
  // 'other', no time): nothing the run bought may be missing from the page, and the unit test fails if one appears.
  const matched = new Set();
  for (const p of positions || []) {
    const hq = hedges.get(legsText(p.legs));
    const o = byPos.get(posKey(p.side, p.legs, p.openEpoch)) || (p.hedge && hq && hq.find((x) => !matched.has(x))) || null;
    const openCost = (p.limit || 0) * 100;
    const pnl = Math.round(legsAt(p.legs, settle) - openCost + (p.covered ? legsAt(p.coverLegs, settle) - (p.coverLimit || 0) * 100 : 0));
    if (o && !matched.has(o)) {
      matched.add(o);
      o.result = { covered: !!p.covered, atSettle: pnl, openAlone: Math.round(legsAt(p.legs, settle) - openCost),
        coverStillResting: !p.covered && p.pendingCover ? { legsText: legsText(p.pendingCover.legs), price: p.pendingCover.target != null ? round2(p.pendingCover.target) : null } : null };
    } else {
      orders.push({ id: `x${orders.length + 1}`, kind: 'other', side: p.side === 'bull' || p.side === 'bear' ? p.side : 'neutral', legs: p.legs, legsText: legsText(p.legs), width: widthOf(p.legs),
        placed: null, reason: p.openReason || 'on the book at the settle; not in the decision log', anchor: null, reopen: false, restingAtCeiling: false,
        status: 'filled', fill: p.openEpoch != null ? { epoch: p.openEpoch, et: p.openTime || null, underlying: p.openUnder != null ? p.openUnder : null, price: p.limit } : null,
        end: null, covers: [], result: { covered: !!p.covered, atSettle: pnl, openAlone: Math.round(legsAt(p.legs, settle) - openCost), coverStillResting: null } });
    }
  }
  return { orders, refusals };
}

// One marker per thing that happened to an order, for the chart. `epoch` is the 5m close it happened at.
function buildMarkers(orders, refusals) {
  const out = [];
  const push = (m) => out.push({ id: `m${out.length + 1}`, ...m });
  for (const o of orders) {
    const side = o.side;
    if (o.kind !== 'open') { if (o.fill && o.fill.epoch != null) push({ order: o.id, kind: 'hedge', side: 'neutral', epoch: o.fill.epoch, text: `${o.reason || o.kind} bought ${o.legsText} at ${o.fill.price}` }); continue; }
    const instant = o.fill && o.placed && o.fill.epoch === o.placed.epoch;
    if (!instant) push({ order: o.id, kind: 'open-placed', side, epoch: o.placed.epoch, text: `${side} open placed ${o.legsText} at ${o.placed.price}` });
    if (o.fill) push({ order: o.id, kind: 'open-fill', side, epoch: o.fill.epoch, text: `${side} open filled ${o.legsText} at ${o.fill.price}` });
    if (o.end) push({ order: o.id, kind: 'open-end', side, epoch: o.end.epoch, text: `${side} open ${o.status} ${o.legsText}` });
    for (const c of o.covers) {
      const same = c.rest && c.fill && c.rest.epoch === c.fill.epoch;
      if (c.rest && !same) push({ order: o.id, kind: 'cover-placed', side, epoch: c.rest.epoch, text: `cover placed ${c.legsText} at ${c.rest.price}` });
      if (c.fill) push({ order: o.id, kind: 'cover-fill', side, epoch: c.fill.epoch, text: `cover filled ${c.filledLegsText || c.legsText} at ${c.fill.price}` });
    }
  }
  for (const r of refusals) push({ refusal: r.id, kind: 'refused', side: r.side || 'neutral', epoch: r.epoch, text: `${r.side || ''} open refused: ${r.why}`.trim() });
  return out.sort((a, b) => a.epoch - b.epoch);
}

// ── the run ──────────────────────────────────────────────────────────────────────────────────────────────────
// The engine options for one variant on one prepared day: exactly the baselines' environment plus the family context.
function runInputs(v, win, date) {
  const opts = buildOpts(v, { intradayIV: true, hasPx: true, noWings: false, where: 'inspect-day', openFillModel: 'ladder', subBarFill: '1m' });
  const contexts = [], warnings = [];
  if (opts.natural) {
    const c = win.onDemand ? null : rthCtxOf(win, date);
    if (c) opts.rthCtx = c;
    contexts.push({ name: 'the 8 NDX regular sessions before this day (the natural-cover lines)', present: !!(c && c.priorBars && c.priorBars.length), detail: c && c.priorIso ? `through ${c.priorIso}` : null });
  }
  if (opts.stateRule) {
    const s = win.onDemand ? { daily: null, sessions: 0 } : stateDailyOf(win, date);
    opts.stateDaily = s.daily;
    contexts.push({ name: 'the 20 regular sessions before this day (the state rule\'s midline, bands and average range)', present: !!s.daily,
      detail: s.daily ? `through ${s.daily.asOf}${(s.daily.rolls || []).length ? `; /NQ contract roll ${s.daily.rolls.map((r) => `${r.jump > 0 ? '+' : ''}${r.jump} on ${r.date}`).join(', ')}: earlier closes moved by it` : ''}` : `${s.sessions} sessions on hand` });
  }
  if (opts.aggRule) {
    const a = aggDayOf(date);
    if (a.day) opts.aggDay = a.day;
    contexts.push({ name: 'the day\'s 1-minute Aggregated Analysis table', present: !!a.day, detail: a.error || null });
  }
  for (const c of contexts) if (!c.present) warnings.push(`This strategy needs ${c.name}, and it is not available for this date here${c.detail ? ` (${c.detail})` : ''}. Its signal does nothing without it, so an empty day below says nothing about the strategy.`);
  return { opts, contexts, warnings };
}

async function inspectDay({ date, variant, priceHistory, buildRuns }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) { const e = new Error('date=YYYY-MM-DD required'); e.code = 'BAD_DATE'; throw e; }
  const runs = (buildRuns || require('../index').buildRuns)();
  const v = runs.find((r) => r.variant === variant);
  if (!v) { const e = new Error(`unknown variant ${variant}`); e.code = 'NO_VARIANT'; throw e; }

  let win = loadWindow(date);
  if (!win) {
    // not in a pre-built set: a day built from Schwab 1m history (run-day-record owns that builder and its cache)
    let hit = null;
    try { hit = await require('./run-day-record').resolveDay(date, priceHistory); } catch (e) { hit = null; }
    if (hit && hit.day) win = { dataset: 'built on demand', dir: null, day: hit.day, prior: [], settles: {}, onDemand: true, partial: !!hit.partial };
  }
  if (!win) { const e = new Error(`No 5m data for ${date}: not in a pre-built dataset and not buildable on demand`); e.code = 'NO_DATASET'; throw e; }
  if (!hasRth(win.day)) { const e = new Error(`${date} has no regular session in the data (a weekend or a holiday)`); e.code = 'NO_SESSION'; throw e; }
  if (win.day.noCash) { const e = new Error(`NDX was shut on ${date} (a market holiday): /NQ traded the morning and the signals read that session, but nothing is traded`); e.code = 'NO_SESSION'; throw e; }

  const sub1m = !win.onDemand && fs.existsSync(RAW_1M) ? E.attachSub1m([win.day], RAW_1M) > 0 : false;
  const { opts, contexts, warnings } = runInputs(v, win, date);
  const tracer = ST.traceFor(v.variant);
  const log = [];
  const fn = (A, p, ctx) => v.signalFn(A, p, { ...ctx, cfg: v.signalCfg || {} });
  const r = E.runDay5m(win.day.bars, fn, { ...opts, recordReplay: true, decisionLog: log,
    traceFn: tracer ? (A, p, ctx) => { try { return tracer(A, p, { ...ctx, cfg: v.signalCfg || {} }); } catch (e) { return { error: e && e.message }; } } : undefined });

  const priced = win.day.bars.some((b) => b.px) ? 'NDX' : '/NQ';
  if (priced !== 'NDX') warnings.push('This date has no NDX price series in the dataset: the options are priced and settled off /NQ, not NDX. Signals are the live ones; dollar results are not comparable with a 2026 day.');
  if (win.partial) warnings.push('The session is still in progress: this is the day so far.');
  if (win.onDemand) warnings.push('Built on demand from Schwab 1m history: it settles at the last 1m close (15:59), not the official close.');

  const { orders, refusals } = buildOrders(log, r.positions, r.settle);
  const markers = buildMarkers(orders, refusals);
  const byEpoch = new Map();
  for (const m of markers) { if (!byEpoch.has(m.epoch)) byEpoch.set(m.epoch, []); byEpoch.get(m.epoch).push(m.id); }
  const barAt = new Map(win.day.bars.map((b) => [b.dt, b]));
  const bars = log.filter((e) => e.action === 'signal').map((e) => {
    const b = barAt.get(e.epoch);
    return { epoch: e.epoch, et: e.et, signalClose: e.signalClose, underlying: e.underlying, basis: round2(e.signalClose - e.underlying),
      fifteen: !!(b && b.fifteen), openSide: e.openSide, coverSide: e.coverSide, reason: e.reason, anchor: e.anchor != null ? e.anchor : null,
      held: { bull: !!e.heldBull, bear: !!e.heldBear }, trace: e.trace || null,   // an UNCOVERED position on that side
      indicators: b ? indicatorsAt(b.analysis) : [], markers: byEpoch.get(e.epoch) || [] };
  });

  const chartDays = win.prior.slice(-(CHART_DAYS - 1)).concat([win.day]);
  const series = chartSeries(chartDays);
  const m1 = win.onDemand ? null : oneMinuteSeries(date, win.prior.length ? isoOfDay(win.prior[win.prior.length - 1]) : null);
  if (m1) series['1m'] = m1;
  const last = bars[bars.length - 1];
  const about = (() => { try { return require('../family-about').describeVariant(v.variant); } catch (e) { return null; } })();
  const count = (st) => orders.filter((o) => o.kind === 'open' && o.status === st).length;
  return {
    date, variant: v.variant, label: v.variantLabel || v.variant, about, simulateOnly: !!v.simulateOnly, spreadWidth: v.spreadWidth,
    source: { dataset: win.dataset, onDemand: !!win.onDemand, signals: '/NQ', priced,
      fills: { opens: 'placed at the close, then walked up a step at a time to the ceiling', within: sub1m ? '1-minute candles inside each 5m bar' : 'the 5m bar (no 1-minute capture for this date)' },
      chart: 'the candles, bands and averages are the values the engine read at each 5m close' + (m1 ? '; the 1m series is recomputed from the 1-minute capture for viewing' : '') },
    contexts, warnings,
    summary: { result: r.terminal, floor: r.floor, settle: r.settle, opensFilled: r.opens, covered: r.filled, uncovered: r.naked,
      opensPlaced: orders.filter((o) => o.kind === 'open').length, cancelled: count('cancelled'), restruck: count('re-struck'), expired: count('expired') + count('stale'),
      refused: refusals.length, signalsFired: bars.filter((b) => b.openSide).length, bars: bars.length },
    basis: last ? last.basis : null,
    series, bars, orders, refusals, markers,
  };
}

module.exports = { inspectDay, availableDates, loadWindow, runInputs, aggDayOf, buildOrders, buildMarkers, chartSeries, indicatorsAt, legsText, DATASETS, RAW_1M };
