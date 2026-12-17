'use strict';
// TAKE-PROFIT TENT (v30tp / v31tp / v32tp, 2026-12-08; simulate-only). User: no position is ever CLOSED — a same-day
// close can trip day-trade limits on the funds — so profit is taken by OFFSETTING with the tent (an opening trade).
// The family is the state-rule parent plus ONE resting tent per open, priced to lock 30% of the width. Pins:
//   1) roster: a full copy of v30 / v31 / v32 (10 / 20 / 40, capped and -unc) = 18; each differs from its parent in
//      the lock fields and nothing else; lock 0.30, tent geometry; simulate-only
//   2) guards: startup contract, trace = the parent's signal, description, ordering, the lock reaches the live deps
//   3) backtest options: the opens-only set + exactly the resting tent's options; a half-configured lock is refused
//   4) live (trader.processCandleClose through the real buildEngineDeps): the tent rests on the open's short strike at
//      width - open cost - 0.30 x width from the moment the open fills; it fills only after two looks at or through
//      its price, AT its price; the pair then pays 30% of the width in both tails and 130% on the shared strike;
//      the order never moves; NOTHING IS EVER SOLD TO CLOSE (every order leg is an opening instruction and the open's
//      legs stay on the book); a price that never gets there leaves the open uncovered; the parent places no cover
//   5) the backtest engine on real days (when the dataset is present): the parent's opens, one continuous cover per
//      open and no other cover source, every fill locks exactly 30% of the width, no give-up / stall / ladder
//
// Run: node server/tests/run-unit.js take-profit-tent
const os = require('os'), path = require('path'), fs = require('fs');
process.env.CANDLE_SPREAD_RUNS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-tpt-'));
const store = require('../../src/candle-spread/store');
const trader = require('../../src/candle-spread/trader');
const cs = require('../../src/candle-spread');
const SR = require('../../src/candle-spread/signals/state-rule');
const OO = require('../../src/candle-spread/backtest/opens-only');
const FA = require('../../src/candle-spread/family-about');
const ST = require('../../src/candle-spread/signals/signal-trace');
const RC = require('../../src/candle-spread/risk-curve');
const E = require('../../src/candle-spread/backtest/backtest-v6-5m');
const { optsFor } = require('../../src/candle-spread/backtest/opts-for');
const bs = require('../../src/candle-spread/bs-pricer');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

const RUNS = cs.buildRuns();
const by = new Map(RUNS.map((r) => [r.variant, r]));
const TP = RUNS.filter((r) => /^v3[012]tp-/.test(r.variant));
const parentOf = (name) => by.get(name.replace('tp-', '-'));
const LOCK = 0.30;
const LOCK_FIELDS = ['lockCover', 'continuousCover', 'continuousCoverMinLockFrac', 'coverGeometry', 'coverFillThroughTicks'];

