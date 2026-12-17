# Live review, all families: 2026-11-17 to 2026-12-16

Written 2026-12-16 after the close. Source: the production run archive (`candle-spread-archive`, synced the same day),
21 settled sessions. Every figure is the live engine on simulated fills, as recorded; rows are individual variants.

- `four-weeks.md` — every variant over the 21 sessions: the ranked table, one table per family, where each result came
  from, and the result by day.
- `since-12-08.md` — the same for the 7 sessions since v30-v32 and their tents went live (all 184 variants).
- `prior-four-weeks.md` — the same for the 20 sessions before (10-19 to 11-16), run as a check on section 3.
- Rebuild: `node scripts/candle-spread/review-live-families.js 2026-11-17 2026-12-16 --md <file>`.

## 1. The four weeks

| Session | NDX open | Settle | Settle vs open | Day range | Variants up / down / flat | All variants, net |
|---|---|---|---|---|---|---|
| 11-17 | 27,230 | 27,002 | -228 | 678 | 69 / 71 / 0 | -$8,358 |
| 11-18 | 27,177 | 27,116 | -61 | 387 | 81 / 51 / 8 | $95,254 |
| 11-19 | 27,574 | 26,517 | -1,057 | 1,268 | 33 / 107 / 0 | -$311,225 |
| 11-20 | 26,185 | 25,029 | -1,156 | 1,409 | 10 / 129 / 1 | -$678,696 |
| 11-23 | 26,531 | 26,746 | +215 | 588 | 67 / 69 / 4 | -$96,595 |
| 11-24 | 26,298 | 26,214 | -84 | 498 | 57 / 83 / 0 | -$5,457 |
| 11-25 | 25,310 | 26,047 | +737 | 1,111 | 47 / 93 / 0 | -$159,400 |
| 11-27 | 26,480 | 26,726 | +246 | 590 | 2 / 110 / 28 | -$200,700 |
| 11-30 | 26,891 | 27,065 | +175 | 338 | 80 / 68 / 0 | $4,076 |
| 12-01 | 27,204 | 27,524 | +320 | 468 | 50 / 98 / 0 | -$229,859 |
| 12-02 | 27,374 | 27,368 | -7 | 309 | 50 / 70 / 28 | -$92,160 |
| 12-03 | 27,308 | 27,611 | +303 | 487 | 45 / 103 / 0 | -$296,116 |
| 12-04 | 27,120 | 26,895 | -224 | 483 | 50 / 70 / 28 | -$84,519 |
| 12-07 | 26,565 | 26,454 | -111 | 293 | 76 / 72 / 0 | $41,059 |
| 12-08 | 26,560 | 26,691 | +131 | 330 | 37 / 107 / 40 | -$211,377 |
| 12-09 | 26,574 | 26,852 | +279 | 562 | 66 / 82 / 36 | -$16,738 |
| 12-10 | 26,588 | 25,980 | -608 | 980 | 56 / 100 / 28 | -$150,185 |
| 12-11 | 26,016 | 26,313 | +297 | 550 | 17 / 155 / 12 | -$504,255 |
| 12-14 | 26,349 | 25,952 | -397 | 644 | 41 / 143 / 0 | -$404,350 |
| 12-15 | 26,197 | 25,728 | -468 | 415 | 35 / 137 / 12 | -$456,160 |
| 12-16 | 26,119 | 26,253 | +134 | 573 | 64 / 108 / 12 | -$241,273 |

- 14 of 21 sessions settled more than 200 points from the open. The fleet finished up on three: 11-18, 11-30 and 12-07,
  all of them days that settled within 175 points of the open.
- 11-26 was the holiday (no session). 11-27 was the half day: the price froze at the 13:00 close and no open or fill was
  recorded after 13:05, so the day is kept.
- The last recorded bar ends at 15:55; settlement is the 16:00 close. The index moved more than 80 points in those five
  minutes on 7 of the 21 sessions (11-17, 11-19, 11-30, 12-09, 12-14, 12-15, 12-16), after the engine can no longer act.

## 2. Who made money

