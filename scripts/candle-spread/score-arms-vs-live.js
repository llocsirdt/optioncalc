#!/usr/bin/env node
'use strict';
// Score build-backtest-baselines --tag arms against LIVE on the days both cover (2026-11-28). Per variant and day: the
// live terminal (eod_settlement terminalPnl from candle-spread-archive) vs each arm's per-date CSV row. Reports the
// totals, the mean absolute daily gap, and the same-sign rate, per arm. Real live numbers; the arms are backtests.
// Usage: node scripts/candle-spread/score-arms-vs-live.js --arms ctl,cfc1,cfc2 --from 2026-10-14 --to 2026-11-27
//          [--variants a,b] [--md out.md]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const ARMS = arg('--arms', 'ctl,cfc1,cfc2').split(','), FROM = arg('--from'), TO = arg('--to');
const ONLY = (arg('--variants', '') || '').split(',').filter(Boolean), MD = arg('--md');
const iso = (us) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(us); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null; };
const csv = (tag) => {
  const rows = fs.readFileSync((fs.existsSync(path.join(ROOT, arg('--dir', 'server/src/candle-spread'), `backtest-baselines-combined-${tag}.csv`)) ? path.join(ROOT, arg('--dir', 'server/src/candle-spread'), `backtest-baselines-combined-${tag}.csv`) : path.join(ROOT, `server/src/candle-spread/backtest-baselines-combined-${tag}.csv`)), 'utf8').trim().split('\n').map((l) => l.split(','));
  const head = rows[0].slice(1), daily = {};
  for (const r of rows.slice(1)) { const d = iso(r[0]); if (d) daily[d] = Object.fromEntries(head.map((v, j) => [v, Number(r[j + 1])])); }
  return daily;
};
const B = Object.fromEntries(ARMS.map((a) => [a, csv(a)]));
const live = {};
for (const f of fs.readdirSync(path.join(ROOT, 'candle-spread-archive'))) {
  const m = /^NDX_(\d{4}-\d{2}-\d{2})_\1_(.+)\.json$/.exec(f);
  if (!m || m[1] < FROM || m[1] > TO || (ONLY.length && !ONLY.includes(m[2]))) continue;
  let r; try { r = JSON.parse(fs.readFileSync(path.join(ROOT, 'candle-spread-archive', f), 'utf8')); } catch (e) { continue; }
  const st = [...(r.events || [])].reverse().find((e) => e.type === 'eod_settlement');
  if (!st || st.terminalPnl == null) continue;
  (live[m[2]] = live[m[2]] || {})[m[1]] = st.terminalPnl;
}
const usd = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const out = [`# Backtest arms vs live, ${FROM} .. ${TO} (days present in both)`, '',
  `| variant | days | live | ${ARMS.map((a) => `bt ${a}`).join(' | ')} | ${ARMS.map((a) => `mean abs gap ${a}`).join(' | ')} | ${ARMS.map((a) => `same sign ${a}`).join(' | ')} |`,
  `|---|---|---|${ARMS.map(() => '---').join('|')}|${ARMS.map(() => '---').join('|')}|${ARMS.map(() => '---').join('|')}|`];
const fleet = { live: 0, n: 0, bt: Object.fromEntries(ARMS.map((a) => [a, 0])), gap: Object.fromEntries(ARMS.map((a) => [a, 0])), same: Object.fromEntries(ARMS.map((a) => [a, 0])) };
const closer = Object.fromEntries(ARMS.map((a) => [a, 0]));
for (const v of Object.keys(live).sort()) {
  const ds = Object.keys(live[v]).filter((d) => ARMS.every((a) => B[a][d] && B[a][d][v] != null)).sort();
  if (!ds.length) continue;
  const L = ds.reduce((s, d) => s + live[v][d], 0);
  const bt = {}, gap = {}, same = {};
  for (const a of ARMS) {
    bt[a] = ds.reduce((s, d) => s + B[a][d][v], 0);
    gap[a] = ds.reduce((s, d) => s + Math.abs(B[a][d][v] - live[v][d]), 0) / ds.length;
    same[a] = ds.filter((d) => Math.sign(B[a][d][v]) === Math.sign(live[v][d])).length;
    fleet.bt[a] += bt[a]; fleet.gap[a] += gap[a] * ds.length; fleet.same[a] += same[a];
  }
  fleet.live += L; fleet.n += ds.length;
  const best = ARMS.reduce((x, a) => (gap[a] < gap[x] ? a : x), ARMS[0]); closer[best]++;
  out.push(`| ${v} | ${ds.length} | ${usd(L)} | ${ARMS.map((a) => usd(bt[a])).join(' | ')} | ${ARMS.map((a) => usd(gap[a])).join(' | ')} | ${ARMS.map((a) => `${same[a]}/${ds.length}`).join(' | ')} |`);
}
out.push(`| **fleet** | ${fleet.n} | ${usd(fleet.live)} | ${ARMS.map((a) => usd(fleet.bt[a])).join(' | ')} | ${ARMS.map((a) => usd(fleet.gap[a] / fleet.n)).join(' | ')} | ${ARMS.map((a) => `${(100 * fleet.same[a] / fleet.n).toFixed(1)}%`).join(' | ')} |`);
out.push('', `Smallest mean abs daily gap (variants): ${ARMS.map((a) => `${a} ${closer[a]}`).join(', ')}`);
const md = out.join('\n') + '\n';
if (MD) { fs.writeFileSync(MD, md); console.log(`wrote ${MD}`); } else process.stdout.write(md);
