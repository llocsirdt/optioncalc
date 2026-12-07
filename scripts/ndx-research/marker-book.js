#!/usr/bin/env node
'use strict';
// MARKER BOOK (2026-12-07): a short rule list per marker, traded together as ONE book.
//
//   node scripts/ndx-research/marker-book.js [--w 20]
//
// Every trade is one debit spread centred on the marker price, held to the close, at real-chain mids (bull 0.53 W /
// bear 0.47 W before noon, 0.515 / 0.485 from noon). At a marker, a day trades bull when a bull rule fires, bear when
// a bear rule fires, and nothing when both or neither do. $ per one spread at today's index level.
//
// Books compared:
//   always bull        the reference
//   state rule         above the daily midline and green so far -> bull; below and red -> bear
//   themes             four general rules applied the SAME way at every marker (no per-marker picking)
//   short list         the marker-specific rules read off marker-slices section 6. They were chosen knowing how
//                      they did in 2023-26, so their numbers flatter them.
//   walk-forward       the honest version of "a short list per marker": for each year 2020..2026 the top K slices
//                      per marker are picked from EARLIER years only (same screen as marker-slices: 60+ days,
//                      5%+ of width per trade, t >= 2; ranked by t; near-duplicates skipped), then traded that year.
const fs = require('fs'), path = require('path');
const MS = require('./marker-slices');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const WPTS = +arg('w', 20), DOLLARS = WPTS * 100;
const OUT = path.join(__dirname, '..', '..', 'data', 'analysis', 'ndx-research', `marker-book-ndx${WPTS === 20 ? '' : `-w${WPTS}`}.md`);
const CORE = ['09:46', '10:01', '10:31', '11:00', '11:30', '12:00', '13:00'], LATE = ['15:00', '15:30'];
// ---------- engine ----------
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const money = (x) => (x == null || Number.isNaN(x) ? '—' : (x < 0 ? '-$' : '$') + Math.abs(Math.round(x)).toLocaleString('en-US'));
const pct = (x) => (x == null || Number.isNaN(x) ? '—' : (100 * x).toFixed(1));
const decideRules = (rules) => (x) => { let b = false, r = false; for (const [, d, t] of rules) if (t(x)) { if (d > 0) b = true; else r = true; } return b && !r ? 1 : r && !b ? -1 : 0; };
function trade(rec, markers, decide) {
  const out = [];
  for (const id of markers) for (const x of rec.REC[id]) { const d = decide(x, id); if (d) out.push({ d: x.r.d, year: x.r.year, id, m: x.m, dir: d, v: d * x.bull * DOLLARS, E: x.E }); }
  return out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.m - b.m));
}
function stats(tr, dates) {
  const byD = new Map(); for (const t of tr) { if (!byD.has(t.d)) byD.set(t.d, []); byD.get(t.d).push(t); }
  let eq = 0, pk = 0, dd = 0, worst = 0; const yr = {}, perDay = [];
  for (const d of dates) { const ts = byD.get(d) || [], v = ts.reduce((s, t) => s + t.v, 0); eq += v; pk = Math.max(pk, eq); dd = Math.min(dd, eq - pk); worst = Math.min(worst, v); yr[d.slice(0, 4)] = (yr[d.slice(0, 4)] || 0) + v; if (ts.length) perDay.push({ n: ts.length, v, mixed: ts.some((t) => t.dir > 0) && ts.some((t) => t.dir < 0), bull: ts.every((t) => t.dir > 0) }); }
  const ys = Object.entries(yr).filter(([y]) => tr.some((t) => String(t.year) === y));
  return { n: tr.length, win: mean(tr.map((t) => +(t.v > 0))), per: mean(tr.map((t) => t.v)), perDay: eq / dates.length, total: eq, dd, worst, days: perDay.length, dayPos: mean(perDay.map((p) => +(p.v > 0))), yp: ys.filter(([, v]) => v > 0).length, yn: ys.length, yr, dist: perDay,
    tr: mean(tr.filter((t) => t.d < '2023-01-01').map((t) => t.v)), te: mean(tr.filter((t) => t.d >= '2023-01-01').map((t) => t.v)), wTr: mean(tr.filter((t) => t.d < '2023-01-01').map((t) => +(t.v > 0))), wTe: mean(tr.filter((t) => t.d >= '2023-01-01').map((t) => +(t.v > 0))) };
}
const cap = (tr, n) => { const c = new Map(); return tr.filter((t) => { const k = (c.get(t.d) || 0) + 1; c.set(t.d, k); return k <= n; }); };

