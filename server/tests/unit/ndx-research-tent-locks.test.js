'use strict';
// NDX-RESEARCH TENT LOCKS (scripts/ndx-research/tent-locks.js, 2026-12-08): "take profit" done by OFFSETTING — the
// opposite spread on the open's short strike, resting at the price that locks a share of the width. The pure pieces:
//   coverCentre   where the tent sits (one width along the position's direction, plus an optional gap)
//   lockFill      the first 5m close at which the resting cover fills: cover debit <= width - cost - lock - one tick
//   lockedW       what the covered pair pays, in widths: the lock in both tails, lock + 1 on the shared strike
//   lockResult    covered -> the pair; never covered -> the open held to the close
// Run: node server/tests/unit/ndx-research-tent-locks.test.js
const path = require('path');
const TL = require(path.join(__dirname, '..', '..', '..', 'scripts', 'ndx-research', 'tent-locks.js'));
const PR = require(path.join(__dirname, '..', '..', '..', 'scripts', 'ndx-research', 'pricing.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const near = (a, b) => Math.abs(a - b) < 1e-9;

const pos = (d, S) => ({ d, E: 20000, W: 20, f: d > 0 ? 0.53 : 0.47, S, m: 600, date: '2024-03-01' });
const day = (closes, from = 600) => closes.map((c, i) => ({ m: from + 5 * i, c }));

// ── where the tent sits ─────────────────────────────────────────────────────────────────────────────────────────
ok(TL.coverCentre(pos(1), 0) === 20020 && TL.coverCentre(pos(-1), 0) === 19980, 'tent: one width along the position (bull strikes 19990/20010 -> cover 20010/20030)');
ok(TL.coverCentre(pos(1), 0.5) === 20030 && TL.coverCentre(pos(-1), 0.5) === 19970, 'a gap moves it further the same way');

// ── the pair's payoff ───────────────────────────────────────────────────────────────────────────────────────────
{
  const L = 0.30;
  ok(near(TL.lockedW(pos(1, 20500), L, 0), L) && near(TL.lockedW(pos(1, 19500), L, 0), L), 'bull pair: the lock in both tails');
  ok(near(TL.lockedW(pos(1, 20010), L, 0), 1 + L), 'bull pair: lock + one width on the shared strike (20010)');
  ok(near(TL.lockedW(pos(1, 20000), L, 0), 0.5 + L) && near(TL.lockedW(pos(1, 20020), L, 0), 0.5 + L), 'bull pair: a tent — half way up either side');
  ok(near(TL.lockedW(pos(-1, 19990), L, 0), 1 + L) && near(TL.lockedW(pos(-1, 20500), L, 0), L) && near(TL.lockedW(pos(-1, 19500), L, 0), L), 'bear pair: the mirror, peak on 19990');
  // one strike beyond (gap 0.5 W on a 20-wide): a plateau from 20010 to 20020
  ok(near(TL.lockedW(pos(1, 20010), L, 0.5), 1 + L) && near(TL.lockedW(pos(1, 20020), L, 0.5), 1 + L) && near(TL.lockedW(pos(1, 20040), L, 0.5), L), 'a gap turns the peak into a plateau');
  for (const S of [19500, 19990, 20003, 20010, 20017, 20030, 20500]) ok(TL.lockedW(pos(1, S), L, 0) >= L - 1e-9, `the pair never pays less than its lock (settle ${S})`);
  ok(near(TL.holdW(pos(1, 20500)), 0.47) && near(TL.holdW(pos(1, 19500)), -0.53) && near(TL.holdW(pos(-1, 19500)), 0.53), 'held: +0.47 / -0.53 for a bull, +0.53 for a winning bear');
  ok(near(TL.lockResult(pos(1, 19500), { t: 700, P: 20100 }, L, 0), L) && near(TL.lockResult(pos(1, 19500), null, L, 0), -0.53), 'covered -> the lock; never covered -> the open on its own');
}

// ── when the resting cover fills ────────────────────────────────────────────────────────────────────────────────
{
  const p = pos(1), L = 0.30;
  // the cover's debit is 1 - (worth of a bull spread on the cover's strikes); it falls as the price rises
  const w = (P, t = 700) => TL.sameDirWorth(p, 0, P, t);
  ok(w(20000) < w(20050) && w(20050) < w(20200) && w(20500) > 0.99 && w(19500) < 0.01, 'the same-direction worth rises with the price (so the cover gets cheaper)');
  ok(near(w(20100), PR.vertical(1, 20020, 20, 20100, PR.sigmaPts(20100, p.date, 700)) / 20), 'priced on the cover\'s own strikes (centre 20020)');
  const need = p.f + L + TL.THROUGH;
  ok(near(TL.THROUGH, 0.05 / 20), 'through = one 0.05 tick as a share of a 20-wide');
  // find the price that just clears, by bisection, and check both sides
  let lo = 20000, hi = 20600; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (w(mid, 605) >= need) hi = mid; else lo = mid; }
  ok(TL.lockFill(p, day([hi + 1]), L, 0) && TL.lockFill(p, day([hi + 1]), L, 0).t === 605, 'a close just through the lock price fills');
  ok(TL.lockFill(p, day([lo - 1]), L, 0) === null, 'a close just short of it does not');
  const f = TL.lockFill(p, day([20000, 20010, 20600, 20600]), L, 0);
  ok(f && f.t === 615 && f.P === 20600, 'the FIRST close that clears it (10:15)');
  ok(TL.lockFill(p, day([20600, 20000, 20000], 590), L, 0) === null, 'closes before the entry are ignored');
  ok(TL.lockFill(p, day([20000, 20000, 20000]), L, 0) === null, 'a price that never runs never fills');
  ok(TL.lockFill(pos(-1), day([19400]), L, 0) && TL.lockFill(pos(-1), day([20600]), L, 0) === null, 'bear: fills on a fall, not on a rise');
  // a higher lock needs a bigger move; a lower one fills sooner
  const path_ = day([20000, 20040, 20080, 20120, 20160, 20200, 20300, 20400]);
  const t = (lock) => { const x = TL.lockFill(p, path_, lock, 0); return x ? x.t : Infinity; };
  ok(t(0.10) <= t(0.20) && t(0.20) <= t(0.30) && t(0.30) <= t(0.40) && t(0.10) < t(0.40), `a bigger lock fills later (${[0.1, 0.2, 0.3, 0.4].map(t).join(' / ')})`);
  ok((TL.lockFill(p, path_, L, 0.5) || { t: Infinity }).t >= t(L), 'a cover one strike beyond needs the price further still');
  // touch: judged on the bar's high (bull) or low (bear) instead of its close
  const spike = [{ m: 600, c: 20000, h: 20600, l: 19990 }];
  ok(TL.lockFill(p, spike, L, 0) === null && TL.lockFill(p, spike, L, 0, { touch: true }) && TL.lockFill(p, spike, L, 0, { touch: true }).P === 20600, 'touch: a spike inside the bar fills a bull tent; the close alone does not');
  ok(TL.lockFill(pos(-1), [{ m: 600, c: 20000, h: 20010, l: 19400 }], L, 0, { touch: true }).P === 19400 && TL.lockFill(pos(-1), spike, L, 0, { touch: true }) === null, 'touch: a bear tent reads the low, never the high');
  ok(TL.lockFill(p, day([20600]), L, 0, { touch: true }).P === 20600, 'touch with no high / low falls back to the close');
  // nothing after 15:55
  ok(TL.LAST_FILL === 955 && TL.lockFill({ ...p, m: 950 }, day([20600], 950), L, 0) && TL.lockFill({ ...p, m: 955 }, day([20600], 955), L, 0) === null, 'fills until 15:55, not after');
}
console.log(`ndx-research tent locks: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
