'use strict';
/**
 * STATE RULE (v30 / v31 / v32, 2026-12-07; LIVE as SIMULATE-ONLY opens-only families).
 *
 * From the NDX day-type research (docs/journal/2026-12-06.md, scripts/ndx-research/marker-book.js). Two facts, read on
 * the SIGNAL series (/NQ regular session) at fixed 5-minute closes ("markers"), sort the days:
 *   SIDE    is the price above the DAILY MIDLINE — the mean of the last 20 regular-session closes, as of yesterday?
 *   COLOUR  is the price above today's 09:30 open (green) or not (red)?
 *   BULL STATE = above and green -> open a bull spread.   BEAR STATE = below and red -> open a bear spread.
 *   Above + red and below + green open nothing.
 * Every open is a debit spread centred on the NDX price and held to the close: the families are opens-only
 * (backtest/opens-only.js), so there are no covers, hedges or guards. Pricing / action on NDX, as everywhere.
 *
 * THREE FAMILIES, one function each (the SAME function object the live trader, the baselines build and any sweep call):
 *   v30  persist3  markers 10:30, 11:30, 13:00, and only when the SAME state was already there at the marker before
 *                  (10:00, 11:00, 12:00). A state that has only just appeared was the weak one in both test periods.
 *   v31  plain7    the plain state rule at all seven markers: 09:45, 10:00, 10:30, 11:00, 11:30, 12:00, 13:00.
 *   v32  themes7   the same seven markers, but only when a second fact agrees (four general themes, below).
 *
 * THEMES (v32):
 *   bull  1  bull state AND yesterday closed down (close not above the close before)
 *   bull  2  from 10:30: the first hour closed green and at/above the midline, AND the price has dipped — at or under
 *            the 5-minute 9-EMA, at or under today's average 5-minute close, or back at/under the open
 *   bull  3  from 10:30: bull state AND a big gap up (open at least 0.5 average daily ranges above yesterday's close)
 *   bear  4  bear state AND a clean downtrend: a gap down (0.15+ ranges) that has never been filled, OR the price at
 *            least 0.4 average ranges under yesterday's close, OR in the lowest quarter of the daily Bollinger bands
 *   A bull theme and the bear theme on the same marker open nothing.
 * The research measured "far under yesterday's close" in VXN-implied sigmas; 0.4 average ranges picks the same days
 * (96% overlap, same win rate) and needs no extra feed.
 *
 * INPUTS. The signal reads ctx.state = { daily, bars, markMin } and A['5m'].ema:
 *   daily    dailyFor() of the 20 regular sessions BEFORE today (never today's own close), taken through
 *            dailyAtMark() at each mark: closes before a contract roll are moved by the roll gap (THE CONTRACT ROLL, below)
 *   bars     today's completed regular-session 5m candles of the signal series, [{ m: start minute ET, open, high,
 *            low, close }], start + 5 <= the mark — nothing that has not closed
 *   markMin  ET minute of the 5m close being decided (585 = 09:45)
 * No context (missing history, a stale daily, no 09:30 candle) -> no open, reason 'state-no-context'.
 *
 * stateTrace: what the signal saw (signal-trace.js shape). `fired` is read from decide() itself, so the trace cannot
 * disagree with the decision. Its `tags` (how long the state has held, yesterday's move, gap, band position) ride on
 * every candle record so live trades can be sliced by the research's refinements later.
 */
