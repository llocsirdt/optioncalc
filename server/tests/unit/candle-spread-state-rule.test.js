'use strict';
// STATE RULE SIGNAL (signals/state-rule.js; v30 / v31 / v32, 2026-12-07). The pure module — the roster, the engine
// parity and the live gates are pinned in candle-spread-state-rule-live.test.js.
//   1) daily stats: midline / bands / yesterday's close / down close / average range from exactly the 20 sessions
//      BEFORE today; never today's own; a hole in the history (newest session too old) is refused
//   2) sessions from 30-minute candles on the ET clock (EST and EDT), regular hours only, half days, a missing 09:30 bar
//   3) today's candles: only completed, only today's regular session — from a live series and from backtest day bars
//   4) the state: above midline + green -> bull, at/below + red -> bear, mixed -> nothing; ties count as not-above
//   5) v31 plain7: seven markers, nothing in between
//   6) v30 persist3: 10:30 / 11:30 / 13:00 only, and only when the marker before showed the same state
//   7) v32 themes7: each theme on and off, late-only themes before 10:30, bull + bear together -> nothing
//   8) no look-ahead: candles at/after the mark cannot change the read
//   9) no context -> no open, with the reason; the trace's `fired` is the decision
//
// Run: node server/tests/run-unit.js state-rule
const SR = require('../../src/candle-spread/signals/state-rule');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

// ── fixtures ────────────────────────────────────────────────────────────────────────────────────────────────────
// 20 sessions, closes alternating 19900 / 20100 -> midline 20000, sd 100, bands 19800 / 20200; every range 200 on
// an open of 20000 -> average range 1%. lastUp: yesterday closed at 20100 after 19900 (up) or the reverse (down).
const TODAY = '2026-12-04';
function weekdaysBefore(iso, n) { const out = []; const d = new Date(`${iso}T12:00:00Z`); while (out.length < n) { d.setUTCDate(d.getUTCDate() - 1); if (d.getUTCDay() % 6) out.unshift(d.toISOString().slice(0, 10)); } return out; }
function sessions({ lastUp = true, n = 20, before = TODAY } = {}) {
  return weekdaysBefore(before, n).map((date, i) => { const close = ((n - 1 - i) % 2 === 0) === lastUp ? 20100 : 19900; return { date, open: 20000, high: 20100, low: 19900, close }; });
}
const DAILY = SR.dailyStats(sessions());                         // prior close 20100 (up day)
const DAILY_DN = SR.dailyStats(sessions({ lastUp: false }));     // prior close 19900 (down day)
// today's 5m candles from the open: closes = the close of each candle starting 09:30, 09:35, ...
function bars(open, closes) { let prev = open; return closes.map((c, i) => { const b = { m: 570 + 5 * i, open: prev, high: Math.max(prev, c), low: Math.min(prev, c), close: c }; prev = c; return b; }); }
const flat = (open, P, n) => bars(open, Array(n).fill(P));
const ctxAt = (daily, bs, markMin) => ({ state: { daily, bars: bs, markMin } });
const sig = (kind, daily, bs, markMin, ema) => SR.SIGNALS[kind]({ '5m': { ema: ema == null ? null : ema } }, null, ctxAt(daily, bs, markMin));
const nBars = (markMin) => (markMin - 570) / 5;                  // candles completed by a mark

