# Aggregated-analysis rows: opening after the colour runs stop (40-wide, as seen at the time)

Generated 2026-12-17. 821 days (2022-12-28 .. 2026-11-25), /NQ regular-session 1m rows, NDX strikes and settle. Pairs "a / b" are 2023-24 / 2025-26. $ per one spread (1 W = $4,000).

## 1. Does the bias hold? (no option prices)

Green run stopped -> bull, red -> bear. "beyond the anchor" = the day settles on the bias side of the last coloured row's close; "beyond the entry" = on the bias side of the price when we act. "moved" = how far the price has already run from the anchor toward the bias when we act, in widths.

| wait (rows) | min run | events / day | bull: settle beyond the anchor | bull: beyond the entry | bear: beyond the anchor | bear: beyond the entry | moved at entry (median W) |
|---|---|---|---|---|---|---|---|
| 1 | 1 | 17.1 | 58.4% / 59.3% | 54.2% / 55.4% | 46.6% / 51.7% | 42.8% / 48.0% | 0.20 |
| 1 | 2 | 11.4 | 58.2% / 61.0% | 53.7% / 56.1% | 47.8% / 51.9% | 43.3% / 47.9% | 0.24 |
| 1 | 3 | 9.0 | 57.9% / 61.6% | 53.2% / 56.1% | 48.7% / 51.3% | 43.9% / 47.4% | 0.26 |
| 1 | 5 | 6.6 | 57.7% / 62.3% | 53.2% / 56.4% | 48.5% / 50.9% | 43.5% / 46.8% | 0.27 |
| 2 | 1 | 13.0 | 59.7% / 60.9% | 54.2% / 55.9% | 48.1% / 52.8% | 43.4% / 47.8% | 0.29 |
| 2 | 2 | 8.6 | 59.7% / 61.9% | 53.9% / 55.8% | 49.3% / 53.3% | 43.9% / 47.4% | 0.34 |
| 2 | 3 | 6.9 | 59.7% / 62.6% | 53.9% / 55.8% | 50.2% / 52.8% | 44.6% / 47.1% | 0.36 |
| 2 | 5 | 5.1 | 59.3% / 64.2% | 54.1% / 56.2% | 49.8% / 51.6% | 44.3% / 45.5% | 0.37 |
| 3 | 1 | 11.1 | 60.8% / 61.4% | 54.6% / 55.3% | 48.7% / 53.6% | 43.1% / 48.1% | 0.34 |
| 3 | 2 | 7.5 | 60.5% / 62.1% | 53.8% / 55.4% | 50.5% / 54.2% | 44.3% / 48.0% | 0.39 |
| 3 | 3 | 6.1 | 60.9% / 62.8% | 54.6% / 55.5% | 50.8% / 53.9% | 44.7% / 48.1% | 0.41 |
| 3 | 5 | 4.5 | 60.3% / 64.8% | 54.8% / 56.3% | 50.2% / 53.0% | 44.5% / 46.8% | 0.43 |
| 4 | 1 | 9.9 | 61.5% / 61.6% | 54.3% / 54.4% | 50.1% / 54.7% | 44.1% / 47.9% | 0.39 |
| 4 | 2 | 6.9 | 61.3% / 62.6% | 53.9% / 55.4% | 51.1% / 55.4% | 44.6% / 47.9% | 0.43 |
| 4 | 3 | 5.5 | 61.6% / 64.2% | 54.6% / 56.3% | 51.7% / 54.8% | 45.1% / 47.8% | 0.46 |
| 4 | 5 | 4.1 | 61.7% / 65.5% | 55.4% / 57.0% | 51.1% / 54.0% | 44.9% / 47.3% | 0.48 |
| 5 | 1 | 9.0 | 62.2% / 62.4% | 54.7% / 55.1% | 50.8% / 55.2% | 43.8% / 47.8% | 0.44 |
| 5 | 2 | 6.3 | 61.6% / 63.0% | 53.6% / 55.8% | 51.4% / 55.3% | 43.9% / 47.3% | 0.48 |
| 5 | 3 | 5.1 | 62.7% / 64.5% | 54.7% / 56.8% | 52.0% / 54.5% | 44.1% / 46.1% | 0.51 |
| 5 | 5 | 3.8 | 62.0% / 65.2% | 54.8% / 57.1% | 51.7% / 53.1% | 44.0% / 44.9% | 0.53 |

## 2. The spreads, taken at whatever they cost

Every event is traded (no cap on the count or the price). "at the money" is the control: the same moments, a spread centred on the CURRENT price instead of the anchor.