// how many markers in a row, immediately before index i, had the same non-zero state direction as marker i
function heldCount(dirs, i) { const d = dirs[i]; if (!d) return -1; let k = 0; for (let j = i - 1; j >= 0; j--) { if (dirs[j] === d) k++; else break; } return k; }

module.exports = { decideRules, cap, stats, heldCount };
if (require.main !== module) return;

const fx = MS.buildRecords('2023-01-01', WPTS);     // fixed rules: cuts and medians from 2016-22
const wf = MS.buildRecords('2020-01-01', WPTS);     // walk-forward: cuts and medians from before 2020 only

// ---------- rule vocabulary ----------
const B = (k, v) => (x) => x.B[k] === v;
const Q = (k, n) => (x) => typeof x.B[k] === 'string' && x.B[k].startsWith(`Q${n}(`);
const any = (...f) => (x) => f.some((g) => g(x)), all = (...f) => (x) => f.every((g) => g(x));
const BULLST = (x) => x.state === 'above midline, green so far', BEARST = (x) => x.state === 'below midline, red so far';
const cell = (v) => B('firstCandle', v), seq = (v) => B('firstTwo', v), hour = (v) => B('firstHour', v);

// four general rules, the same at every marker
const THEMES = [
  { name: 'bull state after a down close', dir: 1, from: '09:46', test: all(BULLST, (x) => /^dn/.test(x.B.streak || '')) },
  { name: 'dip after a green, above-midline first hour', dir: 1, from: '10:31', test: all(hour('green_above'), any(B('ema9', 'below'), B('twap', 'below'), B('color', 'red'))) },
  { name: 'big gap up, still above midline and green', dir: 1, from: '10:31', test: all(BULLST, B('gap', 'bigUp')) },
  { name: 'bear state with a clean downtrend', dir: -1, from: '09:46', test: all(BEARST, any(B('gapState', 'down-held'), Q('fromPrev', 1), B('zNow', '0-.25'), B('zNow', '<0'))) },
];
// marker-specific short list (marker-slices section 6)
const SHORT = {
  '09:46': [
    ['green candle above midline, prior day closed near its low', 1, all(cell('green_above'), B('pCLV', 'nearLow'))],
    ['price just above the median target', 1, B('toTarget', 'target within 0.2 sigma below')],
    ['red candle below midline, price under the 5m 9-EMA', -1, all(cell('red_below'), B('ema9', 'below'))],
  ],
  '10:01': [
    ['green-green, gap up after a red prior day', 1, all(seq('G>G'), B('gapVsPrior', 'up after red'))],
    ['green-green, prior day closed near its low', 1, all(seq('G>G'), B('pCLV', 'nearLow'))],
    ['green-green on a Monday', 1, all(seq('G>G'), B('dow', 'Mon'))],
    ['green-green, far above the prior close', 1, all(seq('G>G'), Q('fromPrev', 5))],
    ['green-red held above the open, prior day normal range', 1, all(seq('G>R held'), B('pRange', 'normal'))],
    ['below midline and red, clean one-way drop', -1, all(BEARST, Q('eff', 3))],
    ['below midline and red, far below the prior close', -1, all(BEARST, Q('fromPrev', 1))],
  ],
  '10:31': [
    ['green hour above midline, dipped under the 5m 9-EMA', 1, all(hour('green_above'), B('ema9', 'below'))],
    ['green hour above midline, below the day\'s average', 1, all(hour('green_above'), B('twap', 'below'))],
    ['green hour above midline, 3+ up closes coming in', 1, all(hour('green_above'), B('streak', 'up3+'))],
    ['green hour above midline, prior day lower high and low', 1, all(hour('green_above'), B('pShape', 'lower'))],
    ['red hour below midline, gap down never filled', -1, all(hour('red_below'), B('gapState', 'down-held'))],
    ['red hour below midline, lowest quarter of the bands', -1, all(hour('red_below'), B('zNow', '0-.25'))],
    ['red hour below midline, far below the prior close', -1, all(hour('red_below'), Q('fromPrev', 1))],
  ],
  '11:00': [
    ['above midline and green, prior day closed down', 1, all(BULLST, B('pMove', 'down'))],
    ['green hour above midline, big gap up', 1, all(hour('green_above'), B('gap', 'bigUp'))],
  ],
  '11:30': [
    ['above midline and green, prior day closed down', 1, all(BULLST, B('pMove', 'down'))],
    ['above midline and green, prior day\'s candle red', 1, all(BULLST, B('pBody', 'red'))],
    ['green hour above midline, now back under the open', 1, all(hour('green_above'), (x) => x.state === 'above midline, red so far')],
  ],
  '12:00': [
    ['above midline and green, prior day closed down', 1, all(BULLST, B('pMove', 'down'))],
    ['above midline and green, most 15m candles green', 1, all(BULLST, B('g15', 'mostlyGreen'))],
  ],
  '13:00': [
    ['above midline and green, prior day closed down', 1, all(BULLST, B('pMove', 'down'))],
    ['red hour below midline, price low in the day\'s range', -1, all(hour('red_below'), B('loc', 'lower'))],
  ],
  '15:00': [['below midline and red after a filled gap up', -1, all(BEARST, B('gapState', 'up-filled'))]],
  '15:30': [['below midline and red after a filled gap up', -1, all(BEARST, B('gapState', 'up-filled'))], ['price below the lower band', -1, B('zNow', '<0')]],
};

