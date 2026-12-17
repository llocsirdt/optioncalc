# Aggregated-analysis rows: opening after the colour runs stop (20-wide, as seen at the time)

Generated 2026-12-17. 821 days (2022-12-28 .. 2026-11-25), /NQ regular-session 1m rows, NDX strikes and settle. Pairs "a / b" are 2023-24 / 2025-26. $ per one spread (1 W = $2,000).

## 1. Does the bias hold? (no option prices)

Green run stopped -> bull, red -> bear. "beyond the anchor" = the day settles on the bias side of the last coloured row's close; "beyond the entry" = on the bias side of the price when we act. "moved" = how far the price has already run from the anchor toward the bias when we act, in widths.

| wait (rows) | min run | events / day | bull: settle beyond the anchor | bull: beyond the entry | bear: beyond the anchor | bear: beyond the entry | moved at entry (median W) |
|---|---|---|---|---|---|---|---|
| 1 | 1 | 17.1 | 58.4% / 59.3% | 54.2% / 55.4% | 46.6% / 51.7% | 42.8% / 48.0% | 0.41 |
| 1 | 2 | 11.4 | 58.2% / 61.0% | 53.7% / 56.1% | 47.8% / 51.9% | 43.3% / 47.9% | 0.49 |
| 1 | 3 | 9.0 | 57.9% / 61.6% | 53.2% / 56.1% | 48.7% / 51.3% | 43.9% / 47.4% | 0.51 |
| 1 | 5 | 6.6 | 57.7% / 62.3% | 53.2% / 56.4% | 48.5% / 50.9% | 43.5% / 46.8% | 0.54 |
| 2 | 1 | 13.0 | 59.7% / 60.9% | 54.2% / 55.9% | 48.1% / 52.8% | 43.4% / 47.8% | 0.58 |
| 2 | 2 | 8.6 | 59.7% / 61.9% | 53.9% / 55.8% | 49.3% / 53.3% | 43.9% / 47.4% | 0.67 |
| 2 | 3 | 6.9 | 59.7% / 62.6% | 53.9% / 55.8% | 50.2% / 52.8% | 44.6% / 47.1% | 0.71 |
| 2 | 5 | 5.1 | 59.3% / 64.2% | 54.1% / 56.2% | 49.8% / 51.6% | 44.3% / 45.5% | 0.74 |
| 3 | 1 | 11.1 | 60.8% / 61.4% | 54.6% / 55.3% | 48.7% / 53.6% | 43.1% / 48.1% | 0.69 |
| 3 | 2 | 7.5 | 60.5% / 62.1% | 53.8% / 55.4% | 50.5% / 54.2% | 44.3% / 48.0% | 0.78 |
| 3 | 3 | 6.1 | 60.9% / 62.8% | 54.6% / 55.5% | 50.8% / 53.9% | 44.7% / 48.1% | 0.82 |
| 3 | 5 | 4.5 | 60.3% / 64.8% | 54.8% / 56.3% | 50.2% / 53.0% | 44.5% / 46.8% | 0.87 |
| 4 | 1 | 9.9 | 61.5% / 61.6% | 54.3% / 54.4% | 50.1% / 54.7% | 44.1% / 47.9% | 0.77 |
| 4 | 2 | 6.9 | 61.3% / 62.6% | 53.9% / 55.4% | 51.1% / 55.4% | 44.6% / 47.9% | 0.87 |
| 4 | 3 | 5.5 | 61.6% / 64.2% | 54.6% / 56.3% | 51.7% / 54.8% | 45.1% / 47.8% | 0.91 |
| 4 | 5 | 4.1 | 61.7% / 65.5% | 55.4% / 57.0% | 51.1% / 54.0% | 44.9% / 47.3% | 0.95 |
| 5 | 1 | 9.0 | 62.2% / 62.4% | 54.7% / 55.1% | 50.8% / 55.2% | 43.8% / 47.8% | 0.88 |
| 5 | 2 | 6.3 | 61.6% / 63.0% | 53.6% / 55.8% | 51.4% / 55.3% | 43.9% / 47.3% | 0.96 |
| 5 | 3 | 5.1 | 62.7% / 64.5% | 54.7% / 56.8% | 52.0% / 54.5% | 44.1% / 46.1% | 1.02 |
| 5 | 5 | 3.8 | 62.0% / 65.2% | 54.8% / 57.1% | 51.7% / 53.1% | 44.0% / 44.9% | 1.06 |

## 2. The spreads, taken at whatever they cost

Every event is traded (no cap on the count or the price). "at the money" is the control: the same moments, a spread centred on the CURRENT price instead of the anchor.

