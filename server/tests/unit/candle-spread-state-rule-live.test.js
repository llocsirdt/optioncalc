'use strict';
// STATE RULE, LIVE PORT (v30 / v31 / v32, 2026-12-07; simulate-only, opens only). Pins:
//   1) roster: 3 families x 10 / 20 / 40 x (capped, -unc) = 18, cloned from the finished v9 shapes (v9-10, v9-20-cATM,
//      v9-40-cATM); centred on the price at EVERY width (no placement-G field survives, the 10-wide included); every
//      cover / hedge / guard switch absent or off; the shared signal function per family; simulate-only
//   2) the guards a new family must pass: startup contract, simulate-only can never arm, trace, description, ordering
//   3) backtest parity: optsFor = the opens-only option set + stateRule; placement centred on the price
//   4) live gates (trader.processCandleClose through the real buildEngineDeps): the state opens at a marker and is
//      recorded with its trace and tags; nothing between markers; no context -> no open; v30 needs the marker before;
//      v32 opens on a theme where v31 does not; only runs that carry stateCtx see it; nothing but opens ever happens;
//      the day-loss cap refuses (never on -unc)
//   5) the day context (index.stateContext): 20 prior sessions fetched once per trade day, today's candles from the
//      tick's own series, a failed fetch reported and not cached
//   6) the backtest engine on real days (when the dataset is present): opens only at markers, never without the
//      daily history, no covers
//
// Run: node server/tests/run-unit.js state-rule-live
const os = require('os'), path = require('path'), fs = require('fs');
process.env.CANDLE_SPREAD_RUNS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-srl-'));
const store = require('../../src/candle-spread/store');
const trader = require('../../src/candle-spread/trader');
const cs = require('../../src/candle-spread');
const SR = require('../../src/candle-spread/signals/state-rule');
const OO = require('../../src/candle-spread/backtest/opens-only');
const FA = require('../../src/candle-spread/family-about');
const ST = require('../../src/candle-spread/signals/signal-trace');
const ab = require('../../src/candle-spread/analysis-builder');
const E = require('../../src/candle-spread/backtest/backtest-v6-5m');
const { optsFor } = require('../../src/candle-spread/backtest/opts-for');
const bs = require('../../src/candle-spread/bs-pricer');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

const RUNS = cs.buildRuns();
const by = new Map(RUNS.map((r) => [r.variant, r]));
const NEW = RUNS.filter((r) => /^v3[012]-/.test(r.variant));
const KIND = { v30: 'persist3', v31: 'plain7', v32: 'themes7' };
const parentOf = (name) => { const w = /^v3\d-(\d+)/.exec(name)[1]; return by.get(w === '10' ? 'v9-10' : `v9-${w}-cATM`); };

