#!/usr/bin/env node
'use strict';
// REAL-CHAIN PRICE CURVE (2026-11-30) for the ndx-research backtests, which have no option data before 08-2026.
//
// From the clean snapshots that fill-calibration.js kept (61 days of prod chain snapshots), every vertical on the
// grid gives (z, mid/W): z = (spot - centre) / sigma for bull call spreads, (centre - spot) / sigma for bear put
// spreads (z > 0 = in the money), sigma = spot * IV_atm * sqrt(tau). Bucketed medians form the curve frac_side(z).
// Also fits k(t) = IV_atm / VXN(prior close) by 30-min ET bucket, so a historical day's sigma can be estimated.
//
// Validation in the same output:
//   (a) curve vs real mid for OTM verticals, held out by date (odd/even days);
//   (b) butterflies: real call-fly mid vs curve(K-W/2) - curve(K+W/2);
//   (c) rest-of-day realized move vs the chain's own implied sigma, split above/below the daily midline.
// Writes data/ndx-research/price-curve.json and data/analysis/ndx-research/price-curve.md.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const cal = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/analysis/ndx-research/fill-calibration.json'), 'utf8'));
const { loadNDX } = require('./load');

const vxn = new Map();
for (const l of fs.readFileSync(path.join(ROOT, 'data/ndx-research/VXN_History.csv'), 'utf8').split('\n').slice(1)) {
  const p = l.split(','); if (p.length < 5) continue; const [m, d, y] = p[0].split('/'); vxn.set(`${y}-${m}-${d}`, +p[4]);
}
const vxDates = [...vxn.keys()].sort();
function vxnPrev(d) { let r = null; for (const x of vxDates) { if (x < d) r = x; else break; } return r ? vxn.get(r) : null; }

const keep = new Map();   // date -> Map(roundedEtMin -> row)
for (const r of cal.rows) { if (!keep.has(r.date)) keep.set(r.date, new Map()); keep.get(r.date).set(Math.round(r.etMin), r); }
const etMin = (iso) => { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(iso)); const o = {}; for (const x of p) o[x.type] = +x.value; return (o.hour % 24) * 60 + o.minute + o.second / 60; };

const Z = (x) => Math.round(x * 10) / 10;   // 0.1-sigma buckets
const pts = { bull: new Map(), bear: new Map() };   // z bucket -> [frac]
const samples = [];   // for held-out validation and flies
for (const f of cal.filesUsed) {
  const rows = keep.get(f.date); if (!rows) continue;
  const run = JSON.parse(fs.readFileSync(path.join(ROOT, 'candle-spread-archive', path.basename(f.file)), 'utf8'));
  for (const ev of run.events || []) {
    if (!ev.chainSnapshot) continue;
    const row = rows.get(Math.round(etMin(ev.time))); if (!row) continue;
    const S = row.spot, sig = row.sigmaPts;
    const strikes = ev.chainSnapshot.strikes.filter((s) => s.call && s.put && s.call.mid > 0 && s.put.mid > 0);
    const by = new Map(strikes.map((s) => [s.strike, s]));
    for (const W of [10, 20, 40]) for (const s of strikes) {
      const hi = by.get(s.strike + W); if (!hi) continue;
      const bull = (s.call.mid - hi.call.mid) / W, bear = (hi.put.mid - s.put.mid) / W, c = s.strike + W / 2;
      const zb = (S - c) / sig, zr = (c - S) / sig;
      if (bull > 0 && bull < 1.05) { if (W === 20) { const k = Z(zb); if (!pts.bull.has(k)) pts.bull.set(k, []); pts.bull.get(k).push(bull); } samples.push({ date: f.date, m: row.etMin, side: 'bull', W, z: zb, frac: bull, lo: s.strike }); }
      if (bear > 0 && bear < 1.05) { if (W === 20) { const k = Z(zr); if (!pts.bear.has(k)) pts.bear.set(k, []); pts.bear.get(k).push(bear); } samples.push({ date: f.date, m: row.etMin, side: 'bear', W, z: zr, frac: bear, lo: s.strike }); }
    }
    // flies: centre on each strike within 1 sigma, wings W
    for (const W of [10, 20, 40]) for (const s of strikes) {
      const lo = by.get(s.strike - W), hi = by.get(s.strike + W); if (!lo || !hi) continue;
      if (Math.abs(s.strike - S) > sig) continue;
      const callFly = lo.call.mid - 2 * s.call.mid + hi.call.mid, putFly = lo.put.mid - 2 * s.put.mid + hi.put.mid;
      samples.push({ date: f.date, m: row.etMin, side: 'fly', W, K: s.strike, S, sig, callFly, putFly });
    }
    samples.push({ date: f.date, m: row.etMin, side: 'iv', S, sig, iv: row.ivAtm, tau: row.tauYears });
  }
}
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
// curve: bucket medians, made monotone (pool adjacent violators), clamped to [0,1]
function buildCurve(map) {
  const ks = [...map.keys()].filter((k) => map.get(k).length >= 20 && k >= -2.5 && k <= 2.5).sort((a, b) => a - b);
  const ys = ks.map((k) => med(map.get(k)));
  const blocks = ys.map((y, i) => ({ y, n: 1, i0: i }));
  for (let i = 1; i < blocks.length;) { if (blocks[i - 1].y > blocks[i].y) { const a = blocks[i - 1], b = blocks[i]; a.y = (a.y * a.n + b.y * b.n) / (a.n + b.n); a.n += b.n; blocks.splice(i, 1); if (i > 1) i--; } else i++; }
  const out = []; let j = 0; for (const b of blocks) for (let t = 0; t < b.n; t++) out.push([ks[j++], Math.max(0, Math.min(1, b.y))]);
  return out;
}
const curve = { bull: buildCurve(pts.bull), bear: buildCurve(pts.bear) };
function fracAt(side, z) {
  const c = curve[side]; if (z <= c[0][0]) return c[0][1]; if (z >= c[c.length - 1][0]) return c[c.length - 1][1];
  for (let i = 1; i < c.length; i++) if (z <= c[i][0]) { const [z0, y0] = c[i - 1], [z1, y1] = c[i]; return y0 + (y1 - y0) * (z - z0) / (z1 - z0); }
}
// k(t): IV_atm / VXN(prev) by 30-min bucket (skip the first 5 minutes: opening quotes inflate it)
const kb = new Map();
for (const s of samples) if (s.side === 'iv' && s.m >= 575) { const v = vxnPrev(s.date); if (!v) continue; const b = Math.floor(s.m / 30) * 30; if (!kb.has(b)) kb.set(b, []); kb.get(b).push(s.iv / (v / 100)); }
const kOfT = [...kb].sort((a, b) => a[0] - b[0]).map(([b, v]) => [b, med(v), v.length]);

