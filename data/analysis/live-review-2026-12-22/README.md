# Live review, all families: 2026-12-17 to 2026-12-22

Written 2026-12-22 after the close. Source: the production run archive (`candle-spread-archive`, synced the same
evening), 4 settled sessions, all 202 variants settled on every one. Every figure is the live engine on simulated fills,
as recorded; rows are individual variants. This picks up where `data/analysis/live-review-2026-12-16/` stopped.

- `since-12-17.md` — every variant over the 4 sessions: the ranked table, one table per family, where each result came
  from, and the result by day.
- `since-12-08.md` — the same for the 11 sessions since v30-v32 and their tents went live.
- `five-weeks.md` — the same for all 25 sessions since 11-17.
- Rebuild: `node scripts/candle-spread/review-live-families.js 2026-12-17 2026-12-22 --md <file>`.

**Four sessions is too few to rank anything.** Two were strong one-way days and two were flat; the tables below say
which strategies were on the right side of those four days, not which strategy is better.

## 1. The four sessions

| Session | Prior settle | NDX open | Settle | Settle vs open | Day range | Last 5 min | Variants up / down / flat | All variants, net |
|---|---|---|---|---|---|---|---|---|
| 12-17 | 26,253 | 26,745 | 27,406 | +662 | 696 | +80 | 85 / 117 / 0 | -$407,784 |
| 12-18 | 27,406 | 27,336 | 27,827 | +490 | 593 | +28 | 66 / 136 / 0 | -$595,705 |
| 12-21 | 27,827 | 27,916 | 27,898 | -18 | 356 | +93 | 80 / 68 / 54 | -$28,699 |
| 12-22 | 27,898 | 27,505 | 27,528 | +23 | 261 | +50 | 77 / 89 / 36 | -$108,285 |

- Open and day range are the regular session from the 1-minute NDX history (fetched from the server), because the
  12-21 record is missing its first two candles (section 8).
- 12-17 and 12-18 were one-way up days: +662 and +490 from the open, 1,574 points from the 12-16 settle to the 12-18
  settle. 12-21 and 12-22 settled within 25 points of the open; 12-22 opened 393 points below the prior settle.
- The fleet lost on all four: -$1,140,473 across the 202 variants. 67 of 202 finished the four sessions up.
- "Last 5 min" is the move after the last recorded bar (15:55), when the engine can no longer act.

## 2. Result by group, by day

| Group, variants | 12-17 | 12-18 | 12-21 | 12-22 | Four sessions | Variants up |
|---|---|---|---|---|---|---|
| v0-v9 (+sg / ob / ls), 104 | -$88,644 | -$214,059 | -$68,630 | -$215,478 | -$586,811 | 19 of 104 |
| v12, 8 | -$3,370 | -$5,525 | $1,066 | $12,318 | $4,489 | 7 of 8 |
| v13, 8 | $9,300 | $13,385 | $16,395 | -$15,845 | $23,235 | 5 of 8 |
| v20 / v21 BB fade, 28 | -$271,870 | -$425,371 | $24,450 | $122,940 | -$549,851 | 0 of 28 |
| v30-v32 state, 18 | $44,815 | $54,945 | $0 | $0 | $99,760 | 18 of 18 |
| v30tp-v32tp state + tent, 18 | $31,800 | $43,200 | $0 | $0 | $75,000 | 18 of 18 |
| v40-v42 agg rows, 18 | -$129,815 | -$62,280 | -$1,980 | -$12,220 | -$206,295 | 0 of 18 |
| All 202 | -$407,784 | -$595,705 | -$28,699 | -$108,285 | -$1,140,473 | 67 of 202 |

These are sums over a group, shown only to place the four days; every ranking below is per variant.

The sides explain it:

| Group | 12-17 (up 662) | 12-18 (up 490) | 12-21 (flat) | 12-22 (flat) |
|---|---|---|---|---|
| v20 / v21 BB fade | 207 bear opens, -$271,870 | 328 bear, -$425,371 | 22 bull, +$24,450 | 111 bull, +$122,940 |
| v40-v42 agg rows | 94 bear, -$129,815 | 82 bear, -$62,280 | 10 bear, -$1,980 | 45 bull +$15,140, 30 bear -$27,360 |
| v30-v32 state (with tents) | 84 bull, +$76,615 | 118 bull, +$98,145 | no state at any marker | no state at any marker |

- The fade families (v20 / v21, and the new v40-v42) opened nothing but bears into both up days.
- The state families opened nothing but bulls on those two days and nothing at all on the two flat days: the price
  was above the midline but below the day's open at every marker, which is no state.

## 3. Ranked by the floor rule (days ending with a positive floor), top 20

| Variant | Days ending with a positive floor | Avg end-of-day floor | Time with floor >= 0 | W : L | Net | Worst day | Max drawdown | Opens/day | Covered | Median minutes to cover | Uncovered at close/day |
|---|---|---|---|---|---|---|---|---|---|---|---|
| v31tp-20-unc | 2 of 2 (100%) | $2,428 | 36% | 2 : 0 | $7,355 | $0 | $0 | 2.8 | 91% | 102 | 0.3 |
| v31tp-20 | 2 of 2 (100%) | $2,128 | 44% | 2 : 0 | $6,755 | $0 | $0 | 2.5 | 90% | 82 | 0.3 |
| v31tp-10-unc | 2 of 2 (100%) | $1,650 | 64% | 2 : 0 | $3,300 | $0 | $0 | 2.8 | 100% | 81 | 0.0 |
| v31tp-10 | 2 of 2 (100%) | $1,500 | 61% | 2 : 0 | $3,000 | $0 | $0 | 2.5 | 100% | 82 | 0.0 |
| v32tp-40 | 2 of 2 (100%) | $1,200 | 52% | 2 : 0 | $2,400 | $0 | $0 | 0.5 | 100% | 122 | 0.0 |
| v32tp-40-unc | 2 of 2 (100%) | $1,200 | 52% | 2 : 0 | $2,400 | $0 | $0 | 0.5 | 100% | 122 | 0.0 |
| v30tp-10 | 2 of 2 (100%) | $600 | 63% | 2 : 0 | $1,200 | $0 | $0 | 1.0 | 100% | 98 | 0.0 |
| v30tp-10-unc | 2 of 2 (100%) | $600 | 63% | 2 : 0 | $1,200 | $0 | $0 | 1.0 | 100% | 96 | 0.0 |
| v32tp-20 | 2 of 2 (100%) | $600 | 60% | 2 : 0 | $1,200 | $0 | $0 | 0.5 | 100% | 102 | 0.0 |
| v32tp-20-unc | 2 of 2 (100%) | $600 | 60% | 2 : 0 | $1,200 | $0 | $0 | 0.5 | 100% | 102 | 0.0 |
| v32tp-10 | 2 of 2 (100%) | $450 | 62% | 2 : 0 | $900 | $0 | $0 | 0.8 | 100% | 81 | 0.0 |
| v32tp-10-unc | 2 of 2 (100%) | $450 | 62% | 2 : 0 | $900 | $0 | $0 | 0.8 | 100% | 81 | 0.0 |
| v2-10 | 3 of 4 (75%) | -$174 | 29% | 3 : 1 | $479 | -$20 | -$20 | 7.3 | 86% | 30 | 1.0 |
| v31tp-40 | 1 of 2 (50%) | $2,073 | 45% | 2 : 0 | $9,145 | $0 | $0 | 1.8 | 86% | 83 | 0.3 |
| v31tp-40-unc | 1 of 2 (50%) | $2,073 | 46% | 2 : 0 | $9,145 | $0 | $0 | 1.8 | 86% | 83 | 0.3 |
| v30tp-40 | 1 of 2 (50%) | $1,623 | 18% | 2 : 0 | $8,245 | $0 | $0 | 1.5 | 83% | 136 | 0.3 |
| v30tp-40-unc | 1 of 2 (50%) | $1,623 | 18% | 2 : 0 | $8,245 | $0 | $0 | 1.5 | 83% | 136 | 0.3 |
| v30tp-20 | 1 of 2 (50%) | $853 | 18% | 2 : 0 | $4,205 | $0 | $0 | 1.5 | 83% | 121 | 0.3 |
| v30tp-20-unc | 1 of 2 (50%) | $853 | 18% | 2 : 0 | $4,205 | $0 | $0 | 1.5 | 83% | 121 | 0.3 |
| v1-10-unc | 2 of 4 (50%) | -$131 | 40% | 2 : 2 | $649 | -$230 | -$250 | 7.5 | 87% | 19 | 1.0 |

