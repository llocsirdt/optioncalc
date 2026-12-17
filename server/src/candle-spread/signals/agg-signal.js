'use strict';
/**
 * AGG-ROWS SIGNAL — families v40 / v41 / v42 (2026-12-16; simulate-only). The user's reading of the index page's
 * Aggregated Analysis table (signals/agg-rows.js), built at their request after the study found no edge in it when the
 * table is read as it stood at the time (docs/journal/2026-12-16.md) — these run to be WATCHED.
 *
 * THE RULE, judged at every 5m close on the 1m table AS SEEN at that close (never the settled table):
 *   green run stopped  ->  BULL   (green = BB Σ >= 2: stretched down to the lower bands on 1m + 5m + 15m)
 *   red run stopped    ->  BEAR   (red = BB Σ <= -2: stretched up)
 *   "stopped" = a run of at least MIN_RUN rows of the colour, followed by at least WAIT rows without it. The engine acts
 *   on 5-minute closes, so a run counts at the one close where its WAIT-th row falls inside the last five:
 *   WAIT <= rows since the run < WAIT + 5.
 *   The spread is ANCHORED on the close of the LAST coloured row (signal-series price; the engine moves it onto the
 *   pricing series by the basis at that close and centres the strikes there).
 *   blue run stopped (blue = BB Σ within 0.5 of zero: back at the middle bands):
 *     v40 'rg'    nothing
 *     v41 'rgb'   COVER every uncovered position (a tent; nothing is ever closed)
 *     v42 'rgbr'  cover as v41; and when nothing is uncovered and a position on the bias side is already covered,
 *                 OPEN AGAIN in the direction of the last bias (the last green / red run of MIN_RUN+ today), anchored
 *                 on the last blue row
 *   A green / red stop and a blue stop at the same close: the open and the cover both go.
 *
 * ctx.agg = { b, c, T, s } — b: agg-rows.build() over regular-session 1m candles `c` ({ day, m, close, ... }); T: index
 * of the last 1m candle closed at this decision; s: index of today's first row. Live: index.aggContext (the tick's own
 * 1m series). Backtest: runDay5m opts.aggDay, supplied by the caller. No context -> no signal, with the reason.
 */
const AG = require('./agg-rows');
const KINDS = ['rg', 'rgb', 'rgbr'];
const WAIT = 2, MIN_RUN = 3, WINDOW = 5;