const L = []; const P = (s = '') => L.push(s);
P('# Real-chain price curve (ndx-research)'); P('');
P(`Snapshots from fill-calibration (${cal.filesUsed.length} days). Curve from W=20 verticals; z in sigma to the close, + = in the money.`); P('');
P('## Vertical mid / W by z'); P(''); P('| z | bull call | bear put |'); P('|---|---|---|');
for (const z of [-1.5, -1.2, -1, -0.8, -0.6, -0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1, 1.2]) P(`| ${z} | ${fracAt('bull', z).toFixed(3)} | ${fracAt('bear', z).toFixed(3)} |`);
P(''); P('## Does the curve hold for other widths and out of sample (odd days fit vs even days)?'); P('');
P('| side | W | z range | n | real median | curve | median abs error (frac of W) |'); P('|---|---|---|---|---|---|---|');
for (const side of ['bull', 'bear']) for (const W of [10, 20, 40]) for (const [lo, hi] of [[-1.5, -0.8], [-0.8, -0.3], [-0.3, 0.3], [0.3, 0.8]]) {
  const xs = samples.filter((s) => s.side === side && s.W === W && s.z >= lo && s.z < hi && +s.date.slice(-2) % 2 === 0);
  if (xs.length < 20) continue;
  const err = xs.map((s) => Math.abs(s.frac - fracAt(side, s.z)));
  P(`| ${side} | ${W} | ${lo}..${hi} | ${xs.length} | ${med(xs.map((s) => s.frac)).toFixed(3)} | ${med(xs.map((s) => fracAt(side, s.z))).toFixed(3)} | ${med(err).toFixed(3)} |`);
}
P(''); P('## Butterflies: real mid vs curve-implied (call fly = bull(K-W/2) - bull(K+W/2))'); P('');
P('| W | |K - spot| / sigma | n | real call fly / W | curve / W | real put fly / W | median abs error (call) |'); P('|---|---|---|---|---|---|---|');
for (const W of [10, 20, 40]) for (const [lo, hi] of [[0, 0.15], [0.15, 0.4], [0.4, 1]]) {
  const xs = samples.filter((s) => s.side === 'fly' && s.W === W && Math.abs(s.K - s.S) / s.sig >= lo && Math.abs(s.K - s.S) / s.sig < hi);
  if (xs.length < 20) continue;
  const model = (s) => fracAt('bull', (s.S - (s.K - W / 2)) / s.sig) - fracAt('bull', (s.S - (s.K + W / 2)) / s.sig);
  P(`| ${W} | ${lo}..${hi} | ${xs.length} | ${med(xs.map((s) => s.callFly / W)).toFixed(3)} | ${med(xs.map(model)).toFixed(3)} | ${med(xs.map((s) => s.putFly / W)).toFixed(3)} | ${med(xs.map((s) => Math.abs(s.callFly / W - model(s)))).toFixed(3)} |`);
}
P(''); P('## k(t) = 0DTE IV_atm / VXN (prior close)'); P(''); P('| ET bucket | k | n |'); P('|---|---|---|');
for (const [b, k, n] of kOfT) P(`| ${String(Math.floor(b / 60)).padStart(2, '0')}:${String(b % 60).padStart(2, '0')} | ${k.toFixed(3)} | ${n} |`);