const MARKERS = [585, 600, 630, 660, 690, 720, 780];            // 09:45 10:00 10:30 11:00 11:30 12:00 13:00
const PERSIST_AFTER = { 630: 600, 690: 660, 780: 720 };          // v30: marker -> the marker before it that must agree
const GAP_MIN = 0.15, GAP_BIG = 0.5, FAR_BELOW = 0.4, LOW_BAND = 0.25, MAX_STALE_DAYS = 5;
const KINDS = ['persist3', 'plain7', 'themes7'];
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// ET clock of an epoch-ms instant: { date: 'YYYY-MM-DD', min: minute of the day }.
const FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
function etOf(ms) {
  const p = {}; for (const x of FMT.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { date: `${p.year}-${p.month}-${p.day}`, min: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
const dayNumber = (iso) => Math.round(Date.parse(`${iso}T12:00:00Z`) / 864e5);

// ── DAILY ───────────────────────────────────────────────────────────────────────────────────────────────────────
// sessions: PRIOR regular sessions of the signal series, oldest first, [{ date, open, high, low, close }]. Uses the
// last 20. Returns null with fewer. mid / lower / upper = Bollinger(20, 2, population sd) of the closes.
function dailyStats(sessions) {
  if (!Array.isArray(sessions) || sessions.length < 20) return null;
  const s = sessions.slice(-20);
  if (s.some((x) => !(x.close > 0) || !(x.open > 0) || !(x.high >= x.low))) return null;
  const mid = s.reduce((a, x) => a + x.close, 0) / 20;
  const sd = Math.sqrt(s.reduce((a, x) => a + (x.close - mid) ** 2, 0) / 20);
  const last = s[19], before = s[18];
  return { n: 20, asOf: last.date || null, mid, sd, lower: mid - 2 * sd, upper: mid + 2 * sd,
    prevClose: last.close, prevOpen: last.open, prevDown: !(last.close > before.close),
    prevMove: last.close / before.close - 1, adr: s.reduce((a, x) => a + (x.high - x.low) / x.open, 0) / 20 };
}

// Regular sessions from 30-minute candles ({ datetime epoch ms, open, high, low, close }; any hours — futures run 24h).
// A session needs its 09:30 bar; its close is the close of its last regular bar (the 15:30 bar closes at 16:00; on a
// half day the last bar there is). Oldest first.
function sessionsFrom30m(candles) {
  const by = new Map();
  for (const c of candles || []) {
    if (!c || !(c.close > 0)) continue;
    const { date, min } = etOf(c.datetime);
    if (min < 570 || min >= 960) continue;
    if (!by.has(date)) by.set(date, []);
    by.get(date).push({ m: min, open: c.open, high: c.high, low: c.low, close: c.close });
  }
  const out = [];
  for (const date of [...by.keys()].sort()) {
    const b = by.get(date).sort((x, y) => x.m - y.m);
    if (b[0].m !== 570) continue;                                  // no 09:30 bar -> not a usable session
    out.push({ date, open: b[0].open, high: Math.max(...b.map((x) => x.high)), low: Math.min(...b.map((x) => x.low)),
      close: b[b.length - 1].close, bars: b.length, lastMin: b[b.length - 1].m });
  }
  return out;
}

// Regular sessions from a list of days, each a list of 5m candles keyed by their START minute (the baselines build).
// A candle may carry `px` = the PRICING series' close at the same 5m close; the session's gap is read off its last one.
function sessionOf5m(date, bars) {
  const b = (bars || []).filter((x) => x.m >= 570 && x.m < 960).sort((x, y) => x.m - y.m);
  if (!b.length || b[0].m !== 570) return null;
  const last = b[b.length - 1];
  return { date, open: b[0].open, high: Math.max(...b.map((x) => x.high)), low: Math.min(...b.map((x) => x.low)), close: last.close, bars: b.length, lastMin: last.m,
    ...(last.px > 0 ? { gap: last.close - last.px } : {}) };
}

// ── THE CONTRACT ROLL (2026-12-17) ──────────────────────────────────────────────────────────────────────────────
// The signal series is a futures contract (/NQ); the midline is the mean of its last 20 closes. Four times a year the
// continuous symbol moves to the next contract, which trades higher by the carry to its later expiry: +301 points on
// 2026-09-14, about +280 on 2026-12-14. Today's price is then a NEW-contract price measured against a midline of
// OLD-contract closes, so it reads about 1% too far above the midline for the next 20 sessions. On 2026-12-14 that
// turned five "no state" markers into bull states (128 simulated bull positions, 124 lost).
//
// THE FIX the user chose (option 1 of three, 2026-12-17): when a roll is detected, move the closes before it by the
// roll gap. Detection is the gap between the signal series and the pricing series (NDX), which the cash index does
// not share: on ordinary days it changes by a few points from one session to the next (2026-07..11: median 5, largest
// 25, at most 0.08% of the price, also when read at a marker against the prior close), and at a roll by about 1%.
// ROLL_MIN_FRAC sits between, four times the largest ordinary reading and a third of a roll. A market gap is not a
// roll: both series gap together. Nothing changes on a day with no roll in its window.
//
// A session carries `gap` = signal close - pricing close at its last regular bar, when the caller knows it. Sessions
// without one are never compared (the 2022-2025 dataset has no pricing series; its /NQ history is back-adjusted and
// has no rolls in it).
const ROLL_MIN_FRAC = 0.003;
const known = (g) => g != null && Number.isFinite(g);
const shiftBy = (j) => (s) => ({ ...s, open: s.open + j, high: s.high + j, low: s.low + j, close: s.close + j });
// sessions, oldest first -> { sessions: copies with every close BEFORE a roll moved by that roll's jump, rolls: [{ date:
// the first session on the new contract, jump }] }. A jump that is gone again at the next session is a bad reading
// of the gap, not a roll, and is ignored.
function rollAdjust(sessions) {
  let s = (sessions || []).map((x) => ({ ...x }));
  const rolls = [];
  let base = -1;                                                   // the last session whose gap was accepted
  for (let i = 0; i < s.length; i++) {
    if (!known(s[i].gap)) continue;
    if (base >= 0) {
      const jump = s[i].gap - s[base].gap;
      if (Math.abs(jump) >= ROLL_MIN_FRAC * s[i].close) {
        const next = s.slice(i + 1).find((x) => known(x.gap));
        if (next && Math.abs(next.gap - s[i].gap) > Math.abs(jump) / 2) continue;   // it did not hold: skip this reading
        s = s.map((x, k) => (k < i ? shiftBy(jump)(x) : x));
        rolls.push({ date: s[i].date, jump: Math.round(jump * 100) / 100 });
      }
    }
    base = i;
  }
  return { sessions: s, rolls };
}
// The gap of each session from two series of 30-minute candles (signal, pricing): at the last regular bar BOTH have
// that day (a half day ends at different bars for a future and an index), Map(date -> gap).
function gapsFrom30m(signalCandles, pricingCandles) {
  const px = new Map();
  for (const c of pricingCandles || []) if (c && c.close > 0) px.set(c.datetime, c.close);
  const out = new Map();
  for (const c of signalCandles || []) {
    if (!c || !(c.close > 0) || !px.has(c.datetime)) continue;
    const { date, min } = etOf(c.datetime);
    if (min < 570 || min >= 960) continue;
    const cur = out.get(date);
    if (!cur || c.datetime > cur.t) out.set(date, { t: c.datetime, gap: c.close - px.get(c.datetime) });
  }
  return new Map([...out].map(([d, v]) => [d, v.gap]));
}
const withGaps = (sessions, gaps) => (sessions || []).map((s) => (gaps && gaps.has(s.date) ? { ...s, gap: gaps.get(s.date) } : s));

// daily stats for `today` from every session before it; null when there are not 20, the newest is too old, or two
// neighbours among the 20 are more than MAX_STALE_DAYS apart (a hole in the history must not pass as yesterday, nor
// hide inside the window). Closes before a contract roll are moved by the roll gap first.
// Beyond dailyStats(): rolls = the rolls inside the 20-session window, lastGap = the newest known gap (null when the
// last three sessions have none: the roll-day check in dailyAtMark then cannot run), window = the 20 sessions used.
function dailyFor(sessions, today) {
  const prior = (sessions || []).filter((s) => s.date < today);
  const adj = rollAdjust(prior);
  const d = dailyStats(adj.sessions);
  if (!d || !d.asOf) return d;
  if (dayNumber(today) - dayNumber(d.asOf) > MAX_STALE_DAYS) return null;
  const window = adj.sessions.slice(-20);
  // ... and no hole INSIDE the 20 either (2026-12-17). Only the newest session's age was checked, so at the start of
  // the 2026 data the window was one or two 2026 closes and eighteen from December 2025, seven months and a different
  // price series earlier, and the backtest traded on that midline until 20 sessions of 2026 had built up. The longest
  // ordinary step between two sessions is four days (a Friday to the Tuesday after a Monday the futures are shut too).
  for (let k = 1; k < window.length; k++) if (dayNumber(window[k].date) - dayNumber(window[k - 1].date) > MAX_STALE_DAYS) return null;
  const recent = window.slice(-3).reverse().find((x) => known(x.gap));
  return { ...d, lastGap: recent ? recent.gap : null, rolls: adj.rolls.filter((r) => r.date > window[0].date), window };
}
// THE ROLL DAY ITSELF. dailyFor() is built before the session and cannot know that today is on a new contract; the
// gap at the mark can. gapNow = signal close - pricing close at this 5m close. A jump from the newest prior gap of
// ROLL_MIN_FRAC or more moves the whole window by it, for this mark. From the next day the roll is in the sessions.
function dailyAtMark(daily, gapNow) {
  if (!daily || !known(daily.lastGap) || !known(gapNow) || !Array.isArray(daily.window)) return daily;
  const jump = gapNow - daily.lastGap;
  if (Math.abs(jump) < ROLL_MIN_FRAC * daily.prevClose) return daily;
  const window = daily.window.map(shiftBy(jump));
  return { ...dailyStats(window), lastGap: daily.lastGap, window, rolledToday: Math.round(jump * 100) / 100,
    rolls: (daily.rolls || []).concat([{ date: 'today', jump: Math.round(jump * 100) / 100 }]) };
}

// ── TODAY ───────────────────────────────────────────────────────────────────────────────────────────────────────
// Today's completed regular 5m candles from an analysis-builder series (series['5m']: { starts, byStart }) as of mark T.
function barsFromSeries(tf5, T) {
  if (!tf5 || !tf5.starts) return [];
  const today = etOf(T).date, out = [];
  for (let i = tf5.starts.length - 1; i >= 0; i--) {
    const s = tf5.starts[i];
    if (s + 5 * 60000 > T) continue;                               // still forming at T
    const e = etOf(s);
    if (e.date < today) break;
    if (e.date !== today || e.min < 570 || e.min >= 960) continue;
    const c = tf5.byStart.get(s);
    out.push({ m: e.min, open: c.open, high: c.high, low: c.low, close: c.close });
  }
  return out.reverse();
}
// The same from a backtest day (runDay5m bars: { dt = the 5m MARK, analysis }): candles up to and including index i.
// A bar flagged officialClose is the loader's synthetic 16:00 settle bar — it re-uses the previous signal candle, so it
// is not a candle of the signal series and is skipped.
function barsFromDayBars(bars, i) {
  const today = etOf(bars[i].dt).date, out = [];
  for (let j = i; j >= 0; j--) {
    const e = etOf(bars[j].dt - 5 * 60000);                        // the candle STARTS five minutes before its mark
    if (e.date < today) break;
    if (e.date !== today || e.min < 570 || e.min >= 960 || bars[j].officialClose) continue;
    const c = bars[j].analysis && bars[j].analysis['5m']; if (!c) continue;
    out.push({ m: e.min, open: c.open, high: c.high, low: c.low, close: c.close });
  }
  return out.reverse();
}
// One regular session of the signal series from a whole backtest day's bars (the baselines build's daily history).
function sessionOfDayBars(date, bars) {
  const out = [];
  for (const b of bars || []) {
    const e = etOf(b.dt - 5 * 60000);
    if (e.date !== date || e.min < 570 || e.min >= 960 || b.officialClose) continue;
    const c = b.analysis && b.analysis['5m']; if (!c) continue;
    out.push({ m: e.min, open: c.open, high: c.high, low: c.low, close: c.close, ...(b.px && b.px.close > 0 ? { px: b.px.close } : {}) });
  }
  return sessionOf5m(date, out);
}

// +1 bull state / -1 bear state / 0 neither, for a price against the midline and the open.
const stateDir = (P, mid, open) => (P > mid && P > open ? 1 : !(P > mid) && !(P > open) ? -1 : 0);

// Everything the three families read at one mark. null = no usable context (the caller says why via contextProblem).
function sessionFacts(state, ema) {
  const why = contextProblem(state); if (why) return null;
  const { daily, bars, markMin } = state;
  const byM = new Map(bars.map((b) => [b.m, b]));
  const open = byM.get(570).open, cur = byM.get(markMin - 5), P = cur.close;
  const done = bars.filter((b) => b.m < markMin);
  const hi = Math.max(...done.map((b) => b.high)), lo = Math.min(...done.map((b) => b.low));
  const twap = done.reduce((a, b) => a + b.close, 0) / done.length;
  const at = (mk) => { const b = byM.get(mk - 5); return b ? stateDir(b.close, daily.mid, open) : null; };
  const dir = stateDir(P, daily.mid, open);
  // how many core markers in a row, immediately before this mark, showed the same state (-1 = no state now)
  let held = -1;
  if (dir) { held = 0; for (let k = MARKERS.length - 1; k >= 0; k--) { if (MARKERS[k] >= markMin) continue; if (at(MARKERS[k]) === dir) held++; else break; } }
  const gapN = (open / daily.prevClose - 1) / daily.adr;
  const hourBar = markMin >= 630 ? byM.get(625) : null;
  const firstHour = hourBar ? `${hourBar.close > open ? 'green' : 'red'}_${hourBar.close < daily.mid ? 'below' : 'above'}` : null;
  const emaOk = ema != null && Number.isFinite(ema);
  return { markMin, marker: MARKERS.includes(markMin), price: P, open, mid: daily.mid, lower: daily.lower, upper: daily.upper,
    side: P > daily.mid ? 'above' : 'below', colour: P > open ? 'green' : 'red', dir, held,
    prevState: PERSIST_AFTER[markMin] != null ? at(PERSIST_AFTER[markMin]) : null,
    prevDown: daily.prevDown, prevMoveN: daily.prevMove / daily.adr, gapN,
    gapDownHeld: gapN <= -GAP_MIN && hi < daily.prevClose, bigGapUp: gapN >= GAP_BIG,
    pctB: (P - daily.lower) / (daily.upper - daily.lower), lowInBands: (P - daily.lower) / (daily.upper - daily.lower) < LOW_BAND,
    fromPrevN: (P / daily.prevClose - 1) / daily.adr, farBelowPrev: (P / daily.prevClose - 1) / daily.adr <= -FAR_BELOW,
    firstHour, twap, ema: emaOk ? ema : null, belowEma: emaOk ? !(P > ema) : false, belowTwap: !(P > twap), red: !(P > open) };
}
// Why a state context cannot be used (null = usable).
function contextProblem(state) {
  if (!state) return 'no context supplied';
  if (state.error) return String(state.error);
  if (!state.daily) return 'no daily history (20 prior sessions needed)';
  if (!Array.isArray(state.bars) || !state.bars.length) return 'no regular-session candles yet today';
  if (!state.bars.some((b) => b.m === 570)) return 'today\'s 09:30 candle is missing';
  if (!state.bars.some((b) => b.m === state.markMin - 5)) return 'the candle that closes at this mark is missing';
  return null;
}

// ── DECISIONS ───────────────────────────────────────────────────────────────────────────────────────────────────
// f = sessionFacts(). Returns { side: 'bull' | 'bear' | null, reason, fired: [ids] }.
function themesOf(f) {
  const bull = [], bear = [];
  if (f.dir === 1 && f.prevDown) bull.push('bull-after-down-close');
  if (f.markMin >= 630 && f.firstHour === 'green_above' && (f.belowEma || f.belowTwap || f.red)) bull.push('dip-after-green-hour');
  if (f.markMin >= 630 && f.dir === 1 && f.bigGapUp) bull.push('big-gap-up-green');
  if (f.dir === -1 && (f.gapDownHeld || f.farBelowPrev || f.lowInBands)) bear.push('bear-clean-downtrend');
  return { bull, bear };
}
function decide(kind, f) {
  if (!f) return { side: null, reason: 'state-no-context', fired: [] };
  if (!f.marker) return { side: null, reason: 'state-not-a-marker', fired: [] };
  const name = (d) => (d > 0 ? 'bull' : 'bear');
  if (kind === 'plain7') {
    return f.dir ? { side: name(f.dir), reason: `state-${name(f.dir)}`, fired: [`state-${name(f.dir)}`] } : { side: null, reason: 'state-neither', fired: [] };
  }
  if (kind === 'persist3') {
    if (PERSIST_AFTER[f.markMin] == null) return { side: null, reason: 'state-not-a-marker', fired: [] };
    if (!f.dir) return { side: null, reason: 'state-neither', fired: [] };
    if (f.prevState !== f.dir) return { side: null, reason: `state-${name(f.dir)}-fresh`, fired: [] };
    return { side: name(f.dir), reason: `state-${name(f.dir)}-held`, fired: [`state-${name(f.dir)}-held`] };
  }
  if (kind === 'themes7') {
    const t = themesOf(f);
    if (t.bull.length && t.bear.length) return { side: null, reason: 'theme-conflict', fired: [...t.bull, ...t.bear] };
    if (t.bull.length) return { side: 'bull', reason: `theme-${t.bull[0]}`, fired: t.bull };
    if (t.bear.length) return { side: 'bear', reason: `theme-${t.bear[0]}`, fired: t.bear };
    return { side: null, reason: 'theme-none', fired: [] };
  }
  throw new Error(`state-rule: unknown kind '${kind}' (use ${KINDS.join(' / ')})`);
}

// The roster's signal functions: (A, prior, ctx) -> { openSide, reason }. One object per kind, shared by every engine.
function stateSignal(kind) {
  if (!KINDS.includes(kind)) throw new Error(`state-rule: unknown kind '${kind}'`);
  return function (A, prior, ctx) {
    const f = sessionFacts(ctx && ctx.state, A && A['5m'] ? A['5m'].ema : null);
    const d = decide(kind, f);
    return { openSide: d.side, reason: d.reason };
  };
}
const SIGNALS = Object.fromEntries(KINDS.map((k) => [k, stateSignal(k)]));

// ── TRACE (signal-trace.js shape) ───────────────────────────────────────────────────────────────────────────────
const r2 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);
function stateTrace(kind) {
  return function (A, prior, ctx = {}) {
    const out = { family: 'state-rule', kind, stage: ctx.isFifteen === false ? '5m' : '15m',
      held: { bull: !!ctx.heldBull, bear: !!ctx.heldBear }, inputs: {}, triggers: [], fired: null, firedAll: [] };
    const why = contextProblem(ctx.state);
    if (why) { out.reason = 'state-no-context'; out.inputs = { problem: why }; return out; }
    const f = sessionFacts(ctx.state, A && A['5m'] ? A['5m'].ema : null), d = decide(kind, f), P = (name, ok, value) => ({ name, ok: !!ok, value: value == null ? undefined : value });
    out.inputs = { mark: hhmm(f.markMin), marker: f.marker, price: r2(f.price), open: r2(f.open), midline: r2(f.mid), lower: r2(f.lower), upper: r2(f.upper),
      ema5m: r2(f.ema), avgClose: r2(f.twap), prevClose: r2(ctx.state.daily.prevClose), dailyAsOf: ctx.state.daily.asOf,
      // a contract roll inside the 20 sessions (or today): the closes before it were moved by this many points
      ...((ctx.state.daily.rolls || []).length ? { contractRoll: ctx.state.daily.rolls.map((r) => `${r.jump > 0 ? '+' : ''}${r.jump} ${r.date === 'today' ? 'today' : `on ${r.date}`}`).join(', ') } : {}),
      note: 'midline = mean of the 20 regular-session closes before today (closes before a contract roll are moved by the roll gap); price = the 5m candle that just closed' };
    out.tags = { side: f.side, colour: f.colour, state: f.dir > 0 ? 'bull' : f.dir < 0 ? 'bear' : 'none', heldMarkers: f.held, firstHour: f.firstHour,
      prevDown: f.prevDown, prevMoveRanges: r2(f.prevMoveN), gapRanges: r2(f.gapN), gapDownHeld: f.gapDownHeld, bandPos: r2(f.pctB),
      fromPrevRanges: r2(f.fromPrevN), belowEma: f.belowEma, belowAvg: f.belowTwap };
    const bullParts = [P('price above the daily midline', f.price > f.mid, r2(f.mid)), P('price above today\'s open (green)', f.price > f.open, r2(f.open))];
    const bearParts = [P('price at/below the daily midline', !(f.price > f.mid), r2(f.mid)), P('price at/below today\'s open (red)', !(f.price > f.open), r2(f.open))];
    if (kind === 'persist3') {
      const need = PERSIST_AFTER[f.markMin];
      const held = (dir) => P(need != null ? `same state at ${hhmm(need)}` : 'a persistence marker (10:30 / 11:30 / 13:00)', need != null && f.prevState === dir);
      out.triggers.push({ id: 'state-bull-held', label: 'bull state, already there at the marker before -> bull', side: 'bull', enabled: need != null, active: d.side === 'bull', parts: [...bullParts, held(1)] });
      out.triggers.push({ id: 'state-bear-held', label: 'bear state, already there at the marker before -> bear', side: 'bear', enabled: need != null, active: d.side === 'bear', parts: [...bearParts, held(-1)] });
    } else if (kind === 'plain7') {
      out.triggers.push({ id: 'state-bull', label: 'above the midline and green -> bull', side: 'bull', enabled: f.marker, active: d.side === 'bull', parts: bullParts });
      out.triggers.push({ id: 'state-bear', label: 'at/below the midline and red -> bear', side: 'bear', enabled: f.marker, active: d.side === 'bear', parts: bearParts });
    } else {
      const t = themesOf(f), late = f.markMin >= 630;
      out.triggers.push({ id: 'bull-after-down-close', label: 'bull state after a down close -> bull', side: 'bull', enabled: f.marker, active: f.marker && t.bull.includes('bull-after-down-close') && d.side === 'bull',
        parts: [...bullParts, P('yesterday closed down', f.prevDown, r2(f.prevMoveN))] });
      out.triggers.push({ id: 'dip-after-green-hour', label: 'dip after a green, above-midline first hour -> bull', side: 'bull', enabled: f.marker && late, active: f.marker && t.bull.includes('dip-after-green-hour') && d.side === 'bull',
        parts: [P('first hour green and at/above the midline', f.firstHour === 'green_above', f.firstHour || undefined),
          P('price at/under the 5m 9-EMA, today\'s average close, or the open', f.belowEma || f.belowTwap || f.red)] });
      out.triggers.push({ id: 'big-gap-up-green', label: 'big gap up, still above the midline and green -> bull', side: 'bull', enabled: f.marker && late, active: f.marker && t.bull.includes('big-gap-up-green') && d.side === 'bull',
        parts: [...bullParts, P('gap up of 0.5+ average ranges', f.bigGapUp, r2(f.gapN))] });
      out.triggers.push({ id: 'bear-clean-downtrend', label: 'bear state with a clean downtrend -> bear', side: 'bear', enabled: f.marker, active: f.marker && t.bear.length > 0 && d.side === 'bear',
        parts: [...bearParts, P('gap down never filled, 0.4+ ranges under yesterday\'s close, or low in the bands', f.gapDownHeld || f.farBelowPrev || f.lowInBands, r2(f.fromPrevN))] });
    }
    out.fired = d.side ? d.reason : null;
    out.firedAll = d.side ? d.fired : [];
    out.reason = d.reason;
    return out;
  };
}
const TRACES = Object.fromEntries(KINDS.map((k) => [k, stateTrace(k)]));

module.exports = { MARKERS, PERSIST_AFTER, KINDS, GAP_MIN, GAP_BIG, FAR_BELOW, LOW_BAND, MAX_STALE_DAYS, ROLL_MIN_FRAC,
  etOf, dailyStats, dailyFor, dailyAtMark, rollAdjust, gapsFrom30m, withGaps, sessionsFrom30m, sessionOf5m, sessionOfDayBars, barsFromSeries, barsFromDayBars,
  stateDir, sessionFacts, contextProblem, themesOf, decide, stateSignal, stateTrace, SIGNALS, TRACES };
