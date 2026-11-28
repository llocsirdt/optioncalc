#!/usr/bin/env node
'use strict';
// LIVE OPEN-WINDOW COUNTERFACTUALS (2026-11-28). The backtest rejected stop-trading rules (2026-09-10 gates,
// 2026-09-17 floor protection) and late starts (2026-10-23), but its cover fills are optimistic (2026-11-28
// cover-fill finding), which is exactly what flatters "keep opening". This asks the same questions of the LIVE
// records: keep only the positions a rule would have opened and sum their REAL settled P&L (eod_settlement pnl).
// Rules (each judged in real time, no hindsight):
//   all          every position (= the live result)
//   start HH:MM  only positions opened at/after HH:MM
//   stop HH:MM   only positions opened before HH:MM
//   floor>=k*W   stop opening once the rebuilt book floor first reaches k x width x 100 (k = 0, 0.5, 1)
// Hedges (raise / wing / fly / offset) are kept when opened inside the window, like any other position.
// CAVEAT: a subset of real trades is not a re-run. Dropping a position changes nothing else in the record, but
// live would have acted differently afterwards (no governor room used, other strikes free, no hedges bought for
// it). Every $ here is a real settled pnl; only the selection is counterfactual.
// Usage: node scripts/candle-spread/analyze-live-open-windows.js FROM TO [--variants a,b] [--md out.md]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const RC = require(path.join(ROOT, 'server/src/candle-spread/risk-curve'));
const argv = process.argv.slice(2);
const [FROM, TO] = argv;
const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const ONLY = (arg('--variants') || '').split(',').filter(Boolean);
const MD = arg('--md');
const ARCH = path.join(ROOT, 'candle-spread-archive');
const etMin = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return (+p.hour % 24) * 60 + +p.minute; };
const widthOf = (v) => { const m = /^v\d+[a-z]*-(\d+)/.exec(v); return m ? +m[1] : 10; };
const RULES = [['all'], ['start', 600], ['start', 630], ['start', 660], ['stop', 780], ['stop', 840], ['stop', 900], ['floor', 0], ['floor', 0.5], ['floor', 1]];
const label = ([k, x]) => k === 'all' ? 'all (live)' : k === 'floor' ? `stop at floor>=${x}W` : `${k} ${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
const by = {};
for (const f of fs.readdirSync(ARCH)) {
  const m = /^NDX_(\d{4}-\d{2}-\d{2})_\1_(.+)\.json$/.exec(f);
  if (!m || m[1] < FROM || m[1] > TO || (ONLY.length && !ONLY.includes(m[2]))) continue;
  let r; try { r = JSON.parse(fs.readFileSync(path.join(ARCH, f), 'utf8')); } catch (e) { continue; }
  const st = [...(r.events || [])].reverse().find((e) => e.type === 'eod_settlement');
  if (!st) continue;
  const pos = (r.state.positions || []).filter((p) => p && p.filled && p.legs);
  if (!pos.length) continue;
  const pnl = Object.fromEntries((st.positions || []).map((x) => [x.id, x.pnl || 0]));
  const fa = (p) => p.fillEpoch || p.openEpoch || p.placedEpoch, ca = (p) => p.coverFilledAt || p.coverEpoch;
  const W = widthOf(m[2]);
  // first minute the book floor reaches each threshold (real time, from recorded fills)
  const start = Math.min(...pos.map(fa)), end = Date.parse(m[1] + 'T21:00:00Z');
  const firstAt = {};
  for (let t = start; t <= end; t += 60000) {
    const b = pos.filter((p) => fa(p) <= t).map((p) => ({ ...p, covered: !!(p.covered && ca(p) && ca(p) <= t) }));
    const fl = RC.bookFloor(b, null, 10);
    for (const k of [0, 0.5, 1]) if (firstAt[k] == null && fl >= k * W * 100) firstAt[k] = t;
  }
  const row = (by[m[2]] = by[m[2]] || { days: 0, r: RULES.map(() => ({ tot: 0, win: 0, traded: 0 })) });
  row.days++;
  RULES.forEach(([k, x], i) => {
    const keep = pos.filter((p) => {
      const t = fa(p);
      if (k === 'all') return true;
      if (k === 'start') return etMin(t) >= x;
      if (k === 'stop') return etMin(t) < x;
      return firstAt[x] == null || t <= firstAt[x];
    });
    const s = keep.reduce((a, p) => a + (pnl[p.id] || 0), 0);
    row.r[i].tot += s; if (keep.length) row.r[i].traded++; if (s > 0) row.r[i].win++;
  });
}
const usd = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const names = Object.keys(by).sort((a, b) => by[b].r[0].tot - by[a].r[0].tot);
const out = [`# Live open-window counterfactuals: ${FROM} .. ${TO}`, '',
  'Real settled P&L of the positions each rule would have opened (subset of the live record, not a re-run; see the script header).', '',
  `| variant | days | ${RULES.map(label).join(' | ')} |`, `|---|---|${RULES.map(() => '---').join('|')}|`];
const fleet = RULES.map(() => 0);
for (const v of names) {
  const R = by[v];
  out.push(`| ${v} | ${R.days} | ${R.r.map((x, i) => { fleet[i] += x.tot; return `${usd(x.tot)} (${x.win}W)`; }).join(' | ')} |`);
}
out.push(`| **fleet** | | ${fleet.map(usd).join(' | ')} |`);
const md = out.join('\n') + '\n';
if (MD) { fs.writeFileSync(MD, md); console.log(`wrote ${MD}`); } else process.stdout.write(md);
