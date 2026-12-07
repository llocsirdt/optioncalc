#!/usr/bin/env node
'use strict';
// Day-type REGIME MAP (2026-12-06): the transparent version of what the combination search and the walk-forward
// scores found. Two facts known at every checkpoint sort the days:
//   SIDE   is the price above or below the daily Bollinger midline (20-day average of closes, as of the prior close)?
//   COLOUR is the day green or red so far (price vs the open)?
// No fitting: the rule is fixed, so every year is out of sample for it. Train/test columns use the 2023-01-01 split
// only to show stability.
//
//   node scripts/ndx-research/daytype-regime.js [--signal ndx|nq] [--w 20]
//
// --signal nq: SIDE and COLOUR come from /NQ regular-session bars and NQ's own daily midline; prices and outcomes
// stay NDX. Reported next to the NDX-signal result on the same days.
// $ = one centred debit spread held to the close at real-chain side prices (bull 0.53 W / bear 0.47 W before noon,
// 0.515 / 0.485 from noon), per spread at today's index level. The bear spread's result is exactly minus the bull's.
const fs = require('fs'), path = require('path');
const { loadNDX, loadNQ } = require('./load');
const F = require('./features');
const DT = require('./daytype-features');
const { pay } = require('./sim');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const SIGNAL = arg('signal', 'ndx'), WPTS = +arg('w', 20), WF = WPTS / 26000, DOLLARS = WPTS * 100, SPLIT = '2023-01-01';
const OUT = path.join(__dirname, '..', '..', 'data', 'analysis', 'ndx-research', `daytype-regime-${SIGNAL}${WPTS === 20 ? '' : `-w${WPTS}`}.md`);
const ndx = loadNDX();
const base = DT.buildRows(ndx); const cuts = DT.applyQuantiles(base, (r) => r.d < SPLIT);
const tbl = F.buildTables(base.filter((r) => r.d < SPLIT).map((r) => r.f0), ndx);
const addRung = (rows, sig) => { const by = new Map(sig.map((d) => [d.d, d])); for (const r of rows) for (const cp of DT.CPS) if (cp.m >= 690 && r.cp[cp.id]) { const g = F.rung(by.get(r.d), r.f0, tbl, cp.m - 5); r.cp[cp.id].ft.rung = g ? `${r.f0.lean > 0 ? 'G' : 'R'}:${g}` : null; } };
addRung(base, ndx);
let rows = base, ndxBy = null;
if (SIGNAL === 'nq') { const nq = loadNQ(); rows = DT.buildRows(nq, ndx); DT.applyQuantiles(rows, () => false, cuts); addRung(rows, nq); ndxBy = new Map(base.map((r) => [r.d, r])); }

const money = (x) => (x == null || Number.isNaN(x) ? '—' : (x < 0 ? '-$' : '$') + Math.abs(Math.round(x)).toLocaleString('en-US'));
const pct = (x) => (x == null || Number.isNaN(x) ? '—' : (100 * x).toFixed(1));
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const T = [];   // one record per day x checkpoint
for (const r of rows) for (const cp of DT.CPS) {
  const c = r.cp[cp.id]; if (!c) continue;
  const W = c.P * WF, f = cp.m < 720 ? 0.53 : 0.515, bull = (pay(1, c.P, W, r.settle) - f * W) / W * DOLLARS;
  const side = cp.m === 570 ? (r.st.openZ == null ? null : (['.5-.75', '.75-1', '>1'].includes(r.st.openZ) ? 'above' : 'below')) : c.ft.vsMid;
  const colour = cp.m === 570 ? null : c.ft.color;
  T.push({ r, id: cp.id, m: cp.m, c, bull, up: c.tg.up, side, colour, hcell: cp.m >= 630 ? c.ft.hcell : null, train: r.d < SPLIT });
}
const YEARS = [...new Set(rows.map((r) => r.year))].sort();
const CORE = ['10:31', '11:00', '11:30', '12:00', '13:00'];
const L = [];
L.push(`# Day-type regime map — ${SIGNAL.toUpperCase()} signals, NDX prices and outcomes (${WPTS}-wide)`, '', `Generated ${new Date().toISOString().slice(0, 10)}. ${rows.length} days (${rows[0].d} .. ${rows[rows.length - 1].d}). "up" = the day closes above the checkpoint price. Break-even for a bull spread is ~53% up before noon and ~51.5% after; below that the bear spread is the paying side. Train = before ${SPLIT}, test = after (the rule is fixed; the split only shows stability).`, '');