function contextProblem(agg) {
  if (!agg) return 'no 1m table supplied';
  if (agg.error) return String(agg.error);
  if (!agg.b || !agg.c || !(agg.T >= agg.s) || !(agg.s >= 0)) return 'no regular-session 1m rows yet today';
  if (!AG.warm(agg.b, agg.T)) return 'the 15m bands have fewer than 20 candles behind them';
  return null;
}
// today's row colours, NEWEST FIRST, as seen at agg.T
function view(agg) { const out = []; for (let i = agg.T; i >= agg.s; i--) out.push(AG.colourOf(AG.bbSumAt(agg.b, i, agg.T))); return out; }
// the most recent run of `colour` in a newest-first list: rows since it (n0) and its length; null if not in view
function runOf(cols, colour) {
  const n0 = cols.indexOf(colour); if (n0 < 0) return null;
  let run = 0; for (let k = n0; k < cols.length && cols[k] === colour; k++) run++;
  return { n0, run };
}
const stopped = (cols, colour, wait = WAIT, minRun = MIN_RUN) => { const r = runOf(cols, colour); return r && r.n0 >= wait && r.n0 < wait + WINDOW && r.run >= minRun ? r : null; };
// the last green / red run of minRun+ rows today: the bias
function biasOf(cols, minRun = MIN_RUN) {
  for (let k = 0; k < cols.length; k++) {
    const c = cols[k]; if (c !== 'green' && c !== 'red') continue;
    let run = 0; while (k + run < cols.length && cols[k + run] === c) run++;
    if (run >= minRun) return { side: c === 'green' ? 'bull' : 'bear', colour: c, n0: k, run };
    k += run - 1;
  }
  return null;
}
// everything the rule reads at this close
function facts(agg, { wait = WAIT, minRun = MIN_RUN } = {}) {
  if (contextProblem(agg)) return null;
  const cols = view(agg), now = AG.rowAt(agg.b, agg.T, agg.T), closeAt = (n0) => agg.c[agg.T - n0].close;
  const green = stopped(cols, 'green', wait, minRun), red = stopped(cols, 'red', wait, minRun), blue = stopped(cols, 'blue', wait, minRun);
  return { cols, wait, minRun, bbSum: now.bbSum, trendSum: now.trendSum, colour: now.colour, price: agg.c[agg.T].close, minute: agg.c[agg.T].m + 1,
    green, red, blue, greenRun: runOf(cols, 'green'), redRun: runOf(cols, 'red'), blueRun: runOf(cols, 'blue'), bias: biasOf(cols, minRun),
    greenAnchor: green ? closeAt(green.n0) : null, redAnchor: red ? closeAt(red.n0) : null, blueAnchor: blue ? closeAt(blue.n0) : null };
}
// held: { bull, bear } any filled UNCOVERED position on that side; covered: { bull, bear } any covered one
function decide(kind, f, held = {}, covered = {}) {
  if (!f) return { side: null, cover: null, anchor: null, reason: 'agg-no-context' };
  const out = { side: null, cover: null, anchor: null, reason: 'agg-none' };
  const ev = f.green && f.red ? (f.green.n0 <= f.red.n0 ? 'green' : 'red') : f.green ? 'green' : f.red ? 'red' : null;
  if (ev) { out.side = ev === 'green' ? 'bull' : 'bear'; out.anchor = ev === 'green' ? f.greenAnchor : f.redAnchor; out.reason = `agg-${ev}-stopped`; }
  if (kind !== 'rg' && f.blue) {
    if (held.bull || held.bear) { out.cover = 'both'; out.reason = out.side ? `${out.reason}+blue-cover` : 'agg-blue-cover'; }
    else if (!out.side && kind === 'rgbr' && f.bias && covered[f.bias.side]) { out.side = f.bias.side; out.anchor = f.blueAnchor; out.reason = `agg-blue-reopen-${f.bias.side}`; }
    else if (!out.side) out.reason = kind === 'rgbr' && !f.bias ? 'agg-blue-no-bias' : kind === 'rgbr' && !covered[f.bias.side] ? 'agg-blue-nothing-covered' : 'agg-blue-nothing-held';
  }
  return out;
}
const heldOf = (ctx) => ({ bull: !!(ctx && ctx.heldBull), bear: !!(ctx && ctx.heldBear) });
const coveredOf = (ctx) => ({ bull: !!(ctx && ctx.coveredBull), bear: !!(ctx && ctx.coveredBear) });
function aggSignal(kind, params) {
  if (!KINDS.includes(kind)) throw new Error(`agg-signal: unknown kind ${kind}`);
  return function (A, prior, ctx) {
    const d = decide(kind, facts(ctx && ctx.agg, params), heldOf(ctx), coveredOf(ctx));
    return { openSide: d.side, coverSide: d.cover, anchor: d.anchor, reason: d.reason };
  };
}
// THE TRACE: what the table showed and which part of the rule fired (signal-trace.js shape; its `fired` IS decide()).
const letters = (cols, n = 20) => cols.slice(0, n).reverse().map((c) => (c ? c[0] : '-')).join('');
function aggTrace(kind, params) {
  return function (A, prior, ctx = {}) {
    const out = { family: 'agg-rows', kind, stage: '5m', held: heldOf(ctx), inputs: {}, triggers: [], fired: null, firedAll: [] };
    const why = contextProblem(ctx.agg);
    if (why) { out.reason = 'agg-no-context'; out.inputs = { problem: why }; return out; }
    const f = facts(ctx.agg, params), d = decide(kind, f, heldOf(ctx), coveredOf(ctx)), r2 = (x) => (x == null ? undefined : Math.round(x * 100) / 100);
    const P = (name, ok, value) => ({ name, ok: !!ok, value: value == null ? undefined : value });
    const hh = `${String(Math.floor(f.minute / 60)).padStart(2, '0')}:${String(f.minute % 60).padStart(2, '0')}`;
    out.inputs = { asOf: hh, price: r2(f.price), bbSum: r2(f.bbSum), trendSum: f.trendSum, rowColour: f.colour || 'none', last20Rows: letters(f.cols), wait: f.wait, minRun: f.minRun,
      note: 'rows are read as they stood at this close (oldest on the left: g green, r red, b blue, - none); a run counts when its wait-th following row fell inside the last five' };
    out.tags = { bias: f.bias ? f.bias.side : 'none', biasRowsAgo: f.bias ? f.bias.n0 : undefined, coveredBull: !!ctx.coveredBull, coveredBear: !!ctx.coveredBear };
    const parts = (name, r, ok) => [P(`a ${name} run of ${f.minRun}+ rows`, r && r.run >= f.minRun, r ? r.run : 0), P(`${f.wait} to ${f.wait + WINDOW - 1} rows since it`, ok, r ? r.n0 : undefined)];
    out.triggers.push({ id: 'agg-green-stopped', label: 'green run stopped -> bull, anchored on the last green row', side: 'bull', enabled: true, active: d.side === 'bull' && /green/.test(d.reason),
      parts: [...parts('green', f.greenRun, !!f.green), P('anchor', f.greenAnchor != null, r2(f.greenAnchor))] });
    out.triggers.push({ id: 'agg-red-stopped', label: 'red run stopped -> bear, anchored on the last red row', side: 'bear', enabled: true, active: d.side === 'bear' && /red/.test(d.reason),
      parts: [...parts('red', f.redRun, !!f.red), P('anchor', f.redAnchor != null, r2(f.redAnchor))] });
    if (kind !== 'rg') out.triggers.push({ id: 'agg-blue-cover', label: 'blue run stopped -> cover every uncovered position', side: 'cover', enabled: true, active: d.cover === 'both',
      parts: [...parts('blue', f.blueRun, !!f.blue), P('an uncovered position is held', out.held.bull || out.held.bear)] });
    if (kind === 'rgbr') out.triggers.push({ id: 'agg-blue-reopen', label: 'blue run stopped, nothing uncovered -> open again toward the last bias', side: f.bias ? f.bias.side : 'none', enabled: true, active: /reopen/.test(d.reason),
      parts: [...parts('blue', f.blueRun, !!f.blue), P('nothing uncovered', !(out.held.bull || out.held.bear)), P('a bias today (last green / red run)', !!f.bias, f.bias ? f.bias.side : undefined),
        P('a covered position on the bias side', !!(f.bias && coveredOf(ctx)[f.bias.side])), P('anchor (last blue row)', f.blueAnchor != null, r2(f.blueAnchor))] });
    out.fired = d.reason; out.firedAll = out.triggers.filter((t) => t.active).map((t) => t.id);
    out.reason = d.reason; out.anchor = r2(d.anchor);
    return out;
  };
}
const SIGNALS = Object.fromEntries(KINDS.map((k) => [k, aggSignal(k)]));
const TRACES = Object.fromEntries(KINDS.map((k) => [k, aggTrace(k)]));

// THE CONTEXT, from chronological 1m candles of the signal series ({ datetime, open, high, low, close }) and the 5m mark
// T (epoch ms): regular session only, candles closed by T. etOf: ms -> { day, m } in ET (state-rule.etOf shape).
function contextFrom1m(raw1m, T, etOf) {
  const c = [];
  for (const k of raw1m || []) { if (!(k.datetime + 60000 <= T)) continue; const e = etOf(k.datetime), m = e.min != null ? e.min : e.m; if (m < 570 || m >= 960) continue;
    c.push({ day: e.date || e.day, m, open: k.open, high: k.high, low: k.low, close: k.close }); }
  if (!c.length) return { error: 'no regular-session 1m candles' };
  const today = (() => { const e = etOf(T - 60000); return e.date || e.day; })();
  const s = c.findIndex((x) => x.day === today);
  if (s < 0) return { error: 'no regular-session 1m rows yet today' };
  return { b: AG.build(c), c, T: c.length - 1, s, day: today };
}

module.exports = { KINDS, WAIT, MIN_RUN, WINDOW, contextProblem, view, runOf, stopped, biasOf, facts, decide, aggSignal, aggTrace, SIGNALS, TRACES, contextFrom1m };