| wait | min run | placement | trades / day | price paid (median, x W) | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | $ / day | max drawdown | worst day | traded days up |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 2 | short leg on the anchor | 11.4 | 0.64 | 58.9% | -$144 | -$239 / $8 | -$103 | -$178 | -$1,636 | -$1,585,752 | -$49,580 | 55.3% |
| 1 | 2 | centred on the anchor | 11.4 | 0.54 | 53.0% | -$68 | -$135 / $39 | -$1 | -$123 | -$771 | -$916,168 | -$45,380 | 54.1% |
| 1 | 2 | long leg on the anchor | 11.4 | 0.45 | 46.8% | $8 | -$28 / $65 | $113 | -$78 | $91 | -$273,898 | -$38,964 | 54.0% |
| 1 | 2 | at the money (control) | 11.4 | 0.48 | 49.5% | -$12 | -$72 / $85 | $74 | -$82 | -$136 | -$446,761 | -$42,000 | 53.5% |
| 1 | 3 | short leg on the anchor | 9.0 | 0.64 | 59.1% | -$141 | -$233 / $5 | -$101 | -$174 | -$1,269 | -$1,247,620 | -$44,212 | 55.8% |
| 1 | 3 | centred on the anchor | 9.0 | 0.55 | 53.1% | -$68 | -$131 / $32 | -$8 | -$116 | -$612 | -$725,098 | -$36,528 | 55.5% |
| 1 | 3 | long leg on the anchor | 9.0 | 0.45 | 47.0% | $4 | -$27 / $53 | $100 | -$74 | $37 | -$234,608 | -$30,823 | 55.4% |
| 1 | 3 | at the money (control) | 9.0 | 0.48 | 49.4% | -$11 | -$67 / $77 | $67 | -$75 | -$103 | -$347,842 | -$33,600 | 54.6% |
| 2 | 2 | short leg on the anchor | 8.6 | 0.65 | 60.0% | -$167 | -$249 / -$36 | -$122 | -$203 | -$1,439 | -$1,304,486 | -$38,111 | 55.2% |
| 2 | 2 | centred on the anchor | 8.6 | 0.56 | 54.0% | -$93 | -$148 / -$5 | -$30 | -$144 | -$803 | -$819,574 | -$32,497 | 53.0% |
| 2 | 2 | long leg on the anchor | 8.6 | 0.47 | 47.7% | -$25 | -$46 / $7 | $64 | -$98 | -$220 | -$308,779 | -$27,467 | 52.5% |
| 2 | 2 | at the money (control) | 8.6 | 0.48 | 49.5% | -$16 | -$62 / $58 | $71 | -$86 | -$136 | -$313,578 | -$29,400 | 51.9% |
| 2 | 3 | short leg on the anchor | 6.9 | 0.65 | 60.2% | -$168 | -$245 / -$45 | -$121 | -$206 | -$1,161 | -$1,051,070 | -$32,721 | 55.1% |
| 2 | 3 | centred on the anchor | 6.9 | 0.56 | 54.3% | -$94 | -$145 / -$12 | -$35 | -$141 | -$649 | -$661,096 | -$28,143 | 54.4% |
| 2 | 3 | long leg on the anchor | 6.9 | 0.47 | 48.0% | -$27 | -$42 / -$2 | $56 | -$94 | -$185 | -$247,894 | -$23,922 | 52.9% |
| 2 | 3 | at the money (control) | 6.9 | 0.48 | 49.6% | -$12 | -$53 / $55 | $71 | -$78 | -$80 | -$235,004 | -$25,200 | 53.0% |
| 3 | 2 | short leg on the anchor | 7.5 | 0.66 | 60.7% | -$179 | -$251 / -$66 | -$156 | -$197 | -$1,344 | -$1,180,908 | -$32,746 | 54.2% |
| 3 | 2 | centred on the anchor | 7.5 | 0.57 | 54.7% | -$106 | -$154 / -$31 | -$64 | -$140 | -$796 | -$762,803 | -$28,925 | 52.4% |
| 3 | 2 | long leg on the anchor | 7.5 | 0.48 | 48.4% | -$40 | -$59 / -$11 | $34 | -$100 | -$303 | -$343,193 | -$24,716 | 52.0% |
| 3 | 2 | at the money (control) | 7.5 | 0.48 | 49.8% | -$9 | -$51 / $57 | $61 | -$66 | -$66 | -$234,646 | -$25,200 | 52.6% |
| 3 | 3 | short leg on the anchor | 6.1 | 0.66 | 60.9% | -$180 | -$252 / -$67 | -$151 | -$203 | -$1,094 | -$981,442 | -$30,024 | 54.2% |
| 3 | 3 | centred on the anchor | 6.1 | 0.57 | 54.9% | -$106 | -$154 / -$31 | -$60 | -$143 | -$643 | -$635,927 | -$26,615 | 53.8% |
| 3 | 3 | long leg on the anchor | 6.1 | 0.48 | 48.9% | -$38 | -$55 / -$11 | $40 | -$101 | -$230 | -$284,464 | -$22,856 | 52.9% |
| 3 | 3 | at the money (control) | 6.1 | 0.48 | 50.1% | $2 | -$39 / $65 | $81 | -$63 | $11 | -$179,280 | -$23,100 | 53.1% |
| 4 | 2 | short leg on the anchor | 6.9 | 0.67 | 61.3% | -$179 | -$251 / -$68 | -$164 | -$192 | -$1,232 | -$1,072,320 | -$30,627 | 53.8% |
| 4 | 2 | centred on the anchor | 6.9 | 0.58 | 55.2% | -$110 | -$161 / -$32 | -$77 | -$138 | -$759 | -$717,724 | -$27,907 | 53.2% |
| 4 | 2 | long leg on the anchor | 6.9 | 0.49 | 49.0% | -$47 | -$68 / -$15 | $15 | -$99 | -$324 | -$347,033 | -$23,236 | 51.6% |
| 4 | 2 | at the money (control) | 6.9 | 0.48 | 49.8% | -$6 | -$47 / $57 | $59 | -$60 | -$43 | -$218,712 | -$23,100 | 52.7% |
| 4 | 3 | short leg on the anchor | 5.5 | 0.67 | 61.7% | -$170 | -$244 / -$52 | -$143 | -$192 | -$937 | -$847,119 | -$27,905 | 54.7% |
| 4 | 3 | centred on the anchor | 5.5 | 0.58 | 55.6% | -$103 | -$155 / -$21 | -$59 | -$140 | -$570 | -$562,725 | -$24,799 | 54.0% |
| 4 | 3 | long leg on the anchor | 5.5 | 0.49 | 49.7% | -$40 | -$61 / -$8 | $35 | -$102 | -$223 | -$258,426 | -$21,376 | 53.0% |
| 4 | 3 | at the money (control) | 5.5 | 0.48 | 50.3% | $9 | -$31 / $74 | $91 | -$58 | $52 | -$147,664 | -$21,000 | 53.6% |
| 5 | 2 | short leg on the anchor | 6.3 | 0.68 | 61.3% | -$199 | -$277 / -$78 | -$181 | -$213 | -$1,255 | -$1,075,871 | -$30,971 | 53.1% |
| 5 | 2 | centred on the anchor | 6.3 | 0.58 | 55.5% | -$138 | -$192 / -$54 | -$102 | -$167 | -$870 | -$777,199 | -$28,313 | 52.1% |
| 5 | 2 | long leg on the anchor | 6.3 | 0.50 | 49.0% | -$75 | -$99 / -$39 | -$12 | -$127 | -$474 | -$437,490 | -$23,772 | 51.4% |
| 5 | 2 | at the money (control) | 6.3 | 0.48 | 49.6% | -$20 | -$67 / $52 | $46 | -$75 | -$128 | -$256,204 | -$23,100 | 52.3% |
| 5 | 3 | short leg on the anchor | 5.1 | 0.68 | 61.8% | -$189 | -$260 / -$78 | -$146 | -$225 | -$959 | -$844,920 | -$27,140 | 54.3% |
| 5 | 3 | centred on the anchor | 5.1 | 0.59 | 56.1% | -$128 | -$176 / -$53 | -$67 | -$180 | -$652 | -$600,577 | -$25,459 | 53.6% |
| 5 | 3 | long leg on the anchor | 5.1 | 0.50 | 49.8% | -$65 | -$84 / -$36 | $26 | -$141 | -$330 | -$321,826 | -$21,513 | 52.0% |
| 5 | 3 | at the money (control) | 5.1 | 0.48 | 50.0% | -$5 | -$46 / $58 | $96 | -$90 | -$27 | -$172,127 | -$18,900 | 52.1% |

