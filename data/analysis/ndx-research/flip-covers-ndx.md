# Covers on state flips (20-wide, NDX)

Generated 2026-12-08. 2364 days (2016-12-16 .. 2026-11-25). Entries are the engine's v30 / v31 / v32 rules on the research data. Pairs "a / b" are 2016-22 / 2023-26. $ per one spread at today's index level (1 W = $2,000).

## 1. What a flip looks like

"adverse move" = how far the price has gone against the position when the flip is read, in widths. "worth" = the spread's modelled mid at that moment as a fraction of its width (it cost 0.47-0.53).

| strategy | flip | positions | flip happens | median minutes after entry | median clock time | median adverse move (W) | median worth at the flip | held to the close anyway: win % | $ / trade |
|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | state lost (any 5m close) | 3346 | 32.6% | 60 | 13:00 | 4.19 | 0.17 | 27.5 | -$464 |
| v30 (persistence, 3 markers) | opposite state (any 5m close) | 3346 | 3.6% | 120 | 13:45 | 9.13 | 0.02 | 13.2 | -$740 |
| v30 (persistence, 3 markers) | opposite state, 3 closes in a row | 3346 | 2.5% | 125 | 13:30 | 11.28 | 0.01 | 12.2 | -$753 |
| v30 (persistence, 3 markers) | state lost (30-min looks) | 3346 | 28.1% | 90 | 13:30 | 5.25 | 0.10 | 23.3 | -$547 |
| v30 (persistence, 3 markers) | opposite state (30-min looks) | 3346 | 3.1% | 150 | 14:00 | 11.82 | 0.00 | 9.6 | -$809 |
| v30 (persistence, 3 markers) | opposite state, 2 looks in a row | 3346 | 1.9% | 180 | 14:30 | 12.52 | 0.01 | 7.9 | -$840 |
| v31 (plain, 7 markers) | state lost (any 5m close) | 9170 | 45.0% | 35 | 11:40 | 3.40 | 0.27 | 31.9 | -$372 |
| v31 (plain, 7 markers) | opposite state (any 5m close) | 9170 | 5.5% | 95 | 12:35 | 8.66 | 0.06 | 14.7 | -$713 |
| v31 (plain, 7 markers) | opposite state, 3 closes in a row | 9170 | 4.2% | 110 | 12:45 | 10.32 | 0.04 | 10.9 | -$785 |
| v31 (plain, 7 markers) | state lost (30-min looks) | 9170 | 39.4% | 60 | 12:00 | 4.53 | 0.18 | 26.7 | -$474 |
| v31 (plain, 7 markers) | opposite state (30-min looks) | 9170 | 4.8% | 120 | 13:00 | 10.08 | 0.03 | 10.5 | -$795 |
| v31 (plain, 7 markers) | opposite state, 2 looks in a row | 9170 | 3.4% | 150 | 13:30 | 11.30 | 0.02 | 9.0 | -$822 |
| v32 (themes, 7 markers) | state lost (any 5m close) | 6224 | 48.1% | 25 | 11:55 | 2.95 | 0.29 | 38.5 | -$242 |
| v32 (themes, 7 markers) | opposite state (any 5m close) | 6224 | 5.3% | 90 | 13:00 | 8.45 | 0.05 | 19.4 | -$626 |
| v32 (themes, 7 markers) | opposite state, 3 closes in a row | 6224 | 3.8% | 110 | 13:15 | 10.02 | 0.03 | 15.0 | -$714 |
| v32 (themes, 7 markers) | state lost (30-min looks) | 6224 | 42.5% | 60 | 12:30 | 4.15 | 0.20 | 33.8 | -$332 |
| v32 (themes, 7 markers) | opposite state (30-min looks) | 6224 | 4.4% | 120 | 13:30 | 10.02 | 0.02 | 13.1 | -$748 |
| v32 (themes, 7 markers) | opposite state, 2 looks in a row | 6224 | 2.9% | 150 | 14:00 | 11.08 | 0.02 | 13.1 | -$749 |

### 1b. Positions that never flip vs positions that do (held to the close)

