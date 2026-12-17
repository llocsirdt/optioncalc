#!/usr/bin/env node
'use strict';
// AGGREGATED-ANALYSIS ROWS: do the colour runs tell us where to open, and when to cover? (2026-12-16)
//
//   node scripts/ndx-research/agg-rows-study.js [--w 20] [--view seen|settled] [--sigma 1]
//
// The table is server/src/candle-spread/signals/agg-rows.js (the index page's Aggregated Analysis drawer, checked
// against the served rows). GREEN = BB Σ >= 2 (price stretched DOWN to the lower bands on 1m + 5m + 15m), RED = BB Σ <= -2
// (stretched UP), BLUE = within 0.5 of zero (back at the middle bands).
//
// THE RULE UNDER TEST (user, 2026-12-16). After a run of green rows stops, wait N uncoloured rows, then open a BULL
// spread anchored on the close of the LAST green row; red -> BEAR, anchored on the last red row. Blue runs are where a
// position is covered (or added to). --view seen (default) reads the table as it stood at each minute — rows repaint
// for up to 15 minutes, so this is the only view a live rule can use; --view settled reads it as it looks afterwards.
//
// An EVENT: at minute T (closing 09:31-15:30 ET) the last n0 rows are not colour c, the row before them is, and
// N <= n0 <= N + 2; one event per run (the next needs a coloured row AFTER this decision). run = that run's length.
// Spreads: width W scaled with the index (W / 26000 of the NDX price); strikes and the settle are NDX, the signal is
// /NQ, joined by the day's basis. Prices are the real-chain curve on the VXN-based sigma (pricing.js) — the same
// stand-in the other ndx-research studies use, with the same caveat.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const AG = require(path.join(ROOT, 'server', 'src', 'candle-spread', 'signals', 'agg-rows'));
const PR = require('./pricing');
const { pay } = require('./sim');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const WPTS = +arg('w', 20), VIEW = arg('view', 'seen'), SIGM = +arg('sigma', 1), DOLLARS = WPTS * 100;
const WAITS = [1, 2, 3, 4, 5], RUNS = [1, 2, 3, 5], SLACK = 2, LOOKBACK = 60;
const PLACES = [['short leg on the anchor', -0.5], ['centred on the anchor', 0], ['long leg on the anchor', 0.5]];
const CAP = { 1: 0.55, [-1]: 0.50 };

// ---------- pure pieces (unit-tested) ----------
// colours of rows T, T-1, ... (newest first) as seen at T (or settled), back to `from`
function coloursBack(b, T, from, settled, max = LOOKBACK) {
  const out = []; for (let i = T; i >= from && out.length < max; i--) out.push(AG.colourOf(AG.bbSumAt(b, i, settled ? Infinity : T)));
  return out;
}
// from that list: for `colour`, how many rows since it last showed (n0) and how long that run was. null = not in view.
function lastRun(cols, colour) {
  const n0 = cols.indexOf(colour); if (n0 < 0) return null;
  let run = 0; for (let k = n0; k < cols.length && cols[k] === colour; k++) run++;
  return { n0, run };
}
// one day's events for every colour and wait. last[colour][wait] = index of the previous decision in that stream.
function dayEvents(b, s, e, minuteOf, { settled = false, waits = WAITS, slack = SLACK, first = 571, lastMin = 930 } = {}) {
  const ev = [], last = {};
  for (let T = s; T <= e; T++) {
    const tc = minuteOf(T) + 1; if (tc < first || tc > lastMin) continue;
    const cols = coloursBack(b, T, s, settled);
    for (const colour of ['green', 'red', 'blue']) {
      const r = lastRun(cols, colour); if (!r || r.n0 < 1) continue;
      for (const N of waits) {
        if (r.n0 < N || r.n0 > N + slack) continue;
        const k = `${colour}|${N}`, anchor = T - r.n0;
        if (last[k] != null && anchor <= last[k]) continue;
        last[k] = T; ev.push({ colour, N, T, anchor, run: r.run, n0: r.n0, tc });
      }
    }
  }
  return ev;
}
// a spread anchored on A: dir +1 bull / -1 bear, off = -0.5 short leg on the anchor, 0 centred, +0.5 long leg on it.
const centreOf = (A, dir, off, W) => A + dir * off * W;
const tradeOf = (dir, A, off, W, P, S, sig) => { const X = centreOf(A, dir, off, W); const price = PR.vertical(dir, X, W, P, sig) / W; return { price, payoff: pay(dir, X, W, S) / W, pnl: pay(dir, X, W, S) / W - price }; };
module.exports = { coloursBack, lastRun, dayEvents, centreOf, tradeOf, WAITS, RUNS, PLACES, CAP };
if (require.main !== module) return;

