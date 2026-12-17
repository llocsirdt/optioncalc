'use strict';
/**
 * AGGREGATED-ANALYSIS ROWS, server side (2026-12-16). The index page's "Aggregated Analysis (1m + 5m + 15m)" drawer
 * as a pure module, so research, the backtest and a live strategy read ONE definition of it. The page itself is built by
 * persistence/candle-analyzer.js (createAggregatedAnalysis) and coloured by client/lib/candle-analysis.js
 * (getBBSumRowBackgroundColor); this reproduces both and is checked against the served table (unit test).
 *
 * THE TABLE. One row per 1-minute candle of the REGULAR SESSION (09:30-15:59 ET; the analyzer drops everything else, for
 * futures too, so the series runs from one day's 15:59 straight into the next day's 09:30). Each row carries, for the
 * 1m candle itself and for the 5m and 15m candles that CONTAIN it:
 *   BB score     (middle band - close) / (2 x sigma) on Bollinger(20, 2, population sigma) of that timeframe's closes.
 *                POSITIVE = below the middle band (+1 on the lower band); NEGATIVE = above it (-1 on the upper band).
 *                0 while the timeframe has fewer than 20 candles.
 *   trend score  the last 10 candle-to-candle steps: +1 a higher high, +1 a higher low, +2 a higher close, the same
 *                negative for lower ones (range -40..+40).
 *   BB Σ / Trend Σ   the three scores added.
 * ROW COLOUR, by BB Σ:  GREEN >= 2 (price stretched DOWN to the lower bands on all three)   RED <= -2 (stretched UP)
 *                       BLUE within +-0.5 (back at the middle bands)                        otherwise no colour.
 *
 * ROWS REPAINT. A row takes the scores of the 5m and 15m candles that contain it, and those candles are still forming:
 * until its 5-minute bucket closes a row's 5m score moves with every new minute, and its 15m score for up to 14
 * minutes. So the table "as seen at minute T" is not the table seen later. build() keeps, per minute, the 5m / 15m
 * score AS IT STOOD when that minute closed (p5 / p15); a row's value as seen at T is then
 *     bb1[i] + p5bb[min(T, e5[i])] + p15bb[min(T, e15[i])]            (e5 / e15 = the last minute of the row's bucket)
 * and the settled table is the same with T = infinity. A live rule may only read the as-seen view.
 */
const GREEN = 2, RED = -2, BLUE = 0.5, BB_PERIOD = 20, BB_K = 2, TREND_STEPS = 10;

// BB score of the last value in `closes` (chronological; only the last 20 are read). 0 with fewer than 20 or no spread.
function bbScore(closes) {
  const n = closes.length; if (n < BB_PERIOD) return 0;
  let sum = 0; for (let i = n - BB_PERIOD; i < n; i++) sum += closes[i];
  const mid = sum / BB_PERIOD;
  let v = 0; for (let i = n - BB_PERIOD; i < n; i++) v += (closes[i] - mid) ** 2;
  const sd = Math.sqrt(v / BB_PERIOD); if (!(sd > 0)) return 0;
  return (mid - closes[n - 1]) / (BB_K * sd);
}
// Trend score of the last candle in `candles` (chronological, {high, low, close}; only the last 11 are read).
function trendScore(candles) {
  let s = 0;
  for (let k = candles.length - 1, steps = 0; k >= 1 && steps < TREND_STEPS; k--, steps++) {
    const a = candles[k], b = candles[k - 1];
    s += a.high > b.high ? 1 : a.high < b.high ? -1 : 0;
    s += a.low > b.low ? 1 : a.low < b.low ? -1 : 0;
    s += a.close > b.close ? 2 : a.close < b.close ? -2 : 0;
  }
  return s;
}
const colourOf = (bbSum) => (bbSum >= GREEN ? 'green' : bbSum <= RED ? 'red' : (bbSum >= -BLUE && bbSum <= BLUE) ? 'blue' : null);