## 3. With the price rule: bull only at 0.55 W or less, bear only at 0.50 W or less

An event whose spread costs more than that when we act is skipped (no resting order).

| wait | min run | placement | trades / day | price paid (median, x W) | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | $ / day | max drawdown | worst day | traded days up |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 2 | short leg on the anchor | 0.0 | 0.48 | 33.3% | -$610 | $2,077 / -$1,148 | -$2,105 | -$312 | -$4 | -$5,918 | -$2,105 | 33.3% |
| 1 | 2 | centred on the anchor | 3.1 | 0.49 | 49.9% | -$8 | -$173 / $205 | $135 | -$86 | -$25 | -$249,978 | -$22,998 | 53.3% |
| 1 | 2 | long leg on the anchor | 10.1 | 0.44 | 45.8% | $23 | -$20 / $94 | $143 | -$67 | $235 | -$236,378 | -$36,746 | 54.3% |
| 1 | 3 | short leg on the anchor | 0.0 | 0.48 | 66.7% | $752 | $2,077 / $89 | — | $752 | $3 | -$1,962 | -$1,962 | 66.7% |
| 1 | 3 | centred on the anchor | 2.3 | 0.49 | 50.3% | $4 | -$127 / $174 | $171 | -$86 | $9 | -$161,222 | -$22,998 | 52.3% |
| 1 | 3 | long leg on the anchor | 7.9 | 0.44 | 45.9% | $21 | -$15 / $80 | $131 | -$62 | $165 | -$173,913 | -$30,823 | 55.5% |
| 2 | 2 | short leg on the anchor | 0.0 | 0.50 | 41.7% | -$361 | -$1,927 / -$218 | -$137 | -$584 | -$5 | -$7,761 | -$2,160 | 41.7% |
| 2 | 2 | centred on the anchor | 1.6 | 0.49 | 48.1% | -$72 | -$183 / $69 | $121 | -$171 | -$113 | -$152,880 | -$11,766 | 48.8% |
| 2 | 2 | long leg on the anchor | 6.9 | 0.45 | 46.5% | $28 | $11 / $56 | $154 | -$61 | $192 | -$171,195 | -$27,467 | 55.1% |
| 2 | 3 | short leg on the anchor | 0.0 | 0.50 | 42.9% | -$293 | -$1,927 / -$20 | -$785 | $77 | -$2 | -$4,146 | -$2,160 | 42.9% |
| 2 | 3 | centred on the anchor | 1.1 | 0.49 | 47.9% | -$80 | -$147 / $11 | $129 | -$183 | -$88 | -$88,660 | -$11,766 | 50.1% |
| 2 | 3 | long leg on the anchor | 5.4 | 0.45 | 46.8% | $34 | $31 / $38 | $164 | -$56 | $182 | -$143,912 | -$23,922 | 56.6% |
| 3 | 2 | short leg on the anchor | 0.0 | 0.49 | 50.0% | -$19 | $5 / -$29 | $690 | -$400 | -$0 | -$9,861 | -$2,176 | 50.0% |
| 3 | 2 | centred on the anchor | 1.2 | 0.49 | 48.3% | -$64 | -$197 / $107 | $21 | -$102 | -$78 | -$122,217 | -$9,805 | 49.7% |
| 3 | 2 | long leg on the anchor | 5.4 | 0.45 | 46.6% | $23 | -$6 / $69 | $111 | -$37 | $122 | -$126,974 | -$22,305 | 54.6% |
| 3 | 3 | short leg on the anchor | 0.0 | 0.49 | 52.9% | $99 | $401 / -$27 | $505 | -$123 | $2 | -$6,033 | -$2,176 | 52.9% |
| 3 | 3 | centred on the anchor | 0.9 | 0.49 | 49.4% | -$32 | -$149 / $129 | $81 | -$80 | -$28 | -$89,623 | -$9,805 | 51.5% |
| 3 | 3 | long leg on the anchor | 4.3 | 0.45 | 47.0% | $32 | $3 / $79 | $127 | -$31 | $137 | -$100,526 | -$20,445 | 54.8% |
| 4 | 2 | short leg on the anchor | 0.0 | 0.50 | 57.1% | $276 | $85 / $321 | $1,007 | -$272 | $7 | -$7,934 | -$2,096 | 57.1% |
| 4 | 2 | centred on the anchor | 1.0 | 0.49 | 48.6% | -$48 | -$133 / $62 | -$107 | -$18 | -$50 | -$93,132 | -$10,236 | 51.0% |
| 4 | 2 | long leg on the anchor | 4.6 | 0.45 | 45.8% | -$0 | -$38 / $59 | $99 | -$65 | -$1 | -$157,099 | -$19,532 | 53.7% |
| 4 | 3 | short leg on the anchor | 0.0 | 0.50 | 69.2% | $759 | $763 / $758 | $566 | $925 | $12 | -$3,866 | -$2,096 | 69.2% |
| 4 | 3 | centred on the anchor | 0.8 | 0.49 | 49.4% | -$24 | -$98 / $76 | -$88 | $7 | -$18 | -$66,306 | -$8,557 | 51.1% |
| 4 | 3 | long leg on the anchor | 3.6 | 0.45 | 46.4% | $11 | -$30 / $75 | $135 | -$69 | $39 | -$103,537 | -$17,775 | 54.5% |
| 5 | 2 | short leg on the anchor | 0.0 | 0.49 | 50.0% | $94 | -$1,173 / $615 | $421 | -$70 | $3 | -$8,338 | -$2,195 | 47.8% |
| 5 | 2 | centred on the anchor | 0.9 | 0.49 | 47.2% | -$120 | -$232 / $12 | -$109 | -$126 | -$107 | -$124,856 | -$7,753 | 46.4% |
| 5 | 2 | long leg on the anchor | 4.0 | 0.45 | 45.7% | -$6 | -$39 / $44 | $104 | -$76 | -$25 | -$160,468 | -$16,346 | 52.2% |
| 5 | 3 | short leg on the anchor | 0.0 | 0.50 | 64.3% | $569 | -$614 / $892 | $546 | $587 | $10 | -$2,195 | -$2,195 | 64.3% |
| 5 | 3 | centred on the anchor | 0.6 | 0.49 | 49.5% | -$46 | -$152 / $83 | -$22 | -$58 | -$29 | -$86,458 | -$6,290 | 49.0% |
| 5 | 3 | long leg on the anchor | 3.1 | 0.46 | 46.2% | -$1 | -$34 / $50 | $154 | -$99 | -$3 | -$118,922 | -$14,015 | 53.7% |