// ---- 1. the map ----
L.push('## 1. The map: side of the daily midline x colour so far, at every checkpoint', '', '| checkpoint | state | days | up % train | up % test | bull $ / trade train | bull $ / trade test | paying side |', '|---|---|---|---|---|---|---|---|');
for (const cp of DT.CPS) {
  const all = T.filter((x) => x.id === cp.id);
  const groups = cp.m === 570 ? [['open above midline', (x) => x.side === 'above'], ['open below midline', (x) => x.side === 'below']]
    : [['above midline, green', (x) => x.side === 'above' && x.colour === 'green'], ['above midline, red', (x) => x.side === 'above' && x.colour === 'red'], ['below midline, green', (x) => x.side === 'below' && x.colour === 'green'], ['below midline, red', (x) => x.side === 'below' && x.colour === 'red']];
  for (const [name, f] of [['ALL', () => true], ...groups]) { const o = all.filter(f), a = o.filter((x) => x.train), b = o.filter((x) => !x.train); const ba = mean(a.map((x) => x.bull)), bb = mean(b.map((x) => x.bull));
    const hs = [ba, bb].filter((v) => !Number.isNaN(v));   // a series with no training years (/NQ) is judged on the half it has
    const side = hs.every((v) => v > 25) ? 'BULL' : hs.every((v) => v < -25) ? 'BEAR' : 'neither (unstable or flat)';
    L.push(`| ${cp.id} | ${name} | ${o.length} | ${pct(mean(a.map((x) => +x.up)))} | ${pct(mean(b.map((x) => +x.up)))} | ${money(ba)} | ${money(bb)} | ${name === 'ALL' ? '' : side} |`); }
}
L.push('');

// ---- 2. by year ----
const yearRow = (name, f) => { const o = T.filter(f); return `| ${name} | ${o.length} | ${pct(mean(o.map((x) => +x.up)))} | ${money(mean(o.map((x) => x.bull)))} | ${YEARS.map((Y) => { const y = o.filter((x) => x.r.year === Y); return y.length >= 20 ? `${money(mean(y.map((x) => x.bull)))} (${y.length})` : `— (${y.length})`; }).join(' | ')} |`; };
const inCore = (x) => CORE.includes(x.id);
L.push(`## 2. By year, checkpoints ${CORE.join(', ')} pooled — bull $ / trade (entries)`, '', 'A negative number is what the bear spread earned.', '', `| state | entries | up % | bull $ / trade | ${YEARS.join(' | ')} |`, `|---|---|---|---|${YEARS.map(() => '---').join('|')}|`,
  yearRow('ALL', inCore),
  yearRow('above midline, green so far', (x) => inCore(x) && x.side === 'above' && x.colour === 'green'),
  yearRow('above midline, red so far', (x) => inCore(x) && x.side === 'above' && x.colour === 'red'),
  yearRow('below midline, green so far', (x) => inCore(x) && x.side === 'below' && x.colour === 'green'),
  yearRow('below midline, red so far', (x) => inCore(x) && x.side === 'below' && x.colour === 'red'),
  yearRow('first hour green & closed above midline (10:30 read)', (x) => inCore(x) && x.hcell === 'green_above'),
  yearRow('first hour red & closed above midline', (x) => inCore(x) && x.hcell === 'red_above'),
  yearRow('first hour green & closed below midline', (x) => inCore(x) && x.hcell === 'green_below'),
  yearRow('first hour red & closed below midline', (x) => inCore(x) && x.hcell === 'red_below'),
  yearRow('first hour green_above AND still above midline + green now', (x) => inCore(x) && x.hcell === 'green_above' && x.side === 'above' && x.colour === 'green'),
  yearRow('first hour red_below AND still below midline + red now', (x) => inCore(x) && x.hcell === 'red_below' && x.side === 'below' && x.colour === 'red'), '');