// ── 1) roster ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const want = [];
  for (const f of ['v30tp', 'v31tp', 'v32tp']) for (const w of [10, 20, 40]) want.push(`${f}-${w}`, `${f}-${w}-unc`);
  ok(TP.length === 18 && want.every((n) => by.has(n)), `18 take-profit tent variants (${TP.length}; missing: ${want.filter((n) => !by.has(n)).join(', ')})`);
  ok(RUNS.length === 202, `roster 166 + 18 + 18 (agg rows, 2026-12-16) = 202 (${RUNS.length})`);
  ok(cs.STATE_LOCKS.length === 1 && cs.STATE_LOCKS[0].tag === 'tp' && cs.STATE_LOCKS[0].lock === LOCK, 'one lock family: tp, 30% of the width');
  for (const v of TP) {
    const p = parentOf(v.variant);
    ok(!!p && /^v3[012]-/.test(p.variant), `${v.variant}: parent ${p && p.variant}`);
    ok(v.lockCover === true && v.continuousCover === true && v.continuousCoverMinLockFrac === LOCK && v.coverGeometry === 'tent' && v.coverFillThroughTicks === 1,
      `${v.variant}: the resting tent, lock ${v.continuousCoverMinLockFrac}, one tick through`);
    ok(v.opensOnly === true && v.simulateOnly === true && v.dryRun === true, `${v.variant}: opens-only base, simulate-only, paper`);
    ok(v.signalFn === p.signalFn && v.stateRule === p.stateRule, `${v.variant}: the parent's signal (same function object)`);
    // the parent in every other field
    const strip = (x) => { const o = { ...x }; for (const k of ['variant', 'variantLabel', ...LOCK_FIELDS]) delete o[k]; return JSON.stringify(Object.keys(o).sort().map((k) => [k, typeof o[k] === 'function' ? 'fn' : o[k]])); };
    ok(strip(v) === strip(p), `${v.variant}: identical to ${p.variant} apart from the lock fields`);
    ok(p.continuousCover === false && p.lockCover === undefined && p.continuousCoverMinLockFrac === undefined, `${p.variant}: the parent stays opens-only`);
    for (const k of ['coverLadder', 'coverGiveUp', 'stallCoverMin', 'proactiveCoverFrac', 'reopenOnCover', 'coverRangeInside', 'coverRangeBeyond', 'coverStartK', 'giveUpGeometry',
      'floorRaise', 'wingConvert', 'flyConvert', 'coverToOpenWait', 'lateFloorAfterMin', 'creditCapitalTrigger', 'minLockRamp', 'coverPriceMode'])
      ok(v[k] == null || v[k] === false, `${v.variant}: ${k} off (${JSON.stringify(v[k])})`);
    ok(v.coverToStack === false && v.capitalRecapture === false && v.floorOffset === false && v.lossTarget == null, `${v.variant}: no stack locks, recapture, offsets or loss target`);
    ok(/take-profit tent/.test(v.variantLabel) && !/opens only/.test(v.variantLabel), `${v.variant}: label says what it does (${v.variantLabel})`);
  }
}

// ── 2) guards ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  let threw = null; try { cs.assertDeps(RUNS); } catch (e) { threw = e.message; }
  ok(threw === null, `startup check accepts the roster (${threw})`);
  const d = cs.buildEngineDeps(by.get('v31tp-20'), {}), dp = cs.buildEngineDeps(by.get('v31-20'), {});
  ok(d.continuousCover === true && d.continuousCoverMinLockFrac === LOCK && d.dryRun === true, 'live deps: the resting tent and its lock reach the trader, paper');
  ok(dp.continuousCover === false && dp.continuousCoverMinLockFrac === undefined, 'live deps: the parent has no cover');
  ok(!('lockCover' in d), 'lockCover is a roster marker for the backtest options, not a live setting');
  ok(!d.coverLadder && !d.coverGiveUp && d.stallCoverMin == null && d.proactiveCoverFrac == null && d.coverToStack === false, 'live deps: nothing that could move or replace the tent');
  ok(/simulate-only/.test(cs.armableReason('v30tp-10') || ''), 'a simulate-only variant can never be armed');
  ok(cs.effectiveDryRun(by.get('v32tp-40')) === true && cs.fillSourceFor(by.get('v32tp-40')) === 'mark', 'paper, fills from the mark');
  ok(ST.traceFor('v30tp-10') === SR.TRACES.persist3 && ST.traceFor('v31tp-40-unc') === SR.TRACES.plain7 && ST.traceFor('v32tp-20') === SR.TRACES.themes7, 'signal trace: the parent\'s rule');
  const a = FA.describeVariant('v31tp-20-unc');
  ok(a && a.family === 'v31tp' && a.width === 20 && /never by closing/.test(a.what) && /locks 30%/.test(a.what) && /Uncapped twin/.test(a.suffix) && /opening\s+trade/.test(a.cover.replace(/\s+/g, ' ')), 'family-about: v31tp-20-unc');
  ok(['v30tp', 'v31tp', 'v32tp'].every((f) => FA.FAMILY[f] && /take-profit tent/.test(FA.FAMILY[f].name)), 'family-about: all three described');
  const names = cs.listVariants().map((x) => x.variant), at = (n) => names.indexOf(n);
  ok(at('v30-40-unc') < at('v30tp-10') && at('v30tp-40-unc') < at('v31-10') && at('v31tp-40-unc') < at('v32-10') && at('v32-40-unc') < at('v32tp-10') && at('v32tp-10') < at('v32tp-10-unc'),
    'listVariants: each tent family follows its parent');
}