- The top 12 are all take-profit-tent twins of the state families, and all on 2 traded days. Of the variants that
  traded all four sessions, the best is v2-10 with 3 of 4.
- 141 of 202 variants ended no day with a positive floor, 35 ended one, 25 ended two, 1 ended three.
- All 67 variants that finished up, with their four days: `since-12-17.md`, and the list at the end of this file.

## 4. Last review's winners, four sessions later

The 16 variants that were up over 11-17 to 12-16:

| Variant | 11-17 to 12-16 (21 sessions) | 12-17 to 12-22 (4 sessions) | All 25 |
|---|---|---|---|
| v21-20-f50-unc | $10,005 | -$26,885 | -$16,880 |
| v21-10-f55-unc | $9,743 | -$15,385 | -$5,642 |
| v21-10-f60-unc | $8,180 | -$15,200 | -$7,020 |
| v20-10-unc | $8,035 | -$12,175 | -$4,140 |
| v21-40-f60 | $6,497 | -$8,190 | -$1,693 |
| v21-20-f55 | $6,150 | -$5,385 | $765 |
| v21-10-f50-unc | $5,854 | -$12,385 | -$6,531 |
| v21-20-f55-unc | $4,928 | -$33,486 | -$28,558 |
| v21-40-f50 | $4,457 | -$4,210 | $247 |
| v20-20 | $2,480 | -$4,820 | -$2,340 |
| v21-20-f50 | $2,325 | -$3,520 | -$1,195 |
| v4-10 | $1,805 | -$2,265 | -$460 |
| v12-20-cATM | $1,501 | -$741 | $760 |
| v21-20-f60 | $913 | -$4,240 | -$3,327 |
| v21-10-f60 | $660 | -$2,050 | -$1,390 |
| v20-40-cATM | $523 | -$7,475 | -$6,952 |

- All 16 lost over the four sessions. Over the 25 sessions, 5 of the 140 full-window variants are up: v21-20-f55
  ($765), v12-20-cATM ($760), v21-40-f50 ($247), v12-40 and v12-40-unc ($134 each).
- Two up days took back five weeks of BB-fade gains. The uncapped ones lost the most: v21-40-f55-unc -$48,356 on
  12-18 alone. The 12-16 review warned that the fade result was a recent-window result; this is that warning arriving.

**v20, four sessions**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-17 | 12-18 | 12-21 | 12-22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v20-10 | -$2,365 | 1 : 2 | -$1,930 | -$3,830 | 0 of 3 | 2.8 | — | — | -$1,930 | -$1,900 | $0 | $1,465 |
| v20-20 | -$4,820 | 2 : 2 | -$4,330 | -$8,580 | 0 of 4 | 3.0 | — | — | -$4,250 | -$4,330 | $865 | $2,895 |
| v20-40 | -$8,285 | 1 : 2 | -$6,895 | -$13,470 | 0 of 3 | 2.3 | — | — | -$6,575 | -$6,895 | $0 | $5,185 |
| v20-20-cATM | -$7,180 | 2 : 2 | -$6,440 | -$12,830 | 0 of 4 | 5.0 | — | — | -$6,440 | -$6,390 | $945 | $4,705 |
| v20-40-cATM | -$7,475 | 2 : 2 | -$7,475 | -$14,855 | 0 of 4 | 3.0 | — | — | -$7,380 | -$7,475 | $1,820 | $5,560 |
| v20-10-unc | -$12,175 | 1 : 2 | -$9,080 | -$13,640 | 0 of 3 | 7.5 | — | — | -$4,560 | -$9,080 | $0 | $1,465 |
| v20-20-unc | -$25,781 | 2 : 2 | -$16,901 | -$29,541 | 0 of 4 | 7.8 | — | — | -$12,640 | -$16,901 | $865 | $2,895 |
| v20-40-unc | -$58,576 | 1 : 2 | -$45,751 | -$67,281 | 0 of 3 | 8.8 | — | — | -$21,530 | -$45,751 | $0 | $8,705 |
| v20-20-cATM-unc | -$28,475 | 2 : 2 | -$18,885 | -$34,125 | 0 of 4 | 10.3 | — | — | -$15,240 | -$18,885 | $945 | $4,705 |
| v20-40-cATM-unc | -$50,375 | 2 : 2 | -$39,305 | -$63,260 | 0 of 4 | 10.0 | — | — | -$23,955 | -$39,305 | $1,820 | $11,065 |

**v21, four sessions**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-17 | 12-18 | 12-21 | 12-22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v21-10-f50 | -$1,760 | 2 : 2 | -$1,955 | -$3,505 | 0 of 4 | 2.8 | — | — | -$1,955 | -$1,550 | $470 | $1,275 |
| v21-10-f55 | -$1,945 | 1 : 2 | -$1,680 | -$3,275 | 0 of 3 | 2.3 | — | — | -$1,680 | -$1,595 | $0 | $1,330 |
| v21-10-f60 | -$2,050 | 2 : 2 | -$1,865 | -$3,650 | 0 of 4 | 2.5 | — | — | -$1,785 | -$1,865 | $400 | $1,200 |
| v21-20-f50 | -$3,520 | 2 : 2 | -$4,050 | -$8,045 | 0 of 4 | 3.3 | — | — | -$4,050 | -$3,995 | $975 | $3,550 |
| v21-20-f55 | -$5,385 | 2 : 2 | -$4,435 | -$8,870 | 0 of 4 | 3.0 | — | — | -$4,435 | -$4,435 | $865 | $2,620 |
| v21-20-f60 | -$4,240 | 2 : 2 | -$3,670 | -$7,270 | 0 of 4 | 2.5 | — | — | -$3,670 | -$3,600 | $770 | $2,260 |
| v21-40-f50 | -$4,210 | 2 : 2 | -$6,030 | -$12,030 | 0 of 4 | 2.5 | — | — | -$6,000 | -$6,030 | $2,025 | $5,795 |
| v21-40-f55 | -$5,940 | 2 : 2 | -$6,630 | -$13,135 | 0 of 4 | 2.5 | — | — | -$6,505 | -$6,630 | $1,820 | $5,375 |
| v21-40-f60 | -$8,190 | 2 : 2 | -$7,300 | -$14,585 | 0 of 4 | 2.5 | — | — | -$7,300 | -$7,285 | $1,270 | $5,125 |
| v21-10-f50-unc | -$12,385 | 2 : 2 | -$10,100 | -$15,120 | 0 of 4 | 9.0 | — | — | -$5,020 | -$10,100 | $470 | $2,265 |
| v21-10-f55-unc | -$15,385 | 1 : 2 | -$10,885 | -$17,580 | 0 of 3 | 9.3 | — | — | -$6,695 | -$10,885 | $0 | $2,195 |
| v21-10-f60-unc | -$15,200 | 2 : 2 | -$11,495 | -$18,020 | 0 of 4 | 9.3 | — | — | -$6,525 | -$11,495 | $400 | $2,420 |
| v21-20-f50-unc | -$26,885 | 2 : 2 | -$20,285 | -$32,400 | 0 of 4 | 9.3 | — | — | -$12,115 | -$20,285 | $975 | $4,540 |
| v21-20-f55-unc | -$33,486 | 2 : 2 | -$21,811 | -$36,971 | 0 of 4 | 9.3 | — | — | -$15,160 | -$21,811 | $865 | $2,620 |
| v21-20-f60-unc | -$35,125 | 2 : 2 | -$23,005 | -$38,905 | 0 of 4 | 9.3 | — | — | -$15,900 | -$23,005 | $770 | $3,010 |
| v21-40-f50-unc | -$56,500 | 2 : 2 | -$42,090 | -$68,195 | 0 of 4 | 9.8 | — | — | -$26,105 | -$42,090 | $2,025 | $9,670 |
| v21-40-f55-unc | -$57,456 | 2 : 2 | -$48,356 | -$69,971 | 0 of 4 | 9.5 | — | — | -$21,615 | -$48,356 | $1,820 | $10,695 |
| v21-40-f60-unc | -$54,682 | 2 : 2 | -$43,447 | -$64,302 | 0 of 4 | 8.5 | — | — | -$20,855 | -$43,447 | $1,270 | $8,350 |

By the floor rule over all 25 sessions (full-window variants, top 12):