// candles: chronological regular-session 1m candles { day:'YYYY-MM-DD', m: ET start minute, open, high, low, close }.
// Returns per-minute arrays (see the header): bb1, tr1, p5bb, p5tr, p15bb, p15tr, e5, e15, and n15 = how many 15m
// candles were complete before the row's own (the row's scores are real from n15 >= 19: twenty 15m closes).
function build(candles) {
  const n = candles.length;
  const out = { n, bb1: new Float64Array(n), tr1: new Float64Array(n), p5bb: new Float64Array(n), p5tr: new Float64Array(n),
    p15bb: new Float64Array(n), p15tr: new Float64Array(n), e5: new Int32Array(n), e15: new Int32Array(n), n15: new Int32Array(n) };
  const closes1 = [], tail1 = [];
  const tf = [5, 15].map((mins) => ({ mins, key: null, cur: null, closes: [], tail: [], start: 0, done: 0 }));
  for (let i = 0; i < n; i++) {
    const c = candles[i];
    closes1.push(c.close); if (closes1.length > BB_PERIOD) closes1.shift();
    tail1.push(c); if (tail1.length > TREND_STEPS + 1) tail1.shift();
    out.bb1[i] = bbScore(closes1); out.tr1[i] = trendScore(tail1);
    for (const t of tf) {
      const key = `${c.day}_${Math.floor(c.m / t.mins) * t.mins}`;
      if (key !== t.key) {   // the bucket before is complete: it joins the history, and its rows learn their last minute
        if (t.cur) { t.done++; t.closes.push(t.cur.close); if (t.closes.length > BB_PERIOD) t.closes.shift(); t.tail.push(t.cur); if (t.tail.length > TREND_STEPS) t.tail.shift();
          const e = t.mins === 5 ? out.e5 : out.e15; for (let k = t.start; k < i; k++) e[k] = i - 1; }
        t.key = key; t.cur = { high: c.high, low: c.low, close: c.close }; t.start = i;
      } else { t.cur.high = Math.max(t.cur.high, c.high); t.cur.low = Math.min(t.cur.low, c.low); t.cur.close = c.close; }
      const bb = bbScore(t.closes.concat([t.cur.close])), tr = trendScore(t.tail.concat([t.cur]));
      if (t.mins === 5) { out.p5bb[i] = bb; out.p5tr[i] = tr; } else { out.p15bb[i] = bb; out.p15tr[i] = tr; out.n15[i] = t.done; }
    }
  }
  for (const t of tf) { const e = t.mins === 5 ? out.e5 : out.e15; for (let k = t.start; k < n; k++) e[k] = n - 1; }
  return out;
}
// Row i as seen once minute T has closed (T >= i). T = Infinity -> the settled table.
function rowAt(b, i, T = Infinity) {
  const a = Math.min(T, b.e5[i]), c = Math.min(T, b.e15[i]);
  const bbSum = b.bb1[i] + b.p5bb[a] + b.p15bb[c], trendSum = b.tr1[i] + b.p5tr[a] + b.p15tr[c];
  return { bbSum, trendSum, bb1: b.bb1[i], bb5: b.p5bb[a], bb15: b.p15bb[c], tr1: b.tr1[i], tr5: b.p5tr[a], tr15: b.p15tr[c], colour: colourOf(bbSum) };
}
const bbSumAt = (b, i, T = Infinity) => b.bb1[i] + b.p5bb[Math.min(T, b.e5[i])] + b.p15bb[Math.min(T, b.e15[i])];
const warm = (b, i) => b.n15[i] >= BB_PERIOD - 1;
// THE AS-SEEN STRIP of row i (the drawer's "Seen" column): its colour at each minute from the minute it appeared until
// its 15m candle closed (or the newest row, while that candle is still open) — 'g' | 'r' | 'b' | '-' per minute, at
// most 15. The last character of a closed candle's strip is the row's settled colour.
function seenStrip(b, i) {
  let s = ''; for (let T = i; T <= b.e15[i]; T++) { const c = colourOf(bbSumAt(b, i, T)); s += c ? c[0] : '-'; }
  return s;
}

/**
 * A COLOUR RUN THAT HAS JUST STOPPED, as seen at minute T. True when the last `wait` rows (T-wait+1 .. T) are NOT
 * `colour`, the row before them is, and it closes a run of at least `minRun` rows of that colour in a row. `from` is the
 * first index the run may reach back to (today's first row: yesterday's rows never count).
 * Returns { anchor, run } (anchor = index of the last coloured row; run = the run's length, capped at T) or null.
 */
function runStopped(b, T, colour, { wait = 2, minRun = 2, from = 0 } = {}) {
  const a = T - wait; if (a < from) return null;
  for (let i = a + 1; i <= T; i++) if (colourOf(bbSumAt(b, i, T)) === colour) return null;
  let run = 0; for (let i = a; i >= from && colourOf(bbSumAt(b, i, T)) === colour; i--) run++;
  return run >= minRun ? { anchor: a, run } : null;
}

module.exports = { GREEN, RED, BLUE, BB_PERIOD, TREND_STEPS, bbScore, trendScore, colourOf, build, rowAt, bbSumAt, warm, seenStrip, runStopped };