| wait | min run | placement | trades / day | price paid (median, x W) | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | $ / day | max drawdown | worst day | traded days up |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 2 | short leg on the anchor | 11.4 | 0.59 | 56.7% | -$51 | -$92 / $15 | -$25 | -$72 | -$580 | -$620,416 | -$24,168 | 54.2% |
| 1 | 2 | centred on the anchor | 11.4 | 0.54 | 53.5% | -$32 | -$64 / $20 | $5 | -$62 | -$363 | -$444,600 | -$22,690 | 54.0% |
| 1 | 2 | long leg on the anchor | 11.4 | 0.50 | 49.8% | -$15 | -$41 / $26 | $30 | -$52 | -$171 | -$285,436 | -$21,123 | 53.0% |
| 1 | 2 | at the money (control) | 11.4 | 0.48 | 49.4% | -$6 | -$36 / $41 | $41 | -$45 | -$73 | -$224,008 | -$21,000 | 52.9% |
| 1 | 3 | short leg on the anchor | 9.0 | 0.59 | 56.9% | -$50 | -$90 / $13 | -$27 | -$69 | -$452 | -$490,464 | -$19,832 | 55.7% |
| 1 | 3 | centred on the anchor | 9.0 | 0.55 | 53.7% | -$33 | -$63 / $15 | -$0 | -$59 | -$294 | -$353,032 | -$18,264 | 54.9% |
| 1 | 3 | long leg on the anchor | 9.0 | 0.50 | 50.0% | -$16 | -$39 / $20 | $24 | -$49 | -$145 | -$226,067 | -$16,870 | 54.9% |
| 1 | 3 | at the money (control) | 9.0 | 0.48 | 49.4% | -$7 | -$33 / $35 | $36 | -$42 | -$63 | -$174,504 | -$16,800 | 54.1% |
| 2 | 2 | short leg on the anchor | 8.6 | 0.61 | 58.0% | -$62 | -$98 / -$6 | -$37 | -$83 | -$538 | -$525,251 | -$17,411 | 54.2% |
| 2 | 2 | centred on the anchor | 8.6 | 0.56 | 54.6% | -$44 | -$71 / $0 | -$10 | -$71 | -$377 | -$401,511 | -$16,254 | 53.2% |
| 2 | 2 | long leg on the anchor | 8.6 | 0.51 | 50.9% | -$29 | -$49 / $3 | $13 | -$63 | -$250 | -$286,843 | -$15,033 | 52.4% |
| 2 | 2 | at the money (control) | 8.6 | 0.48 | 49.5% | -$7 | -$31 / $30 | $41 | -$46 | -$63 | -$156,760 | -$14,700 | 51.8% |
| 2 | 3 | short leg on the anchor | 6.9 | 0.61 | 58.2% | -$63 | -$96 / -$9 | -$38 | -$83 | -$434 | -$425,257 | -$15,045 | 55.2% |
| 2 | 3 | centred on the anchor | 6.9 | 0.56 | 54.9% | -$44 | -$70 / -$4 | -$13 | -$70 | -$307 | -$324,357 | -$14,071 | 54.1% |
| 2 | 3 | long leg on the anchor | 6.9 | 0.52 | 51.3% | -$29 | -$47 / -$1 | $8 | -$60 | -$202 | -$228,728 | -$13,054 | 53.5% |
| 2 | 3 | at the money (control) | 6.9 | 0.48 | 49.6% | -$5 | -$25 / $27 | $40 | -$41 | -$35 | -$113,151 | -$12,600 | 52.4% |
| 3 | 2 | short leg on the anchor | 7.5 | 0.62 | 58.7% | -$68 | -$100 / -$19 | -$55 | -$79 | -$513 | -$480,141 | -$15,440 | 52.6% |
| 3 | 2 | centred on the anchor | 7.5 | 0.57 | 55.4% | -$50 | -$74 / -$13 | -$28 | -$69 | -$379 | -$374,655 | -$14,463 | 52.5% |
| 3 | 2 | long leg on the anchor | 7.5 | 0.52 | 51.8% | -$35 | -$52 / -$10 | -$4 | -$61 | -$267 | -$273,298 | -$13,444 | 51.4% |
| 3 | 2 | at the money (control) | 7.5 | 0.48 | 49.7% | -$2 | -$23 / $30 | $37 | -$34 | -$16 | -$107,907 | -$12,600 | 52.5% |
| 3 | 3 | short leg on the anchor | 6.1 | 0.62 | 58.9% | -$69 | -$101 / -$20 | -$52 | -$83 | -$422 | -$403,739 | -$14,184 | 54.7% |
| 3 | 3 | centred on the anchor | 6.1 | 0.57 | 55.6% | -$51 | -$75 / -$13 | -$25 | -$71 | -$308 | -$313,753 | -$13,308 | 53.5% |
| 3 | 3 | long leg on the anchor | 6.1 | 0.53 | 52.2% | -$34 | -$50 / -$10 | -$2 | -$60 | -$209 | -$223,755 | -$12,398 | 53.3% |
| 3 | 3 | at the money (control) | 6.1 | 0.48 | 50.0% | $4 | -$15 / $33 | $47 | -$31 | $23 | -$77,691 | -$11,550 | 53.0% |
| 4 | 2 | short leg on the anchor | 6.9 | 0.63 | 59.4% | -$70 | -$102 / -$20 | -$59 | -$79 | -$481 | -$443,023 | -$15,032 | 53.7% |
| 4 | 2 | centred on the anchor | 6.9 | 0.58 | 56.1% | -$52 | -$78 / -$11 | -$32 | -$67 | -$354 | -$350,430 | -$13,954 | 52.5% |
| 4 | 2 | long leg on the anchor | 6.9 | 0.53 | 52.4% | -$38 | -$56 / -$10 | -$12 | -$59 | -$261 | -$263,636 | -$12,806 | 51.4% |
| 4 | 2 | at the money (control) | 6.9 | 0.48 | 49.8% | -$1 | -$21 / $30 | $35 | -$31 | -$8 | -$105,496 | -$11,550 | 52.3% |
| 4 | 3 | short leg on the anchor | 5.5 | 0.63 | 59.8% | -$66 | -$100 / -$13 | -$49 | -$80 | -$367 | -$352,271 | -$13,347 | 55.3% |
| 4 | 3 | centred on the anchor | 5.5 | 0.58 | 56.6% | -$49 | -$75 / -$7 | -$24 | -$69 | -$269 | -$276,833 | -$12,399 | 54.1% |
| 4 | 3 | long leg on the anchor | 5.5 | 0.54 | 53.0% | -$34 | -$52 / -$6 | -$4 | -$60 | -$190 | -$201,274 | -$11,579 | 52.6% |
| 4 | 3 | at the money (control) | 5.5 | 0.48 | 50.3% | $8 | -$12 / $38 | $52 | -$29 | $43 | -$69,294 | -$10,500 | 52.5% |
| 5 | 2 | short leg on the anchor | 6.3 | 0.63 | 59.5% | -$82 | -$116 / -$29 | -$70 | -$91 | -$516 | -$457,456 | -$15,208 | 53.1% |
| 5 | 2 | centred on the anchor | 6.3 | 0.58 | 56.2% | -$64 | -$93 / -$21 | -$44 | -$81 | -$407 | -$379,678 | -$14,157 | 52.0% |
| 5 | 2 | long leg on the anchor | 6.3 | 0.54 | 52.4% | -$53 | -$73 / -$23 | -$26 | -$75 | -$336 | -$306,846 | -$13,003 | 50.8% |
| 5 | 2 | at the money (control) | 6.3 | 0.48 | 49.5% | -$8 | -$32 / $28 | $32 | -$41 | -$53 | -$123,958 | -$11,550 | 50.9% |
| 5 | 3 | short leg on the anchor | 5.1 | 0.64 | 60.0% | -$77 | -$108 / -$29 | -$52 | -$99 | -$392 | -$358,340 | -$13,635 | 54.7% |
| 5 | 3 | centred on the anchor | 5.1 | 0.59 | 56.8% | -$60 | -$85 / -$21 | -$27 | -$88 | -$306 | -$294,776 | -$12,730 | 53.5% |
| 5 | 3 | long leg on the anchor | 5.1 | 0.54 | 53.1% | -$48 | -$65 / -$22 | -$10 | -$80 | -$244 | -$231,301 | -$11,761 | 52.5% |
| 5 | 3 | at the money (control) | 5.1 | 0.48 | 49.9% | -$1 | -$20 / $29 | $56 | -$48 | -$3 | -$81,919 | -$9,450 | 52.1% |

