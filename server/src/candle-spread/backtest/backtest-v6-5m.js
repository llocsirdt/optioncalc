#!/usr/bin/env node
'use strict';
/**
 * v6 5m-STEP backtest — steps the engine every 5m (not 15m), pricing/filling/settling off the 5m
 * candle, so v6 can ACT between 15m closes on a confirmed 5m reversal (ctx.isFifteen=false on
 * intra-15m bars; see v6-signals.js). Compares v6-5m against the FROZEN v5 baseline, which is run on
 * the 15m-close subset of the same 5m dataset (identical underlying data). Tent geometry + resting-fill
 * + BS pricing are the same as the frozen engine; only the STEP and the signal differ.
 *
 * Data: a 5m-resolution dataset (build-analysis-dataset.js --step 5).
 * Usage: node scripts/candle-spread/backtest-v6-5m.js --dataDir <5m dir> [--cfg fiveMin=true,...]
 */
const fs = require('fs');
const path = require('path');
const eng = require('./backtest-v4');                         // geometry + pricing + frozen v5 runner
const trader = require('../trader'); // server COVER selectors (pure; BS getLeg)
const SL = require('../spread-logic');  // shared cover GEOMETRY (tent/halfway/underlying)
const { v6Signal } = require('../signals/v6-signals');
const { v5Signal } = require('../signals/v5-signals');
const bs = eng.bs, { WIDTH, INCR, TICK, QTY } = eng;
const roundTick = eng.roundTick, round2 = eng.round2;