## 4. What follows in the next minutes: the table as seen at the time, and as it looks later

Rows repaint: a row carries the scores of the 5m and 15m candles that contain it, and those are still forming. "as seen" reads each row the way it stood at the minute we would have acted; "settled" reads it the way the table shows it afterwards. Same rule, same days. "+1 W before -1 W" = the price reaches one width in the bias direction before one width against.

| case | events | +1 W before -1 W (2023-24 / 2025-26) | 15 min later: in favour (mean move) | 30 min | 60 min | settles in favour |
|---|---|---|---|---|---|---|
| as seen: bull after green, wait 1, run 2+ | 4191 | 49.9% / 51.4% | 51.0% (+0.00 W) | 52.1% (+0.03 W) | 53.0% (+0.01 W) | 53.7% / 56.1% |
| as seen: bull after green, wait 2, run 2+ | 3177 | 49.9% / 50.4% | 51.6% (+0.02 W) | 52.6% (+0.05 W) | 52.3% (-0.02 W) | 53.9% / 55.8% |
| as seen: bull after green, wait 2, run 3+ | 2539 | 49.9% / 50.4% | 51.5% (+0.01 W) | 52.5% (+0.05 W) | 52.9% (-0.01 W) | 53.9% / 55.8% |
| as seen: bull after green, wait 3, run 3+ | 2241 | 49.9% / 49.7% | 51.2% (+0.01 W) | 53.7% (+0.07 W) | 52.9% (-0.02 W) | 54.6% / 55.5% |
| as seen: bull after green, wait 5, run 3+ | 1905 | 49.8% / 50.7% | 52.0% (+0.02 W) | 53.6% (+0.06 W) | 54.1% (+0.03 W) | 54.7% / 56.8% |
| as seen: bear after red, wait 1, run 2+ | 5132 | 48.2% / 51.3% | 46.6% (-0.03 W) | 46.0% (-0.04 W) | 46.0% (-0.07 W) | 43.3% / 47.9% |
| as seen: bear after red, wait 2, run 2+ | 3914 | 49.0% / 50.8% | 47.0% (-0.04 W) | 46.2% (-0.05 W) | 45.3% (-0.10 W) | 43.9% / 47.4% |
| as seen: bear after red, wait 2, run 3+ | 3137 | 48.8% / 51.0% | 47.5% (-0.03 W) | 46.3% (-0.05 W) | 45.1% (-0.08 W) | 44.6% / 47.1% |
| as seen: bear after red, wait 3, run 3+ | 2756 | 49.3% / 51.7% | 47.3% (-0.03 W) | 46.6% (-0.05 W) | 46.5% (-0.07 W) | 44.7% / 48.1% |
| as seen: bear after red, wait 5, run 3+ | 2265 | 50.2% / 53.8% | 46.9% (-0.01 W) | 47.7% (-0.03 W) | 46.4% (-0.08 W) | 44.1% / 46.1% |
| settled: bull after green, wait 1, run 2+ | 3566 | 52.9% / 54.1% | 53.7% (+0.10 W) | 54.3% (+0.15 W) | 53.3% (+0.08 W) | 53.8% / 56.2% |
| settled: bull after green, wait 2, run 2+ | 2801 | 55.4% / 56.5% | 56.1% (+0.18 W) | 55.9% (+0.23 W) | 55.4% (+0.16 W) | 54.9% / 56.5% |
| settled: bull after green, wait 2, run 3+ | 2233 | 56.6% / 57.7% | 57.0% (+0.21 W) | 56.9% (+0.27 W) | 56.4% (+0.23 W) | 56.0% / 57.0% |
| settled: bull after green, wait 3, run 3+ | 2018 | 55.6% / 55.9% | 56.4% (+0.21 W) | 57.1% (+0.26 W) | 56.6% (+0.20 W) | 56.6% / 56.5% |
| settled: bull after green, wait 5, run 3+ | 1772 | 53.8% / 53.8% | 55.8% (+0.16 W) | 56.0% (+0.19 W) | 55.9% (+0.14 W) | 55.6% / 56.9% |
| settled: bear after red, wait 1, run 2+ | 4447 | 50.8% / 53.3% | 49.4% (+0.05 W) | 48.8% (+0.04 W) | 47.9% (+0.01 W) | 44.3% / 47.8% |
| settled: bear after red, wait 2, run 2+ | 3495 | 52.0% / 54.6% | 51.2% (+0.08 W) | 49.5% (+0.08 W) | 47.9% (+0.04 W) | 45.2% / 48.3% |
| settled: bear after red, wait 2, run 3+ | 2765 | 53.4% / 55.3% | 52.2% (+0.10 W) | 50.2% (+0.09 W) | 48.6% (+0.06 W) | 45.8% / 48.4% |
| settled: bear after red, wait 3, run 3+ | 2471 | 53.8% / 55.9% | 52.5% (+0.11 W) | 49.9% (+0.11 W) | 49.6% (+0.09 W) | 45.7% / 49.3% |
| settled: bear after red, wait 5, run 3+ | 2143 | 52.5% / 57.1% | 50.0% (+0.07 W) | 50.6% (+0.08 W) | 49.1% (+0.04 W) | 45.3% / 48.4% |
| ANY minute, bull (baseline) | 42687 | 50.9% / 49.2% | 52.0% (+0.01 W) | 52.3% (+0.02 W) | 53.2% (+0.03 W) | 54.8% / 53.0% |
| ANY minute, bear (baseline) | 42687 | 49.1% / 50.8% | 47.6% (-0.01 W) | 47.4% (-0.02 W) | 46.6% (-0.03 W) | 45.1% / 47.0% |