## 3. With the price rule: bull only at 0.55 W or less, bear only at 0.50 W or less

An event whose spread costs more than that when we act is skipped (no resting order).

| wait | min run | placement | trades / day | price paid (median, x W) | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | $ / day | max drawdown | worst day | traded days up |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 2 | short leg on the anchor | 0.1 | 0.50 | 51.0% | $26 | $78 / -$18 | $4 | $41 | $3 | -$9,464 | -$1,969 | 50.6% |
| 1 | 2 | centred on the anchor | 3.1 | 0.49 | 49.9% | -$6 | -$87 / $99 | $75 | -$50 | -$19 | -$126,172 | -$11,695 | 53.0% |
| 1 | 2 | long leg on the anchor | 8.2 | 0.48 | 48.0% | -$1 | -$32 / $47 | $59 | -$42 | -$12 | -$151,702 | -$17,508 | 52.6% |
| 1 | 3 | short leg on the anchor | 0.1 | 0.50 | 53.9% | $82 | $129 / $38 | $78 | $85 | $8 | -$7,737 | -$1,969 | 52.1% |
| 1 | 3 | centred on the anchor | 2.3 | 0.49 | 50.3% | $1 | -$63 / $83 | $93 | -$49 | $2 | -$80,649 | -$11,695 | 52.3% |
| 1 | 3 | long leg on the anchor | 6.3 | 0.48 | 48.1% | -$1 | -$28 / $41 | $57 | -$39 | -$7 | -$116,270 | -$14,580 | 56.4% |
| 2 | 2 | short leg on the anchor | 0.1 | 0.50 | 55.1% | $94 | $132 / $52 | $143 | $61 | $11 | -$6,669 | -$1,925 | 51.1% |
| 2 | 2 | centred on the anchor | 1.6 | 0.49 | 48.0% | -$36 | -$89 / $32 | $64 | -$87 | -$56 | -$76,856 | -$5,883 | 49.6% |
| 2 | 2 | long leg on the anchor | 5.0 | 0.48 | 47.7% | -$7 | -$32 / $30 | $50 | -$42 | -$37 | -$97,406 | -$12,905 | 53.9% |
| 2 | 3 | short leg on the anchor | 0.1 | 0.50 | 60.6% | $193 | $212 / $166 | $208 | $182 | $16 | -$4,481 | -$1,095 | 58.1% |
| 2 | 3 | centred on the anchor | 1.1 | 0.49 | 47.9% | -$39 | -$69 / $2 | $66 | -$90 | -$43 | -$43,790 | -$5,883 | 49.9% |
| 2 | 3 | long leg on the anchor | 3.8 | 0.48 | 47.9% | -$7 | -$27 / $25 | $50 | -$40 | -$27 | -$85,752 | -$12,605 | 54.5% |
| 3 | 2 | short leg on the anchor | 0.1 | 0.50 | 47.8% | -$67 | -$132 / -$8 | -$48 | -$80 | -$7 | -$10,476 | -$2,162 | 46.4% |
| 3 | 2 | centred on the anchor | 1.2 | 0.49 | 48.2% | -$34 | -$101 / $53 | $16 | -$56 | -$41 | -$61,175 | -$4,903 | 49.2% |
| 3 | 2 | long leg on the anchor | 3.7 | 0.48 | 47.4% | -$14 | -$39 / $23 | $28 | -$37 | -$51 | -$86,029 | -$9,891 | 51.2% |
| 3 | 3 | short leg on the anchor | 0.1 | 0.50 | 48.5% | -$53 | -$43 / -$62 | -$113 | -$14 | -$4 | -$7,098 | -$2,162 | 46.0% |
| 3 | 3 | centred on the anchor | 0.9 | 0.49 | 49.4% | -$14 | -$75 / $70 | $50 | -$41 | -$12 | -$44,183 | -$4,903 | 51.5% |
| 3 | 3 | long leg on the anchor | 2.9 | 0.48 | 47.6% | -$15 | -$39 / $21 | $31 | -$39 | -$42 | -$85,072 | -$8,187 | 51.6% |
| 4 | 2 | short leg on the anchor | 0.1 | 0.49 | 52.1% | $48 | -$61 / $110 | $50 | $47 | $6 | -$8,037 | -$2,073 | 51.2% |
| 4 | 2 | centred on the anchor | 1.0 | 0.49 | 48.6% | -$24 | -$67 / $32 | -$37 | -$17 | -$25 | -$45,465 | -$4,906 | 51.2% |
| 4 | 2 | long leg on the anchor | 3.1 | 0.48 | 46.8% | -$19 | -$52 / $27 | $21 | -$42 | -$60 | -$98,614 | -$8,243 | 51.9% |
| 4 | 3 | short leg on the anchor | 0.1 | 0.49 | 56.9% | $135 | $126 / $140 | $25 | $199 | $11 | -$3,957 | -$2,073 | 56.1% |
| 4 | 3 | centred on the anchor | 0.8 | 0.49 | 49.4% | -$11 | -$46 / $38 | -$26 | -$3 | -$8 | -$32,428 | -$4,279 | 50.8% |
| 4 | 3 | long leg on the anchor | 2.4 | 0.48 | 47.3% | -$14 | -$40 / $25 | $44 | -$44 | -$32 | -$69,755 | -$7,429 | 52.4% |
| 5 | 2 | short leg on the anchor | 0.1 | 0.49 | 42.4% | -$133 | -$336 / $51 | -$156 | -$121 | -$16 | -$21,666 | -$2,131 | 41.3% |
| 5 | 2 | centred on the anchor | 0.9 | 0.49 | 46.9% | -$60 | -$124 / $16 | -$44 | -$68 | -$54 | -$66,508 | -$3,877 | 46.8% |
| 5 | 2 | long leg on the anchor | 2.6 | 0.48 | 45.4% | -$41 | -$81 / $11 | $12 | -$71 | -$109 | -$123,377 | -$6,408 | 49.6% |
| 5 | 3 | short leg on the anchor | 0.1 | 0.49 | 38.7% | -$218 | -$438 / -$25 | -$289 | -$182 | -$16 | -$21,844 | -$2,131 | 39.0% |
| 5 | 3 | centred on the anchor | 0.6 | 0.49 | 49.1% | -$21 | -$81 / $53 | -$1 | -$30 | -$13 | -$44,775 | -$3,145 | 50.0% |
| 5 | 3 | long leg on the anchor | 2.0 | 0.48 | 46.2% | -$31 | -$70 / $20 | $45 | -$72 | -$62 | -$93,944 | -$5,789 | 51.9% |