// ── 1) daily ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  ok(near(DAILY.mid, 20000) && near(DAILY.sd, 100) && near(DAILY.lower, 19800) && near(DAILY.upper, 20200), `midline and bands (${DAILY.mid} +- ${DAILY.sd})`);
  ok(DAILY.prevClose === 20100 && DAILY.prevDown === false && DAILY_DN.prevClose === 19900 && DAILY_DN.prevDown === true, 'yesterday\'s close and whether it closed down');
  ok(near(DAILY.adr, 0.01), `average daily range 1% (${DAILY.adr})`);
  ok(DAILY.asOf === '2026-12-03' && DAILY.n === 20, `as of the last prior session (${DAILY.asOf})`);
  ok(SR.dailyStats(sessions({ n: 19 })) === null && SR.dailyStats(null) === null, 'fewer than 20 sessions -> no daily');
  const long = [...sessions({ n: 5, before: weekdaysBefore(TODAY, 20)[0] }).map((s) => ({ ...s, close: 5, high: 6, low: 4, open: 5 })), ...sessions()];
  ok(near(SR.dailyStats(long).mid, 20000), 'only the last 20 sessions count');
  ok(SR.dailyStats(sessions().map((s, i) => (i === 3 ? { ...s, close: 0 } : s))) === null, 'a broken session in the window -> no daily');
  // an equal close counts as a down close (not above the close before)
  const eq = sessions(); eq[19] = { ...eq[19], close: eq[18].close };
  ok(SR.dailyStats(eq).prevDown === true, 'a flat close counts as not-up');
  // dailyFor never reads today or later
  const withToday = [...sessions(), { date: TODAY, open: 1, high: 2, low: 1, close: 1 }, { date: '2026-12-07', open: 1, high: 2, low: 1, close: 1 }];
  ok(near(SR.dailyFor(withToday, TODAY).mid, 20000) && SR.dailyFor(withToday, TODAY).asOf === '2026-12-03', 'dailyFor ignores today\'s and later sessions');
  ok(SR.dailyFor(sessions(), '2026-12-07') !== null, 'a weekend gap (4 days) is fine');
  ok(SR.dailyFor(sessions(), '2026-12-09') === null, 'newest session 6 days old -> refused (a hole must not pass as yesterday)');
}

// ── 2) sessions from 30-minute candles ──────────────────────────────────────────────────────────────────────────
{
  const utc = (iso, hhmm, offH) => Date.parse(`${iso}T${hhmm}:00Z`) + offH * 3600e3;   // ET wall clock -> epoch
  const day = (iso, offH, { skipOpen = false, lastMin = 930 } = {}) => {
    const out = [];
    for (let m = 480; m <= 1020; m += 30) {                       // 08:00 .. 17:00 ET, so pre- and post-market are in the feed
      if (skipOpen && m === 570) continue;
      if (m > lastMin && m < 960) continue;
      const hh = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      const rth = m >= 570 && m < 960, px = rth ? 20000 + m : 99999;   // out-of-hours prices are absurd on purpose
      out.push({ datetime: utc(iso, hh, offH), open: px, high: px + 5, low: px - 5, close: px + 1 });
    }
    return out;
  };
  const ses = SR.sessionsFrom30m([...day('2026-12-03', 5), ...day('2026-07-01', 4), ...day('2026-12-02', 5, { skipOpen: true }), ...day('2026-11-27', 5, { lastMin: 750 })]);
  ok(ses.map((s) => s.date).join() === '2026-07-01,2026-11-27,2026-12-03', `sessions oldest first; the day without a 09:30 bar is dropped (${ses.map((s) => s.date).join()})`);
  const w = ses.find((s) => s.date === '2026-12-03'), su = ses.find((s) => s.date === '2026-07-01'), half = ses.find((s) => s.date === '2026-11-27');
  ok(w.open === 20570 && w.close === 20931 && w.bars === 13 && w.lastMin === 930, `winter (EST): open at 09:30, close = the 15:30 bar's close (${w.open} / ${w.close})`);
  ok(su.open === 20570 && su.close === 20931 && su.bars === 13, 'summer (EDT): the same session on the ET clock');
  ok(w.high === 20935 && w.low === 20565, 'high / low are regular-hours only (no 99999 pre-market print)');
  ok(half.lastMin === 750 && half.close === 20751, 'half day: the close is the last regular bar there is');
  ok(SR.sessionsFrom30m([]).length === 0 && SR.sessionsFrom30m(null).length === 0, 'no candles -> no sessions');
}