| strategy | flip | never flipped: positions | win % | $ / trade | flipped: positions | win % | $ / trade |
|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | state lost (any 5m close) | 2255 | 72.5 | $433 | 1091 | 27.5 | -$464 |
| v30 (persistence, 3 markers) | opposite state (any 5m close) | 3225 | 59.5 | $174 | 121 | 13.2 | -$740 |
| v31 (plain, 7 markers) | state lost (any 5m close) | 5039 | 76.4 | $512 | 4131 | 31.9 | -$372 |
| v31 (plain, 7 markers) | opposite state (any 5m close) | 8666 | 58.8 | $162 | 504 | 14.7 | -$713 |
| v32 (themes, 7 markers) | state lost (any 5m close) | 3231 | 77.3 | $536 | 2993 | 38.5 | -$242 |
| v32 (themes, 7 markers) | opposite state (any 5m close) | 5894 | 60.8 | $206 | 330 | 19.4 | -$626 |

## 2. From the flip onward — does the move continue?

Flipped positions only. "continues against" = the day closes further against the position than the flip price (no option model: it is the win rate of the opposite spread centred on the flip price). "hold from here" = what holding earned AFTER the flip: the spread's payoff at the close minus its modelled worth at the flip. Negative = exiting at the flip was better.

| strategy | flip | flipped positions | continues against % | opposite spread at the flip: $ / trade | hold from here: $ / trade | spread ends worth more than at the flip % |
|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | state lost (any 5m close) | 668 / 423 | 48.4 / 48.2 | -$25 / -$23 | $154 / $192 | 28.4 / 29.8 |
| v30 (persistence, 3 markers) | opposite state (any 5m close) | 73 / 48 | 49.3 / 45.8 | $18 / -$111 | $128 / $104 | 12.3 / 14.6 |
| v30 (persistence, 3 markers) | opposite state, 3 closes in a row | 48 / 34 | 54.2 / 29.4 | $79 / -$307 | $149 / $65 | 12.5 / 11.8 |
| v30 (persistence, 3 markers) | state lost (30-min looks) | 560 / 380 | 49.3 / 46.8 | -$11 / -$55 | $145 / $232 | 23.6 / 26.8 |
| v30 (persistence, 3 markers) | opposite state (30-min looks) | 62 / 42 | 54.8 / 35.7 | $123 / -$283 | $110 / $48 | 9.7 / 9.5 |
| v30 (persistence, 3 markers) | opposite state, 2 looks in a row | 41 / 22 | 58.5 / 40.9 | $199 / -$168 | $96 / $76 | 7.3 / 9.1 |
| v31 (plain, 7 markers) | state lost (any 5m close) | 2502 / 1629 | 48.2 / 47.6 | -$25 / -$37 | $145 / $139 | 33.6 / 32.8 |
| v31 (plain, 7 markers) | opposite state (any 5m close) | 297 / 207 | 49.8 / 45.4 | $17 / -$101 | $132 / $35 | 16.2 / 14.0 |
| v31 (plain, 7 markers) | opposite state, 3 closes in a row | 220 / 167 | 54.1 / 35.3 | $77 / -$230 | $106 / $6 | 12.7 / 10.2 |
| v31 (plain, 7 markers) | state lost (30-min looks) | 2148 / 1461 | 49.5 / 46.7 | -$2 / -$52 | $149 / $171 | 28.2 / 28.5 |
| v31 (plain, 7 markers) | opposite state (30-min looks) | 254 / 186 | 55.1 / 39.8 | $124 / -$202 | $100 / -$7 | 12.2 / 9.7 |
| v31 (plain, 7 markers) | opposite state, 2 looks in a row | 184 / 127 | 58.7 / 41.7 | $199 / -$162 | $86 / $55 | 9.8 / 10.2 |
| v32 (themes, 7 markers) | state lost (any 5m close) | 1829 / 1164 | 46.0 / 43.8 | -$70 / -$115 | $203 / $193 | 39.7 / 39.0 |
| v32 (themes, 7 markers) | opposite state (any 5m close) | 204 / 126 | 43.6 / 42.9 | -$113 / -$148 | $205 / $75 | 21.1 / 17.5 |
| v32 (themes, 7 markers) | opposite state, 3 closes in a row | 139 / 95 | 44.6 / 30.5 | -$111 / -$287 | $160 / $33 | 17.3 / 12.6 |
| v32 (themes, 7 markers) | state lost (30-min looks) | 1596 / 1052 | 46.1 / 43.8 | -$67 / -$118 | $208 / $229 | 35.0 / 35.4 |
| v32 (themes, 7 markers) | opposite state (30-min looks) | 167 / 107 | 49.1 / 40.2 | -$1 / -$247 | $127 / $27 | 15.0 / 11.2 |
| v32 (themes, 7 markers) | opposite state, 2 looks in a row | 116 / 67 | 51.7 / 43.3 | $86 / -$127 | $163 / $14 | 15.5 / 10.4 |

