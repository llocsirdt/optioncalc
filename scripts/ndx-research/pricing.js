'use strict';
// Historical option pricing for the ndx-research backtests (2026-11-30).
//   sigmaPts(S, date, m): spot * k(t) * VXN(prior close)/100 * sqrt(minutesToClose / 525600)
//     (calendar-minute tau and k(t) = 0DTE IV_atm / VXN, both as fitted in price-curve.js on 61 days of real chains)
//   vertical(side, centre, W, S, sigma): W * frac_side(z) from the real-chain curve (side skew included)
//   fly(K, W, S, sigma): bull(K-W/2) - bull(K+W/2) + 0.005 W (real flies ran ~0.005 W richer than the curve)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const PC = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/ndx-research/price-curve.json'), 'utf8'));
const vxn = new Map();
for (const l of fs.readFileSync(path.join(ROOT, 'data/ndx-research/VXN_History.csv'), 'utf8').split('\n').slice(1)) {
  const p = l.split(','); if (p.length < 5) continue; const [m, d, y] = p[0].split('/'); vxn.set(`${y}-${m}-${d}`, +p[4]);
}
const vxDates = [...vxn.keys()].sort();
const prevCache = new Map();
function vxnPrev(d) {
  if (prevCache.has(d)) return prevCache.get(d);
  let lo = 0, hi = vxDates.length - 1, r = null;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (vxDates[mid] < d) { r = vxDates[mid]; lo = mid + 1; } else hi = mid - 1; }
  const v = r ? vxn.get(r) : null; prevCache.set(d, v); return v;
}
function kOf(m) { let k = PC.kOfT[0].k; for (const b of PC.kOfT) if (m >= b.bucketMin) k = b.k; return k; }
function sigmaPts(S, date, m, closeMin = 960) {
  const v = vxnPrev(date); if (!v) return null;
  return S * kOf(m) * v / 100 * Math.sqrt(Math.max(1, closeMin - m) / 525600);
}
function frac(side, z) {
  const c = PC.curve[side]; if (z <= c[0][0]) return c[0][1] * Math.exp((z - c[0][0]) * 2);   // thin far-OTM tail
  if (z >= c[c.length - 1][0]) return 1 - (1 - c[c.length - 1][1]) * Math.exp(-(z - c[c.length - 1][0]) * 2);
  for (let i = 1; i < c.length; i++) if (z <= c[i][0]) { const [z0, y0] = c[i - 1], [z1, y1] = c[i]; return y0 + (y1 - y0) * (z - z0) / (z1 - z0); }
}
// dir +1 bull call spread / -1 bear put spread, centred at X
const vertical = (dir, X, W, S, sig) => W * frac(dir > 0 ? 'bull' : 'bear', dir > 0 ? (S - X) / sig : (X - S) / sig);
const fly = (K, W, S, sig) => vertical(1, K - W / 2, W, S, sig) - vertical(1, K + W / 2, W, S, sig) + 0.005 * W;
module.exports = { sigmaPts, vertical, fly, frac, vxnPrev, kOf };
