#!/usr/bin/env node
'use strict';
// COVERS ON STATE FLIPS (2026-12-08): what to do with an open position when the state that opened it goes away.
//
//   node scripts/ndx-research/flip-covers.js [--w 20] [--sigma 1] [--slip 0]
//
// Entries are the ENGINE's three state-rule strategies (server/src/candle-spread/signals/state-rule.js), fed the
// research's NDX regular-session data: v30 persist3, v31 plain7, v32 themes7. One debit spread centred on the marker
// price, real-chain side prices (bull 0.53 W / bear 0.47 W before noon, 0.515 / 0.485 from noon).
//
// A FLIP is read on 5-minute closes after the entry (until 15:30):
//   lost     the first close where the state is no longer the position's (above+green for a bull, below+red for a bear)
//   opp      the first close in the OPPOSITE state
//   opp3     the opposite state on three closes in a row (15 minutes)
//   mkLost / mkOpp   the same two, but looked at only every 30 minutes (10:00, 10:30, ... 15:30)
//   mkOpp2   the opposite state at two 30-minute looks in a row
// A state can only flip against a position after the price has moved against it (a bull entry is above the open and
// the midline; a flip means the price is now under one of them), so every flip finds the position losing.
//
// ACTIONS at the flip (P = price at the flip):
//   hold         nothing (the baseline)
//   exit         sell the spread at its mid — the same payoff as buying the opposite spread on the SAME strikes (a box)
//   fly          sell the next spread out (the credit cover that shares the short strike): turns the spread into a
//                butterfly, a small credit now, a capped win later
//   reverse      keep the spread and buy the opposite spread centred on P
//   exitReverse  exit, and buy the opposite spread centred on P
// "reverse" needs no option model (both legs are centred spreads at known prices). "exit" and "fly" value a spread that
// is no longer at the money: W x frac_side(z) from the real-chain price curve on the VXN-based sigma (pricing.js).
// --sigma scales that sigma and --slip takes a fraction of W off every exit / credit, to show how much rides on it.
// Section 6 checks the modelled exit values against REAL chain mids on the days we have chains.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const SR = require(path.join(ROOT, 'server', 'src', 'candle-spread', 'signals', 'state-rule'));
const { loadNDX } = require('./load');
const DT = require('./daytype-features');
const PR = require('./pricing');
const { pay } = require('./sim');
const { stats } = require('./marker-book');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const WPTS = +arg('w', 20), SIGM = +arg('sigma', 1), SLIP = +arg('slip', 0), WF = WPTS / 26000, DOLLARS = WPTS * 100;
const OUT = path.join(ROOT, 'data', 'analysis', 'ndx-research', `flip-covers-ndx${WPTS === 20 ? '' : `-w${WPTS}`}${SIGM === 1 ? '' : `-sigma${SIGM}`}${SLIP ? `-slip${SLIP}` : ''}.md`);
const LAST = 930;                                                  // no flip action after 15:30
const LOOKS = [600, 630, 660, 690, 720, 750, 780, 810, 840, 870, 900, 930];
const fOpen = (d, m) => (d > 0 ? (m < 720 ? 0.53 : 0.515) : (m < 720 ? 0.47 : 0.485));
const KINDS = [['v30 (persistence, 3 markers)', 'persist3'], ['v31 (plain, 7 markers)', 'plain7'], ['v32 (themes, 7 markers)', 'themes7']];
const DEFS = ['lost', 'opp', 'opp3', 'mkLost', 'mkOpp', 'mkOpp2'];
const DEF_LABEL = { lost: 'state lost (any 5m close)', opp: 'opposite state (any 5m close)', opp3: 'opposite state, 3 closes in a row', mkLost: 'state lost (30-min looks)', mkOpp: 'opposite state (30-min looks)', mkOpp2: 'opposite state, 2 looks in a row' };