## 4. What follows in the next minutes: the table as seen at the time, and as it looks later

Rows repaint: a row carries the scores of the 5m and 15m candles that contain it, and those are still forming. "as seen" reads each row the way it stood at the minute we would have acted; "settled" reads it the way the table shows it afterwards. Same rule, same days. "+1 W before -1 W" = the price reaches one width in the bias direction before one width against.

| case | events | +1 W before -1 W (2023-24 / 2025-26) | 15 min later: in favour (mean move) | 30 min | 60 min | settles in favour |
|---|---|---|---|---|---|---|
| as seen: bull after green, wait 1, run 2+ | 4191 | 50.5% / 51.0% | 51.0% (+0.00 W) | 52.1% (+0.06 W) | 53.0% (+0.02 W) | 53.7% / 56.1% |
| as seen: bull after green, wait 2, run 2+ | 3177 | 50.9% / 49.4% | 51.6% (+0.03 W) | 52.6% (+0.09 W) | 52.3% (-0.03 W) | 53.9% / 55.8% |
| as seen: bull after green, wait 2, run 3+ | 2539 | 50.8% / 50.6% | 51.5% (+0.02 W) | 52.5% (+0.11 W) | 52.9% (-0.02 W) | 53.9% / 55.8% |
| as seen: bull after green, wait 3, run 3+ | 2241 | 50.5% / 50.9% | 51.2% (+0.03 W) | 53.7% (+0.14 W) | 52.9% (-0.04 W) | 54.6% / 55.5% |
| as seen: bull after green, wait 5, run 3+ | 1905 | 49.0% / 50.6% | 52.0% (+0.04 W) | 53.6% (+0.13 W) | 54.1% (+0.06 W) | 54.7% / 56.8% |
| as seen: bear after red, wait 1, run 2+ | 5132 | 49.4% / 51.3% | 46.6% (-0.06 W) | 46.0% (-0.09 W) | 46.0% (-0.14 W) | 43.3% / 47.9% |
| as seen: bear after red, wait 2, run 2+ | 3914 | 49.5% / 50.6% | 47.0% (-0.07 W) | 46.2% (-0.11 W) | 45.3% (-0.20 W) | 43.9% / 47.4% |
| as seen: bear after red, wait 2, run 3+ | 3137 | 49.5% / 51.0% | 47.5% (-0.05 W) | 46.3% (-0.09 W) | 45.1% (-0.16 W) | 44.6% / 47.1% |
| as seen: bear after red, wait 3, run 3+ | 2756 | 48.2% / 52.6% | 47.3% (-0.06 W) | 46.6% (-0.09 W) | 46.5% (-0.14 W) | 44.7% / 48.1% |
| as seen: bear after red, wait 5, run 3+ | 2265 | 48.6% / 50.6% | 46.9% (-0.02 W) | 47.7% (-0.05 W) | 46.4% (-0.16 W) | 44.1% / 46.1% |
| settled: bull after green, wait 1, run 2+ | 3566 | 53.1% / 54.0% | 53.7% (+0.20 W) | 54.3% (+0.30 W) | 53.3% (+0.17 W) | 53.8% / 56.2% |
| settled: bull after green, wait 2, run 2+ | 2801 | 56.7% / 55.0% | 56.1% (+0.36 W) | 55.9% (+0.45 W) | 55.4% (+0.33 W) | 54.9% / 56.5% |
| settled: bull after green, wait 2, run 3+ | 2233 | 57.6% / 57.9% | 57.0% (+0.42 W) | 56.9% (+0.55 W) | 56.4% (+0.46 W) | 56.0% / 57.0% |
| settled: bull after green, wait 3, run 3+ | 2018 | 57.1% / 58.7% | 56.4% (+0.42 W) | 57.1% (+0.51 W) | 56.6% (+0.41 W) | 56.6% / 56.5% |
| settled: bull after green, wait 5, run 3+ | 1772 | 53.3% / 52.5% | 55.8% (+0.32 W) | 56.0% (+0.38 W) | 55.9% (+0.27 W) | 55.6% / 56.9% |
| settled: bear after red, wait 1, run 2+ | 4447 | 53.3% / 54.1% | 49.4% (+0.11 W) | 48.8% (+0.08 W) | 47.9% (+0.02 W) | 44.3% / 47.8% |
| settled: bear after red, wait 2, run 2+ | 3495 | 54.7% / 52.5% | 51.2% (+0.17 W) | 49.5% (+0.16 W) | 47.9% (+0.07 W) | 45.2% / 48.3% |
| settled: bear after red, wait 2, run 3+ | 2765 | 55.4% / 53.3% | 52.2% (+0.21 W) | 50.2% (+0.17 W) | 48.6% (+0.12 W) | 45.8% / 48.4% |
| settled: bear after red, wait 3, run 3+ | 2471 | 54.4% / 56.0% | 52.5% (+0.21 W) | 49.9% (+0.22 W) | 49.6% (+0.18 W) | 45.7% / 49.3% |
| settled: bear after red, wait 5, run 3+ | 2143 | 52.0% / 53.8% | 50.0% (+0.14 W) | 50.6% (+0.17 W) | 49.1% (+0.09 W) | 45.3% / 48.4% |
| ANY minute, bull (baseline) | 42687 | 51.2% / 49.3% | 52.0% (+0.02 W) | 52.3% (+0.03 W) | 53.2% (+0.06 W) | 54.8% / 53.0% |
| ANY minute, bear (baseline) | 42687 | 48.8% / 50.7% | 47.6% (-0.02 W) | 47.4% (-0.03 W) | 46.6% (-0.06 W) | 45.1% / 47.0% |

