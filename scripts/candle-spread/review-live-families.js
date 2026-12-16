#!/usr/bin/env node
'use strict';
// LIVE REVIEW, EVERY VARIANT (2026-12-16). One pass over the archived prod runs (candle-spread-archive) for a window:
//   node scripts/candle-spread/review-live-families.js FROM TO [--exclude 2026-11-27,...] [--md out.md] [--json out.json]
//
// Every number is read from the run records or computed from them with the engine's own functions:
//   result          eod_settlement.terminalPnl (the settled day, simulated fills)
//   end floor       risk-curve.bookFloor over the positions held at the close (the worst the book could still settle at)
//   intraday floor  the same floor minute by minute, rebuilt from each position's recorded fill time and cover fill time
//   cover minutes   cover fill time minus open fill time, per covered position
//   opens refused   candle decisions open-skip-governor / open-skip-ceiling (the day-loss cap said no)
//   where it came from   eod_settlement.positions split into covered pairs, opens left uncovered, and hedges
//   cover effect    for each covered pair, the pair's settled result minus what its open ALONE settles at (same recorded
//                   legs, cost and settle; book-value.js). A subset view, not a re-run: without the cover the engine
//                   would have acted differently afterwards (cap room, reopens, strikes).
// A run counts only when it has a priced settlement (shared/run-completeness.js: complete = priced eod_settlement).
// Rows are INDIVIDUAL variants. Nothing is averaged across a family or a width.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const RC = require(path.join(ROOT, 'server/src/candle-spread/risk-curve'));
const BV = require(path.join(ROOT, 'server/src/candle-spread/book-value'));
const ARCH = path.join(ROOT, 'candle-spread-archive');