// ── 1) roster ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const want = [];
  for (const f of ['v30', 'v31', 'v32']) for (const w of [10, 20, 40]) want.push(`${f}-${w}`, `${f}-${w}-unc`);
  ok(NEW.length === 18 && want.every((n) => by.has(n)), `18 new variants (${NEW.length}; missing: ${want.filter((n) => !by.has(n)).join(', ')})`);
  ok(RUNS.length === 202, `roster 148 + 18 + 18 (take-profit tents, 2026-12-08) + 18 (agg rows, 2026-12-16) = 202 (${RUNS.length})`);
  ok(cs.STATE_FAMILIES.map((f) => `${f.fam}:${f.kind}`).join() === 'v30:persist3,v31:plain7,v32:themes7', 'v30 = persistence, v31 = plain, v32 = themes');
  const OFF_ABSENT = ['coverGiveUp', 'giveUpPoints', 'stallCoverMin', 'lateFloorAfterMin', 'floorRaise', 'wingConvert', 'flyConvert', 'proactiveCoverFrac',
    'reopenOnCover', 'coverToOpenWait', 'coverLadder', 'floorRatchet', 'trendFloor', 'stackGate', 'openTrendBlock', 'creditCapitalTrigger',
    'continuousCoverMinLockFrac', 'coverGeometry', 'giveUpGeometry', 'natural', 'lockStopFloor', 'openPriceTarget',
    // placement G: none of it — the spread is centred on the price
    'adaptiveGeo', 'maxItmStrikes', 'capFrac', 'minDebitFrac', 'maxOtmStrikes', 'openOverCapBelow', 'openWalkCapFrac'];
  for (const v of NEW) {
    const fam = v.variant.slice(0, 3), p = parentOf(v.variant), unc = /-unc$/.test(v.variant), w = Number(/-(\d+)/.exec(v.variant)[1]);
    ok(!!p, `${v.variant}: parent found`);
    ok(v.signalFn === SR.SIGNALS[KIND[fam]] && v.stateRule === KIND[fam], `${v.variant}: the shared ${KIND[fam]} signal (same function object the backtest runs)`);
    ok(v.opensOnly === true && v.simulateOnly === true && v.dryRun === true, `${v.variant}: opens-only, simulate-only, paper`);
    ok(v.spreadWidth === w && v.spreadShift === 0, `${v.variant}: ${w} wide, centred (shift ${v.spreadShift})`);
    for (const k of OFF_ABSENT) ok(v[k] == null || v[k] === false, `${v.variant}: ${k} off (${JSON.stringify(v[k])})`);
    ok(v.continuousCover === false && v.coverToStack === false && v.floorOffset === false && v.capitalRecapture === false && v.lossTarget == null,
      `${v.variant}: the BASE_RUNS machinery defaults are switched off`);
    ok(v.openLadder === true, `${v.variant}: open walk on`);
    ok(unc ? v.lossMax == null : v.lossMax === p.lossMax && v.lossMax > 0, `${v.variant}: lossMax ${v.lossMax} (${unc ? 'none' : `parent ${p.lossMax}`})`);
    for (const k of ['openRestrikeMin', 'openFallbackUntilMin', 'ladderStepSeconds', 'ladderStepPoints', 'ladderStepDollars', 'bidirectional',
      'enforceLegUniqueness', 'openNeverOtm', 'simOpenFillMinLooks', 'simFillAtLimit'])
      ok(JSON.stringify(v[k]) === JSON.stringify(p[k]), `${v.variant}: ${k} = parent's (${JSON.stringify(v[k])})`);
    for (const k of Object.keys(v)) if (v[k] && typeof v[k] === 'object') ok(v[k] !== p[k], `${v.variant}.${k} not shared by reference`);
  }
  ok(by.get('v30-10').lossMax === 2000 && by.get('v31-20').lossMax === 6500 && by.get('v32-40').lossMax === 7500, 'caps: 10W $2,000, 20W $6,500, 40W $7,500');
  // the 10-wide is the SAME shape as the 20 / 40 (which come from -cATM parents), apart from width and cap
  const shape = (n) => { const v = { ...by.get(n) }; for (const k of ['variant', 'variantLabel', 'spreadWidth', 'lossMax', 'signalFn']) delete v[k]; return JSON.stringify(Object.keys(v).sort()); };
  ok(shape('v31-10') === shape('v31-20') && shape('v31-20') === shape('v31-40'), 'the 10-wide carries exactly the fields the 20 / 40 do');
}

