#!/usr/bin/env node
'use strict';
/**
 * COMPARE SWEEP ARMS against a control baselines CSV (build-backtest-baselines' summary CSV, aggregate block on top).
 * Risk / floor first (feedback: score on floor + locked days + drawdown before P&L), ONE ROW PER STRATEGY — never a
 * family or width average. Default rows: every governed v0-v9 shape (vX-W and vX-W-cATM; the -unc twins are excluded:
 * they exist to show what the cap costs).
 *
 * Usage: node scripts/candle-spread/compare-baseline-arms.js --control <csv> --arm name=<csv> [--arm name=<csv> ...]
 *          [--variants all|governed|<regex>] [--md out.md]
 * "better on floor+locked+DD" = avg end-of-day floor higher AND locked-floor days % higher AND maxDD 30-day shallower
 * than the control, all three together.
 */
const fs = require('fs');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const arms = argv.map((a, i) => (a === '--arm' ? argv[i + 1] : null)).filter(Boolean).map((s) => { const [n, f] = s.split('='); return { name: n, file: f }; });
const CONTROL = arg('--control');
const SEL = arg('--variants', 'governed');
const MD = arg('--md');
if (!CONTROL || !arms.length) { console.error('need --control <csv> and at least one --arm name=<csv>'); process.exit(2); }

function readAgg(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const head = lines[0].split(',');
  const rows = {};
  for (let i = 1; i < lines.length && lines[i].trim() !== ''; i++) {
    const c = lines[i].split(',');
    rows[c[0]] = Object.fromEntries(head.slice(1).map((v, j) => [v, c[j + 1]]));
  }
  return { names: head.slice(1), rows };
}
const num = (x) => (x == null || x === '' ? null : Number(String(x).replace('%', '')));
const ctl = readAgg(CONTROL);
const A = arms.map((a) => ({ ...a, d: readAgg(a.file) }));
const pick = (n) => (SEL === 'all' ? true : SEL === 'governed' ? /^v[0-9]-\d+(-cATM)?$/.test(n) : new RegExp(SEL).test(n));
const names = ctl.names.filter(pick).filter((n) => A.every((a) => a.d.names.includes(n)));
const M = [
  ['avg/day', 'AVG terminal/day $'], ['EOD floor', 'AVG end-of-day floor $'], ['locked %', 'LOCKED-FLOOR DAYS %'],
  ['win %', 'WIN %'], ['worst day', 'WORST single day $'], ['maxDD30', 'maxDD 30-day $'], ['opens/day', 'opens/day'],
];
const get = (d, n, row) => num(d.rows[row] && d.rows[row][n]);
const money = (n) => (n == null ? '—' : (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US'));
const fmt = (k, v) => (v == null ? '—' : /%/.test(k) ? `${v}` : k === 'opens/day' ? `${v}` : money(v));
const L = [];
L.push(`Control: ${CONTROL}`);
for (const a of A) L.push(`Arm ${a.name}: ${a.file}`);
L.push('');
// One row per strategy; each cell reads "control | arm1 / arm2 / ..." in the --arm order.
const short = (k, v) => (v == null ? '—' : /%/.test(k) || k === 'opens/day' ? `${v}` : `${Math.round(v)}`);
L.push(`Cells: control | ${A.map((a) => a.name).join(' / ')}. $ figures in dollars.`);
L.push('');
L.push(`| variant | ${M.map((m) => m[0]).join(' | ')} |`);
L.push(`|---|${M.map(() => '---').join('|')}|`);
const tally = Object.fromEntries(A.map((a) => [a.name, { all3: 0, floor: 0, locked: 0, dd: 0, worst: 0, avg: 0, win: 0, n: 0 }]));
for (const n of names) {
  const c = Object.fromEntries(M.map((m) => [m[0], get(ctl, n, m[1])]));
  const vs = A.map((a) => Object.fromEntries(M.map((m) => [m[0], get(a.d, n, m[1])])));
  L.push(`| ${n} | ${M.map((m) => `${short(m[0], c[m[0]])} \\| ${vs.map((v) => short(m[0], v[m[0]])).join(' / ')}`).join(' | ')} |`);
  A.forEach((a, i) => {
    const v = vs[i], t = tally[a.name]; t.n++;
    const fl = v['EOD floor'] > c['EOD floor'], lk = v['locked %'] > c['locked %'], dd = v.maxDD30 > c.maxDD30;
    if (fl) t.floor++; if (lk) t.locked++; if (dd) t.dd++; if (fl && lk && dd) t.all3++;
    if (v['worst day'] > c['worst day']) t.worst++; if (v['avg/day'] > c['avg/day']) t.avg++; if (v['win %'] > c['win %']) t.win++;
  });
}
L.push('');
L.push('| arm | variants | better EOD floor | better locked % | better maxDD30 | better on ALL THREE | better worst day | better win % | better avg/day |');
L.push('|---|---|---|---|---|---|---|---|---|');
for (const a of A) { const t = tally[a.name]; L.push(`| ${a.name} | ${t.n} | ${t.floor} | ${t.locked} | ${t.dd} | ${t.all3} | ${t.worst} | ${t.win} | ${t.avg} |`); }
const md = L.join('\n') + '\n';
if (MD) { fs.writeFileSync(MD, md); console.log(`wrote ${MD}`); } else process.stdout.write(md);