| Variant | Days ending with a positive floor | Avg end-of-day floor | Time with floor >= 0 | W : L | Net | Worst day | Max drawdown | Opens/day | Covered | Median minutes to cover | Uncovered at close/day |
|---|---|---|---|---|---|---|---|---|---|---|---|
| v12-20 | 6 of 25 (24%) | -$955 | 17% | 11 : 14 | -$1,438 | -$2,550 | -$5,422 | 5.3 | 0% | — | 5.3 |
| v12-20-unc | 6 of 25 (24%) | -$955 | 17% | 11 : 14 | -$1,438 | -$2,550 | -$5,422 | 5.3 | 0% | — | 5.3 |
| v1-10 | 5 of 25 (20%) | -$813 | 12% | 7 : 18 | -$9,464 | -$1,900 | -$9,853 | 10.0 | 84% | 16 | 1.6 |
| v1-10-unc | 5 of 25 (20%) | -$880 | 12% | 7 : 18 | -$9,030 | -$2,175 | -$10,254 | 10.4 | 83% | 16 | 1.8 |
| v12-20-cATM | 5 of 25 (20%) | -$901 | 15% | 14 : 11 | $760 | -$1,935 | -$4,686 | 4.9 | 0% | — | 4.9 |
| v2-10 | 5 of 25 (20%) | -$934 | 9% | 11 : 14 | -$5,020 | -$1,895 | -$6,904 | 9.5 | 82% | 18 | 1.7 |
| v13-20 | 5 of 25 (20%) | -$1,484 | 5% | 13 : 12 | -$1,858 | -$3,115 | -$9,815 | 8.6 | 54% | 42 | 3.9 |
| v12-40 | 5 of 25 (20%) | -$1,995 | 14% | 12 : 13 | $134 | -$4,225 | -$7,327 | 5.4 | 0% | — | 5.4 |
| v12-40-unc | 5 of 25 (20%) | -$1,995 | 14% | 12 : 13 | $134 | -$4,225 | -$7,327 | 5.4 | 0% | — | 5.4 |
| v0-10 | 4 of 25 (16%) | -$831 | 12% | 9 : 16 | -$9,225 | -$1,990 | -$11,070 | 10.3 | 86% | 14 | 1.5 |
| v3-10 | 4 of 25 (16%) | -$848 | 11% | 9 : 16 | -$9,655 | -$1,990 | -$11,505 | 10.2 | 86% | 14 | 1.5 |
| v0-10-unc | 4 of 25 (16%) | -$898 | 11% | 10 : 15 | -$7,548 | -$2,511 | -$9,786 | 10.5 | 85% | 14 | 1.6 |

## 5. The state families (v30 / v31 / v32 and their tents)

All 36 variants were up over the four sessions. They traded on two of them.

**v30 and v30tp**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-17 | 12-18 | 12-21 | 12-22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v30-10 | $1,855 | 2 : 0 | $0 | $0 | 0 of 2 | 1.0 | — | — | $390 | $1,465 | $0 | $0 |
| v30tp-10 | $1,200 | 2 : 0 | $0 | $0 | 2 of 2 | 1.0 | 100% | 98 | $300 | $900 | $0 | $0 |
| v30-20 | $5,320 | 2 : 0 | $0 | $0 | 0 of 2 | 1.5 | — | — | $2,835 | $2,485 | $0 | $0 |
| v30tp-20 | $4,205 | 2 : 0 | $0 | $0 | 1 of 2 | 1.5 | 83% | 121 | $2,405 | $1,800 | $0 | $0 |
| v30-40 | $8,560 | 2 : 0 | $0 | $0 | 0 of 2 | 1.3 | — | — | $3,515 | $5,045 | $0 | $0 |
| v30tp-40 | $8,245 | 2 : 0 | $0 | $0 | 1 of 2 | 1.5 | 83% | 136 | $4,645 | $3,600 | $0 | $0 |
| v30-10-unc | $1,855 | 2 : 0 | $0 | $0 | 0 of 2 | 1.0 | — | — | $390 | $1,465 | $0 | $0 |
| v30tp-10-unc | $1,200 | 2 : 0 | $0 | $0 | 2 of 2 | 1.0 | 100% | 96 | $300 | $900 | $0 | $0 |
| v30-20-unc | $5,320 | 2 : 0 | $0 | $0 | 0 of 2 | 1.5 | — | — | $2,835 | $2,485 | $0 | $0 |
| v30tp-20-unc | $4,205 | 2 : 0 | $0 | $0 | 1 of 2 | 1.5 | 83% | 121 | $2,405 | $1,800 | $0 | $0 |
| v30-40-unc | $10,505 | 2 : 0 | $0 | $0 | 0 of 2 | 1.5 | — | — | $5,460 | $5,045 | $0 | $0 |
| v30tp-40-unc | $8,245 | 2 : 0 | $0 | $0 | 1 of 2 | 1.5 | 83% | 136 | $4,645 | $3,600 | $0 | $0 |

**v31 and v31tp**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-17 | 12-18 | 12-21 | 12-22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v31-10 | $2,730 | 2 : 0 | $0 | $0 | 0 of 2 | 1.5 | — | — | $1,245 | $1,485 | $0 | $0 |
| v31tp-10 | $3,000 | 2 : 0 | $0 | $0 | 2 of 2 | 2.5 | 100% | 82 | $900 | $2,100 | $0 | $0 |
| v31-20 | $8,520 | 2 : 0 | $0 | $0 | 0 of 2 | 2.3 | — | — | $4,180 | $4,340 | $0 | $0 |
| v31tp-20 | $6,755 | 2 : 0 | $0 | $0 | 2 of 2 | 2.5 | 90% | 82 | $3,155 | $3,600 | $0 | $0 |
| v31-40 | $7,225 | 2 : 0 | $0 | $0 | 0 of 2 | 1.0 | — | — | $1,945 | $5,280 | $0 | $0 |
| v31tp-40 | $9,145 | 2 : 0 | $0 | $0 | 1 of 2 | 1.8 | 86% | 83 | $1,945 | $7,200 | $0 | $0 |
| v31-10-unc | $5,040 | 2 : 0 | $0 | $0 | 0 of 2 | 2.8 | — | — | $1,740 | $3,300 | $0 | $0 |
| v31tp-10-unc | $3,300 | 2 : 0 | $0 | $0 | 2 of 2 | 2.8 | 100% | 81 | $1,200 | $2,100 | $0 | $0 |
| v31-20-unc | $10,215 | 2 : 0 | $0 | $0 | 0 of 2 | 2.8 | — | — | $4,180 | $6,035 | $0 | $0 |
| v31tp-20-unc | $7,355 | 2 : 0 | $0 | $0 | 2 of 2 | 2.8 | 91% | 102 | $3,155 | $4,200 | $0 | $0 |
| v31-40-unc | $12,410 | 2 : 0 | $0 | $0 | 0 of 2 | 1.8 | — | — | $1,945 | $10,465 | $0 | $0 |
| v31tp-40-unc | $9,145 | 2 : 0 | $0 | $0 | 1 of 2 | 1.8 | 86% | 83 | $1,945 | $7,200 | $0 | $0 |

**v32 and v32tp**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-17 | 12-18 | 12-21 | 12-22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v32-10 | $1,320 | 2 : 0 | $0 | $0 | 0 of 2 | 0.8 | — | — | $885 | $435 | $0 | $0 |
| v32tp-10 | $900 | 2 : 0 | $0 | $0 | 2 of 2 | 0.8 | 100% | 81 | $600 | $300 | $0 | $0 |
| v32-20 | $4,730 | 2 : 0 | $0 | $0 | 0 of 2 | 1.3 | — | — | $3,920 | $810 | $0 | $0 |
| v32tp-20 | $1,200 | 2 : 0 | $0 | $0 | 2 of 2 | 0.5 | 100% | 102 | $600 | $600 | $0 | $0 |
| v32-40 | $3,525 | 2 : 0 | $0 | $0 | 0 of 2 | 0.5 | — | — | $1,745 | $1,780 | $0 | $0 |
| v32tp-40 | $2,400 | 2 : 0 | $0 | $0 | 2 of 2 | 0.5 | 100% | 122 | $1,200 | $1,200 | $0 | $0 |
| v32-10-unc | $1,320 | 2 : 0 | $0 | $0 | 0 of 2 | 0.8 | — | — | $885 | $435 | $0 | $0 |
| v32tp-10-unc | $900 | 2 : 0 | $0 | $0 | 2 of 2 | 0.8 | 100% | 81 | $600 | $300 | $0 | $0 |
| v32-20-unc | $5,785 | 2 : 0 | $0 | $0 | 0 of 2 | 1.5 | — | — | $4,975 | $810 | $0 | $0 |
| v32tp-20-unc | $1,200 | 2 : 0 | $0 | $0 | 2 of 2 | 0.5 | 100% | 102 | $600 | $600 | $0 | $0 |
| v32-40-unc | $3,525 | 2 : 0 | $0 | $0 | 0 of 2 | 0.5 | — | — | $1,745 | $1,780 | $0 | $0 |
| v32tp-40-unc | $2,400 | 2 : 0 | $0 | $0 | 2 of 2 | 0.5 | 100% | 122 | $1,200 | $1,200 | $0 | $0 |