16 of the 140 variants that ran all 21 sessions finished up.

| Variant | Net | Avg/day | W : L | Days ending with a positive floor | Avg end-of-day floor | Worst day | Max drawdown | Opens/day | Opens refused by the cap/day |
|---|---|---|---|---|---|---|---|---|---|
| v21-20-f50-unc | $10,005 | $476 | 11 : 4 | 0 of 15 | -$5,991 | -$15,785 | -$22,145 | 4.1 | 0.0 |
| v21-10-f55-unc | $9,743 | $464 | 13 : 3 | 0 of 16 | -$2,721 | -$2,915 | -$5,115 | 3.8 | 0.0 |
| v21-10-f60-unc | $8,180 | $390 | 12 : 4 | 0 of 16 | -$2,859 | -$3,030 | -$5,280 | 3.7 | 0.0 |
| v20-10-unc | $8,035 | $383 | 12 : 4 | 0 of 16 | -$2,230 | -$2,525 | -$4,950 | 3.4 | 0.0 |
| v21-40-f60 | $6,497 | $309 | 12 : 4 | 0 of 16 | -$6,053 | -$7,325 | -$14,035 | 2.0 | 2.9 |
| v21-20-f55 | $6,150 | $293 | 11 : 5 | 0 of 16 | -$3,437 | -$4,380 | -$8,535 | 2.5 | 2.3 |
| v21-10-f50-unc | $5,854 | $279 | 10 : 5 | 0 of 15 | -$2,317 | -$2,255 | -$3,935 | 3.2 | 0.0 |
| v21-20-f55-unc | $4,928 | $235 | 13 : 3 | 0 of 16 | -$6,708 | -$22,862 | -$28,437 | 4.6 | 0.0 |
| v21-40-f50 | $4,457 | $212 | 11 : 5 | 0 of 16 | -$4,968 | -$6,380 | -$13,594 | 2.0 | 3.0 |
| v20-20 | $2,480 | $118 | 11 : 5 | 0 of 16 | -$3,292 | -$4,405 | -$8,745 | 2.4 | 2.3 |
| v21-20-f50 | $2,325 | $111 | 9 : 6 | 0 of 15 | -$3,455 | -$4,285 | -$8,470 | 2.5 | 2.2 |
| v4-10 | $1,805 | $86 | 12 : 9 | 3 of 21 | -$929 | -$1,750 | -$3,547 | 11.0 | 3.4 |
| v12-20-cATM | $1,501 | $71 | 12 : 9 | 4 of 21 | -$982 | -$1,935 | -$4,686 | 4.9 | 0.0 |
| v21-20-f60 | $913 | $43 | 11 : 4 | 0 of 15 | -$3,151 | -$3,670 | -$7,140 | 2.0 | 3.0 |
| v21-10-f60 | $660 | $31 | 11 : 5 | 0 of 16 | -$1,579 | -$1,860 | -$3,610 | 2.0 | 2.2 |
| v20-40-cATM | $523 | $25 | 10 : 6 | 0 of 16 | -$5,632 | -$7,430 | -$14,791 | 2.2 | 2.8 |

- 14 of the 16 are the opens-only BB-fade families (v20 / v21). None of them ever ends a day with a positive floor:
  they hold every open to the close.
- The other two are v4-10 and v12-20-cATM.
- The armed variant, v4-40 (account unfunded): -$60,195, 4 up days and 17 down, worst day -$6,385, 2 of 21 days ending
  with a positive floor.

### By the floor rule (days ending with a positive floor), top 12 of the full-window variants

