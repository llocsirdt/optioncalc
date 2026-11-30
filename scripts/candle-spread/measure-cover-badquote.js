#!/usr/bin/env node
'use strict';
// MEASURE THE COVER BAD-QUOTE REFUSALS AGAINST WHAT THE MARKET DID NEXT (2026-11-29, review items 2-4).
// For every cover-badquote, the SAME cover's next CLEAN look (a cover-dwell / cover-fill / cover-reprice / cover-rest /
// cover-giveup / cover-stall on the same position, no cover-restrike in between, within WINDOW seconds):
//   confirmed = the clean look priced it at or below refused mark + tol  -> the refused price was real (false refusal)
//   reverted  = the clean look is above refused mark + tol                -> the refused price was a dip (check right)
//   none      = no clean look in the window
// tol = max($0.10, 0.5% of width). By reason family. Real archived marks only.
// Usage: node scripts/candle-spread/measure-cover-badquote.js FROM TO [--window 180] [--md out.md]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..'), A = path.join(ROOT, 'candle-spread-archive');
const argv = process.argv.slice(2);
const [FROM, TO] = argv;
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const WINDOW = Number(arg('--window', 180)) * 1000, MD = arg('--md');
const fam = (r) => /further out of the money|further out of/.test(r) ? 'neighbour (cheapOutlier)'
  : /parity-fair/.test(r) ? 'parity-fair' : /not monotonic/.test(r) ? 'chain-not-monotonic'
    : /below zero/.test(r) ? 'below-zero' : /parity off/.test(r) ? 'parity off' : /% of/.test(r) ? 'ITM floor (% of W)' : 'other';
const widthOf = (v) => { const m = /^v\d+[a-z]*-(\d+)/.exec(v); return m ? +m[1] : 10; };
const CLEAN = new Set(['cover-dwell', 'cover-fill', 'cover-reprice', 'cover-rest', 'cover-giveup', 'cover-stall']);
const agg = {};
const bump = (k, f, v) => { const o = (agg[k] = agg[k] || { n: 0, confirmed: 0, reverted: 0, none: 0, gapSum: 0, gapN: 0, filledLater: 0 }); o[f] += v || 1; return o; };
for (const f of fs.readdirSync(A)) {
  const m = /^NDX_(\d{4}-\d{2}-\d{2})_\1_(.+)\.json$/.exec(f);
  if (!m || m[1] < FROM || m[1] > TO) continue;
  let r; try { r = JSON.parse(fs.readFileSync(path.join(A, f), 'utf8')); } catch (e) { continue; }
  const W = widthOf(m[2]), tol = Math.max(0.10, 0.005 * W);
  const byPos = {};
  for (const e of r.events || []) {
    const t = Date.parse(e.time);
    for (const d of e.decisions || []) {
      if (!d.positionId || !/^cover-/.test(d.action)) continue;
      (byPos[d.positionId] = byPos[d.positionId] || []).push({ t, a: d.action, mark: d.mark, reason: d.reason, fill: d.fillPrice });
    }
  }
  for (const seq of Object.values(byPos)) {
    seq.sort((x, y) => x.t - y.t);
    for (let i = 0; i < seq.length; i++) {
      const s = seq[i];
      if (s.a !== 'cover-badquote' || s.mark == null) continue;
      const k = fam(String(s.reason || ''));
      bump(k, 'n');
      let next = null;
      for (let j = i + 1; j < seq.length && seq[j].t - s.t <= WINDOW; j++) {
        if (seq[j].a === 'cover-restrike') break;
        if (CLEAN.has(seq[j].a) && seq[j].mark != null && seq[j].t > s.t) { next = seq[j]; break; }
      }
      if (!next) { bump(k, 'none'); continue; }
      const gap = next.mark - s.mark;
      bump(k, gap <= tol ? 'confirmed' : 'reverted'); bump(k, 'gapSum', gap); bump(k, 'gapN');
      if (seq.slice(i + 1).some((x) => x.a === 'cover-fill')) bump(k, 'filledLater');
    }
  }
}
const rows = Object.entries(agg).sort((a, b) => b[1].n - a[1].n);
const out = [`# Cover bad-quote refusals vs the next clean look, ${FROM} .. ${TO} (window ${WINDOW / 1000}s)`, '',
  '| reason | refusals | next clean look | confirmed (refused price was real) | reverted (dip; check right) | avg next - refused |', '|---|---|---|---|---|---|'];
for (const [k, o] of rows) {
  const seen = o.confirmed + o.reverted;
  out.push(`| ${k} | ${o.n} | ${seen} | ${o.confirmed} (${seen ? Math.round(100 * o.confirmed / seen) : 0}%) | ${o.reverted} (${seen ? Math.round(100 * o.reverted / seen) : 0}%) | ${o.gapN ? (o.gapSum / o.gapN).toFixed(2) : '-'} |`);
}
const md = out.join('\n') + '\n';
if (MD) { fs.writeFileSync(MD, md); console.log(`wrote ${MD}`); } else process.stdout.write(md);