// ── 2) guards ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const v = by.get('v31-20');
  ok(cs.effectiveDryRun(v) === true && cs.fillSourceFor(v) === 'mark', 'simulate-only: paper, fills from the mark');
  ok(/simulate-only/.test(cs.armableReason('v30-10') || ''), 'armableReason refuses a simulate-only variant');
  const deps = cs.buildEngineDeps(v, {});
  ok(deps.dryRun === true && deps.stateRule === 'plain7', 'buildEngineDeps: paper, and the rule is forwarded');
  ok(cs.buildEngineDeps(by.get('v9-20'), {}).stateRule === null, 'other families carry no state rule');
  let threw = null; try { cs.assertDeps(RUNS); } catch (e) { threw = e.message; }
  ok(threw === null, `startup check accepts the roster (${threw})`);
  ok(ST.traceFor('v30-10') === SR.TRACES.persist3 && ST.traceFor('v31-40-unc') === SR.TRACES.plain7 && ST.traceFor('v32-20') === SR.TRACES.themes7, 'signal trace: each family traces its own rule');
  const d = FA.describeVariant('v32-40-unc');
  ok(d && d.family === 'v32' && d.width === 40 && /Uncapped twin/.test(d.suffix) && /None/.test(d.cover), 'family-about: v32-40-unc');
  ok(FA.describeVariant('v30-10') && /10:30/.test(FA.describeVariant('v30-10').open) && FA.describeVariant('v31-20') && /09:45/.test(FA.describeVariant('v31-20').open), 'family-about: v30 and v31 name their markers');
  const names = cs.listVariants().map((x) => x.variant), at = (n) => names.indexOf(n);
  ok(at('v21-40-f60-unc') < at('v30-10') && at('v30-40-unc') < at('v31-10') && at('v31-40-unc') < at('v32-10') && at('v30-10') < at('v30-20') && at('v30-40') < at('v30-10-unc'),
    'listVariants: v30, v31, v32 after v21, widths in order, capped before uncapped');
  const lv = cs.listVariants().find((x) => x.variant === 'v31-20');
  ok(lv.opensOnly === true && lv.simulateOnly === true && lv.about && lv.about.family === 'v31', 'listVariants carries the opens-only / simulate-only facts and the description');
}

// ── 3) backtest parity ──────────────────────────────────────────────────────────────────────────────────────────
{
  const env = { intradayIV: true, hasPx: true, where: 'test', openFillModel: 'ladder', subBarFill: '1m' };
  for (const v of NEW) {
    const p = parentOf(v.variant), unc = /-unc$/.test(v.variant), got = optsFor(v, env);
    ok(got.stateRule === v.stateRule, `${v.variant}: the rule reaches the backtest options`);
    ok(got.openLadder === true && got.openFillModel === 'ladder' && got.perPositionCovers === false && got.coverToStack === false, `${v.variant}: opens-only option set, walk on`);
    ok(unc ? got.lossMax === undefined : got.lossMax === p.lossMax, `${v.variant}: backtest cap`);
    for (const k of ['continuousCover', 'coverLadder', 'coverGiveUp', 'floorRaise', 'wingConvert', 'lossTarget', 'natural']) ok(got[k] === undefined, `${v.variant}: ${k} absent in the backtest`);
    let centred = true;
    for (const S of [20000.3, 20013.7, 21555, 26493]) for (const side of ['bull', 'bear']) {
      const o = got.geo.buildOpen(side, S, 0.01, 0.2), ks = o.legs.map((l) => l.strike);
      if (Math.abs(Math.max(...ks) - Math.min(...ks) - v.spreadWidth) > 1e-9 || Math.abs((ks[0] + ks[1]) / 2 - S) > 5.01) centred = false;
    }
    ok(centred, `${v.variant}: the spread is ${v.spreadWidth} wide and centred on the price (within one 5-point strike)`);
  }
  ok(OO.KEEP.includes('stateRule'), 'the opens-only whitelist lets the rule through');
}