- **The roll fix is live and made no difference to these four days.** Every trace carries
  `contractRoll: +281.45 on 2026-12-14` and midlines of 26,825.17 / 26,866.57 / 27,002.31 / 27,056.91. The /NQ price
  was about 350 to 1,160 points above the midline at every marker, so the state would have read the same with the
  old midline (an estimate: about 200-240 points lower, the roll gap times the share of the 20 closes before it). The roll check stayed quiet: at the markers the /NQ minus NDX gap was 279-300,
  within about 20 points of the prior close's gap, against a threshold of about 84. The first minute of the session
  is noisier (239 on 12-17, 336 on 12-22), still under the threshold, and the rule does not decide there.
- **Tents against parents:** the tents settled 94 covered pairs at $63,000; the same opens held alone would have
  settled at $90,355. That is $27,355 given up on two straight up days, and in exchange 12 of the 18 tent variants
  ended both traded days with a positive floor (parents: 0 of 18). Tents filled on 83-100% of opens, a median 81-136
  minutes after the open.
- **Opens that did not fill on 12-17 (the 662-point day):**

  | Width | Signals at a marker | Opens filled | Skipped: an earlier open still working | Skipped: no 10-wide strikes | Refused by the cap |
  |---|---|---|---|---|---|
  | 10 | 60 | 26 | 0 | 32 | 2 |
  | 20 | 60 | 39 | 14 | 0 | 1 |
  | 40 | 60 | 19 | 32 | 0 | 1 |

  (12 state variants per width; 12-18 by comparison: 44 signals and 40 / 41 / 37 filled.) Two separate things:
  - The 40-wide bull open rested at the mark while the price ran away from it; the order was still working at the
    next markers, so those signals were skipped. v31-40 filled 1 open from 7 bull markers.
  - From 11:30 the price was in a part of the chain that lists only 25-point strikes, and a 10-wide has no fallback
    there (`open-skip-grid`). The 20 and 40 widths fell back to 25 / 50 wide. This hit every 10-wide variant in the
    fleet: 692 skipped opens on 12-17. In the 25 sessions it happened on one other day (11-20, the 1,156-point day).
- One tent twin lost most of a day to a stuck order: v32tp-20 on 12-17 filled its first open, had the second moved
  off-centre because a tent leg already used the strike, and that order never filled; three later markers were
  skipped behind it. It made $600 against its parent's $3,920.

### Since they went live (11 sessions, 12-08 to 12-22)

24 of the 36 are up: v30 6 of 6, v30tp 6 of 6, v31 5 of 6, v31tp 3 of 6, v32 4 of 6, v32tp 0 of 6. The window still
contains 12-14, the day the roll bug opened false bulls.

**v30 and v30tp**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-08 | 12-09 | 12-10 | 12-11 | 12-14 | 12-15 | 12-16 | 12-17 | 12-18 | 12-21 | 12-22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v30-10 | $1,840 | 4 : 3 | -$1,485 | -$1,485 | 0 of 7 | 1.5 | — | — | -$465 | $0 | $900 | $0 | -$685 | $1,720 | -$1,485 | $390 | $1,465 | $0 | $0 |
| v30tp-10 | $650 | 4 : 3 | -$860 | -$860 | 4 of 7 | 1.5 | 69% | 115 | -$465 | $0 | $600 | $0 | -$860 | $900 | -$725 | $300 | $900 | $0 | $0 |
| v30-20 | $5,695 | 4 : 3 | -$2,880 | -$2,880 | 0 of 7 | 1.6 | — | — | -$1,000 | $0 | $1,960 | $0 | -$1,160 | $3,455 | -$2,880 | $2,835 | $2,485 | $0 | $0 |
| v30tp-20 | $3,210 | 4 : 3 | -$1,615 | -$1,615 | 3 of 7 | 1.6 | 67% | 133 | -$1,000 | $0 | $1,200 | $0 | -$1,615 | $1,800 | -$1,380 | $2,405 | $1,800 | $0 | $0 |
| v30-40 | $8,945 | 4 : 3 | -$5,825 | -$5,825 | 0 of 7 | 1.5 | — | — | -$1,875 | $0 | $4,030 | $0 | -$2,800 | $6,855 | -$5,825 | $3,515 | $5,045 | $0 | $0 |
| v30tp-40 | $2,830 | 4 : 3 | -$5,825 | -$5,940 | 3 of 7 | 1.6 | 61% | 145 | -$1,875 | $0 | $2,400 | $0 | -$3,715 | $3,600 | -$5,825 | $4,645 | $3,600 | $0 | $0 |
| v30-10-unc | $1,840 | 4 : 3 | -$1,485 | -$1,485 | 0 of 7 | 1.5 | — | — | -$465 | $0 | $900 | $0 | -$685 | $1,720 | -$1,485 | $390 | $1,465 | $0 | $0 |
| v30tp-10-unc | $650 | 4 : 3 | -$860 | -$860 | 4 of 7 | 1.5 | 69% | 115 | -$465 | $0 | $600 | $0 | -$860 | $900 | -$725 | $300 | $900 | $0 | $0 |
| v30-20-unc | $5,695 | 4 : 3 | -$2,880 | -$2,880 | 0 of 7 | 1.6 | — | — | -$1,000 | $0 | $1,960 | $0 | -$1,160 | $3,455 | -$2,880 | $2,835 | $2,485 | $0 | $0 |
| v30tp-20-unc | $3,210 | 4 : 3 | -$1,615 | -$1,615 | 3 of 7 | 1.6 | 67% | 133 | -$1,000 | $0 | $1,200 | $0 | -$1,615 | $1,800 | -$1,380 | $2,405 | $1,800 | $0 | $0 |
| v30-40-unc | $10,890 | 4 : 3 | -$5,825 | -$5,825 | 0 of 7 | 1.6 | — | — | -$1,875 | $0 | $4,030 | $0 | -$2,800 | $6,855 | -$5,825 | $5,460 | $5,045 | $0 | $0 |
| v30tp-40-unc | $2,830 | 4 : 3 | -$5,825 | -$5,940 | 3 of 7 | 1.6 | 61% | 145 | -$1,875 | $0 | $2,400 | $0 | -$3,715 | $3,600 | -$5,825 | $4,645 | $3,600 | $0 | $0 |