// ── 3) today's candles ──────────────────────────────────────────────────────────────────────────────────────────
{
  const et = (iso, m) => Date.parse(`${iso}T00:00:00Z`) + 5 * 3600e3 + m * 60000;          // December: ET = UTC-5
  const starts = [], byStart = new Map();
  const add = (iso, m, px) => { const s = et(iso, m); starts.push(s); byStart.set(s, { open: px, high: px + 1, low: px - 1, close: px }); };
  for (let m = 570; m < 960; m += 5) add('2026-12-03', m, 111);                             // yesterday
  for (let m = 480; m < 570; m += 5) add(TODAY, m, 222);                                    // today, pre-market
  for (let m = 570; m <= 600; m += 5) add(TODAY, m, 20000 + m);                             // today, up to the candle forming at 10:00
  const got = SR.barsFromSeries({ starts, byStart }, et(TODAY, 600));
  ok(got.map((b) => b.m).join() === '570,575,580,585,590,595', `live: today's completed regular candles only (${got.map((b) => b.m).join()})`);
  ok(got[0].open === 20570 && got[5].close === 20595, 'live: the candle values come through');
  ok(SR.barsFromSeries({ starts, byStart }, et(TODAY, 570)).length === 0, 'live: at 09:30 nothing has closed yet');
  // backtest day bars: dt is the MARK (candle end); a synthetic official-close bar is not a candle
  const mk = (iso, mark, px, extra) => ({ dt: et(iso, mark), analysis: { '5m': { open: px, high: px + 1, low: px - 1, close: px } }, ...(extra || {}) });
  const dayBars = [mk('2026-12-03', 960, 111), mk(TODAY, 570, 222), mk(TODAY, 575, 20570), mk(TODAY, 580, 20575), mk(TODAY, 585, 20580), mk(TODAY, 960, 20580, { officialClose: true })];
  ok(SR.barsFromDayBars(dayBars, 4).map((b) => b.m).join() === '570,575,580', 'backtest: candle start = mark - 5; the 09:30 mark is the 09:25 candle (pre-market) and is out');
  ok(SR.barsFromDayBars(dayBars, 5).map((b) => b.m).join() === '570,575,580', 'backtest: the synthetic 16:00 settle bar is skipped');
  const s = SR.sessionOfDayBars(TODAY, dayBars);
  ok(s && s.open === 20570 && s.close === 20580 && s.bars === 3, 'backtest: a day\'s session for the daily history');
  ok(SR.sessionOfDayBars(TODAY, dayBars.slice(0, 2)) === null, 'backtest: a day with no 09:30 candle is not a session');
}

// ── 4) the state ────────────────────────────────────────────────────────────────────────────────────────────────
{
  ok(SR.stateDir(20010, 20000, 20005) === 1, 'above the midline and green -> bull');
  ok(SR.stateDir(19990, 20000, 19995) === -1, 'below the midline and red -> bear');
  ok(SR.stateDir(20010, 20000, 20020) === 0 && SR.stateDir(19990, 20000, 19980) === 0, 'above + red, below + green -> neither');
  ok(SR.stateDir(20000, 20000, 20000) === -1, 'exactly at the midline and at the open counts as at/below + red -> bear');
  ok(SR.stateDir(20000, 20000, 19990) === 0, 'at the midline but green -> neither');
}

// ── 5) v31 plain7 ───────────────────────────────────────────────────────────────────────────────────────────────
{
  for (const m of SR.MARKERS) {
    ok(sig('plain7', DAILY, flat(20040, 20060, nBars(m)), m).openSide === 'bull', `plain ${m}: above + green -> bull`);
    ok(sig('plain7', DAILY, flat(19990, 19960, nBars(m)), m).openSide === 'bear', `plain ${m}: below + red -> bear`);
  }
  const r = sig('plain7', DAILY, flat(20080, 20060, nBars(600)), 600);
  ok(r.openSide === null && r.reason === 'state-neither', 'above + red -> nothing');
  ok(SR.MARKERS.join() === '585,600,630,660,690,720,780', 'the seven markers: 09:45 10:00 10:30 11:00 11:30 12:00 13:00');
  for (const m of [575, 590, 615, 645, 750, 840, 900, 955]) {
    const x = sig('plain7', DAILY, flat(20040, 20060, nBars(m)), m);
    ok(x.openSide === null && x.reason === 'state-not-a-marker', `plain: nothing at a non-marker (${m})`);
  }
}

