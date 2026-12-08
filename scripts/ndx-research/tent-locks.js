#!/usr/bin/env node
'use strict';
// TAKE PROFIT AS A TENT (2026-12-08): never close a position — lock it with an opposite spread instead.
//
//   node scripts/ndx-research/tent-locks.js [--w 20] [--sigma 1]
//
// User (2026-12-08): no position is closed (a same-day close can trip day-trade limits on the funds; an opposite
// spread is an opening trade). So "take profit once the spread is worth 0.90 W" becomes the engine's own cover: an
// opposite spread at the open's short strike (the tent), resting from the fill at the price that locks a chosen
// profit. This script measures that rule on the positions of v30 / v31 / v32 (the engine's state-rule entries on the
// research data, as flip-covers.js builds them).
//
// One position, in widths: cost f (0.47-0.53), centre E, direction d. The cover is the opposite spread on the strikes
// one width further along d, shifted `gap` widths beyond (gap 0 = the tent: it shares the open's short strike).
//   debit of the cover at price P  = 1 - v(P), v = the worth of a SAME-direction spread on the cover's strikes (parity)
//   resting limit                  = 1 - f - lock        (the engine's target: W - openCost - minLock)
//   it fills on the first 5m close with  debit <= limit - through   <=>   v(P) >= f + lock + through
//   booked AT the limit, the pair pays  payoff(open) - payoff(same-direction spread on the cover's strikes) + lock
//       = lock in both tails, lock + 1 W at the shared strike
// A cover that never fills leaves the position held to the close. Prices are the VXN-based stand-in (pricing.js), the
// same one flip-covers.js uses, so the size of any gain carries the same caveat as its take-profit rows.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const SR = require(path.join(ROOT, 'server', 'src', 'candle-spread', 'signals', 'state-rule'));
const PR = require('./pricing');
const { pay } = require('./sim');
const FC = require('./flip-covers');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const WPTS = +arg('w', 20), SIGM = +arg('sigma', 1), WF = WPTS / 26000, DOLLARS = WPTS * 100;
const LAST_FILL = 955;                       // the engine's action window ends 15:55
const THROUGH = 0.05 / WPTS;                 // a resting cover needs the market one tick through its price

// ---------- pure pieces (unit-tested) ----------
// centre of the cover's strikes: one width along d from the open's centre, plus the gap
const coverCentre = (p, gap) => p.E + p.d * (1 + (gap || 0)) * p.W;
// worth (fraction of W) of the same-direction spread on the cover's strikes at price P; the cover's debit is 1 - this
const sameDirWorth = (p, gap, P, t, sigMult = 1) => PR.vertical(p.d, coverCentre(p, gap), p.W, P, PR.sigmaPts(P, p.date, t) * sigMult) / p.W;
// first 5m bar at which a cover resting to lock `lock` fills: { t, P } or null. bars: [{ m, c, h?, l? }], m = bar start
// minute. Default: judged on the bar's CLOSE. touch = true: on the bar's most favourable price (high for a bull, low for
// a bear) — the backtest engine's rule for a resting cover ("it fills if the underlying traded through the level").
function lockFill(p, bars, lock, gap, { through = THROUGH, sigMult = 1, last = LAST_FILL, touch = false } = {}) {
  const need = p.f + lock + through;
  for (const b of bars) {
    if (b.m < p.m) continue; const t = b.m + 5; if (t > last) break;
    const P = !touch ? b.c : p.d > 0 ? (b.h != null ? b.h : b.c) : (b.l != null ? b.l : b.c);
    if (sameDirWorth(p, gap, P, t, sigMult) >= need) return { t, P };
  }
  return null;
}
const holdW = (p) => pay(p.d, p.E, p.W, p.S) / p.W - p.f;
// result of the covered pair in widths, booked at the resting limit
const lockedW = (p, lock, gap) => pay(p.d, p.E, p.W, p.S) / p.W - pay(p.d, coverCentre(p, gap), p.W, p.S) / p.W + lock;
const lockResult = (p, fill, lock, gap) => (fill ? lockedW(p, lock, gap) : holdW(p));
module.exports = { coverCentre, sameDirWorth, lockFill, lockedW, lockResult, holdW, THROUGH, LAST_FILL };
if (require.main !== module) return;