**v31 and v31tp**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-08 | 12-09 | 12-10 | 12-11 | 12-14 | 12-15 | 12-16 | 12-17 | 12-18 | 12-21 | 12-22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v31-10 | $620 | 4 : 4 | -$1,850 | -$2,630 | 0 of 8 | 2.3 | — | — | -$915 | $0 | $1,045 | -$965 | -$1,665 | $2,240 | -$1,850 | $1,245 | $1,485 | $0 | $0 |
| v31tp-10 | -$190 | 4 : 4 | -$1,860 | -$3,190 | 4 of 8 | 3.1 | 62% | 95 | -$915 | $0 | $715 | -$965 | -$1,665 | $1,500 | -$1,860 | $900 | $2,100 | $0 | $0 |
| v31-20 | $3,620 | 4 : 4 | -$5,485 | -$6,335 | 0 of 8 | 3.2 | — | — | -$1,820 | $0 | $1,955 | -$1,950 | -$4,385 | $6,785 | -$5,485 | $4,180 | $4,340 | $0 | $0 |
| v31tp-20 | $425 | 4 : 4 | -$4,300 | -$7,355 | 4 of 8 | 3.4 | 59% | 98 | -$1,820 | $0 | $715 | -$1,950 | -$4,300 | $3,600 | -$2,575 | $3,155 | $3,600 | $0 | $0 |
| v31-40 | -$4,470 | 4 : 4 | -$7,215 | -$13,395 | 0 of 8 | 2.0 | — | — | -$3,885 | $0 | $1,385 | -$3,885 | -$7,010 | $8,915 | -$7,215 | $1,945 | $5,280 | $0 | $0 |
| v31tp-40 | -$5,690 | 4 : 4 | -$7,010 | -$14,835 | 3 of 8 | 2.5 | 52% | 133 | -$3,885 | $0 | $1,150 | -$3,885 | -$7,010 | $4,800 | -$6,005 | $1,945 | $7,200 | $0 | $0 |
| v31-10-unc | $3,575 | 4 : 4 | -$3,330 | -$3,330 | 0 of 8 | 3.7 | — | — | -$915 | $0 | $2,020 | -$965 | -$1,655 | $3,380 | -$3,330 | $1,740 | $3,300 | $0 | $0 |
| v31tp-10-unc | $240 | 4 : 4 | -$2,135 | -$3,160 | 4 of 8 | 3.7 | 63% | 83 | -$915 | $0 | $1,015 | -$965 | -$2,135 | $1,800 | -$1,860 | $1,200 | $2,100 | $0 | $0 |
| v31-20-unc | $6,370 | 4 : 4 | -$5,485 | -$5,485 | 0 of 8 | 3.5 | — | — | -$1,820 | $0 | $1,955 | -$1,950 | -$3,330 | $6,785 | -$5,485 | $4,180 | $6,035 | $0 | $0 |
| v31tp-20-unc | $1,025 | 4 : 4 | -$4,300 | -$7,355 | 4 of 8 | 3.5 | 61% | 103 | -$1,820 | $0 | $715 | -$1,950 | -$4,300 | $3,600 | -$2,575 | $3,155 | $4,200 | $0 | $0 |
| v31-40-unc | $7,780 | 4 : 4 | -$10,930 | -$11,110 | 0 of 8 | 3.3 | — | — | -$3,885 | $0 | $7,645 | -$3,885 | -$7,225 | $13,650 | -$10,930 | $1,945 | $10,465 | $0 | $0 |
| v31tp-40-unc | -$5,010 | 4 : 4 | -$9,135 | -$14,155 | 3 of 8 | 3.3 | 56% | 133 | -$3,885 | $0 | $3,550 | -$3,885 | -$9,135 | $7,200 | -$8,000 | $1,945 | $7,200 | $0 | $0 |

**v32 and v32tp**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-08 | 12-09 | 12-10 | 12-11 | 12-14 | 12-15 | 12-16 | 12-17 | 12-18 | 12-21 | 12-22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v32-10 | $740 | 3 : 2 | -$1,680 | -$2,645 | 0 of 5 | 1.1 | — | — | $0 | $0 | $2,065 | -$965 | -$1,680 | $0 | $0 | $885 | $435 | $0 | $0 |
| v32tp-10 | -$245 | 3 : 2 | -$1,680 | -$2,645 | 3 of 5 | 1.2 | 62% | 103 | $0 | $0 | $1,500 | -$965 | -$1,680 | $0 | $0 | $600 | $300 | $0 | $0 |
| v32-20 | $510 | 3 : 2 | -$5,310 | -$7,260 | 0 of 5 | 1.4 | — | — | $0 | $0 | $3,040 | -$1,950 | -$5,310 | $0 | $0 | $3,920 | $810 | $0 | $0 |
| v32tp-20 | -$2,605 | 3 : 2 | -$3,655 | -$5,605 | 3 of 5 | 1.1 | 50% | 96 | $0 | $0 | $1,800 | -$1,950 | -$3,655 | $0 | $0 | $600 | $600 | $0 | $0 |
| v32-40 | -$1,360 | 3 : 2 | -$6,980 | -$10,865 | 0 of 5 | 0.9 | — | — | $0 | $0 | $5,980 | -$3,885 | -$6,980 | $0 | $0 | $1,745 | $1,780 | $0 | $0 |
| v32tp-40 | -$3,665 | 3 : 2 | -$6,980 | -$10,865 | 3 of 5 | 1.0 | 55% | 133 | $0 | $0 | $4,800 | -$3,885 | -$6,980 | $0 | $0 | $1,200 | $1,200 | $0 | $0 |
| v32-10-unc | $135 | 3 : 2 | -$2,725 | -$3,690 | 0 of 5 | 1.4 | — | — | $0 | $0 | $2,505 | -$965 | -$2,725 | $0 | $0 | $885 | $435 | $0 | $0 |
| v32tp-10-unc | -$480 | 3 : 2 | -$1,915 | -$2,880 | 3 of 5 | 1.4 | 60% | 95 | $0 | $0 | $1,500 | -$965 | -$1,915 | $0 | $0 | $600 | $300 | $0 | $0 |
| v32-20-unc | $1,565 | 3 : 2 | -$5,310 | -$7,260 | 0 of 5 | 1.5 | — | — | $0 | $0 | $3,040 | -$1,950 | -$5,310 | $0 | $0 | $4,975 | $810 | $0 | $0 |
| v32tp-20-unc | -$2,605 | 3 : 2 | -$3,655 | -$5,605 | 3 of 5 | 1.1 | 50% | 96 | $0 | $0 | $1,800 | -$1,950 | -$3,655 | $0 | $0 | $600 | $600 | $0 | $0 |
| v32-40-unc | -$1,440 | 3 : 2 | -$11,175 | -$15,060 | 0 of 5 | 1.3 | — | — | $0 | $0 | $10,095 | -$3,885 | -$11,175 | $0 | $0 | $1,745 | $1,780 | $0 | $0 |
| v32tp-40-unc | -$3,365 | 3 : 2 | -$7,880 | -$11,765 | 3 of 5 | 1.3 | 57% | 109 | $0 | $0 | $6,000 | -$3,885 | -$7,880 | $0 | $0 | $1,200 | $1,200 | $0 | $0 |

By the floor rule over the 11 sessions (all 184 full-window variants, top 14): every row is a state tent twin.

| Variant | Days ending with a positive floor | Avg end-of-day floor | Time with floor >= 0 | W : L | Net | Worst day | Max drawdown | Opens/day | Covered | Median minutes to cover | Uncovered at close/day |
|---|---|---|---|---|---|---|---|---|---|---|---|
| v32tp-10 | 3 of 5 (60%) | -$49 | 30% | 3 : 2 | -$245 | -$1,680 | -$2,645 | 1.2 | 62% | 103 | 0.5 |
| v32tp-10-unc | 3 of 5 (60%) | -$96 | 30% | 3 : 2 | -$480 | -$1,915 | -$2,880 | 1.4 | 60% | 95 | 0.5 |
| v32tp-20 | 3 of 5 (60%) | -$521 | 31% | 3 : 2 | -$2,605 | -$3,655 | -$5,605 | 1.1 | 50% | 96 | 0.5 |
| v32tp-20-unc | 3 of 5 (60%) | -$521 | 31% | 3 : 2 | -$2,605 | -$3,655 | -$5,605 | 1.1 | 50% | 96 | 0.5 |
| v32tp-40-unc | 3 of 5 (60%) | -$673 | 28% | 3 : 2 | -$3,365 | -$7,880 | -$11,765 | 1.3 | 57% | 109 | 0.5 |
| v32tp-40 | 3 of 5 (60%) | -$733 | 28% | 3 : 2 | -$3,665 | -$6,980 | -$10,865 | 1.0 | 55% | 133 | 0.5 |
| v30tp-10 | 4 of 7 (57%) | $93 | 28% | 4 : 3 | $650 | -$860 | -$860 | 1.5 | 69% | 115 | 0.5 |
| v30tp-10-unc | 4 of 7 (57%) | $93 | 28% | 4 : 3 | $650 | -$860 | -$860 | 1.5 | 69% | 115 | 0.5 |
| v31tp-10-unc | 4 of 8 (50%) | $30 | 27% | 4 : 4 | $240 | -$2,135 | -$3,160 | 3.7 | 63% | 83 | 1.4 |
| v31tp-10 | 4 of 8 (50%) | -$24 | 22% | 4 : 4 | -$190 | -$1,860 | -$3,190 | 3.1 | 62% | 95 | 1.2 |
| v31tp-20-unc | 4 of 8 (50%) | -$184 | 20% | 4 : 4 | $1,025 | -$4,300 | -$7,355 | 3.5 | 61% | 103 | 1.4 |
| v31tp-20 | 4 of 8 (50%) | -$259 | 22% | 4 : 4 | $425 | -$4,300 | -$7,355 | 3.4 | 59% | 98 | 1.4 |
| v30tp-20 | 3 of 7 (43%) | $101 | 14% | 4 : 3 | $3,210 | -$1,615 | -$1,615 | 1.6 | 67% | 133 | 0.5 |
| v30tp-20-unc | 3 of 7 (43%) | $101 | 14% | 4 : 3 | $3,210 | -$1,615 | -$1,615 | 1.6 | 67% | 133 | 0.5 |