// ---------- flips and actions (pure; unit-tested) ----------
function flipsOf(day, mid, m, d, E, W) {
  const out = {}; let run = 0, prevLook = false;
  for (const b of day.bars) {
    if (b.m < m) continue; const t = b.m + 5; if (t > LAST) break;
    const s = SR.stateDir(b.c, mid, day.open), hit = { t, P: b.c };
    // not flips — two price rules for contrast: a stop k widths against, and taking profit once the spread is nearly all in
    const adv = -d * (b.c - E) / W;
    if (adv >= 1 && !out.stop1) out.stop1 = hit;
    if (adv >= 2 && !out.stop2) out.stop2 = hit;
    if (!out.tp90 || !out.tp95) { const worth = PR.vertical(d, E, W, b.c, PR.sigmaPts(b.c, day.d, t) * SIGM) / W; if (worth >= 0.9 && !out.tp90) out.tp90 = hit; if (worth >= 0.95 && !out.tp95) out.tp95 = hit; }
    if (s !== d && !out.lost) out.lost = hit;
    if (s === -d) { run++; if (!out.opp) out.opp = hit; if (run >= 3 && !out.opp3) out.opp3 = hit; } else run = 0;
    if (LOOKS.includes(t) && t > m) {
      if (s !== d && !out.mkLost) out.mkLost = hit;
      if (s === -d) { if (!out.mkOpp) out.mkOpp = hit; if (prevLook && !out.mkOpp2) out.mkOpp2 = hit; }
      prevLook = s === -d;
    }
  }
  return out;
}
// actions: results in widths
const sigAt = (P, date, t) => PR.sigmaPts(P, date, t) * SIGM;
const holdW = (p) => pay(p.d, p.E, p.W, p.S) / p.W - p.f;
const valueAt = (p, fl) => PR.vertical(p.d, p.E, p.W, fl.P, sigAt(fl.P, p.date, fl.t)) / p.W;          // the spread's mid at the flip
const creditAt = (p, fl) => PR.vertical(p.d, p.E + p.d * p.W, p.W, fl.P, sigAt(fl.P, p.date, fl.t)) / p.W;   // the next spread out
const revW = (p, fl) => pay(-p.d, fl.P, p.W, p.S) / p.W - fOpen(-p.d, fl.t);                                // opposite spread centred on the flip price
const ACT = {
  hold: (p) => holdW(p),
  exit: (p, fl) => Math.max(0, valueAt(p, fl) - SLIP) - p.f,
  fly: (p, fl) => holdW(p) + Math.max(0, creditAt(p, fl) - SLIP) - pay(p.d, p.E + p.d * p.W, p.W, p.S) / p.W,
  reverse: (p, fl) => holdW(p) + revW(p, fl),
  exitReverse: (p, fl) => Math.max(0, valueAt(p, fl) - SLIP) - p.f + revW(p, fl),
};
const result = (p, act, def) => { const fl = def && p.flips[def]; return fl ? ACT[act](p, fl) : holdW(p); };
module.exports = { flipsOf, ACT, LOOKS, LAST, fOpen, valueAt, revW };
if (require.main !== module) return;

// ---------- positions ----------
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
      const d = side === 'bull' ? 1 : -1, E = cur.c, W = E * WF;
      POS[kind].push({ day, date: day.d, year: +day.d.slice(0, 4), m, d, E, W, f: fOpen(d, m), S: day.settle, flips: flipsOf(day, daily.mid, m, d, E, W) });
    }
  }
}

// ---------- report ----------
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const money = (x) => (x == null || Number.isNaN(x) ? '—' : (x < 0 ? '-$' : '$') + Math.abs(Math.round(x)).toLocaleString('en-US'));
const pct = (x) => (x == null || Number.isNaN(x) ? '—' : (100 * x).toFixed(1));
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const tr = (o) => o.filter((x) => x.date < '2023-01-01'), te = (o) => o.filter((x) => x.date >= '2023-01-01');
const L = [];
L.push(`# Covers on state flips (${WPTS}-wide, NDX${SIGM === 1 ? '' : `, sigma x${SIGM}`}${SLIP ? `, exit slip ${SLIP} W` : ''})`, '', `Generated ${new Date().toISOString().slice(0, 10)}. ${dates.length} days (${dates[0]} .. ${dates[dates.length - 1]}). Entries are the engine's v30 / v31 / v32 rules on the research data. Pairs "a / b" are 2016-22 / 2023-26. $ per one spread at today's index level (1 W = ${money(DOLLARS)}).`, '');