// ---------- walk-forward picks ----------
const YEARS = [2020, 2021, 2022, 2023, 2024, 2025, 2026];
const slCache = {}; const slices = (id) => slCache[id] || (slCache[id] = MS.slicesOf(wf.REC[id], MS.MARK.find((m) => m.id === id)));
const jac = (a, b) => { let i = 0; for (const d of a) if (b.has(d)) i++; return i / (a.size + b.size - i); };
const picks = {};   // K -> year -> marker -> [{ side, match, name, t }]
function pickFold(id, Y, K) {
  const c = [];
  for (const sl of slices(id)) { const tr = sl.members.filter((x) => x.r.year < Y); if (tr.length < 60) continue; const m = mean(tr.map((x) => x.bull)), side = Math.sign(m) || 1, t = MS.tstat(tr.map((x) => side * x.bull)); if (Math.abs(m) < 0.05 || t < 2) continue; c.push({ side, t, name: sl.name, match: sl.match, days: new Set(tr.map((x) => x.r.d)), wTr: mean(tr.map((x) => +(side * x.bull > 0))), nTr: tr.length }); }
  c.sort((a, b) => b.t - a.t); const out = [];
  for (const x of c) { if (out.length >= K) break; if (out.some((o) => o.side === x.side && jac(o.days, x.days) > 0.7)) continue; out.push(x); }
  return out;
}
for (const K of [3, 5, 10, 999]) { picks[K] = {}; for (const Y of YEARS) { picks[K][Y] = {}; for (const id of [...CORE, ...LATE]) picks[K][Y][id] = pickFold(id, Y, K); } }
const decideWF = (K) => (x, id) => { const p = picks[K][x.r.year] && picks[K][x.r.year][id]; if (!p) return 0; let b = false, r = false; for (const s of p) if (s.match(x)) { if (s.side > 0) b = true; else r = true; } return b && !r ? 1 : r && !b ? -1 : 0; };

