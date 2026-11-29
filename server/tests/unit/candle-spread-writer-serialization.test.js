'use strict';
// THE CANDLE TICK WAITS FOR A WORKER PASS (2026-11-29). attemptTick deferred only for an in-flight poll; the worker
// checks tickBusy only when it starts, so a tick arriving mid-pass ran alongside it and both rewrote the same run
// records (a booked cover or fill could be silently lost). Pins: the tick does not start while workBusy, starts once
// it clears, and a stuck flag cannot hold it off forever.
const os = require('os'), path = require('path'), fs = require('fs');
process.env.CANDLE_SPREAD_RUNS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-ser-'));
const cs = require('../../src/candle-spread/index');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  // a started tick iterates RUNS: spy on that (with no runs it would finish too fast to see tickBusy)
  let started = false;
  cs._setRuns(new Proxy([], { get: (t, k) => { if (k === Symbol.iterator) started = true; return Reflect.get(t, k); } }));
  cs._busy.set({ workBusy: true, pollBusy: false, tickBusy: false });
  cs._attemptTick('action', 0);
  await sleep(1200);
  ok(!started, 'while a worker pass is in flight the tick has not started');
  cs._busy.set({ workBusy: false });
  await sleep(900);
  ok(started, 'once the worker clears, the tick runs');
  // a stuck worker flag cannot stop the candle: after the busy budget (~30 s) the tick runs anyway
  started = false;
  cs._busy.set({ workBusy: true });
  cs._attemptTick('action', 0);
  await sleep(31500);
  ok(started, 'a stuck workBusy holds the tick off for at most ~30 s');
  cs._busy.set({ workBusy: false });
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL: threw ->', e && e.stack); process.exit(1); });