L.push('## 1. What a flip looks like', '', '"adverse move" = how far the price has gone against the position when the flip is read, in widths. "worth" = the spread\'s modelled mid at that moment as a fraction of its width (it cost 0.47-0.53).', '');
L.push('| strategy | flip | positions | flip happens | median minutes after entry | median clock time | median adverse move (W) | median worth at the flip | held to the close anyway: win % | $ / trade |', '|---|---|---|---|---|---|---|---|---|---|');
for (const [name, kind] of KINDS) for (const def of DEFS) {
  const all = POS[kind], fl = all.filter((p) => p.flips[def]);
  L.push(`| ${name} | ${DEF_LABEL[def]} | ${all.length} | ${pct(fl.length / all.length)}% | ${med(fl.map((p) => p.flips[def].t - p.m))} | ${hhmm(med(fl.map((p) => p.flips[def].t)))} | ${med(fl.map((p) => -p.d * (p.flips[def].P - p.E) / p.W)).toFixed(2)} | ${med(fl.map((p) => valueAt(p, p.flips[def]))).toFixed(2)} | ${pct(mean(fl.map((p) => +(holdW(p) > 0))))} | ${money(mean(fl.map(holdW)) * DOLLARS)} |`);
}
L.push('');
L.push('### 1b. Positions that never flip vs positions that do (held to the close)', '', '| strategy | flip | never flipped: positions | win % | $ / trade | flipped: positions | win % | $ / trade |', '|---|---|---|---|---|---|---|---|');
for (const [name, kind] of KINDS) for (const def of ['lost', 'opp']) { const a = POS[kind].filter((p) => !p.flips[def]), b = POS[kind].filter((p) => p.flips[def]);
  L.push(`| ${name} | ${DEF_LABEL[def]} | ${a.length} | ${pct(mean(a.map((p) => +(holdW(p) > 0))))} | ${money(mean(a.map(holdW)) * DOLLARS)} | ${b.length} | ${pct(mean(b.map((p) => +(holdW(p) > 0))))} | ${money(mean(b.map(holdW)) * DOLLARS)} |`); }
L.push('');

L.push('## 2. From the flip onward — does the move continue?', '', 'Flipped positions only. "continues against" = the day closes further against the position than the flip price (no option model: it is the win rate of the opposite spread centred on the flip price). "hold from here" = what holding earned AFTER the flip: the spread\'s payoff at the close minus its modelled worth at the flip. Negative = exiting at the flip was better.', '');
L.push('| strategy | flip | flipped positions | continues against % | opposite spread at the flip: $ / trade | hold from here: $ / trade | spread ends worth more than at the flip % |', '|---|---|---|---|---|---|---|');
for (const [name, kind] of KINDS) for (const def of DEFS) { const fl = POS[kind].filter((p) => p.flips[def]); const two = (f) => `${f(tr(fl))} / ${f(te(fl))}`;
  L.push(`| ${name} | ${DEF_LABEL[def]} | ${tr(fl).length} / ${te(fl).length} | ${two((o) => pct(mean(o.map((p) => +(revW(p, p.flips[def]) > 0)))))} | ${two((o) => money(mean(o.map((p) => revW(p, p.flips[def]))) * DOLLARS))} | ${two((o) => money(mean(o.map((p) => pay(p.d, p.E, p.W, p.S) / p.W - valueAt(p, p.flips[def]))) * DOLLARS))} | ${two((o) => pct(mean(o.map((p) => +(pay(p.d, p.E, p.W, p.S) / p.W > valueAt(p, p.flips[def]))))))} |`); }
L.push('');