// ---------- positions (the engine's rules on the research data) ----------
const { loadNDX } = require('./load');
const DT = require('./daytype-features');
const { stats } = require('./marker-book');
const KINDS = [['v30 (persistence, 3 markers)', 'persist3'], ['v31 (plain, 7 markers)', 'plain7'], ['v32 (themes, 7 markers)', 'themes7']];
const days = loadNDX(); DT.annotate5m(days);
const sessions = days.map((d) => ({ date: d.d, open: d.open, high: Math.max(...d.bars.map((b) => b.h)), low: Math.min(...d.bars.map((b) => b.l)), close: d.settle }));
const POS = { persist3: [], plain7: [], themes7: [] }, dates = [];
for (let i = 21; i < days.length; i++) {
  const day = days[i]; if (!day.full || !day.bb) continue;
  const daily = SR.dailyFor(sessions.slice(0, i), day.d); if (!daily) continue;
  dates.push(day.d);
  for (const m of SR.MARKERS) {
    const cur = day.bars.find((b) => b.m === m - 5); if (!cur) continue;
    const state = { daily, bars: day.bars.filter((b) => b.m < m).map((b) => ({ m: b.m, open: b.o, high: b.h, low: b.l, close: b.c })), markMin: m };
    for (const [, kind] of KINDS) {
      const side = SR.SIGNALS[kind]({ '5m': { ema: cur.ema9 } }, null, { state }).openSide; if (!side) continue;
      const d = side === 'bull' ? 1 : -1, E = cur.c;
      POS[kind].push({ day, date: day.d, year: +day.d.slice(0, 4), m, d, E, W: E * WF, f: FC.fOpen(d, m), S: day.settle });
    }
  }
}