### Where the settled view gets its edge

The settled-view events, split by when the decision falls. On the last minute of a 15-minute candle every row was already final, so nothing in the table came from the future.

| settled view, wait 2, run 3+ | events | +1 W before -1 W (2023-24 / 2025-26) | 15 min later: in favour (mean move) | 30 min | 60 min | settles in favour |
|---|---|---|---|---|---|---|
| bull after green: decided on the last minute of a 15m candle | 80 | 43.2% / 50.0% | 46.3% (-0.05 W) | 51.2% (+0.16 W) | 44.7% (-0.21 W) | 52.3% / 38.9% |
| bull after green: decided in minutes 1-9 of a 15m candle | 1521 | 58.2% / 58.1% | 57.9% (+0.24 W) | 58.1% (+0.29 W) | 57.8% (+0.25 W) | 55.7% / 58.2% |
| bull after green: decided in minutes 10-14 | 632 | 54.2% / 57.8% | 56.2% (+0.18 W) | 54.7% (+0.25 W) | 54.6% (+0.24 W) | 57.0% / 56.5% |
| bear after red: decided on the last minute of a 15m candle | 108 | 40.6% / 46.2% | 41.7% (-0.17 W) | 43.5% (-0.36 W) | 48.0% (-0.61 W) | 34.8% / 45.2% |
| bear after red: decided in minutes 1-9 of a 15m candle | 1790 | 54.9% / 55.2% | 52.9% (+0.14 W) | 51.1% (+0.14 W) | 48.8% (+0.11 W) | 45.9% / 49.0% |
| bear after red: decided in minutes 10-14 | 867 | 51.7% / 56.5% | 52.0% (+0.06 W) | 49.4% (+0.03 W) | 48.2% (+0.04 W) | 46.9% / 47.6% |

