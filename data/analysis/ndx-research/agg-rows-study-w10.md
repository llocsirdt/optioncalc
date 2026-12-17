# Aggregated-analysis rows: opening after the colour runs stop (10-wide, as seen at the time)

Generated 2026-12-17. 821 days (2022-12-28 .. 2026-11-25), /NQ regular-session 1m rows, NDX strikes and settle. Pairs "a / b" are 2023-24 / 2025-26. $ per one spread (1 W = $1,000).

## 1. Does the bias hold? (no option prices)

Green run stopped -> bull, red -> bear. "beyond the anchor" = the day settles on the bias side of the last coloured row's close; "beyond the entry" = on the bias side of the price when we act. "moved" = how far the price has already run from the anchor toward the bias when we act, in widths.

| wait (rows) | min run | events / day | bull: settle beyond the anchor | bull: beyond the entry | bear: beyond the anchor | bear: beyond the entry | moved at entry (median W) |
|---|---|---|---|---|---|---|---|
| 1 | 1 | 17.1 | 58.4% / 59.3% | 54.2% / 55.4% | 46.6% / 51.7% | 42.8% / 48.0% | 0.82 |
| 1 | 2 | 11.4 | 58.2% / 61.0% | 53.7% / 56.1% | 47.8% / 51.9% | 43.3% / 47.9% | 0.97 |
| 1 | 3 | 9.0 | 57.9% / 61.6% | 53.2% / 56.1% | 48.7% / 51.3% | 43.9% / 47.4% | 1.03 |
| 1 | 5 | 6.6 | 57.7% / 62.3% | 53.2% / 56.4% | 48.5% / 50.9% | 43.5% / 46.8% | 1.09 |
| 2 | 1 | 13.0 | 59.7% / 60.9% | 54.2% / 55.9% | 48.1% / 52.8% | 43.4% / 47.8% | 1.16 |
| 2 | 2 | 8.6 | 59.7% / 61.9% | 53.9% / 55.8% | 49.3% / 53.3% | 43.9% / 47.4% | 1.34 |
| 2 | 3 | 6.9 | 59.7% / 62.6% | 53.9% / 55.8% | 50.2% / 52.8% | 44.6% / 47.1% | 1.42 |
| 2 | 5 | 5.1 | 59.3% / 64.2% | 54.1% / 56.2% | 49.8% / 51.6% | 44.3% / 45.5% | 1.49 |
| 3 | 1 | 11.1 | 60.8% / 61.4% | 54.6% / 55.3% | 48.7% / 53.6% | 43.1% / 48.1% | 1.38 |
| 3 | 2 | 7.5 | 60.5% / 62.1% | 53.8% / 55.4% | 50.5% / 54.2% | 44.3% / 48.0% | 1.57 |
| 3 | 3 | 6.1 | 60.9% / 62.8% | 54.6% / 55.5% | 50.8% / 53.9% | 44.7% / 48.1% | 1.65 |
| 3 | 5 | 4.5 | 60.3% / 64.8% | 54.8% / 56.3% | 50.2% / 53.0% | 44.5% / 46.8% | 1.74 |
| 4 | 1 | 9.9 | 61.5% / 61.6% | 54.3% / 54.4% | 50.1% / 54.7% | 44.1% / 47.9% | 1.55 |
| 4 | 2 | 6.9 | 61.3% / 62.6% | 53.9% / 55.4% | 51.1% / 55.4% | 44.6% / 47.9% | 1.73 |
| 4 | 3 | 5.5 | 61.6% / 64.2% | 54.6% / 56.3% | 51.7% / 54.8% | 45.1% / 47.8% | 1.82 |
| 4 | 5 | 4.1 | 61.7% / 65.5% | 55.4% / 57.0% | 51.1% / 54.0% | 44.9% / 47.3% | 1.90 |
| 5 | 1 | 9.0 | 62.2% / 62.4% | 54.7% / 55.1% | 50.8% / 55.2% | 43.8% / 47.8% | 1.77 |
| 5 | 2 | 6.3 | 61.6% / 63.0% | 53.6% / 55.8% | 51.4% / 55.3% | 43.9% / 47.3% | 1.92 |
| 5 | 3 | 5.1 | 62.7% / 64.5% | 54.7% / 56.8% | 52.0% / 54.5% | 44.1% / 46.1% | 2.03 |
| 5 | 5 | 3.8 | 62.0% / 65.2% | 54.8% / 57.1% | 51.7% / 53.1% | 44.0% / 44.9% | 2.12 |

## 2. The spreads, taken at whatever they cost

Every event is traded (no cap on the count or the price). "at the money" is the control: the same moments, a spread centred on the CURRENT price instead of the anchor.