// ---------- recurring refinements of the state rule, discovered from earlier data only ----------
// A bucket B is a STRENGTHENER of a state (bull state / bear state) when, inside that state, it beats the state's own
// result by 5%+ of the width per trade at `minMarkers` or more of the seven markers (50+ days each); a WEAKENER when
// it trails by as much. "Recurs across markers" is the test that separated real themes from one-marker flukes.
function recurring(rec, trainFn, minMarkers = 4) {
  const out = { strong: [], weak: [] };
  for (const [S, dir, isS] of [['bull', 1, BULLST], ['bear', -1, BEARST]]) {
    const per = CORE.map((id) => { const l = rec.REC[id].filter((x) => trainFn(x) && isS(x)), by = new Map(); for (const x of l) for (const [f, v] of Object.entries(x.B)) { if (v == null) continue; const k = `${f}=${v}`; if (!by.has(k)) by.set(k, []); by.get(k).push(dir * x.bull); } return { parent: mean(l.map((x) => dir * x.bull)), by, n: l.length }; });
    for (const k of new Set(per.flatMap((p) => [...p.by.keys()]))) { let up = 0, dn = 0; for (const p of per) { const v = p.by.get(k); if (!v || v.length < 50 || v.length > 0.9 * p.n) continue; const m = mean(v); if (m >= p.parent + 0.05) up++; else if (m <= p.parent - 0.05) dn++; }
      const i = k.indexOf('='), o = { S, dir, k, f: k.slice(0, i), v: k.slice(i + 1), up, dn }; if (up >= minMarkers) out.strong.push(o); if (dn >= minMarkers) out.weak.push(o); }
  }
  return out;
}
const hit = (list, x, S) => list.some((o) => o.S === S && x.B[o.f] === o.v);
const recFix = recurring(fx, (x) => x.train);                         // discovered on 2016-22
const recWF = {}; for (const Y of [2020, 2021, 2022, 2023, 2024, 2025, 2026]) recWF[Y] = recurring(wf, (x) => x.r.year < Y);
const decRec = (mode, src) => (x) => { const S = BULLST(x) ? 'bull' : BEARST(x) ? 'bear' : null; if (!S) return 0; const R = src(x); if (!R) return 0; const st = hit(R.strong, x, S), wk = hit(R.weak, x, S), d = S === 'bull' ? 1 : -1;
  return mode === 'strong' ? (st ? d : 0) : mode === 'noweak' ? (wk ? 0 : d) : mode === 'both' ? (st && !wk ? d : 0) : 0; };

// ---------- books ----------
const decState = (x) => (BULLST(x) ? 1 : BEARST(x) ? -1 : 0);
const decThemes = (x, id) => decideRules(THEMES.filter((t) => id >= t.from).map((t) => [t.name, t.dir, t.test]))(x);
const decShort = (x, id) => decideRules(SHORT[id] || [])(x);
const decUnion = (x, id) => { const a = decThemes(x, id), b = decShort(x, id); return a && b && a !== b ? 0 : a || b; };
// persistence: the same state (same direction) was already there at the previous k markers
const recBy = Object.fromEntries(CORE.map((id) => [id, new Map(fx.REC[id].map((x) => [x.r.d, x]))]));
const heldFor = (x, id) => heldCount(CORE.map((m) => { const p = m === id ? x : recBy[m].get(x.r.d); return p ? decState(p) : 0; }), CORE.indexOf(id));
const decPersist = (k) => (x, id) => (heldFor(x, id) >= k ? decState(x) : 0);
const decFresh = (x, id) => (CORE.indexOf(id) > 0 && heldFor(x, id) === 0 ? decState(x) : 0);
const allDates = fx.rows.map((r) => r.d), wfDates = allDates.filter((d) => d >= '2020-01-01');
const since = (tr, d0) => tr.filter((t) => t.d >= d0);
const BOOKS = [
  ['always bull', trade(fx, CORE, () => 1)],
  ['state rule', trade(fx, CORE, decState)],
  ['themes (4 general rules)', trade(fx, CORE, decThemes)],
  ['short list (marker-specific)', trade(fx, CORE, decShort)],
  ['themes + short list', trade(fx, CORE, decUnion)],
  ['short list + late-day bear rules (15:00, 15:30)', trade(fx, [...CORE, ...LATE], decShort)],
  ['state rule, state also held at the previous marker', trade(fx, CORE, decPersist(1))],
  ['state rule, state held at the previous two markers', trade(fx, CORE, decPersist(2))],
  ['state rule, FRESH only (state was not there at the previous marker)', trade(fx, CORE, decFresh)],
  ['state held at the previous marker, entries at 10:31, 11:30, 13:00 only', trade(fx, ['10:31', '11:30', '13:00'], decPersist(1))],
  ['state held at the previous two markers, entries at 10:31, 11:30, 13:00 only', trade(fx, ['10:31', '11:30', '13:00'], decPersist(2))],
];
const PB = BOOKS.slice(6);
const WFB = [3, 5, 10, 999].map((K) => [`walk-forward, top ${K === 999 ? 'all picked' : K} per marker`, trade(wf, CORE, decideWF(K))]);
const srcWF = (x) => recWF[x.r.year];
const RECB = [
  ['state rule, only with a recurring strengthener (walk-forward)', trade(wf, CORE, decRec('strong', srcWF))],
  ['state rule, skipping recurring weakeners (walk-forward)', trade(wf, CORE, decRec('noweak', srcWF))],
  ['state rule, strengthener and no weakener (walk-forward)', trade(wf, CORE, decRec('both', srcWF))],
];

