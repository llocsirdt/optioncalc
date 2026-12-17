'use strict';
// AGGREGATED-ANALYSIS ROWS: the data for the study (2026-12-16).
//
// The table is built on REGULAR-SESSION 1-minute candles only (persistence/candle-analyzer.js filters to 09:30-15:59 ET
// for every symbol), so the series runs from one day's 15:59 straight into the next day's 09:30.
//   /NQ 1m   ~/Downloads/Dataset_NQ_1min_2022_2025.csv (Kaggle; END-labelled, shifted back one minute to start labels;
//            back-adjusted continuous; 2022-12-27 .. 2025-12-11)  +  signal-lab-data/raw-1m/NQ-*.json (2026-07-20 ..)
//   NDX      loadNDX() 5m bars and the official settle, for pricing: strikes and the settle are NDX, signals are /NQ.
// The two are joined per day by the day's basis: the median of (/NQ 1m close - NDX 5m close) at the same minute.
// Everything downstream works in /NQ prices with the NDX settle moved by that basis.
//
// load() -> { c1: [{ day, m, open, high, low, close }], days: [{ d, s, e, basis, settle, open, warm, n }] }
//   s / e = first / last index of the day's rows in c1.  warm = false on the first day of a data segment (the 15m
//   bands there still read the other side of a months-long hole) — such a day feeds the indicators but is not traded.
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..', '..');
const { loadNDX, utcToEt } = require('./load');

function load({ minBars = 380 } = {}) {
  const by = new Map();
  const push = (day, m, o, h, l, c) => { if (m < 570 || m >= 960) return; if (!by.has(day)) by.set(day, new Map()); by.get(day).set(m, { day, m, open: o, high: h, low: l, close: c }); };
  const csv = path.join(os.homedir(), 'Downloads', 'Dataset_NQ_1min_2022_2025.csv');
  if (fs.existsSync(csv)) {
    for (const l of fs.readFileSync(csv, 'utf8').split('\n')) {
      const x = l.match(/^(\d+)\/(\d+)\/(\d+) (\d+):(\d+),([\d.]+),([\d.]+),([\d.]+),([\d.]+)/); if (!x) continue;
      push(`${x[3]}-${x[1].padStart(2, '0')}-${x[2].padStart(2, '0')}`, +x[4] * 60 + +x[5] - 1, +x[6], +x[7], +x[8], +x[9]);
    }
  }
  const dir = path.join(ROOT, 'signal-lab-data', 'raw-1m');
  for (const f of fs.readdirSync(dir).filter((f) => /^NQ-\d{4}-\d\d-\d\d\.json$/.test(f))) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const c of j.candles || []) { const { d, m } = utcToEt(c.datetime); push(d, m, c.open, c.high, c.low, c.close); }
  }
  const ndx = new Map(loadNDX().map((x) => [x.d, x]));
  const c1 = [], days = [];
  let prevDate = null;
  for (const d of [...by.keys()].sort()) {
    const rows = [...by.get(d).values()].sort((a, b) => a.m - b.m);
    if (rows.length < 200) continue;                                   // a broken day: leave it out of the series
    const s = c1.length; for (const r of rows) c1.push(r); const e = c1.length - 1;
    const nd = ndx.get(d);
    let basis = null;
    if (nd) { const byM = by.get(d), diffs = []; for (const b of nd.bars) { const q = byM.get(b.m + 4); if (q) diffs.push(q.close - b.c); }
      if (diffs.length >= 30) { diffs.sort((a, b) => a - b); basis = diffs[diffs.length >> 1]; } }
    const gapDays = prevDate ? (Date.parse(d) - Date.parse(prevDate)) / 864e5 : 999;
    days.push({ d, s, e, n: rows.length, basis, settle: nd && basis != null ? nd.settle + basis : null, ndxSettle: nd ? nd.settle : null,
      open: rows[0].open, warm: gapDays <= 5, full: rows.length >= minBars && rows[0].m === 570 && rows[rows.length - 1].m === 959 && !!nd && nd.full && basis != null });
    prevDate = d;
  }
  return { c1, days };
}
module.exports = { load };

if (require.main === module) {
  const { c1, days } = load();
  const ok = days.filter((x) => x.full && x.warm);
  console.log(`${c1.length} regular-session 1m candles, ${days.length} days (${days[0].d} .. ${days[days.length - 1].d}); tradeable (full, warmed up, NDX joined): ${ok.length}`);
  const byY = {}; for (const x of ok) byY[x.d.slice(0, 4)] = (byY[x.d.slice(0, 4)] || 0) + 1; console.log(JSON.stringify(byY));
  const b = days.filter((x) => x.basis != null).map((x) => x.basis); console.log('basis (NQ - NDX): min', Math.min(...b).toFixed(0), 'max', Math.max(...b).toFixed(0));
}