// ---------- data ----------
const { load } = require('./agg-rows-data');
const { c1, days } = load();
const b = AG.build(c1);
const use = days.filter((d) => d.full && d.warm);
const settled = VIEW === 'settled';
const EV = [];
for (let di = 0; di < use.length; di++) { const d = use[di];
  for (const x of dayEvents(b, d.s, d.e, (i) => c1[i].m, { settled })) {
    const P = c1[x.T].close, A = c1[x.anchor].close, Pn = P - d.basis, sig = PR.sigmaPts(Pn, d.d, x.tc) * SIGM; if (!(sig > 0)) continue;
    EV.push({ ...x, di, d: d.d, year: +d.d.slice(0, 4), P, A, S: d.settle, sig, W: Pn * WPTS / 26000, dir: x.colour === 'green' ? 1 : x.colour === 'red' ? -1 : 0 });
  }
}
const dates = use.map((d) => d.d);

// ---------- report helpers ----------
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const money = (x) => (x == null || Number.isNaN(x) ? '—' : (x < 0 ? '-$' : '$') + Math.abs(Math.round(x)).toLocaleString('en-US'));
const pct = (x) => (x == null || Number.isNaN(x) ? '—' : (100 * x).toFixed(1) + '%');
const early = (o) => o.filter((x) => x.d < '2025-01-01'), late = (o) => o.filter((x) => x.d >= '2025-01-01');
const two = (o, f) => `${f(early(o))} / ${f(late(o))}`;
// a book of trades [{ d, v }] -> $ / trade, per day, drawdown, worst day, share of traded days up
function book(tr) {
  const byD = new Map(); for (const t of tr) byD.set(t.d, (byD.get(t.d) || 0) + t.v);
  let eq = 0, pk = 0, dd = 0, worst = 0, up = 0; for (const d of dates) { const v = byD.get(d); if (v == null) continue; eq += v; pk = Math.max(pk, eq); dd = Math.min(dd, eq - pk); worst = Math.min(worst, v); if (v > 0) up++; }
  return { n: tr.length, per: mean(tr.map((t) => t.v)), win: mean(tr.map((t) => +(t.v > 0))), total: eq, perDay: eq / dates.length, dd, worst, daysUp: byD.size ? up / byD.size : NaN, days: byD.size };
}
const OUT = path.join(ROOT, 'data', 'analysis', 'ndx-research', `agg-rows-study${WPTS === 20 ? '' : `-w${WPTS}`}${settled ? '-settled' : ''}${SIGM === 1 ? '' : `-sigma${SIGM}`}.md`);
const L = [];
L.push(`# Aggregated-analysis rows: opening after the colour runs stop (${WPTS}-wide${settled ? ', SETTLED view (hindsight)' : ', as seen at the time'}${SIGM === 1 ? '' : `, sigma x${SIGM}`})`, '',
  `Generated ${new Date().toISOString().slice(0, 10)}. ${use.length} days (${dates[0]} .. ${dates[dates.length - 1]}), /NQ regular-session 1m rows, NDX strikes and settle. Pairs "a / b" are 2023-24 / 2025-26. $ per one spread (1 W = ${money(DOLLARS)}).`, '');