const L = [];
L.push(`# Marker book — a short rule list per marker, traded as one book (${WPTS}-wide, NDX)`, '', `Generated ${new Date().toISOString().slice(0, 10)}. ${allDates.length} days (${allDates[0]} .. ${allDates[allDates.length - 1]}). Markers ${CORE.join(', ')}. Pairs "a / b" are 2016-22 / 2023-26.`, '');

// 1. the rules
const ruleRow = (id, name, dir, test, rec) => { const o = rec.REC[id].filter(test), a = o.filter((x) => x.train), b = o.filter((x) => !x.train);
  return `| ${id} | ${name} | ${dir > 0 ? 'bull' : 'bear'} | ${a.length} / ${b.length} | ${pct(mean(a.map((x) => +(dir * x.bull > 0))))} / ${pct(mean(b.map((x) => +(dir * x.bull > 0))))} | ${money(mean(a.map((x) => dir * x.bull * DOLLARS)))} / ${money(mean(b.map((x) => dir * x.bull * DOLLARS)))} |`; };
L.push('## 1. The themes, at every marker (same definition everywhere)', '', '| marker | rule | trade | days | win % | $ / trade |', '|---|---|---|---|---|---|');
for (const t of THEMES) for (const id of CORE) if (id >= t.from) L.push(ruleRow(id, t.name, t.dir, t.test, fx));
L.push('', '### 1b. "Weak prior day" — does the definition matter? (above midline and green, markers pooled)', '', '| prior day ... | entries | win % | $ / trade |', '|---|---|---|---|');
for (const [nm, f] of [['closed down (any size)', (x) => /^dn/.test(x.B.streak || '')], ['closed down a little (0.25-0.8 of the average range)', B('pMove', 'down')], ['closed down a lot (0.8+)', B('pMove', 'bigDown')], ['candle red (small)', B('pBody', 'red')], ['candle red (big)', B('pBody', 'bigRed')], ['closed near its low', B('pCLV', 'nearLow')], ['lower high and lower low', B('pShape', 'lower')], ['closed UP (any size)', (x) => /^up/.test(x.B.streak || '')]]) {
  const o = CORE.flatMap((id) => fx.REC[id].filter(all(BULLST, f))), a = o.filter((x) => x.train), b = o.filter((x) => !x.train);
  L.push(`| ${nm} | ${a.length} / ${b.length} | ${pct(mean(a.map((x) => +(x.bull > 0))))} / ${pct(mean(b.map((x) => +(x.bull > 0))))} | ${money(mean(a.map((x) => x.bull * DOLLARS)))} / ${money(mean(b.map((x) => x.bull * DOLLARS)))} |`); }
L.push('', '## 2. The short list, rule by rule', '', '| marker | rule | trade | days | win % | $ / trade |', '|---|---|---|---|---|---|');
for (const id of [...CORE, ...LATE]) for (const [name, dir, test] of SHORT[id] || []) L.push(ruleRow(id, name, dir, test, fx));
L.push('');

