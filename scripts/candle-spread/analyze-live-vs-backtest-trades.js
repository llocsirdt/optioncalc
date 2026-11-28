#!/usr/bin/env node
'use strict';
/**
 * LIVE vs BACKTEST, TRADE BY TRADE (2026-11-18). For each (date, variant):
 *   - LIVE: the archived prod run (candle-spread-archive/NDX_<date>_<date>_<variant>.json). Every live number
 *     used here is a RECORDED one: booked open limit (state.positions[].limit, debit-canonical), booked cover
 *     limit (coverLimit), the eod_settlement per-position pnl and settle, and the Schwab quotes the engine
 *     stamped (placedMark/Bid/Ask + placedUnder, fillQuote, filledCover.placedMark, coverFillQuote).
 *   - BACKTEST: the current engine on the same day, built from raw 1m exactly like analyze-live-floors.js
 *     --backtest (buildDualDay over signal-lab-data/raw-1m, official close appended from the archive, attachSub1m,
 *     optsFor(v,{intradayIV,hasPx,openFillModel:'ladder',subBarFill:'1m'})) with opts.recordReplay = true so it
 *     hands back its positions. Backtest per-position pnl is computed at settle the way run-day-record.js does.
 *
 * MATCHING. Directional positions are paired by side and DECISION time (live openEpoch = the 5m candle the open
 * was decided on; backtest sigEpoch). Pairs are taken greedily by smallest |dt|, up to --tol minutes (default 10).
 * Floor-raise / wing / hedge positions are not paired: they are a bucket of their own.
 *
 * ATTRIBUTION (sums exactly to live terminal - backtest terminal):
 *   a  unmatched opens   — whole pnl of a position only one engine opened (signal/timing/gates)
 *   b  open price        — matched pair: -(live open - bt open) x 100
 *   c  cover price       — matched pair, both covered: -(live cover - bt cover) x 100
 *   d  cover fill        — matched pair, covered in ONE engine only: that cover's pnl contribution (+ if live covered)
 *   e  strike placement  — matched pair: settlement payoff difference of the legs held (open legs, plus cover legs
 *                          when both covered), both evaluated at the LIVE settle
 *   g  hedges            — floor-raise / wing / hedge positions (live minus backtest)
 *   f  settlement/other  — backtest repriced from its own settle to the live settle, plus any residual between the
 *                          recorded live per-position pnl and its leg recomputation (should be 0)
 *
 * MODEL vs REAL QUOTES. At every recorded live quote stamp, the backtest's pricing model (BS on the 15m band IV,
 * x intraday IV multiplier, x skew — the same inputs runDay5m uses on that bar) is evaluated for the SAME legs at the
 * SAME recorded underlying, and compared to the recorded Schwab mid. Signed debit-positive: model - real > 0 means
 * the model says the order costs the engine MORE than the market mid did. Cover-fill stamps carry no recorded
 * underlying: those use the NDX 1m bar interpolated to the stamp (DERIVED, flagged in the table).
 *
 * Usage: node scripts/candle-spread/analyze-live-vs-backtest-trades.js --date 2026-11-13[,2026-11-17]
 *          [--variants v7-10,v6-20,v9-20,v9-40] [--tol 10] [--md out.md] [--json out.json]
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const DATES = (arg('--date', '2026-11-13') || '').split(',').filter(Boolean);
const VARIANTS = (arg('--variants', 'v7-10,v6-20,v9-20,v9-40') || '').split(',').filter(Boolean);
const TOL = Number(arg('--tol', 10)) * 60000;
const MD = arg('--md'), JSON_OUT = arg('--json');
// --coverFillCloses N: run the backtest side with the 1m-close cover dwell experiment (runDay5m opts.coverFillCloses).
const COVER_CLOSES = Number(arg('--coverFillCloses', 0)) || 0;
const ARCH = path.join(ROOT, 'candle-spread-archive');
const RAW = path.join(ROOT, 'signal-lab-data', 'raw-1m');
const BT = path.join(ROOT, 'server/src/candle-spread/backtest');

const etHM = (ms) => {
  if (ms == null) return '—';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${String((+p.hour) % 24).padStart(2, '0')}:${p.minute}`;
};
const etMin = (ms) => { const [h, m] = etHM(ms).split(':').map(Number); return h * 60 + m; };
const payoff = (legs, S) => (legs || []).reduce((a, l) => {
  const it = l.type === 'C' ? Math.max(0, S - l.strike) : Math.max(0, l.strike - S);
  return a + (l.side === 'long' ? 1 : -1) * it;
}, 0);
const r2 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);
const money = (n) => (n == null ? '—' : (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString());
const px = (n) => (n == null ? '—' : Number(n).toFixed(2));
const strikes = (legs) => (legs || []).map((l) => `${l.side === 'long' ? '+' : '-'}${l.strike}${l.type}`).join(' ');
const qTime = (chainAt) => { const m = /^q(\d+)$/.exec(chainAt || ''); return m ? +m[1] : null; };
const isHedgeLive = (p) => p.hedge || p.wing || ['raise', 'wing', 'offset', 'fly', 'hedge'].includes(p.side) || !['bull', 'bear'].includes(p.side);
const isHedgeBt = (p) => !!(p.hedge || p.wing) || !['bull', 'bear'].includes(p.side);

// ── raw 1m ─────────────────────────────────────────────────────────────────────────────────────────────────────
const rawCache = {};
const loadRaw = (sym) => {
  if (rawCache[sym]) return rawCache[sym];
  const seen = new Set(), out = [];
  for (const f of fs.readdirSync(RAW).filter((x) => x.startsWith(sym + '-') && x.endsWith('.json')).sort()) {
    for (const c of JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8')).candles || []) {
      if (c.datetime == null || seen.has(c.datetime)) continue; seen.add(c.datetime); out.push(c);
    }
  }
  return (rawCache[sym] = out.sort((a, b) => a.datetime - b.datetime));
};
const priceHistory = async (sym, { startDate, endDate }) => {
  const src = sym.includes('NQ') ? loadRaw('NQ') : loadRaw('NDX');
  return { candles: src.filter((c) => c.datetime >= startDate && c.datetime < endDate) };
};
// NDX at a stamp from the 1m bar containing it (linear open->close). DERIVED — used only where live recorded none.
function ndxAt(t) {
  const a = loadRaw('NDX');
  let lo = 0, hi = a.length - 1, k = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (a[m].datetime <= t) { k = m; lo = m + 1; } else hi = m - 1; }
  if (k < 0) return null;
  const c = a[k], f = Math.min(1, Math.max(0, (t - c.datetime) / 60000));
  return c.open + (c.close - c.open) * f;
}

// ── backtest pricing model at an arbitrary stamp ───────────────────────────────────────────────────────────────
let E, eng, bs;
function modelMark(day, legs, t, S) {
  // the bar the engine would be standing on at t: the last bar with dt <= t
  let bar = null;
  for (const b of day.bars) { if (b.dt <= t) bar = b; else break; }
  if (!bar || !legs || !legs.length || !(S > 0)) return null;
  const A = bar.analysis;
  let iv = bs.ivFromRelBandWidth((A['15m'].bbupper - A['15m'].bblower) / A['15m'].close);
  iv *= E.ivMultAt(E.etMinute(bar.dt));          // intradayIV (on for every compared variant)
  const tau = bs.tauFromTime(t);
  const band = S * iv * Math.sqrt(tau);
  const vol = band > 0 ? ((type, K) => iv * E.skewMultAt((K - S) / band)) : iv;   // ivSkew (on for the roster)
  return eng.legsMark(legs, S, tau, vol);
}

// ── one variant-day ────────────────────────────────────────────────────────────────────────────────────────────
function liveRecord(date, variant) {
  const f = path.join(ARCH, `NDX_${date}_${date}_${variant}.json`);
  if (!fs.existsSync(f)) return null;
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

function analyze(date, variant, day, run, rec) {
  const st = [...(rec.events || [])].reverse().find((e) => e.type === 'eod_settlement');
  const S = st.settle;
  const W = run.spreadWidth || (rec.config && rec.config.spreadWidth) || 10;
  const sePnl = Object.fromEntries((st.positions || []).map((p) => [p.id, p.pnl]));
  // live-only quote gates, counted from the recorded decisions: cover marks at/through the limit that the engine
  // REFUSED as bad quotes (per position), and bars on which the floor-raise planner skipped structures as insane quotes
  const afterFinal = (id, target) => {
    const ds = [];
    for (const e of rec.events || []) for (const d of e.decisions || []) if (d.positionId === id) ds.push({ t: Date.parse(e.time), d });
    let setAt = null;
    for (const x of ds) if (/^cover-(giveup|reprice|rest|restrike)$/.test(x.d.action)) setAt = x.t;
    // cover decisions only (c2o-escalate etc. carry the OPEN's mark), and not the marks the engine itself refused as bad
    const marks = ds.filter((x) => setAt != null && x.t >= setAt && /^cover-/.test(x.d.action) && x.d.action !== 'cover-badquote' && Number.isFinite(x.d.mark)).map((x) => x.d.mark);
    const best = marks.length ? Math.min(...marks) : null;
    return { setAt, n: marks.length, best, reached: best != null && best <= target + 1e-9 };
  };
  const badQ = new Map(); let raiseInsaneBars = 0, raiseInsaneStructs = 0, raiseBadQuote = 0;
  for (const e of rec.events || []) for (const d of e.decisions || []) {
    if (d.action === 'cover-badquote' && d.positionId) badQ.set(d.positionId, (badQ.get(d.positionId) || 0) + 1);
    if (d.action === 'raise-quote-insane') { raiseInsaneBars++; raiseInsaneStructs += d.count || 0; }
    if (d.action === 'raise-badquote') raiseBadQuote++;
  }
  // LIVE positions (filled only; unfilled attempts listed separately)
  const livePos = (rec.state.positions || []).filter((p) => p && p.legs);
  const liveUnfilled = livePos.filter((p) => !p.filled);
  const L = livePos.filter((p) => p.filled).map((p) => {
    const recomputed = 100 * (payoff(p.legs, S) - p.limit + (p.covered && p.coverLegs ? payoff(p.coverLegs, S) - p.coverLimit : 0));
    const fc = p.filledCover || null, pc = p.pendingCover || null;
    return {
      id: p.id, side: p.side, hedge: isHedgeLive(p), dec: p.openEpoch || p.placedEpoch, fill: p.fillEpoch || null,
      legs: p.legs, open: p.limit, sentNet: p.sentNet || null, covered: !!p.covered,
      coverLegs: p.covered ? p.coverLegs : null, cover: p.covered ? p.coverLimit : null, coverAt: p.covered ? (p.coverFilledAt || p.coverEpoch) : null,
      coverGeom: p.coverGeometry || null,
      pnl: sePnl[p.id] != null ? sePnl[p.id] : null, recomputed,
      pending: !p.covered && pc ? { target: pc.target, markLow: pc.markLow, gaveUp: !!pc.gaveUp, looks: pc.looks, atOrThrough: pc.atOrThrough || 0, legs: pc.legs, geom: pc.geometry, restruck: !!pc.restruckForGiveUp,
        sentNet: pc.sentNet || 'DEBIT', sentCredit: pc.sentCredit != null ? pc.sentCredit : null,
        // after = the logged canonical marks once the FINAL working price was set (give-up / last reprice): the engine
        // looks every ~30s but logs a decision only on a reprice/dwell/badquote, so this best mark is a SAMPLE (upper bound)
        after: afterFinal(p.id, pc.target),
        badQuotes: badQ.get(p.id) || 0 } : null,
      raw: p, fc,
    };
  });
  // BACKTEST
  const o = E.optsFor(run, { intradayIV: true, hasPx: true, where: 'analyze-live-vs-backtest-trades', openFillModel: 'ladder', subBarFill: '1m', ...(COVER_CLOSES > 0 ? { coverFillCloses: COVER_CLOSES } : {}) });
  o.recordReplay = true;
  const fn = (A, p, ctx) => run.signalFn(A, p, { ...ctx, cfg: run.signalCfg || {} });
  // STAMPING (bookkeeping only): floor-raise / offset hedges carry no openEpoch in the engine's replay record. The
  // engine's study hook (opts.giveUpTap.bar) reports each bar as it is acted on; positions pushed while that bar is
  // current are stamped with it. The hook is inert for decisions (it only reads), and the stamp is a new field.
  let curBar = null;
  o.giveUpTap = { bar: (i, S0, px0, tau0, iv0, nowET) => { curBar = { i, S: S0, dt: day.bars[i].dt, nowET }; }, trigger: () => {} };
  const origPush = Array.prototype.push;
  // eslint-disable-next-line no-extend-native
  Array.prototype.push = function (...items) {
    for (const it of items) if (it && typeof it === 'object' && it.hedge === true && it._stampEpoch == null && curBar) { it._stampEpoch = curBar.dt; it._stampS = curBar.S; }
    return origPush.apply(this, items);
  };
  let r;
  try { r = E.runDay5m(day.bars, fn, o); } finally { Array.prototype.push = origPush; }
  const btS = r.settle;
  const pnlAt = (p, x) => 100 * (payoff(p.legs, x) - (p.limit || 0) + (p.covered ? payoff(p.coverLegs, x) - (p.coverLimit || 0) : 0));
  const B = (r.positions || []).map((p, i) => ({
    id: `bt-${i}`, side: p.side, hedge: isHedgeBt(p), dec: p.sigEpoch || p.openEpoch || p._stampEpoch || null, fill: p.openEpoch || p._stampEpoch || null,
    stampS: p._stampS != null ? p._stampS : null, kind: p.floorRaise ? 'floor-raise' : p.wing ? 'wing' : p.fly ? 'fly' : p.hedge ? 'offset/harvest' : null,
    legs: p.legs, open: p.limit, covered: !!p.covered, coverLegs: p.covered ? p.coverLegs : null, cover: p.covered ? p.coverLimit : null,
    coverAt: p.covered ? p.coverEpoch : null, coverStyle: p.coverStyle || null, openReason: p.openReason || null, openUnder: p.openUnder,
    pnlOwn: pnlAt(p, btS), pnl: pnlAt(p, S),
    pending: !p.covered && p.pendingCover ? { target: p.pendingCover.target, legs: p.pendingCover.legs, src: p.pendingCover.src || null, placedMs: p.pendingCover.placedMs || null } : null,
    raw: p,
  }));
  // backtest covers: would the cover bar's 1m CLOSES (not just the bar's extreme the engine fills on) have reached it?
  for (const b of B) {
    if (b.hedge || !b.covered || b.coverAt == null) continue;
    const bar = day.bars.find((x) => x.dt === b.coverAt);
    if (!bar || !bar.sub1m || !bar.sub1m.length) continue;
    let mc = null;
    for (const c of bar.sub1m) { const m = modelMark(day, b.coverLegs, bar.dt, c.close); if (m != null && (mc == null || m < mc)) mc = m; }
    b.coverMinClose = mc; b.extOnly = mc != null && mc > b.cover + 1e-9;
  }
  // sensitivity: the same day with covers tested at the bar CLOSE only (the engine's own pessimistic bound)
  const o2 = E.optsFor(run, { intradayIV: true, hasPx: true, where: 'analyze-live-vs-backtest-trades', openFillModel: 'ladder', subBarFill: '1m', ...(COVER_CLOSES > 0 ? { coverFillCloses: COVER_CLOSES } : {}) });
  o2.coverFillAtClose = true;
  const btAtClose = E.runDay5m(day.bars, fn, o2).terminal;
  // backtest uncovered: was its cover price ever reached by the MODEL (1m extremes, from placement to 15:55)?
  for (const b of B) {
    if (!b.pending || !b.pending.legs) continue;
    const from = b.pending.placedMs || b.fill || b.dec;
    let best = null;
    for (const c of loadRaw('NDX')) {
      if (c.datetime < from || etMin(c.datetime) > 955 || c.datetime > Date.parse(`${date}T21:00:00Z`)) continue;
      for (const x of [c.high, c.low]) { const m = modelMark(day, b.pending.legs, c.datetime, x); if (m != null && (best == null || m < best)) best = m; }
    }
    b.pending.modelLow = best;
  }

  // ── MATCH ─────────────────────────────────────────────────────────────────────────────────────────────────
  const Ld = L.filter((x) => !x.hedge), Bd = B.filter((x) => !x.hedge);
  const cands = [];
  for (const l of Ld) for (const b of Bd) if (l.side === b.side && l.dec != null && b.dec != null && Math.abs(l.dec - b.dec) <= TOL) cands.push({ l, b, dt: Math.abs(l.dec - b.dec) });
  cands.sort((x, y) => x.dt - y.dt || x.l.dec - y.l.dec);
  const usedL = new Set(), usedB = new Set(), pairs = [];
  for (const c of cands) { if (usedL.has(c.l.id) || usedB.has(c.b.id)) continue; usedL.add(c.l.id); usedB.add(c.b.id); pairs.push(c); }
  pairs.sort((x, y) => x.l.dec - y.l.dec);
  const liveOnly = Ld.filter((x) => !usedL.has(x.id)), btOnly = Bd.filter((x) => !usedB.has(x.id));

  // ── ATTRIBUTE ─────────────────────────────────────────────────────────────────────────────────────────────
  const bk = { a: 0, b: 0, c: 0, d: 0, e: 0, g: 0, f: 0 };
  const liveTerm = st.terminalPnl, btTerm = r.terminal;
  for (const x of liveOnly) bk.a += x.pnl;
  for (const x of btOnly) bk.a -= x.pnl;
  for (const pr of pairs) {
    const { l, b } = pr;
    const parts = { b: -(l.open - b.open) * 100, c: 0, d: 0, e: 100 * (payoff(l.legs, S) - payoff(b.legs, S)) };
    if (l.covered && b.covered) {
      parts.c = -(l.cover - b.cover) * 100;
      parts.e += 100 * (payoff(l.coverLegs, S) - payoff(b.coverLegs, S));
    } else if (l.covered) parts.d = 100 * (payoff(l.coverLegs, S) - l.cover);
    else if (b.covered) parts.d = -100 * (payoff(b.coverLegs, S) - b.cover);
    // the pieces are computed from booked prices; any difference from the RECORDED live pnl lands in f
    parts.f = (l.pnl - b.pnl) - (parts.b + parts.c + parts.d + parts.e);
    pr.parts = parts;
    for (const k of Object.keys(parts)) bk[k] += parts[k];
  }
  for (const x of L.filter((y) => y.hedge)) bk.g += x.pnl;
  for (const x of B.filter((y) => y.hedge)) bk.g -= x.pnl;
  // settlement: backtest repriced at the live settle, and terminal-vs-position-sum residuals on both sides
  const btSumOwn = B.reduce((a, x) => a + x.pnlOwn, 0), btSumLive = B.reduce((a, x) => a + x.pnl, 0);
  const liveSum = L.reduce((a, x) => a + x.pnl, 0);
  bk.f += (btSumLive - btSumOwn) + (btSumOwn - btTerm) + (liveTerm - liveSum);
  const gap = liveTerm - btTerm;
  const check = Object.values(bk).reduce((a, x) => a + x, 0) - gap;

  // ── MODEL vs REAL QUOTES (live stamps) ────────────────────────────────────────────────────────────────────
  const quotes = [];
  const addQ = (kind, t, legs, real, bid, ask, Sx, derivedS, booked) => {
    if (t == null || real == null || !legs) return;
    const m = modelMark(day, legs, t, Sx);
    if (m == null) return;
    quotes.push({ kind, t, hm: etHM(t), legs: strikes(legs), real, bid, ask, model: m, S: Sx, derivedS, booked });
  };
  for (const x of L) {
    const p = x.raw;
    if (x.hedge) continue;
    const sent = p.sentLegs || p.legs;
    const tP = qTime(p.fillQuote && p.fillQuote.looks && p.fillQuote.looks[0] && p.fillQuote.looks[0].c) || p.placedEpoch;
    if (p.placedMark != null && p.placedUnder) addQ('open@place', tP, sent, p.placedMark, p.placedBid, p.placedAsk, p.placedUnder, false, p.sentNet === 'CREDIT' ? -p.sentLimit : p.sentLimit);
    if (p.fillQuote && p.fillQuote.legs && p.fillUnder) {
      const fl = p.fillQuote.legs.map((q) => ({ side: q.side, type: q.type, strike: q.strike }));
      addQ('open@fill', qTime(p.fillQuote.chainAt) || p.fillEpoch, fl, p.fillQuote.mark, p.fillQuote.bid, p.fillQuote.ask, p.fillUnder, false, p.sentNet === 'CREDIT' ? -p.sentLimit : p.sentLimit);
    }
    const c = p.covered ? p.filledCover : p.pendingCover;
    if (c && c.legs && c.placedMark != null && c.placedUnder) {
      addQ(p.covered ? 'cover@place' : 'cover@place(unfilled)', qTime(c.placedChainAt) || c.placedEpoch, c.legs, c.placedMark, c.placedBid, c.placedAsk, c.placedUnder, false, c.target);
    }
    if (p.covered && p.coverFillQuote && p.coverFillQuote.legs) {
      const t = qTime(p.coverFillQuote.chainAt) || p.coverFilledAt;
      const cl = p.coverFillQuote.legs.map((q) => ({ side: q.side, type: q.type, strike: q.strike }));
      addQ('cover@fill', t, cl, p.coverFillQuote.mark, p.coverFillQuote.bid, p.coverFillQuote.ask, ndxAt(t), true, p.coverLimit);
    }
  }

  return { date, variant, W, settle: S, btSettle: btS, liveTerm, btTerm, gap, bk, check, pairs, liveOnly, btOnly,
    liveHedges: L.filter((x) => x.hedge), btHedges: B.filter((x) => x.hedge), liveUnfilled, L, B, quotes,
    btStats: { opens: r.opens, filled: r.filled, naked: r.naked, giveUps: r.giveUps, openMissed: r.openMissed }, btAtClose,
    liveGates: { raiseInsaneBars, raiseInsaneStructs, raiseBadQuote, coverBadQuote: [...badQ.values()].reduce((a, x) => a + x, 0) } };
}

// ── REPORT ─────────────────────────────────────────────────────────────────────────────────────────────────────
function tbucket(hm) { const m = +hm.slice(0, 2) * 60 + +hm.slice(3); return m < 630 ? '09:30-10:30' : m < 720 ? '10:30-12:00' : m < 840 ? '12:00-14:00' : '14:00-16:00'; }
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };

function lvWhy(pd) {
  const best = pd.sentNet === 'CREDIT' && pd.sentCredit != null
    ? `sent as credit ${px(pd.sentCredit)}, best real credit ${px(pd.markLow != null ? -pd.markLow : null)}`
    : `target ${px(pd.target)}, best real mark ${px(pd.markLow)}`;
  const a = pd.after || {};
  const aft = a.n ? `; after the final price (${etHM(a.setAt)}) best logged mark ${px(a.best)} over ${a.n} samples${a.reached ? ' = AT/THROUGH the limit' : ''}` : '; no mark logged after the final price';
  return `live: ${best} (best over the order's life)${pd.gaveUp ? ', gave up' : ''}${aft}${pd.badQuotes ? `; ${pd.badQuotes} at/through marks refused as bad quotes` : ''}`;
}

function render(results) {
  const out = [];
  out.push(`# Live vs backtest, trade by trade: ${DATES.join(', ')}`);
  out.push('');
  out.push(`Variants: ${VARIANTS.join(', ')}. Match tolerance ${TOL / 60000} min on the open DECISION candle (live openEpoch vs backtest sigEpoch), same side.`);
  out.push('Live numbers are the recorded ones (booked limit / coverLimit, eod_settlement pnl and settle, stamped Schwab quotes). Backtest = current engine, raw-1m day build, ladder opens + 1m sub-bar covers, settled at the archived close.');
  out.push('');
  out.push('## Attribution (live terminal - backtest terminal)');
  out.push('');
  out.push('Buckets: a = opened in one engine only; b = open price on matched opens; c = cover price (both covered); d = covered in one engine only; e = strike placement (payoff of the legs held, at the live settle); g = floor-raise/wing/hedge positions; f = settlement + residual.');
  out.push('');
  out.push('| date | variant | live | backtest | gap | a unmatched opens | b open price | c cover price | d cover filled in one only | e strikes | g hedges | f settle/other | pairs | live-only | bt-only |');
  out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  const tot = { gap: 0, a: 0, b: 0, c: 0, d: 0, e: 0, g: 0, f: 0 };
  for (const R of results) {
    out.push(`| ${R.date} | ${R.variant} | ${money(R.liveTerm)} | ${money(R.btTerm)} | ${money(R.gap)} | ${money(R.bk.a)} | ${money(R.bk.b)} | ${money(R.bk.c)} | ${money(R.bk.d)} | ${money(R.bk.e)} | ${money(R.bk.g)} | ${money(R.bk.f)} | ${R.pairs.length} | ${R.liveOnly.length} | ${R.btOnly.length} |`);
    tot.gap += R.gap; for (const k of 'abcdegf') tot[k] += R.bk[k];
  }
  out.push(`| **total** | | | | **${money(tot.gap)}** | **${money(tot.a)}** | **${money(tot.b)}** | **${money(tot.c)}** | **${money(tot.d)}** | **${money(tot.e)}** | **${money(tot.g)}** | **${money(tot.f)}** | | | |`);
  out.push('');
  const bad = results.filter((R) => Math.abs(R.check) > 1);
  out.push(bad.length ? `WARNING: buckets do not sum to the gap on ${bad.map((R) => `${R.date} ${R.variant} (${money(R.check)})`).join(', ')}` : 'Buckets sum to the gap exactly on every variant-day.');
  out.push('');

  // matched-pair aggregates
  out.push('## Matched opens: price and cover summary');
  out.push('');
  out.push('| date | variant | pairs | avg open live | avg open bt | live-bt open (per spread) | both covered | live only covered | bt only covered | neither | avg cover live | avg cover bt (both covered) | avg lock live (W-open-cover) | avg lock bt | median cover delay live / bt (min) |');
  out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const R of results) {
    const P = R.pairs, both = P.filter((p) => p.l.covered && p.b.covered);
    const dl = (p) => (p.l.coverAt && p.l.fill ? (p.l.coverAt - p.l.fill) / 60000 : null), db = (p) => (p.b.coverAt && p.b.fill ? (p.b.coverAt - p.b.fill) / 60000 : null);
    out.push(`| ${R.date} | ${R.variant} | ${P.length} | ${px(mean(P.map((p) => p.l.open)))} | ${px(mean(P.map((p) => p.b.open)))} | ${px(mean(P.map((p) => p.l.open - p.b.open)))} | ${both.length} | ${P.filter((p) => p.l.covered && !p.b.covered).length} | ${P.filter((p) => !p.l.covered && p.b.covered).length} | ${P.filter((p) => !p.l.covered && !p.b.covered).length} | ${px(mean(both.map((p) => p.l.cover)))} | ${px(mean(both.map((p) => p.b.cover)))} | ${px(mean(both.map((p) => R.W - p.l.open - p.l.cover)))} | ${px(mean(both.map((p) => R.W - p.b.open - p.b.cover)))} | ${px(median(P.map(dl).filter((x) => x != null)))} / ${px(median(P.map(db).filter((x) => x != null)))} |`);
  }
  out.push('');
  out.push('Fill-model and live-gate diagnostics:');
  out.push('');
  out.push('| date | variant | bt covers (directional) | bt covers reachable only on the bar extreme (1m closes never got there) | bt terminal | bt terminal, covers tested at bar close | live cover marks refused as bad quotes | live floor-raise bars with insane-quote skips (structures) |');
  out.push('|---|---|---|---|---|---|---|---|');
  for (const R of results) {
    const bc = R.B.filter((x) => !x.hedge && x.covered && x.coverMinClose !== undefined);
    out.push(`| ${R.date} | ${R.variant} | ${bc.length} | ${bc.filter((x) => x.extOnly).length} | ${money(R.btTerm)} | ${money(R.btAtClose)} | ${R.liveGates.coverBadQuote} | ${R.liveGates.raiseInsaneBars} (${R.liveGates.raiseInsaneStructs}) |`);
  }
  out.push('');
  out.push('Lock = W - open - cover per covered pair (the pnl a covered pair locks; negative = a tent bought at a premium). Cover delay: live from fillEpoch to coverFilledAt, backtest from its open fill bar to its cover bar.');
  out.push('');

  for (const R of results) {
    out.push(`## ${R.date} ${R.variant} — live ${money(R.liveTerm)} vs backtest ${money(R.btTerm)} (gap ${money(R.gap)})`);
    out.push('');
    out.push(`Settle live ${R.settle} / backtest ${R.btSettle}. Live: ${R.L.filter((x) => !x.hedge).length} directional fills (${R.liveUnfilled.length} unfilled attempts), ${R.L.filter((x) => !x.hedge && !x.covered).length} uncovered at close, ${R.liveHedges.length} hedges. Backtest: ${R.B.filter((x) => !x.hedge).length} directional, ${R.B.filter((x) => !x.hedge && !x.covered).length} uncovered, ${R.btHedges.length} hedges (engine giveUps ${R.btStats.giveUps}, openMissed ${R.btStats.openMissed}).`);
    out.push('');
    out.push('Matched pairs (live | backtest):');
    out.push('');
    out.push('| dec live/bt | side | strikes live | strikes bt | open live | open bt | cover live (time) | cover bt (time) | pnl live | pnl bt | b open | c cover | d cov-fill | e strikes | why uncovered |');
    out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const p of R.pairs) {
      const why = [];
      if (!p.l.covered && p.l.pending) why.push(lvWhy(p.l.pending));
      if (!p.b.covered && p.b.pending) why.push(`bt: target ${px(p.b.pending.target)}, best model mark ${px(p.b.pending.modelLow)}${p.b.pending.modelLow > p.b.pending.target ? ' (never reached)' : ''}`);
      if (!p.l.covered && !p.l.pending) why.push('live: no cover resting');
      if (!p.b.covered && !p.b.pending) why.push('bt: no cover resting');
      out.push(`| ${etHM(p.l.dec)}/${etHM(p.b.dec)} | ${p.l.side} | ${strikes(p.l.legs)} | ${strikes(p.b.legs)} | ${px(p.l.open)}${p.l.sentNet === 'CREDIT' ? ' cr' : ''} | ${px(p.b.open)} | ${p.l.covered ? `${px(p.l.cover)} (${etHM(p.l.coverAt)})` : 'none'} | ${p.b.covered ? `${px(p.b.cover)} (${etHM(p.b.coverAt)})` : 'none'} | ${money(p.l.pnl)} | ${money(p.b.pnl)} | ${money(p.parts.b)} | ${money(p.parts.c)} | ${money(p.parts.d)} | ${money(p.parts.e)} | ${why.join('; ')} |`);
    }
    out.push('');
    if (R.liveOnly.length || R.btOnly.length) {
      out.push('Unmatched (opened in one engine only):');
      out.push('');
      out.push('| engine | dec | side | strikes | open | cover (time) | pnl |');
      out.push('|---|---|---|---|---|---|---|');
      for (const x of R.liveOnly) out.push(`| live | ${etHM(x.dec)} | ${x.side} | ${strikes(x.legs)} | ${px(x.open)} | ${x.covered ? `${px(x.cover)} (${etHM(x.coverAt)})` : `none${x.pending ? ` (${lvWhy(x.pending)})` : ''}`} | ${money(x.pnl)} |`);
      for (const x of R.btOnly) out.push(`| bt | ${etHM(x.dec)} | ${x.side} | ${strikes(x.legs)} | ${px(x.open)} | ${x.covered ? `${px(x.cover)} (${etHM(x.coverAt)})` : `none${x.pending ? ` (target ${px(x.pending.target)}, best model ${px(x.pending.modelLow)})` : ''}`} | ${money(x.pnl)} |`);
      out.push('');
    }
    if (R.liveUnfilled.length) out.push(`Live unfilled open attempts: ${R.liveUnfilled.map((p) => `${etHM(p.openEpoch)} ${p.side} ${strikes(p.legs)} @${px(p.limit)}`).join('; ')}.\n`);
    if (R.liveHedges.length || R.btHedges.length) {
      out.push('Hedges (floor-raise / wing / offset; held to settle):');
      out.push('');
      out.push('| engine | time | kind | legs | price | spot then | pnl |');
      out.push('|---|---|---|---|---|---|---|');
      for (const x of R.liveHedges) out.push(`| live | ${etHM(x.fill || x.dec)} | ${x.side} | ${strikes(x.legs)} | ${px(x.open)} | ${x.raw && x.raw.placedUnder ? px(x.raw.placedUnder) : '—'} | ${money(x.pnl)} |`);
      for (const x of R.btHedges) out.push(`| bt | ${etHM(x.fill)} | ${x.kind} | ${strikes(x.legs)} | ${px(x.open)} | ${px(x.stampS)} | ${money(x.pnl)} |`);
      out.push('');
    }
  }

  // model vs real
  const Q = results.flatMap((R) => R.quotes.map((q) => ({ ...q, date: R.date, variant: R.variant, W: R.W })));
  out.push('## Model vs real quotes at live stamps');
  out.push('');
  out.push('Model = the backtest pricing (15m band IV x intraday multiplier x skew) for the SAME legs at the SAME recorded underlying and time. Real = recorded Schwab mid. Debit-positive; model - real > 0 = the model makes the order DEARER than the market mid. $ per 1-lot (x100). "in NBBO" = model inside the recorded natural bid/ask. cover@fill rows use an NDX underlying interpolated from 1m bars (DERIVED; the live record stamps none there).');
  out.push('');
  out.push('| kind | width | time bucket | n | mean model-real | median | mean |model-real| | model dearer | model in NBBO | mean real spread (ask-bid) |');
  out.push('|---|---|---|---|---|---|---|---|---|---|');
  const groups = new Map();
  for (const q of Q) { const k = `${q.kind}|${q.W}|${tbucket(q.hm)}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(q); }
  for (const k of [...groups.keys()].sort()) {
    const g = groups.get(k), d = g.map((q) => 100 * (q.model - q.real));
    const [kind, w, tb] = k.split('|');
    const inN = g.filter((q) => q.bid != null && q.ask != null && q.model >= q.bid && q.model <= q.ask).length;
    out.push(`| ${kind}${g[0].derivedS ? ' (S derived)' : ''} | ${w} | ${tb} | ${g.length} | ${money(mean(d))} | ${money(median(d))} | ${money(mean(d.map(Math.abs)))} | ${g.filter((q) => q.model > q.real).length}/${g.length} | ${inN}/${g.length} | ${money(mean(g.filter((q) => q.bid != null && q.ask != null).map((q) => 100 * (q.ask - q.bid))))} |`);
  }
  out.push('');
  out.push('Totals by kind (all widths, all times):');
  out.push('');
  out.push('| kind | n | mean model-real | median | model dearer |');
  out.push('|---|---|---|---|---|');
  const byKind = new Map();
  for (const q of Q) { if (!byKind.has(q.kind)) byKind.set(q.kind, []); byKind.get(q.kind).push(q); }
  for (const [k, g] of [...byKind.entries()].sort()) {
    const d = g.map((q) => 100 * (q.model - q.real));
    out.push(`| ${k} | ${g.length} | ${money(mean(d))} | ${money(median(d))} | ${g.filter((q) => q.model > q.real).length}/${g.length} |`);
  }
  out.push('');
  return out.join('\n') + '\n';
}

(async () => {
  const { buildDualDay } = require(path.join(BT, 'day-builder'));
  E = require(path.join(BT, 'backtest-v6-5m'));
  E.optsFor = require(path.join(BT, 'opts-for')).optsFor;
  eng = require(path.join(BT, 'backtest-v4')); bs = eng.bs;
  const { buildRuns } = require(path.join(ROOT, 'server/src/candle-spread/index'));
  const runs = buildRuns();
  const results = [];
  for (const date of DATES) {
    const recs = VARIANTS.map((v) => [v, liveRecord(date, v)]).filter(([, r]) => r);
    if (!recs.length) { console.error(`no live records for ${date}`); continue; }
    const day = await buildDualDay(date, priceHistory);
    if (!day) { console.error(`no bars for ${date}`); continue; }
    const close = recs[0][1].state.sessionClose || ([...recs[0][1].events].reverse().find((e) => e.type === 'eod_settlement') || {}).settle;
    if (close > 0) {
      const last = day.bars[day.bars.length - 1], t1600 = Date.parse(`${date}T21:00:00Z`);
      if (t1600 > last.dt) day.bars.push({ dt: t1600, analysis: last.analysis, px: { open: close, high: close, low: close, close }, fifteen: true, officialClose: true });
    }
    E.attachSub1m([day], RAW);
    for (const [v, rec] of recs) {
      const run = runs.find((x) => x.variant === v);
      if (!run) { console.error(`unknown variant ${v}`); continue; }
      if (!([...rec.events].reverse().find((e) => e.type === 'eod_settlement'))) { console.error(`${date} ${v}: no eod_settlement`); continue; }
      results.push(analyze(date, v, day, run, rec));
    }
  }
  const md = render(results);
  if (MD) { fs.writeFileSync(MD, md); console.log(`wrote ${MD}`); } else process.stdout.write(md);
  if (JSON_OUT) {
    const slim = results.map((R) => ({ date: R.date, variant: R.variant, liveTerm: R.liveTerm, btTerm: R.btTerm, gap: R.gap, buckets: R.bk, settle: R.settle, btSettle: R.btSettle,
      pairs: R.pairs.map((p) => ({ dt: p.dt, live: { ...p.l, raw: undefined, fc: undefined }, bt: { ...p.b, raw: undefined }, parts: p.parts })),
      liveOnly: R.liveOnly.map((x) => ({ ...x, raw: undefined, fc: undefined })), btOnly: R.btOnly.map((x) => ({ ...x, raw: undefined })),
      liveHedges: R.liveHedges.map((x) => ({ ...x, raw: undefined, fc: undefined })), btHedges: R.btHedges.map((x) => ({ ...x, raw: undefined })), quotes: R.quotes }));
    fs.writeFileSync(JSON_OUT, JSON.stringify(slim, null, 1));
    console.log(`wrote ${JSON_OUT}`);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
