'use strict';
// THE STATE RULE AND THE FUTURES CONTRACT ROLL (signals/state-rule.js, 2026-12-17; v30 / v31 / v32 and their tp twins).
//
// The bug: the midline is the mean of the last 20 /NQ closes; when /NQ rolls to the next contract the price jumps by
// the carry (about 1%) and the old closes do not, so for 20 sessions the price reads too far above the midline. On
// 2026-12-14 that made five "no state" markers bull. The fix the user chose: detect the roll from the jump in the gap
// between the signal series and the pricing series (NDX), and move the closes before it by the jump.
//
// Pins:
//   1) the pieces, on made-up sessions: what is a roll, what is not, what moves and what does not
//   2) December 2026 on the REAL history the live engine reads (fixture: the deployed server's 30m bars, and the prod
//      engine's recorded candle closes of the roll day): without the gap the functions reproduce the midlines the live
//      engine recorded; with it the roll is found, and every false bull marker of 12-14 reads "none"
//   3) the live context builder (index.stateContext) end to end on that history, and its refusal to run unchecked
//   4) September 2026 in the backtest dataset, through the engine itself
// Run: node server/tests/unit/candle-spread-state-rule-roll.test.js
const fs = require('fs'), path = require('path');
const SR = require('../../src/candle-spread/signals/state-rule');
const cs = require('../../src/candle-spread');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const near = (a, b, tol = 0.011) => a != null && b != null && Math.abs(a - b) <= tol;

