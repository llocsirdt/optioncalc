'use strict';
// A STANCE NEEDS SOMETHING BEHIND IT (2026-11-29). st.direction is set when an open is PLACED and was reset only by a
// cover signal, so a cancelled / never-filled open left a stance with nothing held and the opposite signal was refused
// as open-skip-conflict (149 times on 11-02..11-27, e.g. NDX_2026-11-02 v0-10 15:15 bull refused, heldDirection bear,
// zero positions). Live (trader.processCandleClose) and backtest (runDay5m) apply the same rule.
//   - stance with NOTHING behind it -> cleared, the opposite open proceeds
//   - stance with a FILLED position (covered or not) -> kept, the opposite open is still refused (design unchanged)
//   - stance with the open still WORKING -> kept
// Run: node server/tests/unit/candle-spread-stance.test.js
const trader = require('../../src/candle-spread/trader');
const bs = require('../../src/candle-spread/bs-pricer');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

const spot = 100, tau = 0.01, iv = 0.4;
const getLeg = (type, strike) => { const mid = bs.bsPrice(type, spot, strike, tau, iv);
  return mid == null ? null : { mid: Math.round(mid * 100) / 100, bid: mid - 0.1, ask: mid + 0.1, symbol: `X${type}${strike}` }; };
const cfg = { symbol: 'NDX', spreadWidth: 20, strikeIncrement: 10, tickIncrement: 0.05, quantity: 1,
  coverFillModel: 'resting', expiration: '2026-09-30' };
const rec = (direction, positions, pendingOpenId) => ({ runId: 'r', tradeDate: '2026-09-30', config: { ...cfg, variant: 'v6-20' },
  state: { direction, positions, pendingOpenId: pendingOpenId || null, realizedPnl: 0, cashDeployed: 0, lastCandleTime: null, liveOrders: [] }, events: [] });
const candle = { timeEST: '2026-09-30 10:30', datetime: Date.parse('2026-09-30T14:30:00Z'), open: 98, high: 101, low: 97, close: 100 };
const deps = () => ({ getLeg, dryRun: true, underlying: spot, signalSymbol: 'NDX', priceSymbol: 'NDX', strikeIncrement: 10,
  signalFn: () => ({ openSide: 'bull' }), A: {}, priorA: {}, isFifteen: true, bidirectional: false,
  placeOrder: async () => ({ status: 'filled', filled: true, orderId: 'o1' }) });
const bear = (extra) => ({ id: 'b1', side: 'bear', legs: [{ side: 'long', type: 'P', strike: 110 }, { side: 'short', type: 'P', strike: 90 }],
  limit: 9, quantity: 1, shortStrike: 90, covered: false, ...extra });
const acts = (out) => ((out && out.decisions) || []).map((d) => d.action);

(async () => {
  {
    const r = rec('bear', []);
    const a = acts(await trader.processCandleClose(r, candle, null, deps()));
    ok(a.includes('stance-cleared') && !a.includes('open-skip-conflict') && a.includes('open'), `nothing held: stance cleared, bull opens (${a.join(',')})`);
  }
  {
    const r = rec('bear', [bear({ filled: false, orderStatus: 'cancelled' })]);
    const a = acts(await trader.processCandleClose(r, candle, null, deps()));
    ok(!a.includes('open-skip-conflict') && a.includes('open'), `only a dead unfilled bear: stance cleared, bull opens (${a.join(',')})`);
  }
  {
    const r = rec('bear', [bear({ filled: true })]);
    const a = acts(await trader.processCandleClose(r, candle, null, deps()));
    ok(a.includes('open-skip-conflict') && !a.includes('stance-cleared'), `filled bear held: stance kept, bull refused as designed (${a.join(',')})`);
  }
  {
    const r = rec('bear', [bear({ filled: true, covered: true })]);
    const a = acts(await trader.processCandleClose(r, candle, null, deps()));
    ok(a.includes('open-skip-conflict'), `covered bear still counts as held (stance resets only on a cover signal) (${a.join(',')})`);
  }

  // backtest parity: the same rule in runDay5m — a laddered bear that dies unfilled must not block the next bull
  {
    const fs = require('fs'), path = require('path');
    const E = require('../../src/candle-spread/backtest/backtest-v6-5m');
    const src = fs.readFileSync(path.join(__dirname, '../../src/candle-spread/backtest/backtest-v6-5m.js'), 'utf8');
    ok(/!st\.positions\.some\(\(p\) => p\.side === st\.dir\) && !\(st\.pendingOpen && st\.pendingOpen\.side === st\.dir\)\) st\.dir = 'none'/.test(src),
      'runDay5m clears a stance with no position or working open behind it');
    ok(typeof E.runDay5m === 'function', 'backtest engine loads');
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL: threw ->', e && e.stack); process.exit(1); });