| wait | min run | placement | trades / day | price paid (median, x W) | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | $ / day | max drawdown | worst day | traded days up |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 2 | short leg on the anchor | 11.4 | 0.57 | 55.4% | -$20 | -$38 / $8 | -$5 | -$33 | -$231 | -$262,279 | -$11,716 | 54.7% |
| 1 | 2 | centred on the anchor | 11.4 | 0.54 | 53.7% | -$15 | -$31 / $10 | $4 | -$31 | -$172 | -$215,519 | -$11,345 | 54.2% |
| 1 | 2 | long leg on the anchor | 11.4 | 0.52 | 51.7% | -$11 | -$26 / $12 | $10 | -$29 | -$128 | -$180,399 | -$10,961 | 53.8% |
| 1 | 2 | at the money (control) | 11.4 | 0.48 | 49.4% | -$3 | -$18 / $20 | $21 | -$23 | -$39 | -$114,107 | -$10,500 | 52.9% |
| 1 | 3 | short leg on the anchor | 9.0 | 0.57 | 55.6% | -$21 | -$38 / $7 | -$6 | -$32 | -$185 | -$210,076 | -$9,459 | 55.5% |
| 1 | 3 | centred on the anchor | 9.0 | 0.55 | 53.9% | -$15 | -$30 / $8 | $2 | -$29 | -$139 | -$169,157 | -$9,132 | 54.8% |
| 1 | 3 | long leg on the anchor | 9.0 | 0.52 | 51.9% | -$12 | -$25 / $9 | $7 | -$27 | -$107 | -$141,460 | -$8,791 | 54.7% |
| 1 | 3 | at the money (control) | 9.0 | 0.48 | 49.3% | -$4 | -$17 / $17 | $18 | -$21 | -$33 | -$88,308 | -$8,400 | 54.2% |
| 2 | 2 | short leg on the anchor | 8.6 | 0.58 | 56.7% | -$26 | -$41 / -$2 | -$11 | -$38 | -$222 | -$228,437 | -$8,417 | 53.1% |
| 2 | 2 | centred on the anchor | 8.6 | 0.56 | 55.0% | -$21 | -$35 / $1 | -$3 | -$35 | -$179 | -$196,702 | -$8,375 | 53.2% |
| 2 | 2 | long leg on the anchor | 8.6 | 0.54 | 52.9% | -$18 | -$30 / $2 | $2 | -$33 | -$152 | -$172,196 | -$7,934 | 52.9% |
| 2 | 2 | at the money (control) | 8.6 | 0.48 | 49.4% | -$4 | -$15 / $15 | $21 | -$24 | -$30 | -$77,857 | -$7,350 | 51.9% |
| 2 | 3 | short leg on the anchor | 6.9 | 0.59 | 57.0% | -$26 | -$41 / -$3 | -$12 | -$38 | -$182 | -$186,233 | -$7,281 | 54.6% |
| 2 | 3 | centred on the anchor | 6.9 | 0.56 | 55.3% | -$21 | -$33 / -$1 | -$5 | -$34 | -$146 | -$157,835 | -$7,036 | 54.6% |
| 2 | 3 | long leg on the anchor | 6.9 | 0.54 | 53.3% | -$18 | -$29 / -$0 | -$0 | -$32 | -$124 | -$137,253 | -$6,784 | 53.3% |
| 2 | 3 | at the money (control) | 6.9 | 0.48 | 49.6% | -$2 | -$12 / $14 | $21 | -$21 | -$14 | -$54,989 | -$6,300 | 52.5% |
| 3 | 2 | short leg on the anchor | 7.5 | 0.59 | 57.5% | -$29 | -$43 / -$7 | -$20 | -$36 | -$218 | -$212,329 | -$7,479 | 52.0% |
| 3 | 2 | centred on the anchor | 7.5 | 0.57 | 55.8% | -$24 | -$37 / -$5 | -$12 | -$35 | -$183 | -$185,254 | -$7,231 | 52.6% |
| 3 | 2 | long leg on the anchor | 7.5 | 0.55 | 53.7% | -$21 | -$31 / -$6 | -$7 | -$33 | -$159 | -$161,140 | -$6,978 | 51.9% |
| 3 | 2 | at the money (control) | 7.5 | 0.48 | 49.7% | -$1 | -$11 / $15 | $20 | -$18 | -$5 | -$53,418 | -$6,300 | 52.7% |
| 3 | 3 | short leg on the anchor | 6.1 | 0.60 | 57.8% | -$29 | -$44 / -$7 | -$19 | -$38 | -$179 | -$179,208 | -$6,877 | 54.6% |
| 3 | 3 | centred on the anchor | 6.1 | 0.57 | 56.0% | -$25 | -$37 / -$6 | -$11 | -$36 | -$150 | -$155,083 | -$6,654 | 53.6% |
| 3 | 3 | long leg on the anchor | 6.1 | 0.55 | 54.1% | -$21 | -$31 / -$5 | -$6 | -$33 | -$127 | -$133,308 | -$6,427 | 53.3% |
| 3 | 3 | at the money (control) | 6.1 | 0.48 | 50.0% | $2 | -$7 / $16 | $25 | -$16 | $14 | -$36,850 | -$5,775 | 52.9% |
| 4 | 2 | short leg on the anchor | 6.9 | 0.60 | 58.3% | -$29 | -$44 / -$6 | -$22 | -$36 | -$202 | -$195,259 | -$7,255 | 53.2% |
| 4 | 2 | centred on the anchor | 6.9 | 0.58 | 56.5% | -$25 | -$38 / -$4 | -$14 | -$33 | -$170 | -$173,053 | -$6,977 | 53.0% |
| 4 | 2 | long leg on the anchor | 6.9 | 0.55 | 54.5% | -$22 | -$33 / -$5 | -$10 | -$32 | -$151 | -$153,751 | -$6,692 | 51.4% |
| 4 | 2 | at the money (control) | 6.9 | 0.48 | 49.8% | -$1 | -$11 / $15 | $19 | -$17 | -$4 | -$53,114 | -$5,775 | 52.6% |
| 4 | 3 | short leg on the anchor | 5.5 | 0.60 | 58.8% | -$28 | -$43 / -$4 | -$17 | -$37 | -$154 | -$156,039 | -$6,442 | 54.9% |
| 4 | 3 | centred on the anchor | 5.5 | 0.58 | 57.0% | -$23 | -$37 / -$2 | -$10 | -$35 | -$129 | -$137,098 | -$6,200 | 53.6% |
| 4 | 3 | long leg on the anchor | 5.5 | 0.56 | 55.0% | -$20 | -$31 / -$3 | -$6 | -$32 | -$113 | -$119,623 | -$5,998 | 52.7% |
| 4 | 3 | at the money (control) | 5.5 | 0.48 | 50.3% | $4 | -$5 / $19 | $27 | -$15 | $23 | -$35,188 | -$5,250 | 52.5% |
| 5 | 2 | short leg on the anchor | 6.3 | 0.61 | 58.7% | -$35 | -$51 / -$11 | -$27 | -$42 | -$221 | -$205,502 | -$7,349 | 52.3% |
| 5 | 2 | centred on the anchor | 6.3 | 0.58 | 56.7% | -$31 | -$45 / -$8 | -$19 | -$40 | -$194 | -$186,108 | -$7,078 | 52.1% |
| 5 | 2 | long leg on the anchor | 6.3 | 0.56 | 54.5% | -$29 | -$41 / -$10 | -$16 | -$40 | -$184 | -$172,433 | -$6,796 | 51.0% |
| 5 | 2 | at the money (control) | 6.3 | 0.48 | 49.4% | -$3 | -$15 / $15 | $19 | -$21 | -$21 | -$59,379 | -$5,775 | 50.8% |
| 5 | 3 | short leg on the anchor | 5.1 | 0.61 | 59.3% | -$33 | -$47 / -$11 | -$18 | -$46 | -$168 | -$161,512 | -$6,596 | 54.3% |
| 5 | 3 | centred on the anchor | 5.1 | 0.59 | 57.3% | -$29 | -$41 / -$9 | -$10 | -$44 | -$146 | -$144,720 | -$6,365 | 53.5% |
| 5 | 3 | long leg on the anchor | 5.1 | 0.57 | 55.2% | -$27 | -$37 / -$10 | -$8 | -$42 | -$136 | -$131,793 | -$6,127 | 52.3% |
| 5 | 3 | at the money (control) | 5.1 | 0.48 | 49.8% | $1 | -$8 / $15 | $30 | -$24 | $4 | -$39,347 | -$4,725 | 51.8% |