// ── 6) v30 persist3 ─────────────────────────────────────────────────────────────────────────────────────────────
{
  const path = (open, at) => bars(open, Array.from({ length: 42 }, (_, i) => at(575 + 5 * i)));   // at(mark) = the close of the candle ending there
  const allBull = path(20040, () => 20060), cut = (bs, m) => bs.slice(0, nBars(m));
  for (const [m, prev] of [[630, 600], [690, 660], [780, 720]]) {
    const h = sig('persist3', DAILY, cut(allBull, m), m);
    ok(h.openSide === 'bull' && h.reason === 'state-bull-held', `persist ${m}: bull now and at ${prev} -> bull`);
    const fresh = path(20040, (mark) => (mark === prev ? 20030 : 20060));   // at `prev` the price was under the open (above + red)
    const f = sig('persist3', DAILY, cut(fresh, m), m);
    ok(f.openSide === null && f.reason === 'state-bull-fresh', `persist ${m}: the state was not there at ${prev} -> nothing (${f.reason})`);
    const flip = path(19990, (mark) => (mark === prev ? 19960 : 20060));    // bear at `prev`, "bull" now
    ok(sig('persist3', DAILY, cut(flip, m), m).openSide === null, `persist ${m}: the OTHER state at ${prev} does not count`);
    const bear = path(19990, () => 19960);
    const b = sig('persist3', DAILY, cut(bear, m), m);
    ok(b.openSide === 'bear' && b.reason === 'state-bear-held', `persist ${m}: bear now and at ${prev} -> bear`);
  }
  for (const m of [585, 600, 660, 720]) ok(sig('persist3', DAILY, cut(allBull, m), m).reason === 'state-not-a-marker', `persist: ${m} is not one of its markers`);
  // only the marker immediately before matters: 10:00 for 10:30, not 09:45
  const early = path(20040, (mark) => (mark === 585 ? 20030 : 20060));
  ok(sig('persist3', DAILY, cut(early, 630), 630).openSide === 'bull', 'persist 630: a miss at 09:45 does not matter, 10:00 does');
  // held count (a tag): consecutive core markers before this one with the same state
  ok(SR.sessionFacts(ctxAt(DAILY, cut(allBull, 630), 630).state).held === 2, 'held = 2 at 10:30 when 09:45 and 10:00 agreed');
  ok(SR.sessionFacts(ctxAt(DAILY, cut(early, 630), 630).state).held === 1, 'held = 1 when only 10:00 agreed');
  ok(SR.sessionFacts(ctxAt(DAILY, cut(allBull, 585), 585).state).held === 0, 'held = 0 at the first marker');
  ok(SR.sessionFacts(ctxAt(DAILY, flat(20080, 20060, nBars(600)), 600).state).held === -1, 'held = -1 with no state');
}