const YEARS = [...new Set(dates.map((d) => +d.slice(0, 4)))].sort();
const bookOf = (kind, act, def) => POS[kind].map((p) => ({ d: p.date, year: p.year, dir: p.d, m: p.m, v: result(p, act, def) * DOLLARS }));
const head = ['| strategy | rule | trades | win % | $ / trade | $ / trade 2016-22 / 2023-26 | $ / day | total | max drawdown | worst day | traded days positive | years positive |', '|---|---|---|---|---|---|---|---|---|---|---|---|'];
const row = (name, label, t) => { const s = stats(t, dates); return `| ${name} | ${label} | ${s.n} | ${pct(s.win)} | ${money(s.per)} | ${money(s.tr)} / ${money(s.te)} | ${money(s.perDay)} | ${money(s.total)} | ${money(s.dd)} | ${money(s.worst)} | ${pct(s.dayPos)} | ${s.yp} / ${s.yn} |`; };
L.push('## 3. The books', '', 'Every position of the strategy, with the rule applied to those that flip.', '', ...head);
const RULES = [['hold to the close', 'hold', null], ...DEFS.map((d) => [`EXIT when ${DEF_LABEL[d]}`, 'exit', d]),
  ['FLY (sell the next spread) when the state is lost (any close)', 'fly', 'lost'], ['FLY when opposite state (any close)', 'fly', 'opp'],
  ['REVERSE (add the opposite spread) when opposite state (any close)', 'reverse', 'opp'], ['REVERSE when opposite state, 3 closes', 'reverse', 'opp3'], ['REVERSE when opposite, 2 looks in a row', 'reverse', 'mkOpp2'],
  ['EXIT + REVERSE when opposite state (any close)', 'exitReverse', 'opp'], ['EXIT + REVERSE when opposite, 2 looks in a row', 'exitReverse', 'mkOpp2'],
  // contrast: price rules, not flips
  ['price stop: EXIT once 1 W against (any close)', 'exit', 'stop1'], ['price stop: EXIT once 2 W against', 'exit', 'stop2'],
  ['take profit: EXIT once the spread is worth 0.90 W', 'exit', 'tp90'], ['take profit: EXIT once worth 0.95 W', 'exit', 'tp95']];
for (const [name, kind] of KINDS) for (const [label, act, def] of RULES) L.push(row(name, label, bookOf(kind, act, def)));
L.push('');
L.push('### 3b. By year ($ total)', '', `| strategy | rule | ${YEARS.join(' | ')} |`, `|---|---|${YEARS.map(() => '---').join('|')}|`);
for (const [name, kind] of KINDS) for (const [label, act, def] of [RULES[0], RULES[1], RULES[2], RULES[5], RULES[9]]) { const s = stats(bookOf(kind, act, def), dates); L.push(`| ${name} | ${label} | ${YEARS.map((Y) => money(s.yr[Y] || 0)).join(' | ')} |`); }
L.push('');

L.push('## 4. Where the exit helps and where it costs', '', 'EXIT when the state is lost (any 5m close), by the clock time of the flip. "exit minus hold" per flipped position; positive = exiting was better.', '', '| strategy | flip before 11:00 | 11:00-12:30 | 12:30-14:00 | after 14:00 |', '|---|---|---|---|---|');
for (const [name, kind] of KINDS) { const fl = POS[kind].filter((p) => p.flips.lost); const g = (lo, hi) => { const o = fl.filter((p) => p.flips.lost.t >= lo && p.flips.lost.t < hi); return o.length ? `${money(mean(tr(o).map((p) => ACT.exit(p, p.flips.lost) - holdW(p))) * DOLLARS)} / ${money(mean(te(o).map((p) => ACT.exit(p, p.flips.lost) - holdW(p))) * DOLLARS)} (${o.length})` : '—'; };
  L.push(`| ${name} | ${g(0, 660)} | ${g(660, 750)} | ${g(750, 840)} | ${g(840, 2000)} |`); }