## 3. With the price rule: bull only at 0.55 W or less, bear only at 0.50 W or less

An event whose spread costs more than that when we act is skipped (no resting order).

| wait | min run | placement | trades / day | price paid (median, x W) | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | $ / day | max drawdown | worst day | traded days up |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 2 | short leg on the anchor | 0.7 | 0.50 | 50.0% | -$11 | -$50 / $30 | $23 | -$34 | -$7 | -$24,197 | -$2,473 | 50.0% |
| 1 | 2 | centred on the anchor | 3.1 | 0.49 | 49.9% | -$4 | -$43 / $47 | $39 | -$27 | -$12 | -$63,068 | -$5,848 | 52.4% |
| 1 | 2 | long leg on the anchor | 6.1 | 0.49 | 48.9% | -$5 | -$21 / $19 | $26 | -$23 | -$29 | -$72,386 | -$7,242 | 52.8% |
| 1 | 3 | short leg on the anchor | 0.5 | 0.50 | 49.6% | -$15 | -$43 / $13 | $32 | -$48 | -$8 | -$19,033 | -$1,617 | 48.9% |
| 1 | 3 | centred on the anchor | 2.3 | 0.49 | 50.3% | -$0 | -$31 / $39 | $47 | -$26 | -$1 | -$39,302 | -$5,848 | 52.4% |
| 1 | 3 | long leg on the anchor | 4.7 | 0.49 | 48.9% | -$5 | -$19 / $14 | $25 | -$23 | -$25 | -$53,830 | -$7,242 | 53.7% |
| 2 | 2 | short leg on the anchor | 0.4 | 0.50 | 50.9% | $4 | -$28 / $38 | $33 | -$15 | $2 | -$9,710 | -$1,487 | 48.2% |
| 2 | 2 | centred on the anchor | 1.6 | 0.49 | 48.0% | -$19 | -$45 / $15 | $32 | -$45 | -$30 | -$39,531 | -$2,942 | 49.4% |
| 2 | 2 | long leg on the anchor | 3.4 | 0.49 | 48.6% | -$8 | -$28 / $20 | $16 | -$21 | -$27 | -$50,201 | -$4,732 | 53.2% |
| 2 | 3 | short leg on the anchor | 0.3 | 0.50 | 50.2% | -$5 | -$10 / $2 | $23 | -$22 | -$1 | -$4,401 | -$1,457 | 47.6% |
| 2 | 3 | centred on the anchor | 1.1 | 0.49 | 47.9% | -$20 | -$34 / -$1 | $32 | -$46 | -$22 | -$22,283 | -$2,942 | 50.1% |
| 2 | 3 | long leg on the anchor | 2.5 | 0.49 | 48.7% | -$8 | -$22 / $13 | $15 | -$20 | -$20 | -$36,055 | -$4,599 | 53.3% |
| 3 | 2 | short leg on the anchor | 0.3 | 0.50 | 46.4% | -$39 | -$81 / $8 | -$66 | -$24 | -$13 | -$14,439 | -$1,099 | 47.8% |
| 3 | 2 | centred on the anchor | 1.2 | 0.49 | 48.1% | -$19 | -$51 / $23 | $9 | -$31 | -$23 | -$30,807 | -$2,451 | 48.6% |
| 3 | 2 | long leg on the anchor | 2.5 | 0.49 | 47.6% | -$16 | -$38 / $16 | $1 | -$24 | -$38 | -$48,225 | -$4,241 | 49.3% |
| 3 | 3 | short leg on the anchor | 0.2 | 0.50 | 44.3% | -$58 | -$112 / $4 | -$113 | -$30 | -$14 | -$14,136 | -$1,577 | 45.1% |
| 3 | 3 | centred on the anchor | 0.9 | 0.49 | 49.2% | -$9 | -$38 / $32 | $27 | -$24 | -$8 | -$22,080 | -$2,451 | 51.3% |
| 3 | 3 | long leg on the anchor | 1.9 | 0.49 | 47.7% | -$16 | -$36 / $13 | -$1 | -$23 | -$30 | -$42,821 | -$3,812 | 49.4% |
| 4 | 2 | short leg on the anchor | 0.3 | 0.49 | 46.7% | -$38 | -$50 / -$24 | -$18 | -$51 | -$13 | -$12,374 | -$1,484 | 49.8% |
| 4 | 2 | centred on the anchor | 1.0 | 0.49 | 48.6% | -$13 | -$36 / $17 | -$15 | -$12 | -$13 | -$22,873 | -$2,453 | 51.0% |
| 4 | 2 | long leg on the anchor | 2.1 | 0.49 | 48.1% | -$9 | -$27 / $17 | -$4 | -$11 | -$18 | -$35,359 | -$3,279 | 49.7% |
| 4 | 3 | short leg on the anchor | 0.2 | 0.50 | 48.5% | -$22 | -$48 / $10 | -$6 | -$32 | -$5 | -$9,363 | -$1,484 | 49.7% |
| 4 | 3 | centred on the anchor | 0.8 | 0.49 | 49.4% | -$6 | -$25 / $20 | -$10 | -$4 | -$4 | -$17,636 | -$2,139 | 51.1% |
| 4 | 3 | long leg on the anchor | 1.5 | 0.49 | 48.5% | -$6 | -$24 / $19 | -$1 | -$8 | -$9 | -$28,001 | -$2,803 | 50.8% |
| 5 | 2 | short leg on the anchor | 0.3 | 0.49 | 43.6% | -$62 | -$64 / -$61 | -$42 | -$76 | -$20 | -$19,190 | -$1,098 | 43.7% |
| 5 | 2 | centred on the anchor | 0.9 | 0.49 | 46.9% | -$29 | -$62 / $11 | -$14 | -$37 | -$26 | -$33,901 | -$1,938 | 46.8% |
| 5 | 2 | long leg on the anchor | 1.7 | 0.49 | 47.6% | -$9 | -$30 / $16 | $7 | -$17 | -$16 | -$34,883 | -$3,123 | 49.5% |
| 5 | 3 | short leg on the anchor | 0.2 | 0.50 | 45.6% | -$48 | -$46 / -$49 | -$31 | -$59 | -$10 | -$15,146 | -$1,098 | 45.1% |
| 5 | 3 | centred on the anchor | 0.6 | 0.49 | 49.1% | -$8 | -$39 / $29 | $8 | -$16 | -$5 | -$22,296 | -$1,572 | 49.7% |
| 5 | 3 | long leg on the anchor | 1.3 | 0.49 | 48.4% | -$4 | -$23 / $20 | $20 | -$15 | -$5 | -$29,543 | -$2,647 | 50.5% |

