'use strict';
// NDX-RESEARCH DAY-TYPE FEATURES: NO LOOK-AHEAD (2026-12-06). The day-type study (scripts/ndx-research/daytype-*.js)
// is only worth anything if a feature read at a checkpoint cannot see the rest of the day. This builds synthetic
// 5-minute days and proves it by tampering with the future:
//   - changing every bar AT or AFTER a checkpoint leaves that checkpoint's features and price untouched;
//   - changing the day's settle leaves every feature untouched and moves only the outcomes;
//   - changing a whole day leaves the previous day's row untouched;
//   - "up" is exactly settle > checkpoint price (the close of the bar that starts 5 minutes before the checkpoint).
// Run: node server/tests/unit/ndx-research-daytype-features.test.js
const path = require('path');
const R = path.join(__dirname, '..', '..', '..', 'scripts', 'ndx-research');
const { finishDays } = require(path.join(R, 'load'));
const DT = require(path.join(R, 'daytype-features'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// deterministic synthetic sessions: 40 weekdays x 78 five-minute bars
let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 - 0.5; };
function makeDays() {
  seed = 12345; const by = new Map(); let px = 20000; const dt = new Date('2024-01-02T12:00:00Z');
  while (by.size < 40) {
    if (dt.getUTCDay() !== 0 && dt.getUTCDay() !== 6) {
      const bars = []; px *= 1 + rnd() * 0.01;   // overnight gap
      for (let m = 570; m < 960; m += 5) { const o = px, c = o * (1 + rnd() * 0.004); bars.push({ m, o, h: Math.max(o, c) * 1.0005, l: Math.min(o, c) * 0.9995, c }); px = c; }
      by.set(dt.toISOString().slice(0, 10), bars);
    }
    dt.setUTCDate(dt.getUTCDate() + 1);
  }
  return finishDays(by, (d, bars) => bars[bars.length - 1].c);
}
const rowOf = (days, d) => DT.buildRows(days).find((r) => r.d === d);
const feats = (row, id) => ({ st: row.st, ft: row.cp[id].ft, nm: row.cp[id].nm, P: row.cp[id].P });

const base = makeDays(), rows = DT.buildRows(base);
ok(rows.length === 19, `40 sessions give 19 study rows (the first 21 are warm-up); got ${rows.length}`);
const last = rows[rows.length - 1], D = last.d;
ok(DT.CPS.every((cp) => last.cp[cp.id]), 'every checkpoint is present on a full day');

// 1) tamper with the future of the 10:31 checkpoint: every bar that starts at 10:30 or later
{
  const days = makeDays(), day = days.find((x) => x.d === D);
  for (const b of day.bars) if (b.m >= 630) { b.o *= 1.03; b.h *= 1.03; b.l *= 1.03; b.c *= 1.03; }
  const t = rowOf(days, D);
  for (const id of ['09:31', '09:46', '10:01', '10:31']) ok(same(feats(t, id), feats(last, id)), `${id}: features ignore bars at/after 10:30`);
  ok(!same(feats(t, '11:00').ft, feats(last, '11:00').ft) || t.cp['11:00'].P !== last.cp['11:00'].P, '11:00 DOES see the changed 10:30+ bars (the tamper is real)');
}
// 2) tamper with the settle only
{
  const days = makeDays(), day = days.find((x) => x.d === D); day.settle *= 1.05;
  const t = rowOf(days, D);
  ok(DT.CPS.every((cp) => same(feats(t, cp.id), feats(last, cp.id))), 'no feature at any checkpoint depends on the day\'s settle');
  ok(DT.CPS.every((cp) => t.cp[cp.id].tg.up === true), 'outcomes do move with the settle (+5% closes above every checkpoint)');
  ok(t.out.green === true && t.out.upDay === true, 'day-level outcomes follow the settle');
}
// 3) tamper with a whole day: the day before is untouched
{
  const days = makeDays(), day = days.find((x) => x.d === D); for (const b of day.bars) { b.o *= 0.9; b.h *= 0.9; b.l *= 0.9; b.c *= 0.9; } day.open *= 0.9; day.settle *= 0.9;
  const prevD = rows[rows.length - 2].d, t = rowOf(days, prevD), p = rows[rows.length - 2];
  ok(DT.CPS.every((cp) => same(feats(t, cp.id), feats(p, cp.id)) && same(t.cp[cp.id].tg, p.cp[cp.id].tg)) && same(t.out, p.out), 'the previous day\'s row does not change when the next day does');
}
// 4) the outcome definition
{
  const day = base.find((x) => x.d === D);
  ok(last.cp['09:31'].P === day.open, '09:31 price is the open');
  ok(last.cp['10:31'].P === day.bars.find((b) => b.m === 625).c, '10:31 price is the close of the 10:25 bar');
  ok(DT.CPS.every((cp) => last.cp[cp.id].tg.up === (day.settle > last.cp[cp.id].P)), '"up" is settle > checkpoint price');
  ok(last.cp['10:31'].tg.lv.o.gt === (day.settle > day.open) && last.cp['10:31'].tg.lv.pc.gt === (day.settle > day.prevClose), 'level outcomes compare the settle with the open / prior close');
  ok(last.cp['09:31'].tg.lv.c1 === undefined && last.cp['09:46'].tg.lv.c1 !== undefined && last.cp['10:01'].tg.lv.hr === undefined, 'a level is only offered once it exists (9:45 close from 09:46, 10:30 close from 10:31)');
  ok(last.cp['09:46'].ft.seq === undefined && last.cp['10:01'].ft.seq !== undefined && last.cp['10:01'].ft.hcell === undefined && last.cp['10:31'].ft.hcell !== undefined, 'second-candle and first-hour reads appear only after they close');
}
// 5) quantile bins: cuts come from the training rows only, and a preset reproduces them
{
  const a = DT.buildRows(makeDays()), isTrain = (r) => r.d < rows[10].d, cuts = DT.applyQuantiles(a, isTrain);
  const b = DT.buildRows(makeDays()); for (const r of b.slice(10)) for (const cp of DT.CPS) if (r.cp[cp.id].nm.mv != null) r.cp[cp.id].nm.mv *= 50;   // wreck the TEST rows' values
  const cuts2 = DT.applyQuantiles(b, isTrain);
  ok(same(cuts, cuts2), 'cut points ignore the test rows');
  const c = DT.buildRows(makeDays()); DT.applyQuantiles(c, () => false, cuts);
  ok(c.every((r, i) => same(r.cp['10:31'].ft, a[i].cp['10:31'].ft) && same(r.st, a[i].st)), 'preset cuts give the same buckets');
  ok(/^Q[1-5]\(/.test(a[0].cp['10:31'].ft.mv), 'quantile labels carry their range');
}
console.log(`ndx-research daytype features: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