// ── fixtures for the live gates ─────────────────────────────────────────────────────────────────────────────────
const TODAY = '2026-12-04';
function weekdaysBefore(iso, n) { const out = []; const d = new Date(`${iso}T12:00:00Z`); while (out.length < n) { d.setUTCDate(d.getUTCDate() - 1); if (d.getUTCDay() % 6) out.unshift(d.toISOString().slice(0, 10)); } return out; }
const sessions = ({ lastUp = true } = {}) => weekdaysBefore(TODAY, 20).map((date, i) => ({ date, open: 20000, high: 20100, low: 19900, close: ((19 - i) % 2 === 0) === lastUp ? 20100 : 19900 }));
const DAILY = SR.dailyStats(sessions()), DAILY_DN = SR.dailyStats(sessions({ lastUp: false }));   // midline 20000, bands 19800 / 20200
const bars = (open, closes) => { let prev = open; return closes.map((c, i) => { const b = { m: 570 + 5 * i, open: prev, high: Math.max(prev, c), low: Math.min(prev, c), close: c }; prev = c; return b; }); };
const rise = (from, n) => Array.from({ length: n }, (_, i) => from + i);
const nBars = (m) => (m - 570) / 5;
const stateOf = (kind, markMin, daily = DAILY) => {   // NQ day so far, as a state context
  if (kind === 'bull') return { daily, bars: bars(20040, rise(20060, nBars(markMin))), markMin };
  if (kind === 'bear') return { daily, bars: bars(19990, rise(19960, nBars(markMin)).map((x, i) => 19960 - i)), markMin };
  if (kind === 'mixed') return { daily, bars: bars(20080, rise(20050, nBars(markMin))), markMin };       // above the midline, red
  return kind;
};
const TAU = 3 / (24 * 365);
const legFor = (U) => (type, strike) => { const mid = bs.bsPrice(type, U, strike, TAU, 0.2); return { mid: Math.round(mid * 100) / 100, symbol: `NDX_${type}${strike}`, bid: Math.round((mid - 0.05) * 100) / 100, ask: Math.round((mid + 0.05) * 100) / 100 }; };
const C = (close) => ({ open: close, high: close + 1, low: close - 1, close, bblower: close - 100, bbupper: close + 100, bbmiddle: close, ema: close - 50 });
const A0 = { '1m': C(22000), '5m': C(22000), '15m': C(22000), '60m': C(22000) };
const placeOrder = async () => ({ status: 'simulated', filled: true });
let clock = Date.UTC(2026, 11, 4, 14, 40);   // 09:40 ET (December: UTC-5)
const cfgOf = (variant, extra) => { const r = { ...by.get(variant), expiration: TODAY, captureChain: false, ...(extra || {}) }; delete r.signalFn; return r; };
async function step(rec, run, U, stateCtx, opt = {}) {
  clock += opt.advanceMs != null ? opt.advanceMs : 5 * 60000;
  const d = new Date(clock), et = `${String(d.getUTCHours() - 5).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  const candle = { timeEST: `12/04 ${et}`, datetime: clock, open: U, high: U + 1, low: U - 1, close: U };
  const deps = cs.buildEngineDeps(run, { getLeg: legFor(U), placeOrder, A: opt.A || A0, priorA: null, underlying: U, isFifteen: true, nowMs: clock,
    ...(stateCtx !== undefined ? { stateCtx } : {}), ...(opt.signalFn ? { signalFn: opt.signalFn } : {}) });
  const r = await trader.processCandleClose(rec, candle, null, deps);
  return { acts: r.decisions.map((x) => x.action), dec: r.decisions, ev: rec.events[rec.events.length - 1] };
}
const filledN = (rec, side) => rec.state.positions.filter((p) => p.filled && (!side || p.side === side)).length;

(async () => {
  // ── 4) live gates ─────────────────────────────────────────────────────────────────────────────────────────────
  {
    const run = by.get('v31-20'), rec = store.initRun(cfgOf('v31-20'), TODAY);
    const s1 = await step(rec, run, 22003, stateOf('bull', 585));
    ok(s1.acts.includes('open') && rec.state.pendingOpenId, `v31: the bull state at 09:45 opens (${s1.acts.join(',')})`);
    const pos = rec.state.positions[0], ks = pos.legs.map((l) => l.strike);
    ok(pos.side === 'bull' && pos.legs.every((l) => l.type === 'C'), 'a bull call spread');
    ok(Math.abs(Math.max(...ks) - Math.min(...ks) - 20) < 1e-9 && Math.abs((ks[0] + ks[1]) / 2 - 22003) <= 5.01, `20 wide and centred on the NDX price (${ks.join('/')} around 22003)`);
    ok(s1.ev.signal && s1.ev.signal.reason === 'state-bull', `the candle records the reason (${s1.ev.signal && s1.ev.signal.reason})`);
    const tr = s1.ev.signal.trace;
    ok(tr && tr.family === 'state-rule' && tr.kind === 'plain7' && tr.fired === 'state-bull' && tr.triggers.length === 2, 'the candle records the state trace (both triggers, fired = bull)');
    ok(tr.inputs.midline === 20000 && tr.inputs.mark === '09:45' && tr.tags.state === 'bull' && tr.tags.heldMarkers === 0, 'the trace carries the midline, the mark and the tags');
    const s2 = await step(rec, run, 22003, stateOf('bull', 590));
    ok(!s2.acts.includes('open') && s2.ev.signal.reason === 'state-not-a-marker', `nothing between markers (${s2.acts.join(',')}; ${s2.ev.signal.reason})`);
    ok(filledN(rec, 'bull') === 1, 'the open fills on a later look');
    const s3 = await step(rec, run, 22003, stateOf('mixed', 600));
    ok(!s3.acts.includes('open') && s3.ev.signal.reason === 'state-neither', 'above the midline but red -> nothing');
    const s4 = await step(rec, run, 22030, stateOf('bear', 630));
    const bear = rec.state.positions.find((p) => p.side === 'bear');
    ok(s4.acts.includes('open') && bear && bear.legs.every((l) => l.type === 'P') && s4.ev.signal.reason === 'state-bear', 'the bear state opens a bear put spread');
  }
  // no context -> no open, and the record says why
  {
    const run = by.get('v31-20'), rec = store.initRun(cfgOf('v31-20', { variant: 'v31-20-nc' }), TODAY);
    const s = await step(rec, run, 22003, { error: 'only 12 prior sessions (need 20)' });
    ok(!s.acts.includes('open') && s.ev.signal.reason === 'state-no-context' && /12 prior sessions/.test(s.ev.signal.trace.inputs.problem), 'a missing day context opens nothing and is recorded with its reason');
    const s2 = await step(rec, run, 22003, undefined);
    ok(!s2.acts.includes('open') && s2.ev.signal.reason === 'state-no-context', 'no context passed at all -> the same');
  }
  // v30: only when the marker before agreed
  {
    const run = by.get('v30-20'), rec = store.initRun(cfgOf('v30-20'), TODAY);
    const a = await step(rec, run, 22003, stateOf('bull', 600));
    ok(!a.acts.includes('open') && a.ev.signal.reason === 'state-not-a-marker', 'v30: 10:00 is not one of its markers');
    const fresh = { daily: DAILY, bars: bars(20040, rise(20060, nBars(630)).map((x, i) => (i === nBars(600) - 1 ? 20030 : x))), markMin: 630 };   // at 10:00 the price was under the open
    const b = await step(rec, run, 22003, fresh);
    ok(!b.acts.includes('open') && b.ev.signal.reason === 'state-bull-fresh', `v30: a state that was not there at 10:00 does not open (${b.ev.signal.reason})`);
    const c = await step(rec, run, 22003, stateOf('bull', 630));
    ok(c.acts.includes('open') && c.ev.signal.reason === 'state-bull-held' && c.ev.signal.trace.tags.heldMarkers === 2, 'v30: bull at 10:00 and 10:30 -> opens, held 2 markers');
  }
  // v32: a theme opens where the plain rule does not; the EMA comes from A
  {
    const dip = { daily: DAILY, bars: bars(20040, [...rise(20080, 12), ...Array(6).fill(20030)]), markMin: 660 };   // green-above first hour, now under the open
    const r32 = store.initRun(cfgOf('v32-20'), TODAY), r31 = store.initRun(cfgOf('v31-20', { variant: 'v31-20-dip' }), TODAY);
    const t = await step(r32, by.get('v32-20'), 22003, dip), p = await step(r31, by.get('v31-20'), 22003, dip);
    ok(t.acts.includes('open') && t.ev.signal.reason === 'theme-dip-after-green-hour' && !p.acts.includes('open'), 'v32: the dip theme opens a bull; v31 opens nothing on the same candle');
    const calm = { daily: DAILY, bars: bars(20040, rise(20080, 18)), markMin: 660 };
    const r2 = store.initRun(cfgOf('v32-20', { variant: 'v32-20-ema' }), TODAY);
    const lo = await step(r2, by.get('v32-20'), 22003, calm, { A: { ...A0, '5m': { ...C(22000), ema: 20050 } } });
    ok(!lo.acts.includes('open') && lo.ev.signal.reason === 'theme-none', 'v32: above the 5m 9-EMA, the average and the open -> no dip');
    const hi = await step(r2, by.get('v32-20'), 22003, calm, { A: { ...A0, '5m': { ...C(22000), ema: 20150 } } });
    ok(hi.acts.includes('open') && hi.ev.signal.reason === 'theme-dip-after-green-hour', 'v32: at/under the 5m 9-EMA from the live analysis -> the dip theme');
    const r3 = store.initRun(cfgOf('v32-20', { variant: 'v32-20-dn' }), TODAY);
    const dn = await step(r3, by.get('v32-20'), 22003, { daily: DAILY_DN, bars: bars(19950, rise(20060, nBars(585))), markMin: 585 });
    ok(dn.acts.includes('open') && dn.ev.signal.reason === 'theme-bull-after-down-close', 'v32: bull state after a down close opens at 09:45');
  }
  // only runs that carry a state context hand one to the signal
  {
    let seen = [];
    const spy = (A, p, ctx) => { seen.push(Object.prototype.hasOwnProperty.call(ctx, 'state') ? ctx.state : 'absent'); return { openSide: null, reason: 'spy' }; };
    const r9 = store.initRun(cfgOf('v9-20', { variant: 'v9-20-spy' }), TODAY), r31 = store.initRun(cfgOf('v31-20', { variant: 'v31-20-spy' }), TODAY);
    await step(r9, by.get('v9-20'), 22003, undefined, { signalFn: spy });
    const ctx = stateOf('bull', 585);
    await step(r31, by.get('v31-20'), 22003, ctx, { signalFn: spy });
    ok(seen[0] === 'absent' && seen[1] === ctx, 'the signal context has `state` only when the run was given one');
  }
  // nothing but opens, ever
  {
    const run = by.get('v31-20'), rec = store.initRun(cfgOf('v31-20', { variant: 'v31-20-x' }), TODAY), all = [];
    let s = await step(rec, run, 22003, stateOf('bull', 585)); all.push(...s.acts);
    s = await step(rec, run, 22003, stateOf('bull', 590)); all.push(...s.acts);   // the second look: the open fills
    for (let i = 0; i < 14; i++) { s = await step(rec, run, 22003 + 15 * (i + 1), stateOf('bull', 590)); all.push(...s.acts); }   // runs deep in the money, off-marker
    const bad = all.filter((a) => /cover|hedge|raise|wing|fly|offset|give|stall|c2o|reopen|lock|late|ratchet|trend-floor/.test(a));
    ok(bad.length === 0, `no cover / hedge / guard action, ever (${[...new Set(bad)].join(',')})`);
    ok(filledN(rec) === 1 && rec.state.positions.every((p) => !p.pendingCover && !p.covered && !p.hedge), 'the book holds only the uncovered open');
  }
  // the day-loss cap: a capped 10-wide takes what fits in $2,000; the uncapped twin takes every marker
  for (const [variant, capped] of [['v31-10', true], ['v31-10-unc', false]]) {
    const run = by.get(variant), rec = store.initRun(cfgOf(variant, { variant: `${variant}-cap` }), TODAY);
    let refused = null, opens = 0, U = 22003;
    for (const m of SR.MARKERS) {
      const s = await step(rec, run, U, stateOf('bull', m));
      if (s.acts.includes('open')) opens++;
      const g = s.dec.find((x) => x.action === 'open-skip-governor'); if (g && !refused) refused = g;
      await step(rec, run, U, stateOf('bull', m + 5));   // off-marker look: lets the open fill, freeing the slot
      U += 15;
    }
    if (capped) {
      ok(refused && refused.projectedFloor < -run.lossMax && refused.lossMax === 2000, `${variant}: the cap refuses the open that would take the floor through $2,000 (${refused && refused.projectedFloor})`);
      ok(opens >= 3 && opens < 7 && filledN(rec) === opens, `${variant}: ${opens} of 7 markers fit under the cap`);
    } else ok(!refused && opens === 7 && filledN(rec) === 7, `${variant}: no cap, every marker opens (${opens})`);
  }

  // ── 5) the day context ────────────────────────────────────────────────────────────────────────────────────────
  {
    const et = (iso, m) => Date.parse(`${iso}T00:00:00Z`) + 5 * 3600e3 + m * 60000;   // December: ET = UTC-5
    const c30 = [];
    for (const [i, date] of weekdaysBefore(TODAY, 25).entries()) for (let m = 480; m <= 990; m += 30) {
      const rth = m >= 570 && m < 960, px = rth ? (i % 2 ? 20100 : 19900) : 55555;
      c30.push({ datetime: et(date, m), open: px, high: px + 100, low: px - 100, close: px });
    }
    for (let m = 480; m <= 600; m += 30) c30.push({ datetime: et(TODAY, m), open: 31000, high: 31001, low: 30999, close: 31000 });   // today's own bars must not count
    const raw1m = [];
    for (let m = 540; m < 605; m++) raw1m.push({ datetime: et(TODAY, m), open: 20050, high: 20061, low: 20049, close: 20060 });
    const series = ab.buildSeries(raw1m), T = et(TODAY, 600);
    let calls = 0, mode = 'ok', asked = null;
    cs._resetStateContext();
    cs._setDeps({ getMinuteBars: async (sym, o) => { calls++; asked = { sym, ...o }; if (mode === 'fail') throw new Error('schwab 503'); if (mode === 'thin') return c30.slice(0, 200); return c30; } });
    const ctx = await cs._stateContext('/NQ', series, T);
    ok(asked.sym === '/NQ' && asked.frequency === 30 && asked.days >= 30 && asked.endDate === T, `asks for ~45 days of 30-minute bars of the signal symbol, ending now (${JSON.stringify(asked)})`);
    ok(ctx.daily && Math.abs(ctx.daily.mid - 20000) < 1e-9 && ctx.daily.prevClose === 19900 && ctx.daily.asOf === '2026-12-03', `daily stats from the 20 sessions before today (midline ${ctx.daily && ctx.daily.mid}, prior close ${ctx.daily && ctx.daily.prevClose})`);
    ok(ctx.markMin === 600 && ctx.bars.map((b) => b.m).join() === '570,575,580,585,590,595', `today's completed regular candles from the tick's series (${ctx.bars.map((b) => b.m).join()})`);
    ok(SR.contextProblem(ctx) === null && SR.SIGNALS.plain7(A0, null, { state: ctx }).openSide === 'bull', 'the context is usable: above the midline and green -> bull');
    await cs._stateContext('/NQ', series, T + 5 * 60000);
    ok(calls === 1, `the daily history is fetched once per trade day (${calls})`);
    await cs._stateContext('/NQ', series, T + 864e5 * 3);   // the next trading day (Monday)
    ok(calls === 2, 'a new trade day fetches again');
    let st = null; try { st = cs.status().stateContext; } catch (e) { st = { threw: e.message }; }
    ok(st && st.ok !== undefined && st.symbol === '/NQ', `status() publishes the context (${JSON.stringify(st).slice(0, 120)})`);
    cs._resetStateContext(); mode = 'fail';
    const bad = await cs._stateContext('/NQ', series, T);
    ok(bad.error === 'schwab 503' && SR.SIGNALS.plain7(A0, null, { state: bad }).reason === 'state-no-context', 'a failed fetch is reported and the signal stands down');
    mode = 'ok';
    const again = await cs._stateContext('/NQ', series, T);
    ok(again.daily && !again.error, 'the failure was not cached: the next tick fetches and recovers');
    cs._resetStateContext(); mode = 'thin';
    const thin = await cs._stateContext('/NQ', series, T);
    ok(/prior sessions/.test(thin.error || ''), `too little history is refused with the count (${thin.error})`);
    cs._resetStateContext(); cs._setDeps({});
    const nodep = await cs._stateContext('/NQ', series, T);
    ok(/getMinuteBars/.test(nodep.error || ''), 'a missing fetcher is reported, not thrown');
    cs._resetStateContext();
  }

  // ── 6) the backtest engine on real days, when the dataset is present ──────────────────────────────────────────
  const DIR = path.join(__dirname, '../../../tests/backtest/backtest-data-5m-combined');
  if (fs.existsSync(DIR)) {
    const days = E.load5mDays(DIR).slice(-45);
    const etMin = (ms) => SR.etOf(ms).min, sess = [], daily = new Map();
    for (const d of days) {
      const rb = d.bars.find((b) => { const m = etMin(b.dt); return m >= 570 && m < 960; }); if (!rb) continue;
      const iso = SR.etOf(rb.dt).date; daily.set(d, SR.dailyFor(sess, iso)); const s = SR.sessionOfDayBars(iso, d.bars); if (s) sess.push(s);
    }
    const env = { intradayIV: true, hasPx: days.some((d) => d.bars.some((b) => b.px)), where: 'test', openFillModel: 'ladder', subBarFill: '1m' };
    const wrap = (v) => (A, p, ctx) => v.signalFn(A, p, { ...ctx, cfg: v.signalCfg || {} });
    const use = days.filter((d) => daily.get(d)).slice(-12);
    ok(use.length >= 8, `enough recent days with 20 sessions behind them (${use.length})`);
    const tot = { v30: 0, v31: 0, v32: 0 };
    for (const d of use) for (const fam of ['v30', 'v31', 'v32']) {
      const v = by.get(`${fam}-20-unc`), o = optsFor(v, env);
      const r = E.runDay5m(d.bars, wrap(v), { ...o, stateDaily: daily.get(d) }), none = E.runDay5m(d.bars, wrap(v), o);
      tot[fam] += r.opens;
      ok(r.filled === 0 && r.opens === r.openLadder.filled, `${fam} ${d.date}: opens only, no cover fills`);
      ok(r.opens <= (fam === 'v30' ? 3 : 7), `${fam} ${d.date}: at most ${fam === 'v30' ? 3 : 7} opens (${r.opens})`);
      ok(none.opens === 0, `${fam} ${d.date}: without the daily history the signal opens nothing`);
    }
    ok(tot.v31 > 0 && tot.v30 <= tot.v31, `the rule trades on real days (v31 ${tot.v31} opens, v30 ${tot.v30}, v32 ${tot.v32} over ${use.length} days)`);
  } else console.log('  (backtest dataset not present: engine-on-real-days section skipped)');

  console.log(`state rule live: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
