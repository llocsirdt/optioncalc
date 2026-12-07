'use strict';
// NDX-RESEARCH MARKER BOOK: the book engine's small rules (2026-12-07).
//   decideRules  bull when only bull rules fire, bear when only bear rules fire, NOTHING when both or neither do
//   cap          keep the first N entries of each day, in time order
//   heldCount    how many markers in a row, just before this one, showed the same state (the persistence filter)
//   stats        day-level equity: max drawdown, worst day, traded days, years positive
// Run: node server/tests/unit/ndx-research-marker-book.test.js
const path = require('path');
const { decideRules, cap, stats, heldCount } = require(path.join(__dirname, '..', '..', '..', 'scripts', 'ndx-research', 'marker-book.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

const T = () => true, N = () => false;
ok(decideRules([['a', 1, T], ['b', 1, N]])({}) === 1, 'a bull rule fires -> bull');
ok(decideRules([['a', -1, T]])({}) === -1, 'a bear rule fires -> bear');
ok(decideRules([['a', 1, T], ['b', -1, T]])({}) === 0, 'bull and bear rules both fire -> no trade');
ok(decideRules([['a', 1, N], ['b', -1, N]])({}) === 0 && decideRules([])({}) === 0, 'nothing fires -> no trade');
ok(decideRules([['a', 1, (x) => x.go]])({ go: true }) === 1 && decideRules([['a', 1, (x) => x.go]])({ go: false }) === 0, 'rules see the record');

const tr = [{ d: '2024-01-02', m: 585, v: 100 }, { d: '2024-01-02', m: 600, v: -50 }, { d: '2024-01-02', m: 630, v: 70 }, { d: '2024-01-03', m: 585, v: -940 }];
ok(cap(tr, 2).length === 3 && cap(tr, 2).every((t) => t.m !== 630), 'cap 2 keeps the first two of each day');
ok(cap(tr, 1).map((t) => t.m).join() === '585,585', 'cap 1 keeps the first entry of each day');
ok(cap(tr, 99).length === 4, 'a large cap keeps everything');

ok(heldCount([1, 1, 1], 2) === 2 && heldCount([1, 1, 1], 0) === 0, 'same state at both earlier markers -> held 2; first marker -> 0');
ok(heldCount([1, 0, 1], 2) === 0, 'a gap in the state resets the count (fresh)');
ok(heldCount([-1, 1, 1], 2) === 1, 'only the unbroken run counts, and direction must match');
ok(heldCount([1, 1, 0], 2) === -1, 'no state at this marker -> -1 (never traded)');
ok(heldCount([-1, -1], 1) === 1, 'bear states persist the same way');

const dates = ['2023-12-29', '2024-01-02', '2024-01-03', '2024-01-04'];
const s = stats([{ d: '2023-12-29', year: 2023, dir: 1, v: 500 }, { d: '2024-01-02', year: 2024, dir: 1, v: -1060 }, { d: '2024-01-02', year: 2024, dir: -1, v: -940 }, { d: '2024-01-04', year: 2024, dir: 1, v: 900 }], dates);
ok(s.n === 4 && s.total === -600, 'trades and total');
ok(s.worst === -2000, 'worst day sums the day\'s entries');
ok(s.dd === -2000, 'max drawdown is peak-to-trough of the daily equity (500 -> -1500)');
ok(s.days === 3 && Math.abs(s.dayPos - 2 / 3) < 1e-9, 'traded days and the share that were positive');
ok(s.yp === 1 && s.yn === 2, 'years positive: 2023 up, 2024 down');
ok(s.dist.find((p) => p.n === 2).mixed === true, 'a day holding a bull and a bear is flagged mixed');
ok(Math.abs(s.perDay - (-150)) < 1e-9, '$ / day is over ALL days, traded or not');

console.log(`ndx-research marker book: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