// ---------- 1. does the bias hold? (no option model) ----------
L.push('## 1. Does the bias hold? (no option prices)', '', 'Green run stopped -> bull, red -> bear. "beyond the anchor" = the day settles on the bias side of the last coloured row\'s close; "beyond the entry" = on the bias side of the price when we act. "moved" = how far the price has already run from the anchor toward the bias when we act, in widths.', '');
L.push('| wait (rows) | min run | events / day | bull: settle beyond the anchor | bull: beyond the entry | bear: beyond the anchor | bear: beyond the entry | moved at entry (median W) |', '|---|---|---|---|---|---|---|---|');
const sel = (N, run, dir) => EV.filter((x) => x.dir && x.N === N && x.run >= run && (dir == null || x.dir === dir));
for (const N of WAITS) for (const R of RUNS) { const bu = sel(N, R, 1), be = sel(N, R, -1), all = bu.concat(be);
  const f = (o, g) => two(o, (q) => pct(mean(q.map(g))));
  L.push(`| ${N} | ${R} | ${(all.length / use.length).toFixed(1)} | ${f(bu, (x) => +(x.S > x.A))} | ${f(bu, (x) => +(x.S > x.P))} | ${f(be, (x) => +(x.S < x.A))} | ${f(be, (x) => +(x.S < x.P))} | ${med(all.map((x) => x.dir * (x.P - x.A) / x.W)).toFixed(2)} |`); }
L.push('');

// ---------- 2. the spreads ----------
const trades = (o, off, { cap = false } = {}) => { const out = []; for (const x of o) { const t = tradeOf(x.dir, x.A, off, x.W, x.P, x.S, x.sig); if (cap && t.price > CAP[x.dir]) continue; out.push({ d: x.d, v: t.pnl * DOLLARS, price: t.price, dir: x.dir }); } return out; };
const atm = (o) => o.map((x) => { const t = tradeOf(x.dir, x.P, 0, x.W, x.P, x.S, x.sig); return { d: x.d, v: t.pnl * DOLLARS, price: t.price, dir: x.dir }; });
const HEAD = '| wait | min run | placement | trades / day | price paid (median, x W) | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | $ / day | max drawdown | worst day | traded days up |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|';
const row = (N, R, label, tr) => { const s = book(tr); const side = (dir) => money(mean(tr.filter((t) => t.dir === dir).map((t) => t.v)));
  return `| ${N} | ${R} | ${label} | ${(tr.length / use.length).toFixed(1)} | ${med(tr.map((t) => t.price)).toFixed(2)} | ${pct(s.win)} | ${money(s.per)} | ${two(tr, (q) => money(mean(q.map((t) => t.v))))} | ${side(1)} | ${side(-1)} | ${money(s.perDay)} | ${money(s.dd)} | ${money(s.worst)} | ${pct(s.daysUp)} |`; };
L.push('## 2. The spreads, taken at whatever they cost', '', 'Every event is traded (no cap on the count or the price). "at the money" is the control: the same moments, a spread centred on the CURRENT price instead of the anchor.', '', HEAD);
for (const N of WAITS) for (const R of [2, 3]) { const o = sel(N, R); for (const [label, off] of PLACES) L.push(row(N, R, label, trades(o, off))); L.push(row(N, R, 'at the money (control)', atm(o))); }
L.push('');
L.push('## 3. With the price rule: bull only at 0.55 W or less, bear only at 0.50 W or less', '', 'An event whose spread costs more than that when we act is skipped (no resting order).', '', HEAD);
for (const N of WAITS) for (const R of [2, 3]) { const o = sel(N, R); for (const [label, off] of PLACES) L.push(row(N, R, label, trades(o, off, { cap: true }))); }
L.push('');

