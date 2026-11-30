# Live engine review, 2026-11-29

**Scope:** five read-only reviewers looked at the open path, the cover path, hedges and the risk layer, the session
lifecycle, and a re-check of every older backlog. Evidence comes from the prod archive for 11-09..11-27 (2,100 run
files). I verified the items marked **verified** in the code myself; the rest carry the reviewers' archive evidence.

## Status of fixes (end of 2026-11-29)
- **Fixed:**
  - #1, #5: 921274f.
  - #6, #7, #10, #11, #13: d3a6302.
  - #8: 28d9277.
  - #9: 09df519.
  - #12: ccccea2 (validated mark, 8-minute walk, 30-minute backstop; recheck off, 1603dd4).
  - #3, chain-monotonic tolerance $0.50: 1603dd4.
  - `structureQuoteSane`: 7a45c98, f6a4e47.
  - Replace on a dead order: cd56117.
- **Measured and kept:** #2 the neighbour check (18% confirmed vs a 61% baseline) and #4 parity-fair (34%), in
  `data/analysis/cover-badquote-vs-next-2026-11-09_11-27.md`.
- **Still open:** #14 leads, early close, the stuck NDX feed, and the lower-priority list.
- **Deploy plan (user, 11-29):** no deploy until every fix below is in, together with the roster trim and the
  ndx-research strategies.

## Tier 1: covers that never fill
1. **verified** The range re-strike throttle is defeated. `placeRestingCover` carries `placedEpoch` but not
   `rangeCheckedAt` (trader.js:487, 4753), so a cover can re-strike every 30 s, and each re-strike resets the 2-look
   dwell.
   - 41,177 re-strikes; 28,664 came within 65 s of the previous one.
   - 4,950 positions affected; 511 ended uncovered.
2. The `cheapOutlier` check compares the cover with the dearer of its k1 / k2 siblings, which share no leg with it.
   An inversion between the siblings is blamed on the cover (spread-quote.js:159).
   - 35% of the 6,799 refusals were against a spread sharing no leg.
   - 466 positions that ended uncovered had at least one such refusal.
3. `chainMonotonic` and the below-zero check have zero tolerance and also test strikes that aren't legs of the cover.
   677 of 1,579 refusals were inversions of $0.50 or less.
4. **lead** The parity-fair box test uses a 5% of width tolerance, against `parityDeviation`'s documented 25%.
   - 13% of ordinary quotes fall below it.
   - 331 positions that ended uncovered were affected.

## Tier 2: opens skipped or misplaced
5. **verified** The stance survives a cancelled or unfilled open. `st.direction` is set at placement (trader.js:936)
   and reset only by a cover signal (2431). 149 `open-skip-conflict` refusals had nothing held.
6. **verified** A credit twin that was only *preferred* (`resolution: 'ideal'`) is treated as *forced*, so the open
   is dropped instead of sent as a debit (trader.js:2550-2585, 857-866). 883 such drops on 11-20..11-27.
7. **verified** cATM on a fallback grid uses half-strikes: half = W/2 = 12.5 when 20W becomes 25W, and likewise
   40W → 50W (spread-logic.js:101). 340 failed opens on 11-20.
8. **lead (cause)** The price bar used for placement can be a partial, frozen 5m bar: 10-16 09:40 +79 pts, 11-27
   09:40 +77 pts. The candle-analyzer base cache is never refreshed.
9. Leg-ledger reservations are never released for cancelled opens or expired hedges. 194 runs end the day holding
   strikes reserved only by never-filled opens.

## Tier 3: engine integrity
10. **verified** The tick doesn't wait for the 30 s worker (index.js:2734), so whole-record writes overlap. EOD
    settlement has the same gap (3158).
11. A `processGroup` exception silently drops the whole candle (index.js:2749). 11-09 15:00 is missing in all 140
    runs, and 11-23 09:30-09:45 too.
12. Floor raises above about $1.70 mid can't reach the approved price within the 10-minute TTL, and each walk step
    resets the dwell. Fill rate is 36% under $1, 6% at $1.70-3, and 0-1% above $3.
13. **verified** `reopenAfterCover` ignores `blockNewOpens` (the brake) and the v9sg stack gate (trader.js:3399).
14. **leads:**
    - the worker skips tradability;
    - a failed 16:00 quote fixes a non-official settle in place;
    - a mid-session deploy keeps the old config label;
    - the chain cache never hits (`timestamp` vs `cachedAt`);
    - EOD doesn't wait for the poller.

## Already known
- Early-close detection (design in the roadmap; needed before 12-24).
- A stuck NDX feed isn't detected (11-02, 40 minutes).

## Lower priority
- **Broker path / brake:**
  - a chained replace leaves the third order (C) live;
  - covers are pulled before the open is known to be sent;
  - the paper/simulate brake strands real orders;
  - there's no boot sweep of working orders;
  - unpriced or wrong-side fills stay pending.
- **Edge cases:**
  - the third-Friday NDX/NDXP root choice;
  - half-day tau uses 16:00;
  - the floor-raise planner and the open gate see different books near the cap;
  - sim and broker treat governor cover deferral differently.

## Needs a decision (design, not just a fix)
- Quote-check tolerances (2-4): measure against what the market did next before loosening anything.
- Fallback opens skip every quote check that the primary placement failed.
- v12/v13 inherit the cover-to-open wait although they never cover.
- An open fill needs weaker evidence than a cover fill (misses count as looks).

## Fix order
1. Batch 1 (clear bugs): 1, 5, 6, 7, 10, 11, 13.
2. Batch 2: 8, 9, 12.
3. Measure 2-4 and agree tolerances with the user.
4. Early close and the stuck feed (before 12-24).
5. Then trim the roster, add the ndx-research strategies, and deploy everything once.
