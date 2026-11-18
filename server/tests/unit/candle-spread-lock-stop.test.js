'use strict';
// LOCK-AND-STOP (deps / opts.lockStopFloor, 2026-11-18; simulate-only family v9ls). The first time the book exists and
// its floor (the governor's view: a working open counted as filled) is >= the threshold, every OPEN path is refused for
// the rest of the day — LATCHED, it does not resume when the floor dips again. Covers and everything that manages the
// book keep running. Pins, in both engines:
//   - unset = no check (backtest: no lockStop key, and an unreachable threshold changes nothing else);
//   - an empty book never latches (its floor is 0);
//   - after the latch: no opens, no reopens, even once the floor falls back below the threshold; the latch survives a
//     restart (it is on the persisted record state);
//   - backtest: the day is identical to the control up to the latch, nothing is placed at or after it, covers still fill;
//   - parity: on the backtest's own latch-bar book, the live helper (trader.lockStopLatch -> govFloor) reads the same
//     floor and latches; $1 above that floor it does not.
//
// Run: node server/tests/run-unit.js lock-stop
const os = require('os'), path = require('path'), fs = require('fs');
process.env.CANDLE_SPREAD_RUNS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-ls-'));
const store = require('../../src/candle-spread/store');
const trader = require('../../src/candle-spread/trader');
const { buildRuns, assertDeps } = require('../../src/candle-spread/index');
const { optsFor } = require('../../src/candle-spread/backtest/opts-for');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

// ── 1) roster: v9ls is a simulate-only copy of v9 carrying lockStopFloor 0; nothing else carries it ─────────────────
const runs = buildRuns();
{
  const ls = runs.filter((v) => /^v9ls-/.test(v.variant));
  ok(ls.length === 8, `v9ls copies all 8 v9 shapes (${ls.length})`);
  ok(ls.every((v) => v.lockStopFloor === 0 && v.simulateOnly === true && v.dryRun !== false && v.dryRun !== 'test'), 'v9ls: lockStopFloor 0, simulateOnly, never armed');
  ok(runs.filter((v) => v.lockStopFloor != null).every((v) => /^v9ls-/.test(v.variant)), 'no other variant carries lockStopFloor');
  ok(ls.every((v) => optsFor(v, { where: 'test' }).lockStopFloor === 0), 'optsFor forwards lockStopFloor to the backtest');
  const v9 = runs.find((v) => v.variant === 'v9-10');
  ok(optsFor(v9, { where: 'test' }).lockStopFloor === undefined, 'v9 (the control) has no lockStopFloor in the backtest');
  ok(optsFor(v9, { where: 'test', lockStopFloor: 500 }).lockStopFloor === 500, 'a sweep env sets it fleet-wide');
  ok(optsFor(ls[0], { where: 'test', lockStopFloor: 500 }).lockStopFloor === 0, 'a roster value wins over the sweep env');
  let threw = null; try { assertDeps(runs); } catch (e) { threw = e; }
  ok(!threw, `live deps forward it (assertDeps: ${threw && threw.message})`);
}

// ── 2) live: trader.processCandleClose + reopenAfterCover ─────────────────────────────────────────────────────────
const base = { symbol: 'NDX', expiration: '2026-11-18', spreadWidth: 10, strikeIncrement: 10, quantity: 1, tickIncrement: 0.05,
  coverSelector: 'fixed-mark', coverFillModel: 'resting', captureChain: false };