// ---------- 4. what follows, in the next minutes: the table as seen at the time against the table as it looks later ----------
// first passage from index T in direction dir, in widths; and where the price is 15 / 30 / 60 minutes on
function follow(d, T, dir, W) {
  const P = c1[T].close; let up1 = null, dn1 = null; const at = {};
  for (let i = T + 1; i <= d.e; i++) { const hi = dir > 0 ? (c1[i].high - P) / W : (P - c1[i].low) / W, lo = dir > 0 ? (P - c1[i].low) / W : (c1[i].high - P) / W;
    if (up1 == null && hi >= 1) up1 = i; if (dn1 == null && lo >= 1) dn1 = i;
    const k = i - T; if (k === 15 || k === 30 || k === 60) at[k] = dir * (c1[i].close - P) / W; }
  return { won: up1 != null && (dn1 == null || up1 < dn1), lost: dn1 != null && (up1 == null || dn1 < up1), at, S: dir * (d.settle - P) / W };
}
const eventsOf = (st) => { const out = []; for (const d of use) for (const x of dayEvents(b, d.s, d.e, (i) => c1[i].m, { settled: st })) out.push({ ...x, day: d, d: d.d, W: (c1[x.T].close - d.basis) * WPTS / 26000, dir: x.colour === 'green' ? 1 : x.colour === 'red' ? -1 : 0 }); return out; };
const SEEN = settled ? eventsOf(false) : EV.map((x) => ({ ...x, day: use[x.di] })), SETT = settled ? EV.map((x) => ({ ...x, day: use[x.di] })) : eventsOf(true);
const fLine = (label, list) => { const sp = (fn) => two(list, fn);
  const mv = (k) => { const a = list.map((x) => x.f.at[k]).filter((v) => v != null); return `${pct(mean(a.map((v) => +(v > 0))))} (${mean(a) >= 0 ? '+' : ''}${mean(a).toFixed(2)} W)`; };
  return `| ${label} | ${list.length} | ${sp((o) => pct(mean(o.map((x) => +x.f.won)) / mean(o.map((x) => +(x.f.won || x.f.lost)))))} | ${mv(15)} | ${mv(30)} | ${mv(60)} | ${sp((o) => pct(mean(o.map((x) => +(x.f.S > 0)))))} |`; };
L.push('## 4. What follows in the next minutes: the table as seen at the time, and as it looks later', '',
  'Rows repaint: a row carries the scores of the 5m and 15m candles that contain it, and those are still forming. "as seen" reads each row the way it stood at the minute we would have acted; "settled" reads it the way the table shows it afterwards. Same rule, same days. "+1 W before -1 W" = the price reaches one width in the bias direction before one width against.', '',
  '| case | events | +1 W before -1 W (2023-24 / 2025-26) | 15 min later: in favour (mean move) | 30 min | 60 min | settles in favour |', '|---|---|---|---|---|---|---|');
for (const [view, list] of [['as seen', SEEN], ['settled', SETT]]) for (const [colour, dir, nm] of [['green', 1, 'bull after green'], ['red', -1, 'bear after red']]) for (const [N, R] of [[1, 2], [2, 2], [2, 3], [3, 3], [5, 3]])
  L.push(fLine(`${view}: ${nm}, wait ${N}, run ${R}+`, list.filter((x) => x.colour === colour && x.N === N && x.run >= R).map((x) => ({ d: x.d, f: follow(x.day, x.T, dir, x.W) }))));
for (const dir of [1, -1]) { const o = []; for (const d of use) for (let T = d.s; T <= d.e; T += 7) { const tc = c1[T].m + 1; if (tc < 571 || tc > 930) continue; o.push({ d: d.d, f: follow(d, T, dir, (c1[T].close - d.basis) * WPTS / 26000) }); }
  L.push(fLine(`ANY minute, ${dir > 0 ? 'bull' : 'bear'} (baseline)`, o)); }
L.push('');
// the mechanism: a settled-view decision made on the LAST minute of a 15m candle reads nothing that was not final at
// the time (every row's 5m and 15m candles had closed), so there the two views are the same table.
L.push('### Where the settled view gets its edge', '', 'The settled-view events, split by when the decision falls. On the last minute of a 15-minute candle every row was already final, so nothing in the table came from the future.', '',
  '| settled view, wait 2, run 3+ | events | +1 W before -1 W (2023-24 / 2025-26) | 15 min later: in favour (mean move) | 30 min | 60 min | settles in favour |', '|---|---|---|---|---|---|---|');
for (const [colour, dir, nm] of [['green', 1, 'bull after green'], ['red', -1, 'bear after red']]) { const o = SETT.filter((x) => x.colour === colour && x.N === 2 && x.run >= 3);
  const mk = (q) => q.map((x) => ({ d: x.d, f: follow(x.day, x.T, dir, x.W) }));
  L.push(fLine(`${nm}: decided on the last minute of a 15m candle`, mk(o.filter((x) => c1[x.T].m % 15 === 14))), fLine(`${nm}: decided in minutes 1-9 of a 15m candle`, mk(o.filter((x) => c1[x.T].m % 15 < 9))), fLine(`${nm}: decided in minutes 10-14`, mk(o.filter((x) => c1[x.T].m % 15 >= 9 && c1[x.T].m % 15 < 14)))); }