// ---------- pure pieces (unit-tested) ----------
const famOf = (v) => (/^(v\d+[a-z]*)-/.exec(v) || [])[1] || null;
const fillAt = (p) => p.fillEpoch || p.openEpoch || p.placedEpoch || null;
const coverAt = (p) => p.coverFilledAt || p.coverEpoch || null;
const isHedge = (p) => !!(p.hedge || p.raise || p.wing || p.fly || p.manual);
// the book as it stood at time t: positions filled by then, a cover counted only once it had filled
const bookAt = (pos, t) => pos.filter((p) => fillAt(p) != null && fillAt(p) <= t).map((p) => ({ ...p, covered: !!(p.covered && coverAt(p) != null && coverAt(p) <= t) }));
// minute-by-minute floor from the first fill to `end`: { avg, nonNegShare, peak, minutes }
function floorPath(pos, end, floorFn = (b) => RC.bookFloor(b, null, 10)) {
  const ts = pos.map(fillAt).filter(Boolean); if (!ts.length) return null;
  let sum = 0, n = 0, nonNeg = 0, peak = -Infinity;
  for (let t = Math.min(...ts); t <= end; t += 60000) { const b = bookAt(pos, t); if (!b.length) continue; const f = floorFn(b); sum += f; n++; if (f >= 0) nonNeg++; if (f > peak) peak = f; }
  return n ? { avg: sum / n, nonNegShare: nonNeg / n, peak, minutes: n } : null;
}
// one settled run -> the day's facts. Returns null for a run without a priced settlement.
function dayFacts(rec) {
  const st = [...(rec.events || [])].reverse().find((e) => e.type === 'eod_settlement');
  if (!st || st.terminalPnl == null) return null;
  const pos = ((rec.state && rec.state.positions) || []).filter((p) => p && p.filled && p.legs);
  const opens = pos.filter((p) => !isHedge(p));
  const covered = opens.filter((p) => p.covered);
  const mins = covered.map((p) => (coverAt(p) != null && fillAt(p) != null ? (coverAt(p) - fillAt(p)) / 60000 : null)).filter((x) => x != null && x >= 0);
  let refused = 0, signals = 0;
  for (const e of rec.events || []) for (const d of e.decisions || []) {
    if (d.action === 'open-skip-governor' || d.action === 'open-skip-ceiling') refused++;
    if (d.action === 'open' || /^open-skip/.test(d.action)) signals++;
  }
  const end = st.time ? Date.parse(st.time) : null;
  // where the settled result came from, and what each covered open would have settled at on its own
  const src = { pairN: 0, pair: 0, pairLossN: 0, held: 0, heldWinN: 0, helpN: 0, help: 0, costN: 0, cost: 0, uncN: 0, unc: 0, uncWinN: 0, hedgeN: 0, hedge: 0 };
  const parts = new Map(BV.heldBook(rec, {}).parts.map((p) => [p.id, p]));
  for (const p of st.positions || []) {
    if (!(p.side === 'bull' || p.side === 'bear')) { src.hedgeN++; src.hedge += p.pnl; continue; }
    if (!p.covered) { src.uncN++; src.unc += p.pnl; if (p.pnl > 0) src.uncWinN++; continue; }
    src.pairN++; src.pair += p.pnl; if (p.pnl < 0) src.pairLossN++;
    const b = parts.get(p.id); if (!b) continue;
    const held = (BV.legsPayoff(b.openLegs, st.settle) - b.openCost) * 100 * b.qty;
    src.held += held; if (held > 0) src.heldWinN++;
    if (p.pnl > held + 0.5) { src.helpN++; src.help += p.pnl - held; } else if (p.pnl < held - 0.5) { src.costN++; src.cost += p.pnl - held; }
  }
  return { variant: rec.config && rec.config.variant, date: rec.tradeDate, terminal: st.terminalPnl, locked: st.floorPnl, src, settle: st.settle,
    endFloor: pos.length ? RC.bookFloor(pos, null, 10) : 0, path: end ? floorPath(pos, end) : null,
    opens: opens.length, covered: covered.length, uncovered: opens.length - covered.length, hedges: pos.length - opens.length,
    coverMins: mins, refused, signals, peakCash: (rec.state && rec.state.peakCashDeployed) || 0 };
}
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
// a variant's days (in date order) -> its row
function summarize(days) {
  const d = [...days].sort((a, b) => (a.date < b.date ? -1 : 1));
  const traded = d.filter((x) => x.opens + x.hedges > 0);
  let eq = 0, pk = 0, dd = 0; for (const x of d) { eq += x.terminal; pk = Math.max(pk, eq); dd = Math.min(dd, eq - pk); }
  const sum = (f) => d.reduce((s, x) => s + f(x), 0);
  const opens = sum((x) => x.opens), covered = sum((x) => x.covered);
  const paths = traded.map((x) => x.path).filter(Boolean), mins = paths.reduce((s, p) => s + p.minutes, 0);
  return { days: d.length, traded: traded.length, win: d.filter((x) => x.terminal > 0).length, loss: d.filter((x) => x.terminal < 0).length,
    net: eq, avg: d.length ? eq / d.length : 0, best: d.length ? Math.max(...d.map((x) => x.terminal)) : 0, worst: d.length ? Math.min(...d.map((x) => x.terminal)) : 0, maxDD: dd,
    endFloorPos: traded.filter((x) => x.endFloor > 0).length, endFloorNonNeg: traded.filter((x) => x.endFloor >= 0).length,
    endFloorAvg: traded.length ? traded.reduce((s, x) => s + x.endFloor, 0) / traded.length : 0,
    // time-weighted over every minute a book was held, all days pooled
    intradayFloorAvg: mins ? paths.reduce((s, p) => s + p.avg * p.minutes, 0) / mins : null,
    intradayNonNeg: mins ? paths.reduce((s, p) => s + p.nonNegShare * p.minutes, 0) / mins : null,
    opensPerDay: d.length ? opens / d.length : 0, coveredShare: opens ? covered / opens : null, uncoveredPerDay: d.length ? sum((x) => x.uncovered) / d.length : 0,
    coverMinMedian: median(d.flatMap((x) => x.coverMins)), refusedPerDay: d.length ? sum((x) => x.refused) / d.length : 0,
    peakCashAvg: traded.length ? traded.reduce((s, x) => s + x.peakCash, 0) / traded.length : 0,
    src: d.reduce((a, x) => { for (const k of Object.keys(x.src || {})) a[k] = (a[k] || 0) + x.src[k]; return a; }, {}) };
}
// THE ORDER: share of traded days that END with a positive floor first (the user's rule for ranking one strategy
// against another), then the average end-of-day floor, then the net result.
const rank = (rows) => [...rows].sort((a, b) => (b.s.traded ? b.s.endFloorPos / b.s.traded : -1) - (a.s.traded ? a.s.endFloorPos / a.s.traded : -1)
  || b.s.endFloorAvg - a.s.endFloorAvg || b.s.net - a.s.net || (a.v < b.v ? -1 : 1));
module.exports = { famOf, fillAt, coverAt, isHedge, bookAt, floorPath, dayFacts, summarize, rank, median };
if (require.main !== module) return;

// ---------- read the window ----------
const argv = process.argv.slice(2), [FROM, TO] = argv;
const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
if (!FROM || !TO) { console.error('usage: review-live-families.js FROM TO [--exclude d1,d2] [--md out.md] [--json out.json]'); process.exit(2); }
const EXCL = new Set((arg('--exclude') || '').split(',').filter(Boolean));
const byV = new Map(), dates = new Set(), unsettled = {};
for (const f of fs.readdirSync(ARCH)) {
  const m = /^NDX_(\d{4}-\d{2}-\d{2})_\1_(.+)\.json$/.exec(f);
  if (!m || m[1] < FROM || m[1] > TO || EXCL.has(m[1])) continue;
  let rec; try { rec = JSON.parse(fs.readFileSync(path.join(ARCH, f), 'utf8')); } catch (e) { continue; }
  const x = dayFacts(rec);
  if (!x) { unsettled[m[1]] = (unsettled[m[1]] || 0) + 1; continue; }
  x.variant = m[2]; if (!byV.has(m[2])) byV.set(m[2], []); byV.get(m[2]).push(x); dates.add(m[1]);
}
const D = [...dates].sort();
const rows = [...byV.entries()].map(([v, days]) => ({ v, fam: famOf(v), days, s: summarize(days) }));

