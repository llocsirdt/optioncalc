'use strict';
// NDX-RESEARCH FLIP COVERS (scripts/ndx-research/flip-covers.js, 2026-12-07): the two pure pieces the study rests on.
//   flipsOf  when a position's state goes away: lost / opposite / opposite three closes running, read on every 5m close
//            or only at the 30-minute looks; the price stops and take-profit triggers used for contrast; nothing after 15:30
//   ACT      what each action earns, in widths: hold, exit (the spread's worth minus its cost), reverse (the opposite
//            spread centred on the flip price — and the gap where BOTH spreads expire worthless), exit + reverse, fly
// Run: node server/tests/unit/ndx-research-flip-covers.test.js
const path = require('path');
const FC = require(path.join(__dirname, '..', '..', '..', 'scripts', 'ndx-research', 'flip-covers.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const near = (a, b) => Math.abs(a - b) < 1e-9;

// open 20000, daily midline 19990: bull state = close above 20000; bear state = close at/below 19990.
const dayOf = (closes, from = 600) => ({ d: '2024-03-01', open: 20000, bars: closes.map((c, i) => ({ m: from + 5 * i, o: c, h: c, l: c, c })) });
const MID = 19990, E = 20020, W = 20;

// ── flips, bull position entered at the 10:00 mark ──────────────────────────────────────────────────────────────
{
  //            t: 10:05  10:10  10:15  10:20  10:25  10:30  10:35  10:40  10:45  10:50  10:55  11:00
  const closes = [20030, 20030, 19995, 19995, 19980, 19980, 19980, 19980, 19980, 19980, 19980, 19980];
  const f = FC.flipsOf(dayOf(closes), MID, 600, 1, E, W);
  ok(f.lost && f.lost.t === 615 && f.lost.P === 19995, `lost: the first close that is no longer above the open (10:15; got ${f.lost && f.lost.t})`);
  ok(f.opp && f.opp.t === 625 && f.opp.P === 19980, `opposite: the first close under the midline AND the open (10:25; got ${f.opp && f.opp.t})`);
  ok(f.opp3 && f.opp3.t === 635, `opposite three closes running (10:35; got ${f.opp3 && f.opp3.t})`);
  ok(f.mkLost && f.mkLost.t === 630 && f.mkOpp && f.mkOpp.t === 630, 'the 30-minute looks see both at 10:30');
  ok(f.mkOpp2 && f.mkOpp2.t === 660, `opposite at two looks running (11:00; got ${f.mkOpp2 && f.mkOpp2.t})`);
  ok(f.stop1 && f.stop1.t === 615 && f.stop2 && f.stop2.t === 625, 'price stops: 1 W against at 19995 (25 pts), 2 W against at 19980 (40 pts)');
  ok(!f.tp90 && !f.tp95, 'no take-profit on a losing path');
  // a dip that is not the opposite state: below the open but above the midline
  const g = FC.flipsOf(dayOf([20030, 19995, 19995, 19995, 20030, 20030, 20030]), MID, 600, 1, E, W);
  ok(g.lost && g.lost.t === 610 && !g.opp && !g.opp3 && !g.mkOpp, 'above the midline but red: the state is lost, not opposite');
  ok(!g.mkLost, 'a dip that is over before the next 30-minute look is never seen by the looks');
  // a broken run does not count as three in a row
  const h = FC.flipsOf(dayOf([19980, 19980, 20030, 19980, 19980, 20030]), MID, 600, 1, E, W);
  ok(h.opp && h.opp.t === 605 && !h.opp3, 'two opposite closes, a break, two more: not three in a row');
  // the state holds all day
  const k = FC.flipsOf(dayOf(Array(20).fill(20030)), MID, 600, 1, E, W);
  ok(!k.lost && !k.opp && !k.mkLost && !k.stop1, 'a state that holds has no flip');
  // bars before the entry are ignored
  const pre = FC.flipsOf(dayOf([19900, 19900, 20030, 20030], 590), MID, 600, 1, E, W);
  ok(!pre.lost, 'closes before the entry mark are not flips');
  // nothing after 15:30
  const late = FC.flipsOf(dayOf([20030, 19980, 19980], 925), MID, 925, 1, E, W);   // closes at 15:30 (still bull), 15:35, 15:40
  ok(late.lost === undefined && FC.LAST === 930, 'a flip read after 15:30 is ignored');
  const edge = FC.flipsOf(dayOf([20030, 19980], 920), MID, 920, 1, E, W);
  ok(edge.lost && edge.lost.t === 930, 'a flip read AT 15:30 counts');
  // take profit: far in the money the spread is nearly all in
  const tp = FC.flipsOf(dayOf([20030, 20060, 20300, 20300]), MID, 600, 1, E, W);
  ok(tp.tp90 && tp.tp90.t === 615 && tp.tp95 && !tp.lost, `take profit fires once the spread is ~all in (got ${tp.tp90 && tp.tp90.t})`);
  ok(FC.LOOKS[0] === 600 && FC.LOOKS[FC.LOOKS.length - 1] === 930 && FC.LOOKS.every((x) => x % 30 === 0), 'looks every 30 minutes, 10:00 to 15:30');
}
// ── bear position: the mirror ───────────────────────────────────────────────────────────────────────────────────
{
  const f = FC.flipsOf(dayOf([19970, 19995, 20010, 20010, 20010]), MID, 600, -1, 19980, W);
  ok(f.lost && f.lost.t === 610 && f.opp && f.opp.t === 615 && f.opp3 && f.opp3.t === 625, 'bear: lost when back above the midline, opposite when above the open too');
  ok(f.stop1 && f.stop1.t === 615, 'bear: 1 W against is 20 points UP (19980 -> 20010)');
}
// ── actions ─────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const pos = (S) => ({ d: 1, E, W, f: 0.53, S, date: '2024-03-01' }), fl = { t: 615, P: 19995 };
  ok(near(FC.ACT.hold(pos(20100)), 0.47) && near(FC.ACT.hold(pos(19900)), -0.53), 'hold: +0.47 W when it finishes in, -0.53 W when it finishes out');
  ok(near(FC.ACT.hold(pos(20020)), -0.03), 'hold: centred on the settle pays half the width');
  const v = FC.valueAt(pos(0), fl);
  ok(v > 0.02 && v < 0.5, `a spread 25 points out of the money is worth something under half its width (${v.toFixed(3)})`);
  ok(near(FC.ACT.exit(pos(20100), fl), v - 0.53) && near(FC.ACT.exit(pos(19900), fl), v - 0.53), 'exit: its worth minus its cost, whatever the close does');
  ok(FC.valueAt(pos(0), { t: 615, P: 20020 }) > v && FC.valueAt(pos(0), { t: 615, P: 19900 }) < v, 'the worth falls as the price moves against it');
  // reverse: the opposite spread centred on 19995 (strikes 19985 / 20005) costs 0.47 W before noon
  ok(near(FC.revW(pos(19900), fl), 0.53) && near(FC.revW(pos(20100), fl), -0.47), 'the opposite spread: +0.53 W if the move continues, -0.47 W if it comes back');
  ok(near(FC.ACT.reverse(pos(19900), fl), 0), 'reverse: a continued move pays back exactly what both spreads cost');
  ok(near(FC.ACT.reverse(pos(20007.5), fl), -1), 'reverse: a close in the GAP between the two spreads loses both (-1.0 W)');
  ok(near(FC.ACT.reverse(pos(20100), fl), 0), 'reverse: a full recovery also only breaks even');
  for (const S of [19900, 20007.5, 20100]) ok(near(FC.ACT.exitReverse(pos(S), fl) - FC.ACT.exit(pos(S), fl), FC.ACT.reverse(pos(S), fl) - FC.ACT.hold(pos(S))), `exit + reverse = exit, plus the reverse leg (settle ${S})`);
  // fly: sell the next spread out (strikes 20030 / 20050)
  const cr = FC.ACT.fly(pos(20030), fl) - FC.ACT.hold(pos(20030));
  ok(cr > 0 && cr < FC.valueAt(pos(0), fl), `fly: a credit smaller than the spread's own worth when the close lands on the shared strike (${cr.toFixed(3)} W)`);
  ok(near(FC.ACT.fly(pos(20100), fl), FC.ACT.hold(pos(20100)) + cr - 1), 'fly: a close beyond the sold spread gives the whole width back');
  ok(FC.fOpen(1, 600) === 0.53 && FC.fOpen(-1, 600) === 0.47 && FC.fOpen(1, 720) === 0.515 && FC.fOpen(-1, 900) === 0.485, 'side prices: 0.53 / 0.47 before noon, 0.515 / 0.485 from noon');
}
console.log(`ndx-research flip covers: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
