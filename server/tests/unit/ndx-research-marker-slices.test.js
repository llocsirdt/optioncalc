'use strict';
// NDX-RESEARCH MARKER SLICES: the three small rules the per-marker study rests on (2026-12-07).
//   targetOf     the median target = open x (1 + the read's TRAINING median); no target when the read has < 15 days
//   targetBucket where that target sits relative to the entry price (sign and distance decide "toward the median")
//   transition   first-candle -> first-hour colour, with the handoff's 0.20% decisive/marginal flip line
// Run: node server/tests/unit/ndx-research-marker-slices.test.js
const path = require('path');
const { targetOf, targetBucket, transition } = require(path.join(__dirname, '..', '..', '..', 'scripts', 'ndx-research', 'marker-slices.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const near = (a, b) => Math.abs(a - b) < 1e-9;

const tbl = { cell: { green_above: { n: 500, p50: 0.28 }, red_below: { n: 250, p50: -0.32 }, thin: { n: 14, p50: 0.9 }, edge: { n: 15, p50: 0.1 } } };
ok(near(targetOf(tbl, 'cell', 'green_above', 20000), 20056), 'target = open x (1 + median%/100)');
ok(near(targetOf(tbl, 'cell', 'red_below', 20000), 19936), 'a negative median puts the target below the open');
ok(targetOf(tbl, 'cell', 'thin', 20000) === null, 'a read with 14 training days gives no target');
ok(targetOf(tbl, 'cell', 'edge', 20000) !== null, '15 training days is enough');
ok(targetOf(tbl, 'cell', 'missing', 20000) === null && targetOf(tbl, 'cell', null, 20000) === null && targetOf(tbl, 'nope', 'green_above', 20000) === null, 'unknown read / table -> no target');

ok(targetBucket(0.6) === 'target 0.5+ sigma above' && targetBucket(-0.6) === 'target 0.5+ sigma below', 'far targets, both sides');
ok(targetBucket(0.5) === 'target 0.5+ sigma above' && targetBucket(0.49) === 'target 0.2-0.5 sigma above', 'the 0.5 line');
ok(targetBucket(0.2) === 'target 0.2-0.5 sigma above' && targetBucket(0.19) === 'target within 0.2 sigma above', 'the 0.2 line');
ok(targetBucket(-0.01) === 'target within 0.2 sigma below' && targetBucket(0) === 'target within 0.2 sigma above', 'the sign decides the side');
ok(targetBucket(null) === null && targetBucket(NaN) === null, 'no target -> no bucket');

ok(transition(true, true, 0.4) === 'G>G persisted' && transition(false, false, -0.4) === 'R>R persisted', 'same colour = persisted');
ok(transition(true, false, -0.25) === 'G>R decisive flip' && transition(true, false, -0.19) === 'G>R marginal flip', 'a flip is decisive from 0.20% off the open');
ok(transition(false, true, 0.20) === 'R>G decisive flip' && transition(false, true, 0.05) === 'R>G marginal flip', 'both flip directions');

console.log(`ndx-research marker slices: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