| Variant | Days ending with a positive floor | Avg end-of-day floor | Time with floor >= 0 | W : L | Net | Worst day | Max drawdown | Opens/day | Covered | Median minutes to cover | Uncovered at close/day |
|---|---|---|---|---|---|---|---|---|---|---|---|
| v13-20 | 5 of 21 (24%) | -$1,426 | 5% | 11 : 10 | -$3,208 | -$3,115 | -$9,815 | 8.5 | 56% | 41 | 3.8 |
| v12-20-cATM | 4 of 21 (19%) | -$982 | 12% | 12 : 9 | $1,501 | -$1,935 | -$4,686 | 4.9 | 0% | — | 4.9 |
| v12-20 | 4 of 21 (19%) | -$998 | 12% | 9 : 12 | -$2,197 | -$2,550 | -$5,422 | 5.3 | 0% | — | 5.3 |
| v12-20-unc | 4 of 21 (19%) | -$998 | 12% | 9 : 12 | -$2,197 | -$2,550 | -$5,422 | 5.3 | 0% | — | 5.3 |
| v13-10 | 3 of 21 (14%) | -$855 | 7% | 8 : 13 | -$6,769 | -$1,945 | -$7,779 | 8.1 | 50% | 36 | 4.0 |
| v4-10 | 3 of 21 (14%) | -$929 | 9% | 12 : 9 | $1,805 | -$1,750 | -$3,547 | 11.0 | 85% | 10 | 1.7 |
| v1-10 | 3 of 21 (14%) | -$930 | 7% | 4 : 17 | -$9,853 | -$1,900 | -$9,853 | 10.7 | 84% | 16 | 1.7 |
| v1-10-unc | 3 of 21 (14%) | -$1,022 | 8% | 5 : 16 | -$9,679 | -$2,175 | -$10,084 | 11.0 | 83% | 16 | 1.9 |
| v4-10-unc | 3 of 21 (14%) | -$1,096 | 9% | 12 : 9 | -$601 | -$2,755 | -$5,842 | 12.6 | 84% | 10 | 2.0 |
| v13-20-cATM | 3 of 21 (14%) | -$1,542 | 4% | 10 : 11 | -$506 | -$2,685 | -$7,953 | 8.6 | 54% | 41 | 4.0 |
| v13-20-unc | 3 of 21 (14%) | -$1,794 | 4% | 11 : 10 | -$6,443 | -$3,115 | -$11,553 | 8.4 | 56% | 41 | 3.7 |
| v12-40 | 3 of 21 (14%) | -$2,198 | 8% | 9 : 12 | -$874 | -$4,225 | -$7,327 | 5.3 | 0% | — | 5.3 |

No variant ended more than 5 of 21 days with a positive floor.

### Each family, without averages

| Family | Sessions | Variants | Made money | Best variant (net) | Worst variant (net) | Most positive-floor days |
|---|---|---|---|---|---|---|
| v0 | 21 | 8 | 0 | v0-10-unc (-$8,673) | v0-40-unc (-$58,020) | v0-10: 2 of 21 |
| v1 | 21 | 8 | 0 | v1-10-unc (-$9,679) | v1-40 (-$51,913) | v1-10: 3 of 21 |
| v2 | 21 | 8 | 0 | v2-10 (-$5,499) | v2-40-unc (-$48,244) | v2-10: 2 of 21 |
| v3 | 21 | 8 | 0 | v3-10 (-$10,890) | v3-40-cATM (-$68,803) | v3-10: 2 of 21 |
| v4 | 21 | 8 | 1 | v4-10 ($1,805) | v4-40-unc (-$88,553) | v4-10: 3 of 21 |
| v5 | 21 | 8 | 0 | v5-10-unc (-$3,559) | v5-40-unc (-$80,325) | v5-20: 1 of 21 |
| v6 | 21 | 8 | 0 | v6-10-unc (-$6,492) | v6-40-cATM (-$68,995) | v6-10: 1 of 21 |
| v7 | 21 | 8 | 0 | v7-10 (-$9,054) | v7-40-unc (-$99,259) | v7-10: 1 of 21 |
| v8 | 21 | 8 | 0 | v8-10-unc (-$6,487) | v8-40 (-$71,286) | v8-10: 1 of 21 |
| v9 | 21 | 8 | 0 | v9-10-unc (-$9,253) | v9-40-cATM (-$87,940) | v9-20-unc: 2 of 21 |
| v9ls | 13 | 8 | 0 | v9ls-10 (-$5,544) | v9ls-40-unc (-$57,081) | v9ls-10: 3 of 13 |
| v9ob | 21 | 8 | 0 | v9ob-10-unc (-$10,491) | v9ob-40-cATM (-$74,679) | v9ob-20-unc: 3 of 21 |
| v9sg | 21 | 8 | 0 | v9sg-10-unc (-$5,439) | v9sg-40-cATM (-$76,936) | v9sg-20: 1 of 21 |
| v12 | 21 | 8 | 1 | v12-20-cATM ($1,501) | v12-40-cATM (-$21,529) | v12-20-cATM: 4 of 21 |
| v13 | 21 | 8 | 0 | v13-20-cATM (-$506) | v13-40-cATM (-$31,006) | v13-20: 5 of 21 |
| v20 | 21 | 10 | 3 | v20-10-unc ($8,035) | v20-40-cATM-unc (-$22,189) | v20-10: 0 of 16 |
| v21 | 21 | 18 | 11 | v21-20-f50-unc ($10,005) | v21-40-f60-unc (-$14,618) | v21-10-f55: 0 of 16 |