// ── 7) v32 themes7 ──────────────────────────────────────────────────────────────────────────────────────────────
{
  // bull state after a down close (any marker)
  const up = flat(19950, 20060, nBars(585));                      // above the midline, green; open 19950 vs prior close 19900: +0.25 ranges
  ok(sig('themes7', DAILY_DN, up, 585, 20000).openSide === 'bull' && sig('themes7', DAILY_DN, up, 585, 20000).reason === 'theme-bull-after-down-close', 'bull state + yesterday down -> bull');
  ok(sig('themes7', DAILY, flat(20110, 20160, nBars(585)), 585, 20000).reason === 'theme-none', 'bull state + yesterday up, before 10:30 -> nothing');
  // the three bear legs and the bull themes, one at a time, on the facts themselves
  const F = (o) => ({ markMin: 630, marker: true, dir: 0, prevDown: false, firstHour: null, belowEma: false, belowTwap: false, red: false, bigGapUp: false, gapDownHeld: false, farBelowPrev: false, lowInBands: false, ...o });
  ok(SR.decide('themes7', F({ dir: -1 })).reason === 'theme-none', 'bear state alone is not a theme');
  for (const leg of ['gapDownHeld', 'farBelowPrev', 'lowInBands']) ok(SR.decide('themes7', F({ dir: -1, [leg]: true })).side === 'bear', `bear state + ${leg} -> bear`);
  ok(SR.decide('themes7', F({ dir: 0, lowInBands: true, gapDownHeld: true })).side === null, 'the bear legs need the bear state');
  for (const dip of ['belowEma', 'belowTwap', 'red']) ok(SR.decide('themes7', F({ firstHour: 'green_above', [dip]: true })).side === 'bull', `green-above first hour + ${dip} -> bull`);
  ok(SR.decide('themes7', F({ firstHour: 'green_above' })).side === null, 'a green-above first hour with no dip is not the theme');
  ok(SR.decide('themes7', F({ firstHour: 'red_above', red: true })).side === null && SR.decide('themes7', F({ firstHour: 'green_below', red: true })).side === null, 'the dip theme needs green AND above');
  ok(SR.decide('themes7', F({ markMin: 600, firstHour: 'green_above', red: true })).side === null, 'the dip theme does not exist before 10:30');
  ok(SR.decide('themes7', F({ dir: 1, bigGapUp: true })).side === 'bull' && SR.decide('themes7', F({ dir: 0, bigGapUp: true })).side === null, 'big gap up needs the bull state');
  ok(SR.decide('themes7', F({ markMin: 600, dir: 1, bigGapUp: true })).side === null, 'the big-gap theme does not exist before 10:30');
  const both = SR.decide('themes7', F({ dir: -1, lowInBands: true, firstHour: 'green_above', red: true }));
  ok(both.side === null && both.reason === 'theme-conflict' && both.fired.length === 2, 'a bull theme and the bear theme together -> nothing');
  ok(SR.decide('themes7', F({ marker: false, dir: 1, prevDown: true })).reason === 'state-not-a-marker', 'themes only at the markers');
  // the computed legs, end to end
  // rising paths below: a perfectly flat path sits exactly ON its own average, which counts as a dip (at/under)
  const rise = (from, n) => Array.from({ length: n }, (_, i) => from + i);
  const gapUp = bars(20210, rise(20260, nBars(630)));             // open 20210 vs prior close 20100: +0.55 ranges
  const fu = SR.sessionFacts(ctxAt(DAILY, gapUp, 630).state, 20000);
  ok(fu.bigGapUp === true && near(fu.gapN, (20210 / 20100 - 1) / 0.01) && sig('themes7', DAILY, gapUp, 630, 20000).reason === 'theme-big-gap-up-green', `gap up of ${fu.gapN.toFixed(2)} ranges, still green -> bull at 10:30`);
  ok(sig('themes7', DAILY, bars(20190, rise(20260, nBars(630))), 630, 20000).reason === 'theme-none', 'a 0.45-range gap is not big');
  const gapDn = bars(20060, Array(nBars(585)).fill(19990));       // open 20060 vs 20100: -0.2 ranges, never back to 20100
  const fd = SR.sessionFacts(ctxAt(DAILY, gapDn, 585).state, 20000);
  ok(fd.gapDownHeld === true && fd.dir === -1, 'a gap down that has not traded back to yesterday\'s close');
  const filled = bars(20060, [20105, 19990, 19990]);              // traded up through 20100 first
  ok(SR.sessionFacts(ctxAt(DAILY, filled, 585).state, 20000).gapDownHeld === false, 'once the gap fills it is no longer "held"');
  ok(SR.sessionFacts(ctxAt(DAILY, flat(20090, 19990, 3), 585).state, 20000).gapDownHeld === false, 'a 0.05-range gap is not a gap');
  const far = SR.sessionFacts(ctxAt(DAILY, flat(20090, 20018, 3), 585).state, 20000), notFar = SR.sessionFacts(ctxAt(DAILY, flat(20090, 20021, 3), 585).state, 20000);
  ok(far.farBelowPrev === true && notFar.farBelowPrev === false, 'far below yesterday\'s close = 0.4 average ranges (20100 -> 20019.6)');
  ok(SR.sessionFacts(ctxAt(DAILY, flat(20090, 19899, 3), 585).state, 20000).lowInBands === true && SR.sessionFacts(ctxAt(DAILY, flat(20090, 19901, 3), 585).state, 20000).lowInBands === false,
    'low in the bands = the lowest quarter (below 19900 on 19800-20200 bands)');
  // the dip theme, end to end: a green first hour above the midline, then back under the open at 11:00
  const dip = bars(20040, [...Array(12).fill(20080), ...Array(6).fill(20030)]);
  const fdp = SR.sessionFacts(ctxAt(DAILY, dip, 660).state, 20100);
  ok(fdp.firstHour === 'green_above' && fdp.red === true && fdp.dir === 0, 'first hour green and above; now red vs the open (no state)');
  ok(sig('themes7', DAILY, dip, 660, 20100).reason === 'theme-dip-after-green-hour' && sig('plain7', DAILY, dip, 660, 20100).openSide === null, 'the dip theme opens a bull where the plain rule opens nothing');
  const emaOnly = bars(20040, rise(20080, 18));                   // last close 20097, above its own average and the open
  ok(sig('themes7', DAILY, emaOnly, 660, 20100).reason === 'theme-dip-after-green-hour' && sig('themes7', DAILY, emaOnly, 660, 20070).reason === 'theme-none', 'at/under the 5m 9-EMA is a dip; above it (and above the average and the open) is not');
  ok(sig('themes7', DAILY, bars(20040, Array(18).fill(20080)), 660, 20070).reason === 'theme-dip-after-green-hour', 'a price exactly on today\'s average counts as at/under it');
  ok(sig('themes7', DAILY, emaOnly, 660, null).reason === 'theme-none', 'no EMA available -> that leg is simply off');
}