## 4. What follows in the next minutes: the table as seen at the time, and as it looks later

Rows repaint: a row carries the scores of the 5m and 15m candles that contain it, and those are still forming. "as seen" reads each row the way it stood at the minute we would have acted; "settled" reads it the way the table shows it afterwards. Same rule, same days. "+1 W before -1 W" = the price reaches one width in the bias direction before one width against.

| case | events | +1 W before -1 W (2023-24 / 2025-26) | 15 min later: in favour (mean move) | 30 min | 60 min | settles in favour |
|---|---|---|---|---|---|---|
| as seen: bull after green, wait 1, run 2+ | 4191 | 49.5% / 50.8% | 51.0% (+0.00 W) | 52.1% (+0.12 W) | 53.0% (+0.05 W) | 53.7% / 56.1% |
| as seen: bull after green, wait 2, run 2+ | 3177 | 50.8% / 50.9% | 51.6% (+0.06 W) | 52.6% (+0.18 W) | 52.3% (-0.07 W) | 53.9% / 55.8% |
| as seen: bull after green, wait 2, run 3+ | 2539 | 51.1% / 52.0% | 51.5% (+0.04 W) | 52.5% (+0.22 W) | 52.9% (-0.03 W) | 53.9% / 55.8% |
| as seen: bull after green, wait 3, run 3+ | 2241 | 50.7% / 50.8% | 51.2% (+0.06 W) | 53.7% (+0.27 W) | 52.9% (-0.09 W) | 54.6% / 55.5% |
| as seen: bull after green, wait 5, run 3+ | 1905 | 49.2% / 52.4% | 52.0% (+0.08 W) | 53.6% (+0.26 W) | 54.1% (+0.13 W) | 54.7% / 56.8% |
| as seen: bear after red, wait 1, run 2+ | 5132 | 48.2% / 50.3% | 46.6% (-0.12 W) | 46.0% (-0.17 W) | 46.0% (-0.28 W) | 43.3% / 47.9% |
| as seen: bear after red, wait 2, run 2+ | 3914 | 48.2% / 50.4% | 47.0% (-0.14 W) | 46.2% (-0.21 W) | 45.3% (-0.40 W) | 43.9% / 47.4% |
| as seen: bear after red, wait 2, run 3+ | 3137 | 49.0% / 50.9% | 47.5% (-0.10 W) | 46.3% (-0.19 W) | 45.1% (-0.33 W) | 44.6% / 47.1% |
| as seen: bear after red, wait 3, run 3+ | 2756 | 49.0% / 52.1% | 47.3% (-0.13 W) | 46.6% (-0.18 W) | 46.5% (-0.28 W) | 44.7% / 48.1% |
| as seen: bear after red, wait 5, run 3+ | 2265 | 48.9% / 49.8% | 46.9% (-0.03 W) | 47.7% (-0.10 W) | 46.4% (-0.31 W) | 44.1% / 46.1% |
| settled: bull after green, wait 1, run 2+ | 3566 | 50.7% / 52.0% | 53.7% (+0.40 W) | 54.3% (+0.60 W) | 53.3% (+0.34 W) | 53.8% / 56.2% |
| settled: bull after green, wait 2, run 2+ | 2801 | 55.1% / 55.2% | 56.1% (+0.72 W) | 55.9% (+0.91 W) | 55.4% (+0.66 W) | 54.9% / 56.5% |
| settled: bull after green, wait 2, run 3+ | 2233 | 56.3% / 57.2% | 57.0% (+0.85 W) | 56.9% (+1.10 W) | 56.4% (+0.92 W) | 56.0% / 57.0% |
| settled: bull after green, wait 3, run 3+ | 2018 | 56.3% / 56.9% | 56.4% (+0.83 W) | 57.1% (+1.03 W) | 56.6% (+0.82 W) | 56.6% / 56.5% |
| settled: bull after green, wait 5, run 3+ | 1772 | 52.2% / 53.6% | 55.8% (+0.64 W) | 56.0% (+0.76 W) | 55.9% (+0.54 W) | 55.6% / 56.9% |
| settled: bear after red, wait 1, run 2+ | 4447 | 51.3% / 51.7% | 49.4% (+0.22 W) | 48.8% (+0.17 W) | 47.9% (+0.05 W) | 44.3% / 47.8% |
| settled: bear after red, wait 2, run 2+ | 3495 | 53.2% / 55.6% | 51.2% (+0.34 W) | 49.5% (+0.32 W) | 47.9% (+0.14 W) | 45.2% / 48.3% |
| settled: bear after red, wait 2, run 3+ | 2765 | 54.2% / 56.3% | 52.2% (+0.41 W) | 50.2% (+0.34 W) | 48.6% (+0.24 W) | 45.8% / 48.4% |
| settled: bear after red, wait 3, run 3+ | 2471 | 54.6% / 57.4% | 52.5% (+0.42 W) | 49.9% (+0.44 W) | 49.6% (+0.36 W) | 45.7% / 49.3% |
| settled: bear after red, wait 5, run 3+ | 2143 | 50.0% / 52.3% | 50.0% (+0.28 W) | 50.6% (+0.34 W) | 49.1% (+0.17 W) | 45.3% / 48.4% |
| ANY minute, bull (baseline) | 42687 | 50.4% / 49.8% | 52.0% (+0.03 W) | 52.3% (+0.06 W) | 53.2% (+0.12 W) | 54.8% / 53.0% |
| ANY minute, bear (baseline) | 42687 | 49.6% / 50.2% | 47.6% (-0.03 W) | 47.4% (-0.06 W) | 46.6% (-0.12 W) | 45.1% / 47.0% |