## 3. The books

Every position of the strategy, with the rule applied to those that flip.

| strategy | rule | trades | win % | $ / trade | $ / trade 2016-22 / 2023-26 | $ / day | total | max drawdown | worst day | traded days positive | years positive |
|---|---|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | hold to the close | 3346 | 57.8 | $140 | $132 / $152 | $199 | $470,069 | -$31,776 | -$3,150 | 54.5 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when state lost (any 5m close) | 3346 | 48.9 | $85 | $80 / $93 | $121 | $285,911 | -$38,491 | -$3,150 | 44.9 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state (any 5m close) | 3346 | 57.4 | $136 | $127 / $149 | $193 | $455,692 | -$31,758 | -$3,150 | 54.0 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state, 3 closes in a row | 3346 | 57.5 | $138 | $128 / $151 | $195 | $460,693 | -$31,762 | -$3,150 | 54.1 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when state lost (30-min looks) | 3346 | 51.3 | $90 | $91 / $88 | $127 | $300,676 | -$34,712 | -$3,150 | 46.8 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state (30-min looks) | 3346 | 57.5 | $138 | $129 / $151 | $195 | $461,250 | -$31,763 | -$3,150 | 54.2 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state, 2 looks in a row | 3346 | 57.7 | $139 | $130 / $151 | $196 | $464,455 | -$31,774 | -$3,150 | 54.4 | 9 / 11 |
| v30 (persistence, 3 markers) | FLY (sell the next spread) when the state is lost (any close) | 3346 | 50.9 | $88 | $83 / $95 | $124 | $293,084 | -$37,877 | -$3,150 | 47.2 | 9 / 11 |
| v30 (persistence, 3 markers) | FLY when opposite state (any close) | 3346 | 57.4 | $136 | $127 / $148 | $192 | $454,156 | -$31,768 | -$3,150 | 54.1 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 3346 | 58.0 | $139 | $133 / $149 | $197 | $466,043 | -$33,836 | -$6,060 | 55.0 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE when opposite state, 3 closes | 3346 | 58.0 | $139 | $134 / $145 | $196 | $463,423 | -$33,836 | -$6,060 | 55.0 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE when opposite, 2 looks in a row | 3346 | 58.2 | $142 | $136 / $150 | $201 | $474,547 | -$33,836 | -$6,060 | 55.1 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT + REVERSE when opposite state (any close) | 3346 | 58.7 | $135 | $128 / $145 | $191 | $451,665 | -$33,818 | -$6,060 | 55.2 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 3346 | 58.4 | $140 | $134 / $149 | $198 | $468,933 | -$33,834 | -$6,060 | 55.2 | 9 / 11 |
| v30 (persistence, 3 markers) | price stop: EXIT once 1 W against (any close) | 3346 | 24.9 | -$7 | -$16 / $7 | -$9 | -$22,200 | -$65,649 | -$3,150 | 35.4 | 5 / 11 |
| v30 (persistence, 3 markers) | price stop: EXIT once 2 W against | 3346 | 36.0 | $9 | $5 / $14 | $12 | $29,145 | -$50,706 | -$3,150 | 41.5 | 6 / 11 |
| v30 (persistence, 3 markers) | take profit: EXIT once the spread is worth 0.90 W | 3346 | 63.9 | $194 | $190 / $199 | $274 | $647,858 | -$16,637 | -$3,150 | 59.0 | 10 / 11 |
| v30 (persistence, 3 markers) | take profit: EXIT once worth 0.95 W | 3346 | 62.0 | $195 | $186 / $206 | $275 | $650,840 | -$20,004 | -$3,150 | 58.0 | 10 / 11 |
| v31 (plain, 7 markers) | hold to the close | 9170 | 56.4 | $114 | $110 / $119 | $441 | $1,043,318 | -$76,806 | -$7,360 | 49.7 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when state lost (any 5m close) | 9170 | 42.0 | $49 | $43 / $59 | $192 | $453,089 | -$117,173 | -$7,360 | 36.6 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state (any 5m close) | 9170 | 55.6 | $109 | $103 / $117 | $422 | $996,842 | -$80,371 | -$7,360 | 49.4 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state, 3 closes in a row | 9170 | 55.9 | $111 | $106 / $119 | $431 | $1,018,946 | -$76,463 | -$7,360 | 49.7 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when state lost (30-min looks) | 9170 | 45.9 | $52 | $51 / $53 | $200 | $473,506 | -$101,524 | -$7,360 | 38.4 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state (30-min looks) | 9170 | 55.9 | $111 | $105 / $119 | $431 | $1,019,278 | -$77,862 | -$7,360 | 49.6 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state, 2 looks in a row | 9170 | 56.1 | $111 | $107 / $117 | $432 | $1,020,403 | -$76,650 | -$7,360 | 49.7 | 9 / 11 |
| v31 (plain, 7 markers) | FLY (sell the next spread) when the state is lost (any close) | 9170 | 45.2 | $48 | $41 / $60 | $188 | $444,433 | -$109,718 | -$7,360 | 40.3 | 9 / 11 |
| v31 (plain, 7 markers) | FLY when opposite state (any close) | 9170 | 55.7 | $108 | $102 / $117 | $419 | $990,948 | -$82,397 | -$7,360 | 49.3 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 9170 | 56.2 | $112 | $111 / $114 | $435 | $1,027,616 | -$82,776 | -$14,150 | 51.1 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE when opposite state, 3 closes | 9170 | 56.5 | $111 | $113 / $109 | $432 | $1,021,806 | -$84,317 | -$14,150 | 51.0 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE when opposite, 2 looks in a row | 9170 | 56.7 | $116 | $117 / $114 | $448 | $1,059,332 | -$82,236 | -$14,150 | 50.8 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT + REVERSE when opposite state (any close) | 9170 | 57.7 | $107 | $104 / $112 | $415 | $981,140 | -$88,286 | -$14,150 | 50.7 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 9170 | 57.4 | $113 | $114 / $112 | $438 | $1,036,417 | -$82,079 | -$14,150 | 50.7 | 9 / 11 |
| v31 (plain, 7 markers) | price stop: EXIT once 1 W against (any close) | 9170 | 23.4 | -$6 | -$8 / -$3 | -$24 | -$55,762 | -$140,400 | -$5,344 | 32.6 | 3 / 11 |
| v31 (plain, 7 markers) | price stop: EXIT once 2 W against | 9170 | 33.1 | -$1 | -$3 / $1 | -$4 | -$10,492 | -$153,390 | -$6,805 | 36.2 | 4 / 11 |
| v31 (plain, 7 markers) | take profit: EXIT once the spread is worth 0.90 W | 9170 | 62.2 | $159 | $161 / $156 | $616 | $1,457,034 | -$45,583 | -$7,360 | 52.8 | 10 / 11 |
| v31 (plain, 7 markers) | take profit: EXIT once worth 0.95 W | 9170 | 60.4 | $164 | $163 / $165 | $636 | $1,504,507 | -$49,963 | -$7,360 | 52.2 | 10 / 11 |
| v32 (themes, 7 markers) | hold to the close | 6224 | 58.6 | $162 | $162 / $161 | $425 | $1,005,189 | -$41,941 | -$7,360 | 55.1 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when state lost (any 5m close) | 6224 | 44.3 | $66 | $62 / $71 | $173 | $409,377 | -$69,384 | -$7,360 | 40.8 | 9 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state (any 5m close) | 6224 | 57.7 | $153 | $151 / $157 | $404 | $953,898 | -$41,871 | -$7,360 | 54.3 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state, 3 closes in a row | 6224 | 58.1 | $157 | $156 / $159 | $415 | $979,915 | -$41,885 | -$7,360 | 54.8 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when state lost (30-min looks) | 6224 | 47.9 | $69 | $73 / $65 | $183 | $432,444 | -$64,160 | -$7,360 | 43.2 | 8 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state (30-min looks) | 6224 | 58.1 | $158 | $156 / $160 | $415 | $981,071 | -$41,890 | -$7,360 | 54.7 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state, 2 looks in a row | 6224 | 58.3 | $158 | $157 / $160 | $417 | $985,332 | -$41,934 | -$7,360 | 54.7 | 11 / 11 |
| v32 (themes, 7 markers) | FLY (sell the next spread) when the state is lost (any close) | 6224 | 45.3 | $65 | $62 / $70 | $172 | $405,619 | -$50,854 | -$7,360 | 44.0 | 10 / 11 |
| v32 (themes, 7 markers) | FLY when opposite state (any close) | 6224 | 57.7 | $152 | $149 / $156 | $400 | $946,566 | -$41,909 | -$7,360 | 54.3 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 6224 | 58.1 | $155 | $156 / $153 | $408 | $963,552 | -$47,091 | -$14,150 | 55.4 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE when opposite state, 3 closes | 6224 | 58.4 | $155 | $158 / $150 | $407 | $962,431 | -$47,091 | -$14,150 | 55.3 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE when opposite, 2 looks in a row | 6224 | 58.7 | $162 | $165 / $157 | $426 | $1,006,636 | -$47,091 | -$10,090 | 55.3 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT + REVERSE when opposite state (any close) | 6224 | 59.4 | $147 | $145 / $150 | $386 | $912,262 | -$47,021 | -$14,130 | 56.0 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 6224 | 59.3 | $159 | $160 / $157 | $417 | $986,779 | -$47,084 | -$10,069 | 55.8 | 11 / 11 |
| v32 (themes, 7 markers) | price stop: EXIT once 1 W against (any close) | 6224 | 23.9 | -$2 | -$2 / -$1 | -$5 | -$11,097 | -$76,575 | -$5,240 | 37.5 | 4 / 11 |
| v32 (themes, 7 markers) | price stop: EXIT once 2 W against | 6224 | 33.4 | $5 | $6 / $3 | $12 | $28,431 | -$77,896 | -$6,359 | 40.7 | 6 / 11 |
| v32 (themes, 7 markers) | take profit: EXIT once the spread is worth 0.90 W | 6224 | 64.8 | $212 | $219 / $201 | $558 | $1,318,728 | -$32,487 | -$7,360 | 59.1 | 11 / 11 |
| v32 (themes, 7 markers) | take profit: EXIT once worth 0.95 W | 6224 | 63.1 | $219 | $223 / $211 | $575 | $1,360,161 | -$33,641 | -$7,360 | 58.3 | 11 / 11 |