### Where the settled view gets its edge

The settled-view events, split by when the decision falls. On the last minute of a 15-minute candle every row was already final, so nothing in the table came from the future.

| settled view, wait 2, run 3+ | events | +1 W before -1 W (2023-24 / 2025-26) | 15 min later: in favour (mean move) | 30 min | 60 min | settles in favour |
|---|---|---|---|---|---|---|
| bull after green: decided on the last minute of a 15m candle | 80 | 34.9% / 57.1% | 46.3% (-0.10 W) | 51.2% (+0.31 W) | 44.7% (-0.41 W) | 52.3% / 38.9% |
| bull after green: decided in minutes 1-9 of a 15m candle | 1521 | 59.2% / 58.3% | 57.9% (+0.48 W) | 58.1% (+0.58 W) | 57.8% (+0.50 W) | 55.7% / 58.2% |
| bull after green: decided in minutes 10-14 | 632 | 56.4% / 57.0% | 56.2% (+0.36 W) | 54.7% (+0.50 W) | 54.6% (+0.48 W) | 57.0% / 56.5% |
| bear after red: decided on the last minute of a 15m candle | 108 | 43.9% / 46.3% | 41.7% (-0.34 W) | 43.5% (-0.73 W) | 48.0% (-1.21 W) | 34.8% / 45.2% |
| bear after red: decided in minutes 1-9 of a 15m candle | 1790 | 57.3% / 54.8% | 52.9% (+0.28 W) | 51.1% (+0.28 W) | 48.8% (+0.22 W) | 45.9% / 49.0% |
| bear after red: decided in minutes 10-14 | 867 | 52.9% / 51.0% | 52.0% (+0.12 W) | 49.4% (+0.06 W) | 48.2% (+0.07 W) | 46.9% / 47.6% |