## 6. The agg-rows families (v40 / v41 / v42), first four live sessions

All 18 lost. The backtest had 16 of 18 losing, so this is the expected direction, on four days that were bad for any
fade.

**v40**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-17 | 12-18 | 12-21 | 12-22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v40-10 | -$3,040 | 1 : 3 | -$2,000 | -$3,480 | 0 of 4 | 2.5 | — | — | -$980 | -$2,000 | -$500 | $440 |
| v40-20 | -$9,730 | 1 : 2 | -$5,525 | -$10,430 | 0 of 3 | 3.8 | — | — | -$5,525 | -$4,905 | $0 | $700 |
| v40-40 | -$12,605 | 0 : 3 | -$6,205 | -$12,605 | 0 of 3 | 2.5 | — | — | -$6,205 | -$6,000 | $0 | -$400 |
| v40-10-unc | -$3,525 | 1 : 3 | -$2,485 | -$3,965 | 0 of 4 | 2.8 | — | — | -$980 | -$2,485 | -$500 | $440 |
| v40-20-unc | -$14,730 | 1 : 2 | -$10,525 | -$15,430 | 0 of 3 | 4.8 | — | — | -$10,525 | -$4,905 | $0 | $700 |
| v40-40-unc | -$26,735 | 1 : 2 | -$20,340 | -$28,175 | 0 of 3 | 4.5 | — | — | -$20,340 | -$7,835 | $0 | $1,440 |

**v41**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-17 | 12-18 | 12-21 | 12-22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v41-10 | -$2,130 | 1 : 3 | -$940 | -$2,130 | 1 of 4 | 2.8 | 73% | 82 | -$940 | -$885 | $60 | -$365 |
| v41-20 | -$9,090 | 0 : 3 | -$6,120 | -$9,090 | 0 of 3 | 4.3 | 53% | 44 | -$6,120 | -$2,510 | $0 | -$460 |
| v41-40 | -$14,265 | 0 : 3 | -$6,205 | -$14,265 | 0 of 3 | 3.0 | 42% | 44 | -$6,205 | -$5,140 | $0 | -$2,920 |
| v41-10-unc | -$2,130 | 1 : 3 | -$940 | -$2,130 | 1 of 4 | 2.8 | 73% | 82 | -$940 | -$885 | $60 | -$365 |
| v41-20-unc | -$11,055 | 0 : 3 | -$8,085 | -$11,055 | 0 of 3 | 4.8 | 53% | 58 | -$8,085 | -$2,510 | $0 | -$460 |
| v41-40-unc | -$28,685 | 0 : 3 | -$20,340 | -$28,685 | 0 of 3 | 4.3 | 29% | 53 | -$20,340 | -$5,145 | $0 | -$3,200 |

**v42**

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-17 | 12-18 | 12-21 | 12-22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v42-10 | -$2,740 | 0 : 4 | -$940 | -$2,740 | 0 of 4 | 3.3 | 69% | 72 | -$940 | -$885 | -$550 | -$365 |
| v42-20 | -$9,090 | 0 : 3 | -$6,120 | -$9,090 | 0 of 3 | 4.3 | 53% | 44 | -$6,120 | -$2,510 | $0 | -$460 |
| v42-40 | -$14,265 | 0 : 3 | -$6,205 | -$14,265 | 0 of 3 | 3.0 | 42% | 44 | -$6,205 | -$5,140 | $0 | -$2,920 |
| v42-10-unc | -$2,740 | 0 : 4 | -$940 | -$2,740 | 0 of 4 | 3.3 | 69% | 72 | -$940 | -$885 | -$550 | -$365 |
| v42-20-unc | -$11,055 | 0 : 3 | -$8,085 | -$11,055 | 0 of 3 | 4.8 | 53% | 58 | -$8,085 | -$2,510 | $0 | -$460 |
| v42-40-unc | -$28,685 | 0 : 3 | -$20,340 | -$28,685 | 0 of 3 | 4.3 | 29% | 53 | -$20,340 | -$5,145 | $0 | -$3,200 |

- On 12-17 and 12-18 every open was a bear (176 opens, -$192,095). Red runs kept forming through both rallies (on
  each day about a third of the 5-minute rows were red; one row in the two days was green), and the rule opens a bear
  when a red run stops.
- v41 and v42 are identical except at 10 wide, so far.

## 7. Where the v0-v9 result came from (and their sg / ob / ls copies, 104 variants)

| | 10-19 to 11-16 (20 sessions, 96 variants) | 11-17 to 12-16 (21 sessions) | 12-17 to 12-22 (4 sessions) |
|---|---|---|---|
| Net, all v0-v9 variants | -$3,147,152 | -$3,744,828 | -$586,811 |
| Covered pairs settled | +$1,207,225 (18,316 pairs, 60% at a loss) | +$618,556 (28,364 pairs, 62% at a loss) | -$275,431 (4,794 pairs, 65% at a loss) |
| The same opens held alone | +$304,863 | +$2,630,086 | +$1,623,509 |
| Cover effect | **+$902,362** (helped in 42 of 96 variants) | **-$2,011,530** (helped in 12 of 104) | **-$1,898,940** (helped in 6 of 104) |
| Opens left uncovered at the close | 4,268, 12% winners, -$4,281,321 | 4,375, 12% winners, -$4,326,121 | 948, 31% winners, -$472,379 |
| Hedges | -$73,056 | -$37,263 | +$160,999 |

By day, the four sessions:

| Session | Net | Covered pairs settled | The same opens held alone | Cover effect | Uncovered at the close | Hedges |
|---|---|---|---|---|---|---|
| 12-17 | -$88,644 | 771 pairs, -$47,799 | $652,570 | -$700,369 | 232, 46% winners, $5,380 | -$46,225 |
| 12-18 | -$214,059 | 1,532 pairs, -$32,519 | $1,160,718 | -$1,193,237 | 208, 34% winners, -$108,815 | -$72,725 |
| 12-21 | -$68,630 | 955 pairs, -$75,472 | -$121,517 | $46,045 | 264, 34% winners, -$116,070 | $122,912 |
| 12-22 | -$215,478 | 1,536 pairs, -$119,641 | -$68,261 | -$51,380 | 244, 12% winners, -$252,874 | $157,037 |

- The cover effect is the two up days: -$1.89M of the -$1.90M. On a one-way day the covered opens were on the right
  side and the cover capped them. On the two flat days covers were about neutral (+$46,045 and -$51,380).
- For the first time in the three windows the covered pairs settled negative.
- The hedges (floor raises, wings, offsets) made money on both flat days. The largest are cheap call spreads that
  filled near the 12-22 low and finished in the money when the index came back. Example, v6-40: a 27,480 / 27,500
  call spread placed at 12:25 ET with the index at 27,321, filled at $1.00 as the index touched 27,294, settled at
  $20 (settle 27,528). On the two up days the hedges lost $119k.
- "Held alone" is a subset view, not a re-run: without the cover the engine would have acted differently afterwards.

## 8. The armed variant and operations

**v4-40 (armed, account unfunded):** -$14,142 over the four sessions, 1 up day and 3 down; 25 sessions since 11-17:
-$74,337, 5 up and 20 down, 3 of 25 days ending with a positive floor.