## 5. Every minute of the as-seen table: what BB Σ and Trend Σ say about what comes next

Baseline, any minute: mean move to the close +0.16 / -0.04 W, settles above the price 55.0% / 53.0%. A real signal would show the same sign in both periods.

### BB Σ

| as seen at the minute | share of minutes | next 30 min, mean move in W (2023-24 / 2025-26) | next 60 min | to the close | settles above the price |
|---|---|---|---|---|---|
| under -4 | 0.5% | -0.08 / +0.35 | -0.23 / +0.51 | -0.10 / -0.22 | 51.2% / 52.5% |
| -4 .. -3 | 2.3% | -0.07 / +0.10 | -0.05 / +0.10 | +0.24 / -0.47 | 55.1% / 50.2% |
| -3 .. -2 (red) | 11.7% | +0.05 / +0.02 | +0.14 / -0.01 | +0.28 / -0.27 | 56.4% / 51.7% |
| -2 .. -1 | 19.4% | +0.04 / +0.02 | +0.13 / +0.04 | +0.20 / -0.04 | 55.8% / 52.1% |
| -1 .. -0.5 | 10.2% | +0.03 / -0.06 | +0.07 / -0.09 | +0.11 / -0.07 | 55.1% / 51.0% |
| within 0.5 (blue) | 20.3% | +0.02 / -0.08 | +0.04 / -0.06 | +0.15 / -0.03 | 54.9% / 52.6% |
| 0.5 .. 1 | 9.0% | +0.00 / -0.02 | +0.00 / +0.01 | +0.10 / +0.08 | 54.8% / 54.1% |
| 1 .. 2 | 15.0% | +0.03 / +0.01 | +0.03 / -0.03 | +0.16 / +0.05 | 54.5% / 54.5% |
| 2 .. 3 (green) | 9.0% | +0.02 / +0.03 | +0.01 / +0.03 | +0.06 / -0.01 | 53.0% / 55.2% |
| 3 .. 4 | 2.2% | +0.02 / +0.14 | -0.07 / +0.04 | -0.08 / +0.15 | 52.9% / 57.0% |
| over 4 | 0.5% | -0.20 / +0.27 | -0.38 / +0.07 | -0.19 / -0.03 | 54.1% / 57.4% |

### Trend Σ

