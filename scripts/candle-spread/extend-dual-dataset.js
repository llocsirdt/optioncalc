#!/usr/bin/env node
'use strict';
/**
 * extend-dual-dataset.js — append new trading days to the dual (/NQ 24h signal + NDX pricing) 2026 dataset and link
 * them into the combined set that the baselines and sweeps run on (2026-11-28).
 *
 * 1. Rebuild the WHOLE dual set into a temp dir with build-dual-dataset.js (the builder that made the committed files).
 * 2. GUARD: every day already in backtest-data-5m-2026 must come back byte-identical, or nothing is written. (59/59 on
 *    2026-11-28. day-builder.js is NOT used: its window is 09:35-16:00, the dataset's is 09:30-15:55 plus the
 *    settles.json 16:00 bar.)
 * 3. Copy the new days in --from..--to, symlink each into backtest-data-5m-combined, and add the official 16:00
 *    close to both settles.json files from the live run archive (eod_settlement settle, the real close every
 *    variant settled at). A day with no archived settle is still added (it settles at its last bar) and is listed.
 *
 * Usage: node scripts/candle-spread/extend-dual-dataset.js --from 2026-10-08 --to 2026-11-27 [--dry]
 */
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const DUAL = path.join(ROOT, 'tests', 'backtest', 'backtest-data-5m-2026');
const COMB = path.join(ROOT, 'tests', 'backtest', 'backtest-data-5m-combined');
const ARCH = path.join(ROOT, 'candle-spread-archive');
const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const FROM = arg('--from'), TO = arg('--to'), DRY = argv.includes('--dry');
if (!FROM || !TO) { console.error('usage: --from YYYY-MM-DD --to YYYY-MM-DD [--dry]'); process.exit(2); }

const settleOf = (date) => {
  for (const f of fs.readdirSync(ARCH)) {
    if (!f.startsWith(`NDX_${date}_${date}_`)) continue;
    try {
      const r = JSON.parse(fs.readFileSync(path.join(ARCH, f), 'utf8'));
      const st = [...(r.events || [])].reverse().find((e) => e.type === 'eod_settlement');
      const s = (st && st.settle) || (r.state && r.state.sessionClose);
      if (s > 0) return s;
    } catch (e) { /* next file */ }
  }
  return null;
};
const writeSettles = (file, add) => {
  const cur = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const [k, v] of Object.entries(add)) if (cur[k] == null) cur[k] = v;
  const keys = Object.keys(cur).sort();
  fs.writeFileSync(file, '{\n' + keys.map((k) => `"${k}": ${cur[k]}`).join(',\n') + '\n}\n');
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dual-extend-'));
execFileSync(process.execPath, [path.join(__dirname, 'build-dual-dataset.js'), '--out', tmp], { stdio: ['ignore', 'ignore', 'inherit'] });
// FROZEN NDX TAIL (early closes). On 2026-11-27 (13:00 close) the NDX capture kept printing 26,726.3882 (the official
// close) until 14:15, while /NQ kept moving. Left in, the backtest would open and work positions against a dead index
// for 75 minutes, which live's tradability gate exists to stop. A trailing run of >= 3 bars whose px is flat at the
// previous close is dropped; the settles.json 16:00 bar still carries the close. A no-op on every normal day, and
// applied to the rebuild BEFORE the guard so a trimmed day still compares identical.
const trimmed = [];
for (const f of fs.readdirSync(tmp).filter((x) => x.endsWith('.json') && x.startsWith('backtest-'))) {
  const fp = path.join(tmp, f), arr = JSON.parse(fs.readFileSync(fp, 'utf8'));
  let k = arr.length;
  while (k > 1) {
    const b = arr[k - 1].px, prev = arr[k - 2].px;
    if (!b || !prev || !(b.open === b.high && b.high === b.low && b.low === b.close && b.close === prev.close)) break;
    k--;
  }
  if (arr.length - k >= 3) { fs.writeFileSync(fp, JSON.stringify(arr.slice(0, k))); trimmed.push(`${f.slice(13, 23)} (-${arr.length - k} bars)`); }
}
if (trimmed.length) console.log(`frozen NDX tail trimmed: ${trimmed.join(', ')}`);
const existing = fs.readdirSync(DUAL).filter((f) => /^backtest-NDX-\d{4}-\d{2}-\d{2}\.json$/.test(f));
const bad = existing.filter((f) => !fs.existsSync(path.join(tmp, f)) || !fs.readFileSync(path.join(tmp, f)).equals(fs.readFileSync(path.join(DUAL, f))));
if (bad.length) { console.error(`GUARD FAILED: ${bad.length} committed day(s) did not rebuild identically: ${bad.join(', ')}`); process.exit(1); }
console.log(`guard: ${existing.length}/${existing.length} committed days rebuild byte-identical`);

const fresh = fs.readdirSync(tmp).filter((f) => { const d = (/(\d{4}-\d{2}-\d{2})/.exec(f) || [])[1]; return d && d >= FROM && d <= TO; }).sort();
const settles = {}, added = [], noSettle = [], linked = [];
for (const f of fresh) {
  const d = /(\d{4}-\d{2}-\d{2})/.exec(f)[1];
  const isNew = !existing.includes(f);
  const changed = !isNew && !DRY && !fs.readFileSync(path.join(tmp, f)).equals(fs.readFileSync(path.join(DUAL, f)));
  if ((isNew || changed) && !DRY) fs.copyFileSync(path.join(tmp, f), path.join(DUAL, f));
  const link = path.join(COMB, f.replace(/^backtest-NDX-/, "backtest-NQ-"));   // combined links are named backtest-NQ-<date> so the set sorts by date
  if (!fs.existsSync(link)) { if (!DRY) fs.symlinkSync(`../backtest-data-5m-2026/${f}`, link); linked.push(d); }
  const s = settleOf(d);
  if (s) settles[d] = s; else noSettle.push(d);
  if (isNew) added.push(d);
}
if (!DRY) { writeSettles(path.join(DUAL, 'settles.json'), settles); writeSettles(path.join(COMB, 'settles.json'), settles); }
console.log(`${DRY ? '[dry] ' : ''}new day files: ${added.length} (${added[0] || '-'} .. ${added[added.length - 1] || '-'})`);
console.log(`${DRY ? '[dry] ' : ''}linked into combined: ${linked.length}: ${linked.join(' ')}`);
console.log(`official closes found: ${Object.keys(settles).length}`);
if (noSettle.length) console.log(`NO ARCHIVED SETTLE (these settle at their last bar): ${noSettle.join(', ')}`);
fs.rmSync(tmp, { recursive: true, force: true });