| Variant | Net | W : L | Worst day | Max drawdown | Days ending with a positive floor | Opens/day | Covered | Median minutes to cover | 12-17 | 12-18 | 12-21 | 12-22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v4-10 | -$2,265 | 1 : 3 | -$1,965 | -$2,505 | 1 of 4 | 6.8 | 74% | 12 | -$525 | -$1,965 | -$15 | $240 |
| v4-20 | -$7,180 | 2 : 2 | -$4,305 | -$8,585 | 1 of 4 | 8.3 | 73% | 24 | -$4,280 | -$4,305 | $1,325 | $80 |
| v4-40 | -$14,142 | 1 : 3 | -$6,900 | -$14,142 | 1 of 4 | 8.8 | 80% | 21 | -$6,180 | -$6,900 | $1,948 | -$3,010 |
| v4-20-cATM | -$9,640 | 1 : 3 | -$4,060 | -$9,640 | 1 of 4 | 13.8 | 87% | 21 | -$4,060 | -$3,755 | $220 | -$2,045 |
| v4-40-cATM | -$20,660 | 0 : 4 | -$6,300 | -$20,660 | 0 of 4 | 14.3 | 91% | 4 | -$5,835 | -$6,300 | -$3,460 | -$5,065 |
| v4-10-unc | -$3,685 | 1 : 3 | -$3,385 | -$3,925 | 1 of 4 | 9.0 | 75% | 12 | -$525 | -$3,385 | -$15 | $240 |
| v4-20-unc | -$8,510 | 2 : 2 | -$7,000 | -$9,995 | 0 of 4 | 12.8 | 76% | 26 | -$2,995 | -$7,000 | $1,405 | $80 |
| v4-40-unc | -$26,112 | 1 : 3 | -$11,270 | -$26,112 | 1 of 4 | 17.5 | 86% | 20 | -$11,270 | -$10,425 | $1,948 | -$6,365 |

**12-21 started ten minutes late.** The Schwab token on the server had expired. The 09:30 and 09:35 candles were
recorded as `candle_skipped` (`raw1m-fetch-failed`) for all 202 variants; the token was renewed at 09:38 ET and the
engine picked up at the 09:40 close. No decision was taken on the first two candles. In those ten minutes the index
ranged 196 points (27,916 at the open, 28,039 high, 27,843 low).

**The token now expires 2026-12-28 at 09:38 ET**, eight minutes into Monday's session. Renewing it before the open
that day avoids a repeat.

**Other things seen:**
- The server process restarted at about 19:12 ET on 12-22 (uptime 152 minutes at 21:45 ET, host boot time the same).
  It came back on the same build (78c736b) with all 992 run files present. It was after the close.
- The server is still on 78c736b. The package built on 12-17 (92587ed: refreshed baselines, backtest-side changes, no
  change to live trading) has not been deployed.
- 12-24 is a half day (13:00 ET close). Nothing was built for it. On the last one (11-27) the price froze at the
  close, nothing opened or filled after 13:05, and the day settled.

## 9. What this does and does not show

- **Holds across all three windows:** the fleet loses, and v0-v9 lose whether the market trends or not.
- **Flips with the kind of day:** fades (v20 / v21, v40-v42) lose on one-way days and make a fraction of it back on
  flat ones; the state families do the opposite, and sit out a flat day rather than lose on it.
- **Not shown:** that the state families are better. v30 has traded 7 days in its 11 sessions (4 up, 3 down), and two
  of the four up days are in this window. The tent twins that lead the floor ranking over those 11 sessions are
  mostly flat or down in dollars.

## All 67 variants that finished the four sessions up

