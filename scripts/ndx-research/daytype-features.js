'use strict';
// Day-type feature builder (2026-12-06). One row per study day: what is knowable BEFORE the open, AT the open, and at
// each checkpoint as the day unfolds, plus the outcomes each of those could predict. No look-ahead: every feature at
// checkpoint m uses bars that START before m (the checkpoint price is the close of the bar starting m-5), daily
// history up to the prior close, and VXN's prior close (VXN's own open only from 09:46 on).
//
//   buildRows(sigDays, pxDays?)  sigDays drive the FEATURES (NDX cash, or /NQ RTH); pxDays (NDX) drive prices and
//                                outcomes. Omit pxDays to use sigDays for both.
//
// Normalisers:
//   adr     = mean (high-low)/open of the prior 20 sessions       (realized daily range, for prior-day shapes + gap)
//   sigDay  = pricing.sigmaPts(open, date, 09:30)                 (implied full-day sigma in points, from VXN)
//   sigRem  = pricing.sigmaPts(price, date, checkpoint minute)    (implied sigma to the close)
//
// Outcomes at a checkpoint (P = checkpoint price, z = (settle - P) / sigRem):
//   up      settle > P                          trend   |z| >= 1         chop   |z| <= 0.4
//   upBig   z >= 0.5                            dnBig   z <= -0.5
//   gt:<L>  settle > level L (pc prior close, o open, c1 9:45 close, c2 10:00 close, hr 10:30 close), with the price
//           curve's cost of a narrow bull spread centred on L (pBull) and the bear twin (pBear), as fractions of width
// Day-level outcomes: green (close > open), upDay (close > prior close), trendDay (|close-open| / (high-low) >= 0.6),
//   chopDay (<= 0.25), rangeN = (high - low) / sigDay.
const fs = require('fs'), path = require('path');
const F = require('./features');
const PR = require('./pricing');
const ROOT = path.join(__dirname, '..', '..');

const VX = new Map();
for (const l of fs.readFileSync(path.join(ROOT, 'data/ndx-research/VXN_History.csv'), 'utf8').split('\n').slice(1)) {
  const p = l.split(','); if (p.length < 5) continue; const [m, d, y] = p[0].split('/');
  VX.set(`${y}-${m}-${d}`, { o: +p[1], h: +p[2], l: +p[3], c: +p[4] });
}
const vxDates = [...VX.keys()].sort();
function vxIdxBefore(d) { let lo = 0, hi = vxDates.length - 1, r = -1; while (lo <= hi) { const mid = (lo + hi) >> 1; if (vxDates[mid] < d) { r = mid; lo = mid + 1; } else hi = mid - 1; } return r; }

// checkpoint minute -> label. Price at m = close of the bar starting m-5 (09:31 = the open itself).
const CPS = [
  { id: '09:31', m: 570 }, { id: '09:46', m: 585 }, { id: '10:01', m: 600 }, { id: '10:31', m: 630 }, { id: '11:00', m: 660 },
  { id: '11:30', m: 690 }, { id: '12:00', m: 720 }, { id: '13:00', m: 780 }, { id: '14:00', m: 840 }, { id: '15:00', m: 900 }, { id: '15:30', m: 930 },
];

const cut = (x, cuts, labels) => { if (x == null || Number.isNaN(x)) return null; for (let i = 0; i < cuts.length; i++) if (x < cuts[i]) return labels[i]; return labels[cuts.length]; };
const zone = (pb) => cut(pb, [0, 0.25, 0.5, 0.75, 1.0000001], ['<0', '0-.25', '.25-.5', '.5-.75', '.75-1', '>1']);
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

// 5m Bollinger(20, 2 pop) + 9 EMA on the signal series, continuous across sessions.
function annotate5m(days) {
  const win = []; let ema = null;
  for (const d of days) for (const b of d.bars) {
    win.push(b.c); if (win.length > 20) win.shift();
    if (win.length === 20) { const m = mean(win); b.bb5 = { mid: m, sd: Math.sqrt(win.reduce((s, x) => s + (x - m) ** 2, 0) / 20) }; }
    ema = ema == null ? b.c : ema + (b.c - ema) * 0.2; b.ema9 = ema;
  }
}