// ── 3) backtest options ─────────────────────────────────────────────────────────────────────────────────────────
{
  const env = { intradayIV: true, hasPx: true, where: 'test', openFillModel: 'ladder', subBarFill: '1m' };
  for (const v of TP) {
    const o = optsFor(v, env), po = optsFor(parentOf(v.variant), env);
    ok(o.lockCover === true && o.continuousCover === true && o.continuousCoverMinLockFrac === LOCK && o.coverGeometry === 'tent', `${v.variant}: the resting tent reaches the backtest`);
    ok(o.fillThroughTicksCover === 1 && o.coverFillAtResting === true && o.coverNeverLower === true && o.simFillAtLimit === true, `${v.variant}: one tick through, booked at the resting price, never walked down`);
    ok(o.perPositionCovers === undefined && o.coverToStack === false && po.perPositionCovers === false, `${v.variant}: per-position covers on for the tent only (the parent has them off)`);
    const extra = Object.keys(o).filter((k) => !(k in po)).sort().join(), gone = Object.keys(po).filter((k) => !(k in o)).join();
    ok(extra === [...OO.LOCK_KEEP, 'lockCover'].sort().join() && gone === 'perPositionCovers', `${v.variant}: parent options + the tent's (${extra}; dropped ${gone})`);
    for (const k of Object.keys(po)) if (k !== 'perPositionCovers' && k !== 'geo' && k !== 'priceOf') ok(JSON.stringify(o[k]) === JSON.stringify(po[k]), `${v.variant}: ${k} = parent's`);
    for (const k of ['coverLadder', 'coverGiveUp', 'stallCoverMin', 'proactiveCoverFrac', 'reopenOnCover', 'coverRangeInside', 'coverStartK', 'floorRaise', 'wingConvert', 'lossTarget', 'recaptureAlternate', 'coverPriceMode', 'minLockRamp'])
      ok(o[k] === undefined, `${v.variant}: ${k} absent in the backtest`);
  }
  const base = optsFor(by.get('v9-20'), env);
  let e1 = null, e2 = null;
  try { OO.opensOnlyOpts({ ...base, continuousCover: false }, { lockCover: true }); } catch (e) { e1 = e.message; }
  try { OO.opensOnlyOpts({ ...base, continuousCoverMinLockFrac: 0 }, { lockCover: true }); } catch (e) { e2 = e.message; }
  ok(/lockCover needs/.test(e1 || '') && /lockCover needs/.test(e2 || ''), 'a lock without a cover, or with no lock price, is refused');
  const plain = OO.opensOnlyOpts(base, { capped: true });
  ok(plain.perPositionCovers === false && plain.continuousCover === undefined && plain.lockCover === undefined, 'without lockCover the opens-only set is unchanged');
  ok(OO.LOCK_KEEP.includes('continuousCoverMinLockFrac') && !OO.KEEP.includes('continuousCover'), 'the tent\'s options live in LOCK_KEEP, not in the opens-only whitelist');
}

// ── fixtures for the live gates (as candle-spread-state-rule-live) ──────────────────────────────────────────────
const TODAY = '2026-12-04';
function weekdaysBefore(iso, n) { const out = []; const d = new Date(`${iso}T12:00:00Z`); while (out.length < n) { d.setUTCDate(d.getUTCDate() - 1); if (d.getUTCDay() % 6) out.unshift(d.toISOString().slice(0, 10)); } return out; }
const DAILY = SR.dailyStats(weekdaysBefore(TODAY, 20).map((date, i) => ({ date, open: 20000, high: 20100, low: 19900, close: (19 - i) % 2 === 0 ? 20100 : 19900 })));   // midline 20000
const bars = (open, closes) => { let prev = open; return closes.map((c, i) => { const b = { m: 570 + 5 * i, open: prev, high: Math.max(prev, c), low: Math.min(prev, c), close: c }; prev = c; return b; }); };
const nBars = (m) => (m - 570) / 5;
const stateOf = (kind, markMin) => (kind === 'bull'
  ? { daily: DAILY, bars: bars(20040, Array.from({ length: nBars(markMin) }, (_, i) => 20060 + i)), markMin }
  : { daily: DAILY, bars: bars(19990, Array.from({ length: nBars(markMin) }, (_, i) => 19960 - i)), markMin });
