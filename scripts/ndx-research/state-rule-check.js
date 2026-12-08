#!/usr/bin/env node
'use strict';
// Does the ENGINE's state-rule signal (server/src/candle-spread/signals/state-rule.js) make the same decisions as the
// research book (marker-book.js) on the research days? Feeds the module the same NDX regular-session data the research
// used — 20 prior sessions for the daily stats, today's 5m candles, the research's own 5m 9-EMA — and compares, marker
// by marker, with the research's state rule, its persistence filter and its four themes.
// The only intended difference: the bear theme's "far below yesterday's close" leg is measured in average daily ranges
// here and in VXN sigmas in the research.   node scripts/ndx-research/state-rule-check.js
const path = require('path');
const SR = require(path.join(__dirname, '..', '..', 'server', 'src', 'candle-spread', 'signals', 'state-rule'));
const { loadNDX } = require('./load');
const MS = require('./marker-slices');
const DT = require('./daytype-features');

const days = loadNDX(); DT.annotate5m(days);
const idx = new Map(days.map((d, i) => [d.d, i]));
const sessions = days.map((d) => ({ date: d.d, open: d.open, high: Math.max(...d.bars.map((b) => b.h)), low: Math.min(...d.bars.map((b) => b.l)), close: d.settle }));
const fx = MS.buildRecords('2023-01-01', 20);
const ID = { 585: '09:46', 600: '10:01', 630: '10:31', 660: '11:00', 690: '11:30', 720: '12:00', 780: '13:00' };
const recBy = Object.fromEntries(Object.values(ID).map((id) => [id, new Map(fx.REC[id].map((x) => [x.r.d, x]))]));
const decState = (x) => (x.state === 'above midline, green so far' ? 1 : x.state === 'below midline, red so far' ? -1 : 0);
const B = (x, k, v) => x.B[k] === v, Q = (x, k, n) => typeof x.B[k] === 'string' && x.B[k].startsWith(`Q${n}(`);
const resThemes = (x, m, vxnLeg) => { const d = decState(x); const bull = (d === 1 && /^dn/.test(x.B.streak || '')) || (m >= 630 && x.B.firstHour === 'green_above' && (B(x, 'ema9', 'below') || B(x, 'twap', 'below') || B(x, 'color', 'red'))) || (m >= 630 && d === 1 && B(x, 'gap', 'bigUp'));
  const far = vxnLeg ? Q(x, 'fromPrev', 1) : ((x.E - x.r.prevClose) / x.r.prevClose) / x.r.adr <= -SR.FAR_BELOW;
  const bear = d === -1 && (B(x, 'gapState', 'down-held') || far || B(x, 'zNow', '0-.25') || B(x, 'zNow', '<0')); return bull && bear ? 0 : bull ? 1 : bear ? -1 : 0; };
const sideNum = (s) => (s === 'bull' ? 1 : s === 'bear' ? -1 : 0);
const tally = {}; const bump = (k, same) => { const t = tally[k] || (tally[k] = { n: 0, same: 0, trades: 0 }); t.n++; if (same) t.same++; };
const pnl = { persist3: [], plain7: [], themes7: [] };
for (const r of fx.rows) {
  const i = idx.get(r.d), day = days[i];
  const daily = SR.dailyFor(sessions.slice(0, i), r.d);
  for (const m of SR.MARKERS) {
    const x = recBy[ID[m]].get(r.d); if (!x) continue;
    const bars = day.bars.filter((b) => b.m < m).map((b) => ({ m: b.m, open: b.o, high: b.h, low: b.l, close: b.c }));
    const ema = day.bars.find((b) => b.m === m - 5).ema9;
    const ctx = { state: { daily, bars, markMin: m } }, A = { '5m': { ema } };
    const got = Object.fromEntries(SR.KINDS.map((k) => [k, sideNum(SR.SIGNALS[k](A, null, ctx).openSide)]));
    const d = decState(x);
    bump('plain7 vs research state rule', got.plain7 === d);
    if (SR.PERSIST_AFTER[m] != null) { const p = recBy[ID[SR.PERSIST_AFTER[m]]].get(r.d), want = d && p && decState(p) === d ? d : 0; bump('persist3 vs research held>=1', got.persist3 === want); }
    else bump('persist3 silent off its markers', got.persist3 === 0);
    bump('themes7 vs research themes (same range-based leg)', got.themes7 === resThemes(x, m, false));
    bump('themes7 vs research themes (VXN leg, as published)', got.themes7 === resThemes(x, m, true));
    for (const k of SR.KINDS) if (got[k]) pnl[k].push({ d: r.d, v: got[k] * x.bull * 2000 });
  }
}
console.log(`state-rule module vs research, ${fx.rows.length} days x ${SR.MARKERS.length} markers`);
for (const [k, t] of Object.entries(tally)) console.log(`  ${k.padEnd(52)} ${t.same} / ${t.n} agree (${(100 * t.same / t.n).toFixed(2)}%)`);
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
console.log('module decisions priced as in the research (20-wide, $ per trade):');
for (const k of SR.KINDS) { const t = pnl[k]; console.log(`  ${k.padEnd(9)} trades ${t.length}  win ${(100 * mean(t.map((x) => +(x.v > 0)))).toFixed(1)}%  $/trade ${Math.round(mean(t.map((x) => x.v)))}  2016-22 ${Math.round(mean(t.filter((x) => x.d < '2023-01-01').map((x) => x.v)))}  2023-26 ${Math.round(mean(t.filter((x) => x.d >= '2023-01-01').map((x) => x.v)))}`); }
