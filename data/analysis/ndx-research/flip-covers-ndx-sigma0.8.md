# Covers on state flips (20-wide, NDX, sigma x0.8)

Generated 2026-12-08. 2364 days (2016-12-16 .. 2026-11-25). Entries are the engine's v30 / v31 / v32 rules on the research data. Pairs "a / b" are 2016-22 / 2023-26. $ per one spread at today's index level (1 W = $2,000).

## 1. What a flip looks like

"adverse move" = how far the price has gone against the position when the flip is read, in widths. "worth" = the spread's modelled mid at that moment as a fraction of its width (it cost 0.47-0.53).

| strategy | flip | positions | flip happens | median minutes after entry | median clock time | median adverse move (W) | median worth at the flip | held to the close anyway: win % | $ / trade |
|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | state lost (any 5m close) | 3346 | 32.6% | 60 | 13:00 | 4.19 | 0.12 | 27.5 | -$464 |
| v30 (persistence, 3 markers) | opposite state (any 5m close) | 3346 | 3.6% | 120 | 13:45 | 9.13 | 0.01 | 13.2 | -$740 |
| v30 (persistence, 3 markers) | opposite state, 3 closes in a row | 3346 | 2.5% | 125 | 13:30 | 11.28 | 0.00 | 12.2 | -$753 |
| v30 (persistence, 3 markers) | state lost (30-min looks) | 3346 | 28.1% | 90 | 13:30 | 5.25 | 0.07 | 23.3 | -$547 |
| v30 (persistence, 3 markers) | opposite state (30-min looks) | 3346 | 3.1% | 150 | 14:00 | 11.82 | 0.00 | 9.6 | -$809 |
| v30 (persistence, 3 markers) | opposite state, 2 looks in a row | 3346 | 1.9% | 180 | 14:30 | 12.52 | 0.00 | 7.9 | -$840 |
| v31 (plain, 7 markers) | state lost (any 5m close) | 9170 | 45.0% | 35 | 11:40 | 3.40 | 0.22 | 31.9 | -$372 |
| v31 (plain, 7 markers) | opposite state (any 5m close) | 9170 | 5.5% | 95 | 12:35 | 8.66 | 0.03 | 14.7 | -$713 |
| v31 (plain, 7 markers) | opposite state, 3 closes in a row | 9170 | 4.2% | 110 | 12:45 | 10.32 | 0.02 | 10.9 | -$785 |
| v31 (plain, 7 markers) | state lost (30-min looks) | 9170 | 39.4% | 60 | 12:00 | 4.53 | 0.13 | 26.7 | -$474 |
| v31 (plain, 7 markers) | opposite state (30-min looks) | 9170 | 4.8% | 120 | 13:00 | 10.08 | 0.01 | 10.5 | -$795 |
| v31 (plain, 7 markers) | opposite state, 2 looks in a row | 9170 | 3.4% | 150 | 13:30 | 11.30 | 0.01 | 9.0 | -$822 |
| v32 (themes, 7 markers) | state lost (any 5m close) | 6224 | 48.1% | 25 | 11:55 | 2.95 | 0.25 | 38.5 | -$242 |
| v32 (themes, 7 markers) | opposite state (any 5m close) | 6224 | 5.3% | 90 | 13:00 | 8.45 | 0.03 | 19.4 | -$626 |
| v32 (themes, 7 markers) | opposite state, 3 closes in a row | 6224 | 3.8% | 110 | 13:15 | 10.02 | 0.01 | 15.0 | -$714 |
| v32 (themes, 7 markers) | state lost (30-min looks) | 6224 | 42.5% | 60 | 12:30 | 4.15 | 0.15 | 33.8 | -$332 |
| v32 (themes, 7 markers) | opposite state (30-min looks) | 6224 | 4.4% | 120 | 13:30 | 10.02 | 0.01 | 13.1 | -$748 |
| v32 (themes, 7 markers) | opposite state, 2 looks in a row | 6224 | 2.9% | 150 | 14:00 | 11.08 | 0.00 | 13.1 | -$749 |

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
| v30 (persistence, 3 markers) | state lost (any 5m close) | 668 / 423 | 48.4 / 48.2 | -$25 / -$23 | $219 / $252 | 28.4 / 29.8 |
| v30 (persistence, 3 markers) | opposite state (any 5m close) | 73 / 48 | 49.3 / 45.8 | $18 / -$111 | $158 / $151 | 12.3 / 14.6 |
| v30 (persistence, 3 markers) | opposite state, 3 closes in a row | 48 / 34 | 54.2 / 29.4 | $79 / -$307 | $178 / $109 | 12.5 / 11.8 |
| v30 (persistence, 3 markers) | state lost (30-min looks) | 560 / 380 | 49.3 / 46.8 | -$11 / -$55 | $206 / $289 | 23.8 / 27.1 |
| v30 (persistence, 3 markers) | opposite state (30-min looks) | 62 / 42 | 54.8 / 35.7 | $123 / -$283 | $133 / $84 | 9.7 / 9.5 |
| v30 (persistence, 3 markers) | opposite state, 2 looks in a row | 41 / 22 | 58.5 / 40.9 | $199 / -$168 | $117 / $112 | 7.3 / 9.1 |
| v31 (plain, 7 markers) | state lost (any 5m close) | 2502 / 1629 | 48.2 / 47.6 | -$25 / -$37 | $211 / $204 | 33.7 / 33.0 |
| v31 (plain, 7 markers) | opposite state (any 5m close) | 297 / 207 | 49.8 / 45.4 | $17 / -$101 | $174 / $88 | 16.2 / 14.0 |
| v31 (plain, 7 markers) | opposite state, 3 closes in a row | 220 / 167 | 54.1 / 35.3 | $77 / -$230 | $145 / $54 | 12.7 / 10.2 |
| v31 (plain, 7 markers) | state lost (30-min looks) | 2148 / 1461 | 49.5 / 46.7 | -$2 / -$52 | $215 / $237 | 28.5 / 28.7 |
| v31 (plain, 7 markers) | opposite state (30-min looks) | 254 / 186 | 55.1 / 39.8 | $124 / -$202 | $135 / $39 | 12.2 / 9.7 |
| v31 (plain, 7 markers) | opposite state, 2 looks in a row | 184 / 127 | 58.7 / 41.7 | $199 / -$162 | $117 / $94 | 9.8 / 10.2 |
| v32 (themes, 7 markers) | state lost (any 5m close) | 1829 / 1164 | 46.0 / 43.8 | -$70 / -$115 | $259 / $247 | 39.8 / 39.2 |
| v32 (themes, 7 markers) | opposite state (any 5m close) | 204 / 126 | 43.6 / 42.9 | -$113 / -$148 | $246 / $116 | 21.1 / 17.5 |
| v32 (themes, 7 markers) | opposite state, 3 closes in a row | 139 / 95 | 44.6 / 30.5 | -$111 / -$287 | $198 / $69 | 17.3 / 12.6 |
| v32 (themes, 7 markers) | state lost (30-min looks) | 1596 / 1052 | 46.1 / 43.8 | -$67 / -$118 | $263 / $283 | 35.2 / 35.5 |
| v32 (themes, 7 markers) | opposite state (30-min looks) | 167 / 107 | 49.1 / 40.2 | -$1 / -$247 | $160 / $63 | 15.0 / 11.2 |
| v32 (themes, 7 markers) | opposite state, 2 looks in a row | 116 / 67 | 51.7 / 43.3 | $86 / -$127 | $196 / $45 | 15.5 / 10.4 |