// 3. books
const bookHead = ['| book | trades | win % | $ / trade | $ / trade 2016-22 / 2023-26 | $ / day | total | max drawdown | worst day | days traded | traded days positive | years positive |', '|---|---|---|---|---|---|---|---|---|---|---|---|'];
const bookRow = (name, tr, dates) => { const s = stats(tr, dates); return `| ${name} | ${s.n} | ${pct(s.win)} | ${money(s.per)} | ${money(s.tr)} / ${money(s.te)} | ${money(s.perDay)} | ${money(s.total)} | ${money(s.dd)} | ${money(s.worst)} | ${s.days} (${pct(s.days / dates.length)}%) | ${pct(s.dayPos)} | ${s.yp} / ${s.yn} |`; };
L.push('## 3. The books, all years (2016-2026)', '', 'The short list was chosen with knowledge of 2023-26; read its row as a ceiling, not a forecast. Section 4 is the fair test.', '', ...bookHead, ...BOOKS.map(([n, t]) => bookRow(n, t, allDates)), '');
L.push('## 4. The fair test: 2020-2026, including walk-forward picks', '', 'Walk-forward rows use only rules picked from earlier years. The other rows are the same books as above, cut to the same years.', '', ...bookHead, ...BOOKS.slice(0, 5).map(([n, t]) => bookRow(n, since(t, '2020-01-01'), wfDates)), ...WFB.map(([n, t]) => bookRow(n, t, wfDates)), ...RECB.map(([n, t]) => bookRow(n, t, wfDates)), ...PB.map(([n, t]) => bookRow(n, since(t, '2020-01-01'), wfDates)), '');
L.push('### 4b. By year ($ total)', '', `| book | ${[2017, 2018, 2019, ...YEARS].join(' | ')} |`, `|---|${[2017, 2018, 2019, ...YEARS].map(() => '---').join('|')}|`);
for (const [n, t] of [...BOOKS.slice(0, 5), ...WFB, ...RECB, ...PB]) { const s = stats(t, allDates); L.push(`| ${n} | ${[2017, 2018, 2019, ...YEARS].map((Y) => (t.some((x) => x.year === Y) ? money(s.yr[Y]) : '—')).join(' | ')} |`); }
L.push('');

// 5. overlap
L.push('## 5. How the rules overlap on a day', '', 'Share of ALL days with that many entries, and what those days earned on average.', '', '| book | 0 entries | 1 | 2 | 3 | 4 | 5+ | mean entries on a traded day | all one direction | mixed bull and bear |', '|---|---|---|---|---|---|---|---|---|---|');
const ovRow = (name, tr, dates) => { const s = stats(tr, dates), c = (f) => s.dist.filter(f), cell2 = (f) => { const o = c(f); return o.length ? `${pct(o.length / dates.length)}% (${money(mean(o.map((p) => p.v)))})` : '—'; };
  return `| ${name} | ${pct(1 - s.days / dates.length)}% | ${cell2((p) => p.n === 1)} | ${cell2((p) => p.n === 2)} | ${cell2((p) => p.n === 3)} | ${cell2((p) => p.n === 4)} | ${cell2((p) => p.n >= 5)} | ${mean(s.dist.map((p) => p.n)).toFixed(1)} | ${pct(mean(s.dist.map((p) => +!p.mixed)))}% | ${cell2((p) => p.mixed)} |`; };
for (const [n, t] of BOOKS.slice(1, 5)) L.push(ovRow(n, t, allDates));
for (const [n, t] of [...WFB, ...RECB]) L.push(ovRow(`${n} (2020-26)`, t, wfDates));
L.push('', '### 5b. Does a day with more agreeing entries do better? (per-trade result by how many entries the day had)', '', '| book | 1 entry | 2 | 3 | 4 | 5+ |', '|---|---|---|---|---|---|');
for (const [n, t] of [...BOOKS.slice(1, 5), ...WFB]) { const cnt = new Map(); for (const x of t) cnt.set(x.d, (cnt.get(x.d) || 0) + 1); const g = (f) => { const o = t.filter((x) => f(cnt.get(x.d))); return o.length ? `${money(mean(o.map((x) => x.v)))} / ${pct(mean(o.map((x) => +(x.v > 0))))}% (${o.length})` : '—'; };
  L.push(`| ${n} | ${g((k) => k === 1)} | ${g((k) => k === 2)} | ${g((k) => k === 3)} | ${g((k) => k === 4)} | ${g((k) => k >= 5)} |`); }