const legFor = (U) => (type, strike) => {
  const tv = 2.5 * Math.exp(-Math.abs(U - strike) / 25);
  const mid = (type === 'C' ? Math.max(0, U - strike) : Math.max(0, strike - U)) + tv;
  return { mid: Math.round(mid * 20) / 20, symbol: `NDX_${type}${strike}`, bid: mid - 0.05, ask: mid + 0.05 };
};
const placeOrder = async () => ({ status: 'sim', filled: true });
const T0 = Date.parse('2026-11-18T15:00:00Z');   // 10:00 ET
let n = 0;
async function step(rec, side, extra) {
  const U = 22000, k = n++;
  const candle = { timeEST: `11/18 10:${String(k % 60).padStart(2, '0')}`, open: U, high: U + 5, low: U - 5, close: U };
  return trader.processCandleClose(rec, candle, null, { getLeg: legFor(U), placeOrder, signalFn: () => ({ openSide: side }),
    A: { '5m': { close: U, open: U, high: U + 5, low: U - 5 } }, priorA: null, underlying: U, isFifteen: true, bidirectional: true,
    nowMs: T0 + k * 300000, ...extra });
}
const acts = (r) => ((r && r.decisions) || []).map((x) => x.action);
const opened = (rec) => rec.state.positions.filter((p) => p.filled && !p.hedge).length;
// Lock a position: the exact reverse spread sold for (paid + 1) -> the position is worth +$100 at every settle.
const lockPos = (p) => { p.covered = true; p.coverLegs = p.legs.map((l) => ({ ...l, side: l.side === 'long' ? 'short' : 'long' })); p.coverLimit = -(p.limit + 1); p.pendingCover = null; };
const unlockPos = (p) => { p.covered = false; p.coverLegs = null; p.coverLimit = null; };