function thirdFriday(d) { const dt = new Date(`${d}T12:00:00Z`); return dt.getUTCDay() === 5 && dt.getUTCDate() >= 15 && dt.getUTCDate() <= 21; }

function buildRows(sigDays, pxDays) {
  annotate5m(sigDays);
  const pxBy = pxDays ? new Map(pxDays.map((d) => [d.d, d])) : null;
  // calendar continuity check for series with holes (/NQ): k sessions back in the signal list must be k sessions back
  // on the reference (NDX) calendar.
  const refDates = (pxDays || sigDays).map((d) => d.d), refIdx = new Map(refDates.map((d, i) => [d, i]));
  const contig = (i, k) => { if (i - k < 0) return false; const a = refIdx.get(sigDays[i].d), b = refIdx.get(sigDays[i - k].d); return a != null && b != null && a - b === k; };
  const D = sigDays.map((d) => ({ O: d.open, H: Math.max(...d.bars.map((b) => b.h)), L: Math.min(...d.bars.map((b) => b.l)), C: d.settle }));
  // month position (trading-day rank from the start / end of the month) on the reference calendar
  const monthPos = new Map();
  { const by = new Map(); for (const d of refDates) { const k = d.slice(0, 7); if (!by.has(k)) by.set(k, []); by.get(k).push(d); }
    for (const v of by.values()) v.forEach((d, i) => monthPos.set(d, { fromStart: i, fromEnd: v.length - 1 - i })); }

  const rows = [];
  for (let i = 21; i < sigDays.length; i++) {
    const day = sigDays[i], px = pxBy ? pxBy.get(day.d) : day;
    if (!px || !day.full || !px.full || !day.bb || !contig(i, 21)) continue;
    const f0 = F.dayFeatures(day); if (!f0) continue;
    const sigDay = PR.sigmaPts(day.open, day.d, 570); if (!sigDay) continue;
    const y = D[i - 1], y2 = D[i - 2], t = D[i];
    const adr = mean(D.slice(i - 20, i).map((x) => (x.H - x.L) / x.O));
    const closes = (k) => sigDays.slice(i - k, i).map((x) => x.settle);
    const sma = (k) => (contig(i, k) ? mean(closes(k)) : null);
    const st = {};
    // ---- as of the prior close ----
    st.zp = zone((y.C - day.bb.lo) / (day.bb.hi - day.bb.lo));
    st.midSlope = day.projMid > day.bb.mid ? 'rising' : 'falling';
    st.sma9 = y.C > sma(9) ? 'above' : 'below';
    { const s = sma(50); st.sma50 = s == null ? null : y.C > s ? 'above' : 'below'; }
    { const s = sma(200); st.sma200 = s == null ? null : y.C > s ? 'above' : 'below'; }
    const yb = (y.C - y.O) / y.O / adr, yr = (y.H - y.L) / y.O / adr, ybr = Math.abs(y.C - y.O) / Math.max(1e-9, y.H - y.L);
    st.pBody = cut(yb, [-0.6, -0.15, 0.15, 0.6], ['bigRed', 'red', 'doji', 'green', 'bigGreen']);
    st.pRange = cut(yr, [0.7, 1.3], ['narrow', 'normal', 'wide']);
    st.pCLV = cut((y.C - y.L) / Math.max(1e-9, y.H - y.L), [0.25, 0.75], ['nearLow', 'mid', 'nearHigh']);
    st.pMove = cut((y.C / y2.C - 1) / adr, [-0.8, -0.25, 0.25, 0.8], ['bigDown', 'down', 'flat', 'up', 'bigUp']);
    st.pType = ybr >= 0.6 ? (y.C > y.O ? 'trendUp' : 'trendDown') : ybr <= 0.25 ? 'chop' : 'mixed';
    st.pShape = y.H > y2.H && y.L < y2.L ? 'outside' : y.H <= y2.H && y.L >= y2.L ? 'inside' : y.H > y2.H ? 'higher' : 'lower';
    { const r7 = D.slice(i - 7, i).map((x) => x.H - x.L), mine = y.H - y.L; st.rng7 = mine <= Math.min(...r7) ? 'NR7' : mine >= Math.max(...r7) ? 'WR7' : 'other'; }
    { let s = 0; for (let k = i - 1; k >= 1 && k > i - 12; k--) { const up = sigDays[k].settle > sigDays[k - 1].settle; if (s === 0) s = up ? 1 : -1; else if ((s > 0) === up) s += up ? 1 : -1; else break; }
      st.streak = cut(s, [-2.5, -1.5, 0, 1.5, 2.5], ['dn3+', 'dn2', 'dn1', 'up1', 'up2', 'up3+']); }
    st.ret5 = cut((y.C / D[i - 6].C - 1) / (adr * Math.sqrt(5)), [-0.6, -0.2, 0.2, 0.6], ['bigDown', 'down', 'flat', 'up', 'bigUp']);
    { const c20 = closes(20), lo = Math.min(...c20), hi = Math.max(...c20); st.pos20 = cut((y.C - lo) / Math.max(1e-9, hi - lo), [0.2, 0.8], ['nearLow', 'mid', 'nearHigh']); }
    const vi = vxIdxBefore(day.d), vx = VX.get(vxDates[vi]), vxp = VX.get(vxDates[vi - 1]);
    st.vxnLvl = cut(vx.c, [17, 21, 26, 32], ['<17', '17-21', '21-26', '26-32', '>=32']);
    { const w = vxDates.slice(Math.max(0, vi - 250), vi).map((k) => VX.get(k).c); st.vxnPct = cut(w.filter((x) => x < vx.c).length / w.length, [0.33, 0.67], ['low', 'mid', 'high']); }
    st.vxnChg = cut(vx.c / vxp.c - 1, [-0.05, 0.05], ['crush', 'flat', 'spike']);
    const num = { bbw: (day.bb.hi - day.bb.lo) / day.bb.mid, rvIv: adr / (vx.c / 100) };   // quantile-binned later
    st.dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(`${day.d}T12:00:00Z`).getUTCDay()];
    { const mp = monthPos.get(day.d) || {}; st.cal = thirdFriday(day.d) ? 'opex' : mp.fromStart <= 1 ? 'monthStart' : mp.fromEnd <= 1 ? 'monthEnd' : 'other'; }
    // ---- at the open ----
    const gapN = (t.O / y.C - 1) / adr;
    st.gap = cut(gapN, [-0.5, -0.15, 0.15, 0.5], ['bigDown', 'down', 'flat', 'up', 'bigUp']);
    st.openVsPrev = t.O > y.H ? 'abovePriorHigh' : t.O < y.L ? 'belowPriorLow' : t.O > (y.H + y.L) / 2 ? 'upperHalf' : 'lowerHalf';
    st.openZ = zone((t.O - day.bb.lo) / (day.bb.hi - day.bb.lo));
    st.gapVsPrior = Math.abs(gapN) < 0.15 ? 'flat' : `${gapN > 0 ? 'up' : 'down'} after ${y.C > y.O ? 'green' : 'red'}`;
    const vxToday = VX.get(day.d);
    const vxnGap = vxToday ? cut(vxToday.o / vx.c - 1, [-0.02, 0.02], ['down', 'flat', 'up']) : null;   // usable from 09:46

    const row = { d: day.d, year: +day.d.slice(0, 4), st, num, cp: {}, f0, gapPct: (t.O / y.C - 1) * 100, adr, sigDay, open: px.open, settle: px.settle, prevClose: px.prevClose };
    // ---- day-level outcomes (priced series) ----
    const pH = Math.max(...px.bars.map((b) => b.h)), pL = Math.min(...px.bars.map((b) => b.l)), br = Math.abs(px.settle - px.open) / Math.max(1e-9, pH - pL);
    const pSig = PR.sigmaPts(px.open, px.d, 570);
    row.out = { green: px.settle > px.open, upDay: px.settle > px.prevClose, trendDay: br >= 0.6, chopDay: br <= 0.25, trendUp: br >= 0.6 && px.settle > px.open, trendDn: br >= 0.6 && px.settle < px.open, rangeN: (pH - pL) / pSig, bodyRange: br };

    const pxAt = new Map(px.bars.map((b) => [b.m, b]));
    for (const cp of CPS) {
      const bs = day.bars.filter((b) => b.m < cp.m), last = bs[bs.length - 1];
      const P = cp.m === 570 ? day.open : last.c;
      const pP = cp.m === 570 ? px.open : (pxAt.get(cp.m - 5) || {}).c; if (pP == null) continue;
      const sigRem = PR.sigmaPts(pP, px.d, cp.m);
      const z = (px.settle - pP) / sigRem;
      const tg = { up: px.settle > pP, z, trend: Math.abs(z) >= 1, chop: Math.abs(z) <= 0.4, upBig: z >= 0.5, dnBig: z <= -0.5, lv: {} };
      const lvls = { pc: px.prevClose, o: px.open };
      if (cp.m >= 585) lvls.c1 = pxAt.get(580).c; if (cp.m >= 600) lvls.c2 = pxAt.get(595).c; if (cp.m >= 630) lvls.hr = pxAt.get(625).c;
      for (const [k, L] of Object.entries(lvls)) tg.lv[k] = { gt: px.settle > L, pBull: PR.frac('bull', (pP - L) / sigRem), pBear: PR.frac('bear', (L - pP) / sigRem), dz: (pP - L) / sigRem };
      const ft = {}, nm = {};
      if (cp.m > 570) {
        const H = Math.max(...bs.map((b) => b.h)), L = Math.min(...bs.map((b) => b.l));
        let path = Math.abs(bs[0].c - day.open), cross = 0, side = 0;
        for (let k = 0; k < bs.length; k++) { if (k) path += Math.abs(bs[k].c - bs[k - 1].c); const s = Math.sign(bs[k].c - day.open); if (s && side && s !== side) cross++; if (s) side = s; }
        nm.mv = (P - day.open) / sigDay; nm.fromPrev = (P - y.C) / sigDay; nm.rng = (H - L) / sigDay; nm.eff = Math.abs(P - day.open) / Math.max(1e-9, path);
        ft.color = P > day.open ? 'green' : 'red';
        ft.loc = cut((P - L) / Math.max(1e-9, H - L), [0.1, 0.4, 0.6, 0.9], ['atLow', 'lower', 'middle', 'upper', 'atHigh']);
        ft.cross = cut(cross, [1, 3], ['0', '1-2', '3+']);
        ft.twap = P > mean(bs.map((b) => b.c)) ? 'above' : 'below';
        ft.vsPrev = P > y.C ? 'above' : 'below';
        ft.vsMid = P > day.bb.mid ? 'above' : 'below';
        ft.zNow = zone((P - day.bb.lo) / (day.bb.hi - day.bb.lo));
        ft.vsPH = P > y.H ? 'abovePriorHigh' : P < y.L ? 'belowPriorLow' : 'inside';
        ft.gapState = Math.abs(gapN) < 0.15 ? 'nogap' : gapN > 0 ? (L <= y.C ? 'up-filled' : 'up-held') : (H >= y.C ? 'down-filled' : 'down-held');
        if (last.bb5 && last.bb5.sd > 0) ft.bb5 = cut((P - (last.bb5.mid - 2 * last.bb5.sd)) / (4 * last.bb5.sd), [0, 0.5, 1.0000001], ['<lower', 'lowerHalf', 'upperHalf', '>upper']);
        ft.ema9 = P > last.ema9 ? 'above' : 'below';
        ft.vxnGap = vxnGap;
        ft.cell = f0.cell;
        { const c1 = bs.filter((b) => b.m < 585); nm.c1b = (c1[c1.length - 1].c - day.open) / sigDay; nm.c1r = (Math.max(...c1.map((b) => b.h)) - Math.min(...c1.map((b) => b.l))) / sigDay; }
      }
      if (cp.m >= 600) {
        ft.seq = f0.seq;
        const b30 = bs.find((b) => b.m === cp.m - 35); if (b30) nm.mom30 = (P - b30.c) / sigDay;
        const o15 = bs.find((b) => b.m === cp.m - 15); if (o15) ft.last15 = P > o15.o ? 'G' : 'R';
      }
      if (cp.m >= 630) {
        ft.hcell = f0.hcell;
        const or = bs.filter((b) => b.m < 600), orH = Math.max(...or.map((b) => b.h)), orL = Math.min(...or.map((b) => b.l));
        ft.or30 = P > orH ? 'above' : P < orL ? 'below' : 'inside';
        const H = Math.max(...bs.map((b) => b.h)), L = Math.min(...bs.map((b) => b.l));
        const hiE = bs.find((b) => b.h === H).m < 600, loE = bs.find((b) => b.l === L).m < 600;
        ft.extT = hiE && loE ? 'bothEarly' : loE ? 'lowEarly' : hiE ? 'highEarly' : 'bothLate';
        let g = 0, n15 = 0; for (let m0 = 570; m0 + 15 <= cp.m; m0 += 15) { const a = bs.find((b) => b.m === m0), z2 = bs.find((b) => b.m === m0 + 10); if (a && z2) { n15++; if (z2.c > a.o) g++; } }
        ft.g15 = cut(g / n15, [0.34, 0.66], ['mostlyRed', 'mixed', 'mostlyGreen']);
        { const m60 = bs.find((b) => b.m === cp.m - 65) || bs[0]; nm.mom60 = (P - (cp.m - 65 < 570 ? day.open : m60.c)) / sigDay; }
      }
      row.cp[cp.id] = { m: cp.m, P: pP, sigRem, ft, nm, tg };
    }
    rows.push(row);
  }
  return rows;
}