## 3. Where the losses came from (v0-v9 and their sg / ob / ls copies, 104 variants)

| | Count | Settled |
|---|---|---|
| Covered pairs | 28,364 | $618,556 |
| — of which settled at a loss | 17,515 (62%) | |
| Opens left uncovered at the close | 4,375 | -$4,326,121 |
| — of which won | 506 (12%) | |
| Hedges (raises, wings, offsets) | 6,104 | -$37,263 |
| **All** | | **-$3,744,828** |

- The whole loss sits in the opens that were never covered: 88% of them lost.
- The covered pairs made $618,556 between them. The same opens held with no cover would have settled at
  $2,630,086: the covers took -$2,011,530 off. They helped on 13,322 pairs
  ($15,923,013) and cost on 15,042 (-$17,934,543). 57% of the covered opens would have won on
  their own. Covers were a net help in 12 of the 104 variants.
- That comparison is a subset view, not a re-run: without covers the cap would have refused more opens and the
  reopen-after-cover opens would not exist.
- Same signal, with and without per-position covers: v6-20 -$20,506 against v12-20 -$2,197.

### The same split on the four weeks before (10-19 to 11-16, 20 sessions, 96 variants)

| | 10-19 to 11-16 | 11-17 to 12-16 |
|---|---|---|
| Net, all v0-v9 variants | -$3,147,152 | -$3,744,828 |
| Covered pairs settled | +$1,207,225 (18,316 pairs, 60% at a loss) | +$618,556 (28,364 pairs, 62% at a loss) |
| The same opens held alone | +$304,863 | +$2,630,086 |
| Cover effect | **+$902,362** (helped in 42 of 96 variants) | **-$2,011,530** (helped in 12 of 104) |
| Opens left uncovered at the close | 4,268, 12% winners, -$4,281,321 | 4,375, 12% winners, -$4,326,121 |
| Hedges | -$73,056 | -$37,263 |
| Full-window variants that made money | 0 of 80 | 16 of 140 |

- **What holds in both windows:** the fleet loses, and the loss is the opens that are never covered. About 4,300 of them
  each time, 12% winners, about -$4.3M. The covered pairs are positive both times but four to seven times too small to
  pay for them.
- **What does not hold:** whether covering beats holding. Covers added $0.9M in the earlier window and took $2.0M off
  in the recent one. And the BB-fade winners are a recent-window result: v20-20 and v21-20-f55 were down in their 9
  sessions of the earlier window (-$5,260 and -$6,720).
- Taking covers out of it (every open held alone, subset view): -$3.98M in the earlier window, -$1.70M in the recent
  one. The opens themselves have lost for eight weeks.

## 4. The new families (7 sessions, 12-08 to 12-16)

Too few days to rank anything. v30 is about flat, v31 and v32 are down, and the tents are behind their parents on most
variants so far: they cut the worst day and gave back more on the two winning days (12-10 and 12-15).

