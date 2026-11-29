'use strict';
// A THROWN CANDLE IS NOT A SILENT ONE (2026-11-29). processGroup(...).catch(e => ({ error })) dropped the whole candle
// for every run in the group with no log, no retry and nothing in any record (11-09 15:00 missing in all 140 runs).
// Pins: the throw is logged with its stack, retried, and after the last retry each run records a candle_skipped event.
const os = require('os'), path = require('path'), fs = require('fs');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-texc-'));
process.env.CANDLE_SPREAD_RUNS_DIR = DIR;
const cs = require('../../src/candle-spread/index');
const store = require('../../src/candle-spread/store');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const errs = []; const ce = console.error; console.error = (...a) => { errs.push(a.map(String).join(' ')); };
  let calls = 0;
  // 200 candles whose fields are garbage: past the length check, then buildSeries / analysisAt throw
  cs._setDeps({ getRaw1m: async () => { calls++; return Array.from({ length: 200 }, () => ({ get datetime() { throw new Error('bad candle'); } })); } });
  cs._setRuns([{ variant: 'vtest-10', symbol: 'NDX', signalSymbol: 'NDX', spreadWidth: 10, strikeIncrement: 10, dryRun: true }]);
  cs._busy.set({ workBusy: false, pollBusy: false, tickBusy: false });
  cs._attemptTick('action', 1);           // one retry, 5 s apart
  await sleep(7000);
  console.error = ce;
  ok(calls >= 2, `the thrown candle was retried (${calls} attempts)`);
  ok(errs.some((e) => /THREW/.test(e) && /bad candle/.test(e)), 'the throw is logged with its message');
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json'));
  const evs = files.flatMap((f) => (JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')).events || []));
  ok(evs.some((e) => e.type === 'candle_skipped' && /exception: bad candle/.test(e.reason)), `the run records candle_skipped with the reason (${files.length} record(s))`);
  ok(!cs._busy.get().tickBusy, 'the tick released its busy flag');
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL: threw ->', e && e.stack); process.exit(1); });