### Where the settled view gets its edge

The settled-view events, split by when the decision falls. On the last minute of a 15-minute candle every row was already final, so nothing in the table came from the future.

| settled view, wait 2, run 3+ | events | +1 W before -1 W (2023-24 / 2025-26) | 15 min later: in favour (mean move) | 30 min | 60 min | settles in favour |
|---|---|---|---|---|---|---|
| bull after green: decided on the last minute of a 15m candle | 80 | 29.3% / 51.9% | 46.3% (-0.19 W) | 51.2% (+0.62 W) | 44.7% (-0.82 W) | 52.3% / 38.9% |
| bull after green: decided in minutes 1-9 of a 15m candle | 1521 | 57.1% / 57.3% | 57.9% (+0.96 W) | 58.1% (+1.17 W) | 57.8% (+1.00 W) | 55.7% / 58.2% |
| bull after green: decided in minutes 10-14 | 632 | 57.5% / 57.7% | 56.2% (+0.72 W) | 54.7% (+1.00 W) | 54.6% (+0.96 W) | 57.0% / 56.5% |
| bear after red: decided on the last minute of a 15m candle | 108 | 41.3% / 57.9% | 41.7% (-0.68 W) | 43.5% (-1.45 W) | 48.0% (-2.43 W) | 34.8% / 45.2% |
| bear after red: decided in minutes 1-9 of a 15m candle | 1790 | 56.0% / 58.5% | 52.9% (+0.56 W) | 51.1% (+0.56 W) | 48.8% (+0.44 W) | 45.9% / 49.0% |
| bear after red: decided in minutes 10-14 | 867 | 52.1% / 51.7% | 52.0% (+0.24 W) | 49.4% (+0.12 W) | 48.2% (+0.14 W) | 46.9% / 47.6% |