// ── 1) the pieces ───────────────────────────────────────────────────────────────────────────────────────────────
const dayN = (k) => new Date(Date.UTC(2026, 0, 5 + k + 2 * Math.floor(k / 5))).toISOString().slice(0, 10);   // weekdays from Mon 2026-01-05
// 26 sessions of a signal series around 20,000 with a known gap to the pricing series
const mk = (gaps, closes) => gaps.map((g, k) => { const c = closes ? closes[k] : 20000 + 10 * k; return { date: dayN(k), open: c - 20, high: c + 60, low: c - 80, close: c, ...(g == null ? {} : { gap: g }) }; });
{
  // no gaps at all: nothing is compared, nothing moves (the 2022-2025 dataset, and any single-instrument run)
  const plain = mk(Array(26).fill(null));
  const a = SR.rollAdjust(plain);
  ok(a.rolls.length === 0 && JSON.stringify(a.sessions) === JSON.stringify(plain), 'sessions without a gap: no roll, nothing moved');
  const d0 = SR.dailyFor(plain, dayN(26)), want = SR.dailyStats(plain);
  ok(d0 && ['mid', 'sd', 'lower', 'upper', 'prevClose', 'prevOpen', 'prevDown', 'prevMove', 'adr', 'asOf'].every((k) => d0[k] === want[k]), 'and the daily stats are exactly what they were before the fix');
  ok(d0.lastGap === null && d0.rolls.length === 0 && d0.window.length === 20 && SR.dailyAtMark(d0, 300) === d0, 'with no known gap the roll-day check cannot run and leaves the stats alone');

  // an ordinary drift in the gap is not a roll: +-25 points on 20,000 is 0.125%, under the 0.3% line
  const drift = mk(Array.from({ length: 26 }, (_, k) => 60 - 2 * k + (k % 2 ? 25 : 0)));
  ok(SR.rollAdjust(drift).rolls.length === 0, 'the gap wandering by 25 points a day is not a roll');

  // a roll: the gap jumps by 200 (1%) at session 15 and stays there
  const g = Array.from({ length: 26 }, (_, k) => (k < 15 ? 30 - k : 230 - k));
  const rolled = mk(g), r = SR.rollAdjust(rolled);
  ok(r.rolls.length === 1 && r.rolls[0].date === dayN(15) && r.rolls[0].jump === 199, `the roll is found on the first session of the new contract (${JSON.stringify(r.rolls)})`);
  ok(r.sessions.slice(0, 15).every((s, k) => s.close === rolled[k].close + 199 && s.open === rolled[k].open + 199 && s.high === rolled[k].high + 199 && s.low === rolled[k].low + 199), 'every session before it moves by the jump, all four prices');
  ok(r.sessions.slice(15).every((s, k) => s.close === rolled[15 + k].close), 'no session from the roll on moves');
  ok(rolled[0].close === 20000 && rolled[0].gap === 30, 'the input is not changed');
  const d = SR.dailyFor(rolled, dayN(26)), raw = SR.dailyFor(rolled.map(({ gap, ...x }) => x), dayN(26));
  // window = sessions 6..25: nine of the twenty (6..14) are before the roll
  ok(near(d.mid - raw.mid, 199 * 9 / 20, 1e-6) && d.prevClose === raw.prevClose && d.rolls.length === 1 && d.lastGap === g[25], `the midline rises by the jump times the share of old-contract closes (${(d.mid - raw.mid).toFixed(2)})`);
  const late = SR.dailyFor(rolled.concat(mk(Array(40).fill(190)).slice(26)), dayN(40));   // 14 more sessions: the window is now 20..39
  ok(late && late.rolls.length === 0, 'once the roll is more than 20 sessions back it is out of the window and reported no more');

  // the threshold: a jump just under 0.3% of the price is not a roll, just over is
  const at = (j) => SR.rollAdjust(mk(Array.from({ length: 26 }, (_, k) => (k < 15 ? 20 : 20 + j)), Array(26).fill(20000))).rolls.length;
  ok(at(59) === 0 && at(60) === 1 && SR.ROLL_MIN_FRAC === 0.003, 'the line is 0.3% of the price (60 points on 20,000)');
  ok(SR.rollAdjust(mk(Array.from({ length: 26 }, (_, k) => (k < 15 ? 220 : 20)), Array(26).fill(20000))).rolls[0].jump === -200, 'a roll DOWN (a market in backwardation) is a roll too');

  // a market gap is not a roll: both series gap together, so the gap between them does not move
  const gapDay = mk(Array(26).fill(25), Array.from({ length: 26 }, (_, k) => (k < 15 ? 20000 : 20500)));
  ok(SR.rollAdjust(gapDay).rolls.length === 0, 'a 2.5% overnight move in the market is not a roll');

  // a bad reading: the gap jumps for ONE session and is back the next. Not a roll, and not a second roll on the way back.
  const blip = mk(Array.from({ length: 26 }, (_, k) => (k === 15 ? 230 : 30)));
  const b = SR.rollAdjust(blip);
  ok(b.rolls.length === 0 && b.sessions.every((s, k) => s.close === blip[k].close), 'a gap that jumps for one session and returns is ignored, both ways');
  // ... unless it is the newest session: nothing after it can say, so it is taken (the roll day's close)
  ok(SR.rollAdjust(mk(Array.from({ length: 26 }, (_, k) => (k === 25 ? 230 : 30)))).rolls.length === 1, 'a jump on the newest session stands: yesterday was the roll day');

  // sessions with no gap are skipped, not treated as zero
  const holes = mk(Array.from({ length: 26 }, (_, k) => (k === 10 || k === 16 ? null : k < 15 ? 30 : 230)));
  ok(SR.rollAdjust(holes).rolls.length === 1 && SR.rollAdjust(holes).rolls[0].date === dayN(15), 'a session without a gap is skipped in the comparison');
  // lastGap comes from the last three sessions only
  const stale = mk(Array.from({ length: 26 }, (_, k) => (k >= 23 ? null : 30)));
  ok(SR.dailyFor(stale, dayN(26)).lastGap === null && SR.dailyFor(mk(Array.from({ length: 26 }, (_, k) => (k === 25 ? null : 30))), dayN(26)).lastGap === 30, 'the newest known gap must be within the last three sessions');

  // the roll day itself: the gap at the mark against the last close's
  const before = mk(Array.from({ length: 26 }, (_, k) => 30 - k)), base = SR.dailyFor(before, dayN(26));
  ok(SR.dailyAtMark(base, base.lastGap + 20) === base && SR.dailyAtMark(base, null) === base && SR.dailyAtMark(null, 5) === null, 'an ordinary gap at the mark, or none: the same stats object, untouched');
  const m = SR.dailyAtMark(base, base.lastGap + 210);
  ok(near(m.mid, base.mid + 210, 1e-6) && near(m.lower, base.lower + 210, 1e-6) && near(m.upper, base.upper + 210, 1e-6) && m.prevClose === base.prevClose + 210 && m.prevOpen === base.prevOpen + 210,
    'on the roll day the midline, the bands and yesterday\'s close all move by the jump');
  ok(near(m.sd, base.sd, 1e-9) && m.prevDown === base.prevDown && m.asOf === base.asOf && m.rolledToday === 210 && m.rolls.length === 1 && m.rolls[0].date === 'today', 'the spread of the closes does not change, and the roll is reported as today\'s');
  ok(m.adr < base.adr && m.adr > base.adr * 0.98 && base.mid === SR.dailyFor(before, dayN(26)).mid, 'the average range is recomputed on the moved prices; the day\'s own stats are not changed');

  // a hole INSIDE the 20 sessions: no context until 20 sessions stand on the near side of it
  {
    const iso = (n) => new Date(Date.UTC(2026, 0, 5) + n * 864e5).toISOString().slice(0, 10);
    const sess = (offs) => offs.map((n, k) => ({ date: iso(n), open: 100 + k, high: 102 + k, low: 99 + k, close: 101 + k }));
    const wk = (from, count) => { const o = []; for (let n = from; o.length < count; n++) if (new Date(Date.UTC(2026, 0, 5) + n * 864e5).getUTCDay() % 6) o.push(n); return o; };
    const early = wk(0, 25), late = wk(early[24] + 200, 25);          // 25 weekday sessions, 200 days of nothing, 25 more
    const all = sess(early.concat(late));
    const dayAfter = (k) => iso(late[k] + (new Date(Date.UTC(2026, 0, 5) + (late[k] + 1) * 864e5).getUTCDay() % 6 ? 1 : 3));
    ok(SR.dailyFor(all.slice(0, 25), iso(early[24] + 1)) !== null, 'twenty sessions with only weekends between them: a context');
    ok(SR.dailyFor(all.slice(0, 26), dayAfter(0)) === null && SR.dailyFor(all.slice(0, 44), dayAfter(18)) === null, 'one session, or nineteen, after a long hole: the window would reach across it, so no context');
    const first = SR.dailyFor(all.slice(0, 45), dayAfter(19));
    ok(first !== null && first.window[0].date === iso(late[0]) && first.asOf === iso(late[19]), 'the twentieth session after the hole is the first day with a context, built on those twenty alone');
    // a long weekend is not a hole: Friday to the Tuesday after a Monday with no session is four days
    const offs = wk(0, 25).filter((n) => n !== 28);                  // drop a Monday near the end: Friday -> Tuesday inside the 20
    const lw = sess(offs);
    ok(SR.dailyFor(lw, iso(offs[offs.length - 1] + 1)) !== null && SR.MAX_STALE_DAYS === 5, 'a four-day step inside the window (a long weekend) is ordinary');
  }

  // gaps from two series of 30-minute bars: the last regular bar BOTH have
  const et = (iso, min) => Date.parse(`${iso}T00:00:00Z`) + 5 * 3600e3 + min * 60000;   // winter: ET = UTC-5
  const bars = (iso, mins, f) => mins.map((x) => ({ datetime: et(iso, x), open: f(x), high: f(x), low: f(x), close: f(x) }));
  const full = [570, 600, 630, 900, 930], sig = bars('2026-01-05', [540].concat(full, [960]), (x) => 20000 + x), px = bars('2026-01-05', full, (x) => 19900 + x - (x === 930 ? 7 : 0));
  const half = bars('2026-01-06', [570, 600, 750, 780], (x) => 20000 + x), halfPx = bars('2026-01-06', [570, 600, 750], (x) => 19950 + x);
  const gm = SR.gapsFrom30m(sig.concat(half, bars('2026-01-07', full, () => 20000)), px.concat(halfPx));
  ok(gm.get('2026-01-05') === 107 && gm.get('2026-01-06') === 50 && !gm.has('2026-01-07') && gm.size === 2, `the gap at the last bar both series have: a full day, a half day, and none for a day the index was shut (${JSON.stringify([...gm])})`);
  const ws = SR.withGaps(SR.sessionsFrom30m(sig.concat(half)), gm);
  ok(ws.length === 2 && ws[0].gap === 107 && ws[1].gap === 50 && ws[0].close === 20930, 'and it is attached to the session of that date');
  // a 5m session built from candles that carry the pricing close
  const s5 = SR.sessionOf5m('2026-01-05', [{ m: 570, open: 1, high: 2, low: 1, close: 2, px: 1.5 }, { m: 575, open: 2, high: 3, low: 2, close: 3, px: 2.25 }]);
  ok(s5.gap === 0.75 && SR.sessionOf5m('2026-01-05', [{ m: 570, open: 1, high: 2, low: 1, close: 2 }]).gap === undefined, 'a session from 5m candles takes its gap from the last candle, when the candles carry the pricing close');
}