// ---------- report ----------
const usd = (n) => (n == null || Number.isNaN(n) ? '—' : (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US'));
const pct = (a, b) => (b ? `${Math.round(100 * a / b)}%` : '—');
const HEAD = '| Variant | Days | Days ending with a positive floor | Avg end-of-day floor | Time with floor >= 0 | Avg intraday floor | W : L | Net | Avg/day | Worst day | Max drawdown | Opens/day | Covered | Median minutes to cover | Uncovered at close/day | Opens refused by the cap/day |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|';
const line = (r) => { const s = r.s; return `| ${r.v} | ${s.days} | ${s.endFloorPos} of ${s.traded} (${pct(s.endFloorPos, s.traded)}) | ${usd(s.endFloorAvg)} | ${s.intradayNonNeg == null ? '—' : Math.round(100 * s.intradayNonNeg) + '%'} | ${usd(s.intradayFloorAvg)} | ${s.win} : ${s.loss} | ${usd(s.net)} | ${usd(s.avg)} | ${usd(s.worst)} | ${usd(s.maxDD)} | ${s.opensPerDay.toFixed(1)} | ${s.coveredShare == null ? '—' : Math.round(100 * s.coveredShare) + '%'} | ${s.coverMinMedian == null ? '—' : Math.round(s.coverMinMedian)} | ${s.uncoveredPerDay.toFixed(1)} | ${s.refusedPerDay.toFixed(1)} |`; };
const L = [`# Live review, every variant: ${FROM} .. ${TO}`, '',
  `${D.length} settled sessions (${D[0]} .. ${D[D.length - 1]})${EXCL.size ? `; excluded: ${[...EXCL].join(', ')}` : ''}. ${rows.length} variants. Simulated fills as recorded by the live engine. Rows are individual variants; nothing is averaged across a family or a width.`, '',
  'Order within every table: share of traded days ending with a positive floor, then the average end-of-day floor, then the net result.', ''];
const und = Object.entries(unsettled); if (und.length) L.push(`Runs without a priced settlement (left out): ${und.map(([d, n]) => `${d} x${n}`).join(', ')}.`, '');
L.push('## Every variant, ranked', '', HEAD, ...rank(rows).map(line), '');
const FAMS = [...new Set(rows.map((r) => r.fam))].sort((a, b) => (parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10)) || (a < b ? -1 : 1));
L.push('## One table per family', '');
for (const f of FAMS) L.push(`### ${f}`, '', HEAD, ...rank(rows.filter((r) => r.fam === f)).map(line), '');
// where the result came from (covered pairs / uncovered opens / hedges) and what the covers did
const SRC_HEAD = '| Variant | Net | Covered pairs | Pairs settled | Pairs that settled at a loss | The same opens held alone | Cover effect | Covers that helped | Covers that cost | Left uncovered at the close | Of those, winners | Uncovered settled | Hedges settled |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|';
const srcLine = (r) => { const s = r.s, x = s.src || {}; return `| ${r.v} | ${usd(s.net)} | ${x.pairN || 0} | ${usd(x.pair || 0)} | ${x.pairLossN || 0} | ${x.pairN ? usd(x.held) : '—'} | ${x.pairN ? usd(x.pair - x.held) : '—'} | ${x.pairN ? `${x.helpN} (${usd(x.help)})` : '—'} | ${x.pairN ? `${x.costN} (${usd(x.cost)})` : '—'} | ${x.uncN || 0} | ${x.uncWinN || 0} | ${usd(x.unc || 0)} | ${x.hedgeN ? usd(x.hedge) : '—'} |`; };
L.push('## Where each result came from', '', '"Cover effect" = what the covered pairs settled at, minus what the same opens would have settled at with no cover (same recorded legs, cost and settle). A subset view, not a re-run.', '');
for (const f of FAMS) L.push(`### ${f}`, '', SRC_HEAD, ...rank(rows.filter((r) => r.fam === f)).map(srcLine), '');
L.push('## Result by day ($, settled)', '', `| Variant | ${D.map((d) => d.slice(5)).join(' | ')} |`, `|---|${D.map(() => '---').join('|')}|`);
for (const r of rank(rows)) { const by = Object.fromEntries(r.days.map((x) => [x.date, x.terminal])); L.push(`| ${r.v} | ${D.map((d) => (by[d] == null ? '·' : Math.round(by[d]).toLocaleString('en-US'))).join(' | ')} |`); }
L.push('');
const md = arg('--md'), js = arg('--json');
if (md) { fs.writeFileSync(md, L.join('\n') + '\n'); console.log('wrote', md); } else console.log(L.join('\n'));
if (js) fs.writeFileSync(js, JSON.stringify({ from: FROM, to: TO, dates: D, excluded: [...EXCL], rows: rows.map((r) => ({ v: r.v, fam: r.fam, s: r.s, days: r.days.map((x) => ({ date: x.date, terminal: x.terminal, endFloor: Math.round(x.endFloor), opens: x.opens, covered: x.covered, refused: x.refused })) })) }));