function parseCfg() {
  const cfg = {}; const ci = process.argv.indexOf('--cfg');
  if (ci >= 0 && process.argv[ci + 1]) for (const kv of process.argv[ci + 1].split(',')) {
    const [k, v] = kv.split('='); if (k) cfg[k.trim()] = v === undefined ? true : (v === 'true' ? true : v === 'false' ? false : (isNaN(Number(v)) ? v : Number(v)));
  }
  return cfg;
}
const CFG = parseCfg();
const di = process.argv.indexOf('--dataDir');
const DIR = di >= 0 ? process.argv[di + 1] : path.join(__dirname, '..', '..', '..', '..', 'tests', 'backtest', 'backtest-data-5m-v2');
const money = n => (n < 0 ? '-$' : '+$') + Math.abs(Math.round(n));
const etDay = ms => new Date(ms).toLocaleDateString('en-US', { timeZone: 'America/New_York' });
const etMinute = ms => { const d = new Date(new Date(ms).toLocaleString('en-US', { timeZone: 'America/New_York' })); return d.getHours() * 60 + d.getMinutes(); };
// "MM/DD HH:MM" in ET — the exact stamp format the live run records use for candle + position times.
const etStamp = ms => { const d = new Date(new Date(ms).toLocaleString('en-US', { timeZone: 'America/New_York' })); const p = n => String(n).padStart(2, '0'); return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const isFive = a => ['1m', '5m', '15m', '60m'].every(tf => a[tf] && a[tf].bbupper != null && a[tf].bblower != null && a[tf].ema != null);

// Load ALL 5m bars per day (not just 15m closes). Returns { date, bars:[{dt,analysis,fifteen}] }.
// `only` (optional): a predicate on the file name, for a caller that wants a few days and not the whole directory
// (the Strategy Inspector reads one day plus the sessions before it).
function load5mDays(dir, only) {
  const files = fs.readdirSync(dir).filter(f => /^backtest-[A-Z]+-\d{4}-\d{2}-\d{2}\.json$/.test(f) && (typeof only !== 'function' || only(f))).sort();
  // OFFICIAL CLOSE (settles.json, optional: { "YYYY-MM-DD": close }). 0DTE NDX options settle on the official
  // 16:00 index close, which the 1m capture does not contain (its last candle closes at 15:59; on 2026-10-07
  // 31,154.66 vs the official 31,160.08). When the dataset carries it, the day gets a 16:00 bar priced at
  // that close — rthOnly takes no action at 16:00, and settlement picks the last bar at/through 16:00, so the
  // backtest settles exactly where live does. Without it the day settled at the 15:55 bar (+$2,341 on 10-05).
  let settles = {};
  try { settles = JSON.parse(fs.readFileSync(path.join(dir, 'settles.json'), 'utf8')); } catch (e) { /* none */ }
  const out = [];
  for (const f of files) {
    const arr = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const bars = arr.filter(x => x.datetime != null && isFive(x.analysis))
      // `px` (optional) is a SECOND price series carried alongside the signal series — the live model
      // signals off /NQ (24h) but prices and settles NDX options, so a faithful dataset needs both. Bars
      // without it are unchanged; runDay5m only reads it when opts.priceOf is pointed at it.
      .map(x => ({ dt: x.datetime, analysis: x.analysis, px: x.px || null, fifteen: new Date(x.datetime).getMinutes() % 15 === 0 }));
    if (bars.length < 5) continue;
    const iso = (f.match(/(\d{4}-\d{2}-\d{2})/) || [])[1];
    const close = iso && settles[iso];
    if (close > 0) {
      // 16:00 ET that day, on the epoch grid the bars use
      const last = bars[bars.length - 1];
      const etNow = new Date(new Date(last.dt).toLocaleString('en-US', { timeZone: 'America/New_York' }));
      const t1600 = last.dt + ((16 * 60) - (etNow.getHours() * 60 + etNow.getMinutes())) * 60000;
      const hasClose = bars.some((b) => b.dt >= t1600 && b.dt <= t1600 + 60000);
      if (!hasClose && t1600 > last.dt) {
        const px = { open: close, high: close, low: close, close };
        // pricing series only: bars without px price off the signal series, so carry the close there too
        const a5 = { ...last.analysis['5m'], open: close, high: close, low: close, close };
        bars.push({ dt: t1600, analysis: { ...last.analysis, '5m': last.px ? last.analysis['5m'] : a5 }, px: last.px ? px : null,
          fifteen: true, officialClose: true });
      }
    }
    // A day the cash index was shut (dataset-days.cashShut: no pricing series, and the futures stopped by 13:00 ET) is
    // marked, with its bars: runDay5m takes no action on them, and the baselines build leaves the day out of its day
    // list. The signals still read it.
    const shut = require('./dataset-days').cashShut(bars);
    if (shut) for (const b of bars) b.noCash = true;
    out.push({ date: etDay(bars[0].dt), bars, ...(shut ? { noCash: true } : {}) });
  }
  return out;
}

// 1m SUB-BARS (2026-10-11; opts.subBarFill '1m'). Attaches bars[i].sub1m = the 1m candles inside each 5m bar
// ([dt-5m, dt): a 5m bar is stamped at its CLOSE, a 1m candle at its OPEN) from rawDir/<SYM>-<date>.json — the same
// price series the day is priced off (NDX when the dataset carries px, else the /NQ signal series). Days without a
// file are left alone; returns how many days got sub-bars.
function attachSub1m(days, rawDir) {
  let n = 0;
  for (const d of days) {
    const sym = d.bars.some((b) => b.px) ? 'NDX' : 'NQ';
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(d.date);   // load5mDays dates are en-US "M/D/YYYY"
    const iso = m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : d.date;
    let candles;
    try { candles = JSON.parse(fs.readFileSync(path.join(rawDir, `${sym}-${iso}.json`), 'utf8')).candles; } catch (e) { continue; }
    if (!Array.isArray(candles) || !candles.length) continue;
    const byT = new Map(candles.map((c) => [c.datetime, c]));
    for (const b of d.bars) {
      const sub = [];
      for (let k = 5; k >= 1; k--) { const c = byT.get(b.dt - k * 60000); if (c) sub.push(c); }
      if (sub.length) b.sub1m = sub;
    }
    d.has1m = true; n++;
  }
  return n;
}

const legsPayoff = eng.legsPayoff, legsMark = eng.legsMark, buildOpen = eng.buildOpen, coverLegs = eng.coverLegs;

// INTRADAY-IV CORRECTION (opts.intradayIV) — a time-of-day IV MULTIPLIER calibrated from the real
// captured chains (scripts/candle-spread/calibrate-intraday-iv.js -> shared/intraday-iv-correction.json).
// When enabled, the per-bar band-IV is multiplied by ivMult(timeOfDay) BEFORE it flows into every
// legsMark/bsPrice call (opens, covers, cap checks, cover-to-stack, settlement), so BS reprices ALL
// moneyness consistently off one corrected IV. Engine default OFF (the pre-correction flat-IV model); optsFor
// turns it on for every roster variant (canonical since 2026-09-04), so the committed baselines carry it.
// LIMITATION: single-IV (NO skew) correction calibrated on ATM vol; covers at other moneyness receive
// the SAME time-of-day IV mult (best single-IV approximation; moneyness skew is a later refinement).
// MONEYNESS (SKEW) CORRECTION (opts.ivSkew) — shared/iv-skew-correction.json. Real index vol is a smile with
// a downside tilt, so pricing every leg of a vertical at one ATM vol is biased BY SIDE: measured against
// 15,028 real chain quotes, flat vol under-prices bull call spreads by $69/contract and over-prices bear
// put spreads by $50. The correction multiplies the base vol per leg by skewMult(z), z in expected-move
// units, which reduces those to +$1 and +$8. It removes BIAS, not dispersion (~$100 |err| either way).
// Engine default OFF -> byte-identical to the flat-IV baselines. Every roster variant sets ivSkew (BASE_RUNS),
// which optsFor forwards, so the committed baselines carry it.
let _skew = null;
function loadSkew() {
  if (_skew) return _skew;
  // MUST SHIP. It lives in shared/, which reaches the deployed server through the server/shared symlink
  // that zip -r follows — the same route intraday-iv-correction.json already takes. It used to sit in the
  // repo's data/ dir, which is NOT in the deployment package: after the engine moved under server/ the
  // path resolved outside the app root and the first on-demand backtest on prod died with ENOENT.
  // The fallback covers a stale checkout where the file has not been moved yet.
  const cands = [
    path.join(__dirname, '..', '..', '..', 'shared', 'iv-skew-correction.json'),
    path.join(__dirname, '..', '..', '..', '..', 'data', 'iv-skew-correction.json'),
  ];
  const found = cands.find((c) => { try { return fs.existsSync(c); } catch (e) { return false; } });
  // Do NOT silently degrade to "no correction": opts.ivSkew is ON for real variants, so a missing file
  // would make prod quietly price differently from every baseline rather than fail visibly.
  if (!found) throw new Error('iv-skew-correction.json not found (looked in shared/ and data/) — ivSkew cannot be applied');
  _skew = JSON.parse(fs.readFileSync(found, 'utf8')).buckets.filter(b => b.mult != null);
  return _skew;
}
function skewMultAt(z) {
  const bs2 = loadSkew();
  for (const b of bs2) if (z >= b.lo && z < b.hi) return b.mult;
  return 1;   // outside the calibrated range -> no correction (the far buckets are damped to ~1 anyway)
}
// `iv` is a NUMBER normally and a per-leg FUNCTION when opts.ivSkew is on. Any code path that calls
// bs.bsPrice() DIRECTLY has to resolve it per leg first — handing the function straight in as sigma
// produces NaN silently. (legsMark and buildOpen accept either form themselves.)
const volFn = iv => (typeof iv === 'function' ? iv : () => iv);
const FR = require('../floor-raise');     // shared floor-raise planner (live trader uses the same module)
const NCM = require('../natural-cover');   // v12 / v13 natural-cover decisions (shared with the live trader)
const SRM = require('../signals/state-rule');   // v30-v32 state rule: the day context builder (shared with the live trader)
const GC = require('../giveup-candle');   // candle give-up trigger (live trader uses the same module)
const TF = require('../trend-floor');     // trend-side floor (live trader uses the same module)

let _ivCorr = null;   // lazy-loaded { minutes:[...], mults:[...] } sorted by bucket-start minute-of-day
// Delegated to shared/intraday-iv.js so the LIVE engine and the backtest read the SAME calibration from
// the SAME file. It used to live only under data/, reachable from scripts/ but not from the deploy package
// (which zips server/ and follows the server/shared symlink), so live could never apply it — and didn't.
const IIV = require('../../../shared/intraday-iv');
const ivMultAt = IIV.ivMultAt;

const CL = require('../capital-legs');   // proven debit/credit leg + signed-cash foundation
const LL = require('../leg-ledger');     // intraday leg-uniqueness ledger + placement resolver
const RH = require('../risk-harvest');   // v11 risk-harvest hedge search (far-side loss-zone lock)
const WG = require('../wing-convert');   // peak->floor wing conversion (knee-anchored)
const FY = require('../fly-convert');   // valley repair: flies/condors (opt-in)
const LAD = require('../cover-ladder');   // work the cover instead of resting it once

// 5m-step run for one day. Prices off A['5m'].close; cover fills off the 5m candle's extreme.
// signalFn(A, prior, { heldDir, isFifteen }) → { openSide, cover }.
// opts.riskCap (v7 "be patient"): $ cap on UNCOVERED debit — pause opening new positions once the sum
//   of open debits on not-yet-covered positions would exceed it; covers free risk and re-enable opens.
// opts.bidirectional (v7 "be wrong"): allow opening the opposite side while holding the other.
// v8 opts: proactiveCoverFrac (place a resting cover on any uncovered position whose OPENING spread
//   marks >= frac*WIDTH = deep ITM → locks the leader, and it stops counting toward the soft cap);
//   softCap = "churn cap" on AT-RISK (uncovered AND not-deep-ITM) debit — freed as leaders go deep ITM;
//   hardCap = absolute backstop on TOTAL uncovered debit (deep-ITM included). Any cap default Infinity.

// COVER PRICING helper. 'mark' rests at the cover's CURRENT mark (+1 tick) rather than a price derived
// from a hoped-for profit (W - openCost - minLock). Mirrors trader.placeRestingCover's coverPriceMode.
// NOTE what this does to the fill model: a limit AT the mark clears on the same bar, so a mark-priced
// cover fills immediately. That is not an artefact — it is what paying the market means, and it is why
// mark pricing and covering-at-birth cannot both be right.
function coverTarget(opts, legs, S, tau, iv, fallback) {
  if (opts.coverPriceMode !== 'mark') return fallback;
  const m = legsMark(legs, S, tau, iv);
  return roundTick(Math.max(TICK, m + TICK));
}

function runDay5m(bars, signalFn, opts = {}) {
  const riskCap = opts.riskCap != null ? opts.riskCap : Infinity;   // legacy single cap (v7)
  const softCap = opts.softCap != null ? opts.softCap : Infinity;   // v8 churn cap (at-risk only)
  const hardCap = opts.hardCap != null ? opts.hardCap : Infinity;   // STRATEGY RISK backstop (v8/v9 risk/reward tuning)
  // ACCOUNT capital ceiling — how much at-risk (uncovered) capital the account can hold. SEPARATE and
  // distinct in purpose from the strategy risk caps above (this is buying power, not risk appetite);
  // whichever is tighter throttles. Tracked separately so its skips can be isolated.
  const capCeiling = opts.capitalCeiling != null ? opts.capitalCeiling : Infinity;
  const pFrac = opts.proactiveCoverFrac != null ? opts.proactiveCoverFrac : null;
  const bidir = opts.bidirectional === true;
  // rthActionOnly: model LIVE faithfully — the multi-TF `A` is still built from the 24h series (so the
  // bands carry the overnight session), but we only ACT (open/cover/settle) during RTH, since NDX 0DTE
  // options only trade 9:30-16:00. Overnight bars stay in the loop purely for prior continuity. Default
  // OFF = the legacy 24h-action behavior (the pure-NQ signal validation).
  const rthOnly = opts.rthActionOnly === true;
  // Action window 09:30 .. 15:55 (opts.firstActionMin, minutes ET; 2026-10-13: the live engine acts at 09:30 on the
  // completed 09:15-09:30 /NQ bar, priced off NDX's first 1-minute close). 575 reproduces the old 09:35 start.
  const firstActMin = opts.firstActionMin != null ? opts.firstActionMin : 570;
  const inRth = ms => { const m = etMinute(ms); return m >= firstActMin && m <= 955; };
  // coverSelector (v1/v2/v3): pick the cover GEOMETRY via the server's pure selectors (greedy/joint/
  // fixed-mark) using a BS getLeg, instead of the fixed tent. undefined = fixed tent (v0/default).
  const coverSel = opts.coverSelector || null;
  const dirWindow = opts.dirWindow || 12;   // rolling-directionality window (5m bars); ~1h at 12
  // directionality at bar i = |net move over the window| / (window high-low range). ~1 = trending, ~0 = chop.
  const directionalityAt = i => {
    const j0 = Math.max(0, i - dirWindow); if (i - j0 < 3) return 1;
    let hi = -Infinity, lo = Infinity;
    for (let j = j0; j <= i; j++) { const x = bars[j].analysis['5m']; hi = Math.max(hi, x.high); lo = Math.min(lo, x.low); }
    const rng = hi - lo; if (!(rng > 0)) return 1;
    return Math.abs(bars[i].analysis['5m'].close - bars[j0].analysis['5m'].close) / rng;
  };
  // GEOMETRY (opts.geo) — spread WIDTH + strike selection + tent covers. Default = the $20 ATM geometry.
  const G = { WIDTH: (opts.geo && opts.geo.WIDTH) || WIDTH, buildOpen: (opts.geo && opts.geo.buildOpen) || buildOpen, coverLegs: (opts.geo && opts.geo.coverLegs) || coverLegs, capFrac: (opts.geo && opts.geo.capFrac != null) ? opts.geo.capFrac : null,
    capFracBear: opts.capFracBear != null ? opts.capFracBear : (opts.geo && opts.geo.capFracBear != null) ? opts.geo.capFracBear : null,   // bear spreads' own ceiling (v40-v42)
    minDebitFrac: (opts.geo && opts.geo.minDebitFrac != null) ? opts.geo.minDebitFrac : null };
  // DECISION LOG (opts.decisionLog: an ARRAY the caller supplies; the Strategy Inspector, 2026-12-16). Every signal, and
  // every order the run places, fills, cancels or refuses, stamped with the bar it happened on. Action names follow the
  // live trader's decisions where one exists. Unset = nothing is recorded and nothing in the run changes.
  const DLOG = Array.isArray(opts.decisionLog) ? opts.decisionLog : null;
  let _logAt = null, _logET = null, _logS = null;
  const note = (ev) => { if (DLOG) DLOG.push({ epoch: _logAt, et: _logET, underlying: _logS, ...ev }); };
  const posKey = (p) => `${p.side}:${(p.legs || []).map((l) => l.strike).join('/')}:${p.openEpoch}`;
  const st = { dir: 'none', positions: [], pendingOpen: null };
  const ivOf = A => bs.ivFromRelBandWidth((A['15m'].bbupper - A['15m'].bblower) / A['15m'].close);
  const uncoveredRisk = () => st.positions.reduce((s, p) => s + (p.covered ? 0 : p.limit * 100 * QTY), 0);
  let capBlocked = 0, capBlockedTrend = 0, capSkipCeiling = 0, nCoverToStack = 0;   // capSkipCeiling = opens refused ONLY by the account ceiling
  // CAPITAL accounting (opts.trackCapital) — cash deployed through the day; does NOT touch P&L. Two
  // cover rules tracked in parallel: all-DEBIT (pay every cover) vs CREDIT-cover-on-ITM (a cover on a
  // position marking >= creditFrac×width is done as a credit spread → reclaims ~(width−coverLimit) cash
  // instead of paying; 0DTE P&L-identical, NDX cash-settled so no assignment risk). peak = max
  // simultaneous deployment = the account size needed for the day.
  const trackCap = opts.trackCapital === true;
  const creditFrac = opts.creditCoverFrac != null ? opts.creditCoverFrac : 0.65;
  const altEvery = opts.openAlternateEvery || 3;   // alternate open type debit/credit every N opens
  // CAPITAL TRIGGER (opts.creditCapitalTrigger, dollars; 0/unset = off). Cash accounting only (trackCapital) — it never
  // touches P&L or the floor. The roster sets it on every governed family (250/500/1000).
  // When set it REPLACES both hand-set rules above. Neither was ever measured, and both decide debit-vs-
  // credit on something other than the thing they exist to control: `altEvery` alternates on a COUNT and
  // `creditFrac` fires on how deep the position is. The purpose of a credit order here is to RECLAIM
  // capital already laid out, so the trigger is the capital itself — pay debits until deployment reaches
  // the trigger, then take credits until it falls back. A thermostat, not a bias.
  //
  // WHY NOT SIMPLY MAXIMISE CREDIT (user, 2026-09-23): "negative capital is just a number, going negative
  // is no better than keeping near zero, so no reason to intentionally bias toward credits beyond just
  // recapturing the capital already laid out." Biasing to credit drives avgReal deeply negative (v7-20 at
  // creditFrac 0.35: peak $2,043 but average -$12,663) and buys nothing — an idle credit balance is not
  // capacity. The trigger holds deployment NEAR the threshold from both sides instead.
  const capTrigger = opts.creditCapitalTrigger > 0 ? opts.creditCapitalTrigger : 0;
  // CASH views: depD/peakD = all-debit. depC/peakC = credit-cover-on-ITM. depA/peakA = user's CONTINUOUS
  // ALTERNATING opens (N debit, N credit, ...) + ITM credit covers → keeps cash oscillating low all day,
  // decoupled from any ceiling. peakUncov = peak UNCOVERED at-risk (the margin view; = what the account
  // capital ceiling caps). Cash management (alternating) is independent of the at-risk ceiling.
  let depD = 0, peakD = 0, depC = 0, peakC = 0, depA = 0, peakA = 0, peakUncov = 0, nCredit = 0, nDebitCov = 0, openN = 0;
  // depR/peakR = the ACCURATE cash curve for the shipping policy (alternate debit/credit opens every
  // altEvery + credit cover on ITM winners), priced from the REAL legs actually traded via capital-legs
  // (not the ~width approximation of depA/depC). depR += entryMark(legsTraded): +debit deploys, -credit
  // reclaims. peakR = worst simultaneous cash = the account funding this policy actually needs.
  let depR = 0, peakR = 0;
  // avgReal (deployedCapital average): accumulate the real deployed cash (depR) at each RTH action step,
  // divide by step count at EOD → the time-average real cash the day tied up (vs peakR's worst-case peak).
  let sumReal = 0, nSteps = 0;
  // LEG-UNIQUENESS (opts.enforceLegUniqueness): a per-day ledger of which side each (type,strike) leg was
  // traded, so a leg is never both bought- and sold-to-open (the broker nets same-symbol positions). On a
  // conflict the resolver prefers the parity twin at the SAME strikes (keeps geometry + P&L), else shifts.
  const enforceLegs = opts.enforceLegUniqueness === true;
  const legIncr = opts.legIncr || 10;
  // recaptureAlternate: the resolver PREFERS the debit/credit style the recapture alternation would send
  // (every altEvery opens), so opens spread across both option ladders → fewer leg conflicts / shifts.
  const recapAlt = opts.recaptureAlternate === true;
  const ledger = LL.makeLegLedger();
  // A WORKING OPEN THAT DIES UNFILLED HELD NOTHING (2026-11-29; live trader.releaseLegsIfUnused): free its strikes,
  // unless something live in the book still uses them.
  const releaseIfUnused = (legs) => {
    if (!enforceLegs || !legs) return;
    const k = (l) => `${String(l.type).toUpperCase()}${l.strike}`, used = new Set();
    for (const p of st.positions) {
      for (const l of p.ledgerLegs || p.legs || []) used.add(k(l));
      for (const l of p.coverLegs || []) used.add(k(l));
      if (p.pendingCover) for (const l of p.pendingCover.legs || []) used.add(k(l));
    }
    for (const l of legs) if (!used.has(k(l))) ledger.release(l.type, l.strike);
  };
  // COVER STRIKE CHOICE (2026-10-12, user: "on a 40 wide spread the cover short leg can be anywhere from just a
  // single strike inside the open's long leg, out to the same short leg, or beyond to widen the plateau").
  // A cover is named by k = strikes from the position's own short strike toward its profit side: k = 0 the tent
  // (butterfly), k > 0 a condor (plateau between the two shorts), k < 0 inside the open spread (cheaper cover,
  // bigger lock, lower trapezoid peak). Every k from -(W/incr - 1) up keeps the pair's floor at W, so the lock
  // is always W - open - cover. k = -(W/incr) would be a box.
  //   opts.coverRangeInside / coverRangeBeyond — the range the resting cover may be re-struck across (strikes).
  //   opts.coverRangePremium — lock (fraction of W) conceded per strike of plateau: candidate k's price is the
  //     ladder's tent-equivalent price + k x premium. 0 = the cheapest-relative-to-target wins (usually inside).
  //   opts.giveUpGeometry — 'tent' | 'inside' (furthest legal inside) | 'insideN': a give-up re-strikes there.
  //   opts.coverRollMaxDebit (fraction of W) + coverRollMaxK — once covered, roll the cover one strike wider
  //     (toward the profit side) whenever the roll's net cost is <= the max, up to k = coverRollMaxK.
  const kDir = (side) => (side === 'bull' ? 1 : -1);
  const kInsideMax = Math.max(0, Math.round(G.WIDTH / legIncr) - 1);
  const legsAtK = (pos, k) => SL.coverLegsAtShort(pos.side, pos.shortStrike + kDir(pos.side) * k * legIncr, G.WIDTH);
  const shortOf = (legs) => { const l = (legs || []).find((x) => x.side === 'short'); return l ? l.strike : null; };
  const kOf = (pos, legs) => { const sh = shortOf(legs); return sh == null ? 0 : Math.round((sh - pos.shortStrike) / legIncr) * kDir(pos.side); };
  const rangeOn = opts.coverRangeInside != null || opts.coverRangeBeyond != null;
  const rangeLo = -Math.min(kInsideMax, opts.coverRangeInside || 0), rangeHi = opts.coverRangeBeyond || 0;
  const rangePrem = (opts.coverRangePremium || 0) * G.WIDTH;
  const guK = opts.giveUpGeometry === 'tent' ? 0 : opts.giveUpGeometry === 'inside' ? -kInsideMax
    : /^inside\d+$/.test(opts.giveUpGeometry || '') ? -Math.min(kInsideMax, Number(opts.giveUpGeometry.slice(6))) : null;
  const rollOn = opts.coverRollMaxDebit != null;
  // STRIKE LADDER (2026-10-13, user: "start with the wider strikes for the ideal condor and move it in to a tent if
  // it's not filling — if you start with the tent it'll likely fill before the underlying moves enough for the wider
  // trade to come into play"). opts.coverStartK: the cover rests k strikes beyond the tent; every
  // opts.coverStepInMin minutes without a fill it steps one strike in, down to opts.coverStepInTo (0 = the tent,
  // negative = inside the open spread, clamped to one strike inside the open's long leg). The price ladder keeps
  // walking the tent-equivalent price; each strike rests at that + k x coverRangePremium x W.
  const stepOn = opts.coverStartK != null && opts.coverStepInMin > 0;
  const stepTo = Math.max(-kInsideMax, opts.coverStepInTo || 0);
  let rangeRestrikes = 0, guRestrikes = 0, rolls = 0, rollSpent = 0, stepIns = 0;
  // The candidate closest to filling at its own price (ties -> the wider plateau). eqPx = the tent-equivalent price.
  const pickK = (pos, eqPx, Sx, tau, iv) => {
    let best = null;
    for (let k = rangeHi; k >= rangeLo; k--) {
      const gap = legsMark(legsAtK(pos, k), Sx, tau, iv) - (eqPx + k * rangePrem);
      if (best == null || gap < best.gap - 1e-9) best = { k, gap };
    }
    return best.k;
  };
  let legIdeal = 0, legTwin = 0, legShift = 0, legSkip = 0, legCoverTwin = 0, legCoverWing = 0, legCoverSkip = 0, shiftSum = 0, legOpenN = 0;
  // RISK-HARVEST (opts.riskHarvest): spend a sliver of the profit peak on far-side hedges to negate the
  // reachable loss zone when a ≥ratio hedge is available (ratio-gated, not clock-gated). Off by default.
  const harvest = opts.riskHarvest === true;
  const hvRatio = opts.harvestRatio != null ? opts.harvestRatio : 3;
  const hvBandSig = opts.harvestBandSigmas != null ? opts.harvestBandSigmas : 1.5;
  const hvTrigger = opts.harvestTrigger != null ? opts.harvestTrigger : -1000;   // only act if reachable loss worse than this
  const hvBudget = opts.harvestDayBudget != null ? opts.harvestDayBudget : Infinity;
  let hvSpent = 0, hvCount = 0, hvDays = 0;
  // PRICING underlying (opts.priceOf): options are priced/settled off THIS series while the SIGNAL stays on
  // A (the analysis series). Default = the analysis 5m itself → baselines byte-identical. Override to price
  // NDX options off the real NDX close while signalling off NQ (the live model; NDX ≈ NQ − basis, ~44pt).
  // FOUNDATIONAL GUARD — signals come from /NQ, pricing and settlement from cash NDX. A dataset that
  // carries a separate NDX price series (`px`) MUST be priced off it. The default below falls back to the
  // SIGNAL series, which for a dual dataset means silently pricing NDX options off NQ — a violation that
  // produces plausible-looking numbers and no error. This has already been nearly shipped twice (the
  // baseline builder and the replay generator each set priceOf only after the omission was caught), so it
  // is enforced here rather than left to every caller to remember.
  if (!opts.priceOf && bars.some(b => b && b.px)) {
    throw new Error('runDay5m: this dataset carries an NDX price series (bars[].px) but opts.priceOf is not set — '
      + 'pricing would fall back to the /NQ signal series. Pass opts.priceOf = b => b.px. '
      + 'See feedback: signals from NQ, pricing/action from NDX.');
  }
  const priceOf = opts.priceOf || (b => { const c = b.analysis['5m']; return { close: c.close, high: c.high, low: c.low }; });
  // ══ v11 TOUCH OVERLAY (backtest-only, 2026-10-17; ALL OFF by default = byte-identical) ═══════════════════════
  // opts.touchCover 'be' | 'gu': a position opened toward an active v11 setup (NQ 15m+60m both point at the RTH 15m mid M,
  //   0.15-1.0 sigma away; or the ladder target with opts.touchTarget 'ladder') whose path touches that level has its
  //   cover jumped to break-even ('be': the mark at the level + a tick, never past W - open) or sent to the give-up
  //   path ('gu', sticky like cover-to-open). opts.touchAnyTime: any position whose profit side faces the level.
  // opts.touchFilter 'block-against' | 'require': refuse an open opposite an active setup / without one on its side.
  // Lines/setup come from backtest-target.js (makeRthLines, v11Setup) fed by opts.rthCtx (buildRthContexts).
  const touchCov = opts.touchCover && opts.touchCover !== 'off' ? opts.touchCover : null;
  const touchFilt = opts.touchFilter && opts.touchFilter !== 'off' ? opts.touchFilter : null;
  const touchOn = !!(touchCov || touchFilt);
  // STACK GATE (2026-10-17; default off; the 'nqNotAgainst' form is live-ported for the simulate-only v9sg family,
  // trader.js deps.stackGate — the other forms are backtest-only): an ADD on side X (the book already holds a same-side position —
  // opts.stackScope 'uncovered' (default) or 'any') must pass a trend read: 'notAgainst' (neither RTH 15m nor 60m against),
  // 'oneWith' (>= 1 RTH TF with, none against), 'rth15' / 'rth60' (that TF not against), 'nqNotAgainst' (NQ 15m/60m).
  const stackGate = opts.stackGate && opts.stackGate !== 'off' ? opts.stackGate : null;
  const stackScopeAny = opts.stackScope === 'any';
  let stackBlocked = 0, stackBothBlocked = 0, stackAdds = 0, sgRt15 = 0, sgRt60 = 0, sgNq15 = 0, sgNq60 = 0;
  // ══ NATURAL COVER (v12 / v13; 2026-10-17; default OFF = byte-identical; live-ported as simulate-only runs) ═══════
  // opts.natural 'v12': NO per-position covers; a same-side ADD needs the last completed NQ 15m candle at the outer band
  //   (opts.addGate, maxAdds per side); a REVERSAL-OPEN (REV) on the other side of the book's live bias when an outer-band
  //   touch (opts.revTouch), speed (opts.revWindowMin of the last same-side open) and a zigzag run (opts.revRun) all hold,
  //   struck by opts.revStrike ('same' | 'curve' | 'cost'); a JUMP GUARD (opts.jumpGuard) opens the protective side when
  //   the book's mark at spot +- X (the 15-min p95 move by time of day x IV / median IV) is through -lossMax.
  // opts.natural 'v13': v12 + the rostered continuous cover, placed only once a position is coverAfterMin old.
  // opts.perPositionCovers === false (no natural): the per-position covers alone switched off (the reference arm).
  // The decisions themselves live in ../natural-cover.js — ONE implementation, shared with the live trader.
  const natural = NCM.modeOf(opts);
  const noPpc = !!natural || opts.perPositionCovers === false;
  const coverAfterMs = NCM.coverAfterMsOf(opts);
  const NC = NCM.configOf(opts);
  const ncC = { natLegSkip: 0, natCapBlocked: 0, revReach: 0, adds: 0, addBlocked: 0, addCapped: 0, rev: 0, revPlaced: 0, revFilled: 0, revSameHit: 0, revSkipTotal: 0, revNoStrike: 0, revTouch: 0, revWindow: 0, revRun: 0,
    revMidOnly: 0, guard: 0, guardSkip: 0, guardNoRaise: 0 };
  const zz = NCM.newZigzag();
  let ncR5 = null, ncR15 = null, ncR60 = null;
  const ceilTk = (p) => Math.round(Math.ceil((p / TICK) - 1e-9) * TICK * 100) / 100;
  const TGT = (touchOn || stackGate || natural) ? require('./backtest-target') : null;   // lazy: backtest-target requires this module
  const touchMode = opts.touchTarget === 'ladder' ? 'ladder' : 'mid';
  const rthLines = (touchOn || stackGate || natural) ? TGT.makeRthLines(opts.rthCtx && opts.rthCtx.priorBars) : null;
  let setupNow = null, setupPrev = null, touchMidNow = null, touchMidPrev = null, touchSNow = null, touchSPrev = null;
  let touchHits = 0, touchCoverFills = 0, touchBlocked = 0, touchSetupBars = 0;
  // Cover-fill check: default uses the intrabar EXTREME (~a true resting-order fill). opts.coverFillAtClose tests only
  // the bar-close point — a pessimistic bound (see FILL MODEL below), NOT a live match: the LIVE engine
  // (trader.resolveRestingCovers) tests the real chain mark at the candle close AND on every ~30 s sub-bar pass.
  const coverAtClose = opts.coverFillAtClose === true;
  const coverCloses = opts.coverFillCloses > 0 ? Math.floor(opts.coverFillCloses) : 0;   // see 1m-CLOSE DWELL
  let coverClosesRefused = 0;   // bar tests the extreme would have filled and the close dwell did not

  // ══ DAY-LOSS GOVERNOR (opts.lossTarget / opts.lossMax) ═══════════════════════════════════════════
  // WHAT IT FIXES: riskCap/softCap/hardCap all gate on `uncoveredRisk()` = Σ uncovered OPEN DEBIT — an
  // INSTANTANEOUS at-open snapshot. It ignores covered pairs that locked a NEGATIVE floor, and it resets
  // every time the book is covered, so a day can run several sequential books each inside the cap and
  // realize ~2× it (measured: v6-40 −$24,095 against a $20k hardCap). The governor instead gates on the
  // BOOK FLOOR — the worst terminal P&L of the WHOLE day's book (covered pairs, hedges and all). Since
  // realized day P&L = bookPayoff(settle) >= floor, holding floor >= −lossMax is a TRUE bound on the
  // day's loss, not an at-risk proxy.
  //   lossTarget = the WORKING target the engine actively manages toward (breach → reduce risk, but keep
  //                trading); lossMax = the HARD ceiling an open may never push the floor through (the
  //                buffer that lets one order marginally exceed the target without freezing the model).
  // Both default Infinity → ungoverned, byte-identical to the pre-governor engine.
  const lossTarget = opts.lossTarget != null ? opts.lossTarget : Infinity;
  const lossMax = opts.lossMax != null ? opts.lossMax : Infinity;
  const governed = lossTarget < Infinity || lossMax < Infinity;
  // Terminal P&L of one position at settle X (covered pair = its locked value; matches bookPayoff/EOD).
  const posPnlAt = (p, X) => {
    let value = legsPayoff(p.legs, X), cost = p.limit;
    if (p.covered && p.coverLegs) { value += legsPayoff(p.coverLegs, X); cost += p.coverLimit; }
    return (value - cost) * 100 * QTY;
  };
  const bookAt = (X, extra) => {
    let t = 0;
    for (const p of st.positions) t += posPnlAt(p, X);
    if (extra) t += extra._pair ? posPnlAt(extra._pair[0], X) + posPnlAt(extra._pair[1], X) : posPnlAt(extra, X);
    return t;
  };
  // EXACT book floor. The terminal payoff is piecewise-linear in the settle price with kinks ONLY at
  // strikes and flat tails beyond the outermost ones, so the minimum is attained at a strike or on a
  // tail — evaluating the distinct strikes plus one point outside each end is exact (and far cheaper
  // than sweeping a grid). `extra` = a hypothetical position (the projected floor if we added it).
  const _ks = [];
  // alsoPending: count the WORKING open as filled — the governor's rule under design B (live trader.govFloor):
  // an open that can still fill cannot be refused once it does. Only the ladder model has one across bars.
  function floorOf(extra, alsoPending) {
    const pend = alsoPending && st.pendingOpen ? st.pendingOpen.pos : null;
    if (pend) {
      if (!extra) return floorOf(pend, false);
      // two hypotheticals: fold the working open into a combined extra
      return floorOf({ legs: extra.legs.concat(pend.legs), _pair: [extra, pend] }, false);
    }
    _ks.length = 0;
    const push = k => { if (_ks.indexOf(k) < 0) _ks.push(k); };
    for (const p of st.positions) { for (const l of p.legs) push(l.strike); if (p.covered && p.coverLegs) for (const l of p.coverLegs) push(l.strike); }
    if (extra) for (const l of extra.legs) push(l.strike);
    if (!_ks.length) return 0;
    let lo = Infinity, hi = -Infinity;
    for (const k of _ks) { if (k < lo) lo = k; if (k > hi) hi = k; }
    let m = Infinity;
    for (let j = 0; j < _ks.length; j++) { const v = bookAt(_ks[j], extra); if (v < m) m = v; }
    const vLo = bookAt(lo - legIncr, extra); if (vLo < m) m = vLo;
    const vHi = bookAt(hi + legIncr, extra); if (vHi < m) m = vHi;
    return m;
  }
  // The floor only moves when the BOOK moves (open / cover booked / hedge bought) — cache it and mark
  // dirty at every mutation site so the per-bar checks are near-free.
  let _floorCache = null;
  const markBookDirty = () => { _floorCache = null; };
  const floorNow = () => { if (_floorCache === null) _floorCache = floorOf(null); return _floorCache; };
  // LOW-COST RISK OFFSET (opts.floorOffset) — the user's "look for risk-offsetting positions with low
  // cost": when the floor is through the target, buy the far-side debit spread with the best FLOOR-LIFT
  // PER DOLLAR (ratio-gated, so it only ever trades an outsized risk reduction for a small slice of the
  // peak). Distinct from the v11 riskHarvest overlay: that one targets the REACHABLE floor over a ±σ
  // band on a direction gate (a P&L bet); this one targets the ABSOLUTE floor to satisfy a hard cap.
  // FLOOR RATCHET (opts.floorRatchet) — mirror of the live engine's ratchetLimit/noteFloorPeak. Bounds the
  // RETREAT FROM THE PEAK floor, which the governor structurally cannot see: lossMax caps how bad the book
  // gets in absolute terms and says nothing about surrendering a floor already won. Measured 2026-09-16,
  // all 79 live variants gave back floor from their intraday peak to 15:00 (82% of $278,125 fleet peak).
  // Only OPENS are gated; covers, offsets, wings and flies raise the floor or carry their own budgets.
  const floorRatchet = opts.floorRatchet === true;
  const ratchetMinPeak = opts.floorRatchetMinPeak != null ? opts.floorRatchetMinPeak : 1000;
  const ratchetGiveBack = opts.floorGiveBackFrac != null ? opts.floorGiveBackFrac : 0.25;
  let peakFloor = 0;          // high-water mark of the book floor, updated at the END of each bar
  let ratchetBlocked = 0;     // opens refused by the ratchet — reported so a null result is distinguishable
  // The level an open must not push the book below, or null when the ratchet is not engaged. Identical
  // shape to the live ratchetLimit() so the two engines refuse the same orders.
  // AFTER-MINUTE GATE. Measured 2026-09-16: an always-on ratchet LOST $1.75M over 765 days because it
  // fires during the 10:00-14:00 window where the trading is good, and is dormant on the days that
  // actually set the worst floor. The live give-back was concentrated after 14:00, so gate it on the
  // clock and leave the productive middle of the day alone. null = no time gate (the rejected behaviour).
  const ratchetAfterMin = opts.floorRatchetAfterMin != null ? opts.floorRatchetAfterMin : null;
  const ratchetFloorLimit = (nowMin) => {
    if (!floorRatchet || !(peakFloor > 0) || peakFloor < ratchetMinPeak) return null;
    if (ratchetAfterMin != null && !(nowMin >= ratchetAfterMin)) return null;
    return peakFloor * (1 - ratchetGiveBack);
  };
  // LATE-DAY FLOOR GUARD (opts.lateFloorAfterMin, backtest study 2026-10-07). From that ET minute the governor
  // changes mode: an open may not take the book floor more than lateFloorGiveW x W x 100 below the floor the
  // book had AT that minute (the reference, whatever its sign), and — with lateFloorKeepLocked — never take a
  // floor that was >= 0 at the reference below zero. Differs from the rejected ratchet (09-16/17), which only
  // engaged once the floor had gone POSITIVE by >= max(1000, W x 100) and so never fired on the many days the
  // book sits below zero all afternoon (10-07: 15 of 50 governed books closed below their 15:00 floor).
  const lateAfter = opts.lateFloorAfterMin != null ? opts.lateFloorAfterMin : null;
  let lateRef = null, lateBlocked = 0, floorAt14 = null, floorAt15 = null;
  // INTRADAY FLOOR (2026-10-11, the user's governing metric: "keep a high floor every day from open to close"): the
  // book floor sampled at every acted bar once a book exists — its average, and the share of bars it was >= 0.
  let ifSum = 0, ifBars = 0, ifNonNeg = 0;
  // FLOOR WHEN FLAT (2026-10-12, user: "what the average floor is when all positions are covered — do covers
  // happen regularly at small profits, or are we constantly covering at small losses"): the book floor each
  // time the book BECOMES fully covered (every non-hedge position covered, no open working), one sample per
  // event, taken at the start of the bar after the cover filled. A long flat stretch counts once.
  const flatFloors = []; let wasFlat = false;
  const flatCheck = () => {
    const opn = st.positions.filter((p) => !p.hedge);
    const flat = opn.length > 0 && !st.pendingOpen && opn.every((p) => p.covered);
    if (flat && !wasFlat) flatFloors.push(Math.round(floorNow()));
    wasFlat = flat;
  };
  const lateFloorLimit = (nowMin) => {
    if (lateAfter == null || !(nowMin >= lateAfter)) return null;
    if (lateRef == null) lateRef = floorOf(null, openLadderModel);
    let lim = lateRef - (opts.lateFloorGiveW || 0) * G.WIDTH * 100;
    if (opts.lateFloorKeepLocked && lateRef >= 0) lim = Math.max(lim, 0);
    return lim;
  };
  const floorOffset = opts.floorOffset === true;
  const offMinRatio = opts.floorOffsetMinRatio != null ? opts.floorOffsetMinRatio : 3;
  const offWidths = opts.floorOffsetWidths || [20, 40, 60];
  const offDepth = opts.floorOffsetDepth != null ? opts.floorOffsetDepth : 8;
  const offSlip = opts.floorOffsetSlip != null ? opts.floorOffsetSlip : 0.25;   // per leg; the validated NDX fill
  const offMaxPerDay = opts.floorOffsetMaxPerDay != null ? opts.floorOffsetMaxPerDay : 6;
  const offBudget = opts.floorOffsetBudget != null ? opts.floorOffsetBudget : Infinity;
  // 'target' (legacy default) | 'mark' (cross at the real price) | 'rest' (resting order at the ideal target)
  // WING CONVERSION (opts.wingConvert) — turn PEAK into FLOOR with cheap OTM spreads anchored at the
  // curve's knee. DISTINCT from floorOffset: that fires when the floor is BAD; this fires when the book is
  // GOOD and the job is banking more of it. wingAfterMin supports the time-of-day idea (e.g. 840 = 2pm).
  const wingOn = opts.wingConvert === true;
  const wingAfterMin = opts.wingAfterMin != null ? opts.wingAfterMin : 0;
  const wingEvery = opts.wingEveryBars != null ? opts.wingEveryBars : 3;   // re-plan at most every N bars
  const wingMinRatio = opts.wingMinRatio != null ? opts.wingMinRatio : 3;
  const wingSlip = opts.wingSlip != null ? opts.wingSlip : 0.25;           // per leg, marketable proxy
  const wingBandSig = opts.wingBandSigmas != null ? opts.wingBandSigmas : 1.5;
  const wingMaxPerDay = opts.wingMaxPerDay != null ? opts.wingMaxPerDay : 6;
  const wingBudgetFrac = opts.wingBudgetFrac != null ? opts.wingBudgetFrac : 0.10;   // of the current peak
  let wingCount = 0, wingSpent = 0, wingLastBar = -99;
  const lockMode = opts.lockCoverMode || 'rest';
  // COVER LADDER (engine default off = the pre-ladder fixed-target model). The roster turns it on for every
  // per-position-covering variant (optsFor coverLadder), so the committed baselines run WITH it.
  const ladderOn = opts.coverLadder === true;
  const ladderOpts = {
    stepSeconds: opts.ladderStepSeconds != null ? opts.ladderStepSeconds : LAD.DEFAULTS.stepSeconds,
    stepPoints: opts.ladderStepPoints != null ? opts.ladderStepPoints : LAD.DEFAULTS.stepPoints,
    steps: opts.ladderSteps != null ? opts.ladderSteps : LAD.DEFAULTS.steps,
    lossCapFrac: opts.ladderLossCapFrac != null ? opts.ladderLossCapFrac : LAD.DEFAULTS.lossCapFrac,
    // Width-neutral step sizing: fixes the CONCESSION PER STEP rather than the step count, so one
    // setting means the same thing at $10, $20 and $40.
    stepDollars: opts.ladderStepDollars != null ? opts.ladderStepDollars : LAD.DEFAULTS.stepDollars,
  };
  const lockGate = opts.lockFloorGate || 'improve';   // 'improve' | 'cap' | 'target'
  let lockUnfillable = 0, lockFillable = 0, lockRested = 0;
  // WHICH MECHANISM IS ACTUALLY COVERING? On 2026-09-08 live, 101 of 101 covers came from `continuous`,
  // because it stakes a pendingCover on every position the moment it opens and the other three triggers
  // only consider positions that do not already have one. Counting them here makes that visible in the
  // backtest instead of only in a day's live record.
  const coverBySrc = { continuous: 0, reversal: 0, lock: 0, proactive: 0, stack: 0, ladder: 0 };
  const coverPicks = [];   // { pos, short, side, legs } — for the cross-geometry identical-legs check
  let openFallbacks = 0;   // opens placed by the opening fallback (opts.openFallbackUntilMin)
  let geoSkip = 0;   // opens declined by the adaptive geometry's price ceiling
  let openLowBand = 0;   // opens booked under the band floor (placed at the mark and walked; the floor no longer refuses)
  // OPEN LADDER MODEL (opts.openFillModel 'ladder') — the live resting open: one working order, walked like
  // the cover ladder (trader.resolvePendingOpen, bd8f2d0), cancelled on a reversal. Engine default off ('immediate');
  // build-backtest-baselines passes 'ladder' by default since 2026-10-05, so the committed baselines use it.
  const openLadderModel = opts.openFillModel === 'ladder';
  // FILL-THROUGH TICKS (opts.fillThroughTicks, or per side fillThroughTicksOpen / fillThroughTicksCover;
  // default 0 = touch fills, byte-identical to before). A working order counts as filled only when the
  // bar's best price is at least N ticks BETTER than the limit, not merely equal to it. 2026-10-05 live:
  // the simulated variants booked 66% of opens instantly at placement and 64% of covers at 0-1 tick through,
  // while v7-10's real orders at the same prices often did not fill. Bookings still happen AT the limit.
  // FLOOR RAISE (see the bar-loop block) — off unless opts.floorRaise.
  const floorRaiseOn = opts.floorRaise === true;
  // FLOOR REPAIR FOLD (2026-10-09; see index.js applyFloorRepairFold): offsets' must-fix and wing conversion run
  // as stages OF floor raise. The roster fold is OFF by default since 2026-10-09 (CANDLE_SPREAD_FLOOR_FOLD=on enables
  // it), so roster variants normally reach this engine with floorOffset / wingConvert instead of these two flags. floorRaiseCapFix = must-fix past lossMax; floorRaiseWings = the wing planner on a
  // floor-raise pass that found nothing, priced off the mid (one tick per leg) like every raise.
  const frCapFix = floorRaiseOn && opts.floorRaiseCapFix === true;
  const frWings = floorRaiseOn && opts.floorRaiseWings === true;
  let frWingCount = 0, frCapCount = 0;
  // Defaults = the user's policy (2026-10-05): ANY amount, as long as the floor rises net of cost by at least
  // the cost (ratio 1 on NET lift) and a locked profit is never put at risk.
  const frBudgetFrac = opts.floorRaiseBudgetFrac != null ? opts.floorRaiseBudgetFrac : Infinity;
  const frMinRatio = opts.floorRaiseMinRatio != null ? opts.floorRaiseMinRatio : 1;
  const frSigmas = opts.floorRaiseSigmas != null ? opts.floorRaiseSigmas : 2;
  const frEvery = opts.floorRaiseEveryBars != null ? opts.floorRaiseEveryBars : 3;      // re-plan every 15 min
  const frMaxPerDay = opts.floorRaiseMaxPerDay != null ? opts.floorRaiseMaxPerDay : 8;
  const frSlipTicks = opts.floorRaiseSlipTicks != null ? opts.floorRaiseSlipTicks : 2;  // over the structure's mid
  const frAfterMin = opts.floorRaiseAfterMin != null ? opts.floorRaiseAfterMin : 0;
  const frObjective = opts.floorRaiseObjective || 'valley';
  const frMinRatioFar = opts.floorRaiseMinRatioFar != null ? opts.floorRaiseMinRatioFar : null;   // distance-scaled ratio
  const frFarSigmas = opts.floorRaiseFarSigmas != null ? opts.floorRaiseFarSigmas : 2;   // 'valley' (user's choice) | 'band' (lowest point)
  let frSpent = 0, frCount = 0, frLift = 0, frLastBar = -Infinity, frBlockedLocked = 0;
  // RESTING RAISES (opts.floorRaiseResting): a planned hedge is a LIMIT ORDER at its debit (mid + slip), not a
  // fill. It works for floorRaiseWorkBars bars (live hedgeWorkMinutes 10 = 2 bars) and books AT ITS LIMIT
  // only if the structure marks at or under it on a later bar (bar low / close / high — the 30s marks live
  // sees fall between them). Nothing new is planned while one is working, as live.
  const frResting = opts.floorRaiseResting === true;
  // 30-minute BACKSTOP (6 bars; was 2), with a staleness recheck each bar (live recheckWorkingRaises, 2026-11-29).
  const frWorkBars = opts.floorRaiseWorkBars != null ? opts.floorRaiseWorkBars : 6;
  let frWorking = [], frPlaced = 0, frExpired = 0, frStale = 0, frNearCapPasses = 0;
  const frStaleWhy = {};
  // GIVE-UP TRIGGER: 'points' (default — N points past the short strike) or a trend-reversal candle break.
  const guTrigger = opts.giveUpTrigger || 'points';
  let sigCoverGiveUps = 0;   // opts.signalCoverGiveUp escalations (result: sigCoverGiveUps)
  let guPrev15 = null;
  // CANDLE GIVE-UP (opts.giveUpCandle 'break'|'bbIn'|'ema'|'mid'; see giveup-candle.js). giveUpPointsBackstop
  // false = the candle rule ALONE; otherwise it runs alongside the points trigger (whichever fires first).
  const guCandle = opts.coverGiveUp && GC.KINDS.includes(opts.giveUpCandle) ? opts.giveUpCandle : null;
  const guPointsOn = opts.giveUpPointsBackstop !== false;
  const guCandleState = {};
  let guCandleFires = 0;
  // TREND-SIDE FLOOR (opts.trendFloor = a trend-state definition, trend-floor.js): when the book's risk is biased
  // INTO the trend, cover a position that loses if the trend continues, or open a with-trend spread.
  const tfMaxPerDay = opts.trendFloorMaxPerDay != null ? opts.trendFloorMaxPerDay : 6;
  let tfCount = 0, tfCovers = 0, tfOpens = 0, tfBiasedBars = 0;
  // TREND STATE (trend-state.js, 2026-10-07): opts.giveUpTrend / opts.floorRaiseTrend name a definition
  // ('A' = 15m + completed hourly, the user's choice; '15m', 'AHH', 'Af', 'AfBreak', 'H' = the controls).
  // The tracker sees EVERY bar, overnight included, so the hourly candles are the real continuous ones.
  const TS = require('../trend-state');
  const trendStep = (opts.giveUpTrend || opts.floorRaiseTrend || opts.floorRaiseRatioTrend || opts.openTrendBlock || opts.trendFloor || opts.coverAsymTrend) ? TS.makeTracker() : null;
  // ASYMMETRIC COVER AGGRESSION (opts.coverAsymTrend = a trend-state definition; 2026-10-11, user: "uncovered positions
  // are just risk and only when they're biased toward the direction of the momentum is it worth being patient"). The
  // variant's own cover knobs (minLock, ladder loss cap, give-up allowance) are the AGGRESSIVE set every position gets;
  // a position riding the trend (judged each bar) is worked with the PATIENT set instead (coverPatient*). No trend =
  // aggressive. Re-judged every bar, so a position that loses the trend loses its patience.
  const asymDef = opts.coverAsymTrend || null;
  let asymPatientBars = 0, asymAggBars = 0;
  let coverSameBar = 0;   // covers booked on the bar they were placed (see opts.coverNextBar)
  // SUB-BAR FILL MODEL (opts.subBarFill '1m' | 'path'; 2026-10-11, user: place the cover the moment the open fills
  // and test it from the minutes AFTER that). Off = the historical end-of-bar model, byte-identical.
  //   open: fills at the first point in the bar that reaches its limit — '1m': the first 1m candle whose favourable
  //         extreme does; 'path': the first point of an inferred O-L-H-C (green) / O-H-L-C (red) path that does.
  //   cover on a position whose open filled IN this bar: tested only against the part of the bar AFTER the fill
  //         ('1m': later 1m candles — the live worker places it ~30s after the fill, so the fill minute is skipped;
  //         'path': the remaining path points). A cover first placed for a position that filled EARLIER (live
  //         would rest it from that fill) is tested on the whole bar only if the open filled at the previous bar's
  //         close (the immediate model); any other newly placed cover waits for the next bar.
  const subMode = opts.subBarFill || null;
  let subNo1m = 0, subOpenNoFill = 0;
  const pathPts = (bar) => {   // [O, x, y, C] in time order for the bar's own price series
    const p = priceOf(bar), o = (bar.px || bar.analysis['5m']).open;
    const green = !(p.close < o);
    return green ? [o, p.low, p.high, p.close] : [o, p.high, p.low, p.close];
  };
  const withTrend = (side) => { const d = TS.state(trendCtx, asymDef); return (d === 1 && side === 'bull') || (d === -1 && side === 'bear'); };
  let stallFires = 0;
  let trendCtx = null, guTrendFires = 0, frTrendBlocked = { n: 0 }, openTrendBlocked = 0, guTakeNow = 0;
  let guSig = null;   // the signal of the last CLOSED bar, for the 'signal' / 'beWrong' give-up triggers
  const thruOpen = ((opts.fillThroughTicksOpen != null ? opts.fillThroughTicksOpen : opts.fillThroughTicks) || 0) * TICK;
  const coverAtLimit = opts.simFillAtLimit === true;
  const thruCover = ((opts.fillThroughTicksCover != null ? opts.fillThroughTicksCover : opts.fillThroughTicks) || 0) * TICK;
  const openWalk = opts.openLadder != null ? opts.openLadder === true : opts.coverLadder === true;
  let openRestruck = 0, restrikeReplaced = 0;
  let openPlaced = 0, openFilledL = 0, openCanceled = 0, openStale = 0, openExpired = 0, openSkipPending = 0,
    openReprices = 0, openPaidUp = 0;
  let openMissed = 0, openTried = 0, openWalkGov = 0;   // openFillModel 'resting': how often a placed open never filled
  // REOPEN AFTER A QUICK COVER (opts.reopenOnCover) — backtest port of trader.reopenAfterCover (2026-11-06).
  const reopenOn = opts.reopenOnCover === true;
  let lastSig15 = null;   // the latest 15m decision: { at, openSide, coverSides } (live: st.lastSignal15)
  const reo = { placed: 0, filled: 0, expired: 0, outside: 0, gov: 0, late: 0, ratchet: 0, cap: 0, leg: 0, c2oWait: 0, deeper: 0 };   // reopen telemetry: placed / filled / expired, and why a source was not reopened
  let giveUps = 0;   // covers forced to the market because the position turned against us
  let guTrailLowers = 0;   // opts.giveUpTrail: bars on which a give-up'd cover's working price came down
  let decayStops = 0;   // covers forced to the market because the position decayed past opts.decayStop
  let gateCutoff = 0, gateFloor = 0, gateUnderwater = 0, gateC2oWait = 0, c2oFires = 0, c2oChasing = 0;   // opens blocked by the stop-opening gates
  // LOCK-AND-STOP (opts.lockStopFloor, $; 2026-11-18, live: trader.lockStopLatch). LATCHED, unlike openFloorGate (which
  // re-reads the floor every bar and lets opens resume once it dips): the first time a book exists and its floor — the
  // governor's view, a working open counted as filled (floorOf(null, openLadderModel) = live govFloor) — is >= the
  // threshold at an open decision, every OPEN path is refused for the rest of the day: signal opens, trend-floor opens,
  // re-strike re-places, natural REV opens and reopen-after-cover. Covers, give-ups, raises, offsets, wings, flies and the
  // jump guard keep running (they manage what is already held). A working open at the latch keeps working (it is in the
  // floor that set the latch). Motivation: live 10-14..11-17, stopping opens at the first minute the floor reached 0
  // turned -$601k into +$480k over 780 variant-days. Unset = no check at all (byte-identical).
  const lockStopOn = opts.lockStopFloor != null && Number.isFinite(+opts.lockStopFloor);
  let lockStopAt = null, lockStopEpoch = null, lockStopFloorAt = null, lockStopPending = false, lockStopBlocked = 0, lockStopReopens = 0, lockStopBook = null;
  const lockStopCheck = (m, ep) => {
    if (!lockStopOn) return false;
    if (lockStopAt != null) return true;
    if (!st.positions.length && !(openLadderModel && st.pendingOpen)) return false;   // no book yet: an empty book's floor is 0
    const f = floorOf(null, openLadderModel);
    if (f >= +opts.lockStopFloor) { lockStopAt = m; lockStopEpoch = ep; lockStopFloorAt = Math.round(f); lockStopPending = !!(openLadderModel && st.pendingOpen);
      // recordReplay: the book that set the latch (the working open included), so a test can read it with the live helper
      if (opts.recordReplay) lockStopBook = st.positions.concat(lockStopPending ? [{ ...st.pendingOpen.pos, side: st.pendingOpen.side }] : [])
        .map((p) => JSON.parse(JSON.stringify({ side: p.side, hedge: !!p.hedge, legs: p.legs, limit: p.limit, covered: !!p.covered, coverLegs: p.coverLegs || null, coverLimit: p.coverLimit != null ? p.coverLimit : null })));
      return true; }
    return false;
  };
  let flyCount = 0, flySpent = 0;      // valley-repair structures bought
  let lockEpoch = null, lockET = null;   // current bar's stamp, for cover-to-continue locks
  let govFirstBlockMin = null;   // reporting only: ET minute of the day's first open refused by the governor
  let offCount = 0, offSpent = 0, floorCovers = 0, floorBreaches = 0, govBlocked = 0, coverDeferred = 0, worstFloor = 0, worstFloorPre = 0;

  // COVER-TO-CONTINUE — lock the deepest-ITM winners until `need()` is satisfied. A covered tent is a
  // bounded (normally positive) constant, so locking a winner REMOVES its loss tail from the book floor
  // and frees budget to keep trading instead of going dormant for the day. Shared by the account/risk-cap
  // path and the governor path; returns the positions locked (for the open's ledger re-resolve).
  // floorAware (governed callers only): a lock is committed ONLY if it actually improves the BOOK floor.
  // NON-OBVIOUS AND IMPORTANT: the book floor is NOT the sum of the positions' individual floors. A naked
  // OPPOSITE-side position is a natural hedge at the far tail — it pays exactly where the other side's
  // stack loses. Covering it lifts ITS own floor to ~0 but REMOVES that offset, so the book floor can
  // DROP (measured: 2023-02-21 bar 166→169, floor −$6,695 → −$9,320 purely from bears being covered while
  // 8 naked bulls stayed on). So "cover to reduce risk" is only true position-locally; against the book it
  // has to be checked. Ungoverned callers keep the legacy unconditional behaviour (baseline parity).
  // WHAT IT ACTUALLY DOES UNDER THE ROSTER (lockCoverMode 'rest', every roster variant): the 'rest' branch below only
  // stakes a resting cover (src 'lock', target W - open, no minLock) on a winner that has NO pendingCover, then
  // `continue`s — before the floor gate and before `locked.push` — so it always returns [] and frees nothing this bar.
  // And continuous covering gives every position a pendingCover from the bar it opens, so the candidate list is
  // normally empty: effectively a no-op (a 250-day A/B with and without it was byte-identical, 2026-11-06). The
  // floorAware gate, the leg re-resolve and nCoverToStack only run in 'mark' mode.
  function lockDeepWinners(need, S, tau, iv, floorAware) {
    if (noPpc) return [];   // natural cover / reference arm: no per-position covers
    const lockMin = (opts.coverToStackMinFrac != null ? opts.coverToStackMinFrac : creditFrac) * G.WIDTH;
    const cands = st.positions.filter(p => !p.covered && !p.pendingCover && !p.hedge)
      .map(p => ({ p, mark: legsMark(p.legs, S, tau, iv) }))
      .filter(x => x.mark >= lockMin)
      .sort((a, b) => b.mark - a.mark);                 // deepest ITM first: cheapest cover, biggest lock
    const locked = [];
    for (const { p } of cands) {
      if (!need()) break;
      // LOCK-COVER PRICING MODE (opts.lockCoverMode) — the open question of what an instant
      // cover-to-continue lock actually costs. The open+cover pair is NOT a complement: they are
      // ADJACENT spreads sharing one strike, so the combined payoff runs from W (both tails) to 2W (at
      // the shared strike). Cost < W = guaranteed profit; cost between W and 2W = negative floor with
      // live upside to 2W — a real trade, not a mistake.
      //   'rest' (DEFAULT) — place a RESTING order at the ideal target (W − openCost) and book it only
      //              if/when the market actually gets there (identical semantics to the signal-cover
      //              path). No immediate risk relief; the position stays naked until it fills, or never
      //              fills. Best honest mode everywhere it was measured.
      //   'mark'   — CROSS now: pay mark + 1 tick, whatever that is. Always executable; total cost may
      //              land between W and 2W. Kept because the right answer is likely conditional (curve
      //              posture / trend / time of day), so both extremes stay testable.
      // REMOVED 2026-09-04 — the legacy 'target' mode, which booked instantly at min(W − openCost,
      // mark + tick). That took the resting-mode PRICE with crossing-mode IMMEDIACY: whenever the cover
      // marked above the target it booked BELOW the market. Pre-existing behaviour (it predates the
      // governor) and harmless while coverToStack fired only on a blocked open — but the governor calls
      // this thousands of times per run, which made it the dominant P&L driver and produced the bogus
      // "capped beats uncapped" result. Measured 65% of v6-20 and 79% of v7-40 locks priced below market,
      // the latter by ~$1,070/contract. Deleted rather than left reachable so it cannot be selected by
      // accident; prior baselines built with it are superseded, not reproducible.
      if (lockMode === 'rest') {
        { const _l = G.coverLegs(p.side, p.shortStrike);
          p.pendingCover = { legs: _l, target: coverTarget(opts, _l, S, tau, iv, round2(G.WIDTH - p.limit)), src: 'lock' }; }
        lockRested++;
        continue;   // frees no risk NOW — that is the honest cost of resting rather than crossing
      }
      // Resolve the lock-cover for leg-uniqueness (prefer TWIN = same strikes, P&L-neutral; else
      // wing-shift = anchor cover; else skip this winner). PURE — nothing is recorded until we commit,
      // so a floor-rejected candidate leaves the ledger untouched.
      let cl = G.coverLegs(p.side, p.shortStrike), rc = null;   // debit-canonical (drives P&L)
      if (enforceLegs) {
        rc = LL.resolveCover(p.side, p.shortStrike, G.WIDTH, ledger, { preferStyle: 'debit', incr: legIncr, maxWingShift: opts.legMaxWing || 8 });
        if (rc.resolution === 'skip') { legCoverSkip++; continue; }   // can't lock leg-uniquely → leave uncovered
        if (rc.shift) cl = CL.coverLegsFor(p.side, rc.anchor, G.WIDTH, 'debit');   // slid cover, SAME width
      }
      // coverToStackSlip: the lock-cover is booked INSTANTLY at mark + 1 tick with no resting-fill check
      // (the agreed CROSS mode — the position is deep ITM so its offsetting cover is cheap/OTM and you
      // cross to grab it). That price comes from flat-IV BS, which UNDER-prices a cheap OTM cover because
      // it carries no skew. This knob adds a per-spread premium so the result's dependence on that
      // optimism can be measured. Default 0 = unchanged.
      const _rawMark = legsMark(cl, S, tau, iv) + TICK + (opts.coverToStackSlip || 0);
      const _breakeven = round2(G.WIDTH - p.limit);
      if (_rawMark > _breakeven) lockUnfillable++; else lockFillable++;   // was the ideal target actually available?
      if (opts.onLock) opts.onLock({ W: G.WIDTH, openLimit: p.limit, posMark: legsMark(p.legs, S, tau, iv), coverMark: _rawMark - TICK, breakeven: _breakeven, booked: Math.min(_breakeven, _rawMark) });
      const climit = roundTick(_rawMark);   // 'mark' is the only instant-book mode left: pay the real price
      if (floorAware) {
        const f0 = floorNow();
        p.coverLegs = cl; p.coverLimit = climit; p.covered = true;          // simulate…
        const f1 = floorOf(null);
        p.coverLegs = null; p.coverLimit = null; p.covered = false;          // …and revert
        // FLOOR GATE (opts.lockFloorGate) — what the governor is allowed to do when it covers. The open
        // question: is a lock a RISK action (it must buy headroom, so it must lift the floor) or a TRADE
        // (a W..2W tent — negative floor, live upside to 2W at the shared strike — which is the strategy's
        // actual profit engine: as many tents as possible, locked as often as possible, upside decided by
        // the closing price)? A floor-maximizing rule refuses exactly those tents.
        //   'improve' — narrow/risk-only: take a lock ONLY if it RAISES the book floor.
        //   'cap'     — permissive: take any lock that leaves the floor inside lossMax (tents allowed).
        //   'target'  — middle: allow a floor-lowering lock only while still inside the working target.
        const gateOk = lockGate === 'cap' ? (-f1 <= lossMax)
          : lockGate === 'target' ? (f1 > f0 || -f1 <= lossTarget)
            : (f1 > f0);
        if (!gateOk) continue;
      }
      if (enforceLegs) { if (rc.resolution === 'twin') legCoverTwin++; else if (rc.resolution === 'wingShift') legCoverWing++; ledger.record(rc.legs); }
      p.coverLegs = cl; p.coverLimit = climit;
      p.covered = true; p.pendingCover = null; nCoverToStack++;
      p.coverEpoch = lockEpoch; p.coverTime = lockET; markBookDirty();
      if (trackCap) { const back = (G.WIDTH - p.coverLimit) * 100 * QTY; depC -= back; depA -= back; nCredit++; }   // deep winner → credit cover
      locked.push({ side: p.side, shortStrike: p.shortStrike });
    }
    return locked;
  }

  // Buy the cheapest high-ratio far-side offsets until the floor is back inside `limit` (or nothing
  // clears the ratio / the day budget is spent). Returns how many were bought.
  function buyFloorOffsets(limit, S, tau, iv, force) {
    if (!floorOffset && !(force && frCapFix)) return 0;
    const ivFor = volFn(iv);
    const mark = (type, k) => bs.bsPrice(type, S, k, tau, ivFor(type, k));
    // FORCE = "must-fix" mode, used only when the floor is through the HARD ceiling: take the best
    // available floor-lift-per-dollar even if it doesn't clear the ratio gate, because lossMax is a
    // ceiling, not a preference. Un-forced, the ratio gate keeps the overlay to outsized-reduction-only.
    // Forced (must-fix) relaxes the ratio to 1:1, never below — lift must cover cost (2026-10-09; was 0, which
    // bought $2,568 of worthless offsets on 1/6/2023 v7-10 and deepened the day past its cap). Mirrors trader.js.
    const minRatio = force ? (opts.floorOffsetForceMinRatio != null ? opts.floorOffsetForceMinRatio : 1) : offMinRatio;
    const maxCount = force ? offMaxPerDay * 3 : offMaxPerDay;
    let bought = 0;
    while (offCount < maxCount && offSpent < offBudget) {
      const f = floorNow();
      if (-f <= limit) break;
      // Which tail is the floor on? (the side the offset has to pay into)
      let worstX = S, worstV = Infinity;
      for (const p of st.positions) for (const l of p.legs) { const v = bookAt(l.strike, null); if (v < worstV) { worstV = v; worstX = l.strike; } }
      const zoneSide = worstX >= S ? 'above' : 'below';
      let best = null;
      for (const cand of RH.candidateHedges(zoneSide, S, legIncr, offWidths, offDepth)) {
        if (enforceLegs && ledger.conflicts(cand.legs)) continue;      // respect leg-uniqueness
        const debit = RH.legsDebit(cand.legs, mark, offSlip);
        if (debit == null || debit <= 0) continue;
        const cost = debit * 100 * QTY;
        if (offSpent + cost > offBudget) continue;
        const hp = { side: 'hedge', shortStrike: null, legs: cand.legs, limit: debit, covered: false, pendingCover: null, coverLegs: null, coverLimit: null, hedge: true };
        const lift = floorOf(hp) - f;
        if (lift <= 0) continue;
        const ratio = lift / cost;
        if (ratio >= minRatio && (!best || ratio > best.ratio)) best = { hp, cost, ratio };
      }
      if (!best) break;
      st.positions.push(best.hp); markBookDirty();
      note({ action: 'hedge', kind: 'offset', legs: best.hp.legs, limit: best.hp.limit });
      if (enforceLegs) ledger.record(best.hp.legs);
      offSpent += best.cost; offCount++; bought++;
    }
    return bought;
  }

  // (reduceRisk, below) The full reduction ladder, cheapest risk-removal first: lock winners (frees a tail for ~free,
  // often at a profit — but only in lockCoverMode 'mark'; see lockDeepWinners for why it is a no-op under the
  // roster's 'rest'), then spend premium on offsets only if the floor is still through `limit`.
  // ── LOCK TELEMETRY (measurement only, no behaviour change) ──────────────────────────────────────
  // Two questions: how often does a day's book reach a GUARANTEED PROFIT (floor >= 0) at the close, and
  // how often does it reach one at ANY point intraday? The gap between those is days that locked a win
  // and then traded it back — which is the case for a "freeze once locked" rule.
  // To judge freezing honestly we cannot just record that it happened: a frozen book still SETTLES
  // wherever price lands, somewhere between its floor and its peak. So we snapshot the book at the moment
  // it first qualifies and later evaluate THAT book at the day's actual settle, giving a like-for-like
  // comparison against what continuing to trade actually produced.
  let bestFloorSeen = -Infinity, lockBar = -1, lockFloorV = null, lockPeakV = null, lockSnap = null, _bar = -1;
  // EPISODES: the floor can go positive, be given back as the strategy keeps trading, and be regained —
  // possibly several times a day. Freezing at the FIRST lock would cut that short, so first/best/last are
  // all tracked: first and last are implementable live, best is the (unreachable) upper bound that says
  // how much timing could possibly be worth. `episodes` counts crossings INTO the qualifying state.
  let episodes = 0, wasQualified = false;
  let bestLock = null, lastLock = null;   // { bar, floor, peak, snap }
  const lockFloorAt = opts.lockFloorAt != null ? opts.lockFloorAt : 0;      // floor threshold to qualify
  const lockPeakMin = opts.lockPeakMin != null ? opts.lockPeakMin : 0;      // and required terminal potential
  // TIME GATE: don't qualify before this ET minute. Every variant shows later locks being worth far more
  // than early ones, so "wait until the session is mostly done, THEN lock" is the shape worth testing.
  const lockAfterMin = opts.lockAfterMin != null ? opts.lockAfterMin : 0;
  function noteLock() {
    const f = floorNow();
    if (f > bestFloorSeen) bestFloorSeen = f;
    if (lockAfterMin && etMinute(bars[_bar].dt) < lockAfterMin) return;   // too early to consider
    if (f < lockFloorAt) { wasQualified = false; return; }
    // Peak of the CURRENT book — the terminal potential being locked in alongside the floor. Scans the
    // same strike set the floor does: the payoff is piecewise-linear with kinks only at strikes.
    const ks = [];
    for (const p of st.positions) { for (const l of p.legs) if (ks.indexOf(l.strike) < 0) ks.push(l.strike);
      if (p.covered && p.coverLegs) for (const l of p.coverLegs) if (ks.indexOf(l.strike) < 0) ks.push(l.strike); }
    if (!ks.length) return;
    let peak = -Infinity;
    for (const k of ks) { const v = bookAt(k, null); if (v > peak) peak = v; }
    if (!(peak >= lockPeakMin)) { wasQualified = false; return; }
    if (!wasQualified) episodes++;          // a fresh crossing INTO the qualifying state
    wasQualified = true;
    // Deep-copy just what the payoff needs, so later trading cannot mutate the snapshot.
    const snap = st.positions.map(p => ({ legs: p.legs.slice(), limit: p.limit,
      covered: !!p.covered, coverLegs: p.coverLegs ? p.coverLegs.slice() : null, coverLimit: p.coverLimit }));
    const here = { bar: _bar, floor: f, peak, snap };
    if (lockBar < 0) { lockBar = _bar; lockFloorV = f; lockPeakV = peak; lockSnap = snap; }   // FIRST
    if (!bestLock || f > bestLock.floor) bestLock = here;                                     // BEST floor
    lastLock = here;                                                                          // LAST seen
  }

  function reduceRisk(S, tau, iv) {
    // (1) FREE first — lock deep-ITM winners, but only those that actually lift the book floor ('mark' mode). Under
    // 'rest' (the roster) this only rests a cover on an uncovered winner without one and counts nothing. Live has no
    // counterpart: trader.js's ladder runs offsets only ("locking winners ... is handled by cover-to-stack").
    floorCovers += lockDeepWinners(() => -floorNow() > lossTarget, S, tau, iv, true).length;
    // (2) Ratio-gated offsets toward the WORKING TARGET: outsized risk reduction for a small slice of peak.
    // Legacy floorOffset only: under the floor-raise fold the planner's own 3:1 pass covers the target.
    if (floorOffset && -floorNow() > lossTarget) buyFloorOffsets(lossTarget, S, tau, iv, false);
    // (3) MUST-FIX toward the HARD ceiling: whatever the best available lift is, take it.
    if (-floorNow() > lossMax) { const n = buyFloorOffsets(lossMax, S, tau, iv, true); if (!floorOffset) frCapCount += n; }
  }

  // ── NATURAL COVER helpers (opts.natural; see the setup block above). Every rule is in ../natural-cover.js (shared with
  // the live trader); this engine supplies the book, the BS pricing and the counters.
  const ncLive = () => st.positions.filter((p) => !p.hedge && !p.covered && !p._offset && p._nat !== 'guard');
  const ncCapF = () => (G.capFrac != null ? G.capFrac : 0.55);
  function buildRev(revSide, pair, S, tau, iv, sigPts) {
    const W = G.WIDTH;
    const r = NCM.pickRevStrike(NC, { revSide, pair, W, incr: legIncr, capF: ncCapF(), S, sigPts, qty: QTY, payoff: legsPayoff,
      price: (K) => { const legs = NCM.revLegs(revSide, K, W), m = legsMark(legs, S, tau, iv); return { legs, shortStrike: K, mark: m, limit: Math.max(TICK, ceilTk(m)) }; },
      fallback: () => G.buildOpen(revSide, S, tau, iv),
      curve: (sp) => { const { xs } = FR.samplePoints(S, sp, legIncr, null); return { xs, base: xs.map((x) => bookAt(x, null)) }; } });
    if (r.fail === 'no-strike') { ncC.revNoStrike++; return null; }
    if (r.fail === 'total') { ncC.revSkipTotal++; return null; }
    if (r.sameHit) ncC.revSameHit++;
    return { legs: r.pick.legs, shortStrike: r.pick.shortStrike, limit: r.pick.limit, _natural: 'rev', _pair: pair };
  }
  // The bar's natural-cover decision on top of the v6 signal: a REV takes priority; otherwise a same-side open is an ADD
  // and must pass the 15m band gate and the per-side cap.
  function naturalStep(sig, A, S, tau, iv, c5, nowEpoch, sigPts) {
    const live = ncLive();
    const rc = NCM.revCheck(NC, { live, A, S, c5Close: c5.close, r5: ncR5, r15: ncR15, r60: ncR60, zz, nowEpoch,
      revWorking: !!(st.pendingOpen && st.pendingOpen.o && st.pendingOpen.o._natural) });
    if (rc.evaluated) {
      if (rc.touchOk) ncC.revTouch++; if (rc.winOk) ncC.revWindow++; if (rc.runOk) ncC.revRun++;
      if (rc.why === 'mid-only') ncC.revMidOnly++;
      else if (rc.fire) {
        const o = buildRev(rc.revSide, rc.pair, S, tau, iv, sigPts);
        if (o) { ncC.rev++; return { ...sig, openSide: rc.revSide, cover: false, coverSide: null, reason: 'natural-rev', _natural: 'rev', _o: o }; }
      }
    }
    if (sig && sig.openSide && !sig._natural) {
      const g = NCM.addGate(NC, sig.openSide, live, A['15m']);
      if (g.kind === 'blocked') { ncC.addBlocked++; return { ...sig, openSide: null }; }
      if (g.kind === 'capped') { ncC.addCapped++; return { ...sig, openSide: null }; }
      if (g.kind === 'add') return { ...sig, _add: true };
    }
    return sig;
  }
  // JUMP GUARD: the book's MARK (BS at this bar's tau/iv) at spot +- X; through -lossMax -> buy the losing side's vertical
  // with the best expiry floor over the jump region, booked now at the ceiled mark (the ladder's start price). Allowed past
  // the governor only when it raises the book floor.
  function jumpGuardStep(S, tau, iv, A, nowEpoch, m, commitOpen) {
    if (ncC.guard >= NC.guardMaxPerDay || !st.positions.length) return;
    const X = NCM.guardX(NC, m, () => ivOf(A));
    const markAt = (Sx) => { let t = 0; for (const p of st.positions) { t += legsMark(p.legs, Sx, tau, iv) - p.limit;
      if (p.covered && p.coverLegs) t += legsMark(p.coverLegs, Sx, tau, iv) - p.coverLimit; } return t * 100 * QTY; };
    const up = markAt(S + X), dn = markAt(S - X);
    // threshold: -lossMax (the spec; the governor already holds the expiry floor there, so a long-debit book's mark
    // rarely gets below it) | opts.guardAt 'target' = -lossTarget | a dollar number.
    const br = NCM.guardBreach(up, dn, NCM.guardLimit(opts.guardAt, lossTarget, lossMax));
    if (!br.breach) return;
    const side = br.side;
    const { best } = NCM.guardPick({ side, S, X, W: G.WIDTH, incr: legIncr, capF: ncCapF(), base: (x) => bookAt(x, null), payoff: legsPayoff, qty: QTY,
      price: (legs) => { const mk = legsMark(legs, S, tau, iv); return { mark: mk, limit: Math.max(TICK, ceilTk(mk)) }; } });
    if (!best) { ncC.guardNoRaise++; return; }
    const fNow = floorNow(), fWith = floorOf({ legs: best.legs, limit: best.limit, covered: false });
    if (Number.isFinite(lossMax) && -fWith > lossMax && !(fWith > fNow)) { ncC.guardSkip++; return; }
    commitOpen(side, { legs: best.legs, shortStrike: best.K, limit: best.limit, reason: 'jump-guard', sigEpoch: nowEpoch, _natural: 'guard' }, best.legs, false);
    ncC.guard++;
  }

  let lastActedI = -1;
  for (let i = 0; i < bars.length; i++) {
    if (trendStep) trendCtx = trendStep(bars[i].analysis, bars[i].dt);
    // THE CASH INDEX WAS SHUT (2026-12-17; load5mDays marks the bars, dataset-days.js has the rule): /NQ traded the
    // morning of a market holiday, NDX and its options did not. The bars stay in `bars` for the signals, as live's
    // signal series runs on; nothing is traded. Live: the tradability gate skips those ticks.
    if (bars[i].noCash) continue;
    // rthActionOnly: skip overnight bars entirely (no trading/fills), but they remain in `bars` so the
    // next RTH bar's prior (bars[i-1]) is the real continuous-24h prior — matches live's true continuity.
    if (rthOnly && !inRth(bars[i].dt)) continue;
    // LATE START (opts.actionStartMin, ET minute): no action before it — the strategy is switched ON at that
    // time with an empty book. Earlier bars still build the signal (they stay in `bars`, exactly like the
    // overnight skip above), so the first acted bar sees the true prior. Used to measure REST-OF-DAY P&L
    // for an intraday switching rule. Unset = byte-identical.
    if (opts.actionStartMin != null && etMinute(bars[i].dt) < opts.actionStartMin) continue;
    const prevActedI = lastActedI; lastActedI = i;   // sub-bar model: the previous bar this loop acted on
    const A = bars[i].analysis, c5 = A['5m'], px = priceOf(bars[i]), S = px.close, tau = bs.tauFromTime(bars[i].dt);
    // REPLAY STAMPS — every position records when it opened and when its cover filled, in the same shape
    // the LIVE run records use (epoch + "MM/DD HH:MM" ET). Pure bookkeeping, never read by the P&L math;
    // it is what lets a backtest day be replayed in the compare-strategies UI exactly like a live day.
    const nowEpoch = bars[i].dt, nowET = etStamp(bars[i].dt);
    _logAt = nowEpoch; _logET = nowET; _logS = S;
    // Book floor as the 14:00 and 15:00 bars open (reported for every run: "did the day close below its
    // afternoon floor?"), and the late-guard reference, both taken BEFORE this bar acts.
    { const _m = etMinute(bars[i].dt);
      if (st.positions.length) { const _f = floorNow(); ifSum += _f; ifBars++; if (_f >= 0) ifNonNeg++; }
      flatCheck();
      if (floorAt14 == null && _m >= 14 * 60) floorAt14 = st.positions.length ? Math.round(floorNow()) : 0;
      if (floorAt15 == null && _m >= 15 * 60) floorAt15 = st.positions.length ? Math.round(floorNow()) : 0;
      // counted the governor's way (design B: a working open is counted as filled), so an open placed before the
      // reference time and filling after it is already inside the reference rather than a late surprise.
      if (lateAfter != null && lateRef == null && _m >= lateAfter) lateRef = st.positions.length ? floorOf(null, openLadderModel) : 0; }
    lockEpoch = nowEpoch; lockET = nowET;
    // per-bar band-IV; when opts.intradayIV is on, scale by the calibrated time-of-day IV multiplier so
    // the correction flows into every legsMark/bsPrice below. Default OFF -> iv === ivOf(A) (byte-identical).
    let iv = ivOf(A);
    if (opts.intradayIV) iv *= ivMultAt(etMinute(bars[i].dt));
    const ivBaseT = iv;   // touch overlay: sigma uses the base (pre-skew) vol, as the expected-move band below does
    // With skew on, `iv` becomes a FUNCTION of (type, strike): the base vol scaled by the smile at that
    // strike's moneyness. The expected-move band is computed from the BASE vol — one pass, no circularity.
    // Everything downstream (legsMark, buildOpen, cover pricing, settlement marks) takes it unchanged.
    if (opts.ivSkew) {
      const base = iv, band = S * base * Math.sqrt(tau);
      iv = band > 0 ? ((type, K) => base * skewMultAt((K - S) / band)) : base;
    }
    const ivFor = volFn(iv);   // resolve per leg for the direct bs.bsPrice() calls below
    if (opts.giveUpTap) opts.giveUpTap.bar(i, S, px, tau, iv, nowET);   // study hook (study-giveup-regime.js); unset = inert
    if (touchOn || stackGate || natural) {   // RTH lines at THIS completed bar (opens decided at its close)
      const _m = etMinute(bars[i].dt), _day = TGT.etIso(bars[i].dt);
      if (_m >= 575) rthLines.push({ day: _day, min: _m, open: (bars[i].px || c5).open, high: px.high, low: px.low, close: S });
      const _r15 = rthLines.lines(15, _day, _m), _r60 = rthLines.lines(60, _day, _m);
      if (natural) {
        ncR5 = rthLines.lines(5, _day, _m); ncR15 = _r15; ncR60 = _r60;
        // ZIGZAG on the pricing series' 1m closes (the 5m close where no 1m candles exist), theta = NC.theta
        if (_m >= 575) {
          const closes = bars[i].sub1m && bars[i].sub1m.length ? bars[i].sub1m.map((c1) => c1.close) : [S];
          NCM.zigzagFeed(zz, closes, NC.theta);
        }
      }
      if (stackGate) {   // trend reads: price vs completed 9EMA + its slope, the backtest-target.js read
        sgRt15 = _r15 ? TGT.trendOf(S, _r15.ema, _r15.ema - _r15.emaPrev) : 0;
        sgRt60 = _r60 ? TGT.trendOf(S, _r60.ema, _r60.ema - _r60.emaPrev) : 0;
        const _nq = TS.nqStackTrend(A); sgNq15 = _nq.t15; sgNq60 = _nq.t60;   // shared with the live trader
      }
      if (touchOn) {   // v11 setup; touches in this bar use the PREVIOUS one
      setupPrev = setupNow; touchMidPrev = touchMidNow; touchSPrev = touchSNow;
      setupNow = TGT.v11Setup({ A, nq: c5.close, S, sig: S * ivBaseT * Math.sqrt(tau), r15: _r15, r60: _r60,
        priorClose: opts.rthCtx ? opts.rthCtx.priorClose : null, minDist: opts.touchMinDist != null ? opts.touchMinDist : 0.15,
        maxDist: opts.touchMaxDist != null ? opts.touchMaxDist : 1.0, mode: touchMode });
      touchMidNow = _r15 ? _r15.mid : null; touchSNow = S;
      if (setupNow) touchSetupBars++;
      }
    }
    const capMark = (t, k) => legsMark([{ side: 'long', type: t, strike: k }], S, tau, iv);   // single-leg mid for capital-legs
    const isDeep = pos => pFrac != null && !pos.covered && legsMark(pos.legs, S, tau, iv) >= pFrac * G.WIDTH;
    // BOOK AN OPEN — the one place a filled open enters the book, shared by the immediate model and the
    // open ladder (opts.openFillModel 'ladder'), which books here when its working order fills on a LATER
    // bar. Defined per bar so S/tau/iv/nowEpoch are the fill bar's. withLedgerDir=false when the ladder
    // already recorded the legs and the stance at PLACEMENT (live records both when the order is sent).
    const commitOpen = (side, o, resolvedLegs, withLedgerDir) => {
        if (o.belowBand) openLowBand++;
        const _nd = o.limit * 100 * QTY;
        st.positions.push({ side: side, shortStrike: o.shortStrike, legs: o.legs, limit: o.limit, covered: false, pendingCover: null, coverLegs: null, coverLimit: null, openEpoch: nowEpoch, openTime: nowET,
          ...(resolvedLegs ? { ledgerLegs: resolvedLegs } : {}),   // the legs the ledger recorded (may be the credit twin)
          openReason: o.reason, sigEpoch: o.sigEpoch, openUnder: S, _openI: i, ...(o._touchLvl != null ? { touchLvl: o._touchLvl } : {}),
          ...(o._natural ? { _nat: o._natural } : {}), ...(o._reopen ? { reopenOf: true } : {}) });
        if (o._reopen) reo.filled++;
        if (o._natural === 'rev') { ncC.revFilled++; if (o._pair && !o._pair.covered) o._pair._offset = true; }
        if (o._add && natural) ncC.adds++;
        // LADDER COVERING (opts.coverPriorOnOpen) — the CORRECTED reading of "continuous covering".
        // It never meant "rest a cover the instant a position opens"; it meant that opening a NEW position
        // is itself the trigger to cover a PRIOR one. Open one and leave it working; if a cover signal
        // comes, cover on the signal; if instead another OPEN signal comes, cover the earlier position
        // (now deeper in the money) as the new one goes on. Same family as cover-to-stack — free capital
        // by locking a winner — but paced by the open cadence instead of waiting for the risk cap.
        // Priced at the MARK: a cover placed to protect capital must not assume a profit.
        if (opts.coverPriorOnOpen && !noPpc) {
          const cands = st.positions.filter(p => !p.covered && !p.pendingCover && !p.hedge && p.openEpoch !== nowEpoch);
          if (cands.length) {
            // 'oldest' (the user's description: cover the first one) or 'deepest' (most ITM = biggest
            // winner to bank, which is what cover-to-stack picks). Swept, not assumed.
            let pick = cands[0];
            if (opts.coverPriorPick === 'deepest') {
              let bestM = -Infinity;
              for (const c of cands) { const m = legsMark(c.legs, S, tau, iv); if (m > bestM) { bestM = m; pick = c; } }
            }
            const plegs = opts.coverGeometry && opts.coverGeometry !== 'tent'
              ? SL.coverLegsAtShort(pick.side, SL.coverShortFor(opts.coverGeometry, pick.side, pick.shortStrike, S, legIncr), G.WIDTH)
              : G.coverLegs(pick.side, pick.shortStrike);
            // Same gate as the continuous path: the ladder is meant to bank a prior position that the
            // market has carried deeper ITM, so require that there is something to bank before placing.
            const pcost = legsMark(plegs, S, tau, iv);
            const pml = (opts.coverLockGate ? (opts.continuousCoverMinLockFrac || 0) * G.WIDTH : 0);
            if (!opts.coverLockGate || (pcost > 0 && (G.WIDTH - pick.limit - pcost) >= pml)) {
              pick.pendingCover = { legs: plegs, target: coverTarget(opts, plegs, S, tau, iv, round2(G.WIDTH - pick.limit)),
                openCost: pick.limit, minLock: 0, src: 'ladder', placedMs: nowEpoch, placedUnder: S, placedET: nowET };
            }
          }
        }
        markBookDirty();
        if (withLedgerDir) {
        if (enforceLegs) { ledger.record(resolvedLegs); legOpenN++; }   // record actual played legs; advance alternation
        st.dir = side;
        }
        if (trackCap) {
          depD += _nd; depC += _nd; peakD = Math.max(peakD, depD); peakC = Math.max(peakC, depC);
          // ALTERNATING opens: first N debit (pay), next N credit (receive ~the debit-equivalent at
          // ATM by parity), repeat → net cash oscillates instead of draining.
          const creditOpen = capTrigger ? (depR >= capTrigger) : (Math.floor(openN / altEvery) % 2 === 1);
          depA += creditOpen ? -_nd : _nd; peakA = Math.max(peakA, depA); openN++;
          // depR: real-legs cash — on a credit turn, the parity credit spread (+cash); else the debit (-cash).
          const oStrikes = o.legs.map(l => l.strike), oLo = Math.min(...oStrikes), oHi = Math.max(...oStrikes);
          const openLegsR = creditOpen ? CL.openLegsFor(side, oLo, oHi, 'credit') : o.legs;
          depR += CL.entryMark(openLegsR, capMark) * 100 * QTY; peakR = Math.max(peakR, depR);
        }
    };
    // OPEN LADDER — the working open's turn on this bar (live: resolvePendingOpen, every pass).
    // The limit walks to placed + earned x step (cover-ladder.stepsEarned: elapsed time since placement OR
    // underlying travel since placement), never above the ceiling or the mark, snapped DOWN to the tick and
    // never lowered. It fills if this bar's FAVOURABLE extreme priced the spread at or below that limit
    // (low for a bull, high for a bear — the same extreme the resting covers test) and books at the limit,
    // which is what a resting order receives. Same end-of-bar convention as the cover ladder: the bar's
    // limit is tested against the bar's whole range.
    if (openLadderModel && st.pendingOpen) {
      const po = st.pendingOpen;
      if (openWalk) {
        // opts.ladderAdverseOnly: only a move AWAY from the open's fill (up for a bull, down for a bear) earns steps.
        const earned = LAD.stepsEarned(nowEpoch - po.placedMs, LAD.ladderMove(S - po.placedUnder, po.side === 'bull' ? 1 : -1, opts.ladderAdverseOnly),
          { stepSeconds: ladderOpts.stepSeconds, stepPoints: ladderOpts.stepPoints, steps: 1000 });
        const stepD = opts.openLadderStepDollars != null ? opts.openLadderStepDollars
          : (opts.ladderStepDollars != null ? opts.ladderStepDollars : 0.25);
        const raw = Math.min(po.base + earned * stepD, po.cap, legsMark(po.o.legs, S, tau, iv));
        const next = round2(Math.floor(raw / TICK + 1e-9) * TICK);
        // GOVERNOR: a walk is a price raise on a position the governor already counts as filled (design B),
        // so paying more lowers the floor. Refuse a step that would push it down AND through lossMax — the
        // same rule as a cover (f1 < f0 && -f1 > lossMax). Live: trader.resolvePendingOpen (the walk's governor check).
        let govOk = true;
        if (next > po.limit && governed) {
          const f0 = floorOf(null, true); const was = po.pos.limit;
          po.pos.limit = next; const f1 = floorOf(null, true); po.pos.limit = was;
          if (f1 < f0 && -f1 > lossMax) { govOk = false; openWalkGov++; }
        }
        if (next > po.limit && govOk) { po.limit = next; po.pos.limit = next; po.lastMoveMs = nowEpoch; openReprices++; markBookDirty(); }
      }
      const fav = po.side === 'bull' ? px.low : px.high;
      let fillAt = null;   // sub-bar model: where in the bar the open filled
      let opensNow = legsMark(po.o.legs, fav, tau, iv) <= po.limit - thruOpen + 1e-9;
      if (subMode === '1m' && bars[i].sub1m) {
        const k = bars[i].sub1m.findIndex((m) => legsMark(po.o.legs, po.side === 'bull' ? m.low : m.high, tau, iv) <= po.limit - thruOpen + 1e-9);
        if (opensNow && k < 0) subOpenNoFill++;
        opensNow = k >= 0; fillAt = { mode: '1m', k };
      } else if (subMode) {
        if (subMode === '1m') subNo1m++;
        // the FIRST path point at which the resting open's limit is reached (a resting order fills on first touch,
        // not at the bar's extreme — often at the bar's open)
        const pts = pathPts(bars[i]);
        const k = pts.findIndex((x) => legsMark(po.o.legs, x, tau, iv) <= po.limit - thruOpen + 1e-9);
        fillAt = { mode: 'path', k: k >= 0 ? k : (po.side === 'bull' ? pts.indexOf(Math.min(pts[1], pts[2])) : pts.indexOf(Math.max(pts[1], pts[2]))) };
      }
      if (opensNow) {
        st.pendingOpen = null; openFilledL++; openPaidUp += round2(po.limit - po.base);
        note({ action: 'open-fill', side: po.side, legs: po.o.legs, limit: po.limit, placedLimit: po.base, placedEpoch: po.placedMs, cap: po.cap });
        commitOpen(po.side, { ...po.o, limit: po.limit }, po.ledgerLegs || null, false);
        if (fillAt) { const np = st.positions[st.positions.length - 1]; if (np && np.openEpoch === nowEpoch) np._fillAt = fillAt; }
      } else if (opts.openRestrikeMin > 0 && po.limit >= po.cap - 1e-9
        && nowEpoch - (po.atCapMs != null ? po.atCapMs : (po.atCapMs = nowEpoch)) >= opts.openRestrikeMin * 60000) {
        // RE-STRIKE TIMEOUT — mirrors trader.resolvePendingOpen: at its cap for openRestrikeMin minutes without
        // a fill, the open is cancelled so the next bar can re-place at current strikes and prices.
        st.pendingOpen = null; openRestruck++; releaseIfUnused(po.ledgerLegs); markBookDirty();
        note({ action: 'open-restrike', side: po.side, legs: po.o.legs, limit: po.limit, cap: po.cap, placedEpoch: po.placedMs, note: 'at its ceiling without a fill for the re-strike time: cancelled' });
        // opts.openRestrikeReplace: re-place the SAME side at the next open decision (this bar's), at current strikes.
        if (opts.openRestrikeReplace) st.restrike = { side: po.side, n: (po.restrikeN || 0) + 1 };
      } else if (nowEpoch - po.lastMoveMs >= 90 * 60000) {
        // live's orphan backstop (order-manager staleOpenCancelMs): no movement for 90 minutes -> cancelled
        st.pendingOpen = null; openStale++; releaseIfUnused(po.ledgerLegs); markBookDirty();
        note({ action: 'open-stale', side: po.side, legs: po.o.legs, limit: po.limit, placedEpoch: po.placedMs, note: 'no fill and no reprice for 90 minutes: cancelled' });
      }
    }
    // (a0) PROACTIVE DEEP-ITM COVER (v8) — a leader is deep enough ITM to lock a good tent → rest a cover.
    if (pFrac != null && !noPpc) {
      for (const pos of st.positions) {
        if (pos.covered || pos.pendingCover) continue;
        if (legsMark(pos.legs, S, tau, iv) >= pFrac * G.WIDTH) { const _l = G.coverLegs(pos.side, pos.shortStrike);
          pos.pendingCover = { legs: _l, target: coverTarget(opts, _l, S, tau, iv, round2(G.WIDTH - pos.limit)), src: 'proactive' }; }
      }
    }
    // (a0b) CONTINUOUS COVER (opts.continuousCover) — the user's ACTUAL policy, and a different shape of
    // rule from everything else here: keep a standing resting cover on EVERY uncovered position at its
    // profit-locking price (W − openCost), from the moment it is opened. Not risk-triggered and not
    // signal-triggered — the objective is simply "open as many tents as possible, lock as often as
    // possible, keep risk low, and let the closing price decide the upside". The existing resting-fill
    // machinery books each one the moment the market actually offers that price, so nothing fills
    // optimistically. WHY IT MATTERS: the engine otherwise only covers on a signal reversal, the v8/v9
    // proactive frac, or governor distress — which is why backtest books end with a non-negative floor on
    // only ~5% of days while the live books do it routinely.
    // ARMING (opts.continuousCoverArmFrac / continuousCoverOppRatio). Unset => the original behaviour:
    // rest a cover on EVERY position the moment it opens. That maximises locking but decides the outcome
    // of every position at birth, so the risk-gated variants arm on one of two conditions instead:
    //   (a) BOOK RISK — the day's worst case has run to armFrac x lossTarget. The governor's own measure,
    //       so "start covering as we approach the cap" is literal rather than a proxy.
    //   (b) OPPORTUNITY — this position can be covered cheaply enough that the locked profit is at least
    //       oppRatio x what the cover costs. Without this, a couple of deep-ITM winners can sit uncovered
    //       through a full reversal purely because total book risk never got near the target: two $20
    //       spreads at $11 hold only $2,200 against a $5,000 target, while a $300 cover on the deeper one
    //       locks $600. lockDeepWinners does NOT catch that — it is gated on the floor ALREADY being
    //       through lossTarget, i.e. exactly the case this exists to cover.
    const armFrac = opts.continuousCoverArmFrac;
    const oppRatio = opts.continuousCoverOppRatio;
    const armedByRisk = armFrac == null || (lossTarget < Infinity && -floorNow() >= armFrac * lossTarget);
    if (opts.continuousCover && (!noPpc || natural === 'v13')) {
      // continuousCoverMinLockFrac: the resting target is the price that still LOCKS A REAL PROFIT, not
      // merely break-even. Resting at the bare break-even price (W − openCost) fills the instant the cover
      // is barely acceptable, and that is a bad trade on a deep winner: an uncovered spread wins
      // (W − openCost) whenever it stays past its short strike, whereas covering at break-even leaves 0 in
      // both tails and only pays at the shared strike. Requiring the lock to secure `frac × W` makes the
      // order fill only when the offsetting spread is genuinely cheap — the CROSS case.
      // DYNAMIC minLock (opts.minLockRamp, default OFF = the constant it has always been).
      //
      // THE PROBLEM (user, 2026-09-11): `W - openCost - minLock` is a FIXED price, but the premium it has
      // to compete against DECAYS through the day. Early on that target sits far below a rich mark and
      // simply cannot fill, so the position sits naked for two or three hours with no protection from an
      // adverse move; by afternoon the same target is reachable. Two independent measurements line up
      // with that: 42% of unfilled covers sat at prices the underlying DID reach (they were fillable,
      // just far too late), and peak book floors cluster at 13:00-14:10 — exactly when the first covers
      // start landing. The occasional early cover that DOES fill is the reversal path, which prices off
      // the MARK (selectCoverGeometric -> selectCoverFixedMark), not off minLock.
      //
      // THE RAMP: ask for almost nothing early, when the aim is to put on as many tents as possible at
      // the best floor, and demand the full lock later when the price is actually achievable. `to` above
      // 1.0 lets the late demand exceed today's constant, since if early fills are the problem then a
      // MORE aggressive late minLock may pay.
      let minLock = (opts.continuousCoverMinLockFrac || 0) * G.WIDTH;
      if (opts.minLockRamp) {
        const a = opts.minLockRampStart != null ? opts.minLockRampStart : 9 * 60 + 30;
        const b = opts.minLockRampEnd != null ? opts.minLockRampEnd : 12 * 60 + 30;
        const from = opts.minLockRampFrom != null ? opts.minLockRampFrom : 0;
        const to = opts.minLockRampTo != null ? opts.minLockRampTo : 1;
        const now = etMinute(bars[i].dt);
        const prog = b > a ? Math.max(0, Math.min(1, (now - a) / (b - a))) : 1;
        minLock = minLock * (from + (to - from) * prog);
      }
      // minLock BY TIME OF DAY (opts.minLockCurve = [[etMinute, fracOfWidth], ...], piecewise-linear, clamped
      // at both ends; 2026-10-08 study). The user's bell: LOW at the open (premiums high, take small locks to
      // form tents fast), the full lock around midday, LOW again into the close (cover quickly). Replaces the
      // constant for covers placed while it is set.
      if (Array.isArray(opts.minLockCurve) && opts.minLockCurve.length) {
        const pts = opts.minLockCurve, now = etMinute(bars[i].dt);
        let f = pts[0][1];
        if (now >= pts[pts.length - 1][0]) f = pts[pts.length - 1][1];
        else for (let k = 1; k < pts.length; k++) if (now <= pts[k][0]) { const [a0, f0] = pts[k - 1], [a1, f1] = pts[k]; f = a1 > a0 ? f0 + (f1 - f0) * (now - a0) / (a1 - a0) : f1; break; }
        if (now < pts[0][0]) f = pts[0][1];
        minLock = f * G.WIDTH;
      }
      for (const pos of st.positions) {
        if (pos.covered || pos.pendingCover || pos.hedge) continue;
        // v13: the rostered cover only on a LIVE position (not offset by a REV) once it is coverAfterMin old
        if (natural === 'v13' && NCM.v13CoverHold({ offset: pos._offset, guard: pos._nat === 'guard' }, nowEpoch - pos.openEpoch, coverAfterMs)) continue;
        const posMinLock = asymDef && opts.coverPatientMinLock != null && withTrend(pos.side) ? opts.coverPatientMinLock * G.WIDTH : minLock;
        const tgt = round2(G.WIDTH - pos.limit - posMinLock);
        // THE `tgt <= 0` REFUSAL IS GONE. It silently placed NO cover at all whenever the open cost plus
        // the demanded profit exceeded the width — so the positions least able to afford being naked were
        // exactly the ones left uncovered. With a ladder there is always a fillable band (break-even up to
        // a bounded loss), so there is no case where declining to place is the right answer.
        if (!ladderOn && tgt <= 0) continue;
        // GEOMETRY: where the offsetting spread sits. 'tent' (default) shares the position's short strike
        // and reproduces the original legs exactly; 'halfway'/'underlying' walk it toward the money.
        let legs = opts.coverGeometry && opts.coverGeometry !== 'tent'
          ? SL.coverLegsAtShort(pos.side, SL.coverShortFor(opts.coverGeometry, pos.side, pos.shortStrike, S, legIncr), G.WIDTH)
          : G.coverLegs(pos.side, pos.shortStrike);
        let _k0 = null;
        if (stepOn) { _k0 = opts.coverStartK; legs = legsAtK(pos, _k0); }
        else if (rangeOn) { _k0 = pickK(pos, tgt, S, tau, iv); legs = legsAtK(pos, _k0); }
        if (!armedByRisk) {
          // Not armed by book risk — take it only if the cover is cheap enough to be worth it on its own.
          if (oppRatio == null) continue;
          const cost = legsMark(legs, S, tau, iv);
          const locked = G.WIDTH - pos.limit - cost;
          if (!(cost > 0) || locked < oppRatio * cost) continue;
        }
        // minLock AS A GATE, NOT A PRICE (opts.coverLockGate). Priced, minLock produces an order resting
        // far under the market that cannot fill — measured live 2026-09-09 at a median 64% below the mark
        // on 733 of 735 unfilled covers. But the CONDITION it encodes is sound: only cover once the
        // offsetting spread has become cheap enough to bank a real profit, i.e. once the position has run
        // deep enough ITM. So gate on it and then pay the MARK: right timing, fillable price.
        if (opts.coverLockGate) {
          const cost = legsMark(legs, S, tau, iv);
          if (!(cost > 0) || (G.WIDTH - pos.limit - cost) < minLock) continue;
        }
        // Stamp what the ladder needs to walk this order: when it was placed and where the underlying was.
        pos.pendingCover = { legs, target: coverTarget(opts, legs, S, tau, iv, _k0 != null ? round2(tgt + _k0 * rangePrem) : tgt), openCost: pos.limit, minLock, src: 'continuous',
          placedMs: nowEpoch, placedUnder: S, placedET: nowET };
        if (_k0 != null) pos.pendingCover.k = _k0;
      }
    }
    // Record newly-placed covers once, at the moment they appear, tagged with the trigger that made them.
    for (const pos of st.positions) {
      if (pos.pendingCover && !pos.pendingCover._seen) {
        pos.pendingCover._seen = true;
        const src = pos.pendingCover.src || 'continuous';
        if (coverBySrc[src] != null) coverBySrc[src]++;
        note({ action: 'cover-rest', of: posKey(pos), side: pos.side, legs: pos.pendingCover.legs, target: pos.pendingCover.target, source: src, openLegs: pos.legs, openCost: pos.limit });
        coverPicks.push({ id: pos.id || null, short: pos.shortStrike, side: pos.side,
          at: pos.pendingCover.placedET || null,
          legs: (pos.pendingCover.legs || []).map(l => `${l.side[0]}${l.type}${l.strike}`).join(' ') });
      }
    }
    // TREND-SIDE FLOOR for this bar — decided BEFORE the give-up block (a cover acts through it this bar) and the
    // open step (an open rides the normal open path, every gate included).
    let tfOpenSide = null;
    if (opts.trendFloor && trendCtx && st.positions.length && tfCount < tfMaxPerDay) {
      const dir = TS.state(trendCtx, opts.trendFloor);
      const ivAtmT = typeof iv === 'function' ? iv('C', S) : iv;
      const bwT = S * ivAtmT * Math.sqrt(tau) * 2;
      if (dir && bwT > 0) {
        const bookStrikes = [];
        for (const p of st.positions) { for (const l of p.legs) bookStrikes.push(l.strike); if (p.covered && p.coverLegs) for (const l of p.coverLegs) bookStrikes.push(l.strike); }
        const { xs } = FR.samplePoints(S, bwT, legIncr, bookStrikes);
        const base = xs.map((x) => bookAt(x, null));
        const cands = [];
        const againstSide = dir > 0 ? 'bear' : 'bull';
        const giveCap = (opts.giveUpMaxLoss != null ? opts.giveUpMaxLoss : 0.15) * G.WIDTH;
        for (const p of st.positions) {
          if (p.covered || p.hedge || p.side !== againstSide || !p.pendingCover || p._trendCover) continue;
          const pc = p.pendingCover, mk = legsMark(pc.legs, S, tau, iv);
          // Priced like a give-up (it acts through it): the mark + a tick, never past break-even + allowance.
          const px = roundTick(Math.min(mk + TICK, round2(G.WIDTH - (pc.openCost != null ? pc.openCost : p.limit) + giveCap)));
          if (!(px >= mk)) continue;   // cannot reach the market: it would not fill
          cands.push({ kind: 'cover', pos: p, cost: px * 100 * QTY, pay: (x) => (legsPayoff(pc.legs, x) - px) * 100 * QTY });
        }
        if (!st.pendingOpen) {
          const side = dir > 0 ? 'bull' : 'bear';
          const o = G.buildOpen(side, S, tau, iv);
          if (o && !o.skip && o.legs && o.limit > 0) cands.push({ kind: 'open', side, cost: o.limit * 100 * QTY, pay: (x) => (legsPayoff(o.legs, x) - o.limit) * 100 * QTY });
        }
        const r = TF.pick({ dir, xs, base, spot: S, cands, minRatio: opts.trendFloorMinRatio != null ? opts.trendFloorMinRatio : 1,
          floorMin: governed && Number.isFinite(lossMax) ? -lossMax : null, order: opts.trendFloorOrder || 'coverFirst' });
        if (r.bias) tfBiasedBars++;
        if (r.best) {
          tfCount++;
          if (r.best.kind === 'cover') { r.best.pos._trendCover = true; tfCovers++; } else { tfOpenSide = r.best.side; tfOpens++; }
        }
      }
    }
    // Candle give-up for this bar: a fired side flags its open positions (sticky — the reversal already happened).
    if (guCandle && A['5m']) {
      const f = GC.step(guCandleState, guCandle, A['5m'], bars[i].fifteen ? A['15m'] : null);
      if (f.bull || f.bear) for (const p of st.positions) {
        if (!p.covered && !p.hedge && ((f.bull && p.side === 'bull') || (f.bear && p.side === 'bear')) && !p._guCandle) { p._guCandle = true; guCandleFires++; }
      }
    }
    // Reversal-trigger state for this bar (see the give-up block): did the signal candle break the prior one?
    let guRev = null;
    if (guTrigger !== 'points' && guTrigger !== 'signal' && guTrigger !== 'beWrong') {
      const tf = guTrigger.startsWith('rev15') ? '15m' : '5m';
      const closeOnly = guTrigger.endsWith('c');
      const cur = A[tf];
      let prev = null;
      if (tf === '5m') prev = i > 0 ? bars[i - 1].analysis['5m'] : null;
      else if (bars[i].fifteen) { prev = guPrev15; guPrev15 = cur; }
      if (cur && prev && (tf === '5m' || bars[i].fifteen)) {
        guRev = closeOnly
          ? { downBreak: cur.close < prev.low, upBreak: cur.close > prev.high }
          : { downBreak: cur.low < prev.low, upBreak: cur.high > prev.high };
      }
    }
    for (const pos of st.positions) {                       // (a) resolve resting covers vs THIS 5m bar
      if (!pos.pendingCover) continue;
      // SAME-BAR LOOK-AHEAD (opts.coverNextBar; 2026-10-11). A cover is placed at this bar's CLOSE (S = close), so this
      // bar's high/low happened BEFORE it existed. Live places at the 5m close and works it from then on. On, a cover is
      // first tested against the NEXT bar (opens already work this way: "the order WORKS from the next bar").
      const _newCover = pos.pendingCover.placedMs === nowEpoch;
      if (_newCover && opts.coverNextBar) continue;
      let subExt = null;   // sub-bar model: the extreme reachable AFTER this cover existed (null = whole bar)
      let subRest = null;  // ...and the 1m candles it came from (opts.coverFillCloses tests their closes)
      if (subMode && _newCover) {
        const fa = pos._fillAt;
        if (pos.openEpoch === nowEpoch && fa && fa.mode === '1m') {
          const rest = bars[i].sub1m.slice(fa.k + 1);
          if (!rest.length) continue;
          subRest = rest;
          subExt = pos.side === 'bull' ? Math.max(...rest.map((m) => m.high)) : Math.min(...rest.map((m) => m.low));
        } else if (pos.openEpoch === nowEpoch && fa) {
          const rest = pathPts(bars[i]).slice(fa.k + 1);
          if (!rest.length) continue;
          subExt = pos.side === 'bull' ? Math.max(...rest) : Math.min(...rest);
        } else if (!(pos.pendingCover.src === 'continuous' && pos._openI === prevActedI && !pos._fillAt)) continue;
      }
      // FILL MODEL. A resting cover is a real order at the broker, so it fills if the underlying TRADED
      // THROUGH the level that makes the cover cheap enough — i.e. price it at the bar's most favourable
      // extreme (high for a bull, whose put-spread cover cheapens as price rises; low for a bear). That is
      // the honest model, not an optimistic one; coverFillAtClose (a single point in time) is a strict
      // pessimistic BOUND, not a candidate.
      // coverFillHaircut pulls the extreme back toward the close by N index points, so the market must
      // trade N points BEYOND the fill level — the user's "skew it by a strike" robustness knob.
      const pc = pos.pendingCover;
      const _hc = opts.coverFillHaircut || 0;
      const ext = subExt != null ? (pos.side === 'bull' ? subExt - _hc : subExt + _hc) : (pos.side === 'bull' ? (px.high - _hc) : (px.low + _hc));
      // TOUCH OVERLAY: did the part of the bar this cover can see reach the position's level?
      let touchNow = false;
      if (touchCov && !pos._touched && !pos.hedge) {
        let L = pos.touchLvl != null ? pos.touchLvl : null;
        if (L == null && opts.touchAnyTime) {
          const cand = touchMode === 'ladder' ? (setupPrev && setupPrev.side === pos.side ? setupPrev.level : null) : touchMidPrev;
          if (cand != null && touchSPrev != null && (pos.side === 'bull' ? cand > touchSPrev : cand < touchSPrev)) L = cand;
        }
        if (L != null && (pos.side === 'bull' ? ext >= L : ext <= L)) { pos._touched = true; pos._touchL = L; touchHits++; touchNow = true; }
      }
      // LADDER: the working limit is not fixed. It starts at the trigger's price and walks up toward the
      // market as the order ages and the underlying travels, capped at a bounded loss. Without the ladder
      // this is the original fixed-target comparison (ladderOn:false = the pre-ladder model; the roster runs the ladder).
      // GIVE-UP RULE (opts.coverGiveUp). The user's framing, 2026-09-10: "better to fill at a small
      // locked profit or even a small loss than to let an open position expire worthless."
      //
      // The ladder concedes price on a SCHEDULE. This watches the POSITION and forces the fill when the
      // trade is going against us — which is the case minLock handles worst, because a deteriorating
      // position makes its cover DEARER exactly as our optimistic target becomes least reachable. It is
      // the mechanism that makes an optimistic opening ask survivable: minLock can stay where it is as
      // the price we ASK, because there is now something that stops it becoming a permanent unfilled order.
      //
      // TRIGGER: the underlying has crossed back through the position's own short strike by giveUpPoints
      // — i.e. the position that was winning is now losing. That is a statement about the POSITION, not
      // the clock, so a fast reversal triggers immediately and a quiet drift never does.
      // ACTION: pay the mark (+1 tick), bounded by giveUpMaxLoss x W so it can never become a rout.
      let giveUp = false;
      if (opts.coverGiveUp && pos._guCandle) giveUp = true;
      if (pos._trendCover) giveUp = true;   // trend-side floor chose to cover this one (priced as a give-up)
      if (pos._sigCover) giveUp = true;     // the signal asked to cover this side while its cover was already resting (opts.signalCoverGiveUp)
      if (opts.coverGiveUp && pos.shortStrike != null && guTrigger === 'points' && guPointsOn) {
        const pts = opts.giveUpPoints != null ? opts.giveUpPoints : 10;
        // bull loses as price FALLS below its short strike; bear loses as price RISES above it
        const through = pos.side === 'bull' ? (pos.shortStrike - S) : (S - pos.shortStrike);
        if (through >= pts) giveUp = true;
      }
      // REVERSAL TRIGGER (opts.giveUpTrigger 'rev5' | 'rev5c' | 'rev15' | 'rev15c') — the user's ORIGINAL intent
      // (2026-10-06): give up when the TREND reverses, not when price is N points past the short strike (which,
      // with G placing near the money, fires almost at once). A bull position gives up when a SIGNAL (/NQ)
      // candle breaks below the prior candle's low; a bear when one breaks above the prior high. 'rev5' /
      // 'rev15' = the candle's low/high TRADES through the prior extreme; the 'c' forms need the CLOSE through it.
      // 15m is judged only on bars where a 15m candle closes.
      // SIGNAL TRIGGER (opts.giveUpTrigger 'signal' | 'beWrong') — the STRATEGY'S OWN reversal, the same one that
      // cancels a working open (trader 'cancel-open'): the latest signal wants the OTHER side, or wants THIS side
      // covered. 'beWrong' narrows it to the strict rule — the 15m candle breaking the prior extreme with a
      // reversal candle (v7 'be-wrong' reasons). Judged on the signal of the bar that just closed.
      if (opts.coverGiveUp && (guTrigger === 'signal' || guTrigger === 'beWrong') && guSig) {
        const cs = guSig.coverSide;
        const against = (guSig.openSide && guSig.openSide !== pos.side) || cs === 'both' || cs === pos.side;
        const ok = guTrigger === 'signal' || /^be-wrong/.test(String(guSig.reason || ''));
        if (against && ok) giveUp = true;
      }
      if (opts.coverGiveUp && guTrigger !== 'points' && guTrigger !== 'signal' && guTrigger !== 'beWrong' && guRev) {
        const brk = pos.side === 'bull' ? guRev.downBreak : guRev.upBreak;
        if (brk) giveUp = true;
      }
      // TREND URGENCY (opts.giveUpTrend): a position FIGHTING the trend is not given the patient ladder — it
      // goes to the give-up price (break-even + allowance, at most the mark + a tick) at once. 2026-10-07: two
      // v7-10 bears sat 20-25 min at a ladder $0.30-0.60 under a market trading at break-even while the 15m
      // turned up, then rode to settle at -$1,008.
      if (opts.coverGiveUp && opts.giveUpTrend && trendCtx && TS.against(pos.side, TS.state(trendCtx, opts.giveUpTrend))) {
        if (!giveUp) guTrendFires++;
        giveUp = true;
      }
      // COVER TO OPEN (opts.coverToOpen; set at a signal below): an underwater position chases its cover from here on.
      if (pos._c2o != null) { if (!giveUp) c2oChasing++; giveUp = true; }
      if (touchCov === 'gu' && pos._touched) giveUp = true;   // touch overlay: sticky give-up after the touch
      if (giveUp) pos._gu = true;
      // ⛔ MEASURED AND REJECTED 2026-09-22 — kept only so the measurement is reproducible. Do not enable,
      // and do not re-measure without reading the experiments-log entry first. 922 days, 8 variants, every
      // arm worse: fleet $22.60M -> $19.36M at the LEAST bad arm (-14.3%) and drawdown got WORSE. Cover
      // fill rose hugely (v9-40-unc 46.5% -> 80.4%) and P&L fell anyway. Exactly one cell improved
      // risk-adjusted return anywhere (v9-10 @ 14:30/35%, ret/DD 335 -> 353) and it still cost $277k.
      // The 8-day prod counterfactual that motivated it (+$413,850, positive on all 8) did not survive
      // contact with 765 days — the note below is the original rationale, preserved.
      //
      // DECAY STOP, GATED BY THE CLOCK (opts.decayStop = fraction of cost, opts.decayStopAfter = "HH:MM").
      // The user's framing, 2026-09-22: "effectively a stop loss but gated by time, so we're giving the
      // market a chance to reverse, as our strategies are designed to expect, but trying to salvage
      // capital when the decay would accelerate and likely eat up what is left."
      //
      // WHY IT IS NOT give-up. Give-up triggers on the underlying crossing back through the position's
      // own short strike — a position that WAS winning and turned. This triggers on the position having
      // already decayed to a fraction of what was paid for it, whether it ever won or not, which is the
      // adversely-selected inventory the cover mechanism never reaches: a cover fills when the position
      // moves in our FAVOUR, so what stays uncovered is what went against us.
      //
      // WHY THE CLOCK GATE IS NOT OPTIONAL. Measured as a counterfactual over 8 days of stored chain
      // snapshots, the same fraction with NO gate is -$67,879, and gated it is strongly positive — before
      // roughly 13:00 a 0DTE position still has time to reverse, after it does not. This is the whole
      // premise: buy the reversals time, then stop paying for them.
      //
      // Uncapped, unlike give-up: give-up bounds its price at break-even + giveUpMaxLoss x W because it is
      // exiting a trade that may still be near even. Here the loss is ALREADY in the mark, so a cap would
      // only refuse the fill and leave the position to decay the rest of the way.
      let decayed = false;
      if (opts.decayStop > 0 && pc.openCost > 0 && nowET.slice(-5) >= (opts.decayStopAfter || '14:30')) {
        if (legsMark(pos.legs, S, tau, iv) <= opts.decayStop * pc.openCost) decayed = true;
      }
      let workingTarget = pc.target;
      // PRECEDENCE: give-up SUPERSEDES the ladder. The ladder is a schedule for conceding price while the
      // trade is still fine; once the position has turned, the schedule is the wrong answer and we go to
      // the market. Live (trader.workRestingCovers) does exactly this via an early `continue`, and the
      // first version here had the opposite order — the ladder overwrote the give-up price, which made
      // the two-feature arm byte-identical to ladder-only and hid give-up entirely.
      const patient = asymDef ? withTrend(pos.side) : false;
      if (asymDef) { if (patient) asymPatientBars++; else asymAggBars++; }
      // GIVE-UP RE-STRIKE (opts.giveUpGeometry): the position has turned, so the cover goes back to the tent (or
      // inside the open spread on a wider width) — the cheapest legal cover, not the plateau the resting order
      // was waiting for. A new order: its resting price restarts at the give-up price below.
      if (giveUp && guK != null && kOf(pos, pc.legs) !== guK) {
        pc.legs = legsAtK(pos, guK); pc.k = guK; pc._resting = undefined; pc._working = undefined; guRestrikes++;
      }
      const _kc = (rangeOn || stepOn) && !giveUp ? (pc.k != null ? pc.k : kOf(pos, pc.legs)) : 0;
      if (giveUp) {
        const guFrac = patient && opts.coverPatientGiveUp != null ? opts.coverPatientGiveUp : opts.giveUpMaxLoss;
        const cap = (guFrac != null ? guFrac : 0.15) * G.WIDTH;
        const mk = legsMark(pc.legs, S, tau, iv);
        // never pay more than break-even + the bounded loss, and never chase above the mark
        let lim = round2(G.WIDTH - pc.openCost + cap);
        if (pos._c2o != null) lim = pos._c2o === 'mkt' ? Infinity : round2(lim + pos._c2o);
        workingTarget = roundTick(Math.min(mk + TICK, lim));
        // TAKE-NOW (opts.giveUpTakeNowFrac, backtest-only, 2026-10-20; giveup-regime study): when the cover's mark is
        // within frac x W past break-even, pay the mark (+ a tick) now even above the usual allowance; otherwise the
        // usual resting price stands. Never lowers the price. Unset = inert.
        if (opts.giveUpTakeNowFrac != null && pos._c2o == null) {
          const takeLim = round2(G.WIDTH - pc.openCost + opts.giveUpTakeNowFrac * G.WIDTH);
          if (mk + TICK <= takeLim && mk + TICK > workingTarget) { workingTarget = roundTick(mk + TICK); if (!pos._tn) { pos._tn = true; guTakeNow++; } }
        }
        // STUDY HOOK (opts.giveUpTap, study-giveup-regime.js): the FIRST give-up of each position, with the cover legs it
        // works and the price it would pay. Read-only; unset = inert.
        if (opts.giveUpTap && !pos._guTap) {
          pos._guTap = true;
          const thr = pos.shortStrike == null ? null : (pos.side === 'bull' ? pos.shortStrike - S : S - pos.shortStrike);
          opts.giveUpTap.trigger({ pos, i, S, tau, iv, nowET, legs: pc.legs.slice(), openCost: pc.openCost, mark: mk, lim, cap, workingTarget, width: G.WIDTH,
            through: thr, src: pos._c2o != null ? 'c2o' : (opts.giveUpPoints != null && thr != null && thr >= opts.giveUpPoints ? 'points' : 'other') });
        }
      }
      if (!giveUp && decayed) {
        workingTarget = roundTick(legsMark(pc.legs, S, tau, iv) + TICK);   // go to the market
      }
      if (!giveUp && !decayed && ladderOn && pc.openCost != null) {
        // `mark` MUST be passed: cover-ladder's neverExceedMark defaults to TRUE, so omitting it let the
        // backtest walk the working limit ABOVE the current market. With the fill test being
        // `legsMark(...) <= workingTarget`, a limit above the mark fills instantly AND books at a price
        // the market never asked for — the ladder overpaying on every step. That is very likely what the
        // first ladder sweep measured when it reported all 36 arms losing $461k-$863k. Live passes the
        // mark (trader.workRestingCovers), so omitting it here also broke isomorphism.
        workingTarget = LAD.limitNow({
          spreadWidth: G.WIDTH, openCost: pc.openCost,
          minLock: patient && opts.coverPatientMinLock != null ? opts.coverPatientMinLock * G.WIDTH : (pc.minLock || 0),
          restingMs: pc.placedMs != null ? (nowEpoch - pc.placedMs) : 0,
          // opts.ladderAdverseOnly: only a move against the COVERED position (down for a bull) earns steps.
          underlyingMove: pc.placedUnder != null ? LAD.ladderMove(S - pc.placedUnder, pos.side === 'bull' ? -1 : 1, opts.ladderAdverseOnly) : 0,
          mark: legsMark(pc.legs, S, tau, iv) - _kc * rangePrem,   // tent-equivalent (= the mark when range is off)
          tick: 0.05,
        }, patient && opts.coverPatientLossCap != null ? { ...ladderOpts, lossCapFrac: opts.coverPatientLossCap } : ladderOpts).limit;
        if (_kc) workingTarget = round2(workingTarget + _kc * rangePrem);
      }
      // STALL COVER (opts.stallCoverMin; study 2026-10-07, on EVERY roster variant at 15 min since 2026-10-08 — index.js
      // applyStallCover; live: trader.workRestingCovers deps.stallCoverMin): a position that has NOT moved in our favour
      // by stallCoverPts within stallCoverMin minutes of filling stops waiting for its minLock target — its cover goes
      // to break-even, or to the market + a tick when that is already better. Form the tent early, at almost any
      // profit, to free cap room (the user: a blocked strategy earns nothing). Never lowers the ladder's price.
      // NOT the minLock ramp (dead 2026-09-12: lowered every target by the CLOCK and gave away covers that would
      // have filled higher) — this keys on the position stalling.
      if (!giveUp && opts.stallCoverMin != null && pc.openCost != null && pos.openEpoch != null && pos.openUnder != null) {
        const age = nowEpoch - pos.openEpoch;
        const fav = pos.side === 'bull' ? (S - pos.openUnder) : (pos.openUnder - S);
        if (age >= opts.stallCoverMin * 60000 && fav < (opts.stallCoverPts || 0)) {
          const be = round2(G.WIDTH - pc.openCost);
          const stallPx = roundTick(Math.min(be, legsMark(pc.legs, S, tau, iv) + TICK));
          if (stallPx > workingTarget) { workingTarget = stallPx; if (!pos._stall) { pos._stall = true; stallFires++; } }
        }
      }
      // A WORKING ORDER NEVER WALKS DOWN (opts.coverNeverLower; the live rule since 2026-10-08, trader
      // workRestingCovers). The ladder caps its step at the current mark, so on a fast move in our favour it
      // used to LOWER the working price to the bar-close mark and book the cover there — a price a real resting
      // limit never gets: it fills at its own price on first touch. 10-07 10:15 bull: live covered at 3.75, the
      // backtest booked 1.40. The live-vs-backtest audit put this optimism at ~$2,600 over four days.
      // TOUCH OVERLAY 'be': once touched, the cover works at the mark (+ a tick) — at the level on the touch bar, at the
      // close after — never past break-even (cover total = W): any tent that locks >= 0 is taken. Raises only.
      if (touchCov === 'be' && pos._touched && !giveUp) {
        const _be = round2(G.WIDTH - (pc.openCost != null ? pc.openCost : pos.limit));
        const _tp = roundTick(Math.min(_be, legsMark(pc.legs, touchNow ? pos._touchL : S, tau, iv) + TICK));
        if (_tp > workingTarget) workingTarget = _tp;
      }
      // TRAILING GIVE-UP (opts.giveUpTrail = fraction of W; experiment 2026-11-12, default OFF). Once a give-up has fired
      // on this position, the working cover may come DOWN with a recovering market: to the cover's mark + trail, never
      // below the price the normal path computed this bar (the ladder / minLock price, or the give-up price while
      // give-up is still active), and only from the next bar (coverFillAtResting). A rising mark is handled by the
      // usual give-up raise. The user's "inverse trailing stop": the bounce fills it at the low + at most the trail.
      // Off = coverNeverLower pins the give-up high, which is what live does.
      let _trailed = false;
      if (opts.giveUpTrail > 0 && pos._gu && pc._working != null) {
        const trail = roundTick(legsMark(pc.legs, S, tau, iv) + opts.giveUpTrail * G.WIDTH);
        const next = Math.max(workingTarget, Math.min(pc._working, trail));
        if (next < pc._working - 1e-9) guTrailLowers++;
        workingTarget = next; pc._working = next; _trailed = true;
      }
      if (opts.coverNeverLower && !_trailed) {
        if (pc._working != null && workingTarget < pc._working) workingTarget = pc._working;
        pc._working = workingTarget;
      }
      if (giveUp) giveUps++;
      if (decayed && !giveUp) decayStops++;
      // THE PRICE THAT WAS RESTING DURING THIS BAR (opts.coverFillAtResting; 2026-10-08). A real order fills at the
      // price it was resting at when the market reached it — not at a price decided from this bar's CLOSE. So the
      // fill test and the booked price use the working price carried INTO the bar; the price computed above
      // (ladder, give-up, stall) only rests from the NEXT bar. Since 2026-11-12 optsFor turns coverNeverLower on
      // with it for every roster variant (live parity: a working cover is never lowered), so the price computed above
      // has already been held at its previous high and only RAISES reach this point. (On 10-08 coverNeverLower was
      // switched off for pinning a give-up after a recovery, 40-wide about -\$236/cover; that is exactly what live does.
      // Lowering is a trailing give-up experiment on the roadmap.)
      // RAISES are immediate (live reprices within ~30 s of a give-up/stall/ladder step, well inside a 5m bar);
      // LOWERS take effect from the next bar (a resting order cannot fill retroactively at a lower price).
      // LIVE PARITY on lowers needs coverNeverLower as well (live trader.workRestingCovers never lowers a working cover).
      // optsFor sets both with simFillAtLimit (every roster variant).
      let fillAt = workingTarget;
      if (opts.coverFillAtResting) {
        const resting = pc._resting != null ? pc._resting : pc.target;
        fillAt = Math.max(resting, workingTarget);
        pc._resting = workingTarget;
      }
      // 1m-CLOSE DWELL (opts.coverFillCloses = N; experiment 2026-11-28, default OFF). Live fills a cover only when the
      // REAL mid is a tick through the limit on 2 consecutive ~30 s looks (simCoverFillMinLooks 2, coverFillThroughTicks
      // 1). The extreme test above books a cover the moment the model mark touches the limit at the bar's high/low,
      // even when no 1m close got there (30 of 129 directional covers on 11-13/17). On, the cover fills only if N
      // CONSECUTIVE 1m closes in the part of the bar it can see price it at or through fillAt - thru. A bar without
      // 1m candles keeps the extreme test (only 56 of the 978 combined days have 1m: a close fallback there would be
      // the coverFillAtClose bound, not this rule). coverFillAtClose still wins when set.
      let _fills;
      const _seen1m = coverCloses > 0 && !coverAtClose ? (subRest || (bars[i].sub1m && bars[i].sub1m.length ? bars[i].sub1m : null)) : null;
      if (_seen1m) {
        const closes = _seen1m.map((m) => m.close);
        let run = 0; _fills = false;
        for (const c of closes) {
          run = legsMark(pc.legs, c, tau, iv) <= fillAt - thruCover + 1e-9 ? run + 1 : 0;
          if (run >= Math.min(coverCloses, closes.length)) { _fills = true; break; }
        }
        if (!_fills && legsMark(pc.legs, ext, tau, iv) <= fillAt - thruCover + 1e-9) coverClosesRefused++;
      } else _fills = legsMark(pc.legs, coverAtClose ? S : ext, tau, iv) <= fillAt - thruCover + 1e-9;
      // RANGE RE-STRIKE (opts.coverRange*): no fill this bar, so at the close re-rest the cover on whichever candidate
      // strike is now closest to filling at its own price (the same tent-equivalent ladder price + k x premium).
      if (!_fills && stepOn && !giveUp && !decayed && _kc > stepTo
        && nowEpoch - (pc.kSince != null ? pc.kSince : pc.placedMs) >= opts.coverStepInMin * 60000) {
        // STEP IN: no fill for coverStepInMin at this strike — re-rest one strike closer, at that strike's price.
        const eq = round2(workingTarget - _kc * rangePrem), k2 = _kc - 1, px = round2(eq + k2 * rangePrem);
        pc.legs = legsAtK(pos, k2); pc.k = k2; pc.kSince = nowEpoch; pc.target = px; pc._resting = px; pc._working = undefined; stepIns++;
      } else if (!_fills && rangeOn && !stepOn && !giveUp && !decayed) {
        const eq = round2(workingTarget - _kc * rangePrem);
        const k2 = pickK(pos, eq, S, tau, iv);
        if (k2 !== _kc) {
          const px = round2(eq + k2 * rangePrem);
          pc.legs = legsAtK(pos, k2); pc.k = k2; pc.target = px; pc._resting = px; pc._working = undefined; rangeRestrikes++;
        }
      }
      if (_fills) {
        // GOVERNOR — DEFER A CAP-BREAKING COVER. Booking a cover lifts THAT position's own floor to its
        // locked value, but a naked OPPOSITE-side position is the stack's natural tail hedge: locking it
        // removes the offset and can push the BOOK floor down (the 2026-02-21 mechanism). Since we own the
        // resting order, the fix is simply not to take the fill yet — leave it pending and re-check next
        // bar. This is what makes lossMax an airtight ceiling: opens are gated, offsets only lift, and now
        // no cover can lower the book floor through it either. Covers that IMPROVE the floor always book.
        // Resolve the cover FIRST (pure — nothing recorded yet) so we know the ACTUAL legs/limit this fill
        // would book: ideal tent → credit twin (same strikes) → wing-shift (anchor cover) → skip. The
        // governor then simulates exactly what would be booked (the anchor cover's limit is NOT capped at
        // the tent target, so simulating the ideal tent instead would under-state the floor hit).
        // BOOK AT THE WORKING LIMIT, not the original target. The ladder RAISES the price we are willing
        // to pay, so it must raise what we actually pay — booking at the stale ideal while filling on the
        // raised trigger buys at a price that was never available. That bug turned v6-20 into $14.9M with
        // a worst day of -$710 (eff 21,011), which is what a free-money leak looks like from the outside.
        // AT THE LIMIT (opts.simFillAtLimit): a resting limit fills AT its working price, never better —
        // the bar gapping past it is not price improvement a real order receives (live 2026-10-06).
        const coverPx = (legs) => coverAtLimit ? roundTick(fillAt) : roundTick(Math.min(fillAt, legsMark(legs, S, tau, iv) + TICK));
        let cLegs = pc.legs, cLimit = coverPx(pc.legs), rc = null;
        if (enforceLegs) {
          // anchored at the cover ACTUALLY being booked (its own short strike) — a non-tent cover used to be checked
          // and recorded at the tent's strikes while its own legs were booked (fixed 2026-10-12)
          rc = LL.resolveCover(pos.side, shortOf(pc.legs) != null ? shortOf(pc.legs) : pos.shortStrike, G.WIDTH, ledger, { preferStyle: 'debit', incr: legIncr, maxWingShift: opts.legMaxWing || 8 });
          if (rc.resolution === 'skip') { legCoverSkip++; pos.pendingCover = null; continue; }   // can't lock — stays uncovered
          if (rc.shift) {
            // SLID cover (same width, deeper ITM): P&L uses the ACTUAL legs, but the price rule is
            // UNCHANGED from the unshifted case — min(workingTarget, mark + tick). The old branch priced a
            // shifted cover at its own mark with no target cap, which is what let a resolver-shifted cover
            // book above the lock price and bank a guaranteed loss.
            cLegs = CL.coverLegsFor(pos.side, rc.anchor, G.WIDTH, 'debit');
            cLimit = coverPx(cLegs);
          }
        }
    if (governed) {
          const f0 = openLadderModel ? floorOf(null, true) : floorNow();
          const sv = { covered: pos.covered, coverLegs: pos.coverLegs, coverLimit: pos.coverLimit };
          pos.coverLegs = cLegs; pos.coverLimit = cLimit; pos.covered = true;
          const f1 = floorOf(null, openLadderModel);
          pos.covered = sv.covered; pos.coverLegs = sv.coverLegs; pos.coverLimit = sv.coverLimit;
          if (f1 < f0 && -f1 > lossMax) { coverDeferred++; continue; }   // would un-hedge the book past the ceiling
          { const _ll = lateFloorLimit(etMinute(bars[i].dt)); if (_ll != null && f1 < f0 && f1 < _ll) { lateBlocked++; continue; } }   // late guard: same rule as an open
        }
        if (enforceLegs) {
          if (rc.resolution === 'twin') legCoverTwin++;
          else if (rc.resolution === 'wingShift') legCoverWing++;
          ledger.record(rc.legs);
        }
        pos.coverLegs = cLegs; pos.coverLimit = cLimit; pos.covered = true; pos.pendingCover = null;
        pos.coverEpoch = nowEpoch; pos.coverTime = nowET; markBookDirty();
        note({ action: 'cover-fill', of: posKey(pos), side: pos.side, legs: cLegs, fill: cLimit, openLegs: pos.legs, openCost: pos.limit,
          lockedFloor: Math.round((G.WIDTH - pos.limit - cLimit) * 100 * QTY), source: pc.src || null, giveUp: giveUp || undefined });
        if (pos._touched) touchCoverFills++;
        pos.coverStyle = rc ? rc.style : 'debit';
        if (_newCover) coverSameBar++;
        if (rc && rc.wing !== G.WIDTH) continue;   // anchor cover: legacy skips the capital accounting below
        if (trackCap) {
          const cd = pos.coverLimit * 100 * QTY;
          depD += cd; peakD = Math.max(peakD, depD);
          // Credit when the trigger says capital needs reclaiming, else the depth rule. The structural
          // collapse works at ANY depth — coverLegsFor anchors the cover at the position's own short
          // strike, so the credit twin always lands on it and the pair becomes a butterfly. creditFrac
          // was only ever choosing when the credit is LARGE, not when the collapse is available.
          const itm = capTrigger ? (depR >= capTrigger)
            : legsMark(pos.legs, S, tau, iv) >= creditFrac * G.WIDTH;   // ITM enough → credit cover reclaims cash
          if (itm) { const back = (G.WIDTH - pos.coverLimit) * 100 * QTY; depC -= back; depA -= back; nCredit++; }
          else { depC += cd; depA += cd; nDebitCov++; }
          peakC = Math.max(peakC, depC); peakA = Math.max(peakA, depA);
          // depR: same policy priced from the REAL legs (credit cover on ITM else the debit cover).
          const covLegsR = itm ? CL.coverLegsFor(pos.side, pos.shortStrike, G.WIDTH, 'credit') : pos.coverLegs;
          depR += CL.entryMark(covLegsR, capMark) * 100 * QTY; peakR = Math.max(peakR, depR);
        }
      }
    }
    // (a2) COVER ROLL (opts.coverRollMaxDebit, 2026-10-12, user): a covered position whose market has carried past
    // the next strike rolls its cover one strike wider (toward the profit side) — sell the cover, buy the next one
    // out, one net order at the bar close (mid + a tick) — when that costs <= coverRollMaxDebit x W. The pair's floor
    // stays W - open - cover - roll (it drops by exactly the roll's cost); the plateau widens by a strike. Never
    // rolls a cover booked this bar; up to coverRollMaxK strikes beyond the tent.
    if (rollOn) {
      const maxK = opts.coverRollMaxK != null ? opts.coverRollMaxK : 1;
      const maxDebit = opts.coverRollMaxDebit * G.WIDTH;
      for (const pos of st.positions) {
        if (!pos.covered || pos.hedge || !pos.coverLegs || pos.coverEpoch === nowEpoch || pos.shortStrike == null) continue;
        const k = kOf(pos, pos.coverLegs);
        if (k >= maxK) continue;
        const newLegs = legsAtK(pos, k + 1), newShort = shortOf(newLegs);
        if (pos.side === 'bull' ? S < newShort : S > newShort) continue;
        const cost = roundTick(legsMark(newLegs, S, tau, iv) - legsMark(pos.coverLegs, S, tau, iv) + TICK);
        if (cost > maxDebit + 1e-9) continue;
        // the new cover is sent in whichever style the ledger allows (the old cover is closed whole, so no leg flips)
        let rl = null, rs = null;
        if (enforceLegs) {
          const st0 = pos.coverStyle || 'debit';
          for (const style of [st0, st0 === 'credit' ? 'debit' : 'credit']) {
            const L = CL.coverLegsFor(pos.side, newShort, G.WIDTH, style);
            if (!ledger.conflicts(L)) { rl = L; rs = style; break; }
          }
          if (!rl) continue;
        }
        if (governed && cost > 0) {
          const f0 = floorNow();
          const sv = { legs: pos.coverLegs, lim: pos.coverLimit };
          pos.coverLegs = newLegs; pos.coverLimit = round2(sv.lim + cost);
          const f1 = floorOf(null, openLadderModel);
          pos.coverLegs = sv.legs; pos.coverLimit = sv.lim;
          if (f1 < f0 && -f1 > lossMax) continue;
        }
        if (rl) { ledger.record(rl); pos.coverStyle = rs; }
        pos.coverLegs = newLegs; pos.coverLimit = round2(pos.coverLimit + cost); markBookDirty();
        rolls++; rollSpent += cost;
      }
    }
    if (trackCap) peakUncov = Math.max(peakUncov, uncoveredRisk());   // margin view: at-risk uncovered $ right now
    // (b1) GOVERNOR — WORKING TARGET. Every bar (not just when an open is pending): if the book floor has
    // fallen through lossTarget, actively work it back — lock deep-ITM winners first (a no-op under the roster's
    // lockCoverMode 'rest' + continuous covering; see lockDeepWinners), then buy a low-cost offset. This is the "try
    // to keep risk under the target" half; the hard lossMax gate below is the "never let an open push it past" half.
    if (governed) {
      const f0 = floorNow();
      if (-f0 > lossTarget) { floorBreaches++; reduceRisk(S, tau, iv); }
      // sample AFTER the ladder: worstFloor is the exposure we actually HELD, which is what lossMax bounds.
      const f1 = floorNow();
      if (f1 < worstFloor) worstFloor = f1;
      if (-f0 > worstFloorPre) worstFloorPre = -f0;   // pre-reduction exposure (what the ladder had to fix)
    }
    // (b1b) FLOOR RAISE (opts.floorRaise, default off) — the user's standing policy (2026-10-05): ALWAYS raise
    // the floor when it is cheap to, whether the floor is negative or already positive — "we'll always trade
    // a little profit potential for less risk or more locked-in profit". The existing hedges each fire only
    // in one narrow state (offsets: floor through lossTarget; wings: from a curve knee, 10% of peak; flies:
    // off for most variants). This one pass searches EVERYTHING near the money — single longs, verticals and
    // flies on either side, out to floorRaiseSigmas x the expected remaining move — and buys the best
    // floor-lift per dollar while it clears floorRaiseMinRatio and the day's budget (floorRaiseBudgetFrac x the
    // current peak). Lift is measured on the BAND floor (min P&L within that same range), the part of the
    // curve the market can plausibly reach; settlement payoffs are exact (piecewise-linear at strikes).
    // 2026-10-05 v7-10: a 31060/31080/31100 put fly at ~\$2.93 mid would have lifted the 31070-31090 valley
    // by ~\$1,700 at a 31076 settle.
    // NEVER FIGHT THE TREND for floor raises (opts.floorRaiseTrend): in a bull trend no hedge may lower the
    // floor right of spot, in a bear trend left of it. PERMISSION to hedge against the trend
    // (opts.floorRaiseTrendPermit 'beWrong'): the last closed bar's signal was a be-wrong reversal. A trend
    // that is no longer aligned (state 0) carries no bias at all.
    const frSideGuard = (spotNow) => {
      if (!opts.floorRaiseTrend || !trendCtx) return null;
      const dir = TS.state(trendCtx, opts.floorRaiseTrend);
      if (!dir) return null;
      if (opts.floorRaiseTrendPermit === 'beWrong' && guSig && /^be-wrong/.test(String(guSig.reason || ''))) return null;
      return { dir, spot: spotNow, blocked: frTrendBlocked };
    };
    // TREND-SIDED RAISE RATIO (opts.floorRaiseRatioTrend; mirrors trader.raiseTrendRatio): with-trend valleys need
    // floorRaiseMinRatioWith -> ...FarWith, against-trend ...Against -> ...FarAgainst. Be-wrong / no trend = plain.
    const frTrendRatio = () => {
      if (!opts.floorRaiseRatioTrend || !trendCtx) return null;
      const dir = TS.state(trendCtx, opts.floorRaiseRatioTrend);
      if (!dir) return null;
      if (guSig && /^be-wrong/.test(String(guSig.reason || ''))) return null;
      return { dir, withMin: opts.floorRaiseMinRatioWith, withFar: opts.floorRaiseMinRatioFarWith,
        againstMin: opts.floorRaiseMinRatioAgainst, againstFar: opts.floorRaiseMinRatioFarAgainst };
    };
    // (b2) WING CONVERSION — bank peak as floor. Runs regardless of whether the floor is healthy (that is
    // the whole point); gated by time-of-day, a re-plan interval, a per-day count and a budget expressed as
    // a fraction of the CURRENT peak, so it can never spend real money chasing a small tent.
    // viaRaise: the floor-raise fold's `raise-wing` stage (floorRaiseWings) — same planner, mid pricing, run on a
    // floor-raise pass that found nothing. Returns how many wings were booked.
    const runWings = (viaRaise) => {
      if (!(wingCount < wingMaxPerDay && etMinute(bars[i].dt) >= wingAfterMin && st.positions.length)) return 0;
      wingLastBar = i;
      let placed = 0;
      // `iv` is a per-leg FUNCTION when ivSkew is on, so `S * iv` is NaN and the band silently fails the
      // `> 0` test — which is why wing conversion never fired once the skew became the default. The band is
      // an expected-move width, so it wants the ATM scalar vol, not the smile.
      const ivAtm = typeof iv === 'function' ? iv('C', S) : iv;
      const band = Math.round(S * ivAtm * Math.sqrt(tau) * wingBandSig);
      if (band > 0) {
        // marketable proxy: buy the long leg above mid, sell the short below (live swaps in real quotes)
        // viaRaise: priced like every raise — the mid plus one tick per leg toward the market.
        const legSlip = viaRaise ? TICK : wingSlip;
        const price = (type, strike, legSide) => bs.bsPrice(type, S, strike, tau, ivFor(type, strike)) + (legSide === 'long' ? legSlip : -legSlip);
        const bookView = st.positions.map(p => ({ filled: true, legs: p.legs, limit: p.limit, quantity: QTY, covered: p.covered, coverLegs: p.coverLegs, coverLimit: p.coverLimit }));
        // Budget is a fraction of the CURRENT peak — there has to be a peak worth converting before we
        // spend anything, and a small tent can never justify real premium.
        const shape = WG.curveShape(bookView, { step: legIncr });
        const peakNow = shape ? shape.peak.pnl : 0;
        const budget = Math.min(opts.wingBudget != null ? opts.wingBudget : Infinity, wingBudgetFrac * peakNow);
        const plan = peakNow > 0 && budget > 0 ? WG.planWings(bookView, {
          spot: S, band, incr: legIncr, price, qty: QTY, step: legIncr, budget,
          maxWings: Math.min(3, wingMaxPerDay - wingCount), minRatio: wingMinRatio,
          // Shape of the candidate set + how much the uncapped tail is worth. Defaults reproduce the
          // capped-at-the-anchor, spreads-only behaviour exactly.
          outSteps: opts.wingOutSteps, naked: opts.wingNaked,
          upsideLambda: opts.wingUpsideLambda, tailSigmas: opts.wingTailSigmas,
        }) : null;
        if (plan && plan.wings.length) {
          for (const w of plan.wings) {
            st.positions.push({ side: 'wing', shortStrike: null, legs: w.legs, limit: w.cost, covered: false, pendingCover: null, coverLegs: null, coverLimit: null, hedge: true, wing: true, openEpoch: nowEpoch, openTime: nowET });
            note({ action: 'hedge', kind: 'wing', legs: w.legs, limit: w.cost });
            wingSpent += w.cost * 100 * QTY; wingCount++; if (viaRaise) frWingCount++; placed++;
          }
          markBookDirty();
        }
      }
      return placed;
    };
    // STALENESS RECHECK (live raiseFloor recheck mode): score ONLY the working raise, at its current model price, against
    // the current book with the planner's own gates. False = the book no longer wants it.
    const frStillWanted = (w) => {
      if (opts.floorRaiseRecheck !== true) return true;   // live cfg.floorRaiseRecheck (off by default, user 2026-11-29)
      const ivAtmF = typeof iv === 'function' ? iv('C', S) : iv;
      const bw = S * ivAtmF * Math.sqrt(tau) * frSigmas;
      if (!(bw > 0)) return true;
      const bookStrikes = [];
      for (const p of st.positions) { for (const l of p.legs) bookStrikes.push(l.strike); if (p.covered && p.coverLegs) for (const l of p.coverLegs) bookStrikes.push(l.strike); }
      const { xs, lo: bandLo, hi: bandHi } = FR.samplePoints(S, bw, legIncr, bookStrikes);
      // the OTHER working raises count as bought (the planner placed the second on a curve that included the first)
      const others = frWorking.filter((o) => o !== w);
      const base = xs.map((x) => bookAt(x, null) + others.reduce((t, o) => t + FR.payoff(o.h.legs, x, QTY) - o.h.debit * 100 * QTY, 0));
      const ivForF = volFn(iv);
      const pl = w.h.ironOffset != null ? w.h.ledgerLegs : w.h.legs, off = w.h.ironOffset || 0;
      const price = () => { let m = off; for (const l of pl) m += (l.side === 'long' ? 1 : -1) * bs.bsPrice(l.type, S, l.strike, tau, ivForF(l.type, l.strike));
        return m > 0 ? { debit: roundTick(m + frSlipTicks * TICK) } : null; };
      if (!price()) return true;
      const peakB = Math.max(...base.filter((v, j) => xs[j] >= bandLo && xs[j] <= bandHi));
      const budget = Number.isFinite(frBudgetFrac) ? frBudgetFrac * peakB - frSpent : Infinity;
      if (!(budget > 0)) return false;
      const gNow = floorOf(null);
      const capR = FR.capAwareRatio({ minRatio: frMinRatio, floorMin: governed && Number.isFinite(lossMax) ? -lossMax : null, gNow,
        lossMax: governed && Number.isFinite(lossMax) ? lossMax : null, width: G.WIDTH,
        nearCapFrac: opts.floorRaiseNearCapFrac, nearCapRatio: opts.floorRaiseNearCapRatio });
      const hr = opts.floorRaiseBookRange === true ? { ...FR.realStrikeRange(st.positions), bandLo, bandHi } : null;
      // KEEP-BAR (live raiseFloor recheck): ratio >= 1, no distance / trend scaling; risk gates in full.
      const { best, blockedLocked: _bl, blockedFloor: _bf, blockedNoLift: _bn } = FR.pickBestMulti({ xs, base, cands: [{ kind: w.h.kind, legs: w.h.legs }], price, qty: QTY, minRatio: Math.min(1, capR.minRatio), budget, gNow, objective: frObjective, spot: S, bandLo, bandHi,
        minRatioFar: null, farSigmas: frFarSigmas, sigmaPts: bw / frSigmas, liftMetric: opts.floorRaiseLiftMetric,
        floorMin: (() => { const _ll = lateFloorLimit(etMinute(bars[i].dt)); return _ll == null ? capR.floorMin : capR.floorMin == null ? _ll : Math.max(capR.floorMin, _ll); })(), globalRatio: capR.globalRatio,
        lockedMustLift: opts.floorRaiseLockedLift === true, sideGuard: frSideGuard(S), trendRatio: null,
        globalFloorWith: (legs, debit) => floorOf({ legs, limit: debit, covered: false, coverLegs: null, coverLimit: null, hedge: true }),
        skip: hr ? ((legs) => !FR.inHedgeRange(legs, hr)) : null });
      if (!best) { const k = _bl ? 'locked' : _bf ? 'floor' : _bn ? 'nolift' : 'ratio/valley'; frStaleWhy[k] = (frStaleWhy[k] || 0) + 1; }
      return !!best;
    };
    if (frWorking.length) {
      const ivForW = volFn(iv);
      const markAt = (legs, u) => { let m = 0; for (const l of legs) m += (l.side === 'long' ? 1 : -1) * bs.bsPrice(l.type, u, l.strike, tau, ivForW(l.type, l.strike)); return m; };
      const keep = [];
      for (const w of frWorking) {
        if (i <= w.bar) { keep.push(w); continue; }
        // re-judged only when the book changed since placement / the last check (live recheckWorkingRaises)
        const _sig = `${st.positions.length}:${st.positions.filter((p) => p.covered).length}`;
        if (w.bookSig != null && w.bookSig !== _sig) { w.bookSig = _sig; if (!frStillWanted(w)) { frExpired++; frStale++; continue; } }
        else if (w.bookSig == null) w.bookSig = _sig;
        // An iron-twin raise rests on its iron legs: its mark is the iron's net + the constant offset.
        const wl = w.h.ironOffset != null ? w.h.ledgerLegs : w.h.legs, wo = w.h.ironOffset || 0;
        const best = Math.min(markAt(wl, px.low), markAt(wl, S), markAt(wl, px.high)) + wo;
        const gOk = !(governed && Number.isFinite(lossMax)) || (() => {
          const g = floorOf({ legs: w.h.legs, limit: w.h.debit, covered: false, coverLegs: null, coverLimit: null, hedge: true });
          return !(g < -lossMax && g < floorOf(null));
        })();
        if (best <= w.h.debit + 1e-9 && gOk && !(enforceLegs && ledger.conflicts(w.h.ledgerLegs || w.h.legs))) {
          st.positions.push({ side: 'hedge', shortStrike: null, legs: w.h.legs, limit: w.h.debit, covered: false,
            pendingCover: null, coverLegs: null, coverLimit: null, hedge: true, floorRaise: true });
          note({ action: 'hedge', kind: 'floor-raise', legs: w.h.legs, limit: w.h.debit, rested: true });
          if (enforceLegs) ledger.record(w.h.ledgerLegs || w.h.legs);
          frSpent += w.h.cost; frCount++; frLift += w.lift || 0; markBookDirty();
        } else if (i - w.bar >= frWorkBars) frExpired++;
        else keep.push(w);
      }
      frWorking = keep;
    }
    if (floorRaiseOn && !frWorking.length && etMinute(bars[i].dt) >= frAfterMin && i - frLastBar >= frEvery && st.positions.length && frCount < frMaxPerDay) {
      frLastBar = i;
      let frThisPass = 0;   // structures placed/booked by this pass (the raise-wing stage runs only on an empty one)
      const ivAtmF = typeof iv === 'function' ? iv('C', S) : iv;
      const bw = S * ivAtmF * Math.sqrt(tau) * frSigmas;
      if (bw > 0) {
        // Planning is SHARED with the live trader (floor-raise.js); only the pricing is the backtest's own.
        const bookStrikes = [];
        for (const p of st.positions) { for (const l of p.legs) bookStrikes.push(l.strike); if (p.covered && p.coverLegs) for (const l of p.coverLegs) bookStrikes.push(l.strike); }
        const { xs, lo: bandLo, hi: bandHi } = FR.samplePoints(S, bw, legIncr, bookStrikes);
        const base = xs.map((x) => bookAt(x, null));
        const ivForF = volFn(iv);
        // The menu is re-asked each step: valley-sized condors/flies follow the curve as hedges are added.
        const candsNow = () => FR.candidatesFor(bandLo, bandHi, legIncr, xs, base);
        // PUT/CALL MIX (opts.floorRaiseIronMix, live parity 2026-10-13): a fly/condor whose own legs the ledger refuses
        // is taken as its iron twin when that is legal — priced off the iron legs + the constant offset, booked at the
        // canonical legs (same payoff), and the IRON legs recorded in the ledger.
        const frKey = (legs) => legs.map((l) => `${l.side[0]}${l.type}${l.strike}`).join(' ');
        const ironAlt = new Map();
        const price = (legs) => {
          const alt = ironAlt.get(frKey(legs));
          let m = alt ? alt.offset : 0;
          for (const l of alt ? alt.legs : legs) m += (l.side === 'long' ? 1 : -1) * bs.bsPrice(l.type, S, l.strike, tau, ivForF(l.type, l.strike));
          return m > 0 ? { debit: roundTick(m + frSlipTicks * TICK) } : null;
        };
        const ledgerLegsOf = (legs) => { const alt = ironAlt.get(frKey(legs)); return alt ? alt.legs : legs; };
        for (let n = 0; n < 2 && frCount < frMaxPerDay; n++) {
          const peakB = Math.max(...base.filter((v, j) => xs[j] >= bandLo && xs[j] <= bandHi));
          // Budget: a fraction of the current peak, or none at all (floorRaiseBudgetFrac null/Infinity =
          // "any amount with the required return" — the user's stated policy).
          const budget = Number.isFinite(frBudgetFrac) ? frBudgetFrac * peakB - frSpent : Infinity;
          if (!(budget > 0)) break;
          const gNow = floorOf(null);
          const capR = FR.capAwareRatio({ minRatio: frMinRatio, floorMin: governed && Number.isFinite(lossMax) ? -lossMax : null, gNow,
            lossMax: governed && Number.isFinite(lossMax) ? lossMax : null, width: G.WIDTH,
            nearCapFrac: opts.floorRaiseNearCapFrac, nearCapRatio: opts.floorRaiseNearCapRatio });
          if (capR.nearCap) frNearCapPasses++;
          const { best, companion, blockedLocked } = FR.pickBestMulti({ xs, base, cands: candsNow(), price, qty: QTY, minRatio: capR.minRatio, budget, gNow, objective: frObjective, spot: S, bandLo, bandHi,
            minRatioFar: frMinRatioFar, farSigmas: frFarSigmas, sigmaPts: bw / frSigmas, liftMetric: opts.floorRaiseLiftMetric, floorMin: (() => { const _ll = lateFloorLimit(etMinute(bars[i].dt)); return _ll == null ? capR.floorMin : capR.floorMin == null ? _ll : Math.max(capR.floorMin, _ll); })(), globalRatio: capR.globalRatio,
            lockedMustLift: opts.floorRaiseLockedLift === true,
            sideGuard: frSideGuard(S),
            trendRatio: capR.nearCap ? null : frTrendRatio(),
            globalFloorWith: (legs, debit) => floorOf({ legs, limit: debit, covered: false, coverLegs: null, coverLimit: null, hedge: true }),
            skip: (() => {
              const hr = opts.floorRaiseBookRange === true ? { ...FR.realStrikeRange(st.positions), bandLo, bandHi } : null;
              if (!hr && !enforceLegs) return null;
              return (legs) => {
                if (hr && !FR.inHedgeRange(legs, hr)) return true;
                if (!enforceLegs || !ledger.conflicts(legs)) { ironAlt.delete(frKey(legs)); return false; }
                const alt = opts.floorRaiseIronMix === true ? FR.ironTwin(legs) : null;
                if (alt && !ledger.conflicts(alt.legs)) { ironAlt.set(frKey(legs), alt); return false; }
                return true;
              };
            })() });
          frBlockedLocked += blockedLocked;
          if (!best) break;
          if (frResting) {
            for (const h of companion ? [best, companion] : [best]) { frWorking.push({ h: { ...h, ledgerLegs: ledgerLegsOf(h.legs), ironOffset: (ironAlt.get(frKey(h.legs)) || {}).offset }, bar: i, lift: h === best ? best.lift : 0,
              bookSig: `${st.positions.length}:${st.positions.filter((p) => p.covered).length}` }); frPlaced++; frThisPass++; }
            break;   // the plan assumed these fill; re-plan only once they resolve
          }
          for (const h of companion ? [best, companion] : [best]) {
            st.positions.push({ side: 'hedge', shortStrike: null, legs: h.legs, limit: h.debit, covered: false,
              pendingCover: null, coverLegs: null, coverLimit: null, hedge: true, floorRaise: true });
            note({ action: 'hedge', kind: 'floor-raise', legs: h.legs, limit: h.debit });
            if (enforceLegs) ledger.record(ledgerLegsOf(h.legs));
            frSpent += h.cost; frCount++; frThisPass++;
            for (let j = 0; j < xs.length; j++) base[j] += FR.payoff(h.legs, xs[j], QTY) - h.cost;
          }
          markBookDirty();
          frLift += best.lift;
        }
      }
      // RAISE-WING STAGE (floorRaiseWings): nothing on the floor menu cleared its ratio, so try banking the peak.
      if (frWings && !frThisPass) runWings(true);
    }
    if (wingOn && i - wingLastBar >= wingEvery) runWings(false);
    // FLY / CONDOR VALLEY REPAIR (opts.flyConvert, default OFF).
    //
    // The complement to wingConvert, not a replacement. Wings and offsets only BUY, so they need cheap
    // OTM premium and have little potential until late; a fly SELLS THE BODY to fund its wings, so its
    // net cost stays small when premium is rich. Validated against 231 real chain snapshots: a 30-wide
    // fly is $175 (17:1) at 09:30 rising to $720 (4.2:1) at 15:00 — an early/mid-day tool by its own
    // economics, and the mirror image of when wings work.
    //
    // It also targets the biggest measured leak. Blocking late opens (time cutoff OR positive-floor gate)
    // lost total AND ret/DD in all 42 arms, so the late opens that erode the floor are net-positive and
    // "stop trading" is the wrong answer. Repairing the curve while continuing to trade is what is left.
    if (opts.flyConvert && st.positions.length >= 2) {
      const afterMin = opts.flyAfterMin != null ? opts.flyAfterMin : 0;
      const beforeMin = opts.flyBeforeMin != null ? opts.flyBeforeMin : 15 * 60;   // cost/ratio collapses late
      const nowMin = etMinute(bars[i].dt);
      if (nowMin >= afterMin && nowMin < beforeMin && flyCount < (opts.flyMaxPerDay != null ? opts.flyMaxPerDay : 4)) {
        const ivAtm0 = typeof iv === 'function' ? iv('C', S) : iv;
        const fband = Math.round(S * ivAtm0 * Math.sqrt(tau) * (opts.flyBandSig != null ? opts.flyBandSig : 1.5));
        if (fband > 0) {
          const fslip = opts.flySlip != null ? opts.flySlip : 0.05;
          const fprice = (type, strike, legSide) => bs.bsPrice(type, S, strike, tau, ivFor(type, strike)) + (legSide === 'long' ? fslip : -fslip);
          const fBook = st.positions.map(p => ({ filled: true, legs: p.legs, limit: p.limit, quantity: QTY, covered: p.covered, coverLegs: p.coverLegs, coverLimit: p.coverLimit }));
          const fplan = FY.planFlies(fBook, {
            spot: S, band: fband, incr: legIncr, price: fprice, qty: QTY, step: legIncr,
            budget: opts.flyBudget != null ? opts.flyBudget : 1500,
            maxFlies: Math.min(2, (opts.flyMaxPerDay != null ? opts.flyMaxPerDay : 4) - flyCount),
            minRatio: opts.flyMinRatio != null ? opts.flyMinRatio : 3,
            widths: opts.flyWidths || [2 * legIncr, 3 * legIncr, 4 * legIncr],
            condors: opts.flyCondors !== false,
          });
          if (fplan && fplan.flies.length) {
            for (const f of fplan.flies) {
              st.positions.push({ side: 'fly', shortStrike: null, legs: f.legs, limit: f.cost, covered: false,
                pendingCover: null, coverLegs: null, coverLimit: null, hedge: true, fly: true,
                openEpoch: nowEpoch, openTime: nowET });
              note({ action: 'hedge', kind: 'fly', legs: f.legs, limit: f.cost });
              flySpent += f.cost * 100 * QTY; flyCount++;
            }
            markBookDirty();
          }
        }
      }
    }

    // per-side held state (uncovered positions on each side) + legacy single heldDir for v4-v6.
    const heldBull = st.positions.some(p => p.side === 'bull' && !p.covered);
    const heldBear = st.positions.some(p => p.side === 'bear' && !p.covered);
    // A STANCE NEEDS SOMETHING BEHIND IT (2026-11-29; live trader.js has the same rule): st.dir is set when a laddered
    // open is PLACED, so one that expired or was cancelled unfilled left a stance with nothing held.
    if (st.dir && st.dir !== 'none' && !st.positions.some((p) => p.side === st.dir) && !(st.pendingOpen && st.pendingOpen.side === st.dir)) st.dir = 'none';
    // STATE RULE (opts.stateRule; v30-v32): the signal's day context — the caller's daily stats (opts.stateDaily: the 20
    // sessions before this day) + today's completed regular 5m candles of the signal series + this mark. The same
    // object the live trader passes (index.stateContext); without stateDaily the signal reports no context and opens nothing.
    // The daily stats go through dailyAtMark with the gap between the two series at this close (signal - pricing, only
    // when the bar carries a pricing series): on the day the future rolls to the next contract the window is moved by
    // the roll gap, as live (index.stateContext).
    const stateCtx = opts.stateRule ? (opts.stateDaily ? { daily: SRM.dailyAtMark(opts.stateDaily, bars[i].px && bars[i].px.close > 0 ? bars[i].analysis['5m'].close - bars[i].px.close : null),
      bars: SRM.barsFromDayBars(bars, i), markMin: etMinute(bars[i].dt) } : { error: 'no daily history supplied (opts.stateDaily)' }) : undefined;
    // AGG ROWS (opts.aggRule; v40-v42): the 1m Aggregated-Analysis table as seen at this close. The caller supplies the
    // day's table (opts.aggDay = { b, c, s, e }: agg-rows.build() over regular-session 1m candles c, today's rows s..e);
    // the row read here is the last 1m candle closed by this mark. The same object the live trader passes
    // (index.aggContext). Without aggDay the signal reports no context and does nothing.
    let aggCtx;
    if (opts.aggRule) {
      const ad = opts.aggDay, M = etMinute(bars[i].dt);
      if (!ad) aggCtx = { error: 'no 1m table supplied (opts.aggDay)' };
      else { let T = Math.min(ad.e, ad.s + (M - 1 - 570)); while (T >= ad.s && ad.c[T].m > M - 1) T--;
        aggCtx = T >= ad.s && M - 1 >= 570 ? { b: ad.b, c: ad.c, T, s: ad.s } : { error: 'no regular-session 1m rows yet today' }; }
    }
    const coveredBull = st.positions.some(p => p.side === 'bull' && p.covered), coveredBear = st.positions.some(p => p.side === 'bear' && p.covered);
    let sig = signalFn(A, i > 0 ? bars[i - 1].analysis : null, { heldDir: st.dir, heldBull, heldBear, coveredBull, coveredBear, isFifteen: bars[i].fifteen, directionality: directionalityAt(i),
      ...(stateCtx !== undefined ? { state: stateCtx } : {}), ...(aggCtx !== undefined ? { agg: aggCtx } : {}) });
    if (DLOG) note({ action: 'signal', openSide: sig.openSide || null, coverSide: sig.coverSide || (sig.cover ? 'both' : null), reason: sig.reason || null,
      anchor: sig.anchor != null ? sig.anchor : undefined, signalClose: c5.close, heldBull, heldBear,
      // the same trace the live trader records on the candle (signal-trace.js), when the caller passes the tracer
      trace: typeof opts.traceFn === 'function' ? opts.traceFn(A, i > 0 ? bars[i - 1].analysis : null, { heldDir: st.dir, heldBull, heldBear, coveredBull, coveredBear, isFifteen: bars[i].fifteen,
        directionality: directionalityAt(i), ...(stateCtx !== undefined ? { state: stateCtx } : {}), ...(aggCtx !== undefined ? { agg: aggCtx } : {}) }) : undefined });
    // ANCHORED OPEN (opts.openAnchor; v40-v42): the signal's anchor is a price on the SIGNAL series; moved onto the
    // pricing series by the basis at this close, and the strikes are centred there (live: trader.buildOpenAnchored).
    const anchorPx = opts.openAnchor && sig && sig.anchor != null && Number.isFinite(+sig.anchor) ? +sig.anchor - (c5.close - S) : null;
    const openAt = (side, shift) => (anchorPx != null ? G.buildOpen(side, S, tau, iv, anchorPx + shift * legIncr) : G.buildOpen(side, S + shift * legIncr, tau, iv));
    // OPEN TREND BLOCK (opts.openTrendBlock = a trend-state definition; control arm 2026-10-07, live-ported 2026-10-19 for
    // the simulate-only v9ob family, trader.js deps.openTrendBlock): an open
    // AGAINST the trend is dropped (its cover side still acts). The attribution study says counter-trend opens
    // make money on average; this arm measures what strictly refusing them costs or saves at book level.
    if (opts.openTrendBlock && sig && sig.openSide && trendCtx && TS.against(sig.openSide, TS.state(trendCtx, opts.openTrendBlock))) {
      sig = { ...sig, openSide: null, reason: `${sig.reason} [trend-blocked]` }; openTrendBlocked++;
    }
    guSig = sig;
    if (natural) sig = naturalStep(sig, A, S, tau, iv, c5, nowEpoch, S * ivBaseT * Math.sqrt(tau));
    // Trend-side floor chose an OPEN: it takes the bar's open slot when the signal has none, through every gate.
    if (tfOpenSide && !sig.openSide) sig = { ...sig, openSide: tfOpenSide, reason: `${sig.reason || ''} [trend-floor]` };
    // (c) COVER — sig.coverSide ('bull'|'bear'|'both') covers just that side (v7 per-side); legacy
    //     sig.cover (bool) covers all. Place resting covers on the targeted uncovered positions.
    const coverSet = sig.coverSide ? (sig.coverSide === 'both' ? ['bull', 'bear'] : [sig.coverSide]) : (sig.cover ? ['bull', 'bear'] : []);
    // SIGNAL COVER -> GIVE-UP (opts.signalCoverGiveUp, 2026-10-12, backtest-only until adopted). Under continuous
    // covering every filled position already has a resting cover, so the signal's cover below skips it and the
    // reversal changes nothing. With this on, a signal that covers a side escalates that side's RESTING covers to
    // the give-up price (break-even + allowance, at most the mark + a tick) from the next look — the user's
    // 2026-10-12 11:45 play: take the reversal and get the wrong-way position off, not leave it working at minLock.
    // signalCoverGiveUp true = every signal cover escalates; 'beWrong' = only a be-wrong reversal's (beWrongCover).
    if (opts.signalCoverGiveUp && opts.coverGiveUp && coverSet.length
      && (opts.signalCoverGiveUp !== 'beWrong' || /^be-wrong/.test(String(sig.reason || '')))) {
      for (const p of st.positions) if (!p.covered && p.pendingCover && coverSet.includes(p.side) && !p._sigCover) { p._sigCover = true; sigCoverGiveUps++; }
    }
    if (coverSet.length) {
      const toCover = noPpc ? [] : st.positions.filter(p => !p.covered && !p.pendingCover && coverSet.includes(p.side));
      let plans = null;
      if (coverSel) {   // v1/v2/v3: reuse the server cover selectors with a BS getLeg (single source of truth)
        const getLeg = (type, k) => ({ mid: bs.bsPrice(type, S, k, tau, ivFor(type, k)), symbol: `x${type}${k}`, bid: 0, ask: 0 });
        // coverGeometry has to reach the selector too, not just the fallback legs below: with a
        // coverSelector configured the plan's legs WIN, so leaving it out of cfgLike made the geometry
        // fix a no-op for exactly the v0/v1/v2 variants it was written for.
        const cfgLike = { spreadWidth: G.WIDTH, strikeIncrement: INCR, tickIncrement: TICK, quantity: QTY, coverSelector: coverSel, coverKCap: 5,
          ...(opts.coverGeometryOnReversal && opts.coverGeometry ? { coverGeometry: opts.coverGeometry } : {}) };
        const withId = toCover.map((p, k) => ({ ...p, id: 'c' + k, quantity: QTY }));
        plans = trader.selectCovers(withId, cfgLike, getLeg, { underlying: S, reversedDir: sig.openSide || (coverSet[0] === 'bull' ? 'bear' : 'bull'), bbOverride: false });
      }
      for (let k = 0; k < toCover.length; k++) {
        const pos = toCover[k];
        // GEOMETRY ON THE REVERSAL PATH. The reversal cover has always been hardcoded TENT (share the
        // short strike), while only the CONTINUOUS path honoured opts.coverGeometry. That is why arming —
        // which shifts covers from continuous to reversal — made v0/v1/v2 MORE identical rather than less
        // (35% -> 79% identical legs): it was routing covers into the one path that discards the very
        // thing those variants exist to differ on. Opt-in so the committed baselines still reproduce.
        let legs = (opts.coverGeometryOnReversal && opts.coverGeometry && opts.coverGeometry !== 'tent')
          ? SL.coverLegsAtShort(pos.side, SL.coverShortFor(opts.coverGeometry, pos.side, pos.shortStrike, S, legIncr), G.WIDTH)
          : G.coverLegs(pos.side, pos.shortStrike);
        if (plans) { const pl = plans.find(x => x.positionId === 'c' + k); if (pl && !pl.error && pl.legs) legs = pl.legs; }
        pos.pendingCover = { legs, target: coverTarget(opts, legs, S, tau, iv, round2(G.WIDTH - pos.limit)), src: 'reversal', placedET: nowET };
      }
      if (sig.cover || sig.coverSide === 'both' || sig.coverSide === st.dir) st.dir = 'none';   // reset stance so the flip's opposite open proceeds
    }
    // REOPEN: the 15m decision the reopen window hangs off, taken before any gate edits sig (live sets st.lastSignal15 at
    // the same point). A working REOPEN that has not filled by the next 15m close is cancelled (live: reopenExpired).
    if (reopenOn && bars[i].fifteen) {
      lastSig15 = { at: nowEpoch, openSide: sig.openSide || null, coverSides: coverSet.slice() };
      if (st.pendingOpen && st.pendingOpen.o && st.pendingOpen.o._reopen) { const _po = st.pendingOpen; st.pendingOpen = null; reo.expired++; releaseIfUnused(_po.ledgerLegs); markBookDirty();
        note({ action: 'cancel-open', side: _po.side, legs: _po.o.legs, limit: _po.limit, placedEpoch: _po.placedMs, note: 'a reopen that did not fill inside its window' }); }
    }
    // OPEN LADDER — ONE WORKING OPEN (live: openPosition's open-skip-pending) and CANCEL ON A REVERSAL (live:
    // the cancel-open branch): the signal now wants the other side, or wants this side covered.
    if (openLadderModel && st.pendingOpen) {
      const po = st.pendingOpen;
      // natural cover: a working REV is not cancelled by the v6 signal turning back
      if (((sig.openSide && sig.openSide !== po.side) || coverSet.includes(po.side)) && !(po.o && po.o._natural && !sig._natural)) {
        st.pendingOpen = null; openCanceled++; releaseIfUnused(po.ledgerLegs); markBookDirty();
        note({ action: 'cancel-open', side: po.side, legs: po.o.legs, limit: po.limit, placedEpoch: po.placedMs, note: 'the signal turned against the working open' });
      } else if (sig.openSide) { note({ action: 'open-skip-pending', side: sig.openSide, note: 'one working open at a time' }); openSkipPending++; sig.openSide = null; }
    }
    // RE-STRIKE RE-PLACE (opts.openRestrikeReplace): an open cancelled at its cap is placed again on the same side at
    // current strikes, when nothing else wants the slot and the signal is not covering that side. Bounded per chain.
    let restrikeN = 0;
    if (st.restrike) {
      const r = st.restrike; st.restrike = null;
      if (!sig.openSide && !st.pendingOpen && !coverSet.includes(r.side) && r.n <= (opts.openRestrikeReplaceMax || 2)) {
        sig = { ...sig, openSide: r.side, reason: `${sig.reason || ''} [re-strike ${r.n}]` }; restrikeN = r.n; restrikeReplaced++;
      }
    }
    const dirOk = bidir || st.dir === 'none' || st.dir === sig.openSide;

    // STOP-OPENING GATES. Two competing answers to the same measured leak: books build a good floor by
    // mid-afternoon and then trade it away. Live 2026-09-10, 24 of 80 books reached a POSITIVE guaranteed
    // floor and only 6 kept it, giving back $58,558 — and the v4-20-unc trajectory shows the floor
    // climbing to +$100 at 14:05 with 11 positions, then decaying to -$6,600 by 15:45 as six more opens
    // went on. Every late open made it worse.
    //
    //   openCutoffMin  — BLUNT but predictable: no signal-triggered opens after this ET minute. Peak
    //                    floors cluster 13:00-14:10, which is where the user independently pointed.
    //   openFloorGate  — ADAPTIVE: no opens once the book's own guaranteed floor is above the threshold.
    //                    It stops when you have WON, whenever that happens, rather than by the clock.
    //                    This is the MIRROR of the governor's existing loss gate (which blocks an open
    //                    whose projected floor is too NEGATIVE); same machinery, opposite sign.
    //
    // Neither touches covers, offsets or wings — risk-reducing trades keep running all session, which is
    // the whole point: stop adding exposure, keep repairing what is there.
    let openGated = false, gateWhy = null;
    // LOCK-AND-STOP: the latch is read at EVERY decision, signal or not (live: lockStopLatch before the open chain).
    if (lockStopCheck(etMinute(bars[i].dt), nowEpoch) && sig.openSide) { openGated = true; gateWhy = 'lockStop'; }
    if (!openGated && opts.openCutoffMin != null && etMinute(bars[i].dt) >= opts.openCutoffMin) { openGated = true; gateWhy = 'cutoff'; }
    if (!openGated && opts.openFloorGate != null && st.positions.length) {
      const fl = floorOf(null);   // the book's guaranteed floor as it stands
      if (fl >= opts.openFloorGate) { openGated = true; gateWhy = 'floor'; }
    }
    // NO ADDING TO AN UNDERWATER SIDE (opts.noAddUnderwater = $ per spread below paid; 2026-10-15, user + the v7-10
    // two-week review: 17 opens added to a same side already losing — 24% good, -$4,288, 8 of the 17 uncovered
    // losers). An open is skipped while any uncovered position on its side marks more than this below what it paid.
    // 'any' = skip while any uncovered position on that side exists at all.
    if (!openGated && opts.noAddUnderwater != null && sig.openSide) {
      const same = st.positions.filter((p) => p.side === sig.openSide && !p.covered && p.filled !== false);
      const under = opts.noAddUnderwater === 'any' ? same.length > 0
        : same.some((p) => legsMark(p.legs, S, tau, iv) < p.limit - opts.noAddUnderwater);
      if (under) { openGated = true; gateWhy = 'underwater'; }
    }
    if (openGated) { if (gateWhy === 'lockStop') lockStopBlocked++; else if (gateWhy === 'cutoff') gateCutoff++; else if (gateWhy === 'underwater') gateUnderwater++; else gateFloor++; }
    if (openGated && sig.openSide) note({ action: `open-skip-${gateWhy || 'gate'}`, side: sig.openSide });

    // COVER TO OPEN (opts.coverToOpen = 'same' | 'both', opts.coverToOpenExtra = $ per spread over the give-up cap, or
    // 'mkt'; 2026-10-15, user — cover-to-stack in reverse): an open signal first sends every UNDERWATER uncovered
    // position on the open's side ('same') or on either side ('both') to the give-up path, its price allowed up to the
    // give-up cap + extra (or the market), sticky until it fills. The open itself goes ahead as usual. The chase
    // starts at the next bar's cover pass (one 5m bar later than live would).
    const _c2oPrev = gateC2oWait;   // stack gate: did the c2o wait block THIS open?
    if (opts.coverToOpen && sig.openSide) {
      for (const p of st.positions) {
        if (p.covered || !p.pendingCover || p._c2o != null || (p.side !== 'bull' && p.side !== 'bear')) continue;
        if (opts.coverToOpen === 'same' && p.side !== sig.openSide) continue;
        if (legsMark(p.legs, S, tau, iv) >= p.limit) continue;
        p._c2o = opts.coverToOpenExtra != null ? opts.coverToOpenExtra : 0; c2oFires++;
      }
      // COVER TO OPEN, WAIT (opts.coverToOpenWait; 2026-10-15, user — c2o 'same' + no-add-underwater combined): the
      // escalation above still fires, but THIS open is skipped while any same-side uncovered position is underwater
      // (mark < paid); the side's next open waits until it has covered or recovered. Opposite-side opens unaffected.
      if (opts.coverToOpenWait && !openGated && !sig._natural && st.positions.some((p) => p.side === sig.openSide && !p.covered
          && p.filled !== false && legsMark(p.legs, S, tau, iv) < p.limit)) { openGated = true; gateC2oWait++; }
    }
    // TOUCH FILTER (overlay): refuse an open opposite an active v11 setup ('block-against') / without one on its side ('require')
    if (touchFilt && sig.openSide && dirOk && !openGated) {
      const _ok = touchFilt === 'require' ? !!(setupNow && setupNow.side === sig.openSide) : !(setupNow && setupNow.side !== sig.openSide);
      if (!_ok) { openGated = true; touchBlocked++; }
    }
    // STACK GATE: only an ADD (same-side position already held, or a same-side open working) is judged.
    if (stackGate && sig.openSide && dirOk) {
      const X = sig.openSide, d = X === 'bull' ? 1 : -1;
      const isAdd = st.positions.some((p) => !p.hedge && p.side === X && (stackScopeAny || !p.covered))
        || !!(st.pendingOpen && st.pendingOpen.side === X);
      if (isAdd) {
        stackAdds++;
        const ok = stackGate === 'notAgainst' ? (sgRt15 !== -d && sgRt60 !== -d)
          : stackGate === 'oneWith' ? ((sgRt15 === d || sgRt60 === d) && sgRt15 !== -d && sgRt60 !== -d)
            : stackGate === 'rth15' ? sgRt15 !== -d
              : stackGate === 'rth60' ? sgRt60 !== -d
                : stackGate === 'nqNotAgainst' ? TS.stackGatePasses(X, { t15: sgNq15, t60: sgNq60 }) : true;
        if (!ok) {
          if (gateC2oWait !== _c2oPrev) stackBothBlocked++;   // the c2o wait already refused it
          if (!openGated) { openGated = true; stackBlocked++; }
        }
      }
    }
    if (sig.openSide && (dirOk || sig._natural) && !openGated) {               // (d) open (subject to the caps)
      let o = sig._o || openAt(sig.openSide, 0);
      if (o && sig._add) o._add = true;
      if (sig._natural === 'rev') ncC.revReach++;
      // OPENING FALLBACK (opts.openFallbackUntilMin, live parity — trader.buildOpenFallback): a declined open at the
      // open is placed anyway at the short strike nearest S, limit at the low end of the known range, walk cap at its
      // high end.
      if (o && o.skip && opts.openFallbackUntilMin != null && etMinute(bars[i].dt) <= opts.openFallbackUntilMin) {
        const W = G.WIDTH, sk = Math.round(S / legIncr) * legIncr;
        const atOpen = etMinute(bars[i].dt) <= (opts.openFallbackOpenUntilMin != null ? opts.openFallbackOpenUntilMin : 570);
        const capF = G.capFrac != null ? G.capFrac : 0.55, dayHi = opts.openWalkCapFrac != null ? Math.max(opts.openWalkCapFrac, capF) : capF;
        const [flo, fhi] = atOpen
          ? (sig.openSide === 'bull' ? (opts.openFallbackBull || [0.50, 0.55]) : (opts.openFallbackBear || [0.47, 0.52]))
          : [Math.min(G.minDebitFrac || 0.45, dayHi), dayHi];
        const lo = sig.openSide === 'bull' ? sk - W : sk, hi = sig.openSide === 'bull' ? sk : sk + W;
        const legs = sig.openSide === 'bull'
          ? [{ side: 'long', type: 'C', strike: lo }, { side: 'short', type: 'C', strike: hi }]
          : [{ side: 'long', type: 'P', strike: hi }, { side: 'short', type: 'P', strike: lo }];
        o = { legs, shortStrike: sk, limit: roundTick(flo * W), capOverride: roundTick(fhi * W), fallback: true };
        openFallbacks++;
      }
      // ADAPTIVE geometry can DECLINE: every placement from deep-ITM through straddle priced above the
      // risk/reward ceiling. Skipping is the correct answer — the alternative (buying anyway, or booking a
      // capped sub-market price) is exactly the artifact this geometry exists to avoid.
      if (o && o.skip) {
        geoSkip++;
        note({ action: 'open-skip-price', side: sig.openSide, legs: o.legs || null, mark: o.mark != null ? o.mark : null, reason: o.reason || null });
        // opts.onDecline: report the turned-down spread so a caller can measure whether a resting bid at
        // the ceiling WOULD have filled later in the day. Declining is a strategy choice; whether the
        // market would have come to our price is a fact, and facts should be measured, not assumed.
        if (opts.onDecline && o.legs) opts.onDecline({ i, side: sig.openSide, legs: o.legs, restLimit: o.restLimit, markAtDecline: o.mark });
        sig.openSide = null;
      }
      else {
      // LEG-UNIQUENESS: resolve the ideal spread against the day's ledger — ideal → parity twin (same
      // strikes) → shift → skip. P&L stays on the debit-canonical spread at the RESOLVED strikes; the
      // ledger records the actual (style-specific) legs on commit. `resolvedLegs` = what to record.
      let resolvedLegs = o.legs, legSkip1 = false;
      // natural-cover REV: its strikes ARE the decision (the prior short), so it skips the leg-uniqueness re-resolve and
      // the never-start-OTM rule (both written for initial opens); the leg ledger still records it at commit.
      if (enforceLegs && !o._natural) {
        const _s = o.legs.map(l => l.strike), _lo = Math.min(..._s), _hi = Math.max(..._s);
        const preferStyle = recapAlt ? (Math.floor(legOpenN / altEvery) % 2 === 1 ? 'credit' : 'debit') : 'debit';
        // openNeverOtm mirrors the live rule: an initial order must not START fully out of the money.
        // Engine default off; every roster variant sets it (BASE_RUNS openNeverOtm), so the baselines run with it on.
        const legAllow = opts.openNeverOtm ? ((lo, hi) => LL.notFullyOtm(sig.openSide, lo, hi, S)) : undefined;
        const res = LL.resolveOpen(sig.openSide, _lo, _hi, ledger, { incr: legIncr, maxShift: opts.legMaxShift || 6, preferStyle, allow: legAllow });
        if (res.resolution === 'skip') { legSkip++; legSkip1 = true; if (o._natural) ncC.natLegSkip++; note({ action: 'open-skip-leg', side: sig.openSide, legs: o.legs, note: 'the strikes conflict with legs already traded today' }); }
        else {
          // The REBUILD at the shifted anchor can decline even though the unshifted one did not — the
          // shift moves the placement and therefore the price. Treat that exactly like the first decline
          // (skip the open) rather than carrying a legless `o` into the governor's floor projection.
          if (res.resolution === 'shift') {
            legShift++; shiftSum += Math.abs(res.shift);
            const o2 = openAt(sig.openSide, res.shift);
            if (o2 && o2.skip) { geoSkip++; legSkip1 = true; } else o = o2;
          }
          else if (res.resolution === 'twin') legTwin++; else legIdeal++;
          resolvedLegs = res.legs;
        }
      }
      if (!legSkip1) {
      let geoDecline = false;   // set if a post-lock ledger re-resolve rebuilt the open above the price ceiling
      const nd = o.limit * 100 * QTY;
      // COVER-TO-CONTINUE-STACKING (opts.coverToStack): if a new open would breach the ACCOUNT ceiling
      // mid-trend, LOCK the deepest-ITM winner(s) first — a covered tent is riskless, so it frees its
      // at-risk from the budget — rather than skipping the trade. Only locks positions marking >=
      // coverToStackMinFrac×width (real winners → cheap covers, positive floor), deepest first, just
      // enough to fit the new open. Changes P&L (covers a winner sooner) — that's the trade-off.
      // The cap cover-to-stack recycles against: the account ceiling always, and — when
      // opts.coverToStackVsRisk — the STRATEGY risk cap too (user's "if risk hits the cap, cover to
      // enable more"). Effective trigger = the tightest active cap it's allowed to recycle against.
      // The candidate position this open would add — the governor gates on the PROJECTED book floor with
      // it included, so an open can never push the day's max loss through lossMax.
      const candPos = { side: sig.openSide, legs: o.legs, limit: o.limit, covered: false, coverLegs: null, coverLimit: null };
      const ctsCap = Math.min(capCeiling, opts.coverToStackVsRisk ? Math.min(riskCap, hardCap) : Infinity);
      // GOVERNED: recycle against the projected floor vs lossMax. UNGOVERNED (legacy): against uncovered
      // debit vs the tightest active cap. Only LOCKING runs here (it's free risk removal); paying premium
      // for an offset purely to unblock a new open is left to the (b1) target ladder.
      // WHAT HAPPENS TODAY (roster: lockCoverMode 'rest' + continuous covering): lockDeepWinners returns [] — at most
      // it rests a cover on a winner that had none — so nothing is freed and a governor-blocked open stays blocked
      // this bar (a 250-day A/B with/without this path was byte-identical). NOT LIVE PARITY either way: live runs
      // cover-to-stack only when riskCap/softCap/hardCap refuse an open (trader capState -> coverToStackFreeBudget),
      // never on a governor block; and live's stackLocked counts a resting lock as freed for that candle.
      const needRoom = governed
        ? () => opts.coverToStack !== false && -floorOf(candPos) > lossMax
        : () => opts.coverToStack && ctsCap < Infinity && uncoveredRisk() + nd > ctsCap;
      if (needRoom()) {
        const lockedNow = lockDeepWinners(needRoom, S, tau, iv, governed);
        if (governed) floorCovers += lockedNow.length;
        // RE-RESOLVE the open against the now-updated ledger (it may have just gained cover-to-stack legs),
        // so the open can't NET against a lock we just placed — the 4-leg combo then merges two conflict-free
        // spreads (no combo-level wing-shift needed). Prefer the parity twin (same strikes → P&L-neutral).
        if (enforceLegs && lockedNow.length) {
          const _s2 = o.legs.map(l => l.strike), _lo2 = Math.min(..._s2), _hi2 = Math.max(..._s2);
          const preferStyle2 = recapAlt ? (Math.floor(legOpenN / altEvery) % 2 === 1 ? 'credit' : 'debit') : 'debit';
          const legAllow2 = opts.openNeverOtm ? ((lo, hi) => LL.notFullyOtm(sig.openSide, lo, hi, S)) : undefined;
          const res2 = LL.resolveOpen(sig.openSide, _lo2, _hi2, ledger, { incr: legIncr, maxShift: opts.legMaxShift || 6, preferStyle: preferStyle2, allow: legAllow2 });
          // Same as the first re-resolve: a shifted rebuild can decline on price. Record it and let the
          // commit gate below drop the open — `o` must never reach floorOf() without legs.
          if (res2.resolution === 'shift') {
            const o3 = openAt(sig.openSide, res2.shift);
            if (o3 && o3.skip) { geoSkip++; geoDecline = true; } else { o = o3; resolvedLegs = res2.legs; }
          }
          else if (res2.resolution !== 'skip') resolvedLegs = res2.legs;
        }
        // Instrumentation hook (opts.onCoverToStack): READ-ONLY — measures 4-leg combo applicability.
        if (opts.onCoverToStack && lockedNow.length) {
          // `iv` is a per-leg FUNCTION when opts.ivSkew is on — the hook's mark() must honour that.
          opts.onCoverToStack({ locked: lockedNow, openLegs: o.legs, openSide: sig.openSide, width: G.WIDTH, mark: (type, k) => bs.bsPrice(type, S, k, tau, ivFor(type, k)) });
        }
      }
      // soft cap counts only AT-RISK debit (uncovered & NOT deep-ITM); hard cap + legacy count ALL uncovered.
      const totalUncov = uncoveredRisk();
      const atRisk = st.positions.reduce((s, p) => s + ((p.covered || isDeep(p)) ? 0 : p.limit * 100 * QTY), 0);
      // exemptTrendStack (v8): if every uncovered position is the SAME side as this open, we're stacking a
      // trend, not churning chop → skip the soft cap (only the hard ceiling limits a trend run).
      const stacking = st.positions.filter(p => !p.covered).every(p => p.side === sig.openSide);
      const softOk = (opts.exemptTrendStack && stacking) ? true : (atRisk + nd <= softCap);
      const strategyOk = (totalUncov + nd <= riskCap) && softOk && (totalUncov + nd <= hardCap);   // strategy RISK caps
      const ceilingOk = totalUncov + nd <= capCeiling;                                             // ACCOUNT capital ceiling (separate)
      // GOVERNOR HARD GATE — the projected BOOK FLOOR (rebuilt from the FINAL `o`, which the ledger
      // re-resolve above may have shifted) must stay inside lossMax. Because realized day P&L =
      // bookPayoff(settle) >= floor, and every open is gated here, the day's loss is bounded by lossMax.
      const govOk = !governed || geoDecline || -floorOf({ legs: o.legs, limit: o.limit, covered: false }, openLadderModel) <= lossMax;
      if (!govOk) { govBlocked++; if (govFirstBlockMin == null) govFirstBlockMin = etMinute(bars[i].dt);
        if (DLOG) note({ action: 'open-skip-governor', side: sig.openSide, legs: o.legs, limit: o.limit, lossMax, floorIfOpened: Math.round(floorOf({ legs: o.legs, limit: o.limit, covered: false }, openLadderModel)) }); }
      // FLOOR RATCHET GATE — independent of the governor and evaluated on the same FINAL `o`. A book can
      // sit far inside lossMax and still be handing back everything it won, which is exactly the case the
      // governor cannot reach.
      const _ratLim = ratchetFloorLimit(etMinute(bars[i].dt));
      const ratchetOk = _ratLim == null || geoDecline
        || floorOf({ legs: o.legs, limit: o.limit, covered: false }) >= _ratLim;
      if (!ratchetOk) ratchetBlocked++;
      const _lateLim = lateFloorLimit(etMinute(bars[i].dt));
      const lateOk = _lateLim == null || geoDecline || floorOf({ legs: o.legs, limit: o.limit, covered: false }, openLadderModel) >= _lateLim;
      if (!lateOk) lateBlocked++;
      if (strategyOk && ceilingOk && govOk && ratchetOk && lateOk && !geoDecline) {
        // OPEN FILL MODEL (opts.openFillModel, engine default 'immediate' = the historical assumption; the committed
        // baselines use 'ladder', which places the working order just below and fills it at the top of the bar loop).
        // Until now an open was assumed FILLED AT THE LIMIT, always — the engine simply pushed the
        // position. That is the one order in the system whose execution was never modelled, and it is
        // not obviously safe: we price the open at the mark (+ a tick), so it fills only if the market
        // does not immediately run away from us. A bull call spread costs MORE as the underlying rises,
        // so an adverse move between the decision and the fill leaves our limit too low.
        // 'resting' models it the same way covers are modelled: the order works during the NEXT bar and
        // fills if the spread's price reached our limit at any point in it — i.e. price the legs at that
        // bar's FAVOURABLE extreme (low for a bull open, high for a bear) and compare. A miss is a
        // MISSED TRADE, not a loss; it is dropped and counted.
        if (opts.openFillModel === 'resting') {
          openTried++;
          const nb = bars[i + 1];
          if (nb) {
            const npx = priceOf(nb);
            const fav = sig.openSide === 'bull' ? npx.low : npx.high;
            const ntau = bs.tauFromTime(nb.dt);
            // Reuse THIS bar's vol surface rather than rebuilding next bar's: the fill happens within
            // minutes, and rebuilding would fold a vol change into what is meant to be a price test.
            if (legsMark(o.legs, fav, ntau, iv) > o.limit - thruOpen + 1e-9) { openMissed++; continue; }
          }
        }
        // ATTRIBUTION: which signal produced this open, and when (the signal bar, not the fill bar).
        o.reason = sig.reason; o.sigEpoch = nowEpoch;
        if (touchCov && setupNow && setupNow.side === sig.openSide) o._touchLvl = setupNow.level;   // touch overlay tag
        if (openLadderModel) {
          // OPEN LADDER: the order WORKS from the next bar (see the fill check at the top of the bar loop).
          // Legs and stance are recorded now, at the send, exactly as live does; nothing is booked yet.
          openPlaced++;
          note({ action: 'open', side: sig.openSide, legs: o.legs, limit: o.limit, shortStrike: o.shortStrike, overCap: o.overCap || undefined, markOverCap: o.markOverCap,
            anchor: anchorPx != null ? round2(anchorPx) : undefined, reason: sig.reason || null });
          if (o._natural === 'rev') ncC.revPlaced++;
          st.pendingOpen = { side: sig.openSide, o, base: o.limit, limit: o.limit,
            // WALK CAP: how far the ladder may walk the price, separately settable from the PLACEMENT ceiling
            // (opts.openWalkCapFrac). Placement picks the strikes under capFrac; the walk may then concede a
            // little more to get the fill — the user's "place at 5.30, walk up to ~5.50".
            cap: o.capOverride != null ? o.capOverride : opts.openWalkCapFrac != null ? round2(G.WIDTH * Math.max(opts.openWalkCapFrac, G.capFrac || 0))
              : (sig.openSide === 'bear' && G.capFracBear != null ? round2(G.WIDTH * G.capFracBear) : G.capFrac != null ? round2(G.WIDTH * G.capFrac) : o.limit),
            placedMs: nowEpoch, placedUnder: S, lastMoveMs: nowEpoch, restrikeN,
            pos: { legs: o.legs, limit: o.limit, covered: false, coverLegs: null, coverLimit: null } };
          if (enforceLegs) { ledger.record(resolvedLegs); legOpenN++; st.pendingOpen.ledgerLegs = resolvedLegs; }
          st.dir = sig.openSide;
          markBookDirty();
        } else { note({ action: 'open', side: sig.openSide, legs: o.legs, limit: o.limit, shortStrike: o.shortStrike, filled: true, reason: sig.reason || null });
          commitOpen(sig.openSide, o, resolvedLegs, true); }
      } else {
        capBlocked++; if (o._natural) ncC.natCapBlocked++;   // a cap refused this open; was it a same-direction (trend-stacking) add?
        if (govOk) note({ action: 'open-skip-cap', side: sig.openSide, legs: o.legs, limit: o.limit });
        if (strategyOk && !ceilingOk) capSkipCeiling++;   // refused ONLY by the account ceiling (would've passed the strategy risk cap)
        if (st.positions.every(p => p.covered || p.side === sig.openSide) && st.positions.some(p => !p.covered)) capBlockedTrend++;
      }
      }   // end if(!legSkip1)
      }   // end else (adaptive geometry did not decline)
    }
    // REOPEN AFTER A QUICK COVER (opts.reopenOnCover; user 2026-10-14 live, backtest port 2026-11-06). Mirrors
    // trader.reopenAfterCover: a position whose cover filled after the latest 15m decision — opened by that decision, or
    // the decision still wants its side, and no cover signal on its side — is placed again at the SAME strikes while the
    // underlying is still between them, at min(paid, mark); when the mark is below what was paid, the deepest-ITM strikes
    // of the same width that still cost no more. Ceiling = paid. Every open gate applies; leg-uniqueness without a shift;
    // one working open at a time. Each source reopens once (a reopen can itself be reopened).
    // BACKTEST LIMITS: it runs at the bar close of the bar the cover filled in (live: within ~30 s of the fill, on a
    // parity spot), and the order works from the next bar like every ladder open — one bar later than live at most.
    // KNOWN GAPS vs live (code as of 2026-11-06): (1) lastSig15.coverSides is only the 15m decision's own cover set —
    // live also unions in every later intra-15m (5m) cover signal (trader st.lastSignal15), so a 5m cover signal does
    // not close the window here; (2) coverEpoch is the fill BAR's close stamp, so a cover that filled during the 15m
    // bar itself (before the decision) passes coverEpoch >= lastSig15.at, where live's coverFilledAt would be earlier;
    // (3) an unpriceable source is marked 'unpriced' for good, where live retries on the next pass.
    if (reopenOn && lastSig15 && !(openLadderModel && st.pendingOpen)) {
      const per5 = opts.reopenPer5m != null ? opts.reopenPer5m : 2;
      for (let n = 0; n < per5 && !(openLadderModel && st.pendingOpen); n++) {
        const src = st.positions.filter((p) => p.covered && !p.hedge && !p.reopened && (p.side === 'bull' || p.side === 'bear')
          && p.coverEpoch != null && p.coverEpoch >= lastSig15.at && !lastSig15.coverSides.includes(p.side)
          && (lastSig15.openSide === p.side || (p.openEpoch != null && p.openEpoch >= lastSig15.at)))
          .sort((a, b) => b.coverEpoch - a.coverEpoch)[0];
        if (!src) break;
        const side = src.side, W = G.WIDTH;
        const ks = src.legs.map((l) => l.strike), lo0 = Math.min(...ks), hi0 = Math.max(...ks);
        if (S < lo0 || S > hi0) { src.reopened = 'outside'; reo.outside++; continue; }
        if (opts.coverToOpenWait && st.positions.some((p) => p.side === side && !p.covered && p.filled !== false && !p.hedge
            && legsMark(p.legs, S, tau, iv) < p.limit)) { src.reopened = 'c2o-wait'; reo.c2oWait++; continue; }
        const paid = src.limit;
        const legsAt = (lo, hi) => (side === 'bull'
          ? [{ side: 'long', type: 'C', strike: lo }, { side: 'short', type: 'C', strike: hi }]
          : [{ side: 'long', type: 'P', strike: hi }, { side: 'short', type: 'P', strike: lo }]);
        let pick = { lo: lo0, hi: hi0, mark: legsMark(legsAt(lo0, hi0), S, tau, iv) }, deeper = 0;
        if (!(pick.mark > 0)) { src.reopened = 'unpriced'; continue; }
        if (pick.mark < paid) {
          for (let k = 1; k <= 20; k++) {
            const d = side === 'bull' ? -k * legIncr : k * legIncr;
            const m = legsMark(legsAt(lo0 + d, hi0 + d), S, tau, iv);
            if (!(m > 0) || m > paid) break;
            pick = { lo: lo0 + d, hi: hi0 + d, mark: m }; deeper = k;
          }
        }
        const limit = round2(Math.min(paid, Math.max(TICK, Math.ceil(pick.mark / TICK - 1e-9) * TICK)));
        const o = { legs: legsAt(pick.lo, pick.hi), shortStrike: side === 'bull' ? pick.hi : pick.lo, limit, _reopen: true,
          reason: 'reopen', sigEpoch: nowEpoch };
        const cand = { legs: o.legs, limit, covered: false };
        const _m = etMinute(bars[i].dt);
        // live reopenAfterCover 'stack-gate' (2026-11-29): a reopen beside an uncovered same-side position is an ADD
        if (stackGate === 'nqNotAgainst' && st.positions.some((p) => !p.hedge && p.side === side && !p.covered)
          && !TS.stackGatePasses(side, { t15: sgNq15, t60: sgNq60 })) { src.reopened = 'stack-gate'; reo.stack = (reo.stack || 0) + 1; continue; }
        if (lockStopCheck(_m, nowEpoch)) { src.reopened = 'lock-stop'; lockStopReopens++; continue; }   // live: reopenAfterCover 'lock-stop'
        if (governed && -floorOf(cand, openLadderModel) > lossMax) { src.reopened = 'governor'; reo.gov++; continue; }
        const _late = lateFloorLimit(_m);
        if (_late != null && floorOf(cand, openLadderModel) < _late) { src.reopened = 'late'; reo.late++; continue; }
        const _rat = ratchetFloorLimit(_m);
        if (_rat != null && floorOf(cand) < _rat) { src.reopened = 'ratchet'; reo.ratchet++; continue; }
        const _nd = limit * 100 * QTY, _tu = uncoveredRisk();
        if (_tu + _nd > riskCap || _tu + _nd > hardCap || _tu + _nd > capCeiling) { src.reopened = 'cap'; reo.cap++; continue; }
        let resolvedLegs = o.legs;
        if (enforceLegs) {
          const preferStyle = recapAlt ? (Math.floor(legOpenN / altEvery) % 2 === 1 ? 'credit' : 'debit') : 'debit';
          const res = LL.resolveOpen(side, pick.lo, pick.hi, ledger, { incr: legIncr, maxShift: 0, preferStyle });
          if (res.resolution === 'skip' || res.resolution === 'shift') { src.reopened = 'leg'; reo.leg++; continue; }
          resolvedLegs = res.legs;
        }
        src.reopened = true; reo.placed++; if (deeper) reo.deeper++;
        note({ action: 'open', side, legs: o.legs, limit, shortStrike: o.shortStrike, reopen: true, filled: openLadderModel ? undefined : true, reason: 'reopen after a quick cover' });
        if (openLadderModel) {
          openPlaced++;
          st.pendingOpen = { side, o, base: limit, limit, cap: paid, placedMs: nowEpoch, placedUnder: S, lastMoveMs: nowEpoch, restrikeN: 0,
            pos: { legs: o.legs, limit, covered: false, coverLegs: null, coverLimit: null } };
          if (enforceLegs) { ledger.record(resolvedLegs); legOpenN++; st.pendingOpen.ledgerLegs = resolvedLegs; }
          st.dir = side;
          markBookDirty();
        } else commitOpen(side, o, resolvedLegs, true);
      }
    }
    // RISK-HARVEST (opts.riskHarvest): after opens/covers, if a REACHABLE loss exists (worse than
    // hvTrigger over ±band = spot·iv·√tau·sigmas) and a ≥hvRatio far-side hedge is available, buy it to lift
    // the reachable floor toward 0 — spending a sliver of the peak. Ratio-gated (fires when lopsided, any
    // time of day), per-day budget. Hedges are held to settle. Off by default → baselines byte-identical.
    if (harvest) {
      const band = Math.round(S * iv * Math.sqrt(tau) * hvBandSig);
      const hvMaxPerDay = opts.harvestMaxPerDay != null ? opts.harvestMaxPerDay : Infinity;   // cap churn
      if (band > 0 && hvSpent < hvBudget && hvCount < hvMaxPerDay && RH.reachableFloor(st.positions, S, band, 10) < hvTrigger) {
        const mark = (type, strike) => bs.bsPrice(type, S, strike, tau, ivFor(type, strike));
        // CONVICTION: only hedge the loss side the underlying is trending TOWARD (15m close vs 9EMA).
        const trend = (opts.harvestDirGate !== false && A['15m'] && A['15m'].ema != null) ? Math.sign(A['15m'].close - A['15m'].ema) : null;
        const plan = RH.harvestPlan(st.positions, mark, S, { band, step: 10, incr: legIncr, widths: [20, 40, 60], depth: 8, minRatio: hvRatio, target: 0, budget: hvBudget - hvSpent, slip: opts.harvestSlip != null ? opts.harvestSlip : 0.5, trend });
        for (const h of plan.hedges) {
          st.positions.push({ side: 'hedge', shortStrike: null, legs: h.legs, limit: h.debit, covered: false, pendingCover: null, coverLegs: null, coverLimit: null, hedge: true, openEpoch: nowEpoch, openTime: nowET });
          note({ action: 'hedge', kind: 'harvest', legs: h.legs, limit: h.debit });
          hvSpent += h.cost; hvCount++; markBookDirty();
        }
      }
    }
    // deployedCapital average: sample the real deployed cash once per (RTH) action step. Overnight bars
    // are `continue`d above under rthOnly, so only true action steps are counted.
    if (natural && NC.jumpGuard) jumpGuardStep(S, tau, iv, A, nowEpoch, etMinute(bars[i].dt), commitOpen);
    if (trackCap) { sumReal += depR; nSteps++; }
    _bar = i; noteLock();   // END of the bar: opens, covers and the reduction ladder have all settled
    // FLOOR RATCHET high-water mark, taken at the same point for the same reason: every floor-moving
    // action of this bar has settled, so the next bar's open is gated against a floor the book actually
    // closed at. Mirrors noteFloorPeak() in the live engine.
    if (floorRatchet) { const _f = floorNow(); if (_f > peakFloor) peakFloor = _f; }
  }
  // Settle: the 0DTE options settle at the 16:00 RTH close. For rthOnly, use the last bar at/through
  // 16:00 (not the 23:59 overnight close); otherwise (24h mode) the last bar of the day.
  if (openLadderModel && st.pendingOpen) { openExpired++;
    note({ action: 'open-expired', side: st.pendingOpen.side, legs: st.pendingOpen.o.legs, limit: st.pendingOpen.limit, placedEpoch: st.pendingOpen.placedMs, note: 'still working at the end of the action window' });
    st.pendingOpen = null; }   // a DAY order that never filled
  flatCheck();   // a cover on the last bar that left the book flat
  let settleBar = bars[bars.length - 1];
  if (rthOnly) { for (let k = bars.length - 1; k >= 0; k--) { const m = etMinute(bars[k].dt); if (m >= 575 && m <= 960) { settleBar = bars[k]; break; } } }
  // THE LAST BAR IS NOT THE CLOSE. 0DTE options settle on the OFFICIAL index close at 16:00, but the last
  // RTH bar this engine sees closes at 15:55 — and those differ materially: 29,476.49 vs 29,507.70 on
  // 2026-09-08, 31.2 points, more than a $20 spread's whole width. Marking terminal P&L at the 15:55 bar
  // therefore settles near-the-money positions on the wrong side of their strikes. The live engine already
  // gets this right (it reads the $NDX quote's lastPrice and records settleSource 'index-close'); the
  // backtest had no way to know it, so opts.settlePrice lets a caller supply the real close. Unset keeps
  // the old behaviour so committed baselines reproduce. SINCE then load5mDays appends a 16:00 bar priced at the official
  // close whenever the dataset ships settles.json, and the settleBar rule above picks it — so on those datasets the
  // default settle IS the official close. Days without it (incl. on-demand day-builder days) settle at the last bar.
  const settle = (opts.settlePrice > 0) ? opts.settlePrice : priceOf(settleBar).close;
  // bookPayoff(X): the FINAL EOD book's terminal P&L as a function of a hypothetical settle X — exactly the
  // terminal accumulation below but parameterized on X (same order + per-position round2), so terminal and
  // the risk-curve metrics can't drift. terminal = bookPayoff(settle).
  const bookPayoff = X => {
    let t = 0;
    for (const pos of st.positions) {
      let value = legsPayoff(pos.legs, X), cost = pos.limit;
      if (pos.covered && pos.coverLegs) { value += legsPayoff(pos.coverLegs, X); cost += pos.coverLimit; }
      t = round2(t + (value - cost) * 100 * QTY);
    }
    return t;
  };
  // Terminal P&L of a SNAPSHOT book at the day's actual settle — the like-for-like number to compare a
  // freeze against what continuing to trade produced.
  const snapPayoff = (snap) => (snap ? Math.round(snap.reduce((t, pos) => {
    let value = legsPayoff(pos.legs, settle), cost = pos.limit;
    if (pos.covered && pos.coverLegs) { value += legsPayoff(pos.coverLegs, settle); cost += pos.coverLimit; }
    return t + (value - cost) * 100 * QTY;
  }, 0)) : null);

  // OFFSET P&L attribution: what the floor-offset hedges actually settled for, vs what they cost. An
  // insurance overlay should be a net COST that buys a better floor — if this is strongly positive the
  // "hedges" are really directional bets and the risk story is not what it appears.
  let offsetPnl = 0;
  for (const pos of st.positions) if (pos.hedge) offsetPnl += (legsPayoff(pos.legs, settle) - pos.limit) * 100 * QTY;
  let floor = 0, opens = 0, filled = 0, naked = 0;
  for (const pos of st.positions) {
    opens++;
    if (pos.covered && pos.coverLegs) { floor = round2(floor + (G.WIDTH - pos.limit - pos.coverLimit) * 100 * QTY); filled++; } else naked++;
  }
  const terminal = bookPayoff(settle);
  // RISK-CURVE metrics — sweep bookPayoff over the span of TRADED strikes (5-pt grid; payoff is piecewise-
  // linear with kinks only at strikes and flat beyond the outer strikes, so endpoints capture the tails).
  //   bestCase  = max terminal over the grid (best settlement for the held book)
  //   worstCase = min terminal over the grid (max possible loss — the "regularly risky?" number)
  //   avgTerminalPotential = MEAN terminal over the grid (balanced-floor-with-peaks scores over jagged)
  let bestCase = 0, worstCase = 0, avgTerminalPotential = 0;
  if (st.positions.length) {
    let loStrike = Infinity, hiStrike = -Infinity;
    for (const pos of st.positions) {
      for (const l of pos.legs) { if (l.strike < loStrike) loStrike = l.strike; if (l.strike > hiStrike) hiStrike = l.strike; }
      if (pos.covered && pos.coverLegs) for (const l of pos.coverLegs) { if (l.strike < loStrike) loStrike = l.strike; if (l.strike > hiStrike) hiStrike = l.strike; }
    }
    if (!(hiStrike > loStrike)) {                       // degenerate (single strike) → evaluate one point
      const v = bookPayoff(loStrike); bestCase = v; worstCase = v; avgTerminalPotential = v;
    } else {
      bestCase = -Infinity; worstCase = Infinity; let sum = 0, cnt = 0;
      for (let X = loStrike; X <= hiStrike + 1e-9; X += 5) {
        const v = bookPayoff(X);
        if (v > bestCase) bestCase = v; if (v < worstCase) worstCase = v;
        sum += v; cnt++;
      }
      avgTerminalPotential = round2(sum / cnt);
    }
  }
  const coverPending = st.positions.filter(p => !p.covered && p.pendingCover).length;   // placed but never filled
  st.positions.forEach(p => { if (p.pendingCover) delete p.pendingCover._seen; });
  // REPLAY: the RTH bar series (epoch + ET stamp + underlying), so a backtest day can be rebuilt at any
  // point in time by the same UI code that replays a live day. Only built when asked (opts.recordReplay).
  const replay = opts.recordReplay ? bars.filter(b => !rthOnly || inRth(b.dt)).map(b => ({ epoch: b.dt, time: etStamp(b.dt), underlying: priceOf(b).close })) : null;
  return {
    floor, terminal, opens, filled, naked, coverPending, coverBySrc, openTried, openMissed, giveUps, decayStops, gateCutoff, gateFloor, gateUnderwater, gateC2oWait, c2oFires, c2oChasing, flyCount, flySpent: Math.round(flySpent), coverPicks, settle, replay, positions: opts.recordReplay ? st.positions : undefined, capBlocked, capBlockedTrend, capSkipCeiling, nCoverToStack, geoSkip, openFallbacks, openLowBand,
    bestCase, worstCase, avgTerminalPotential,
    openLadder: openLadderModel ? { placed: openPlaced, filled: openFilledL, canceled: openCanceled, stale: openStale, restruck: openRestruck, restrikeReplaced, walkGovBlocked: openWalkGov,
      expired: openExpired, skipPending: openSkipPending, reprices: openReprices,
      paidUp: Math.round(openPaidUp * 100 * QTY) } : undefined,
    reopen: reopenOn ? reo : undefined,
    giveUpTrail: opts.giveUpTrail > 0 ? { trail: opts.giveUpTrail, lowers: guTrailLowers } : undefined,
    coverFillCloses: coverCloses > 0 ? { closes: coverCloses, refused: coverClosesRefused } : undefined,
    // LOCK TELEMETRY: did the day ever reach a guaranteed profit, and what would freezing there have paid?
    // frozenTerminal evaluates the book AS IT STOOD at that moment against the day's ACTUAL settle, so it
    // is directly comparable to `terminal` (what continuing to trade produced).
    lock: {
      // A day that never traded has a floor of exactly 0, which is not a locked profit — require a book.
      // NOTE the `floor` this function RETURNS is the sum of locked profit on COVERED pairs, ignoring
      // naked risk — a running conservative bound, not the book's worst case. The guaranteed-profit
      // question needs the EXACT book floor the governor bounds, which is floorNow().
      traded: st.positions.length > 0,
      endBookFloor: st.positions.length ? Math.round(floorNow()) : null,
      endFloorNoLoss: st.positions.length > 0 && floorNow() >= 0,
      endFloorProfit: st.positions.length > 0 && floorNow() > 0,
      bestFloor: Number.isFinite(bestFloorSeen) ? Math.round(bestFloorSeen) : null,
      everPositive: lockBar >= 0,
      atBar: lockBar, atTime: lockBar >= 0 ? etStamp(bars[lockBar].dt) : null,
      lockFloor: lockFloorV != null ? Math.round(lockFloorV) : null,
      lockPeak: lockPeakV != null ? Math.round(lockPeakV) : null,
      frozenTerminal: snapPayoff(lockSnap),
      // How many separate times the day entered the qualifying state, and what freezing at the BEST and
      // LAST of them would have paid. best is not implementable live (you cannot know it is the best until
      // the day is over) but it bounds what better timing could ever be worth.
      episodes,
      bestFloor2: bestLock ? Math.round(bestLock.floor) : null,
      bestPeak: bestLock ? Math.round(bestLock.peak) : null,
      frozenAtBest: snapPayoff(bestLock && bestLock.snap),
      lastTime: lastLock ? etStamp(bars[lastLock.bar].dt) : null,
      frozenAtLast: snapPayoff(lastLock && lastLock.snap),
    },
    capital: trackCap ? { peakDebit: peakD, peakCredit: peakC, peakAlt: peakA, peakReal: peakR, avgReal: nSteps ? round2(sumReal / nSteps) : 0, peakUncov, eodDebit: depD, eodCredit: depC, eodReal: depR, nCredit, nDebitCov } : null,
    legs: enforceLegs ? { ideal: legIdeal, twin: legTwin, shift: legShift, skip: legSkip, coverTwin: legCoverTwin, coverWing: legCoverWing, coverSkip: legCoverSkip, shiftSum, played: ledger.size() } : null,
    harvest: harvest ? { spent: Math.round(hvSpent), count: hvCount } : null,
    // WING CONVERSION telemetry, emitted UNCONDITIONALLY and at the top level. It used to live only
    // inside the `governor` block, which is null whenever there is no governor — so every `-unc` twin
    // reported no wing activity at all while actually running wings, and a reader could not tell "wings
    // did not fire" from "wings were never measured here". Wings are not part of the governor: the two
    // are independent mechanisms (the governor bounds the floor; wings convert peak into floor), and
    // tying one's telemetry to the other's existence is what hid this.
    wings: { count: wingCount, spent: Math.round(wingSpent) },
    // GOVERNOR telemetry: worstFloor = the worst book floor seen intraday (the number lossMax bounds);
    // breaches = bars spent through the working target; covers/offsets = what the reduction ladder did.
    // Give-up by POSITION (giveUps counts per-bar price concessions): how many positions it touched, and
    // how many of those ended covered vs still open at the close.
    giveUpPos: st.positions.filter((p) => p._gu).length,
    giveUpCovered: st.positions.filter((p) => p._gu && p.covered).length,
    floorRaise: floorRaiseOn ? { count: frCount, spent: Math.round(frSpent), lift: Math.round(frLift), blockedLocked: frBlockedLocked,
      placed: frResting ? frPlaced : frCount, expired: frExpired, stale: frStale, staleWhy: frStaleWhy, trendBlocked: frTrendBlocked.n, nearCapPasses: frNearCapPasses,
      // fold stages, counted apart so a run says which repair fired: raise-wing (wings) and raise-cap (must-fix offsets)
      wingStage: frWings ? frWingCount : undefined, capStage: frCapFix ? frCapCount : undefined } : null,
    giveUpTrendFires: opts.giveUpTrend ? guTrendFires : undefined,
    giveUpCandleFires: guCandle ? guCandleFires : undefined,
    trendFloor: opts.trendFloor ? { covers: tfCovers, opens: tfOpens, biasedBars: tfBiasedBars } : undefined,   // positions flagged by the candle give-up rule
    coverAsym: asymDef ? { patientBars: asymPatientBars, aggressiveBars: asymAggBars } : undefined,
    natural: noPpc ? (() => { const ps = st.positions.filter((p) => !p.hedge && p._nat !== 'guard');
      return { mode: natural || 'noCovers', ...ncC, positions: ps.length, offset: ps.filter((p) => p._offset).length,
        v13Covered: ps.filter((p) => p.covered && !p._offset).length, never: ps.filter((p) => !p._offset && !p.covered).length }; })() : undefined,
    stackGate: stackGate ? { blocked: stackBlocked, alsoC2o: stackBothBlocked, adds: stackAdds } : undefined,
    touch: touchOn ? { hits: touchHits, coverFills: touchCoverFills, blocked: touchBlocked, setupBars: touchSetupBars } : undefined,
    sigCoverGiveUps, coverSameBar, subBar: subMode ? { mode: subMode, no1mBars: subNo1m, opensLostTo1m: subOpenNoFill } : undefined,
    openTrendBlocked: opts.openTrendBlock ? openTrendBlocked : undefined,
    giveUpTakeNow: opts.giveUpTakeNowFrac != null ? guTakeNow : undefined,
    stallFires: opts.stallCoverMin != null ? stallFires : undefined,
    lateFloor: lateAfter != null ? { ref: lateRef, blocked: lateBlocked } : undefined,
    // LOCK-AND-STOP: latchedAt = ET minute the latch set (null = never), latchedFloor = the floor that set it.
    // latchedEpoch = that bar's stamp (positions' sigEpoch / openEpoch / coverEpoch scale); pendingAtLatch = a working open
    // was counted in the floor that set it.
    lockStop: lockStopOn ? { threshold: +opts.lockStopFloor, latchedAt: lockStopAt, latchedEpoch: lockStopEpoch, latchedFloor: lockStopFloorAt, pendingAtLatch: lockStopPending, opensBlocked: lockStopBlocked, reopensBlocked: lockStopReopens, ...(lockStopBook ? { book: lockStopBook } : {}) } : undefined,
    floorAt14, floorAt15,
    intradayFloorAvg: ifBars ? Math.round(ifSum / ifBars) : null, intradayFloorNonNegPct: ifBars ? Math.round(1000 * ifNonNeg / ifBars) / 10 : null,
    tents: st.positions.filter((p) => p.covered && !p.hedge).length,
    flatFloors,
    coverRange: rangeOn || guK != null || rollOn || stepOn ? { rangeRestrikes, guRestrikes, stepIns, rolls, rollSpent: Math.round(rollSpent * 100 * QTY) } : undefined,
    // TIME TO COVER (2026-10-12, user: "how quickly opens are covered"): minutes from the open's fill bar to its
    // cover's fill bar (5m bar resolution; 0 = same bar), split by whether the cover was a give-up. Positions
    // still uncovered at the close are counted, not timed.
    coverMins: st.positions.filter((p) => !p.hedge && p.covered && !p._gu && p.coverEpoch != null).map((p) => Math.round((p.coverEpoch - p.openEpoch) / 60000)),
    giveUpMins: st.positions.filter((p) => !p.hedge && p.covered && p._gu && p.coverEpoch != null).map((p) => Math.round((p.coverEpoch - p.openEpoch) / 60000)),
    uncoveredEod: st.positions.filter((p) => !p.hedge && !p.covered).length,
    governor: governed ? { lossTarget, lossMax, worstFloor: Math.round(worstFloor), worstFloorPre: -Math.round(worstFloorPre), breaches: floorBreaches, covers: floorCovers, offsets: offCount, offsetSpent: Math.round(offSpent), offsetPnl: Math.round(offsetPnl), blocked: govBlocked, firstBlockMin: govFirstBlockMin, coverDeferred, lockMode, lockGate, lockRested, wings: wingCount, wingSpent: Math.round(wingSpent), lockUnfillable, lockFillable } : null,
    // FLOOR RATCHET result. Reported unconditionally when armed so a null result is distinguishable from
    // a flag that never engaged — `blocked: 0` with a real peak means the budget was never binding, which
    // is a different finding from "the ratchet did nothing because it was off".
    ratchet: floorRatchet ? { giveBackFrac: ratchetGiveBack, minPeak: ratchetMinPeak,
      afterMin: ratchetAfterMin, peakFloor: Math.round(peakFloor), blocked: ratchetBlocked } : null
  };
}

// frozen v5 on the 15m-close subset of the same data (via the frozen engine)
function runV5_15m(bars) {
  const sub = bars.filter(b => b.fifteen).map(b => ({ dt: b.dt, analysis: b.analysis }));
  if (sub.length < 5) return { floor: 0, terminal: 0, opens: 0, filled: 0, naked: 0 };
  return eng.runDay(sub, (A, p, ctx) => v5Signal(A, p, { ...ctx, cfg: {} }));
}

// ivMultAt/skewMultAt/etMinute are exported so ANALYSIS scripts can reprice a spread on exactly the same
// vol surface the engine trades on. Reimplementing the lookups in a caller is how a measurement quietly
// stops measuring the thing it claims to.
module.exports = { runDay5m, load5mDays, attachSub1m, ivMultAt, skewMultAt, etMinute };

if (require.main === module) {
  const v6fn = (A, p, ctx) => v6Signal(A, p, { ...ctx, cfg: CFG });
  const rows = load5mDays(DIR).map(d => ({ date: d.date, v6: runDay5m(d.bars, v6fn), v5: runV5_15m(d.bars) }));
  console.log(`v6 5m-STEP vs FROZEN v5 (15m) — ${rows.length} NDX days`);
  console.log(`v6 cfg: ${Object.keys(CFG).length ? JSON.stringify(CFG) : '(defaults; add fiveMin=true to enable intra-5m)'}\n`);
  console.log('DATE         v6 O/F/N   v6 floor/term      v5 O/F/N   v5 floor/term');
  console.log('-'.repeat(78));
  const tot = { v6f: 0, v6t: 0, v5f: 0, v5t: 0 }; let wv6 = 0, wv5 = 0;
  for (const r of rows) {
    tot.v6f += r.v6.floor; tot.v6t += r.v6.terminal; tot.v5f += r.v5.floor; tot.v5t += r.v5.terminal;
    if (r.v6.terminal > r.v5.terminal) wv6++; else if (r.v5.terminal > r.v6.terminal) wv5++;
    console.log(r.date.padEnd(12) + `${r.v6.opens}/${r.v6.filled}/${r.v6.naked}`.padEnd(11) + `${money(r.v6.floor)}/${money(r.v6.terminal)}`.padEnd(19) +
      `${r.v5.opens}/${r.v5.filled}/${r.v5.naked}`.padEnd(11) + `${money(r.v5.floor)}/${money(r.v5.terminal)}`);
  }
  console.log('-'.repeat(78));
  console.log(`TOTALS      v6:  ${money(tot.v6f)} / ${money(tot.v6t)}      v5:  ${money(tot.v5f)} / ${money(tot.v5t)}`);
  console.log(`daily terminal wins:  v6 ${wv6}  ·  v5 ${wv5}  ·  ties ${rows.length - wv6 - wv5}`);
}