## 5. Every minute of the as-seen table: what BB Σ and Trend Σ say about what comes next

Baseline, any minute: mean move to the close +0.62 / -0.17 W, settles above the price 55.0% / 53.0%. A real signal would show the same sign in both periods.

### BB Σ

| as seen at the minute | share of minutes | next 30 min, mean move in W (2023-24 / 2025-26) | next 60 min | to the close | settles above the price |
|---|---|---|---|---|---|
| under -4 | 0.5% | -0.32 / +1.42 | -0.94 / +2.03 | -0.38 / -0.89 | 51.2% / 52.5% |
| -4 .. -3 | 2.3% | -0.28 / +0.40 | -0.19 / +0.38 | +0.95 / -1.87 | 55.1% / 50.2% |
| -3 .. -2 (red) | 11.7% | +0.21 / +0.08 | +0.55 / -0.03 | +1.11 / -1.08 | 56.4% / 51.7% |
| -2 .. -1 | 19.4% | +0.17 / +0.07 | +0.53 / +0.14 | +0.80 / -0.14 | 55.8% / 52.1% |
| -1 .. -0.5 | 10.2% | +0.13 / -0.23 | +0.29 / -0.37 | +0.46 / -0.26 | 55.1% / 51.0% |
| within 0.5 (blue) | 20.3% | +0.08 / -0.30 | +0.16 / -0.24 | +0.61 / -0.10 | 54.9% / 52.6% |
| 0.5 .. 1 | 9.0% | +0.02 / -0.09 | +0.01 / +0.04 | +0.39 / +0.32 | 54.8% / 54.1% |
| 1 .. 2 | 15.0% | +0.10 / +0.05 | +0.13 / -0.12 | +0.64 / +0.21 | 54.5% / 54.5% |
| 2 .. 3 (green) | 9.0% | +0.09 / +0.12 | +0.04 / +0.10 | +0.24 / -0.03 | 53.0% / 55.2% |
| 3 .. 4 | 2.2% | +0.07 / +0.57 | -0.27 / +0.17 | -0.33 / +0.59 | 52.9% / 57.0% |
| over 4 | 0.5% | -0.81 / +1.08 | -1.50 / +0.28 | -0.76 / -0.11 | 54.1% / 57.4% |

### Trend Σ