const TAU = 3 / (24 * 365);
const legFor = (U) => (type, strike) => { const mid = bs.bsPrice(type, U, strike, TAU, 0.2); return { mid: Math.round(mid * 100) / 100, symbol: `NDX_${type}${strike}`, bid: Math.round((mid - 0.05) * 100) / 100, ask: Math.round((mid + 0.05) * 100) / 100 }; };
const C = (close) => ({ open: close, high: close + 1, low: close - 1, close, bblower: close - 100, bbupper: close + 100, bbmiddle: close, ema: close - 50 });
const A0 = { '1m': C(22000), '5m': C(22000), '15m': C(22000), '60m': C(22000) };
let clock = 0, sent = [];
const placeOrder = async (payload, meta) => { sent.push({ payload, meta }); return { status: 'simulated', filled: true }; };
const cfgOf = (variant, tag) => { const r = { ...by.get(variant), expiration: TODAY, captureChain: false, variant: `${variant}-${tag}` }; delete r.signalFn; return r; };
async function step(rec, run, U, stateCtx) {
  clock += 5 * 60000;
  const d = new Date(clock), et = `${String(d.getUTCHours() - 5).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  const candle = { timeEST: `12/04 ${et}`, datetime: clock, open: U, high: U + 1, low: U - 1, close: U };
  const deps = cs.buildEngineDeps(run, { getLeg: legFor(U), placeOrder, A: A0, priorA: null, underlying: U, isFifteen: true, nowMs: clock, stateCtx });
  const r = await trader.processCandleClose(rec, candle, null, deps);
  return r.decisions.map((x) => x.action);
}
// one marker (09:45) then non-marker candles, so the book holds exactly one open
async function play(variant, kind, tag, prices) {
  clock = Date.UTC(2026, 11, 4, 14, 40); sent = [];
  const run = by.get(variant), rec = store.initRun(cfgOf(variant, tag), TODAY), acts = [];
  for (let i = 0; i < prices.length; i++) acts.push(await step(rec, run, prices[i], stateOf(kind, i === 0 ? 585 : 590)));
  return { rec, acts, pos: rec.state.positions[0], sent: sent.slice() };
}
const str = (legs) => (legs || []).map((l) => `${l.side[0]}${l.type}${l.strike}`).join(' ');
const floorOf = (rec) => RC.bookFloor(rec.state.positions.filter((p) => p.filled), null, 10);
const pnlAt = (rec, S) => RC.bookPnl(rec.state.positions.filter((p) => p.filled), S);

(async () => {
  // ── 4) live ───────────────────────────────────────────────────────────────────────────────────────────────────
  // bull, 20 wide: the open, the tent resting behind it, two looks, the fill, and the pair's payoff
  {
    const a = await play('v31tp-20', 'bull', 'a', [22003, 22003]);
    const pos = a.pos, W = 20;
    ok(pos && pos.filled && pos.side === 'bull' && str(pos.legs) === 'lC21990 sC22010', `the open: a bull call spread centred on the price (${str(pos && pos.legs)})`);
    ok(a.acts[1].includes('cover-rest') && pos.pendingCover, `the tent rests as soon as the open fills (${a.acts[1].join(',')})`);
    const pc = pos.pendingCover;
    ok(str(pc.legs) === 'sP22010 lP22030', `the tent: the opposite spread on the open's short strike (${str(pc.legs)})`);
    ok(near(pc.target, W - pos.limit - LOCK * W) && near(pc.target, 3.7), `its limit = width - open cost - 30% of width (${pc.target})`);
    ok(pos.covered === false && near(floorOf(a.rec), -pos.limit * 100), 'until it fills the open is at risk for its whole cost');

    const b = await play('v31tp-20', 'bull', 'b', [22003, 22003, 22003, 22060, 22130, 22130, 22130, 21900, 21900]);
    const p = b.pos, flat = b.acts.flat();
    ok(!b.acts[3].some((x) => /cover-(dwell|fill)/.test(x)) && b.acts[4].includes('cover-dwell') && !b.acts[4].includes('cover-fill'), 'one look through its price is not a fill');
    ok(b.acts[5].includes('cover-fill') && p.covered === true && p.pendingCover == null, 'the second look fills it');
    ok(near(p.coverLimit, 3.7) && str(p.coverLegs) === 'sP22010 lP22030', `booked AT its resting price, on the strikes it rested on (${p.coverLimit}, ${str(p.coverLegs)})`);
    ok(near(floorOf(b.rec), LOCK * W * 100), `the pair's floor is 30% of the width (${floorOf(b.rec)})`);
    ok(near(pnlAt(b.rec, 21800), 600) && near(pnlAt(b.rec, 22300), 600) && near(pnlAt(b.rec, 22010), 2600), 'pays $600 in both tails and $2,600 on the shared strike');
    ok(near(b.rec.state.cashDeployed, (p.limit + p.coverLimit) * 100), `cash out = both debits (${b.rec.state.cashDeployed})`);
    // NOTHING IS CLOSED
    ok(str(p.legs) === 'lC21990 sC22010' && b.rec.state.positions.length === 1, 'the open\'s legs are still on the book');
    const ins = b.sent.flatMap((o) => (o.payload.orderLegCollection || []).map((l) => l.instruction));
    ok(b.sent.length === 2 && ins.length === 4 && ins.every((x) => x === 'BUY_TO_OPEN' || x === 'SELL_TO_OPEN'), `two orders, every leg an OPENING instruction (${ins.join(',')})`);
    ok(b.sent[0].meta.kind === 'open' && /cover/.test(b.sent[1].meta.kind) && b.sent[1].meta.net !== 'CREDIT' && near(b.sent[1].meta.limit, 3.7), 'the open, then the tent as a debit at its lock price');
    ok(!flat.some((x) => /close|exit|sell-to-close|cover-reprice|cover-giveup|giveup|cover-restrike|reopen|cover-stall|raise|wing|fly/i.test(x)), `no close, reprice, give-up, re-strike, reopen or hedge, ever (${[...new Set(flat)].join(',')})`);
    ok(near(floorOf(b.rec), 600) && b.acts[7].every((x) => x === 'neutral'), 'a reversal after the lock changes nothing');
  }
  // the order never moves, and a price that never gets there leaves the open uncovered
  {
    const c = await play('v31tp-20', 'bull', 'c', [22003, 22003, 22003, 22060, 22060, 21900, 21900, 21950, 22060, 22060]);
    const p = c.pos, flat = c.acts.flat();
    ok(p.covered === false && p.pendingCover && near(p.pendingCover.target, 3.7) && str(p.pendingCover.legs) === 'sP22010 lP22030', 'not reached: still resting, same price, same strikes');
    ok(!flat.some((x) => /cover-(fill|reprice|giveup|restrike|concede)|giveup/.test(x)), `the tent is never repriced or given up (${[...new Set(flat)].join(',')})`);
    ok(c.sent.length === 2 && near(floorOf(c.rec), -p.limit * 100), 'one open, one resting tent, the open still at risk');
  }
  // bear: the mirror
  {
    const d = await play('v31tp-20', 'bear', 'd', [22003, 22003, 22003, 21940, 21870, 21870, 21870, 22100]);
    const p = d.pos;
    ok(p.side === 'bear' && str(p.legs) === 'lP22010 sP21990' && str(p.coverLegs) === 'sC21990 lC21970', `bear: the tent is a call spread under the open's short strike (${str(p.coverLegs)})`);
    ok(p.covered && near(p.coverLimit, 20 - p.limit - 6) && near(floorOf(d.rec), 600) && near(pnlAt(d.rec, 21990), 2600), `bear: locks $600, peaks on the shared strike (${p.coverLimit})`);
  }
  // every width locks 30% of ITS width
  for (const [w, far, lock] of [[10, 22130, 300], [40, 22230, 1200]]) {
    const r = await play(`v31tp-${w}`, 'bull', `w${w}`, [22003, 22003, 22003, far, far, far]);
    const p = r.pos, ks = p.coverLegs ? p.coverLegs.map((l) => l.strike) : [];
    ok(p.covered && near(p.coverLimit, w - p.limit - LOCK * w) && near(floorOf(r.rec), lock), `${w} wide: locks $${lock} (${floorOf(r.rec)})`);
    ok(Math.min(...ks) === p.shortStrike && Math.max(...ks) === p.shortStrike + w, `${w} wide: the tent shares the short strike and is ${w} wide`);
  }
  // v30tp and v32tp carry the same tent; the parents place none
  for (const fam of ['v30tp', 'v32tp']) {
    const run = by.get(`${fam}-20`);
    ok(cs.buildEngineDeps(run, {}).continuousCoverMinLockFrac === LOCK && run.coverFillModel === 'resting', `${fam}: same resting tent`);
  }
  {
    const e = await play('v31-20', 'bull', 'e', [22003, 22003, 22003, 22060, 22130, 22130, 22130]);
    ok(e.pos.filled && e.pos.pendingCover == null && e.pos.covered === false && e.sent.length === 1 && !e.acts.flat().some((x) => /cover/.test(x)), 'the parent v31-20 on the same path: no cover of any kind');
  }

  // ── 5) the backtest engine on real days, when the dataset is present ──────────────────────────────────────────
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
    let fills = 0, opens = 0, saved = 0, gave = 0;
    for (const d of use) for (const [fam, w] of [['v31', 20], ['v30', 10], ['v32', 40]]) {
      const tp = by.get(`${fam}tp-${w}-unc`), pa = by.get(`${fam}-${w}-unc`);
      const r = E.runDay5m(d.bars, wrap(tp), { ...optsFor(tp, env), stateDaily: daily.get(d) });
      const q = E.runDay5m(d.bars, wrap(pa), { ...optsFor(pa, env), stateDaily: daily.get(d) });
      const tag = `${fam}tp-${w} ${d.date}`;
      ok(r.opens === q.opens, `${tag}: the parent's opens (${r.opens} vs ${q.opens})`);
      const src = r.coverBySrc || {};
      ok(src.continuous === r.opens && Object.keys(src).every((k) => k === 'continuous' || src[k] === 0), `${tag}: one resting tent per open and no other cover source (${JSON.stringify(src)})`);
      ok(r.filled <= r.opens && r.filled + r.naked === r.opens && q.filled === 0, `${tag}: ${r.filled} of ${r.opens} tents filled; the parent covers nothing`);
      ok(near(r.floor, r.filled * LOCK * w * 100, 0.51), `${tag}: every fill locks exactly 30% of the width (locked ${r.floor} on ${r.filled} fills)`);
      ok(r.giveUps === 0 && !r.stallFires && r.decayStops === 0 && r.nCoverToStack === 0, `${tag}: no give-up, stall, decay or stack lock`);
      if (r.filled === r.opens && r.opens > 0) ok(near(r.terminal, r.floor, 0.51) || r.terminal > r.floor, `${tag}: a fully covered day settles at or above its lock (${r.terminal} vs ${r.floor})`);
      fills += r.filled; opens += r.opens; if (r.terminal > q.terminal) saved++; else if (r.terminal < q.terminal) gave++;
    }
    ok(opens > 0 && fills > 0 && fills < opens, `tents fill on some opens and not on others (${fills} of ${opens})`);
    ok(saved > 0 && gave > 0, `the tent both saves days and gives some back (${saved} better, ${gave} worse than the parent)`);
  } else console.log('  (backtest dataset not present: engine-on-real-days section skipped)');

  console.log(`take-profit tent: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