L.push('');

// ---------- 5. every minute of the as-seen table: does BB Σ or Trend Σ say anything about what comes next? ----------
const MIN = [];
for (const d of use) for (let T = d.s; T <= d.e; T++) { const tc = c1[T].m + 1; if (tc < 571 || tc > 930) continue;
  const r = AG.rowAt(b, T, T), P = c1[T].close, W = (P - d.basis) * WPTS / 26000, f = (k) => (T + k <= d.e ? (c1[T + k].close - P) / W : null);
  MIN.push({ d: d.d, bb: r.bbSum, tr: r.trendSum, f30: f(30), f60: f(60), fS: (d.settle - P) / W }); }
const sgn = (v) => (v >= 0 ? '+' : '') + v.toFixed(2);
const cond = (title, key, cuts, labels) => { L.push(`### ${title}`, '', '| as seen at the minute | share of minutes | next 30 min, mean move in W (2023-24 / 2025-26) | next 60 min | to the close | settles above the price |', '|---|---|---|---|---|---|');
  for (let i = 0; i <= cuts.length; i++) { const lo = i ? cuts[i - 1] : -Infinity, hi = i < cuts.length ? cuts[i] : Infinity, o = MIN.filter((x) => x[key] >= lo && x[key] < hi); if (o.length < 300) continue;
    const g = (f) => two(o, (q) => sgn(mean(q.filter((x) => x[f] != null).map((x) => x[f]))));
    L.push(`| ${labels[i]} | ${pct(o.length / MIN.length)} | ${g('f30')} | ${g('f60')} | ${g('fS')} | ${two(o, (q) => pct(mean(q.map((x) => +(x.fS > 0)))))} |`); }
  L.push(''); };
L.push('## 5. Every minute of the as-seen table: what BB Σ and Trend Σ say about what comes next', '', `Baseline, any minute: mean move to the close ${two(MIN, (q) => sgn(mean(q.map((x) => x.fS))))} W, settles above the price ${two(MIN, (q) => pct(mean(q.map((x) => +(x.fS > 0)))))}. A real signal would show the same sign in both periods.`, '');
cond('BB Σ', 'bb', [-4, -3, -2, -1, -0.5, 0.5001, 1, 2, 3, 4], ['under -4', '-4 .. -3', '-3 .. -2 (red)', '-2 .. -1', '-1 .. -0.5', 'within 0.5 (blue)', '0.5 .. 1', '1 .. 2', '2 .. 3 (green)', '3 .. 4', 'over 4']);
cond('Trend Σ', 'tr', [-40, -20, -8, 0, 8, 20, 40], ['under -40', '-40 .. -20', '-20 .. -8', '-8 .. 0', '0 .. 8', '8 .. 20', '20 .. 40', 'over 40']);