| as seen at the minute | share of minutes | next 30 min, mean move in W (2023-24 / 2025-26) | next 60 min | to the close | settles above the price |
|---|---|---|---|---|---|
| under -40 | 5.2% | +0.01 / -0.03 | -0.39 / -0.67 | -0.52 / -2.17 | 48.9% / 51.2% |
| -40 .. -20 | 13.7% | +0.03 / +0.04 | +0.20 / -0.00 | +0.38 / +0.23 | 53.5% / 53.7% |
| -20 .. -8 | 13.5% | +0.16 / -0.07 | +0.23 / +0.04 | +0.84 / +0.82 | 55.6% / 54.7% |
| -8 .. 0 | 10.5% | +0.01 / -0.05 | +0.01 / -0.08 | +0.59 / +0.38 | 55.3% / 54.3% |
| 0 .. 8 | 11.2% | +0.00 / +0.01 | +0.10 / +0.16 | +0.64 / +0.49 | 55.0% / 52.6% |
| 8 .. 20 | 16.2% | +0.11 / -0.06 | +0.22 / +0.05 | +0.47 / -0.10 | 54.9% / 52.5% |
| 20 .. 40 | 20.0% | +0.17 / -0.02 | +0.44 / -0.16 | +0.87 / -1.15 | 56.2% / 51.7% |
| over 40 | 9.6% | +0.22 / +0.07 | +0.57 / +0.05 | +0.96 / -0.68 | 56.1% / 52.6% |

## 6. When a blue run stops (2 rows after a blue run of 2 or more)

All columns are measured UPWARD: "+1 W before -1 W" is the price rising a width before falling one. A clue is useful only if it tilts these the same way in both periods. Any-minute baseline is in section 4.

### As seen at the time

| clue when the blue run stops | events | up 1 W before down 1 W (2023-24 / 2025-26) | next 30 min, mean move W | to the close, mean move W | settles above |
|---|---|---|---|---|---|
| all blue stops | 9579 | 49.7% / 48.6% | +0.03 / -0.22 | +0.35 / +0.21 | 54.9% / 52.5% |
| left blue DOWNWARD (BB Σ > 0.5, price under the middle bands) | 4562 | 50.7% / 48.4% | +0.04 / -0.11 | +0.28 / +0.31 | 54.3% / 54.4% |
| left blue UPWARD (BB Σ < -0.5) | 5017 | 48.9% / 48.9% | +0.02 / -0.33 | +0.41 / +0.11 | 55.4% / 50.8% |
| price above the last blue close by 0.25 W or more | 4930 | 48.8% / 49.0% | +0.02 / -0.28 | +0.44 / +0.15 | 55.6% / 51.1% |
| price within 0.25 W of the last blue close | 153 | 47.1% / 48.8% | -0.40 / -0.51 | +0.16 / -0.47 | 51.4% / 47.0% |
| price below the last blue close by 0.25 W or more | 4496 | 50.8% / 48.3% | +0.05 / -0.15 | +0.25 / +0.30 | 54.3% / 54.4% |
| Trend Σ >= 20 | 1565 | 49.2% / 49.5% | -0.02 / -0.65 | +0.29 / -0.17 | 55.0% / 51.1% |
| Trend Σ between -20 and 20 | 6902 | 49.4% / 48.6% | +0.02 / -0.12 | +0.36 / +0.57 | 55.0% / 52.9% |
| Trend Σ <= -20 | 1112 | 53.2% / 47.8% | +0.23 / -0.30 | +0.35 / -1.36 | 54.2% / 52.1% |
| last colour run today was GREEN | 4472 | 48.5% / 50.3% | +0.10 / -0.10 | +0.13 / +0.51 | 54.1% / 54.3% |
| last colour run today was RED | 4816 | 50.9% / 47.1% | +0.03 / -0.22 | +0.46 / -0.65 | 55.6% / 51.6% |
| no green or red run yet today | 291 | 49.4% / 50.0% | -0.93 / -2.35 | +1.79 / +10.62 | 56.9% / 40.9% |
| last run GREEN and left blue UPWARD | 2081 | 47.1% / 52.5% | +0.02 / +0.02 | -0.05 / +0.37 | 54.9% / 51.2% |
| last run GREEN and left blue DOWNWARD | 2391 | 49.8% / 48.5% | +0.16 / -0.20 | +0.29 / +0.63 | 53.5% / 57.0% |
| last run RED and left blue DOWNWARD | 2021 | 52.2% / 48.5% | -0.05 / +0.08 | +0.15 / -0.57 | 55.5% / 52.3% |
| last run RED and left blue UPWARD | 2795 | 49.9% / 46.0% | +0.09 / -0.44 | +0.68 / -0.70 | 55.6% / 51.0% |

### Settled view (hindsight)