### 3b. By year ($ total)

| strategy | rule | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | hold to the close | -$3,775 | $32,463 | -$5,248 | $21,736 | $54,594 | $63,678 | $96,960 | $58,778 | $41,027 | $62,713 | $47,143 |
| v30 (persistence, 3 markers) | EXIT when state lost (any 5m close) | -$6,548 | $9,122 | -$10,570 | $8,932 | $22,568 | $63,302 | $70,609 | $33,712 | $22,184 | $41,492 | $31,107 |
| v30 (persistence, 3 markers) | EXIT when opposite state (any 5m close) | -$3,775 | $32,478 | -$5,108 | $22,133 | $52,149 | $61,509 | $91,659 | $54,565 | $44,390 | $59,743 | $45,948 |
| v30 (persistence, 3 markers) | EXIT when opposite state (30-min looks) | -$3,775 | $32,296 | -$5,186 | $21,737 | $54,919 | $62,118 | $91,478 | $53,819 | $43,024 | $63,424 | $47,396 |
| v30 (persistence, 3 markers) | REVERSE (add the opposite spread) when opposite state (any close) | -$3,775 | $30,181 | -$1,957 | $22,886 | $49,774 | $72,186 | $92,390 | $57,106 | $45,787 | $60,983 | $40,480 |
| v31 (plain, 7 markers) | hold to the close | -$6,787 | $104,438 | -$21,488 | $61,454 | $139,695 | $121,436 | $196,309 | $151,898 | $67,073 | $146,930 | $82,361 |
| v31 (plain, 7 markers) | EXIT when state lost (any 5m close) | -$12,099 | $18,459 | -$55,290 | $17,924 | $35,252 | $129,054 | $97,862 | $54,759 | $32,916 | $64,440 | $69,812 |
| v31 (plain, 7 markers) | EXIT when opposite state (any 5m close) | -$6,787 | $101,884 | -$27,894 | $62,047 | $132,647 | $114,018 | $179,939 | $145,296 | $75,029 | $138,611 | $82,052 |
| v31 (plain, 7 markers) | EXIT when opposite state (30-min looks) | -$6,787 | $103,171 | -$23,968 | $62,844 | $143,057 | $113,536 | $177,809 | $144,435 | $71,588 | $148,001 | $85,592 |
| v31 (plain, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | -$6,787 | $102,122 | -$9,222 | $62,600 | $125,325 | $144,171 | $181,998 | $153,895 | $76,323 | $144,350 | $52,841 |
| v32 (themes, 7 markers) | hold to the close | $7,447 | $71,253 | $51,847 | $97,435 | $133,572 | $69,942 | $169,419 | $152,694 | $61,367 | $90,241 | $99,973 |
| v32 (themes, 7 markers) | EXIT when state lost (any 5m close) | -$3,442 | -$11,334 | $13,502 | $25,807 | $48,865 | $62,742 | $93,790 | $75,399 | $13,465 | $24,410 | $66,172 |
| v32 (themes, 7 markers) | EXIT when opposite state (any 5m close) | $7,447 | $68,650 | $47,154 | $97,313 | $123,270 | $58,464 | $156,781 | $149,969 | $65,736 | $77,191 | $101,923 |
| v32 (themes, 7 markers) | EXIT when opposite state (30-min looks) | $7,447 | $68,438 | $52,384 | $98,163 | $135,099 | $62,020 | $156,136 | $149,569 | $64,037 | $86,829 | $100,950 |
| v32 (themes, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | $7,447 | $68,939 | $58,640 | $95,975 | $109,992 | $78,450 | $158,512 | $150,525 | $70,217 | $76,591 | $88,265 |

## 4. Where the exit helps and where it costs

EXIT when the state is lost (any 5m close), by the clock time of the flip. "exit minus hold" per flipped position; positive = exiting was better.

| strategy | flip before 11:00 | 11:00-12:30 | 12:30-14:00 | after 14:00 |
|---|---|---|---|---|
| v30 (persistence, 3 markers) | -$222 / -$371 (145) | -$199 / -$39 (340) | -$46 / -$174 (330) | -$181 / -$335 (276) |
| v31 (plain, 7 markers) | -$147 / -$168 (1390) | -$209 / -$34 (1285) | -$35 / -$125 (839) | -$151 / -$317 (617) |
| v32 (themes, 7 markers) | -$184 / -$272 (718) | -$244 / -$117 (1213) | -$147 / -$161 (703) | -$207 / -$359 (359) |

And by how far the price had moved against the position at the flip (widths):

| strategy | under 0.5 W | 0.5-1 W | 1-2 W | 2 W or more |
|---|---|---|---|---|
| v30 (persistence, 3 markers) | -$147 / $133 (26) | -$107 / $171 (56) | -$227 / -$283 (160) | -$145 / -$210 (849) |
| v31 (plain, 7 markers) | -$35 / $252 (132) | -$160 / $81 (301) | -$85 / -$179 (735) | -$165 / -$166 (2963) |
| v32 (themes, 7 markers) | -$149 / -$135 (444) | -$257 / $24 (222) | -$120 / -$255 (453) | -$230 / -$221 (1874) |

## 5. Taking profit — what a spread "worth 0.90 W" goes on to pay

v31 positions. The take-profit rows in section 3 sell at the MODELLED worth. If the spread then pays less than that on average, the rule's gain is the model pricing it too high, not a real edge. Shown at four volatility levels (1 = the VXN-based sigma the rest of this report uses).

| sigma x | sell once worth | positions that get there | median clock time | modelled worth when sold | what it paid at the close if held (2016-22 / 2023-26) | ended at full width | ended worthless |
|---|---|---|---|---|---|---|---|
| 0.8 | 0.90 W | 53.7% | 13:20 | 0.928 | 0.852 (0.849 / 0.857) | 83.1% | 13.1% |
| 0.8 | 0.95 W | 48.5% | 13:35 | 0.964 | 0.874 (0.870 / 0.880) | 85.7% | 11.2% |
| 1 | 0.90 W | 47.9% | 13:40 | 0.924 | 0.877 (0.872 / 0.884) | 86.0% | 10.9% |
| 1 | 0.95 W | 41.9% | 13:55 | 0.963 | 0.902 (0.898 / 0.908) | 89.0% | 8.8% |
| 1.25 | 0.90 W | 41.4% | 13:55 | 0.921 | 0.905 (0.900 / 0.911) | 89.2% | 8.6% |
| 1.25 | 0.95 W | 35.0% | 14:10 | 0.962 | 0.934 (0.931 / 0.939) | 92.7% | 6.1% |
| 1.5 | 0.90 W | 35.7% | 14:05 | 0.920 | 0.932 (0.927 / 0.937) | 92.3% | 6.3% |
| 1.5 | 0.95 W | 29.8% | 14:25 | 0.961 | 0.950 (0.944 / 0.959) | 94.5% | 4.7% |

### 5b. No model: once a spread is k widths in the money, what does it pay if held?

| in the money by | first reached | positions | paid at the close (fraction of W) | ended at full width | ended worthless |
|---|---|---|---|---|---|
| 1 W | before 12:00 | 4405 | 0.658 | 63.6% | 31.9% |
| 1 W | 12:00-14:00 | 2434 | 0.694 | 65.8% | 27.6% |
| 1 W | after 14:00 | 538 | 0.719 | 67.5% | 24.0% |
| 2 W | before 12:00 | 3433 | 0.695 | 67.9% | 28.8% |
| 2 W | 12:00-14:00 | 2115 | 0.750 | 72.2% | 22.6% |
| 2 W | after 14:00 | 815 | 0.780 | 73.5% | 17.8% |
| 3 W | before 12:00 | 2632 | 0.721 | 70.5% | 26.4% |
| 3 W | 12:00-14:00 | 1850 | 0.785 | 76.8% | 19.9% |
| 3 W | after 14:00 | 923 | 0.845 | 81.1% | 13.0% |
| 5 W | before 12:00 | 1604 | 0.761 | 74.9% | 22.8% |
| 5 W | 12:00-14:00 | 1394 | 0.831 | 81.9% | 16.0% |
| 5 W | after 14:00 | 857 | 0.899 | 88.9% | 9.3% |
| 8 W | before 12:00 | 806 | 0.808 | 79.8% | 18.4% |
| 8 W | 12:00-14:00 | 889 | 0.880 | 87.0% | 11.4% |
| 8 W | after 14:00 | 707 | 0.938 | 93.5% | 5.8% |

## 6. Real-chain check (v31 positions on the days with chain snapshots)

The same spread on the real 10-point strike grid; its REAL mid at the flip against the modelled one. A flip whose strikes are no longer in the snapshot (more than ~80 points from the money) cannot be priced and is counted as "no quote".

| flip | flips on chain days | priced | no quote | real worth at the flip (mean, fraction of W) | model (VXN sigma) | model (chain's own sigma) | model minus real | exit at REAL mid: $ / trade | hold: $ / trade | exit better on |
|---|---|---|---|---|---|---|---|---|---|---|
| state lost (any 5m close) | 97 | 40 | 57 | 0.388 | 0.372 | 0.381 | -0.016 | -$212 | -$269 | 26 of 40 |
| opposite state (any 5m close) | 15 | 3 | 12 | 0.153 | 0.217 | 0.158 | 0.064 | -$642 | -$810 | 2 of 3 |

Chain days: 34. Bull positions 55, bear 57.

### 6b. Real chains: every 20-wide that was 1+ width in the money, 10:00-15:30

What the market charged for it (real mid), what the model says, and what it paid at the close. The same spread appears on many snapshots, so read the day counts, not the row counts.

| the market priced it at | snapshot-spreads | days | mean real mid | mean model worth | mean paid at the close | selling at the real mid instead of holding: $ / spread (mean of day means) | days where selling was better |
|---|---|---|---|---|---|---|---|
| priced under 0.80 W | 32927 | 60 | 0.646 | 0.657 | 0.647 | -$7 | 33 of 60 |
| priced 0.80-0.90 W | 3929 | 56 | 0.840 | 0.777 | 0.825 | $95 | 27 of 56 |
| priced 0.90-0.95 W | 762 | 44 | 0.922 | 0.828 | 0.907 | $110 | 16 of 44 |
| priced 0.95 W or more | 417 | 30 | 0.973 | 0.853 | 0.911 | $128 | 10 of 30 |