## 3. The books

Every position of the strategy, with the rule applied to those that flip.

| strategy | rule | trades | win % | $ / trade | $ / trade 2016-22 / 2023-26 | $ / day | total | max drawdown | worst day | traded days positive | years positive |
|---|---|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | hold to the close | 3346 | 57.8 | $140 | $132 / $152 | $199 | $470,069 | -$31,776 | -$3,150 | 54.5 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when state lost (any 5m close) | 3346 | 48.9 | $65 | $58 / $75 | $92 | $217,217 | -$55,881 | -$3,150 | 44.8 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state (any 5m close) | 3346 | 57.4 | $135 | $126 / $147 | $191 | $451,267 | -$31,771 | -$3,150 | 54.0 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state, 3 closes in a row | 3346 | 57.5 | $137 | $128 / $150 | $194 | $457,821 | -$31,773 | -$3,150 | 54.1 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when state lost (30-min looks) | 3346 | 51.3 | $73 | $74 / $73 | $104 | $244,989 | -$42,196 | -$3,150 | 46.7 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state (30-min looks) | 3346 | 57.5 | $137 | $128 / $150 | $194 | $458,280 | -$31,773 | -$3,150 | 54.2 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state, 2 looks in a row | 3346 | 57.7 | $138 | $130 / $151 | $196 | $462,790 | -$31,776 | -$3,150 | 54.4 | 9 / 11 |
| v30 (persistence, 3 markers) | FLY (sell the next spread) when the state is lost (any close) | 3346 | 50.9 | $67 | $61 / $75 | $94 | $222,609 | -$47,216 | -$3,150 | 46.9 | 8 / 11 |
| v30 (persistence, 3 markers) | FLY when opposite state (any close) | 3346 | 57.4 | $135 | $126 / $147 | $190 | $450,147 | -$31,774 | -$3,150 | 54.1 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 3346 | 58.0 | $139 | $133 / $149 | $197 | $466,043 | -$33,836 | -$6,060 | 55.0 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE when opposite state, 3 closes | 3346 | 58.0 | $139 | $134 / $145 | $196 | $463,423 | -$33,836 | -$6,060 | 55.0 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE when opposite, 2 looks in a row | 3346 | 58.2 | $142 | $136 / $150 | $201 | $474,547 | -$33,836 | -$6,060 | 55.1 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT + REVERSE when opposite state (any close) | 3346 | 58.7 | $134 | $127 / $143 | $189 | $447,241 | -$33,831 | -$6,060 | 55.1 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 3346 | 58.4 | $140 | $134 / $148 | $198 | $467,269 | -$33,836 | -$6,060 | 55.2 | 9 / 11 |
| v30 (persistence, 3 markers) | price stop: EXIT once 1 W against (any close) | 3346 | 24.9 | -$55 | -$65 / -$41 | -$78 | -$183,356 | -$203,875 | -$3,150 | 34.6 | 1 / 11 |
| v30 (persistence, 3 markers) | price stop: EXIT once 2 W against | 3346 | 36.0 | -$41 | -$43 / -$37 | -$57 | -$135,811 | -$173,837 | -$3,150 | 39.0 | 3 / 11 |
| v30 (persistence, 3 markers) | take profit: EXIT once the spread is worth 0.90 W | 3346 | 65.7 | $223 | $219 / $229 | $316 | $746,934 | -$15,480 | -$3,150 | 60.6 | 10 / 11 |
| v30 (persistence, 3 markers) | take profit: EXIT once worth 0.95 W | 3346 | 64.1 | $233 | $228 / $241 | $330 | $779,914 | -$16,122 | -$3,150 | 60.1 | 10 / 11 |
| v31 (plain, 7 markers) | hold to the close | 9170 | 56.4 | $114 | $110 / $119 | $441 | $1,043,318 | -$76,806 | -$7,360 | 49.7 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when state lost (any 5m close) | 9170 | 42.0 | $20 | $12 / $31 | $77 | $181,810 | -$208,387 | -$7,360 | 36.0 | 7 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state (any 5m close) | 9170 | 55.6 | $106 | $101 / $114 | $412 | $973,362 | -$81,940 | -$7,360 | 49.3 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state, 3 closes in a row | 9170 | 55.9 | $109 | $104 / $117 | $424 | $1,002,462 | -$76,626 | -$7,360 | 49.5 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when state lost (30-min looks) | 9170 | 45.9 | $26 | $24 / $27 | $99 | $234,520 | -$166,620 | -$7,360 | 38.2 | 8 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state (30-min looks) | 9170 | 55.9 | $109 | $104 / $117 | $424 | $1,001,638 | -$78,172 | -$7,360 | 49.5 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state, 2 looks in a row | 9170 | 56.1 | $110 | $106 / $116 | $427 | $1,009,926 | -$76,724 | -$7,360 | 49.6 | 9 / 11 |
| v31 (plain, 7 markers) | FLY (sell the next spread) when the state is lost (any close) | 9170 | 45.0 | $16 | $7 / $28 | $61 | $144,667 | -$212,454 | -$7,360 | 39.1 | 6 / 11 |
| v31 (plain, 7 markers) | FLY when opposite state (any close) | 9170 | 55.7 | $106 | $100 / $114 | $410 | $968,808 | -$84,032 | -$7,360 | 49.3 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 9170 | 56.2 | $112 | $111 / $114 | $435 | $1,027,616 | -$82,776 | -$14,150 | 51.1 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE when opposite state, 3 closes | 9170 | 56.5 | $111 | $113 / $109 | $432 | $1,021,806 | -$84,317 | -$14,150 | 51.0 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE when opposite, 2 looks in a row | 9170 | 56.7 | $116 | $117 / $114 | $448 | $1,059,332 | -$82,236 | -$14,150 | 50.8 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT + REVERSE when opposite state (any close) | 9170 | 57.7 | $104 | $101 / $109 | $405 | $957,660 | -$89,855 | -$14,150 | 50.7 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 9170 | 57.4 | $112 | $113 / $110 | $434 | $1,025,940 | -$82,153 | -$14,150 | 50.7 | 9 / 11 |
| v31 (plain, 7 markers) | price stop: EXIT once 1 W against (any close) | 9170 | 23.4 | -$53 | -$55 / -$51 | -$207 | -$488,912 | -$518,085 | -$5,806 | 30.9 | 0 / 11 |
| v31 (plain, 7 markers) | price stop: EXIT once 2 W against | 9170 | 33.1 | -$53 | -$54 / -$52 | -$205 | -$484,762 | -$546,929 | -$7,024 | 34.8 | 3 / 11 |
| v31 (plain, 7 markers) | take profit: EXIT once the spread is worth 0.90 W | 9170 | 64.3 | $195 | $194 / $195 | $755 | $1,784,322 | -$38,848 | -$7,360 | 55.0 | 10 / 11 |
| v31 (plain, 7 markers) | take profit: EXIT once worth 0.95 W | 9170 | 62.5 | $201 | $200 / $201 | $779 | $1,840,566 | -$42,977 | -$7,360 | 53.8 | 10 / 11 |
| v32 (themes, 7 markers) | hold to the close | 6224 | 58.6 | $162 | $162 / $161 | $425 | $1,005,189 | -$41,941 | -$7,360 | 55.1 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when state lost (any 5m close) | 6224 | 44.3 | $39 | $35 / $46 | $104 | $244,857 | -$86,671 | -$7,360 | 40.4 | 7 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state (any 5m close) | 6224 | 57.7 | $151 | $149 / $155 | $398 | $940,338 | -$41,922 | -$7,360 | 54.3 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state, 3 closes in a row | 6224 | 58.1 | $156 | $155 / $158 | $411 | $971,041 | -$41,927 | -$7,360 | 54.7 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when state lost (30-min looks) | 6224 | 47.8 | $46 | $49 / $42 | $122 | $287,545 | -$78,754 | -$7,360 | 43.0 | 6 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state (30-min looks) | 6224 | 58.1 | $156 | $155 / $158 | $411 | $971,672 | -$41,928 | -$7,360 | 54.7 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state, 2 looks in a row | 6224 | 58.3 | $157 | $156 / $159 | $414 | $979,459 | -$41,940 | -$7,360 | 54.7 | 11 / 11 |
| v32 (themes, 7 markers) | FLY (sell the next spread) when the state is lost (any close) | 6224 | 45.1 | $33 | $29 / $39 | $87 | $206,001 | -$70,733 | -$7,360 | 43.6 | 7 / 11 |
| v32 (themes, 7 markers) | FLY when opposite state (any close) | 6224 | 57.7 | $150 | $147 / $154 | $395 | $932,919 | -$41,934 | -$7,360 | 54.2 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 6224 | 58.1 | $155 | $156 / $153 | $408 | $963,552 | -$47,091 | -$14,150 | 55.4 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE when opposite state, 3 closes | 6224 | 58.4 | $155 | $158 / $150 | $407 | $962,431 | -$47,091 | -$14,150 | 55.3 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE when opposite, 2 looks in a row | 6224 | 58.7 | $162 | $165 / $157 | $426 | $1,006,636 | -$47,091 | -$10,090 | 55.3 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT + REVERSE when opposite state (any close) | 6224 | 59.4 | $144 | $142 / $147 | $380 | $898,701 | -$47,072 | -$14,146 | 55.9 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 6224 | 59.2 | $158 | $159 / $156 | $415 | $980,907 | -$47,090 | -$10,084 | 55.7 | 11 / 11 |
| v32 (themes, 7 markers) | price stop: EXIT once 1 W against (any close) | 6224 | 23.9 | -$49 | -$49 / -$49 | -$130 | -$306,719 | -$328,896 | -$5,701 | 35.5 | 1 / 11 |
| v32 (themes, 7 markers) | price stop: EXIT once 2 W against | 6224 | 33.4 | -$47 | -$45 / -$50 | -$124 | -$292,974 | -$354,994 | -$6,732 | 38.8 | 3 / 11 |
| v32 (themes, 7 markers) | take profit: EXIT once the spread is worth 0.90 W | 6224 | 66.7 | $245 | $251 / $237 | $646 | $1,526,798 | -$32,400 | -$7,360 | 61.2 | 11 / 11 |
| v32 (themes, 7 markers) | take profit: EXIT once worth 0.95 W | 6224 | 65.0 | $253 | $260 / $244 | $666 | $1,575,543 | -$32,349 | -$7,360 | 60.2 | 11 / 11 |