**v30 and v30tp**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-08 | 12-09 | 12-10 | 12-11 | 12-14 | 12-15 | 12-16 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v30-10 | -$15 | 2 : 3 | -$1,485 | -$1,485 | 0 of 5 | 1.7 | — | — | -$465 | $0 | $900 | $0 | -$685 | $1,720 | -$1,485 |
| v30tp-10 | -$550 | 2 : 3 | -$860 | -$860 | 2 of 5 | 1.7 | 58% | 132 | -$465 | $0 | $600 | $0 | -$860 | $900 | -$725 |
| v30-20 | $375 | 2 : 3 | -$2,880 | -$2,880 | 0 of 5 | 1.7 | — | — | -$1,000 | $0 | $1,960 | $0 | -$1,160 | $3,455 | -$2,880 |
| v30tp-20 | -$995 | 2 : 3 | -$1,615 | -$1,615 | 2 of 5 | 1.7 | 58% | 145 | -$1,000 | $0 | $1,200 | $0 | -$1,615 | $1,800 | -$1,380 |
| v30-40 | $385 | 2 : 3 | -$5,825 | -$5,825 | 0 of 5 | 1.7 | — | — | -$1,875 | $0 | $4,030 | $0 | -$2,800 | $6,855 | -$5,825 |
| v30tp-40 | -$5,415 | 2 : 3 | -$5,825 | -$5,940 | 2 of 5 | 1.7 | 50% | 157 | -$1,875 | $0 | $2,400 | $0 | -$3,715 | $3,600 | -$5,825 |
| v30-10-unc | -$15 | 2 : 3 | -$1,485 | -$1,485 | 0 of 5 | 1.7 | — | — | -$465 | $0 | $900 | $0 | -$685 | $1,720 | -$1,485 |
| v30tp-10-unc | -$550 | 2 : 3 | -$860 | -$860 | 2 of 5 | 1.7 | 58% | 132 | -$465 | $0 | $600 | $0 | -$860 | $900 | -$725 |
| v30-20-unc | $375 | 2 : 3 | -$2,880 | -$2,880 | 0 of 5 | 1.7 | — | — | -$1,000 | $0 | $1,960 | $0 | -$1,160 | $3,455 | -$2,880 |
| v30tp-20-unc | -$995 | 2 : 3 | -$1,615 | -$1,615 | 2 of 5 | 1.7 | 58% | 145 | -$1,000 | $0 | $1,200 | $0 | -$1,615 | $1,800 | -$1,380 |
| v30-40-unc | $385 | 2 : 3 | -$5,825 | -$5,825 | 0 of 5 | 1.7 | — | — | -$1,875 | $0 | $4,030 | $0 | -$2,800 | $6,855 | -$5,825 |
| v30tp-40-unc | -$5,415 | 2 : 3 | -$5,825 | -$5,940 | 2 of 5 | 1.7 | 50% | 157 | -$1,875 | $0 | $2,400 | $0 | -$3,715 | $3,600 | -$5,825 |

