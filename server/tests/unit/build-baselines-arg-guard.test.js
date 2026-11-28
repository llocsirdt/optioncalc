'use strict';
// build-backtest-baselines refuses a flag glued to its value in ONE argument (2026-11-28): zsh does not word-split an
// unquoted $var, so "--coverFillCloses 1" arrived as one argv entry, was never seen, and a 3-arm sweep silently ran the
// control three times. The guard must exit 2 BEFORE any work, naming the argument.
const path = require('path');
const { spawnSync } = require('child_process');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const B = path.join(process.cwd(), 'scripts/candle-spread/build-backtest-baselines.js');
for (const glued of ['--coverFillCloses 1', '--lockStopFloor 0', '--dataDir tests/backtest/backtest-data-5m-combined']) {
  const r = spawnSync(process.execPath, [B, glued, '--tag', 'argguard'], { encoding: 'utf8', timeout: 120000 });
  ok(r.status === 2, `"${glued}" as one argument exits 2 (got ${r.status})`);
  ok(/glued together/.test(r.stderr) && r.stderr.includes(JSON.stringify(glued)), `and names it (${glued})`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