| as seen at the minute | share of minutes | next 30 min, mean move in W (2023-24 / 2025-26) | next 60 min | to the close | settles above the price |
|---|---|---|---|---|---|
| under -40 | 5.2% | +0.00 / -0.01 | -0.10 / -0.17 | -0.13 / -0.54 | 48.9% / 51.2% |
| -40 .. -20 | 13.7% | +0.01 / +0.01 | +0.05 / -0.00 | +0.10 / +0.06 | 53.5% / 53.7% |
| -20 .. -8 | 13.5% | +0.04 / -0.02 | +0.06 / +0.01 | +0.21 / +0.21 | 55.6% / 54.7% |
| -8 .. 0 | 10.5% | +0.00 / -0.01 | +0.00 / -0.02 | +0.15 / +0.10 | 55.3% / 54.3% |
| 0 .. 8 | 11.2% | +0.00 / +0.00 | +0.03 / +0.04 | +0.16 / +0.12 | 55.0% / 52.6% |
| 8 .. 20 | 16.2% | +0.03 / -0.02 | +0.06 / +0.01 | +0.12 / -0.02 | 54.9% / 52.5% |
| 20 .. 40 | 20.0% | +0.04 / -0.00 | +0.11 / -0.04 | +0.22 / -0.29 | 56.2% / 51.7% |
| over 40 | 9.6% | +0.05 / +0.02 | +0.14 / +0.01 | +0.24 / -0.17 | 56.1% / 52.6% |

## 6. When a blue run stops (2 rows after a blue run of 2 or more)

All columns are measured UPWARD: "+1 W before -1 W" is the price rising a width before falling one. A clue is useful only if it tilts these the same way in both periods. Any-minute baseline is in section 4.

### As seen at the time

| clue when the blue run stops | events | up 1 W before down 1 W (2023-24 / 2025-26) | next 30 min, mean move W | to the close, mean move W | settles above |
|---|---|---|---|---|---|
| all blue stops | 9579 | 49.7% / 48.1% | +0.01 / -0.06 | +0.09 / +0.05 | 54.9% / 52.5% |
| left blue DOWNWARD (BB Σ > 0.5, price under the middle bands) | 4562 | 49.5% / 48.6% | +0.01 / -0.03 | +0.07 / +0.08 | 54.3% / 54.4% |
| left blue UPWARD (BB Σ < -0.5) | 5017 | 49.9% / 47.6% | +0.01 / -0.08 | +0.10 / +0.03 | 55.4% / 50.8% |
| price above the last blue close by 0.25 W or more | 3571 | 50.8% / 48.3% | -0.00 / -0.07 | +0.15 / +0.12 | 55.9% / 50.3% |
| price within 0.25 W of the last blue close | 2564 | 46.7% / 45.5% | +0.02 / -0.05 | +0.02 / -0.07 | 54.3% / 52.5% |
| price below the last blue close by 0.25 W or more | 3444 | 50.5% / 49.9% | +0.01 / -0.04 | +0.07 / +0.09 | 54.3% / 54.7% |
| Trend Σ >= 20 | 1565 | 49.1% / 45.4% | -0.00 / -0.16 | +0.07 / -0.04 | 55.0% / 51.1% |
| Trend Σ between -20 and 20 | 6902 | 49.8% / 49.5% | +0.00 / -0.03 | +0.09 / +0.14 | 55.0% / 52.9% |
| Trend Σ <= -20 | 1112 | 50.3% / 43.9% | +0.06 / -0.07 | +0.09 / -0.34 | 54.2% / 52.1% |
| last colour run today was GREEN | 4472 | 49.7% / 48.9% | +0.02 / -0.02 | +0.03 / +0.13 | 54.1% / 54.3% |
| last colour run today was RED | 4816 | 49.4% / 47.6% | +0.01 / -0.05 | +0.12 / -0.16 | 55.6% / 51.6% |
| no green or red run yet today | 291 | 54.4% / 43.6% | -0.23 / -0.59 | +0.45 / +2.65 | 56.9% / 40.9% |
| last run GREEN and left blue UPWARD | 2081 | 49.3% / 49.5% | +0.01 / +0.01 | -0.01 / +0.09 | 54.9% / 51.2% |
| last run GREEN and left blue DOWNWARD | 2391 | 50.0% / 48.5% | +0.04 / -0.05 | +0.07 / +0.16 | 53.5% / 57.0% |
| last run RED and left blue DOWNWARD | 2021 | 47.8% / 49.3% | -0.01 / +0.02 | +0.04 / -0.14 | 55.5% / 52.3% |
| last run RED and left blue UPWARD | 2795 | 50.5% / 46.3% | +0.02 / -0.11 | +0.17 / -0.18 | 55.6% / 51.0% |

### Settled view (hindsight)