**v31 and v31tp**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-08 | 12-09 | 12-10 | 12-11 | 12-14 | 12-15 | 12-16 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v31-10 | -$2,110 | 2 : 4 | -$1,850 | -$2,630 | 0 of 6 | 2.7 | — | — | -$915 | $0 | $1,045 | -$965 | -$1,665 | $2,240 | -$1,850 |
| v31tp-10 | -$3,190 | 2 : 4 | -$1,860 | -$3,190 | 2 of 6 | 3.4 | 46% | 123 | -$915 | $0 | $715 | -$965 | -$1,665 | $1,500 | -$1,860 |
| v31-20 | -$4,900 | 2 : 4 | -$5,485 | -$6,335 | 0 of 6 | 3.7 | — | — | -$1,820 | $0 | $1,955 | -$1,950 | -$4,385 | $6,785 | -$5,485 |
| v31tp-20 | -$6,330 | 2 : 4 | -$4,300 | -$7,355 | 2 of 6 | 3.9 | 48% | 103 | -$1,820 | $0 | $715 | -$1,950 | -$4,300 | $3,600 | -$2,575 |
| v31-40 | -$11,695 | 2 : 4 | -$7,215 | -$13,395 | 0 of 6 | 2.6 | — | — | -$3,885 | $0 | $1,385 | -$3,885 | -$7,010 | $8,915 | -$7,215 |
| v31tp-40 | -$14,835 | 2 : 4 | -$7,010 | -$14,835 | 2 of 6 | 2.9 | 40% | 162 | -$3,885 | $0 | $1,150 | -$3,885 | -$7,010 | $4,800 | -$6,005 |
| v31-10-unc | -$1,465 | 2 : 4 | -$3,330 | -$3,330 | 0 of 6 | 4.3 | — | — | -$915 | $0 | $2,020 | -$965 | -$1,655 | $3,380 | -$3,330 |
| v31tp-10-unc | -$3,060 | 2 : 4 | -$2,135 | -$3,160 | 2 of 6 | 4.3 | 50% | 115 | -$915 | $0 | $1,015 | -$965 | -$2,135 | $1,800 | -$1,860 |
| v31-20-unc | -$3,845 | 2 : 4 | -$5,485 | -$5,485 | 0 of 6 | 3.9 | — | — | -$1,820 | $0 | $1,955 | -$1,950 | -$3,330 | $6,785 | -$5,485 |
| v31tp-20-unc | -$6,330 | 2 : 4 | -$4,300 | -$7,355 | 2 of 6 | 3.9 | 48% | 103 | -$1,820 | $0 | $715 | -$1,950 | -$4,300 | $3,600 | -$2,575 |
| v31-40-unc | -$4,630 | 2 : 4 | -$10,930 | -$11,110 | 0 of 6 | 4.1 | — | — | -$3,885 | $0 | $7,645 | -$3,885 | -$7,225 | $13,650 | -$10,930 |
| v31tp-40-unc | -$14,155 | 2 : 4 | -$9,135 | -$14,155 | 2 of 6 | 4.1 | 48% | 133 | -$3,885 | $0 | $3,550 | -$3,885 | -$9,135 | $7,200 | -$8,000 |

**v32 and v32tp**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-08 | 12-09 | 12-10 | 12-11 | 12-14 | 12-15 | 12-16 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v32-10 | -$580 | 1 : 2 | -$1,680 | -$2,645 | 0 of 3 | 1.3 | — | — | $0 | $0 | $2,065 | -$965 | -$1,680 | $0 | $0 |
| v32tp-10 | -$1,145 | 1 : 2 | -$1,680 | -$2,645 | 1 of 3 | 1.4 | 50% | 115 | $0 | $0 | $1,500 | -$965 | -$1,680 | $0 | $0 |
| v32-20 | -$4,220 | 1 : 2 | -$5,310 | -$7,260 | 0 of 3 | 1.4 | — | — | $0 | $0 | $3,040 | -$1,950 | -$5,310 | $0 | $0 |
| v32tp-20 | -$3,805 | 1 : 2 | -$3,655 | -$5,605 | 1 of 3 | 1.4 | 40% | 96 | $0 | $0 | $1,800 | -$1,950 | -$3,655 | $0 | $0 |
| v32-40 | -$4,885 | 1 : 2 | -$6,980 | -$10,865 | 0 of 3 | 1.1 | — | — | $0 | $0 | $5,980 | -$3,885 | -$6,980 | $0 | $0 |
| v32tp-40 | -$6,065 | 1 : 2 | -$6,980 | -$10,865 | 1 of 3 | 1.3 | 44% | 133 | $0 | $0 | $4,800 | -$3,885 | -$6,980 | $0 | $0 |
| v32-10-unc | -$1,185 | 1 : 2 | -$2,725 | -$3,690 | 0 of 3 | 1.7 | — | — | $0 | $0 | $2,505 | -$965 | -$2,725 | $0 | $0 |
| v32tp-10-unc | -$1,380 | 1 : 2 | -$1,915 | -$2,880 | 1 of 3 | 1.7 | 50% | 105 | $0 | $0 | $1,500 | -$965 | -$1,915 | $0 | $0 |
| v32-20-unc | -$4,220 | 1 : 2 | -$5,310 | -$7,260 | 0 of 3 | 1.4 | — | — | $0 | $0 | $3,040 | -$1,950 | -$5,310 | $0 | $0 |
| v32tp-20-unc | -$3,805 | 1 : 2 | -$3,655 | -$5,605 | 1 of 3 | 1.4 | 40% | 96 | $0 | $0 | $1,800 | -$1,950 | -$3,655 | $0 | $0 |
| v32-40-unc | -$4,965 | 1 : 2 | -$11,175 | -$15,060 | 0 of 3 | 1.7 | — | — | $0 | $0 | $10,095 | -$3,885 | -$11,175 | $0 | $0 |
| v32tp-40-unc | -$5,765 | 1 : 2 | -$7,880 | -$11,765 | 1 of 3 | 1.7 | 50% | 109 | $0 | $0 | $6,000 | -$3,885 | -$7,880 | $0 | $0 |

