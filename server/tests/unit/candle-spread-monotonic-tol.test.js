'use strict';
// CHAIN-MONOTONIC TOLERANCE (2026-11-29, user). Inversions up to $0.50 are quote noise: on 11-09..11-27 refusals on
// them were confirmed real 57-83% of the time against the next clean look (baseline 61%), those over $1.00 only 5%.
const SQ = require('../../src/candle-spread/spread-quote');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const chain = (mids) => (type, strike) => (mids[`${type}${strike}`] != null ? { mid: mids[`${type}${strike}`] } : null);
const legs = [{ side: 'short', type: 'P', strike: 27840 }, { side: 'long', type: 'P', strike: 27880 }];
// the 11-09 v0-40 refusal: "P27840 0.65 beside P27830 0.78" (a $0.13 inversion)
const small = chain({ P27830: 0.78, P27840: 0.65, P27850: 0.9, P27870: 3, P27880: 4, P27890: 5 });
ok(SQ.chainMonotonic(legs, small, 10).ok, 'a $0.13 inversion passes');
ok(!SQ.chainMonotonic(legs, small, 10, { tol: 0 }).ok, 'and fails with tol 0 (the old strict rule)');
const big = chain({ P27830: 2.5, P27840: 0.65, P27850: 0.9, P27870: 3, P27880: 4, P27890: 5 });
ok(!SQ.chainMonotonic(legs, big, 10).ok, 'a $1.85 inversion is still refused');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