| clue when the blue run stops | events | up 1 W before down 1 W (2023-24 / 2025-26) | next 30 min, mean move W | to the close, mean move W | settles above |
|---|---|---|---|---|---|
| all blue stops | 8492 | 50.2% / 48.9% | +0.01 / -0.03 | +0.14 / +0.06 | 55.2% / 53.1% |
| left blue DOWNWARD (BB Σ > 0.5, price under the middle bands) | 4009 | 42.0% / 40.9% | -0.19 / -0.23 | -0.00 / -0.09 | 52.4% / 51.3% |
| left blue UPWARD (BB Σ < -0.5) | 4483 | 57.6% / 56.3% | +0.18 / +0.14 | +0.26 / +0.20 | 57.6% / 54.7% |
| price above the last blue close by 0.25 W or more | 2827 | 55.1% / 54.6% | +0.13 / +0.08 | +0.24 / +0.23 | 55.7% / 53.7% |
| price within 0.25 W of the last blue close | 2981 | 49.8% / 48.4% | +0.03 / -0.05 | +0.16 / -0.02 | 57.5% / 53.1% |
| price below the last blue close by 0.25 W or more | 2684 | 45.3% / 43.7% | -0.14 / -0.13 | +0.00 / -0.00 | 52.1% / 52.5% |
| Trend Σ >= 20 | 1343 | 54.7% / 52.2% | +0.09 / +0.01 | +0.19 / -0.03 | 57.3% / 54.6% |
| Trend Σ between -20 and 20 | 6285 | 50.2% / 49.8% | +0.00 / -0.00 | +0.14 / +0.17 | 55.1% / 53.7% |
| Trend Σ <= -20 | 864 | 41.7% / 39.8% | -0.09 / -0.27 | -0.04 / -0.51 | 52.0% / 48.0% |
| last colour run today was GREEN | 3916 | 51.6% / 51.1% | +0.05 / +0.01 | +0.19 / +0.14 | 54.6% / 55.3% |
| last colour run today was RED | 4288 | 48.9% / 47.5% | -0.01 / -0.06 | +0.03 / -0.26 | 55.4% / 51.5% |
| no green or red run yet today | 288 | 49.5% / 39.2% | -0.19 / -0.25 | +0.90 / +4.62 | 59.2% / 48.5% |
| last run GREEN and left blue UPWARD | 1819 | 59.5% / 60.9% | +0.24 / +0.31 | +0.31 / +0.34 | 57.5% / 56.9% |
| last run GREEN and left blue DOWNWARD | 2097 | 44.6% / 43.1% | -0.12 / -0.23 | +0.07 / -0.02 | 51.9% / 54.0% |
| last run RED and left blue DOWNWARD | 1771 | 39.2% / 39.4% | -0.24 / -0.20 | -0.19 / -0.40 | 52.7% / 48.8% |
| last run RED and left blue UPWARD | 2517 | 55.9% / 53.3% | +0.15 / +0.04 | +0.18 / -0.16 | 57.4% / 53.3% |

## 7. Covering on the blue stop (as seen)

Entries: green / red run of 2+ stopped, 2 rows waited. The cover is the tent (the opposite spread on the open's short strike; nothing is closed), bought when the next blue run of 2+ has stopped for 2 rows. "lock" = width - open cost - cover cost.

| open | rule | trades / day | covered | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | $ / day | max drawdown | worst day |
|---|---|---|---|---|---|---|---|---|---|---|---|
| centred on the anchor | hold to the close | 8.6 | — | 54.0% | -$93 | -$148 / -$5 | -$30 | -$144 | -$803 | -$819,574 | -$32,497 |
| centred on the anchor | tent on the next blue stop, always | 8.6 | 90.1% covered, median 25 min later, median lock -0.15 W | 40.0% | -$94 | -$168 / $22 | -$106 | -$84 | -$814 | -$834,429 | -$23,711 |
| centred on the anchor | tent on the next blue stop, only if it locks 0 or more | 8.6 | 17.5% covered | 59.0% | -$51 | -$124 / $65 | $16 | -$105 | -$438 | -$636,672 | -$32,497 |
| at the money | hold to the close | 8.6 | — | 49.5% | -$16 | -$62 / $58 | $71 | -$86 | -$136 | -$313,578 | -$29,400 |
| at the money | tent on the next blue stop, always | 8.6 | 90.1% covered, median 25 min later, median lock -0.15 W | 38.8% | -$69 | -$140 / $44 | -$66 | -$72 | -$596 | -$676,373 | -$20,635 |
| at the money | tent on the next blue stop, only if it locks 0 or more | 8.6 | 16.8% covered | 54.9% | $11 | -$47 / $102 | $99 | -$60 | $94 | -$235,590 | -$29,400 |

### Opening again in the direction of the last bias at each blue stop (at the money, held to the close)

k = which blue stop this is since the last green / red run stopped. k = 1 is "add at the first blue stop instead of covering"; k = 2 and later is "re-open (or stack) at the next ones".

| blue stop since the bias | trades / day | win % | $ / trade | $ / trade 2023-24 / 2025-26 | bull $ / trade | bear $ / trade | max drawdown |
|---|---|---|---|---|---|---|---|
| 1st | 4.1 | 50.0% | -$5 | -$49 / $65 | $72 | -$73 | -$129,905 |
| 2nd | 2.6 | 49.6% | -$14 | -$46 / $34 | $93 | -$114 | -$127,796 |
| 3rd or later | 4.7 | 50.2% | $6 | -$27 / $52 | $34 | -$22 | -$215,000 |
| all | 11.3 | 50.0% | -$3 | -$39 / $52 | $61 | -$62 | -$420,569 |

