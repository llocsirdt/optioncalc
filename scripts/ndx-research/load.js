'use strict';
// NDX-research data loaders (2026-11-30). Every study day as RTH 5m bars labelled by START minute (ET), plus the
// day's settle and the daily Bollinger(20, 2 population sigma) as of the PRIOR close — the handoff's definitions
// (ndx-research-handoff-v3/HANDOFF.md §2).
//
//   loadNDX()  handoff data/ndx_5min.csv (2016-11-15..2026-11-27; Kaggle CFD to 2025-09-30, Robinhood after).
//              Settle = official close from tests/backtest/backtest-data-5m-combined/settles.json when present, else
//              the 15:55 bar close (the handoff's study_days convention).
//   loadNQ()   /NQ futures, RTH slice only: ~/Downloads/Dataset_NQ_1min_2022_2025.csv (Kaggle, ET wall-clock,
//              start-labelled, back-adjusted continuous) + signal-lab-data/raw-1m/NQ-*.json (2026-07-20..).
//              Settle = last RTH 1m close (15:59 bar).
//
// Day object: { d:'YYYY-MM-DD', bars:[{m, o,h,l,c}] (m = ET minutes from midnight, 570..955), open, settle,
//               prevClose, bb:{lo,mid,hi}, projMid, full:boolean (78 bars) }
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..', '..');
const HANDOFF = path.join(ROOT, 'ndx-research-handoff-v3', 'data');

const etParts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
function utcToEt(ms) {
  const o = {}; for (const p of etParts.formatToParts(new Date(ms))) o[p.type] = p.value;
  return { d: `${o.year}-${o.month}-${o.day}`, m: (+o.hour % 24) * 60 + +o.minute };
}

function finishDays(byDay, settleOf) {
  const dates = [...byDay.keys()].sort(), out = [];
  for (const d of dates) {
    const bars = byDay.get(d).filter((b) => b.m >= 570 && b.m < 960).sort((a, b) => a.m - b.m);
    if (!bars.length || bars[0].m !== 570) continue;
    const settle = settleOf(d, bars);
    out.push({ d, bars, open: bars[0].o, settle, full: bars.length === 78 && bars[bars.length - 1].m === 955 });
  }
  // daily bands as of the prior close, over the last 20 settles (population sigma)
  for (let i = 0; i < out.length; i++) {
    out[i].prevClose = i > 0 ? out[i - 1].settle : null;
    if (i < 20) continue;
    const w = out.slice(i - 20, i).map((x) => x.settle);
    const mid = w.reduce((a, b) => a + b, 0) / 20, sd = Math.sqrt(w.reduce((a, b) => a + (b - mid) ** 2, 0) / 20);
    out[i].bb = { lo: mid - 2 * sd, mid, hi: mid + 2 * sd };
    out[i].projMid = mid + (out[i - 1].settle - out[i - 20].settle) / 20;
  }
  return out;
}

function agg5(m1) {   // 1m start-labelled bars -> 5m start-labelled
  const by = new Map();
  for (const b of m1) {
    const k = b.m - (b.m % 5); let x = by.get(k);
    if (!x) by.set(k, x = { m: k, o: b.o, h: b.h, l: b.l, c: b.c, _last: b.m });
    else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); if (b.m >= x._last) { x.c = b.c; x._last = b.m; } }
  }
  return [...by.values()].map(({ _last, ...r }) => r);
}

let _settles;
function officialSettles() {
  if (_settles) return _settles;
  try { _settles = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/backtest/backtest-data-5m-combined/settles.json'), 'utf8')); }
  catch { _settles = {}; }
  return _settles;
}

function loadNDX() {
  const lines = fs.readFileSync(path.join(HANDOFF, 'ndx_5min.csv'), 'utf8').split('\n');
  const by = new Map();
  for (let i = 1; i < lines.length; i++) {
    const p = lines[i].split(','); if (p.length < 5) continue;
    const { d, m } = utcToEt(Date.parse(p[0]));
    if (!by.has(d)) by.set(d, []);
    by.get(d).push({ m, o: +p[1], h: +p[2], l: +p[3], c: +p[4] });
  }
  const S = officialSettles();
  return finishDays(by, (d, bars) => (typeof S[d] === 'number' ? S[d] : (S[d] && S[d].close) || bars[bars.length - 1].c));
}

function loadNQ() {
  const by1 = new Map();
  const push = (d, m, o, h, l, c) => { if (m < 570 || m >= 960) return; if (!by1.has(d)) by1.set(d, []); by1.get(d).push({ m, o, h, l, c }); };
  const csv = path.join(os.homedir(), 'Downloads', 'Dataset_NQ_1min_2022_2025.csv');
  for (const l of fs.readFileSync(csv, 'utf8').split('\n')) {
    const x = l.match(/^(\d+)\/(\d+)\/(\d+) (\d+):(\d+),([\d.]+),([\d.]+),([\d.]+),([\d.]+)/);
    if (!x) continue;
    const d = `${x[3]}-${x[1].padStart(2, '0')}-${x[2].padStart(2, '0')}`;
    // Kaggle NQ minutes are END-labelled (the 09:31 row is the 09:30-09:31 minute): measured 2026-11-30, 5m-return
    // correlation vs NDX is 0.98-0.997 shifted one minute back and 0.82 as-is. Shift to start labels. (Midnight
    // rollover cannot matter: only 09:30-15:59 is kept.)
    push(d, +x[4] * 60 + +x[5] - 1, +x[6], +x[7], +x[8], +x[9]);
  }
  const dir = path.join(ROOT, 'signal-lab-data', 'raw-1m');
  for (const f of fs.readdirSync(dir).filter((f) => /^NQ-\d{4}-\d\d-\d\d\.json$/.test(f))) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const c of j.candles || []) { const { d, m } = utcToEt(c.datetime); if (d === j.date) push(d, m, c.open, c.high, c.low, c.close); }
  }
  const by5 = new Map();
  for (const [d, m1] of by1) { if (m1.length >= 300) by5.set(d, agg5(m1)); }   // near-complete RTH only (390 1m bars)
  return finishDays(by5, (d, bars) => bars[bars.length - 1].c);
}

module.exports = { loadNDX, loadNQ, utcToEt, agg5, finishDays };
