#!/usr/bin/env node
'use strict';
/**
 * fill-calibration.js — which vertical DEBIT spreads are fillable at f x width, by time of day,
 * measured from the REAL captured NDX 0DTE chains in candle-spread-archive/*.json.
 *
 * Purpose: calibrate a standalone 2016-2026 NDX 5m-bar backtest (no option data) that buys debit
 * spreads "at/around the current price, paying ~0.50-0.55 x width for the deepest-ITM spread".
 *
 * Geometry (every K on the snapshot grid, W in {10,20,40}):
 *   bull call debit: long C(K), short C(K+W); center = K+W/2; offset = spot - center
 *   bear put  debit: long P(K), short P(K-W); center = K-W/2; offset = center - spot
 *   (offset > 0 = in-the-money direction for that side)
 *   mid mark = long.mid - short.mid ; natural = long.ask - short.bid
 *
 * Per snapshot x side x W x f in {0.50,0.52,0.55}:
 *   - grid answer: the deepest-ITM spread on the grid whose MID mark <= f*W (offset pts, sigma,
 *     natural/W of that spread). CENSORED (null + counted) when the deepest spread in range still
 *     qualifies (true answer lies beyond the ±80 snapshot) or when no spread qualifies.
 *   - isoOffset (PRIMARY): crossing of an isotonic (PAVA) fit of mid/W vs offset, interpolated.
 *   - xOffset: linear interpolation of the offset where mid mark/W crosses f (walking from the
 *     most OTM spread inward, first crossing). Only interpolates between two real grid spreads.
 *   - centered frac (center nearest spot), sATM frac (short strike nearest spot).
 * ivAtm: BS-inverted call+put mid at the strike nearest spot, averaged (r=0, same bs helpers as
 *   the backtest). tau = years to the session close (16:00 ET; 13:00 on known half days),
 *   computed from the event's real timestamp exactly like bs.tauFromTime.
 * sigma units: offset / (spot * ivAtm * sqrt(tau)).
 *
 * Data quality (dropped + counted): holiday/stale snapshots (underlying or whole chain identical
 * to the adjacent snapshot), snapshots at/after the session close, legs with crossed (bid>ask)
 * or non-positive mid/ask quotes (the spread using them is skipped).
 *
 * Reuses intraday-cost-curve.js's archive loader/dedupe (one file per date, most snapshots).
 * Usage: node scripts/ndx-research/fill-calibration.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const { loadDedupedDays } = require('../candle-spread/intraday-cost-curve');
const bs = require('../candle-spread/backtest-v4').bs;

const OUT_DIR = path.join(ROOT, 'data', 'analysis', 'ndx-research');
const WIDTHS = [10, 20, 40];
const FS = [0.50, 0.52, 0.55];
const SIDES = ['bull', 'bear'];
// Known early closes (minutes ET). The archive confirms 11-27: chain freezes after 13:00.
const HALF_DAYS = { '2026-11-27': 13 * 60 };
// Checkpoints (minutes ET); nearest snapshot within TOL minutes.
const CHECKPOINTS = ['09:31', '09:35', '09:45', '10:00', '10:30', '11:30', '12:00', '13:00', '14:00', '15:00'];
const TOL = 3;
// Snapshot underlying vs the chain's own put-call-parity spot at the ATM strike: beyond this the
// underlying print and the quotes are out of sync (offsets would be wrong by that much) -> drop.
const PARITY_DESYNC = 20;

const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const fmtMin = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
function etParts(iso) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(iso)).reduce((o, x) => (o[x.type] = x.value, o), {});
  const h = +p.hour % 24, m = +p.minute, s = +p.second;
  return { mins: h * 60 + m + s / 60, label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` };
}
const YEAR_MIN = 365 * 24 * 60; // same year length as bs.tauFromTime (YEAR_MS)
const r4 = v => v == null || !isFinite(v) ? null : Math.round(v * 1e4) / 1e4;
const r2 = v => v == null || !isFinite(v) ? null : Math.round(v * 100) / 100;
function q(sorted, p) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * p, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

const quality = {
  datesWithSnapshots: 0, snapshotsTotal: 0, droppedStale: 0, droppedAfterClose: 0, droppedNoIv: 0,
  staleDates: {}, legsTotal: 0, legsCrossed: 0, legsZeroOrNeg: 0, monotonicViolations: 0,
  parityDiffs: [], kept: 0,
};

function legOk(l) {
  quality.legsTotal++;
  if (!l) { quality.legsMissing = (quality.legsMissing || 0) + 1; return false; }
  if (!(l.mid > 0) || !(l.ask > 0) || l.bid == null || l.bid < 0) { quality.legsZeroOrNeg++; return false; }
  if (l.bid > l.ask) { quality.legsCrossed++; return false; }
  return true;
}

// pool-adjacent-violators: non-decreasing least-squares fit
function pava(y) {
  const blocks = [];
  for (const v of y) {
    blocks.push({ sum: v, n: 1 });
    while (blocks.length > 1 && blocks[blocks.length - 2].sum / blocks[blocks.length - 2].n > blocks[blocks.length - 1].sum / blocks[blocks.length - 1].n) {
      const b = blocks.pop(); blocks[blocks.length - 1].sum += b.sum; blocks[blocks.length - 1].n += b.n;
    }
  }
  const out = [];
  for (const b of blocks) for (let i = 0; i < b.n; i++) out.push(b.sum / b.n);
  return out;
}

function analyzeSnapshot(date, ev) {
  const cs = ev.chainSnapshot;
  const spot = cs.underlying;
  const { mins, label } = etParts(ev.time);
  const closeMin = HALF_DAYS[date] || 16 * 60;
  const tau = Math.max(0, (closeMin - mins) / YEAR_MIN);
  const C = new Map(), P = new Map();
  const strikes = cs.strikes.map(s => s.strike).sort((a, b) => a - b);
  for (const s of cs.strikes) {
    if (legOk(s.call)) C.set(s.strike, s.call);
    if (legOk(s.put)) P.set(s.strike, s.put);
  }
  // monotonicity (mids): calls non-increasing, puts non-decreasing in strike
  for (let i = 1; i < strikes.length; i++) {
    const a = strikes[i - 1], b = strikes[i];
    if (C.has(a) && C.has(b) && C.get(b).mid > C.get(a).mid) quality.monotonicViolations++;
    if (P.has(a) && P.has(b) && P.get(b).mid < P.get(a).mid) quality.monotonicViolations++;
  }
  // ATM IV at strike nearest spot
  // nearest strike with BOTH legs quoted (some snapshots have missing strikes); must be within 15 pts
  const both = strikes.filter(k => C.has(k) && P.has(k));
  const kAtm0 = both.length ? both.reduce((best, k) => Math.abs(k - spot) < Math.abs(best - spot) ? k : best, both[0]) : null;
  const kAtm = kAtm0 != null && Math.abs(kAtm0 - spot) <= 15 ? kAtm0 : NaN;
  const ivs = [];
  if (C.has(kAtm)) { const v = bs.impliedVol('C', spot, kAtm, tau, C.get(kAtm).mid); if (v) ivs.push(v); }
  if (P.has(kAtm)) { const v = bs.impliedVol('P', spot, kAtm, tau, P.get(kAtm).mid); if (v) ivs.push(v); }
  const ivAtm = ivs.length ? ivs.reduce((s, x) => s + x, 0) / ivs.length : null;
  if (C.has(kAtm) && P.has(kAtm)) quality.parityDiffs.push(kAtm + C.get(kAtm).mid - P.get(kAtm).mid - spot);
  const sigmaPts = ivAtm && tau > 0 ? spot * ivAtm * Math.sqrt(tau) : null;

  const row = { date, etTime: label, etMin: r2(mins), spot: r2(spot), ivAtm: r4(ivAtm), ivCall: r4(ivs.length === 2 ? ivs[0] : null), tauYears: tau, sigmaPts: r2(sigmaPts),
    parityFwdMinusSpot: (C.has(kAtm) && P.has(kAtm)) ? r2(kAtm + C.get(kAtm).mid - P.get(kAtm).mid - spot) : null, sides: {} };

  for (const side of SIDES) {
    row.sides[side] = {};
    const book = side === 'bull' ? C : P;
    for (const W of WIDTHS) {
      // enumerate spreads
      const sp = [];
      for (const K of strikes) {
        const Ks = side === 'bull' ? K + W : K - W;
        if (!book.has(K) || !book.has(Ks)) continue;
        const L = book.get(K), S = book.get(Ks);
        const center = (K + Ks) / 2;
        const offset = side === 'bull' ? spot - center : center - spot;
        sp.push({ K, Ks, center, offset, frac: (L.mid - S.mid) / W, natFrac: (L.ask - S.bid) / W });
      }
      sp.sort((a, b) => a.offset - b.offset); // OTM -> ITM
      const cell = { nSpreads: sp.length, minOffset: sp.length ? r2(sp[0].offset) : null, maxOffset: sp.length ? r2(sp[sp.length - 1].offset) : null };
      // centered + sATM
      const cen = sp.length ? sp.reduce((b, s) => Math.abs(s.center - spot) < Math.abs(b.center - spot) ? s : b) : null;
      const sat = sp.length ? sp.reduce((b, s) => Math.abs(s.Ks - spot) < Math.abs(b.Ks - spot) ? s : b) : null;
      cell.centered = cen ? { center: cen.center, offset: r2(cen.offset), frac: r4(cen.frac), natFrac: r4(cen.natFrac) } : null;
      // sATM only valid if the short strike is genuinely the nearest-to-spot strike on the grid
      cell.sATM = sat && Math.abs(sat.Ks - spot) <= 5 + 1e-9 ? { short: sat.Ks, offset: r2(sat.offset), frac: r4(sat.frac), natFrac: r4(sat.natFrac) } : null;
      // isotonic (PAVA) fit of mid/W vs offset: a deeper-ITM spread can never be worth less; this
      // removes leg-mid rounding/quote noise so the crossing isn't set by one noisy deep spread.
      const iso = pava(sp.map(s => s.frac));
      cell.f = {};
      for (const f of FS) {
        const qual = sp.filter(s => s.frac <= f);
        let g = null, censored = null;
        if (!sp.length) censored = 'noSpreads';
        else if (!qual.length) censored = 'noneQualify';
        else {
          const best = qual[qual.length - 1];
          if (best === sp[sp.length - 1]) censored = 'deepestInRangeQualifies';
          else g = best;
        }
        // interpolated crossing: first i where frac[i] <= f < frac[i+1] walking OTM->ITM
        let xOffset = null;
        for (let i = 0; i + 1 < sp.length; i++) {
          const a = sp[i], b = sp[i + 1];
          if (a.frac <= f && b.frac > f && b.offset - a.offset <= 10 + 1e-9) {
            xOffset = a.offset + (f - a.frac) / (b.frac - a.frac) * (b.offset - a.offset);
            break;
          }
        }
        // isotonic crossing: offset where the monotone fit reaches f (interpolated between grid spreads)
        let isoOffset = null, isoNat = null, isoCensored = null;
        if (!sp.length) isoCensored = 'noSpreads';
        else if (iso[0] > f) isoCensored = 'noneQualify';
        else if (iso[iso.length - 1] <= f) isoCensored = 'deepestInRangeQualifies';
        else {
          for (let i = 0; i + 1 < sp.length; i++) {
            if (iso[i] <= f && iso[i + 1] > f) {
              if (sp[i + 1].offset - sp[i].offset > 10 + 1e-9) { isoCensored = 'gap'; break; }
              const t = (f - iso[i]) / (iso[i + 1] - iso[i]);
              isoOffset = sp[i].offset + t * (sp[i + 1].offset - sp[i].offset);
              isoNat = sp[i].natFrac + t * (sp[i + 1].natFrac - sp[i].natFrac);
              break;
            }
          }
        }
        cell.f[f.toFixed(2)] = {
          isoCensored, isoOffsetPts: r2(isoOffset), isoOffsetSigma: isoOffset != null && sigmaPts ? r4(isoOffset / sigmaPts) : null, isoNatFrac: r4(isoNat),
          censored,
          K: g ? g.K : null, offsetPts: g ? r2(g.offset) : null,
          offsetSigma: g && sigmaPts ? r4(g.offset / sigmaPts) : null,
          midFrac: g ? r4(g.frac) : null, natFrac: g ? r4(g.natFrac) : null,
          xOffsetPts: r2(xOffset), xOffsetSigma: xOffset != null && sigmaPts ? r4(xOffset / sigmaPts) : null,
        };
      }
      // mark/W interpolated at offset exactly 0 (spread centered ON spot) — asymmetry probe
      let at0 = null;
      for (let i = 0; i + 1 < sp.length; i++) {
        const a = sp[i], b = sp[i + 1];
        if (a.offset <= 0 && b.offset >= 0 && b.offset - a.offset <= 10 + 1e-9) {
          at0 = b.offset === a.offset ? a.frac : a.frac + (0 - a.offset) / (b.offset - a.offset) * (b.frac - a.frac);
          break;
        }
      }
      cell.fracAtOffset0 = r4(at0);
      row.sides[side][W] = cell;
    }
  }
  return row;
}

function main() {
  const days = loadDedupedDays();
  const rows = [];
  const filesUsed = [];
  for (const d of days) {
    quality.datesWithSnapshots++;
    filesUsed.push({ date: d.date, file: d.file, snapshots: d.n });
    const ccs = d.ccs.slice().sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
    const closeMin = HALF_DAYS[d.date] || 16 * 60;
    const keyU = c => c.chainSnapshot.underlying;
    const keyS = c => JSON.stringify(c.chainSnapshot.strikes);
    for (let i = 0; i < ccs.length; i++) {
      quality.snapshotsTotal++;
      const c = ccs[i];
      const { mins } = etParts(c.time);
      if (mins >= closeMin) { quality.droppedAfterClose++; continue; }
      const prev = ccs[i - 1], next = ccs[i + 1];
      const stale = (prev && (keyU(prev) === keyU(c) || keyS(prev) === keyS(c))) || (next && (keyU(next) === keyU(c) || keyS(next) === keyS(c)));
      if (stale) { quality.droppedStale++; quality.staleDates[d.date] = (quality.staleDates[d.date] || 0) + 1; continue; }
      const row = analyzeSnapshot(d.date, c);
      if (row.parityFwdMinusSpot != null && Math.abs(row.parityFwdMinusSpot) > PARITY_DESYNC) { quality.droppedDesync = (quality.droppedDesync || 0) + 1; continue; }
      if (row.ivAtm == null || !row.sigmaPts) { quality.droppedNoIv++; (quality.noIvSamples ||= []).push(`${d.date} ${row.etTime}`); continue; }
      quality.kept++;
      rows.push(row);
    }
  }

  // ---------- checkpoint selection ----------
  const byDate = new Map();
  for (const r of rows) { if (!byDate.has(r.date)) byDate.set(r.date, []); byDate.get(r.date).push(r); }
  const cpRows = {}; // cp -> rows
  for (const cp of CHECKPOINTS) {
    cpRows[cp] = [];
    const t = toMin(cp);
    for (const [, rs] of byDate) {
      let best = null;
      for (const r of rs) if (Math.abs(r.etMin - t) <= TOL && (!best || Math.abs(r.etMin - t) < Math.abs(best.etMin - t))) best = r;
      if (best) cpRows[cp].push(best);
    }
  }
  const stat = arr => { const a = arr.filter(v => v != null && isFinite(v)).sort((x, y) => x - y); return { n: a.length, p25: r4(q(a, .25)), med: r4(q(a, .5)), p75: r4(q(a, .75)) }; };
  const fmtS = (s, k = 3) => s.n ? `${s.med.toFixed(k)} [${s.p25.toFixed(k)}..${s.p75.toFixed(k)}]` : '—';
  const fmtP = s => s.n ? `${s.med.toFixed(1)} [${s.p25.toFixed(1)}..${s.p75.toFixed(1)}]` : '—';

  const summary = {};
  const md = [];
  md.push('# NDX 0DTE debit-spread fill calibration (real captured chains)', '');
  md.push(`Generated ${new Date().toISOString()} by scripts/ndx-research/fill-calibration.js.`, '');
  md.push(`Source: candle-spread-archive, one file per date (most chainSnapshot candles). ${quality.datesWithSnapshots} dates with snapshots, ${quality.kept} snapshots kept of ${quality.snapshotsTotal}.`, '');
  md.push('Cells: median [p25..p75]. offset > 0 = ITM direction (bull: spot above spread center; bear: spot below). sigma = spot*IV_atm*sqrt(tau to close).',
    '"ISO" (primary) = offset where an isotonic (monotone non-decreasing in depth) fit of mid/W across the grid crosses f, interpolated between adjacent real spreads; nat/W interpolated at that point. "grid" = literal deepest grid spread whose raw MID <= f*W (noise-prone: one noisy deep spread can qualify). Censored = answer lies outside the ±80 snapshot (beyond) / even the most OTM spread costs more (none) / strike gap; excluded from stats and counted.', '');

  // header table: IV / sigma / data per checkpoint
  md.push('## Checkpoint context', '', '| ET | n dates | IV_atm | 1-sigma pts to close | parity fwd - spot (pts) |', '|---|---|---|---|---|');
  summary.context = {};
  for (const cp of CHECKPOINTS) {
    const rs = cpRows[cp];
    const iv = stat(rs.map(r => r.ivAtm)), sg = stat(rs.map(r => r.sigmaPts)), pf = stat(rs.map(r => r.parityFwdMinusSpot));
    summary.context[cp] = { iv, sigmaPts: sg, parityFwdMinusSpot: pf };
    md.push(`| ${cp} | ${rs.length} | ${fmtS(iv)} | ${fmtP(sg)} | ${fmtP(pf)} |`);
  }
  md.push('');

  summary.cells = {};
  for (const W of WIDTHS) {
    md.push(`## Width ${W}`, '');
    for (const side of SIDES) {
      md.push(`### ${side === 'bull' ? 'Bull call' : 'Bear put'} debit, W=${W}`, '');
      md.push('| ET | f | iso n | iso censored (beyond/none/gap) | ISO offset pts | ISO offset sigma | nat/W at iso | grid n | grid offset pts | grid offset sigma | grid nat/W |', '|---|---|---|---|---|---|---|---|---|---|---|');
      for (const cp of CHECKPOINTS) {
        const rs = cpRows[cp];
        for (const f of FS) {
          const k = f.toFixed(2);
          const cells = rs.map(r => r.sides[side][W].f[k]);
          const cB = cells.filter(c => c.censored === 'deepestInRangeQualifies').length;
          const cN = cells.filter(c => c.censored && c.censored !== 'deepestInRangeQualifies').length;
          const op = stat(cells.map(c => c.offsetPts)), os = stat(cells.map(c => c.offsetSigma));
          const xp = stat(cells.map(c => c.xOffsetPts)), xs = stat(cells.map(c => c.xOffsetSigma));
          const nf = stat(cells.map(c => c.natFrac));
          const ip = stat(cells.map(c => c.isoOffsetPts)), is = stat(cells.map(c => c.isoOffsetSigma)), inf = stat(cells.map(c => c.isoNatFrac));
          const iB = cells.filter(c => c.isoCensored === 'deepestInRangeQualifies').length, iN = cells.filter(c => c.isoCensored === 'noneQualify').length, iG = cells.filter(c => c.isoCensored === 'gap').length;
          (summary.cells[`${side}_${W}_${k}`] ||= {})[cp] = { isoN: ip.n, isoCensoredBeyond: iB, isoCensoredNone: iN, isoGap: iG, isoOffsetPts: ip, isoOffsetSigma: is, isoNatFrac: inf,
            gridN: op.n, censoredBeyond: cB, censoredNone: cN, offsetPts: op, offsetSigma: os, xOffsetPts: xp, xOffsetSigma: xs, natFrac: nf };
          md.push(`| ${cp} | ${k} | ${ip.n}/${rs.length} | ${iB}/${iN}/${iG} | ${fmtP(ip)} | ${fmtS(is, 2)} | ${fmtS(inf)} | ${op.n} | ${fmtP(op)} | ${fmtS(os, 2)} | ${fmtS(nf)} |`);
        }
      }
      md.push('');
      md.push(`Centered / sATM / on-spot mark per checkpoint (${side}, W=${W}):`, '');
      md.push('| ET | centered mid/W | centered nat/W | sATM mid/W | sATM nat/W | mid/W at offset 0 (interp) |', '|---|---|---|---|---|---|');
      for (const cp of CHECKPOINTS) {
        const cs = cpRows[cp].map(r => r.sides[side][W]);
        const a = stat(cs.map(c => c.centered && c.centered.frac)), b = stat(cs.map(c => c.centered && c.centered.natFrac));
        const c1 = stat(cs.map(c => c.sATM && c.sATM.frac)), d1 = stat(cs.map(c => c.sATM && c.sATM.natFrac));
        const z = stat(cs.map(c => c.fracAtOffset0));
        (summary.cells[`${side}_${W}_marks`] ||= {})[cp] = { centeredFrac: a, centeredNat: b, sATMFrac: c1, sATMNat: d1, fracAtOffset0: z };
        md.push(`| ${cp} | ${fmtS(a)} (n${a.n}) | ${fmtS(b)} | ${fmtS(c1)} (n${c1.n}) | ${fmtS(d1)} | ${fmtS(z)} (n${z.n}) |`);
      }
      md.push('');
    }
  }

  // ---------- call vs put asymmetry ----------
  md.push('## Call vs put asymmetry', '');
  md.push('Paired per snapshot: bull mid/W minus bear mid/W at the SAME offset (interpolated at offset 0), and bull ISO offset minus bear ISO offset at f=0.50 (negative = bull reaches f*W at a SHALLOWER depth, i.e. calls richer).', '');
  md.push('| ET | W | (bull - bear) mid/W at offset 0 | bull iso-offset - bear iso-offset @0.50 (pts) | same in sigma |', '|---|---|---|---|---|');
  summary.asymmetry = {};
  for (const cp of CHECKPOINTS) {
    for (const W of WIDTHS) {
      const d0 = [], dx = [], ds = [];
      for (const r of cpRows[cp]) {
        const bu = r.sides.bull[W], be = r.sides.bear[W];
        if (bu.fracAtOffset0 != null && be.fracAtOffset0 != null) d0.push(bu.fracAtOffset0 - be.fracAtOffset0);
        const xu = bu.f['0.50'], xe = be.f['0.50'];
        if (xu.isoOffsetPts != null && xe.isoOffsetPts != null) { dx.push(xu.isoOffsetPts - xe.isoOffsetPts); ds.push(xu.isoOffsetSigma - xe.isoOffsetSigma); }
      }
      const s0 = stat(d0), sx = stat(dx), ss = stat(ds);
      summary.asymmetry[`${cp}_${W}`] = { diffFracAt0: s0, diffXOffsetPts: sx, diffXOffsetSigma: ss };
      md.push(`| ${cp} | ${W} | ${fmtS(s0)} (n${s0.n}) | ${fmtP(sx)} (n${sx.n}) | ${fmtS(ss, 3)} |`);
    }
  }
  md.push('');

  // ---------- data quality ----------
  const pd = quality.parityDiffs.slice().sort((a, b) => a - b);
  const qOut = { ...quality, parityDiffs: undefined, parityFwdMinusSpot: { n: pd.length, p05: r2(q(pd, .05)), p25: r2(q(pd, .25)), med: r2(q(pd, .5)), p75: r2(q(pd, .75)), p95: r2(q(pd, .95)), absOver20: pd.filter(x => Math.abs(x) > 20).length } };
  md.push('## Data quality', '', '```', JSON.stringify(qOut, null, 2), '```', '');
  md.push('## Files used', '', ...filesUsed.map(f => `- ${f.date}: ${f.file} (${f.snapshots})`), '');

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'fill-calibration.json'), JSON.stringify({
    generatedAt: new Date().toISOString(), widths: WIDTHS, fs: FS, checkpoints: CHECKPOINTS, checkpointToleranceMin: TOL,
    halfDays: HALF_DAYS, quality: qOut, filesUsed, summary, rows,
  }));
  fs.writeFileSync(path.join(OUT_DIR, 'fill-calibration.md'), md.join('\n'));
  console.log(md.join('\n'));
}

if (require.main === module) main();
module.exports = { analyzeSnapshot };