// (c) realized rest-of-day vs the chain's implied sigma, by daily-midline side
const ndx = new Map(loadNDX().map((d) => [d.d, d]));
P(''); P('## Rest-of-day move vs the chain\'s own implied sigma (RMS of ln(settle/spot)/sigma; 1.0 = priced fairly)'); P('');
P('| ET | side of daily midline | n days | realized / implied | share settling within +-0.25 sigma | normal would be |'); P('|---|---|---|---|---|---|');
for (const t of [585, 600, 630, 690, 720, 780]) for (const sideM of ['above', 'below', 'all']) {
  const zs = [];
  for (const [date, rows] of keep) {
    const d = ndx.get(date); if (!d || !d.bb) continue;
    let best = null; for (const r of rows.values()) if (Math.abs(r.etMin - t) <= 3 && (!best || Math.abs(r.etMin - t) < Math.abs(best.etMin - t))) best = r;
    if (!best) continue;
    const s = best.spot < d.bb.mid ? 'below' : 'above'; if (sideM !== 'all' && s !== sideM) continue;
    zs.push(Math.log(d.settle / best.spot) / (best.ivAtm * Math.sqrt(best.tauYears)));
  }
  if (zs.length < 5) continue;
  const rms = Math.sqrt(zs.reduce((a, z) => a + z * z, 0) / zs.length);
  P(`| ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} | ${sideM} | ${zs.length} | ${rms.toFixed(2)} | ${(100 * zs.filter((z) => Math.abs(z) < 0.25).length / zs.length).toFixed(0)}% | 20% |`);
}
// (d) REAL-PRICE EDGE: did a vertical bought at the real mid pay more than it cost at settle? Per day first (days are
// the independent unit), then the median/mean across days. W=20, one snapshot per checkpoint per day.
P(''); P("## Real-price edge on the chain days: settle payoff minus real mid, per W=20 vertical (mean of day means, in units of W)"); P('');
P('| checkpoint | side | z bucket (+ = ITM) | days | mean edge / W | days with edge > 0 | mean price / W |'); P('|---|---|---|---|---|---|---|');
for (const t of [600, 630, 690, 720]) for (const side of ['bull', 'bear']) for (const [lo, hi] of [[-1.2, -0.7], [-0.7, -0.3], [-0.3, 0.3], [0.3, 0.7]]) {
  const per = new Map();
  for (const s of samples) {
    if (s.side !== side || s.W !== 20 || s.z < lo || s.z >= hi || Math.abs(s.m - t) > 3) continue;
    const d = ndx.get(s.date); if (!d || s.date === '2026-11-27') continue;
    const payoff = side === 'bull' ? Math.max(0, Math.min(20, d.settle - s.lo)) : Math.max(0, Math.min(20, s.lo + 20 - d.settle));
    if (!per.has(s.date)) per.set(s.date, []); per.get(s.date).push({ e: payoff / 20 - s.frac, f: s.frac });
  }
  const dm = [...per.values()].map((v) => ({ e: v.reduce((a, x) => a + x.e, 0) / v.length, f: v.reduce((a, x) => a + x.f, 0) / v.length }));
  if (dm.length < 10) continue;
  P(`| ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} | ${side} | ${lo}..${hi} | ${dm.length} | ${(dm.reduce((a, x) => a + x.e, 0) / dm.length).toFixed(3)} | ${dm.filter((x) => x.e > 0).length} | ${(dm.reduce((a, x) => a + x.f, 0) / dm.length).toFixed(3)} |`);
}
fs.writeFileSync(path.join(ROOT, 'data/ndx-research/price-curve.json'), JSON.stringify({ generatedAt: new Date().toISOString(), curve, kOfT: kOfT.map(([b, k, n]) => ({ bucketMin: b, k, n })) }, null, 1));
fs.writeFileSync(path.join(ROOT, 'data/analysis/ndx-research/price-curve.md'), L.join('\n') + '\n');
console.log(L.join('\n'));