## 5. Every minute of the as-seen table: what BB Σ and Trend Σ say about what comes next

Baseline, any minute: mean move to the close +0.31 / -0.08 W, settles above the price 55.0% / 53.0%. A real signal would show the same sign in both periods.

### BB Σ

| as seen at the minute | share of minutes | next 30 min, mean move in W (2023-24 / 2025-26) | next 60 min | to the close | settles above the price |
|---|---|---|---|---|---|
| under -4 | 0.5% | -0.16 / +0.71 | -0.47 / +1.02 | -0.19 / -0.45 | 51.2% / 52.5% |
| -4 .. -3 | 2.3% | -0.14 / +0.20 | -0.10 / +0.19 | +0.48 / -0.93 | 55.1% / 50.2% |
| -3 .. -2 (red) | 11.7% | +0.11 / +0.04 | +0.28 / -0.02 | +0.56 / -0.54 | 56.4% / 51.7% |
| -2 .. -1 | 19.4% | +0.08 / +0.03 | +0.27 / +0.07 | +0.40 / -0.07 | 55.8% / 52.1% |
| -1 .. -0.5 | 10.2% | +0.06 / -0.11 | +0.14 / -0.18 | +0.23 / -0.13 | 55.1% / 51.0% |
| within 0.5 (blue) | 20.3% | +0.04 / -0.15 | +0.08 / -0.12 | +0.31 / -0.05 | 54.9% / 52.6% |
| 0.5 .. 1 | 9.0% | +0.01 / -0.04 | +0.00 / +0.02 | +0.19 / +0.16 | 54.8% / 54.1% |
| 1 .. 2 | 15.0% | +0.05 / +0.02 | +0.07 / -0.06 | +0.32 / +0.11 | 54.5% / 54.5% |
| 2 .. 3 (green) | 9.0% | +0.04 / +0.06 | +0.02 / +0.05 | +0.12 / -0.02 | 53.0% / 55.2% |
| 3 .. 4 | 2.2% | +0.04 / +0.28 | -0.14 / +0.08 | -0.16 / +0.29 | 52.9% / 57.0% |
| over 4 | 0.5% | -0.40 / +0.54 | -0.75 / +0.14 | -0.38 / -0.06 | 54.1% / 57.4% |

### Trend Σ