### 3b. By year ($ total)

| strategy | rule | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | hold to the close | -$3,775 | $32,463 | -$5,248 | $21,736 | $54,594 | $63,678 | $96,960 | $58,778 | $41,027 | $62,713 | $47,143 |
| v30 (persistence, 3 markers) | EXIT when state lost (any 5m close) | -$6,851 | $2,494 | -$17,490 | $1,467 | $15,524 | $55,245 | $63,920 | $27,873 | $14,046 | $34,764 | $26,224 |
| v30 (persistence, 3 markers) | EXIT when opposite state (any 5m close) | -$3,775 | $31,916 | -$5,184 | $21,965 | $51,659 | $60,812 | $91,449 | $54,120 | $43,668 | $59,387 | $45,251 |
| v30 (persistence, 3 markers) | EXIT when opposite state (30-min looks) | -$3,775 | $31,785 | -$5,228 | $21,736 | $54,771 | $61,586 | $91,289 | $53,439 | $42,599 | $63,238 | $46,839 |
| v30 (persistence, 3 markers) | REVERSE (add the opposite spread) when opposite state (any close) | -$3,775 | $30,181 | -$1,957 | $22,886 | $49,774 | $72,186 | $92,390 | $57,106 | $45,787 | $60,983 | $40,480 |
| v31 (plain, 7 markers) | hold to the close | -$6,787 | $104,438 | -$21,488 | $61,454 | $139,695 | $121,436 | $196,309 | $151,898 | $67,073 | $146,930 | $82,361 |
| v31 (plain, 7 markers) | EXIT when state lost (any 5m close) | -$12,930 | -$4,755 | -$80,949 | -$10,696 | $6,813 | $99,879 | $68,777 | $27,387 | $3,444 | $37,310 | $47,531 |
| v31 (plain, 7 markers) | EXIT when opposite state (any 5m close) | -$6,787 | $99,687 | -$29,433 | $61,031 | $130,050 | $110,537 | $178,296 | $143,196 | $72,283 | $136,539 | $77,963 |
| v31 (plain, 7 markers) | EXIT when opposite state (30-min looks) | -$6,787 | $101,393 | -$25,056 | $62,310 | $141,917 | $110,627 | $176,256 | $142,698 | $69,564 | $146,629 | $82,088 |
| v31 (plain, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | -$6,787 | $102,122 | -$9,222 | $62,600 | $125,325 | $144,171 | $181,998 | $153,895 | $76,323 | $144,350 | $52,841 |
| v32 (themes, 7 markers) | hold to the close | $7,447 | $71,253 | $51,847 | $97,435 | $133,572 | $69,942 | $169,419 | $152,694 | $61,367 | $90,241 | $99,973 |
| v32 (themes, 7 markers) | EXIT when state lost (any 5m close) | -$3,935 | -$24,600 | -$3,250 | $7,811 | $32,633 | $45,330 | $73,968 | $61,362 | -$3,842 | $7,192 | $52,187 |
| v32 (themes, 7 markers) | EXIT when opposite state (any 5m close) | $7,447 | $67,366 | $46,318 | $96,614 | $121,350 | $56,103 | $155,488 | $149,247 | $64,887 | $75,336 | $100,181 |
| v32 (themes, 7 markers) | EXIT when opposite state (30-min looks) | $7,447 | $67,337 | $52,085 | $97,923 | $134,526 | $59,984 | $154,859 | $148,840 | $63,551 | $85,843 | $99,277 |
| v32 (themes, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | $7,447 | $68,939 | $58,640 | $95,975 | $109,992 | $78,450 | $158,512 | $150,525 | $70,217 | $76,591 | $88,265 |

## 4. Where the exit helps and where it costs

EXIT when the state is lost (any 5m close), by the clock time of the flip. "exit minus hold" per flipped position; positive = exiting was better.

| strategy | flip before 11:00 | 11:00-12:30 | 12:30-14:00 | after 14:00 |
|---|---|---|---|---|
| v30 (persistence, 3 markers) | -$295 / -$441 (145) | -$274 / -$110 (340) | -$112 / -$239 (330) | -$226 / -$372 (276) |
| v31 (plain, 7 markers) | -$215 / -$235 (1390) | -$281 / -$105 (1285) | -$103 / -$193 (839) | -$199 / -$358 (617) |
| v32 (themes, 7 markers) | -$253 / -$343 (718) | -$297 / -$167 (1213) | -$200 / -$212 (703) | -$254 / -$400 (359) |

And by how far the price had moved against the position at the flip (widths):

| strategy | under 0.5 W | 0.5-1 W | 1-2 W | 2 W or more |
|---|---|---|---|---|
| v30 (persistence, 3 markers) | -$170 / $118 (26) | -$145 / $134 (56) | -$300 / -$349 (160) | -$211 / -$272 (849) |
| v31 (plain, 7 markers) | -$52 / $240 (132) | -$195 / $51 (301) | -$148 / -$239 (735) | -$237 / -$239 (2963) |
| v32 (themes, 7 markers) | -$139 / -$124 (444) | -$294 / -$8 (222) | -$183 / -$316 (453) | -$301 / -$292 (1874) |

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