L.push('', '### 5c. First entry of the day vs later entries ($ / trade, win %, trades)', '', '| book | 1st entry | 2nd | 3rd | 4th+ |', '|---|---|---|---|---|');
for (const [n, t] of [...BOOKS.slice(1, 5), ...WFB]) { const k = new Map(), ord = t.map((x) => { const i = (k.get(x.d) || 0) + 1; k.set(x.d, i); return i; }); const g = (f) => { const o = t.filter((x, i) => f(ord[i])); return o.length ? `${money(mean(o.map((x) => x.v)))} / ${pct(mean(o.map((x) => +(x.v > 0))))}% (${o.length})` : '—'; };
  L.push(`| ${n} | ${g((i) => i === 1)} | ${g((i) => i === 2)} | ${g((i) => i === 3)} | ${g((i) => i >= 4)} |`); }
L.push('');

// 5d. persistence
L.push('## 5d. Fresh vs persisting state, per marker', '', '"Held" = the same state (same direction) was already there at the previous marker(s) that day; "fresh" = it has only just appeared. Win % and $ / trade are 2016-22 / 2023-26.', '', '| marker | state has held for ... | trades | win % | $ / trade |', '|---|---|---|---|---|');
for (const id of CORE.slice(1)) for (const [nm, f] of [['0 markers (fresh)', (k) => k === 0], ['1 marker', (k) => k === 1], ['2 markers', (k) => k === 2], ['3+ markers', (k) => k >= 3]]) { const o = fx.REC[id].filter((x) => f(heldFor(x, id))); if (o.length < 40) continue; const a = o.filter((x) => x.train), b = o.filter((x) => !x.train), v = (l) => mean(l.map((x) => decState(x) * x.bull * DOLLARS)), w = (l) => mean(l.map((x) => +(decState(x) * x.bull > 0)));
  L.push(`| ${id} | ${nm} | ${a.length} / ${b.length} | ${pct(w(a))} / ${pct(w(b))} | ${money(v(a))} / ${money(v(b))} |`); }
L.push('', '### Pooled over 10:01-13:00, by direction', '', '| state | held for ... | trades | win % | $ / trade |', '|---|---|---|---|---|');
for (const [sn, d] of [['bull (above midline, green)', 1], ['bear (below midline, red)', -1]]) for (const [nm, f] of [['0 markers (fresh)', (k) => k === 0], ['1 marker', (k) => k === 1], ['2 markers', (k) => k === 2], ['3+ markers', (k) => k >= 3]]) { const o = CORE.slice(1).flatMap((id) => fx.REC[id].filter((x) => decState(x) === d && f(heldFor(x, id)))); const a = o.filter((x) => x.train), b = o.filter((x) => !x.train), v = (l) => mean(l.map((x) => d * x.bull * DOLLARS)), w = (l) => mean(l.map((x) => +(d * x.bull > 0)));
  L.push(`| ${sn} | ${nm} | ${a.length} / ${b.length} | ${pct(w(a))} / ${pct(w(b))} | ${money(v(a))} / ${money(v(b))} |`); }
L.push('');

// 6. caps
L.push('## 6. Capping the number of entries a day (first signals in time order)', '', '| book | cap | trades | $ / trade | $ / day | total | max drawdown | worst day | years positive |', '|---|---|---|---|---|---|---|---|---|');
for (const [n, t, dates] of [...BOOKS.slice(1, 5).map(([a, b]) => [a, b, allDates]), ...[...WFB.slice(1, 2), ...RECB].map(([a, b]) => [`${a} (2020-26)`, b, wfDates])]) for (const c of [1, 2, 3, 99]) { const s = stats(cap(t, c), dates); L.push(`| ${n} | ${c === 99 ? 'none' : c} | ${s.n} | ${money(s.per)} | ${money(s.perDay)} | ${money(s.total)} | ${money(s.dd)} | ${money(s.worst)} | ${s.yp} / ${s.yn} |`); }
L.push('');