- Tents filled on 40-58% of opens, a median 96-162 minutes after the open filled. Research expected about 57%.
- On the covered pairs so far the tent is slightly behind holding: v30tp-20 7 pairs $4,200 against $5,570 held alone,
  v31tp-20 13 pairs $7,800 against $10,220, v32tp-20 4 pairs $2,400 against $1,985.
- 12-09 opened nothing in any state family: the day was never in a state at a marker.

## 5. A bug in the state rule: the /NQ contract roll (12-14)

> **Fixed 2026-12-17** (closes before a detected roll are moved by the roll gap): see `docs/journal/2026-12-17.md`.
> The fix also showed that the bug hid bear themes from v32 on 12-15 and 12-16.

The rule compares today's /NQ price with the mean of the 20 regular-session closes before today. On 12-14 the /NQ
symbol moved to the March contract, about 280 points above the December one (the /NQ minus NDX gap went from 15-27
points on 12-11 to 287-304 on 12-14). The 20 prior closes were still December-contract prices, so the price read as
"above the midline" when, like for like, it was below it.

| 12-14 marker | /NQ price | Open | Midline as recorded | Roll gap | State as traded | State with the midline moved up by the gap |
|---|---|---|---|---|---|---|
| 09:45 | 26,932.50 | 26,641.75 | 26,726.50 | 289 | bull | none |
| 10:00 | 26,868.50 | 26,641.75 | 26,726.50 | 274 | bull | none |
| 10:30 | 26,906.50 | 26,641.75 | 26,726.50 | 280 | bull | none |
| 11:00 | 26,804.75 | 26,641.75 | 26,726.50 | 273 | bull | none |
| 11:30 | 26,761.00 | 26,641.75 | 26,726.50 | 277 | bull | none |
| 12:00 | 26,559.75 | 26,641.75 | 26,726.50 | 267 | bear | bear |
| 13:00 | 26,409.50 | 26,641.75 | 26,726.50 | 267 | bear | bear |

- All five bull markers that day were artefacts. The 36 state variants opened 128 bull positions on them; 124 lost
  (the 4 winners were pairs a tent had locked) and together they settled at -$159,995. The bear positions that day
  settled at +$25,565.
- 20-wide, the bull positions alone: v30-20 -$2,215, v31-20 -$5,500, v32-20 -$5,310. Without them the seven-session nets
  would read about +$2,590, +$600 and +$1,090 instead of +$375, -$4,900 and -$4,220 (a subset view).
- v32 was hit twice: its "dip after a green, above-midline first hour" theme used the same midline, and its gap is
  measured against the prior close, which was also a December price.
- It is not over. The 20-day window holds December closes until about 2027-01-12, so the midline stays too low by about
  270 points x (December days left) / 20. 12-15 and 12-16 were unaffected only because the price was far below either
  midline. The same thing will happen at every quarterly roll.
- The backtest has the same flaw wherever its /NQ series carries the roll, so the v30-v32 baselines include it.
- Not fixed. The fix changes what the signal reads, which is the user's decision (see the journal for the options).