(async () => {
  // ── 2) December 2026, the real history ─────────────────────────────────────────────────────────────────────────
  const FX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'state-rule-roll-2026-12.json'), 'utf8'));
  const cand = (r) => ({ datetime: r[0], open: r[1], high: r[2], low: r[3], close: r[4] });
  const nq30 = FX.nq30.map(cand), ndx30 = FX.ndx30.map(cand);
  const sessions = SR.withGaps(SR.sessionsFrom30m(nq30), SR.gapsFrom30m(nq30, ndx30)), bare = sessions.map(({ gap, ...x }) => x);
  for (const [date, mid] of Object.entries(FX.recordedMidline)) {
    ok(near(SR.dailyFor(bare, date).mid, mid, 0.006), `${date}: without the gap, the midline is the one the live engine recorded (${SR.dailyFor(bare, date).mid.toFixed(2)} / ${mid})`);
  }
  const gapOf = (d) => sessions.find((s) => s.date === d).gap;
  ok(gapOf('2026-12-11') < 30 && gapOf('2026-12-14') > 270 && gapOf('2026-12-15') > 260, `the gap in the real history: ${gapOf('2026-12-11').toFixed(1)} on 12-11, ${gapOf('2026-12-14').toFixed(1)} on 12-14`);
  ok(sessions.find((s) => s.date === '2026-11-26').gap === undefined && sessions.find((s) => s.date === '2026-11-27').gap > 0, 'Thanksgiving (futures only) has no gap; the half day after it has one');
  const d11 = SR.dailyFor(sessions, '2026-12-11'), d14 = SR.dailyFor(sessions, '2026-12-14'), d15 = SR.dailyFor(sessions, '2026-12-15'), d16 = SR.dailyFor(sessions, '2026-12-16'), d17 = SR.dailyFor(sessions, '2026-12-17');
  ok(d11.rolls.length === 0 && near(d11.mid, 26812.6, 0.006) && d14.rolls.length === 0 && near(d14.mid, 26726.5, 0.006), 'before the roll, and on the morning of the roll day, the history shows no roll and the midline is unchanged');
  ok([d15, d16, d17].every((d) => d.rolls.length === 1 && d.rolls[0].date === '2026-12-14' && near(d.rolls[0].jump, 281.45)), `from 12-15 the roll is in the history: ${JSON.stringify(d15.rolls)}`);
  ok(near(d15.mid, 26673.85 + 281.45 * 19 / 20, 0.02) && near(d16.mid, 26619.8 + 281.45 * 18 / 20, 0.02) && d17.mid - SR.dailyFor(bare, '2026-12-17').mid > 235,
    `the midline is lifted by the jump times the share of December-contract closes (12-15 ${d15.mid.toFixed(2)}, 12-16 ${d16.mid.toFixed(2)}, 12-17 ${d17.mid.toFixed(2)})`);
  ok(d15.prevClose === 26238.5 && d15.lastGap > 270, 'yesterday\'s close, already on the new contract, is not moved');

  // the roll day, marker by marker, from the candle closes the prod engine recorded
  const day = FX.day, cl = new Map(day.candles.map((r) => [r[0], { m: r[0] - 5, open: r[1], high: r[2], low: r[3], close: r[4], px: r[5] }]));
  const barsAt = (mark) => day.candles.filter((r) => r[0] <= mark).map((r) => ({ m: r[0] - 5, open: r[1], high: r[2], low: r[3], close: r[4] }));
  const name = (x) => (x > 0 ? 'bull' : x < 0 ? 'bear' : 'none');
  let bullsBefore = 0, bullsAfter = 0, bearsKept = 0, reproduced = 0;
  const open = cl.get(575).open;
  for (const [mark, recMid, recState, ema] of day.markers) {
    const c = cl.get(mark), gapNow = c.close - c.px, bars = barsAt(mark);
    if (near(d14.mid, recMid, 0.006) && name(SR.stateDir(c.close, d14.mid, open)) === recState) reproduced++;
    const fixed = SR.dailyAtMark(d14, gapNow);
    const st = name(SR.stateDir(c.close, fixed.mid, open));
    if (recState === 'bull') { bullsBefore++; if (st === 'bull') bullsAfter++; ok(st === 'none' && fixed.mid > c.close && near(fixed.mid, recMid + gapNow - d14.lastGap, 0.02), `12-14 ${Math.floor(mark / 60)}:${String(mark % 60).padStart(2, '0')}: recorded bull, now none (price ${c.close}, midline ${recMid} -> ${fixed.mid.toFixed(2)})`); }
    if (recState === 'bear' && st === 'bear') bearsKept++;
    const A = { '5m': { ema } };
    for (const k of SR.KINDS) {
      const was = SR.SIGNALS[k](A, null, { state: { daily: d14, bars, markMin: mark } }).openSide, now = SR.SIGNALS[k](A, null, { state: { daily: fixed, bars, markMin: mark } }).openSide;
      if (now === 'bull') ok(false, `12-14 ${mark} ${k}: still opens a bull`);
      if (was === 'bear' && now !== 'bear') ok(false, `12-14 ${mark} ${k}: a bear open was lost`);
    }
    const tr = SR.TRACES.plain7(A, null, { state: { daily: fixed, bars, markMin: mark } });
    if (mark === 630) ok(/^\+2\d\d(\.\d+)? today$/.test(tr.inputs.contractRoll) && near(tr.inputs.midline, fixed.mid, 0.006) && /moved by the roll gap/.test(tr.inputs.note), `the trace says the midline was moved for a roll today (${tr.inputs.contractRoll})`);
  }
  ok(reproduced === 7, `without the fix, the recorded midline and state are reproduced at all seven markers (${reproduced})`);
  ok(bullsBefore === 5 && bullsAfter === 0 && bearsKept === 2, `the five false bull markers of 12-14 are gone and the two bear markers stand (${bullsBefore} -> ${bullsAfter}, ${bearsKept} bears)`);
  ok(SR.TRACES.plain7({ '5m': { ema: 1 } }, null, { state: { daily: d11, bars: barsAt(630), markMin: 630 } }).inputs.contractRoll === undefined, 'a day with no roll in its window says nothing about one');
  ok(/^\+281\.45 on 2026-12-14$/.test(SR.TRACES.plain7({ '5m': { ema: 1 } }, null, { state: { daily: d15, bars: barsAt(630), markMin: 630 } }).inputs.contractRoll), 'the days after name the roll and its date');

  // ── 3) the live context builder on that history ───────────────────────────────────────────────────────────────
  {
    const et = (min) => Date.parse('2026-12-14T00:00:00Z') + 5 * 3600e3 + min * 60000;
    const starts = day.candles.map((r) => et(r[0] - 5)), byStart = new Map(day.candles.map((r) => [et(r[0] - 5), { open: r[1], high: r[2], low: r[3], close: r[4] }]));
    const series = { '5m': { starts, byStart } };
    const upTo = (rows, iso) => rows.filter((c) => SR.etOf(c.datetime).date < iso);
    let asked = [], mode = 'ok';
    const deps = () => ({ getMinuteBars: async (sym, o) => { asked.push(sym);
      if (sym === 'NDX') { if (mode === 'px-fails') throw new Error('schwab 503'); if (mode === 'px-empty') return []; return upTo(ndx30, '2026-12-14'); }
      return upTo(nq30, '2026-12-14'); } });
    cs._resetStateContext(); cs._setDeps(deps());
    const c1030 = cl.get(630), T = et(630);
    const ctx = await cs._stateContext('/NQ', series, T, { priceSymbol: 'NDX', gapNow: c1030.close - c1030.px });
    ok(asked.join() === '/NQ,NDX', `the pricing symbol's history is fetched beside the signal's (${asked.join()})`);
    ok(!ctx.error && ctx.daily.rolledToday > 270 && near(ctx.daily.mid, 26726.5 + ctx.daily.rolledToday, 0.02) && ctx.markMin === 630, `live, 12-14 10:30: the midline the engine recorded (26726.5) is moved by today's roll (${ctx.daily && ctx.daily.rolledToday}) to ${ctx.daily && ctx.daily.mid.toFixed(2)}`);
    ok(SR.contextProblem(ctx) === null && SR.SIGNALS.plain7({ '5m': { ema: 26891.65 } }, null, { state: ctx }).openSide === null && SR.SIGNALS.persist3({ '5m': { ema: 26891.65 } }, null, { state: ctx }).openSide === null && SR.SIGNALS.themes7({ '5m': { ema: 26891.65 } }, null, { state: ctx }).openSide === null,
      'and none of the three families opens the bull it opened that morning');
    const st = cs.status().stateContext;
    ok(st.ok && st.rollCheck && st.rollCheck.against === 'NDX' && st.rollCheck.lastGap < 30 && st.rollCheck.gapNow > 270 && st.rollCheck.rolls.length === 1 && near(st.midline, ctx.daily.mid, 0.006), `status() shows the check (${JSON.stringify(st.rollCheck)})`);
    // an ordinary gap at the mark: the day's stats as fetched, and no second fetch
    const calm = await cs._stateContext('/NQ', series, T, { priceSymbol: 'NDX', gapNow: 12 });
    ok(asked.length === 2 && calm.daily.rolledToday === undefined && near(calm.daily.mid, 26726.5, 0.006), 'the history is fetched once a day; with an ordinary gap the midline is the recorded one');
    // no gap handed in (a tick without a price): no check, no move
    ok((await cs._stateContext('/NQ', series, T, { priceSymbol: 'NDX' })).daily.rolledToday === undefined, 'no gap at the mark: nothing is moved');
    // the day after, the roll comes from the history itself
    cs._resetStateContext(); asked = [];
    cs._setDeps({ getMinuteBars: async (sym) => (sym === 'NDX' ? upTo(ndx30, '2026-12-15') : upTo(nq30, '2026-12-15')) });
    const next = await cs._stateContext('/NQ', { '5m': { starts: [], byStart: new Map() } }, Date.parse('2026-12-15T15:30:00Z'), { priceSymbol: 'NDX', gapNow: 285.4 });
    ok(near(next.daily.mid, 26941.22, 0.02) && next.daily.rolledToday === undefined && next.daily.rolls[0].date === '2026-12-14', `live, 12-15: the roll is read from the history, midline ${next.daily.mid.toFixed(2)} (recorded without the fix: 26673.85)`);
    // NO PRICING HISTORY -> NO CONTEXT. An unchecked midline is the bug.
    for (const m of ['px-fails', 'px-empty']) {
      cs._resetStateContext(); cs._setDeps(deps()); mode = m;
      const bad = await cs._stateContext('/NQ', series, T, { priceSymbol: 'NDX', gapNow: 296 });
      ok(bad.error && SR.SIGNALS.plain7({ '5m': { ema: 1 } }, null, { state: bad }).reason === 'state-no-context' && cs.status().stateContext.ok === false, `${m}: no context, and the signal opens nothing (${bad.error})`);
      mode = 'ok';
      const again = await cs._stateContext('/NQ', series, T, { priceSymbol: 'NDX', gapNow: 296 });
      ok(!again.error && again.daily.rolledToday > 270, `${m}: the failure is not kept; the next tick has its context`);
    }
    ok(/cannot be ruled out/.test((await (async () => { cs._resetStateContext(); cs._setDeps(deps()); mode = 'px-empty'; const x = await cs._stateContext('/NQ', series, T, { priceSymbol: 'NDX', gapNow: 1 }); mode = 'ok'; return x; })()).error), 'the reason given is that a roll cannot be ruled out');
    // one instrument for both (no future, no roll): as before, one fetch, no check
    cs._resetStateContext(); asked = []; cs._setDeps(deps());
    const single = await cs._stateContext('/NQ', series, T, { priceSymbol: '/NQ', gapNow: 0 });
    ok(asked.join() === '/NQ' && near(single.daily.mid, 26726.5, 0.006) && cs.status().stateContext.rollCheck === null, 'signal and pricing on the same symbol: one fetch, no roll check');
    cs._resetStateContext(); cs._setDeps({});
  }

  // ── 4) September 2026 in the backtest dataset, through the engine ─────────────────────────────────────────────
  const DIR = path.join(__dirname, '../../../tests/backtest/backtest-data-5m-combined');
  if (!fs.existsSync(DIR)) console.log('  (backtest dataset not present: the engine checks are skipped)');
  else {
    const E = require('../../src/candle-spread/backtest/backtest-v6-5m');
    const { optsFor } = require('../../src/candle-spread/backtest/opts-for');
    const ST = require('../../src/candle-spread/signals/signal-trace');
    const inR = (ms) => { const m = SR.etOf(ms).min; return m >= 570 && m < 960; };
    const days = E.load5mDays(DIR, (f) => /2026-(08|09|10)-/.test(f)).filter((d) => d.bars.some((b) => inR(b.dt)));
    const isoOf = (d) => SR.etOf(d.bars.find((b) => inR(b.dt)).dt).date;
    const ses = [], fixed = new Map(), old = new Map();
    for (const d of days) { const iso = isoOf(d); fixed.set(iso, SR.dailyFor(ses, iso)); old.set(iso, SR.dailyFor(ses.map(({ gap, ...x }) => x), iso)); const s = SR.sessionOfDayBars(iso, d.bars); if (s) ses.push(s); }
    ok(ses.every((s) => typeof s.gap === 'number') && ses.find((s) => s.date === '2026-09-14').gap - ses.find((s) => s.date === '2026-09-11').gap > 250, 'the dataset\'s sessions carry their gap, and it jumps on 2026-09-14');
    const withCtx = [...fixed.keys()].filter((k) => fixed.get(k) && old.get(k));
    const touched = withCtx.filter((k) => Math.abs(fixed.get(k).mid - old.get(k).mid) > 1e-9);
    ok(touched.length === 19 && touched[0] === '2026-09-15' && touched[18] === '2026-10-09' && near(fixed.get('2026-09-15').mid - old.get('2026-09-15').mid, fixed.get('2026-09-15').rolls[0].jump * 19 / 20, 0.006),
      `the 19 sessions after the roll day have a moved midline, 2026-09-15 to 2026-10-09 (${touched.length}: ${touched[0]} .. ${touched[touched.length - 1]})`);
    ok(withCtx.length - touched.length > 20 && withCtx.filter((k) => !touched.includes(k)).every((k) => JSON.stringify({ ...fixed.get(k), lastGap: 0, rolls: 0, window: 0 }) === JSON.stringify({ ...old.get(k), lastGap: 0, rolls: 0, window: 0 })),
      `every other day's stats are unchanged, to the last digit (${withCtx.length - touched.length} days)`);
    // the engine: v31 (all seven markers) on the roll day and two days later, with the context as it was and as it is
    const v = cs.buildRuns().find((r) => r.variant === 'v31-10-unc'), tracer = ST.traceFor('v31-10-unc');
    const env = { intradayIV: true, hasPx: true, noWings: false, where: 'test', openFillModel: 'ladder', subBarFill: '1m' };
    const run = (iso, daily) => { const log = [], d = days.find((x) => isoOf(x) === iso);
      const r = E.runDay5m(d.bars, (A, p, c) => v.signalFn(A, p, { ...c, cfg: v.signalCfg || {} }), { ...optsFor(v, env), stateDaily: daily, decisionLog: log, traceFn: (A, p, c) => tracer(A, p, { ...c, cfg: v.signalCfg || {} }) });
      return { r, sig: log.filter((e) => e.action === 'signal'), bulls: log.filter((e) => e.action === 'signal' && e.openSide === 'bull').length }; };
    const a14 = run('2026-09-14', old.get('2026-09-14')), b14 = run('2026-09-14', fixed.get('2026-09-14'));
    // old.get() has no gap, so the engine's roll-day check cannot act on it: that run IS the rule before the fix
    ok(a14.bulls === 2 && b14.bulls === 0, `the roll day in the engine: two bull opens before the fix, none after (${a14.bulls} -> ${b14.bulls})`);
    const tr = b14.sig.find((e) => /12:00$/.test(e.et)).trace;
    ok(/today$/.test(tr.inputs.contractRoll) && tr.inputs.midline - old.get('2026-09-14').mid > 250 && tr.tags.state === 'none', `and the 12:00 trace shows the moved midline and no state (${tr.inputs.contractRoll}, ${tr.inputs.midline})`);
    const a16 = run('2026-09-16', old.get('2026-09-16')), b16 = run('2026-09-16', fixed.get('2026-09-16'));
    ok(a16.bulls === 7 && b16.bulls === 0 && b16.sig.find((e) => /10:30$/.test(e.et)).trace.inputs.contractRoll === `+${fixed.get('2026-09-16').rolls[0].jump} on 2026-09-14`, `two days later: seven bull opens before, none after (${a16.bulls} -> ${b16.bulls})`);
    const quiet = '2026-10-20', aq = run(quiet, old.get(quiet)), bq = run(quiet, fixed.get(quiet));
    ok(aq.r.terminal === bq.r.terminal && aq.r.opens === bq.r.opens && JSON.stringify(aq.sig.map((e) => e.openSide)) === JSON.stringify(bq.sig.map((e) => e.openSide)), `a day with no roll in its window runs exactly as before (${quiet}: ${bq.r.terminal})`);
  }

  console.log(`state rule roll: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
