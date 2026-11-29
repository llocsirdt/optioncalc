'use strict';
// THE PRICE BAR COMES FROM COMPLETED 1m CANDLES (2026-11-29). The NDX bar used to price and centre opens came from the
// candle-analyzer's never-refreshed base cache; a bar cached while forming kept its partial close (10-16 09:40 +79 pts,
// 11-27 09:40 +77 pts). Pins: the bar for mark T is the five 1m candles [T-5m, T) — open of the first, max high, min
// low, close of the last; null (pending) until the T-1m candle exists; a forming candle labelled T is ignored.
const os = require('os'), path = require('path'), fs = require('fs');
process.env.CANDLE_SPREAD_RUNS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-pbar-'));
const cs = require('../../src/candle-spread/index');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const T = Date.parse('2026-11-27T14:40:00Z');   // 09:40 ET
const c = (min, o, h, l, cl) => ({ datetime: T + min * 60000, open: o, high: h, low: l, close: cl });
(async () => {
  let bars = [c(-6, 1, 1, 1, 1), c(-5, 100, 105, 99, 101), c(-4, 101, 110, 100, 108), c(-3, 108, 109, 95, 96), c(-2, 96, 97, 90, 92), c(-1, 92, 94, 91, 93), c(0, 93, 200, 1, 150)];
  cs._setDeps({ getRaw1m: async () => bars });
  const b = await cs._priceBarFrom1m('$NDX', T);
  ok(b && b.open === 100 && b.high === 110 && b.low === 90 && b.close === 93 && b.n1m === 5, `bar = [T-5m, T) aggregated (${JSON.stringify(b)})`);
  bars = bars.filter((x) => x.datetime !== T - 60000);
  ok((await cs._priceBarFrom1m('$NDX', T)) === null, 'pending while the candle that closes at T is missing');
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL: threw ->', e && e.stack); process.exit(1); });