L.push('', 'And by how far the price had moved against the position at the flip (widths):', '', '| strategy | under 0.5 W | 0.5-1 W | 1-2 W | 2 W or more |', '|---|---|---|---|---|');
for (const [name, kind] of KINDS) { const fl = POS[kind].filter((p) => p.flips.lost); const adv = (p) => -p.d * (p.flips.lost.P - p.E) / p.W; const g = (lo, hi) => { const o = fl.filter((p) => adv(p) >= lo && adv(p) < hi); return o.length ? `${money(mean(tr(o).map((p) => ACT.exit(p, p.flips.lost) - holdW(p))) * DOLLARS)} / ${money(mean(te(o).map((p) => ACT.exit(p, p.flips.lost) - holdW(p))) * DOLLARS)} (${o.length})` : '—'; };
  L.push(`| ${name} | ${g(-9, 0.5)} | ${g(0.5, 1)} | ${g(1, 2)} | ${g(2, 99)} |`); }
L.push('');

// ---------- 5. taking profit: is the modelled worth what the spread goes on to pay? ----------
L.push('## 5. Taking profit — what a spread "worth 0.90 W" goes on to pay', '', 'v31 positions. The take-profit rows in section 3 sell at the MODELLED worth. If the spread then pays less than that on average, the rule\'s gain is the model pricing it too high, not a real edge. Shown at four volatility levels (1 = the VXN-based sigma the rest of this report uses).', '');
L.push('| sigma x | sell once worth | positions that get there | median clock time | modelled worth when sold | what it paid at the close if held (2016-22 / 2023-26) | ended at full width | ended worthless |', '|---|---|---|---|---|---|---|---|');
for (const sm of [0.8, 1, 1.25, 1.5]) for (const thr of [0.9, 0.95]) { const hit = [];
  for (const p of POS.plain7) for (const bar of p.day.bars) { if (bar.m < p.m) continue; const t = bar.m + 5; if (t > LAST) break; const w = PR.vertical(p.d, p.E, p.W, bar.c, PR.sigmaPts(bar.c, p.date, t) * sm) / p.W; if (w >= thr) { hit.push({ p, t, w, payoff: pay(p.d, p.E, p.W, p.S) / p.W }); break; } }
  const o2 = (f) => `${mean(tr(hit.map((h) => ({ ...h, date: h.p.date }))).map(f)).toFixed(3)} / ${mean(te(hit.map((h) => ({ ...h, date: h.p.date }))).map(f)).toFixed(3)}`;
  L.push(`| ${sm} | ${thr.toFixed(2)} W | ${pct(hit.length / POS.plain7.length)}% | ${hhmm(med(hit.map((h) => h.t)))} | ${mean(hit.map((h) => h.w)).toFixed(3)} | ${mean(hit.map((h) => h.payoff)).toFixed(3)} (${o2((h) => h.payoff)}) | ${pct(mean(hit.map((h) => +(h.payoff > 0.999))))}% | ${pct(mean(hit.map((h) => +(h.payoff < 0.001))))}% |`); }
L.push('', '### 5b. No model: once a spread is k widths in the money, what does it pay if held?', '', '| in the money by | first reached | positions | paid at the close (fraction of W) | ended at full width | ended worthless |', '|---|---|---|---|---|---|');
for (const k of [1, 2, 3, 5, 8]) for (const [lab, lo, hi] of [['before 12:00', 0, 720], ['12:00-14:00', 720, 840], ['after 14:00', 840, LAST + 1]]) { const hit = [];
  for (const p of POS.plain7) for (const bar of p.day.bars) { if (bar.m < p.m) continue; const t = bar.m + 5; if (t > LAST) break; if (p.d * (bar.c - p.E) / p.W >= k) { if (t >= lo && t < hi) hit.push(pay(p.d, p.E, p.W, p.S) / p.W); break; } }
  L.push(`| ${k} W | ${lab} | ${hit.length} | ${mean(hit).toFixed(3)} | ${pct(mean(hit.map((x) => +(x > 0.999))))}% | ${pct(mean(hit.map((x) => +(x < 0.001))))}% |`); }
L.push('');