| clue when the blue run stops | events | up 1 W before down 1 W (2023-24 / 2025-26) | next 30 min, mean move W | to the close, mean move W | settles above |
|---|---|---|---|---|---|
| all blue stops | 8492 | 49.9% / 49.8% | +0.04 / -0.13 | +0.54 / +0.26 | 55.2% / 53.1% |
| left blue DOWNWARD (BB Σ > 0.5, price under the middle bands) | 4009 | 41.0% / 39.2% | -0.76 / -0.90 | -0.01 / -0.36 | 52.4% / 51.3% |
| left blue UPWARD (BB Σ < -0.5) | 4483 | 57.7% / 59.3% | +0.74 / +0.56 | +1.04 / +0.81 | 57.6% / 54.7% |
| price above the last blue close by 0.25 W or more | 4254 | 55.9% / 57.2% | +0.55 / +0.27 | +0.88 / +0.62 | 57.1% / 53.6% |
| price within 0.25 W of the last blue close | 417 | 47.8% / 53.8% | +0.15 / +0.08 | +0.57 / +0.15 | 57.7% / 59.0% |
| price below the last blue close by 0.25 W or more | 3821 | 43.3% / 41.1% | -0.55 / -0.60 | +0.16 / -0.13 | 52.7% / 51.9% |
| Trend Σ >= 20 | 1343 | 55.9% / 58.5% | +0.35 / +0.05 | +0.77 / -0.13 | 57.3% / 54.6% |
| Trend Σ between -20 and 20 | 6285 | 49.1% / 49.9% | +0.01 / -0.01 | +0.57 / +0.70 | 55.1% / 53.7% |
| Trend Σ <= -20 | 864 | 44.8% / 38.9% | -0.37 / -1.09 | -0.15 / -2.04 | 52.0% / 48.0% |
| last colour run today was GREEN | 3916 | 50.3% / 51.5% | +0.20 / +0.05 | +0.75 / +0.58 | 54.6% / 55.3% |
| last colour run today was RED | 4288 | 50.1% / 48.8% | -0.06 / -0.25 | +0.12 / -1.02 | 55.4% / 51.5% |
| no green or red run yet today | 288 | 42.5% / 43.0% | -0.77 / -1.01 | +3.60 / +18.47 | 59.2% / 48.5% |
| last run GREEN and left blue UPWARD | 1819 | 57.9% / 64.0% | +0.96 / +1.24 | +1.25 / +1.36 | 57.5% / 56.9% |
| last run GREEN and left blue DOWNWARD | 2097 | 43.5% / 40.9% | -0.49 / -0.92 | +0.29 / -0.06 | 51.9% / 54.0% |
| last run RED and left blue DOWNWARD | 1771 | 38.8% / 38.1% | -0.98 / -0.81 | -0.75 / -1.58 | 52.7% / 48.8% |
| last run RED and left blue UPWARD | 2517 | 57.8% / 56.2% | +0.59 / +0.15 | +0.74 / -0.63 | 57.4% / 53.3% |

## 7. Covering on the blue stop (as seen)

Entries: green / red run of 2+ stopped, 2 rows waited. The cover is the tent (the opposite spread on the open's short strike; nothing is closed), bought when the next blue run of 2+ has stopped for 2 rows. "lock" = width - open cost - cover cost.

| open | rule | trades / day | covered | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | $ / day | max drawdown | worst day |
|---|---|---|---|---|---|---|---|---|---|---|---|
| centred on the anchor | hold to the close | 8.6 | — | 55.0% | -$21 | -$35 / $1 | -$3 | -$35 | -$179 | -$196,702 | -$8,375 |
| centred on the anchor | tent on the next blue stop, always | 8.6 | 90.1% covered, median 25 min later, median lock -0.00 W | 52.2% | -$5 | -$11 / $6 | -$4 | -$5 | -$40 | -$56,725 | -$5,517 |
| centred on the anchor | tent on the next blue stop, only if it locks 0 or more | 8.6 | 43.7% covered | 69.2% | -$2 | -$14 / $16 | $13 | -$14 | -$20 | -$69,489 | -$7,244 |
| at the money | hold to the close | 8.6 | — | 49.4% | -$4 | -$15 / $15 | $21 | -$24 | -$30 | -$77,857 | -$7,350 |
| at the money | tent on the next blue stop, always | 8.6 | 90.1% covered, median 25 min later, median lock -0.01 W | 50.1% | $1 | -$6 / $11 | $6 | -$3 | $7 | -$42,928 | -$4,796 |
| at the money | tent on the next blue stop, only if it locks 0 or more | 8.6 | 42.5% covered | 65.3% | $10 | -$1 / $26 | $31 | -$8 | $83 | -$33,674 | -$6,136 |

### Opening again in the direction of the last bias at each blue stop (at the money, held to the close)

k = which blue stop this is since the last green / red run stopped. k = 1 is "add at the first blue stop instead of covering"; k = 2 and later is "re-open (or stack) at the next ones".

| blue stop since the bias | trades / day | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | max drawdown |
|---|---|---|---|---|---|---|---|
| 1st | 4.1 | 50.0% | $0 | -$11 / $18 | $21 | -$18 | -$30,730 |
| 2nd | 2.6 | 49.6% | -$5 | -$14 / $8 | $25 | -$33 | -$31,849 |
| 3rd or later | 4.7 | 50.3% | $1 | -$7 / $13 | $9 | -$6 | -$53,810 |
| all | 11.3 | 50.0% | -$1 | -$10 / $14 | $17 | -$16 | -$105,574 |