| Variant | Net | Avg/day | W : L | Days ending with a positive floor | Avg end-of-day floor | Worst day | Max drawdown | Opens/day | Opens refused by the cap/day | 12-17 | 12-18 | 12-21 | 12-22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v31-40-unc | $12,410 | $3,103 | 2 : 0 | 0 of 2 | -$8,295 | $0 | $0 | 1.8 | 0.0 | $1,945 | $10,465 | $0 | $0 |
| v30-40-unc | $10,505 | $2,626 | 2 : 0 | 0 of 2 | -$7,747 | $0 | $0 | 1.5 | 0.0 | $5,460 | $5,045 | $0 | $0 |
| v31-20-unc | $10,215 | $2,554 | 2 : 0 | 0 of 2 | -$6,642 | $0 | $0 | 2.8 | 0.0 | $4,180 | $6,035 | $0 | $0 |
| v13-40-unc | $9,204 | $2,301 | 3 : 1 | 0 of 4 | -$3,742 | -$2,406 | -$2,406 | 11.8 | 0.0 | $5,390 | $3,450 | $2,770 | -$2,406 |
| v31tp-40-unc | $9,145 | $2,286 | 2 : 0 | 1 of 2 | $2,073 | $0 | $0 | 1.8 | 0.0 | $1,945 | $7,200 | $0 | $0 |
| v31tp-40 | $9,145 | $2,286 | 2 : 0 | 1 of 2 | $2,073 | $0 | $0 | 1.8 | 0.0 | $1,945 | $7,200 | $0 | $0 |
| v30-40 | $8,560 | $2,140 | 2 : 0 | 0 of 2 | -$6,220 | $0 | $0 | 1.3 | 0.3 | $3,515 | $5,045 | $0 | $0 |
| v31-20 | $8,520 | $2,130 | 2 : 0 | 0 of 2 | -$5,490 | $0 | $0 | 2.3 | 0.5 | $4,180 | $4,340 | $0 | $0 |
| v30tp-40-unc | $8,245 | $2,061 | 2 : 0 | 1 of 2 | $1,623 | $0 | $0 | 1.5 | 0.0 | $4,645 | $3,600 | $0 | $0 |
| v30tp-40 | $8,245 | $2,061 | 2 : 0 | 1 of 2 | $1,623 | $0 | $0 | 1.5 | 0.0 | $4,645 | $3,600 | $0 | $0 |
| v13-40-cATM | $8,000 | $2,000 | 3 : 1 | 0 of 4 | -$3,750 | -$2,840 | -$2,840 | 12.0 | 0.0 | $545 | $5,945 | $4,350 | -$2,840 |
| v31tp-20-unc | $7,355 | $1,839 | 2 : 0 | 2 of 2 | $2,428 | $0 | $0 | 2.8 | 0.0 | $3,155 | $4,200 | $0 | $0 |
| v31-40 | $7,225 | $1,806 | 2 : 0 | 0 of 2 | -$4,887 | $0 | $0 | 1.0 | 1.0 | $1,945 | $5,280 | $0 | $0 |
| v31tp-20 | $6,755 | $1,689 | 2 : 0 | 2 of 2 | $2,128 | $0 | $0 | 2.5 | 0.0 | $3,155 | $3,600 | $0 | $0 |
| v32-20-unc | $5,785 | $1,446 | 2 : 0 | 0 of 2 | -$3,857 | $0 | $0 | 1.5 | 0.0 | $4,975 | $810 | $0 | $0 |
| v30-20-unc | $5,320 | $1,330 | 2 : 0 | 0 of 2 | -$3,840 | $0 | $0 | 1.5 | 0.0 | $2,835 | $2,485 | $0 | $0 |
| v30-20 | $5,320 | $1,330 | 2 : 0 | 0 of 2 | -$3,840 | $0 | $0 | 1.5 | 0.0 | $2,835 | $2,485 | $0 | $0 |
| v31-10-unc | $5,040 | $1,260 | 2 : 0 | 0 of 2 | -$2,980 | $0 | $0 | 2.8 | 0.0 | $1,740 | $3,300 | $0 | $0 |
| v13-40 | $4,981 | $1,245 | 3 : 1 | 0 of 4 | -$3,961 | -$4,924 | -$4,924 | 11.3 | 0.0 | $5,390 | $2,655 | $1,860 | -$4,924 |
| v32-20 | $4,730 | $1,183 | 2 : 0 | 0 of 2 | -$3,135 | $0 | $0 | 1.3 | 0.3 | $3,920 | $810 | $0 | $0 |
| v30tp-20-unc | $4,205 | $1,051 | 2 : 0 | 1 of 2 | $853 | $0 | $0 | 1.5 | 0.0 | $2,405 | $1,800 | $0 | $0 |
| v30tp-20 | $4,205 | $1,051 | 2 : 0 | 1 of 2 | $853 | $0 | $0 | 1.5 | 0.0 | $2,405 | $1,800 | $0 | $0 |
| v13-20-unc | $3,960 | $990 | 2 : 2 | 0 of 4 | -$1,135 | -$425 | -$425 | 9.0 | 0.0 | -$425 | $310 | $4,270 | -$195 |
| v32-40-unc | $3,525 | $881 | 2 : 0 | 0 of 2 | -$2,237 | $0 | $0 | 0.5 | 0.0 | $1,745 | $1,780 | $0 | $0 |
| v32-40 | $3,525 | $881 | 2 : 0 | 0 of 2 | -$2,237 | $0 | $0 | 0.5 | 0.0 | $1,745 | $1,780 | $0 | $0 |
| v31tp-10-unc | $3,300 | $825 | 2 : 0 | 2 of 2 | $1,650 | $0 | $0 | 2.8 | 0.0 | $1,200 | $2,100 | $0 | $0 |
| v31tp-10 | $3,000 | $750 | 2 : 0 | 2 of 2 | $1,500 | $0 | $0 | 2.5 | 0.3 | $900 | $2,100 | $0 | $0 |
| v2-40 | $2,925 | $731 | 2 : 2 | 0 of 4 | -$2,686 | -$1,922 | -$2,062 | 13.0 | 3.3 | $2,875 | -$1,922 | -$140 | $2,112 |
| v31-10 | $2,730 | $683 | 2 : 0 | 0 of 2 | -$1,635 | $0 | $0 | 1.5 | 1.3 | $1,245 | $1,485 | $0 | $0 |
| v32tp-40-unc | $2,400 | $600 | 2 : 0 | 2 of 2 | $1,200 | $0 | $0 | 0.5 | 0.0 | $1,200 | $1,200 | $0 | $0 |
| v32tp-40 | $2,400 | $600 | 2 : 0 | 2 of 2 | $1,200 | $0 | $0 | 0.5 | 0.0 | $1,200 | $1,200 | $0 | $0 |
| v30-10-unc | $1,855 | $464 | 2 : 0 | 0 of 2 | -$1,072 | $0 | $0 | 1.0 | 0.0 | $390 | $1,465 | $0 | $0 |
| v30-10 | $1,855 | $464 | 2 : 0 | 0 of 2 | -$1,072 | $0 | $0 | 1.0 | 0.0 | $390 | $1,465 | $0 | $0 |
| v9-20-unc | $1,521 | $380 | 3 : 1 | 0 of 4 | -$2,451 | -$2,549 | -$2,549 | 24.5 | 1.8 | $1,610 | $1,360 | $1,100 | -$2,549 |
| v13-20 | $1,350 | $338 | 2 : 2 | 0 of 4 | -$1,788 | -$2,805 | -$2,805 | 9.0 | 0.0 | -$425 | $310 | $4,270 | -$2,805 |
| v32-10-unc | $1,320 | $330 | 2 : 0 | 0 of 2 | -$840 | $0 | $0 | 0.8 | 0.0 | $885 | $435 | $0 | $0 |
| v32-10 | $1,320 | $330 | 2 : 0 | 0 of 2 | -$840 | $0 | $0 | 0.8 | 0.0 | $885 | $435 | $0 | $0 |
| v3-10 | $1,235 | $309 | 3 : 1 | 2 of 4 | -$441 | -$20 | -$20 | 7.5 | 1.8 | $80 | $240 | -$20 | $935 |
| v0-10 | $1,230 | $308 | 3 : 1 | 2 of 4 | -$442 | -$20 | -$20 | 7.5 | 1.8 | $80 | $235 | -$20 | $935 |
| v30tp-10-unc | $1,200 | $300 | 2 : 0 | 2 of 2 | $600 | $0 | $0 | 1.0 | 0.0 | $300 | $900 | $0 | $0 |
| v30tp-10 | $1,200 | $300 | 2 : 0 | 2 of 2 | $600 | $0 | $0 | 1.0 | 0.0 | $300 | $900 | $0 | $0 |
| v32tp-20-unc | $1,200 | $300 | 2 : 0 | 2 of 2 | $600 | $0 | $0 | 0.5 | 0.0 | $600 | $600 | $0 | $0 |
| v32tp-20 | $1,200 | $300 | 2 : 0 | 2 of 2 | $600 | $0 | $0 | 0.5 | 0.0 | $600 | $600 | $0 | $0 |
| v9ob-20 | $1,129 | $282 | 2 : 2 | 1 of 4 | -$261 | -$520 | -$520 | 9.5 | 2.0 | $805 | -$520 | $1,255 | -$411 |
| v0-10-unc | $1,125 | $281 | 3 : 1 | 2 of 4 | -$469 | -$20 | -$20 | 7.8 | 0.8 | $80 | $180 | -$20 | $885 |
| v12-40-unc | $1,008 | $252 | 3 : 1 | 2 of 4 | -$925 | -$1,190 | -$1,190 | 5.5 | 0.0 | $615 | -$1,190 | $408 | $1,175 |
| v12-40 | $1,008 | $252 | 3 : 1 | 2 of 4 | -$925 | -$1,190 | -$1,190 | 5.5 | 0.0 | $615 | -$1,190 | $408 | $1,175 |
| v32tp-10-unc | $900 | $225 | 2 : 0 | 2 of 2 | $450 | $0 | $0 | 0.8 | 0.0 | $600 | $300 | $0 | $0 |
| v32tp-10 | $900 | $225 | 2 : 0 | 2 of 2 | $450 | $0 | $0 | 0.8 | 0.0 | $600 | $300 | $0 | $0 |
| v12-20-unc | $759 | $190 | 2 : 2 | 2 of 4 | -$729 | -$815 | -$1,170 | 5.3 | 0.0 | -$355 | -$815 | $80 | $1,849 |
| v12-20 | $759 | $190 | 2 : 2 | 2 of 4 | -$729 | -$815 | -$1,170 | 5.3 | 0.0 | -$355 | -$815 | $80 | $1,849 |
| v9ob-10 | $690 | $173 | 3 : 1 | 1 of 4 | -$577 | -$640 | -$640 | 10.0 | 10.3 | $75 | -$640 | $570 | $685 |
| v12-40-cATM | $656 | $164 | 2 : 2 | 2 of 4 | -$1,542 | -$1,750 | -$2,335 | 5.3 | 0.0 | -$1,750 | -$585 | $40 | $2,951 |
| v1-10-unc | $649 | $162 | 2 : 2 | 2 of 4 | -$131 | -$230 | -$250 | 7.5 | 1.0 | $80 | -$230 | -$20 | $819 |
| v9ob-20-unc | $629 | $157 | 2 : 2 | 1 of 4 | -$386 | -$911 | -$911 | 10.0 | 0.8 | $805 | -$520 | $1,255 | -$911 |
| v12-10-unc | $520 | $130 | 1 : 3 | 1 of 4 | -$120 | -$480 | -$760 | 5.5 | 0.0 | -$480 | -$155 | -$125 | $1,280 |
| v12-10 | $520 | $130 | 1 : 3 | 1 of 4 | -$120 | -$480 | -$760 | 5.5 | 0.0 | -$480 | -$155 | -$125 | $1,280 |
| v2-10 | $479 | $120 | 3 : 1 | 3 of 4 | -$174 | -$20 | -$20 | 7.3 | 2.5 | $80 | $230 | -$20 | $189 |
| v9sg-20 | $451 | $113 | 1 : 3 | 0 of 4 | -$2,719 | -$1,469 | -$2,814 | 20.0 | 11.5 | $3,265 | -$775 | -$570 | -$1,469 |
| v1-20-unc | $399 | $100 | 2 : 2 | 1 of 4 | -$1,194 | -$590 | -$696 | 12.0 | 1.0 | $455 | $640 | -$590 | -$106 |
| v1-10 | $389 | $97 | 3 : 1 | 2 of 4 | -$196 | -$20 | -$20 | 6.5 | 1.8 | $80 | $200 | -$20 | $129 |
| v9ob-10-unc | $380 | $95 | 4 : 0 | 2 of 4 | -$905 | $20 | $0 | 13.5 | 4.3 | $75 | $215 | $20 | $70 |
| v7-10-unc | $220 | $55 | 1 : 3 | 0 of 4 | -$1,195 | -$620 | -$1,300 | 11.3 | 1.3 | -$620 | -$375 | -$305 | $1,520 |
| v7-10 | $195 | $49 | 1 : 3 | 0 of 4 | -$1,201 | -$620 | -$1,300 | 11.3 | 1.5 | -$620 | -$375 | -$305 | $1,495 |
| v3-20 | $95 | $24 | 2 : 2 | 1 of 4 | -$1,226 | -$2,095 | -$2,785 | 10.0 | 3.3 | -$2,095 | -$690 | $2,830 | $50 |
| v2-20-unc | $50 | $13 | 3 : 1 | 1 of 4 | -$1,487 | -$520 | -$520 | 12.3 | 1.3 | $455 | $90 | $25 | -$520 |
| v9-20 | $1 | $0 | 2 : 2 | 0 of 4 | -$2,831 | -$2,984 | -$3,254 | 21.3 | 12.5 | $3,255 | -$1,130 | $860 | -$2,984 |