(async () => {
  const LS = { lockStopFloor: 0 };
  {
    // empty book: floor 0 but nothing held -> no latch
    const rec = store.initRun({ ...base, variant: 'ls-empty' }, '2026-11-18');
    const r0 = await step(rec, null, LS);
    ok(!rec.state.lockStop && !acts(r0).includes('lock-stop'), 'an empty book never latches');
    // first open: floor = -debit < 0 -> no latch, the open goes on
    const r1 = await step(rec, 'bull', LS);
    ok(opened(rec) === 1 && !rec.state.lockStop && !acts(r1).includes('open-skip-lock-stop'), 'below the threshold: opens normally');
    // lock it: floor +$100 >= 0. A candle with NO signal still sets the latch.
    lockPos(rec.state.positions.find((p) => p.filled));
    const r2 = await step(rec, null, LS);
    const d2 = r2.decisions.find((x) => x.action === 'lock-stop');
    ok(rec.state.lockStop && d2 && d2.floor === 100 && d2.threshold === 0, `latches on a candle with no signal (${JSON.stringify(d2)})`);
    const r3 = await step(rec, 'bull', LS);
    const d3 = r3.decisions.find((x) => x.action === 'open-skip-lock-stop');
    ok(d3 && d3.lockedFloor === 100 && d3.lockedAt === rec.state.lockStop.at && opened(rec) === 1, 'after the latch a signal open is refused with the latch recorded');
    // the floor falls back below the threshold: still refused (LATCHED — not openFloorGate)
    unlockPos(rec.state.positions.find((p) => p.filled));
    ok(trader.govFloor(rec.state, LS) < 0, 'the floor is back below the threshold');
    const r4 = await step(rec, 'bear', LS);
    ok(acts(r4).includes('open-skip-lock-stop') && opened(rec) === 1, 'still refused after the floor dips: the latch holds');
    // restart: a record reloaded from disk keeps the latch
    const rec2 = JSON.parse(JSON.stringify(rec));
    const r5 = await step(rec2, 'bull', LS);
    ok(rec2.state.lockStop && acts(r5).includes('open-skip-lock-stop') && opened(rec2) === 1, 'a restart keeps the latch (persisted on the record state)');
    ok(!acts(r5).includes('lock-stop'), 'the latch is recorded once, not every candle');
  }
  {
    // control: same sequence without the flag opens every time
    const rec = store.initRun({ ...base, variant: 'ls-off' }, '2026-11-18');
    await step(rec, 'bull', {});
    lockPos(rec.state.positions.find((p) => p.filled));
    const r = await step(rec, 'bull', {});
    ok(opened(rec) === 2 && !acts(r).includes('open-skip-lock-stop') && !rec.state.lockStop, 'flag off: the open goes on, nothing latched');
    ok(trader.lockStopLatch(rec.state, {}) === null && trader.lockStopLatch(rec.state, { lockStopFloor: null }) === null, 'lockStopLatch is inert when unset');
  }
  {
    // threshold above the floor: no latch
    const rec = store.initRun({ ...base, variant: 'ls-500' }, '2026-11-18');
    await step(rec, 'bull', { lockStopFloor: 500 });
    lockPos(rec.state.positions.find((p) => p.filled));
    const r = await step(rec, 'bull', { lockStopFloor: 500 });
    ok(!rec.state.lockStop && opened(rec) === 2 && !acts(r).includes('open-skip-lock-stop'), 'a floor of $100 does not reach a $500 threshold');
  }
  {
    // a WORKING open counts as filled (govFloor): a book that is only a working open has floor -debit
    const st = { positions: [{ id: 'w', side: 'bull', filled: false, orderStatus: 'working', legs: [{ side: 'long', type: 'C', strike: 21990 }, { side: 'short', type: 'C', strike: 22000 }], limit: 5, quantity: 1 }] };
    ok(trader.lockStopLatch(st, { lockStopFloor: -600 }) && st.lockStop.floor === -500, `a working open is in the floor that latches (${st.lockStop && st.lockStop.floor})`);
  }
  // REOPEN AFTER A QUICK COVER is an open path too
  {
    const S = 22000;
    const tv = (k) => 6 * Math.exp(-Math.abs(S - k) / 40);
    const r2 = (x) => Math.round(x * 100) / 100;
    const getLeg = (type, k) => { const c = Math.max(S - k, 0) + tv(k), p = c - (S - k); const mid = r2(type === 'C' ? c : p); return { mid, bid: r2(mid - 0.1), ask: r2(mid + 0.1), symbol: `NDX_${type}${k}` }; };
    const cfg = { symbol: 'NDX', expiration: '2026-11-18', spreadWidth: 10, strikeIncrement: 10, quantity: 1, tickIncrement: 0.05,
      coverFillModel: 'resting', variant: 'v9ls-10', reopenOnCover: true, capFrac: 0.65 };
    const src = () => { const p = { id: 'p1', side: 'bull', legs: [{ side: 'long', type: 'C', strike: 21990 }, { side: 'short', type: 'C', strike: 22000 }],
      quantity: 1, limit: 2.0, filled: true, placedEpoch: T0 + 1000, coverFilledAt: T0 + 120000 }; lockPos(p); return p; };
    const mk = () => ({ positions: [src()], cashDeployed: 0, openN: 1, lastUnderlying: S, lastSignal15: { openSide: 'bull', coverSides: [], at: T0 } });
    const dps = (extra) => ({ getLeg, nowMs: T0 + 130000, underlying: S, enforceLegUniqueness: false, capitalRecapture: false,
      placeOrder: async () => ({ status: 'sent', filled: true, orderId: 'o1' }), ...extra });
    const a = mk(), da = [];
    ok(await trader.reopenAfterCover(a, cfg, dps({}), da) === 1 && da.some((x) => x.action === 'reopen'), 'flag off: the quick cover reopens');
    const b = mk(), db = [];
    const nb = await trader.reopenAfterCover(b, cfg, dps(LS), db);
    const sk = db.find((x) => x.action === 'reopen-skip');
    ok(nb === 0 && sk && sk.reason === 'lock-stop' && b.positions.length === 1 && b.lockStop, `lock-and-stop refuses the reopen (${JSON.stringify(sk)})`);
  }

  // ── 3) backtest: runDay5m ─────────────────────────────────────────────────────────────────────────────────────
  const DIR = path.join(process.cwd(), 'tests/backtest/backtest-data-5m-nq');
  if (!fs.existsSync(DIR)) { console.log('dataset absent — backtest part skipped'); }
  else {
    const E = require('../../src/candle-spread/backtest/backtest-v6-5m');
    const RC = require('../../src/candle-spread/risk-curve');
    const etMin = (ms) => { const d = new Date(new Date(ms).toLocaleString('en-US', { timeZone: 'America/New_York' })); return d.getHours() * 60 + d.getMinutes(); };
    const days = E.load5mDays(DIR).filter((d) => d.bars.some((b) => { const m = etMin(b.dt); return m >= 570 && m < 960; })).slice(-25);
    const hasPx = days.some((d) => d.bars.some((b) => b.px));
    const v = runs.find((r) => r.variant === 'v9-10');
    const fn = (A, p, ctx) => v.signalFn(A, p, { ...ctx, cfg: v.signalCfg || {} });
    const ctl = optsFor(v, { intradayIV: true, hasPx, where: 'test', openFillModel: 'ladder' });
    let latched = 0, blocked = 0, coversAfter = 0, prefixSame = 0, placedAfter = 0, unreachSame = 0, parityN = 0, parityOk = 0, beforeOk = 0, beforeN = 0, floorOk = 0;
    for (const d of days) {
      const c = E.runDay5m(d.bars, fn, { ...ctl, recordReplay: true });
      ok(c.lockStop === undefined, 'unset: no lockStop report');
      const u = E.runDay5m(d.bars, fn, { ...ctl, recordReplay: true, lockStopFloor: 1e9 });
      const { lockStop: uls, ...uRest } = u;
      if (JSON.stringify(uRest) === JSON.stringify(c) && uls.latchedAt == null && uls.opensBlocked === 0) unreachSame++;
      const r = E.runDay5m(d.bars, fn, { ...ctl, recordReplay: true, lockStopFloor: 0 });
      const L = r.lockStop;
      if (L.latchedAt == null) continue;
      latched++; blocked += L.opensBlocked + L.reopensBlocked;
      if (L.latchedFloor >= 0) floorOk++;
      const nh = (ps) => (ps || []).filter((p) => !p.hedge);
      placedAfter += nh(r.positions).filter((p) => p.sigEpoch >= L.latchedEpoch).length;
      coversAfter += nh(r.positions).filter((p) => p.covered && p.coverEpoch > L.latchedEpoch).length;
      // identical to the control up to the latch: the same positions placed before it, same strikes and prices
      const pre = (ps) => JSON.stringify(nh(ps).filter((p) => p.sigEpoch < L.latchedEpoch && p.openEpoch < L.latchedEpoch).map((p) => [p.side, p.legs, p.limit, p.openEpoch]));
      if (pre(r.positions) === pre(c.positions)) prefixSame++;
      // PARITY: the live helper (trader.lockStopLatch -> govFloor -> risk-curve.bookFloor) on the backtest's own latch-bar
      // book (L.book, recorded under recordReplay; a working open is in it, as govFloor counts one) reads the same floor
      // and latches; a threshold $1 above that floor does not.
      const liveSt = () => ({ positions: L.book.map((p) => ({ ...p, filled: true, quantity: 1 })) });
      const live = trader.lockStopLatch(liveSt(), { lockStopFloor: 0, nowMs: L.latchedEpoch });
      parityN++;
      if (live && Math.abs(live.floor - L.latchedFloor) <= 1) parityOk++;
      else console.log('  parity miss', d.date, L.latchedFloor, live, RC.bookFloor(liveSt().positions, null, 10));
      beforeN++;
      if (trader.lockStopLatch(liveSt(), { lockStopFloor: L.latchedFloor + 1, nowMs: L.latchedEpoch }) === null) beforeOk++;
    }
    ok(unreachSame === days.length, `an unreachable threshold leaves every day identical apart from the report (${unreachSame}/${days.length})`);
    ok(latched >= 5, `the latch fires on a share of days at $0 (${latched}/${days.length})`);
    ok(floorOk === latched, `every latch was set by a floor >= the threshold (${floorOk}/${latched})`);
    ok(blocked > 0, `opens were refused after the latch (${blocked})`);
    ok(placedAfter === 0, `nothing is placed at or after the latch bar (${placedAfter})`);
    ok(prefixSame === latched, `each latched day is identical to the control up to the latch (${prefixSame}/${latched})`);
    ok(coversAfter > 0, `covers keep filling after the latch (${coversAfter})`);
    ok(parityN >= 5 && parityOk === parityN, `parity: live lockStopLatch reads the backtest's latch-bar book to the same floor (${parityOk}/${parityN})`);
    ok(beforeOk === beforeN, `parity: a threshold $1 above that floor does not latch live (${beforeOk}/${beforeN})`);
  }

  console.log(`lock-stop: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