| as seen at the minute | share of minutes | next 30 min, mean move in W (2023-24 / 2025-26) | next 60 min | to the close | settles above the price |
|---|---|---|---|---|---|
| under -40 | 5.2% | +0.00 / -0.01 | -0.19 / -0.33 | -0.26 / -1.09 | 48.9% / 51.2% |
| -40 .. -20 | 13.7% | +0.01 / +0.02 | +0.10 / -0.00 | +0.19 / +0.12 | 53.5% / 53.7% |
| -20 .. -8 | 13.5% | +0.08 / -0.04 | +0.11 / +0.02 | +0.42 / +0.41 | 55.6% / 54.7% |
| -8 .. 0 | 10.5% | +0.00 / -0.02 | +0.00 / -0.04 | +0.29 / +0.19 | 55.3% / 54.3% |
| 0 .. 8 | 11.2% | +0.00 / +0.01 | +0.05 / +0.08 | +0.32 / +0.24 | 55.0% / 52.6% |
| 8 .. 20 | 16.2% | +0.05 / -0.03 | +0.11 / +0.02 | +0.23 / -0.05 | 54.9% / 52.5% |
| 20 .. 40 | 20.0% | +0.08 / -0.01 | +0.22 / -0.08 | +0.44 / -0.58 | 56.2% / 51.7% |
| over 40 | 9.6% | +0.11 / +0.04 | +0.28 / +0.02 | +0.48 / -0.34 | 56.1% / 52.6% |

## 6. When a blue run stops (2 rows after a blue run of 2 or more)

All columns are measured UPWARD: "+1 W before -1 W" is the price rising a width before falling one. A clue is useful only if it tilts these the same way in both periods. Any-minute baseline is in section 4.

### As seen at the time

| clue when the blue run stops | events | up 1 W before down 1 W (2023-24 / 2025-26) | next 30 min, mean move W | to the close, mean move W | settles above |
|---|---|---|---|---|---|
| all blue stops | 9579 | 49.5% / 48.6% | +0.02 / -0.11 | +0.17 / +0.10 | 54.9% / 52.5% |
| left blue DOWNWARD (BB Σ > 0.5, price under the middle bands) | 4562 | 48.5% / 48.5% | +0.02 / -0.06 | +0.14 / +0.16 | 54.3% / 54.4% |
| left blue UPWARD (BB Σ < -0.5) | 5017 | 50.4% / 48.6% | +0.01 / -0.16 | +0.20 / +0.05 | 55.4% / 50.8% |
| price above the last blue close by 0.25 W or more | 4616 | 49.7% / 48.9% | -0.01 / -0.14 | +0.26 / +0.09 | 55.4% / 50.9% |
| price within 0.25 W of the last blue close | 681 | 51.9% / 47.6% | +0.06 / -0.14 | -0.51 / -0.11 | 53.8% / 53.7% |
| price below the last blue close by 0.25 W or more | 4282 | 49.0% / 48.4% | +0.03 / -0.08 | +0.17 / +0.15 | 54.5% / 54.0% |
| Trend Σ >= 20 | 1565 | 48.3% / 45.8% | -0.01 / -0.32 | +0.15 / -0.08 | 55.0% / 51.1% |
| Trend Σ between -20 and 20 | 6902 | 50.0% / 49.5% | +0.01 / -0.06 | +0.18 / +0.29 | 55.0% / 52.9% |
| Trend Σ <= -20 | 1112 | 48.2% / 46.5% | +0.12 / -0.15 | +0.17 / -0.68 | 54.2% / 52.1% |
| last colour run today was GREEN | 4472 | 48.0% / 49.9% | +0.05 / -0.05 | +0.06 / +0.25 | 54.1% / 54.3% |
| last colour run today was RED | 4816 | 50.8% / 47.2% | +0.02 / -0.11 | +0.23 / -0.32 | 55.6% / 51.6% |
| no green or red run yet today | 291 | 51.1% / 50.5% | -0.47 / -1.18 | +0.89 / +5.31 | 56.9% / 40.9% |
| last run GREEN and left blue UPWARD | 2081 | 47.9% / 50.3% | +0.01 / +0.01 | -0.03 / +0.18 | 54.9% / 51.2% |
| last run GREEN and left blue DOWNWARD | 2391 | 48.2% / 49.7% | +0.08 / -0.10 | +0.14 / +0.31 | 53.5% / 57.0% |
| last run RED and left blue DOWNWARD | 2021 | 49.1% / 47.6% | -0.03 / +0.04 | +0.08 / -0.29 | 55.5% / 52.3% |
| last run RED and left blue UPWARD | 2795 | 52.1% / 47.0% | +0.05 / -0.22 | +0.34 / -0.35 | 55.6% / 51.0% |

### Settled view (hindsight)