// ---------- 6. real chains ----------
function realChainCheck() {
  const calFile = path.join(ROOT, 'data/analysis/ndx-research/fill-calibration.json');
  if (!fs.existsSync(calFile)) { L.push('## 6. Real-chain check', '', 'fill-calibration.json is not present (run fill-calibration.js).', ''); return; }
  const cal = JSON.parse(fs.readFileSync(calFile, 'utf8')), etMin = (iso) => SR.etOf(Date.parse(iso)).min;
  const byDate = new Map(); for (const r of cal.rows) { if (!byDate.has(r.date)) byDate.set(r.date, []); byDate.get(r.date).push(r); }
  const out = [];
  for (const f of cal.filesUsed) {
    const ps = POS.plain7.filter((p) => p.date === f.date && (p.flips.lost || p.flips.opp)); if (!ps.length) continue;
    let run; try { run = JSON.parse(fs.readFileSync(path.join(ROOT, 'candle-spread-archive', path.basename(f.file)), 'utf8')); } catch (e) { continue; }
    const evs = (run.events || []).filter((e) => e.chainSnapshot).map((e) => ({ m: etMin(e.time), st: new Map(e.chainSnapshot.strikes.filter((s) => s.call && s.put && s.call.mid > 0 && s.put.mid > 0).map((s) => [s.strike, s])) }));
    const snap = (t) => evs.filter((e) => Math.abs(e.m - t) <= 3).sort((a, b) => Math.abs(a.m - t) - Math.abs(b.m - t))[0];
    const rows = byDate.get(f.date) || [];
    for (const p of ps) for (const def of ['lost', 'opp']) {
      const fl = p.flips[def]; if (!fl) continue;
      const lo = Math.round((p.E - 10) / 10) * 10, hi = lo + 20, e = snap(fl.t), e0 = snap(p.m);   // a real 20-wide on the 10-point grid, nearest the research spread
      const mid = (ev) => { if (!ev) return null; const a = ev.st.get(lo), b = ev.st.get(hi); if (!a || !b) return null; const v = p.d > 0 ? a.call.mid - b.call.mid : b.put.mid - a.put.mid; return v > 0 && v < 20.5 ? v / 20 : null; };
      const real = mid(e), paid = mid(e0), r = rows.filter((x) => Math.abs(x.etMin - fl.t) <= 3)[0];
      const settle = p.S, payoff = (p.d > 0 ? Math.max(0, Math.min(20, settle - lo)) : Math.max(0, Math.min(20, hi - settle))) / 20;
      const centre = lo + 10, model = PR.vertical(p.d, centre, 20, fl.P, PR.sigmaPts(fl.P, p.date, fl.t)) / 20, modelChain = r ? PR.vertical(p.d, centre, 20, r.spot, r.sigmaPts) / 20 : null;
      out.push({ def, date: p.date, real, paid, model, modelChain, payoff, d: p.d });
    }
  }
  L.push('## 6. Real-chain check (v31 positions on the days with chain snapshots)', '', 'The same spread on the real 10-point strike grid; its REAL mid at the flip against the modelled one. A flip whose strikes are no longer in the snapshot (more than ~80 points from the money) cannot be priced and is counted as "no quote".', '');
  L.push('| flip | flips on chain days | priced | no quote | real worth at the flip (mean, fraction of W) | model (VXN sigma) | model (chain\'s own sigma) | model minus real | exit at REAL mid: $ / trade | hold: $ / trade | exit better on |', '|---|---|---|---|---|---|---|---|---|---|---|');
  for (const def of ['lost', 'opp']) { const o = out.filter((x) => x.def === def), q = o.filter((x) => x.real != null && x.paid != null);
    if (!o.length) { L.push(`| ${DEF_LABEL[def]} | 0 | | | | | | | | | |`); continue; }
    L.push(`| ${DEF_LABEL[def]} | ${o.length} | ${q.length} | ${o.length - q.length} | ${mean(q.map((x) => x.real)).toFixed(3)} | ${mean(q.map((x) => x.model)).toFixed(3)} | ${mean(q.filter((x) => x.modelChain != null).map((x) => x.modelChain)).toFixed(3)} | ${(mean(q.map((x) => x.model)) - mean(q.map((x) => x.real))).toFixed(3)} | ${money(mean(q.map((x) => x.real - x.paid)) * 2000)} | ${money(mean(q.map((x) => x.payoff - x.paid)) * 2000)} | ${q.filter((x) => x.real > x.payoff).length} of ${q.length} |`); }
  L.push('', `Chain days: ${new Set(out.map((x) => x.date)).size}. Bull positions ${out.filter((x) => x.d > 0).length}, bear ${out.filter((x) => x.d < 0).length}.`, '');
  // every in-the-money 20-wide on every snapshot: what the market charged for it vs what it paid
  const dayBy = new Map(days.map((d) => [d.d, d])), buckets = new Map();
  for (const f of cal.filesUsed) {
    const day = dayBy.get(f.date); if (!day || !day.full) continue;
    let run; try { run = JSON.parse(fs.readFileSync(path.join(ROOT, 'candle-spread-archive', path.basename(f.file)), 'utf8')); } catch (e) { continue; }
    for (const ev of run.events || []) {
      if (!ev.chainSnapshot) continue; const t = etMin(ev.time); if (t < 600 || t > LAST) continue;
      const rw = (byDate.get(f.date) || []).find((r) => Math.abs(r.etMin - t) <= 2); if (!rw) continue;
      const st = new Map(ev.chainSnapshot.strikes.filter((x) => x.call && x.put && x.call.mid > 0 && x.put.mid > 0).map((x) => [x.strike, x]));
      for (const lo of st.keys()) { const hi = st.get(lo + 20); if (!hi) continue; const a = st.get(lo);
        for (const d of [1, -1]) { const mid = (d > 0 ? a.call.mid - hi.call.mid : hi.put.mid - a.put.mid) / 20; if (!(mid > 0 && mid < 1.02) || d * (rw.spot - (lo + 10)) / 20 < 1) continue;
          const payoff = (d > 0 ? Math.max(0, Math.min(20, day.settle - lo)) : Math.max(0, Math.min(20, lo + 20 - day.settle))) / 20;
          const k = mid >= 0.95 ? 'priced 0.95 W or more' : mid >= 0.9 ? 'priced 0.90-0.95 W' : mid >= 0.8 ? 'priced 0.80-0.90 W' : 'priced under 0.80 W';
          if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push({ mid, payoff, model: PR.vertical(d, lo + 10, 20, rw.spot, PR.sigmaPts(rw.spot, f.date, t)) / 20, date: f.date }); } }
    }
  }
  L.push('### 6b. Real chains: every 20-wide that was 1+ width in the money, 10:00-15:30', '', 'What the market charged for it (real mid), what the model says, and what it paid at the close. The same spread appears on many snapshots, so read the day counts, not the row counts.', '');
  L.push('| the market priced it at | snapshot-spreads | days | mean real mid | mean model worth | mean paid at the close | selling at the real mid instead of holding: $ / spread (mean of day means) | days where selling was better |', '|---|---|---|---|---|---|---|---|');
  for (const k of ['priced under 0.80 W', 'priced 0.80-0.90 W', 'priced 0.90-0.95 W', 'priced 0.95 W or more']) { const o = buckets.get(k) || []; if (!o.length) continue;
    const byD = new Map(); for (const x of o) { if (!byD.has(x.date)) byD.set(x.date, []); byD.get(x.date).push(x.mid - x.payoff); }
    const dm = [...byD.values()].map(mean);
    L.push(`| ${k} | ${o.length} | ${byD.size} | ${mean(o.map((x) => x.mid)).toFixed(3)} | ${mean(o.map((x) => x.model)).toFixed(3)} | ${mean(o.map((x) => x.payoff)).toFixed(3)} | ${money(mean(dm) * 2000)} | ${dm.filter((v) => v > 0).length} of ${dm.length} |`); }
  L.push('');
}
realChainCheck();
fs.writeFileSync(OUT, L.join('\n'));
console.log(`wrote ${OUT}`);