// Quantile-bin the numeric features with cuts from the TRAINING rows (per checkpoint for the intraday ones).
// Labels carry the cut values so a report is readable: mv:Q1(<-0.31).
const QSPEC = { bbw: 3, rvIv: 3, mv: 5, fromPrev: 5, rng: 5, eff: 3, c1b: 5, c1r: 3, mom30: 3, mom60: 3 };
function applyQuantiles(rows, isTrain, preset) {
  const cuts = {};
  const mk = (vals, k) => { const s = vals.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b); const c = []; for (let i = 1; i < k; i++) c.push(s[Math.floor(i * s.length / k)]); return c; };
  const lab = (name, c, x) => { if (x == null || Number.isNaN(x)) return null; let i = 0; while (i < c.length && x >= c[i]) i++; const r = i === 0 ? `<${c[0].toFixed(2)}` : i === c.length ? `>=${c[c.length - 1].toFixed(2)}` : `${c[i - 1].toFixed(2)}..${c[i].toFixed(2)}`; return `Q${i + 1}(${r})`; };
  const tr = rows.filter(isTrain);
  // preset = cuts from another series' training rows (apply NDX cuts to /NQ features so the buckets mean the same)
  for (const name of ['bbw', 'rvIv']) { const c = preset ? preset[name] : mk(tr.map((r) => r.num[name]), QSPEC[name]); cuts[name] = c; for (const r of rows) r.st[name] = lab(name, c, r.num[name]); }
  for (const cp of CPS) for (const name of Object.keys(QSPEC)) {
    if (name === 'bbw' || name === 'rvIv') continue;
    const vals = (preset ? rows : tr).map((r) => r.cp[cp.id] && r.cp[cp.id].nm[name]); if (!vals.some((x) => x != null)) continue;
    const c = preset ? preset[`${cp.id}/${name}`] : mk(vals, QSPEC[name]); if (!c) continue; cuts[`${cp.id}/${name}`] = c;
    for (const r of rows) if (r.cp[cp.id]) r.cp[cp.id].ft[name] = lab(name, c, r.cp[cp.id].nm[name]);
  }
  return cuts;
}

module.exports = { buildRows, applyQuantiles, CPS, VX, annotate5m };