// ---------- report ----------
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const money = (x) => (x == null || Number.isNaN(x) ? '—' : (x < 0 ? '-$' : '$') + Math.abs(Math.round(x)).toLocaleString('en-US'));
const pct = (x) => (x == null || Number.isNaN(x) ? '—' : (100 * x).toFixed(1));
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const OUT = path.join(ROOT, 'data', 'analysis', 'ndx-research', `tent-locks-ndx${WPTS === 20 ? '' : `-w${WPTS}`}${SIGM === 1 ? '' : `-sigma${SIGM}`}.md`);
const LOCKS = [0.05, 0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40];
const GAPS = [[0, 'tent (shares the short strike)'], [10 / WPTS, 'one strike beyond the tent']];
const L = [];
L.push(`# Take profit as a tent (${WPTS}-wide, NDX${SIGM === 1 ? '' : `, sigma x${SIGM}`})`, '', `Generated ${new Date().toISOString().slice(0, 10)}. ${dates.length} days (${dates[0]} .. ${dates[dates.length - 1]}). Entries are the engine's v30 / v31 / v32 rules on the research data. No position is ever closed: the open is locked with an opposite spread resting at the price that locks the stated share of the width, and the pair is held to the close. $ per one spread (1 W = ${money(DOLLARS)}); pairs "a / b" are 2016-22 / 2023-26.`, '');
const book = (kind, f) => POS[kind].map((p) => ({ d: p.date, year: p.year, v: f(p) * DOLLARS }));
const fills = new Map();   // kind|lock|gap -> [fill or null per position]
const fillsOf = (kind, lock, gap) => { const k = `${kind}|${lock}|${gap}`; if (!fills.has(k)) fills.set(k, POS[kind].map((p) => lockFill(p, p.day.bars, lock, gap, { sigMult: SIGM }))); return fills.get(k); };
for (const [name, kind] of KINDS) {
  L.push(`## ${name} — ${POS[kind].length} positions`, '');
  L.push('| rule | covered | median cover time | open worth when covered (median) | win % | $ / trade | $ / trade 2016-22 / 2023-26 | max drawdown | worst day | traded days positive | years positive | covered: $ / trade | never covered: $ / trade |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  const h = stats(book(kind, holdW), dates);
  L.push(`| hold to the close (v30-v32 as built) | — | — | — | ${pct(h.win)} | ${money(h.per)} | ${money(h.tr)} / ${money(h.te)} | ${money(h.dd)} | ${money(h.worst)} | ${pct(h.dayPos)} | ${h.yp} / ${h.yn} | — | ${money(h.per)} |`);
  for (const [gap, gname] of GAPS) for (const lock of LOCKS) {
    const fl = fillsOf(kind, lock, gap), ps = POS[kind];
    const s = stats(ps.map((p, i) => ({ d: p.date, year: p.year, v: lockResult(p, fl[i], lock, gap) * DOLLARS })), dates);
    const cov = ps.map((p, i) => (fl[i] ? { p, f: fl[i] } : null)).filter(Boolean), unc = ps.filter((p, i) => !fl[i]);
    L.push(`| ${gname}, lock ${lock.toFixed(2)} W | ${pct(cov.length / ps.length)}% | ${cov.length ? hhmm(med(cov.map((x) => x.f.t))) : '—'} | ${cov.length ? med(cov.map((x) => PR.vertical(x.p.d, x.p.E, x.p.W, x.f.P, PR.sigmaPts(x.f.P, x.p.date, x.f.t) * SIGM) / x.p.W)).toFixed(2) : '—'} | ${pct(s.win)} | ${money(s.per)} | ${money(s.tr)} / ${money(s.te)} | ${money(s.dd)} | ${money(s.worst)} | ${pct(s.dayPos)} | ${s.yp} / ${s.yn} | ${money(mean(cov.map((x) => lockedW(x.p, lock, gap))) * DOLLARS)} | ${money(mean(unc.map(holdW)) * DOLLARS)} |`);
  }
  L.push('');
}
// the fill rule: a 5m close (above) against an intrabar touch (the backtest engine's rule for a resting cover)
L.push('## Fill rule: on the 5m close, or on a touch inside the bar', '', 'The tables above fill the tent only when a 5-minute CLOSE clears its price. A resting order can also fill on a touch inside the bar, which is how the backtest engine fills covers. Tent (shares the short strike).', '');
L.push('| strategy | lock | fill rule | covered | win % | $ / trade | $ / trade 2016-22 / 2023-26 | max drawdown | years positive |', '|---|---|---|---|---|---|---|---|---|');
for (const [name, kind] of KINDS) for (const lock of [0.30, 0.40]) for (const touch of [false, true]) {
  const ps = POS[kind], fl = touch ? ps.map((p) => lockFill(p, p.day.bars.map((b) => ({ m: b.m, c: b.c, h: b.h, l: b.l })), lock, 0, { sigMult: SIGM, touch: true })) : fillsOf(kind, lock, 0);
  const s = stats(ps.map((p, i) => ({ d: p.date, year: p.year, v: lockResult(p, fl[i], lock, 0) * DOLLARS })), dates);
  L.push(`| ${name} | ${lock.toFixed(2)} W | ${touch ? 'touch inside the bar' : '5m close'} | ${pct(fl.filter(Boolean).length / ps.length)}% | ${pct(s.win)} | ${money(s.per)} | ${money(s.tr)} / ${money(s.te)} | ${money(s.dd)} | ${s.yp} / ${s.yn} |`);
}
L.push('');
// what the covered positions would have done if simply held (the cost or gain of the tent on exactly those trades)
L.push('## What the tent changes on the positions it covers', '', 'Covered positions only (tent, shares the short strike). "held instead" = the same positions with no cover. The difference is what the tent gave or cost; the pair can also finish at its peak (the close lands near the shared strike).', '');
L.push('| strategy | lock | covered positions | tent pair: $ / trade | held instead: $ / trade | tent minus hold (2016-22 / 2023-26) | pair finished above its lock | open finished worthless (the tent saved it) |', '|---|---|---|---|---|---|---|---|');
for (const [name, kind] of KINDS) for (const lock of [0.20, 0.30, 0.35]) {
  const fl = fillsOf(kind, lock, 0), cov = POS[kind].filter((p, i) => fl[i]);
  const diff = (o) => money(mean(o.map((p) => lockedW(p, lock, 0) - holdW(p))) * DOLLARS);
  L.push(`| ${name} | ${lock.toFixed(2)} W | ${cov.length} | ${money(mean(cov.map((p) => lockedW(p, lock, 0))) * DOLLARS)} | ${money(mean(cov.map(holdW)) * DOLLARS)} | ${diff(cov.filter((p) => p.date < '2023-01-01'))} / ${diff(cov.filter((p) => p.date >= '2023-01-01'))} | ${pct(mean(cov.map((p) => +(lockedW(p, lock, 0) > lock + 1e-9))))}% | ${pct(mean(cov.map((p) => +(pay(p.d, p.E, p.W, p.S) < 1e-9))))}% |`);
}
L.push('');
fs.writeFileSync(OUT, L.join('\n') + '\n');
console.log('wrote', OUT);