// ---------- 6. when a blue run stops ----------
// features of a blue stop, as seen: which way the row left blue, where the price is against the last blue close,
// Trend Σ, and the last green / red run that stopped before it today
function blueRows(list, view) {
  const bias = list.filter((x) => x.dir !== 0 && x.N === 2 && x.run >= 2);
  const out = [];
  for (const x of list.filter((q) => q.colour === 'blue' && q.N === 2 && q.run >= 2)) {
    const T = x.T, d = x.day, P = c1[T].close, A = c1[x.anchor].close, r = AG.rowAt(b, T, view === 'settled' ? Infinity : T);
    let lb = null; for (const q of bias) if (q.d === x.d && q.T < T && (!lb || q.T > lb.T)) lb = q;
    out.push({ d: x.d, T, day: d, W: x.W, exit: r.bbSum > 0 ? 'down' : 'up', rel: (P - A) / x.W, tr: r.trendSum, bb: r.bbSum, bias: lb ? lb.dir : 0, biasAge: lb ? T - lb.T : null, up: follow(d, T, 1, x.W) });
  }
  return out;
}
const blueLine = (label, o) => `| ${label} | ${o.length} | ${two(o, (q) => pct(mean(q.map((x) => +x.up.won)) / mean(q.map((x) => +(x.up.won || x.up.lost)))))} | ${two(o, (q) => sgn(mean(q.map((x) => x.up.at[30]).filter((v) => v != null))))} | ${two(o, (q) => sgn(mean(q.map((x) => x.up.S))))} | ${two(o, (q) => pct(mean(q.map((x) => +(x.up.S > 0)))))} |`;
L.push('## 6. When a blue run stops (2 rows after a blue run of 2 or more)', '', 'All columns are measured UPWARD: "+1 W before -1 W" is the price rising a width before falling one. A clue is useful only if it tilts these the same way in both periods. Any-minute baseline is in section 4.', '');
for (const [view, list] of [['as seen', SEEN], ['settled', SETT]]) { const B = blueRows(list, view);
  L.push(`### ${view === 'as seen' ? 'As seen at the time' : 'Settled view (hindsight)'}`, '', '| clue when the blue run stops | events | up 1 W before down 1 W (2023-24 / 2025-26) | next 30 min, mean move W | to the close, mean move W | settles above |', '|---|---|---|---|---|---|');
  L.push(blueLine('all blue stops', B));
  L.push(blueLine('left blue DOWNWARD (BB Σ > 0.5, price under the middle bands)', B.filter((x) => x.exit === 'down')), blueLine('left blue UPWARD (BB Σ < -0.5)', B.filter((x) => x.exit === 'up')));
  L.push(blueLine('price above the last blue close by 0.25 W or more', B.filter((x) => x.rel >= 0.25)), blueLine('price within 0.25 W of the last blue close', B.filter((x) => Math.abs(x.rel) < 0.25)), blueLine('price below the last blue close by 0.25 W or more', B.filter((x) => x.rel <= -0.25)));
  L.push(blueLine('Trend Σ >= 20', B.filter((x) => x.tr >= 20)), blueLine('Trend Σ between -20 and 20', B.filter((x) => x.tr > -20 && x.tr < 20)), blueLine('Trend Σ <= -20', B.filter((x) => x.tr <= -20)));
  L.push(blueLine('last colour run today was GREEN', B.filter((x) => x.bias > 0)), blueLine('last colour run today was RED', B.filter((x) => x.bias < 0)), blueLine('no green or red run yet today', B.filter((x) => x.bias === 0)));
  L.push(blueLine('last run GREEN and left blue UPWARD', B.filter((x) => x.bias > 0 && x.exit === 'up')), blueLine('last run GREEN and left blue DOWNWARD', B.filter((x) => x.bias > 0 && x.exit === 'down')),
    blueLine('last run RED and left blue DOWNWARD', B.filter((x) => x.bias < 0 && x.exit === 'down')), blueLine('last run RED and left blue UPWARD', B.filter((x) => x.bias < 0 && x.exit === 'up')), '');
}