// ── 8) no look-ahead ────────────────────────────────────────────────────────────────────────────────────────────
{
  const base = flat(20040, 20060, nBars(600));
  const future = [...base, ...bars(20060, [10, 99999, 5]).map((b, i) => ({ ...b, m: 600 + 5 * i }))];
  for (const k of SR.KINDS) ok(JSON.stringify(sig(k, DAILY_DN, base, 600, 20000)) === JSON.stringify(sig(k, DAILY_DN, future, 600, 20000)), `${k}: candles at/after the mark change nothing`);
  ok(JSON.stringify(SR.sessionFacts(ctxAt(DAILY, base, 600).state, 20000)) === JSON.stringify(SR.sessionFacts(ctxAt(DAILY, future, 600).state, 20000)), 'the facts (high, low, average) ignore later candles');
}

// ── 9) no context; trace ────────────────────────────────────────────────────────────────────────────────────────
{
  const good = flat(20040, 20060, nBars(600));
  const cases = [[undefined, 'no context supplied'], [{ error: 'fetch failed' }, 'fetch failed'], [{ daily: null, bars: good, markMin: 600 }, 'no daily history'],
    [{ daily: DAILY, bars: [], markMin: 600 }, 'no regular-session candles'], [{ daily: DAILY, bars: good.slice(1), markMin: 600 }, '09:30 candle is missing'],
    [{ daily: DAILY, bars: good.slice(0, 4), markMin: 600 }, 'closes at this mark is missing']];
  for (const [state, why] of cases) {
    ok(SR.contextProblem(state).includes(why), `problem: ${why}`);
    for (const k of SR.KINDS) { const r = SR.SIGNALS[k]({ '5m': {} }, null, { state }); ok(r.openSide === null && r.reason === 'state-no-context', `${k}: ${why} -> no open`); }
  }
  ok(SR.contextProblem({ daily: DAILY, bars: good, markMin: 600 }) === null, 'a complete context has no problem');
  for (const k of SR.KINDS) {
    for (const [d, bs, m] of [[DAILY_DN, flat(19950, 20060, nBars(630)), 630], [DAILY, flat(19990, 19960, nBars(690)), 690], [DAILY, flat(20080, 20060, nBars(600)), 600], [DAILY, flat(20040, 20060, nBars(615)), 615]]) {
      const A = { '5m': { ema: 20000 } }, ctx = { ...ctxAt(d, bs, m), heldBull: true, isFifteen: true }, s = SR.SIGNALS[k](A, null, ctx), t = SR.TRACES[k](A, null, ctx);
      ok(t.reason === s.reason && t.fired === (s.openSide ? s.reason : null), `${k} @${m}: the trace's fired / reason are the decision (${t.reason})`);
      ok(t.triggers.filter((x) => x.active).length === (s.openSide ? 1 : 0) || (k === 'themes7' && s.openSide), `${k} @${m}: active triggers match the open`);
      ok(t.family === 'state-rule' && t.kind === k && t.tags && typeof t.tags.heldMarkers === 'number' && t.inputs.midline === 20000, `${k} @${m}: inputs and tags recorded`);
    }
    const none = SR.TRACES[k]({ '5m': {} }, null, { state: { error: 'boom' } });
    ok(none.reason === 'state-no-context' && none.inputs.problem === 'boom' && none.fired === null, `${k}: a missing context is traced with its reason`);
  }
  ok(SR.SIGNALS.plain7 === SR.SIGNALS.plain7 && typeof SR.SIGNALS.persist3 === 'function' && SR.KINDS.length === 3, 'one stable function object per kind');
  let threw = false; try { SR.stateSignal('nope'); } catch (e) { threw = true; }
  ok(threw, 'an unknown kind throws');
  ok(SR.etOf(Date.parse('2026-12-04T15:30:00Z')).min === 630 && SR.etOf(Date.parse('2026-07-01T13:30:00Z')).min === 570 && SR.etOf(Date.parse('2026-12-04T04:59:00Z')).date === '2026-12-03', 'ET clock across EST / EDT and midnight');
}

console.log(`state rule: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