// ---- 3. refinements inside the two core regimes ----
function refine(title, inRegime, dir) {
  L.push(`## ${title}`, '', `Every other condition, inside this regime only (checkpoints ${CORE.join(', ')} pooled; n = entries). Shown: conditions with at least 150 training and 100 test entries whose ${dir > 0 ? 'up' : 'down'} rate differs from the regime's own rate by 4+ points in BOTH halves, same direction. ${dir > 0 ? 'Bull' : 'Bear'} $ / trade alongside.`, '');
  const reg = T.filter((x) => inCore(x) && inRegime(x)), a0 = reg.filter((x) => x.train), b0 = reg.filter((x) => !x.train);
  const rate = (o) => mean(o.map((x) => +(dir > 0 ? x.up : !x.up))), pnl = (o) => mean(o.map((x) => dir * x.bull));
  L.push(`Regime itself: ${reg.length} entries; ${dir > 0 ? 'up' : 'down'} ${pct(rate(a0))}% train / ${pct(rate(b0))}% test; ${dir > 0 ? 'bull' : 'bear'} ${money(pnl(a0))} / ${money(pnl(b0))} per trade.`, '');
  const by = new Map();
  for (const x of reg) { const add = (k) => { if (!by.has(k)) by.set(k, []); by.get(k).push(x); }; for (const [f, v] of Object.entries(x.r.st)) if (v != null) add(`${f}=${v}`); for (const [f, v] of Object.entries(x.c.ft)) if (v != null && !['vsMid', 'color', 'hcell', 'cell'].includes(f)) add(`${f}=${v}`); }
  const out = [];
  for (const [k, o] of by) { const a = o.filter((x) => x.train), b = o.filter((x) => !x.train); if (a.length < 150 || b.length < 100) continue; const la = rate(a) - rate(a0), lb = rate(b) - rate(b0); if (Math.sign(la) !== Math.sign(lb) || Math.min(Math.abs(la), Math.abs(lb)) < 0.04) continue; out.push({ k, a, b, la, lb, days: new Set(o.map((x) => x.r.d)).size }); }
  out.sort((p, q) => Math.min(q.la, q.lb) - Math.min(p.la, p.lb));
  L.push(`| condition | entries train | test | days | ${dir > 0 ? 'up' : 'down'} % train | test | ${dir > 0 ? 'bull' : 'bear'} $ / trade train | test |`, '|---|---|---|---|---|---|---|---|');
  for (const o of out) L.push(`| ${o.k} | ${o.a.length} | ${o.b.length} | ${o.days} | ${pct(rate(o.a))} | ${pct(rate(o.b))} | ${money(pnl(o.a))} | ${money(pnl(o.b))} |`);
  if (!out.length) L.push('| none | | | | | | | |');
  L.push('');
}
refine('3a. What strengthens or weakens the BULL regime (above the midline and green so far)', (x) => x.side === 'above' && x.colour === 'green', 1);
refine('3b. What strengthens or weakens the BEAR regime (below the midline and red so far)', (x) => x.side === 'below' && x.colour === 'red', -1);