// ---------- 7. covering on the blue stop, re-opening, stacking (as seen) ----------
{
  const bias = SEEN.filter((x) => x.dir !== 0 && x.N === 2 && x.run >= 2), blues = SEEN.filter((x) => x.colour === 'blue' && x.N === 2 && x.run >= 2);
  const bluesBy = new Map(); for (const x of blues) { if (!bluesBy.has(x.d)) bluesBy.set(x.d, []); bluesBy.get(x.d).push(x); }
  const sigAt = (x) => PR.sigmaPts(c1[x.T].close - x.day.basis, x.d, x.tc) * SIGM;
  const rows = [];
  for (const [pl, anchorOf] of [['centred on the anchor', (e) => c1[e.anchor].close], ['at the money', (e) => c1[e.T].close]]) {
    const hold = [], cov = [], covLock = []; let nCov = 0, nLock = 0; const mins = [], locks = [];
    for (const e of bias) { const P = c1[e.T].close, X = anchorOf(e), S = e.day.settle, W = e.W, sg = sigAt(e); if (!(sg > 0)) continue;
      const price = PR.vertical(e.dir, X, W, P, sg) / W, payO = pay(e.dir, X, W, S) / W, h = payO - price;
      hold.push({ d: e.d, v: h * DOLLARS, dir: e.dir, price });
      const bl = (bluesBy.get(e.d) || []).find((q) => q.T > e.T);
      let v = h, vL = h;
      if (bl) { const sb = sigAt(bl); if (sb > 0) { const vAdj = PR.vertical(e.dir, X + e.dir * W, W, c1[bl.T].close, sb) / W, lock = vAdj - price, pair = payO - pay(e.dir, X + e.dir * W, W, S) / W + vAdj - price;
        v = pair; nCov++; mins.push(bl.T - e.T); locks.push(lock); if (lock >= 0) { vL = pair; nLock++; } } }
      cov.push({ d: e.d, v: v * DOLLARS, dir: e.dir, price }); covLock.push({ d: e.d, v: vL * DOLLARS, dir: e.dir, price });
    }
    const line = (label, tr, extra) => { const s = book(tr); return `| ${pl} | ${label} | ${(tr.length / use.length).toFixed(1)} | ${extra} | ${pct(s.win)} | ${money(s.per)} | ${two(tr, (q) => money(mean(q.map((t) => t.v))))} | ${money(mean(tr.filter((t) => t.dir > 0).map((t) => t.v)))} | ${money(mean(tr.filter((t) => t.dir < 0).map((t) => t.v)))} | ${money(s.perDay)} | ${money(s.dd)} | ${money(s.worst)} |`; };
    rows.push(line('hold to the close', hold, '—'), line('tent on the next blue stop, always', cov, `${pct(nCov / hold.length)} covered, median ${med(mins)} min later, median lock ${med(locks).toFixed(2)} W`), line('tent on the next blue stop, only if it locks 0 or more', covLock, `${pct(nLock / hold.length)} covered`));
  }
  L.push('## 7. Covering on the blue stop (as seen)', '', 'Entries: green / red run of 2+ stopped, 2 rows waited. The cover is the tent (the opposite spread on the open\'s short strike; nothing is closed), bought when the next blue run of 2+ has stopped for 2 rows. "lock" = width - open cost - cover cost.', '',
    '| open | rule | trades / day | covered | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | $ / day | max drawdown | worst day |', '|---|---|---|---|---|---|---|---|---|---|---|---|', ...rows, '');
  // re-open / stack: a new at-the-money spread in the direction of the last bias at each later blue stop
  const stk = []; for (const [d, list] of bluesBy) { const bs = bias.filter((q) => q.d === d); for (const bl of list) { let lb = null, k = 0; for (const q of bs) if (q.T < bl.T && (!lb || q.T > lb.T)) lb = q; if (!lb) continue; for (const q of list) if (q.T > lb.T && q.T <= bl.T) k++;
    const P = c1[bl.T].close, sg = sigAt(bl); if (!(sg > 0)) continue; const t = tradeOf(lb.dir, P, 0, bl.W, P, bl.day.settle, sg); stk.push({ d, v: t.pnl * DOLLARS, dir: lb.dir, k, price: t.price }); } }
  L.push('### Opening again in the direction of the last bias at each blue stop (at the money, held to the close)', '', 'k = which blue stop this is since the last green / red run stopped. k = 1 is "add at the first blue stop instead of covering"; k = 2 and later is "re-open (or stack) at the next ones".', '',
    '| blue stop since the bias | trades / day | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | max drawdown |', '|---|---|---|---|---|---|---|---|');
  for (const [lab, f] of [['1st', (t) => t.k === 1], ['2nd', (t) => t.k === 2], ['3rd or later', (t) => t.k >= 3], ['all', () => true]]) { const tr = stk.filter(f), s = book(tr);
    L.push(`| ${lab} | ${(tr.length / use.length).toFixed(1)} | ${pct(s.win)} | ${money(s.per)} | ${two(tr, (q) => money(mean(q.map((t) => t.v))))} | ${money(mean(tr.filter((t) => t.dir > 0).map((t) => t.v)))} | ${money(mean(tr.filter((t) => t.dir < 0).map((t) => t.v)))} | ${money(s.dd)} |`); }
  L.push('');
}

fs.writeFileSync(OUT, L.join('\n') + '\n');
console.log('wrote', OUT, '| events', EV.length);
