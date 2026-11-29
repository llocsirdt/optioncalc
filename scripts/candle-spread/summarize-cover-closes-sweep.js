#!/usr/bin/env node
'use strict';
// Summarize the 1m-close cover dwell sweep (runDay5m opts.coverFillCloses, 2026-11-28).
// Reads the three build-backtest-baselines --tag arms (ctl, cfc1, cfc2) on the combined dataset. Prints, per variant:
//   - the 1m days only (the only days the flag can act on): avg/day, win %, worst day, from the per-date CSV rows;
//   - the whole history (non-1m days are byte-identical across arms): avg/day, end floor, locked %, maxDD30, from the
//     aggregate block of each CSV.
// Usage: node scripts/candle-spread/summarize-cover-closes-sweep.js [--md out.md]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const DIR = path.join(ROOT, 'server/src/candle-spread');
const ARMS = ['ctl', 'cfc1', 'cfc2'];
const argv = process.argv.slice(2);
const mdi = argv.indexOf('--md');
const E = require(path.join(ROOT, 'server/src/candle-spread/backtest/backtest-v6-5m'));
const days = E.load5mDays(path.join(ROOT, 'tests/backtest/backtest-data-5m-combined'));
E.attachSub1m(days, path.join(ROOT, 'signal-lab-data/raw-1m'));
const oneMin = new Set(days.filter((d) => d.has1m).map((d) => d.date));

function readCsv(tag) {
  const rows = fs.readFileSync((fs.existsSync(path.join(ROOT, 'data/sweeps/cover-fill-closes-2026-11-28', `backtest-baselines-combined-${tag}.csv`)) ? path.join(ROOT, 'data/sweeps/cover-fill-closes-2026-11-28', `backtest-baselines-combined-${tag}.csv`) : path.join(DIR, `backtest-baselines-combined-${tag}.csv`)), 'utf8').trim().split('\n').map((l) => l.split(','));
  const head = rows[0].slice(1);
  const agg = {}, daily = {};
  for (const r of rows.slice(1)) {
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(r[0])) daily[r[0]] = r.slice(1).map(Number);
    else agg[r[0].trim()] = r.slice(1);
  }
  return { head, agg, daily };
}
const C = Object.fromEntries(ARMS.map((a) => [a, readCsv(a)]));
const head = C.ctl.head;
const aggOf = (arm, label, j) => Number(C[arm].agg[label][j]);
const dates1m = Object.keys(C.ctl.daily).filter((d) => oneMin.has(d));
const lines = [];
lines.push(`# 1m-close cover dwell sweep (2026-11-28): coverFillCloses N=1 / N=2 vs the extreme-touch control`);
lines.push('');
lines.push(`Combined dataset, ${Object.keys(C.ctl.daily).length} days. Only the ${dates1m.length} days with 1m candles (${dates1m[0]} .. ${dates1m[dates1m.length - 1]}) can change; every other day is byte-identical across arms.`);
lines.push('Every number is read from the three build-backtest-baselines --tag CSVs (ctl, cfc1, cfc2). Nothing is derived beyond the 1m-day averages of the per-date rows.');
lines.push('');
lines.push('| variant | 1m days avg/day: ctl / N1 / N2 | 1m days win %: ctl / N1 / N2 | 1m days worst day: ctl / N1 / N2 | all days avg/day: ctl / N1 / N2 | end floor: ctl / N1 / N2 | locked %: ctl / N1 / N2 | maxDD30: ctl / N1 / N2 |');
lines.push('|---|---|---|---|---|---|---|---|');
for (let j = 0; j < head.length; j++) {
  const v = head[j];
  const per = ARMS.map((a) => dates1m.map((d) => C[a].daily[d][j]));
  const avg = per.map((x) => Math.round(x.reduce((s, y) => s + y, 0) / x.length));
  const win = per.map((x) => (100 * x.filter((y) => y > 0).length / x.length).toFixed(0));
  const worst = per.map((x) => Math.round(Math.min(...x)));
  const all = ARMS.map((a) => Math.round(aggOf(a, 'AVG terminal/day $', j)));
  const fl = ARMS.map((a) => Math.round(aggOf(a, 'AVG end-of-day floor $', j)));
  const lk = ARMS.map((a) => aggOf(a, 'LOCKED-FLOOR DAYS %', j));
  const dd = ARMS.map((a) => Math.round(aggOf(a, 'maxDD 30-day $', j)));
  lines.push(`| ${v} | ${avg.join(' / ')} | ${win.join(' / ')} | ${worst.join(' / ')} | ${all.join(' / ')} | ${fl.join(' / ')} | ${lk.join(' / ')} | ${dd.join(' / ')} |`);
}
const md = lines.join('\n') + '\n';
if (mdi >= 0) { fs.writeFileSync(argv[mdi + 1], md); console.log(`wrote ${argv[mdi + 1]}`); } else process.stdout.write(md);