// ---- 4. books ----
const RULE = { bull: (x) => x.side === 'above' && x.colour === 'green', bear: (x) => x.side === 'below' && x.colour === 'red' };
function book(name, set, pick) {
  const byD = new Map(); let n = 0, w = 0;
  for (const x of T) { if (!set.includes(x.id)) continue; const v = pick(x); if (v == null) continue; n++; if (v > 0) w++; byD.set(x.r.d, (byD.get(x.r.d) || 0) + v); }
  const all = rows.map((r) => r.d); let eq = 0, pk = 0, dd = 0; const yr = {}; for (const d of all) { const v = byD.get(d) || 0; eq += v; pk = Math.max(pk, eq); dd = Math.min(dd, eq - pk); yr[d.slice(0, 4)] = (yr[d.slice(0, 4)] || 0) + v; }
  const dv = [...byD.values()];
  return `| ${name} | ${n} | ${pct(w / Math.max(1, n))} | ${money(eq / Math.max(1, n))} | ${money(eq / all.length)} | ${money(eq)} | ${money(dd)} | ${money(Math.min(0, ...dv))} | ${pct(dv.filter((v) => v > 0).length / Math.max(1, dv.length))} of ${dv.length} | ${YEARS.filter((Y) => yr[Y] > 0).length} / ${YEARS.length} | ${YEARS.map((Y) => money(yr[Y])).join(' | ')} |`;
}
for (const set of [CORE, ['09:46', '10:01', '10:31', '11:30'], ['10:31', '11:30', '13:00'], ['11:30', '12:00', '13:00']]) {
  L.push(`## 4. Books — entries at ${set.join(', ')}`, '', `| book | trades | win % | $ / trade | $ / day | total | max drawdown | worst day | traded days positive | years positive | ${YEARS.join(' | ')} |`, `|---|---|---|---|---|---|---|---|---|---|${YEARS.map(() => '---').join('|')}|`,
    book('always bull', set, (x) => x.bull),
    book('bull only in the bull regime', set, (x) => (RULE.bull(x) ? x.bull : null)),
    book('bear only in the bear regime', set, (x) => (RULE.bear(x) ? -x.bull : null)),
    book('REGIME: bull in bull regime, bear in bear regime, nothing otherwise', set, (x) => (RULE.bull(x) ? x.bull : RULE.bear(x) ? -x.bull : null)),
    book('bull everywhere except the bear regime (stand aside)', set, (x) => (RULE.bear(x) ? null : x.bull)),
    book('bull everywhere, bear in the bear regime', set, (x) => (RULE.bear(x) ? -x.bull : x.bull)),
    book('REGIME on the 10:30 read (hour cell green_above / red_below)', set, (x) => (x.hcell === 'green_above' ? x.bull : x.hcell === 'red_below' ? -x.bull : null)),
    book('REGIME, but no bear after 3+ down closes in a row (section 3b)', set, (x) => (RULE.bull(x) ? x.bull : RULE.bear(x) && x.r.st.streak !== 'dn3+' ? -x.bull : null)),
    book('bull regime only on days after a down close (section 3a)', set, (x) => (RULE.bull(x) && ['down', 'bigDown'].includes(x.r.st.pMove) ? x.bull : null)), '');
}
if (SIGNAL === 'nq') {
  L.push('## 5. /NQ-read regime vs NDX-read regime on the same days', '');
  let agree = 0, n = 0; const diff = [];
  for (const x of T) { if (!inCore(x)) continue; const nr = ndxBy.get(x.r.d); if (!nr || !nr.cp[x.id]) continue; const ns = nr.cp[x.id].ft.vsMid, nc = nr.cp[x.id].ft.color; n++; const same = ns === x.side && nc === x.colour; if (same) agree++; else diff.push(x);
    x.ndxState = { side: ns, colour: nc }; }
  L.push(`Same state on ${pct(agree / n)}% of ${n} entries (${CORE.join(', ')}).`, '', '| read | regime | entries | up % | bull $ / trade |', '|---|---|---|---|---|');
  const both = T.filter((x) => x.ndxState);
  for (const [nm, f] of [['bull regime', (s, c) => s === 'above' && c === 'green'], ['bear regime', (s, c) => s === 'below' && c === 'red']]) {
    const a = both.filter((x) => f(x.side, x.colour)), b = both.filter((x) => f(x.ndxState.side, x.ndxState.colour));
    L.push(`| /NQ | ${nm} | ${a.length} | ${pct(mean(a.map((x) => +x.up)))} | ${money(mean(a.map((x) => x.bull)))} |`, `| NDX | ${nm} | ${b.length} | ${pct(mean(b.map((x) => +x.up)))} | ${money(mean(b.map((x) => x.bull)))} |`);
  }
  L.push('');
}
fs.writeFileSync(OUT, L.join('\n'));
console.log(L.join('\n'));
