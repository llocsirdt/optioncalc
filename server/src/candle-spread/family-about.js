'use strict';
// PLAIN-WORDS DESCRIPTION OF EACH STRATEGY, for the UI (compare page's backtest table: click a variant id).
// Served by the server with the runs index so the page stays presentation-only. Source of truth for the
// wording: docs/strategies/README.md (comparison table) and the per-family docs; keep the two in step.
const FAMILY = {
  v0: { name: 'classic tent', what: 'Classic 15-minute price-action breakout; the cover shares the short strike (a "tent").',
    open: '15m candle closes green and makes a new high -> bull; red and a new low -> bear.',
    cover: 'An opposite-colour 15m candle that failed to extend the prior extreme.' },
  v1: { name: 'classic halfway', what: 'v0, with the cover\'s short strike walked halfway to the underlying (a condor, not a tent).',
    open: 'As v0.', cover: 'As v0; cover geometry halfway.' },
  v2: { name: 'classic at-money', what: 'v0, with the cover\'s short strike at the underlying (widest cover; can give up the guaranteed floor).',
    open: 'As v0.', cover: 'As v0; cover geometry at the money.' },
  v3: { name: 'classic, risk-armed', what: 'v0 geometry, but the standing cover goes on only once armed (book risk or a cheap lock), not at birth.',
    open: 'As v0.', cover: 'As v0, plus continuous covering once armed.' },
  v4: { name: 'multi-timeframe', what: 'The discretionary multi-timeframe read: 1/5/15/60m Bollinger + 9 EMA confluence as support/resistance.',
    open: '15m closes: overextension reversal (closed back inside a band), grind top/bottom, or a gated trend continuation.',
    cover: 'Overextension/grind flip, or active cover into an opposing cluster of 3+ timeframes.' },
  v5: { name: 'trend-flip', what: 'v4 plus a trend-flip exit.',
    open: 'v4\'s signals.', cover: 'v4\'s, plus: when the 15m close and 9 EMA cross the midline against you, cover the book and take the new side.' },
  v6: { name: '5-minute', what: 'v5 acting every 5 minutes instead of only at 15m closes.',
    open: 'v5\'s at 15m closes; between them, flips on a 2-bar-confirmed 5m reversal the 15m agrees with.',
    cover: 'v5\'s, plus an early cover when the 5m trend turns against the held side for two bars.' },
  v7: { name: 'be-wrong', what: 'v6 that can be wrong without going flat: opens the opposite side while still holding, without covering the loser.',
    open: 'v6\'s, plus a "be-wrong" opposite open on a 15m reversal candle that breaks the prior extreme.',
    cover: 'v6\'s, per side: only the wrong-way side is covered.' },
  v8: { name: 'proactive', what: 'v6 signal with proactive covering and reopen-after-cover. (Its $3,000 at-risk "churn" cap was turned off 2026-10-14.)',
    open: 'v6\'s, plus a re-open at the same strikes when a cover fills inside the same 15m window.', cover: 'v6\'s, plus a cover on any position marking >= 80% of the width.' },
  v9: { name: 'be-wrong + proactive', what: 'v7 signal with proactive covering and reopen-after-cover.',
    open: 'v7\'s, plus a re-open at the same strikes when a cover fills inside the same 15m window.', cover: 'v7\'s, plus a cover on any position marking >= 80% of the width.' },
  // FEATURE-TEST FAMILIES (user, 2026-10-19): a complete copy of the parent family with ONE feature added, named
  // v<parent><tag>. Everything not stated here is the parent's.
  v9sg: { name: 'v9 + stack gate', what: 'v9 with a stack gate: no adding to a side while the NQ trend points against it.',
    open: 'v9\'s, except an ADD (the side already holds an uncovered position) is skipped while the NQ 15m or 60m trend '
      + '(5m close vs that timeframe\'s 9 EMA, confirmed by the candle) points against the side. First opens are never gated.',
    cover: 'v9\'s.' },
  v9ob: { name: 'v9 + open block', what: 'v9 that never opens against the trend.',
    open: 'v9\'s, except an open against trend A (15m structural trend agreeing with the last completed hourly candle) is dropped.',
    cover: 'v9\'s (a dropped open\'s cover side still acts).' },
  v9ls: { name: 'v9 + lock-and-stop', what: 'v9 that stops opening for the day once the book floor reaches $0.',
    open: 'v9\'s, until the first time the book floor (working opens counted as filled) is >= $0; from then on no new opens '
      + 'of any kind for the rest of the day (signal, trend-floor, re-strike, reopen-after-cover).',
    cover: 'v9\'s — covers, give-ups and floor raises keep working the positions already held.' },
  // NATURAL COVER (2026-10-17 backtest ef8b80c; live SIMULATE-ONLY 2026-10-23). v6 with the book protected by OPENS
  // instead of per-position covers; every rule in natural-cover.js (shared by the live trader and the backtest).
  v12: { name: 'natural cover', what: 'v6 opens, no per-position covers: the book is protected by reversal-opens (REVs) at the '
      + 'prior short strike and a jump guard. Simulate-only — runs to be watched, not traded.',
    open: 'v6\'s. An ADD (the side already holds a live position) needs the NQ 15m candle at its outer band, max 3 adds a side. '
      + 'A REV opens the other side when the book\'s bias side touched an outer band (NDX RTH 5m or NQ 60m), its last open is '
      + '<= 30 min old and the zigzag run (20 pt, NDX 1m) is >= 40 pt (60 without a band/EMA line at the extreme); struck at '
      + 'the paired position\'s short, pair + REV <= 1.15 W. Jump guard: book mark at spot +- the 15-min p95 move through '
      + '-lossMax opens the protective vertical.',
    cover: 'None per position (no continuous, signal, proactive or cover-to-stack cover). A filled REV marks its pair offset. '
      + 'Hedges (floor raise, wings, offsets) and the governor are v6\'s.',
    shared: 'Shared with v6: day-loss governor, placement G, open ladder, floor raise / wings / offsets, late-day guard. '
      + 'Not used: continuous covers, give-up and stall cover (they act on covers, of which there are none).' },
  v13: { name: 'natural cover + late covers', what: 'v12 plus the roster\'s continuous cover, placed only once a live position is '
      + '30 minutes old. Simulate-only — runs to be watched, not traded.',
    open: 'v12\'s (REVs, ADD gate, jump guard).',
    cover: 'v6\'s continuous cover + ladder, only on a position that is not offset by a REV, not a guard, and >= 30 min since '
      + 'its fill. No signal, proactive or cover-to-stack covers.',
    shared: 'Shared with v6: day-loss governor, placement G, open ladder, continuous cover + ladder / give-up / stall cover on '
      + 'the covers it does place (after 30 min), floor raise / wings / offsets, late-day guard.' },
  // OPENS-ONLY BB FADE (2026-10-21 backtest; live SIMULATE-ONLY 2026-10-23). None of the shared machinery below applies.
  v20: { name: 'BB fade, opens only', what: 'Fades a 5-minute close beyond both the 15m and 60m Bollinger bands; opens only, '
      + 'every position held to the close. Simulate-only — runs to be watched, not traded.',
    open: '5m /NQ close below BOTH the last completed 15m and 60m lower BB(20,2) -> bull; above both uppers -> bear. '
      + 'Strikes as v9 (placement G; centred on -cATM).',
    cover: 'None: no covers, hedges, give-up or floor guards; settled at the 16:00 NDX close.',
    shared: 'Kept: day-loss cap on opens (none on -unc), the open walk ladder (one working open, cancelled on a reversal, '
      + 're-struck after 10 min at its cap), the leg ledger, the 09:30-15:55 action window. Nothing else.' },
  v21: { name: 'BB fade, opens only, priced strike', what: 'v20 with the strike chosen by price: the spread whose real mark '
      + 'is closest to f x width. Simulate-only — runs to be watched, not traded.',
    open: 'v20\'s signal; strike = the vertical priced closest to f x W (f = 0.50 / 0.55 / 0.60, the -fNN suffix), nearest '
      + 'the money on a tie; walked up to (f + v9 cap - 0.50) x W.',
    cover: 'None: no covers, hedges, give-up or floor guards; settled at the 16:00 NDX close.',
    shared: 'Kept: day-loss cap on opens (none on -unc), the open walk ladder (one working open, cancelled on a reversal, '
      + 're-struck after 10 min at its cap), the leg ledger, the 09:30-15:55 action window. Nothing else.' },
  // STATE RULE (research 2026-12-06; live SIMULATE-ONLY 2026-12-07). Opens only; none of the shared machinery applies.
  v30: { name: 'state rule + persistence, opens only', what: 'Trades with the day\'s state at 10:30, 11:30 and 13:00, only once that '
      + 'state has already held for a marker; every position held to the close. Simulate-only — runs to be watched, not traded.',
    open: 'At the 10:30 / 11:30 / 13:00 5m close: /NQ above the daily midline (mean of the 20 regular-session closes before today) '
      + 'AND above today\'s 09:30 open -> bull; at/below both -> bear — and only if the same state was there at 10:00 / 11:00 / 12:00. '
      + 'Strikes centred on the NDX price.',
    cover: 'None: no covers, hedges, give-up or floor guards; settled at the 16:00 NDX close.',
    shared: 'Kept: day-loss cap on opens (none on -unc), the open walk ladder (one working open, cancelled on a reversal, '
      + 're-struck after 10 min at its cap), the leg ledger, the 09:30-15:55 action window. Nothing else.' },
  v31: { name: 'state rule, opens only', what: 'Trades with the day\'s state at seven fixed times from 09:45 to 13:00; every '
      + 'position held to the close. The control for v30 and v32. Simulate-only — runs to be watched, not traded.',
    open: 'At the 09:45 / 10:00 / 10:30 / 11:00 / 11:30 / 12:00 / 13:00 5m close: /NQ above the daily midline (mean of the 20 '
      + 'regular-session closes before today) AND above today\'s 09:30 open -> bull; at/below both -> bear; otherwise nothing. '
      + 'Strikes centred on the NDX price.',
    cover: 'None: no covers, hedges, give-up or floor guards; settled at the 16:00 NDX close.',
    shared: 'Kept: day-loss cap on opens (none on -unc), the open walk ladder (one working open, cancelled on a reversal, '
      + 're-struck after 10 min at its cap), the leg ledger, the 09:30-15:55 action window. Nothing else.' },
  v32: { name: 'state themes, opens only', what: 'v31\'s seven times, but only when a second fact agrees with the state; every '
      + 'position held to the close. Simulate-only — runs to be watched, not traded.',
    open: 'Bull: bull state after a down close; or (from 10:30) a dip after a green, above-midline first hour; or (from 10:30) bull '
      + 'state after a big gap up. Bear: bear state with a clean downtrend (gap down never filled, 0.4+ average ranges under '
      + 'yesterday\'s close, or low in the daily bands). A bull and a bear theme together open nothing. Strikes centred on the NDX price.',
    cover: 'None: no covers, hedges, give-up or floor guards; settled at the 16:00 NDX close.',
    shared: 'Kept: day-loss cap on opens (none on -unc), the open walk ladder (one working open, cancelled on a reversal, '
      + 're-struck after 10 min at its cap), the leg ledger, the 09:30-15:55 action window. Nothing else.' },
  // TAKE-PROFIT TENT (2026-12-08, user: never close a position — offset it). The parent's opens plus one resting tent.
  ...Object.fromEntries([['v30', 'persistence'], ['v31', 'state rule'], ['v32', 'state themes']].map(([par, short]) => [`${par}tp`, {
    name: `${short}, take-profit tent`,
    what: `${par}'s opens, and profit is taken by OFFSETTING, never by closing: every filled open gets the opposite spread on its `
      + 'short strike (the tent), resting at the price that locks 30% of the width. It fills once the open is worth about 0.90 of '
      + 'its width; the pair is then held to the close. Simulate-only — runs to be watched, not traded.',
    open: `Exactly ${par}'s signal and placement (see ${par}).`,
    cover: 'One resting tent per open: the opposite spread sharing the open\'s short strike, limit = width - open cost - 0.30 x width '
      + '(so a fill locks 30% of the width in both tails, and up to 130% if the close lands on the shared strike). An opening '
      + 'trade — nothing is ever sold to close. The order never moves: no ladder, give-up, stall cover or re-strike. An open '
      + 'the market never carries that far stays uncovered to the 16:00 NDX close.',
    shared: 'Kept: day-loss cap on opens (none on -unc), the open walk ladder (one working open, cancelled on a reversal, '
      + 're-struck after 10 min at its cap), the leg ledger, the 09:30-15:55 action window, and the one resting tent. Nothing else.' }])),
  // AGG ROWS (2026-12-16; SIMULATE-ONLY). The user's reading of the index page's Aggregated Analysis table. Built at
  // their request after the study found the table only predicts in hindsight (its rows repaint for up to 15 minutes).
  ...Object.fromEntries([
    ['v40', 'agg rows, opens only', 'Nothing: no covers, hedges, give-up or floor guards; every open settles at the 16:00 NDX close.', ''],
    ['v41', 'agg rows, tent when blue stops', 'When a blue run stops (rows back at the middle bands), every uncovered position gets its tent — the opposite spread on '
      + 'its short strike, bought at the mark. An opening trade; nothing is ever sold to close. No ladder, give-up or stall cover.', ''],
    ['v42', 'agg rows, tent when blue stops, re-open', 'As v41. And when a blue run stops with nothing uncovered and a position on the bias side already covered, a new '
      + 'spread is opened toward the last bias (the last green / red run today), centred on the last blue row\'s value.', ' Blue stops alternate: cover, then open again.'],
  ].map(([fam, name, cover, extra]) => [fam, {
    name,
    what: 'Opens a bull spread when a run of green rows in the Aggregated Analysis table stops, and a bear spread when a run of red rows does.'
      + `${extra} Simulate-only — runs to be watched: the 2026-12-16 study found no edge in this rule when the table is read as it stood at the time.`,
    open: 'At a 5m close, on the 1m table AS SEEN at that close: a run of 3+ green rows (BB Σ >= 2: stretched down to the lower bands on 1m + 5m + 15m) '
      + 'followed by 2+ rows that are not green -> bull; the same with red (BB Σ <= -2) -> bear. Signals on /NQ regular-session rows. The spread is '
      + 'CENTRED ON THE LAST COLOURED ROW\'S VALUE (moved onto NDX by the basis), not on the current price. Price rule: bull at 0.55 x width or less, '
      + 'bear at 0.50 x width or less; a dearer spread rests at that price and is cancelled after 10 minutes.',
    cover,
    shared: 'Kept: day-loss cap on opens (none on -unc), the open walk ladder (one working open, cancelled on a reversal), the leg ledger, '
      + 'the 09:30-15:55 action window. No at-the-money fallback. Nothing else.' }])),
};
// Everything below the signal is shared by every strategy (see docs/strategies/README.md).
const SHARED = 'Shared by all: day-loss governor, placement G (deepest ITM inside a price band), open ladder, '
  + 'continuous covers + ladder, give-up, stall cover (15 min), late-day guard (15:00), floor raise (spreads first, 4:1 near / 8:1 far, trend-sided 3:1 with the trend / 5:1 against; '
  + 'also the must-fix past the loss cap and peak-banking wings with an upside term).';

// v<n>[tag]-W[-cATM][-fNN][-unc] — e.g. v9-20-cATM, v9sg-10-unc, v20-40-cATM-unc, v21-10-f55-unc.
function describeVariant(variant) {
  const m = /^(v\d+[a-z]*)-(\d+)(-cATM)?(?:-f(\d+))?(-unc)?$/.exec(String(variant || ''));
  if (!m || !FAMILY[m[1]]) return null;
  const f = FAMILY[m[1]];
  const parts = [];
  if (m[4]) parts.push(`Price target f = ${(Number(m[4]) / 100).toFixed(2)}: the strike priced closest to ${(Number(m[4]) / 100).toFixed(2)} x W.`);
  if (m[3]) parts.push('Fixed-geometry control: strikes centred at the money instead of placement G.');
  if (m[5]) parts.push('Uncapped twin: no day-loss governor — shows what the cap costs; not a candidate to trade.');
  return { family: m[1], name: f.name, width: Number(m[2]), what: f.what, open: f.open, cover: f.cover,
    suffix: parts.length ? parts.join(' ') : null, shared: f.shared || SHARED,
    ...(m[4] ? { priceTarget: Number(m[4]) / 100 } : {}) };
}

module.exports = { FAMILY, describeVariant };