| clue when the blue run stops | events | up 1 W before down 1 W (2023-24 / 2025-26) | next 30 min, mean move W | to the close, mean move W | settles above |
|---|---|---|---|---|---|
| all blue stops | 8492 | 49.7% / 49.2% | +0.02 / -0.07 | +0.27 / +0.13 | 55.2% / 53.1% |
| left blue DOWNWARD (BB Σ > 0.5, price under the middle bands) | 4009 | 39.3% / 39.4% | -0.38 / -0.45 | -0.01 / -0.18 | 52.4% / 51.3% |
| left blue UPWARD (BB Σ < -0.5) | 4483 | 59.0% / 58.0% | +0.37 / +0.28 | +0.52 / +0.41 | 57.6% / 54.7% |
| price above the last blue close by 0.25 W or more | 3836 | 55.3% / 55.6% | +0.26 / +0.13 | +0.43 / +0.35 | 56.6% / 53.2% |
| price within 0.25 W of the last blue close | 1112 | 54.7% / 52.0% | +0.16 / +0.03 | +0.42 / +0.17 | 59.3% / 57.2% |
| price below the last blue close by 0.25 W or more | 3544 | 42.2% / 41.4% | -0.29 / -0.31 | +0.06 / -0.12 | 52.4% / 51.5% |
| Trend Σ >= 20 | 1343 | 55.5% / 52.5% | +0.18 / +0.03 | +0.39 / -0.06 | 57.3% / 54.6% |
| Trend Σ between -20 and 20 | 6285 | 49.8% / 50.1% | +0.01 / -0.01 | +0.29 / +0.35 | 55.1% / 53.7% |
| Trend Σ <= -20 | 864 | 38.1% / 39.8% | -0.18 / -0.55 | -0.08 / -1.02 | 52.0% / 48.0% |
| last colour run today was GREEN | 3916 | 49.9% / 51.0% | +0.10 / +0.03 | +0.37 / +0.29 | 54.6% / 55.3% |
| last colour run today was RED | 4288 | 50.2% / 48.1% | -0.03 / -0.12 | +0.06 / -0.51 | 55.4% / 51.5% |
| no green or red run yet today | 288 | 41.7% / 40.4% | -0.38 / -0.50 | +1.80 / +9.24 | 59.2% / 48.5% |
| last run GREEN and left blue UPWARD | 1819 | 59.3% / 62.9% | +0.48 / +0.62 | +0.63 / +0.68 | 57.5% / 56.9% |
| last run GREEN and left blue DOWNWARD | 2097 | 41.3% / 41.1% | -0.24 / -0.46 | +0.14 / -0.03 | 51.9% / 54.0% |
| last run RED and left blue DOWNWARD | 1771 | 37.8% / 38.4% | -0.49 / -0.40 | -0.38 / -0.79 | 52.7% / 48.8% |
| last run RED and left blue UPWARD | 2517 | 59.0% / 55.0% | +0.30 / +0.07 | +0.37 / -0.31 | 57.4% / 53.3% |

## 7. Covering on the blue stop (as seen)

Entries: green / red run of 2+ stopped, 2 rows waited. The cover is the tent (the opposite spread on the open's short strike; nothing is closed), bought when the next blue run of 2+ has stopped for 2 rows. "lock" = width - open cost - cover cost.

| open | rule | trades / day | covered | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | $ / day | max drawdown | worst day |
|---|---|---|---|---|---|---|---|---|---|---|---|
| centred on the anchor | hold to the close | 8.6 | — | 54.6% | -$44 | -$71 / $0 | -$10 | -$71 | -$377 | -$401,511 | -$16,254 |
| centred on the anchor | tent on the next blue stop, always | 8.6 | 90.1% covered, median 25 min later, median lock -0.05 W | 45.8% | -$22 | -$45 / $13 | -$25 | -$20 | -$192 | -$223,408 | -$11,325 |
| centred on the anchor | tent on the next blue stop, only if it locks 0 or more | 8.6 | 33.2% covered | 64.8% | -$15 | -$43 / $30 | $10 | -$35 | -$128 | -$227,241 | -$16,254 |
| at the money | hold to the close | 8.6 | — | 49.5% | -$7 | -$31 / $30 | $41 | -$46 | -$63 | -$156,760 | -$14,700 |
| at the money | tent on the next blue stop, always | 8.6 | 90.1% covered, median 25 min later, median lock -0.06 W | 44.0% | -$10 | -$33 / $28 | -$2 | -$16 | -$83 | -$148,904 | -$9,846 |
| at the money | tent on the next blue stop, only if it locks 0 or more | 8.6 | 31.8% covered | 60.5% | $12 | -$14 / $54 | $52 | -$20 | $107 | -$89,478 | -$14,700 |

### Opening again in the direction of the last bias at each blue stop (at the money, held to the close)

k = which blue stop this is since the last green / red run stopped. k = 1 is "add at the first blue stop instead of covering"; k = 2 and later is "re-open (or stack) at the next ones".

| blue stop since the bias | trades / day | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | max drawdown |
|---|---|---|---|---|---|---|---|
| 1st | 4.1 | 50.0% | -$1 | -$24 / $35 | $39 | -$37 | -$65,337 |
| 2nd | 2.6 | 49.6% | -$9 | -$27 / $18 | $49 | -$63 | -$65,000 |
| 3rd or later | 4.7 | 50.3% | $2 | -$14 / $26 | $17 | -$12 | -$109,409 |
| all | 11.3 | 50.0% | -$1 | -$21 / $27 | $32 | -$33 | -$214,321 |

