#!/usr/bin/env node
'use strict';
// LIVE W/L GRID (2026-11-28): one row per strategy, one column per trading day, W = settled positive that day, L = settled
// negative, 0 = settled flat (no trades or exactly zero), · = no run that day. Last column W:L. Rows ordered by W, then by
// fewer L. Values are each run's eod_settlement terminalPnl (real). Also writes a family-similarity table: for each width
// and shape, how often two families' daily results have the same sign, and their correlation.
// Usage: node scripts/candle-spread/live-wl-grid.js FROM TO [--md out.md]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..'), A = path.join(ROOT, 'candle-spread-archive');
const [FROM, TO] = process.argv.slice(2);
const mdi = process.argv.indexOf('--md');
const daily = {}, dates = new Set();
for (const f of fs.readdirSync(A)) {
  const m = /^NDX_(\d{4}-\d{2}-\d{2})_\1_(.+)\.json$/.exec(f);
  if (!m || m[1] < FROM || m[1] > TO) continue;
  let r; try { r = JSON.parse(fs.readFileSync(path.join(A, f), 'utf8')); } catch (e) { continue; }
  const st = [...(r.events || [])].reverse().find((e) => e.type === 'eod_settlement');
  if (!st || st.terminalPnl == null) continue;
  (daily[m[2]] = daily[m[2]] || {})[m[1]] = st.terminalPnl; dates.add(m[1]);
}
const D = [...dates].sort();
const rows = Object.keys(daily).map((v) => {
  const cells = D.map((d) => (daily[v][d] == null ? '·' : daily[v][d] > 0 ? 'W' : daily[v][d] < 0 ? 'L' : '0'));
  const net = D.reduce((t, d) => t + (daily[v][d] || 0), 0);
  return { v, cells, net, w: cells.filter((c) => c === 'W').length, l: cells.filter((c) => c === 'L').length, n: cells.filter((c) => c !== '·').length };
}).map((r) => ({ ...r, ratio: r.w + r.l ? r.w / (r.w + r.l) : 0 }))
  .sort((a, b) => b.ratio - a.ratio || b.w - a.w || b.net - a.net || a.v.localeCompare(b.v));
const usd = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const out = [`# Live W/L by day, ${FROM} .. ${TO}`, '', 'W = closed positive, L = closed negative, 0 = flat, · = not running that day.',
  'ORDER: win ratio W / (W + L) highest first, so strategies with fewer days of data rank fairly (flat 0 days and days not running are left out of the ratio); ties broken by more wins, then by higher net $, then by name. Net $ = sum of the settled daily P&L over the days shown.', '',
  `| strategy | W:L (net $) | win % | ${D.map((d) => d.slice(5)).join(' | ')} |`, `|---|---|---|${D.map(() => ':-:').join('|')}|`];
for (const r of rows) out.push(`| ${r.v} | ${r.w}:${r.l} (${usd(r.net)}) | ${Math.round(100 * r.ratio)}% | ${r.cells.join(' | ')} |`);
// family similarity per width/shape: v0..v9 (+v9 feature twins) at the same suffix
const fam = (v) => /^(v\d+[a-z]*)-(.*)$/.exec(v);
const groups = {};
for (const v of Object.keys(daily)) { const m = fam(v); if (m) (groups[m[2]] = groups[m[2]] || []).push(m[1]); }
const sim = ['', '## Family similarity (same width and shape): same-sign days and correlation of daily P&L', '',
  '| shape | pair | days | same sign | correlation |', '|---|---|---|---|---|'];
for (const shape of Object.keys(groups).sort()) {
  const fs2 = groups[shape].filter((f) => /^v[0-9]$/.test(f)).sort();
  for (let i = 0; i < fs2.length; i++) for (let j = i + 1; j < fs2.length; j++) {
    const a = daily[`${fs2[i]}-${shape}`], b = daily[`${fs2[j]}-${shape}`];
    const ds = Object.keys(a).filter((d) => d in b);
    if (ds.length < 10) continue;
    const x = ds.map((d) => a[d]), y = ds.map((d) => b[d]);
    const mx = x.reduce((s, q) => s + q, 0) / x.length, my = y.reduce((s, q) => s + q, 0) / y.length;
    const cov = x.reduce((s, q, k) => s + (q - mx) * (y[k] - my), 0), vx = x.reduce((s, q) => s + (q - mx) ** 2, 0), vy = y.reduce((s, q) => s + (q - my) ** 2, 0);
    const same = ds.filter((d) => Math.sign(a[d]) === Math.sign(b[d])).length;
    sim.push(`| ${shape} | ${fs2[i]} / ${fs2[j]} | ${ds.length} | ${same}/${ds.length} | ${(cov / Math.sqrt(vx * vy)).toFixed(2)} |`);
  }
}
const md = out.concat(sim).join('\n') + '\n';
if (mdi >= 0) { fs.writeFileSync(process.argv[mdi + 1], md); console.log(`wrote ${process.argv[mdi + 1]}`); } else process.stdout.write(md);