// 7. per marker
L.push('## 7. Which markers carry each book ($ / trade 2016-22 / 2023-26, trades)', '', `| book | ${CORE.join(' | ')} |`, `|---|${CORE.map(() => '---').join('|')}|`);
for (const [n, t] of BOOKS.slice(1, 5)) L.push(`| ${n} | ${CORE.map((id) => { const o = t.filter((x) => x.id === id); return `${money(mean(o.filter((x) => x.d < '2023-01-01').map((x) => x.v)))} / ${money(mean(o.filter((x) => x.d >= '2023-01-01').map((x) => x.v)))} (${o.length})`; }).join(' | ')} |`);
for (const [n, t] of [...WFB, ...RECB]) L.push(`| ${n} (2020-22 / 2023-26) | ${CORE.map((id) => { const o = t.filter((x) => x.id === id); return `${money(mean(o.filter((x) => x.d < '2023-01-01').map((x) => x.v)))} / ${money(mean(o.filter((x) => x.d >= '2023-01-01').map((x) => x.v)))} (${o.length})`; }).join(' | ')} |`);
L.push('');

// 8. what walk-forward picked for the latest year
L.push('## 8. What the walk-forward picker chose for 2026 (top 5 per marker, from 2016-2025)', '', '| marker | pick | trade | training days | training win % | fired in 2026 | 2026 win % |', '|---|---|---|---|---|---|---|');
for (const id of CORE) for (const p of picks[5][2026][id]) { const o = wf.REC[id].filter((x) => x.r.year === 2026 && p.match(x)); L.push(`| ${id} | ${p.name} | ${p.side > 0 ? 'bull' : 'bear'} | ${p.nTr} | ${pct(p.wTr)} | ${o.length} | ${o.length >= 5 ? pct(mean(o.map((x) => +(p.side * x.bull > 0)))) : '—'} |`); }
L.push('');
// 9. recurring refinements discovered on 2016-22, and how they did afterwards
L.push('## 9. Refinements of the state rule that recur across markers — found on 2016-22 only, then scored on 2023-26', '', 'A detail is listed when, inside the bull state (above midline and green) or the bear state (below and red), it beat or trailed the state\'s own result by 5%+ of the width at 4 or more of the 7 markers on 2016-22. Entries pool all seven markers. "state alone" is the same state without the detail.', '');
for (const [title, list] of [['STRENGTHENERS (trade the state when this is true)', recFix.strong], ['WEAKENERS (the state rule did worse when this is true)', recFix.weak]]) {
  L.push(`### ${title}`, '', '| state | detail | markers passing (of 7) | entries | win % | $ / trade | state alone: win % | state alone: $ / trade | held in 2023-26? |', '|---|---|---|---|---|---|---|---|---|');
  const rowsOut = [];
  for (const o of list) { const isS = o.S === 'bull' ? BULLST : BEARST, all2 = CORE.flatMap((id) => fx.REC[id].filter(isS)), m = all2.filter((x) => x.B[o.f] === o.v); const h = (l, f) => [l.filter((x) => x.train), l.filter((x) => !x.train)].map(f);
    const w = h(m, (l) => mean(l.map((x) => +(o.dir * x.bull > 0)))), e = h(m, (l) => mean(l.map((x) => o.dir * x.bull * DOLLARS))), pw = h(all2, (l) => mean(l.map((x) => +(o.dir * x.bull > 0)))), pe = h(all2, (l) => mean(l.map((x) => o.dir * x.bull * DOLLARS)));
    const strong = list === recFix.strong, held = strong ? e[1] > pe[1] : e[1] < pe[1];
    rowsOut.push({ sort: strong ? e[1] - pe[1] : pe[1] - e[1], line: `| ${o.S} | ${o.k} | ${strong ? o.up : o.dn} | ${m.filter((x) => x.train).length} / ${m.filter((x) => !x.train).length} | ${pct(w[0])} / ${pct(w[1])} | ${money(e[0])} / ${money(e[1])} | ${pct(pw[0])} / ${pct(pw[1])} | ${money(pe[0])} / ${money(pe[1])} | ${held ? 'yes' : 'no'} |`, held }); }
  rowsOut.sort((a, b) => b.sort - a.sort); for (const r of rowsOut) L.push(r.line);
  L.push('', `${rowsOut.filter((r) => r.held).length} of ${rowsOut.length} kept their direction in 2023-26 (a coin flip would keep half).`, '');
}
fs.writeFileSync(OUT, L.join('\n'));
console.log(`wrote ${OUT}`);
