# Covers on state flips (40-wide, NDX)

Generated 2026-12-08. 2364 days (2016-12-16 .. 2026-11-25). Entries are the engine's v30 / v31 / v32 rules on the research data. Pairs "a / b" are 2016-22 / 2023-26. $ per one spread at today's index level (1 W = $4,000).

## 1. What a flip looks like

"adverse move" = how far the price has gone against the position when the flip is read, in widths. "worth" = the spread's modelled mid at that moment as a fraction of its width (it cost 0.47-0.53).

| strategy | flip | positions | flip happens | median minutes after entry | median clock time | median adverse move (W) | median worth at the flip | held to the close anyway: win % | $ / trade |
|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | state lost (any 5m close) | 3346 | 32.6% | 60 | 13:00 | 2.10 | 0.17 | 27.5 | -$928 |
| v30 (persistence, 3 markers) | opposite state (any 5m close) | 3346 | 3.6% | 120 | 13:45 | 4.57 | 0.02 | 13.2 | -$1,469 |
| v30 (persistence, 3 markers) | opposite state, 3 closes in a row | 3346 | 2.5% | 125 | 13:30 | 5.64 | 0.01 | 12.2 | -$1,490 |
| v30 (persistence, 3 markers) | state lost (30-min looks) | 3346 | 28.1% | 90 | 13:30 | 2.62 | 0.10 | 23.3 | -$1,095 |
| v30 (persistence, 3 markers) | opposite state (30-min looks) | 3346 | 3.1% | 150 | 14:00 | 5.91 | 0.00 | 9.6 | -$1,606 |
| v30 (persistence, 3 markers) | opposite state, 2 looks in a row | 3346 | 1.9% | 180 | 14:30 | 6.26 | 0.01 | 7.9 | -$1,660 |
| v31 (plain, 7 markers) | state lost (any 5m close) | 9170 | 45.0% | 35 | 11:40 | 1.70 | 0.27 | 31.9 | -$743 |
| v31 (plain, 7 markers) | opposite state (any 5m close) | 9170 | 5.5% | 95 | 12:35 | 4.33 | 0.06 | 14.7 | -$1,421 |
| v31 (plain, 7 markers) | opposite state, 3 closes in a row | 9170 | 4.2% | 110 | 12:45 | 5.16 | 0.04 | 10.9 | -$1,563 |
| v31 (plain, 7 markers) | state lost (30-min looks) | 9170 | 39.4% | 60 | 12:00 | 2.27 | 0.18 | 26.7 | -$946 |
| v31 (plain, 7 markers) | opposite state (30-min looks) | 9170 | 4.8% | 120 | 13:00 | 5.04 | 0.03 | 10.5 | -$1,584 |
| v31 (plain, 7 markers) | opposite state, 2 looks in a row | 9170 | 3.4% | 150 | 13:30 | 5.65 | 0.02 | 9.0 | -$1,638 |
| v32 (themes, 7 markers) | state lost (any 5m close) | 6224 | 48.1% | 25 | 11:55 | 1.48 | 0.29 | 38.4 | -$487 |
| v32 (themes, 7 markers) | opposite state (any 5m close) | 6224 | 5.3% | 90 | 13:00 | 4.22 | 0.05 | 19.4 | -$1,237 |
| v32 (themes, 7 markers) | opposite state, 3 closes in a row | 6224 | 3.8% | 110 | 13:15 | 5.01 | 0.03 | 15.0 | -$1,412 |
| v32 (themes, 7 markers) | state lost (30-min looks) | 6224 | 42.5% | 60 | 12:30 | 2.08 | 0.20 | 33.8 | -$667 |
| v32 (themes, 7 markers) | opposite state (30-min looks) | 6224 | 4.4% | 120 | 13:30 | 5.01 | 0.02 | 13.1 | -$1,481 |
| v32 (themes, 7 markers) | opposite state, 2 looks in a row | 6224 | 2.9% | 150 | 14:00 | 5.54 | 0.02 | 13.1 | -$1,476 |

### 1b. Positions that never flip vs positions that do (held to the close)

| strategy | flip | never flipped: positions | win % | $ / trade | flipped: positions | win % | $ / trade |
|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | state lost (any 5m close) | 2255 | 72.2 | $857 | 1091 | 27.5 | -$928 |
| v30 (persistence, 3 markers) | opposite state (any 5m close) | 3225 | 59.3 | $341 | 121 | 13.2 | -$1,469 |
| v31 (plain, 7 markers) | state lost (any 5m close) | 5039 | 76.3 | $1,018 | 4131 | 31.9 | -$743 |
| v31 (plain, 7 markers) | opposite state (any 5m close) | 8666 | 58.7 | $320 | 504 | 14.7 | -$1,421 |
| v32 (themes, 7 markers) | state lost (any 5m close) | 3231 | 77.1 | $1,066 | 2993 | 38.4 | -$487 |
| v32 (themes, 7 markers) | opposite state (any 5m close) | 5894 | 60.7 | $406 | 330 | 19.4 | -$1,237 |

## 2. From the flip onward — does the move continue?

Flipped positions only. "continues against" = the day closes further against the position than the flip price (no option model: it is the win rate of the opposite spread centred on the flip price). "hold from here" = what holding earned AFTER the flip: the spread's payoff at the close minus its modelled worth at the flip. Negative = exiting at the flip was better.

| strategy | flip | flipped positions | continues against % | opposite spread at the flip: $ / trade | hold from here: $ / trade | spread ends worth more than at the flip % |
|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | state lost (any 5m close) | 668 / 423 | 48.5 / 48.5 | -$36 / -$52 | $304 / $387 | 29.2 / 30.7 |
| v30 (persistence, 3 markers) | opposite state (any 5m close) | 73 / 48 | 49.3 / 45.8 | $65 / -$196 | $270 / $217 | 13.7 / 14.6 |
| v30 (persistence, 3 markers) | opposite state, 3 closes in a row | 48 / 34 | 54.2 / 32.4 | $194 / -$564 | $319 / $141 | 14.6 / 11.8 |
| v30 (persistence, 3 markers) | state lost (30-min looks) | 560 / 380 | 49.5 / 46.8 | -$23 / -$135 | $286 / $467 | 24.5 / 28.7 |
| v30 (persistence, 3 markers) | opposite state (30-min looks) | 62 / 42 | 56.5 / 40.5 | $286 / -$533 | $236 / $104 | 11.3 / 9.5 |
| v30 (persistence, 3 markers) | opposite state, 2 looks in a row | 41 / 22 | 58.5 / 40.9 | $430 / -$259 | $216 / $166 | 9.8 / 9.1 |
| v31 (plain, 7 markers) | state lost (any 5m close) | 2502 / 1629 | 48.4 / 47.6 | -$41 / -$71 | $292 / $280 | 34.6 / 33.9 |
| v31 (plain, 7 markers) | opposite state (any 5m close) | 297 / 207 | 49.8 / 45.4 | $36 / -$180 | $270 / $76 | 16.8 / 15.0 |
| v31 (plain, 7 markers) | opposite state, 3 closes in a row | 220 / 167 | 54.1 / 37.1 | $168 / -$435 | $220 / $18 | 13.6 / 12.0 |
| v31 (plain, 7 markers) | state lost (30-min looks) | 2148 / 1461 | 49.6 / 46.7 | -$6 / -$112 | $300 / $347 | 29.4 / 30.1 |
| v31 (plain, 7 markers) | opposite state (30-min looks) | 254 / 186 | 55.9 / 42.5 | $272 / -$394 | $206 / -$8 | 13.0 / 11.3 |
| v31 (plain, 7 markers) | opposite state, 2 looks in a row | 184 / 127 | 58.7 / 41.7 | $413 / -$288 | $181 / $115 | 10.9 / 11.8 |
| v32 (themes, 7 markers) | state lost (any 5m close) | 1829 / 1164 | 46.2 / 43.9 | -$130 / -$226 | $400 / $388 | 40.3 / 39.5 |
| v32 (themes, 7 markers) | opposite state (any 5m close) | 204 / 126 | 43.6 / 42.9 | -$216 / -$252 | $425 / $165 | 22.5 / 18.3 |
| v32 (themes, 7 markers) | opposite state, 3 closes in a row | 139 / 95 | 44.6 / 33.7 | -$195 / -$555 | $335 / $83 | 18.7 / 14.7 |
| v32 (themes, 7 markers) | state lost (30-min looks) | 1596 / 1052 | 46.1 / 43.9 | -$129 / -$250 | $410 / $461 | 36.0 / 36.5 |
| v32 (themes, 7 markers) | opposite state (30-min looks) | 167 / 107 | 49.1 / 41.1 | $24 / -$496 | $268 / $71 | 16.2 / 13.1 |
| v32 (themes, 7 markers) | opposite state, 2 looks in a row | 116 / 67 | 51.7 / 43.3 | $185 / -$177 | $346 / $54 | 17.2 / 10.4 |

## 3. The books

Every position of the strategy, with the rule applied to those that flip.

| strategy | rule | trades | win % | $ / trade | $ / trade 2016-22 / 2023-26 | $ / day | total | max drawdown | worst day | traded days positive | years positive |
|---|---|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | hold to the close | 3346 | 57.7 | $275 | $257 / $301 | $389 | $920,710 | -$65,327 | -$6,300 | 54.7 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when state lost (any 5m close) | 3346 | 48.7 | $165 | $154 / $182 | $234 | $553,681 | -$80,492 | -$6,300 | 45.1 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state (any 5m close) | 3346 | 57.2 | $266 | $247 / $294 | $377 | $890,598 | -$65,290 | -$6,300 | 54.2 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state, 3 closes in a row | 3346 | 57.4 | $269 | $249 / $298 | $381 | $900,600 | -$65,298 | -$6,300 | 54.3 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when state lost (30-min looks) | 3346 | 51.1 | $174 | $176 / $172 | $247 | $583,157 | -$71,476 | -$6,300 | 47.1 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state (30-min looks) | 3346 | 57.4 | $269 | $250 / $298 | $381 | $901,715 | -$65,301 | -$6,300 | 54.4 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state, 2 looks in a row | 3346 | 57.5 | $271 | $253 / $298 | $384 | $908,198 | -$65,324 | -$6,300 | 54.6 | 9 / 11 |
| v30 (persistence, 3 markers) | FLY (sell the next spread) when the state is lost (any close) | 3346 | 52.5 | $180 | $162 / $207 | $255 | $602,760 | -$89,606 | -$6,300 | 49.5 | 9 / 11 |
| v30 (persistence, 3 markers) | FLY when opposite state (any close) | 3346 | 57.3 | $267 | $249 / $293 | $378 | $894,311 | -$65,320 | -$6,300 | 54.3 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 3346 | 57.8 | $274 | $259 / $294 | $387 | $916,015 | -$67,718 | -$12,120 | 55.2 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE when opposite state, 3 closes | 3346 | 57.9 | $272 | $262 / $287 | $385 | $910,875 | -$67,576 | -$12,120 | 55.2 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE when opposite, 2 looks in a row | 3346 | 58.0 | $279 | $266 / $297 | $395 | $932,636 | -$69,447 | -$12,120 | 55.3 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT + REVERSE when opposite state (any close) | 3346 | 58.5 | $265 | $249 / $287 | $375 | $885,902 | -$67,681 | -$12,120 | 55.4 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 3346 | 58.2 | $275 | $261 / $294 | $389 | $920,124 | -$69,444 | -$12,120 | 55.4 | 9 / 11 |
| v30 (persistence, 3 markers) | price stop: EXIT once 1 W against (any close) | 3346 | 35.8 | $10 | $5 / $16 | $14 | $32,437 | -$105,710 | -$6,300 | 41.2 | 6 / 11 |
| v30 (persistence, 3 markers) | price stop: EXIT once 2 W against | 3346 | 46.6 | $70 | $55 / $93 | $99 | $234,778 | -$123,285 | -$6,300 | 45.9 | 7 / 11 |
| v30 (persistence, 3 markers) | take profit: EXIT once the spread is worth 0.90 W | 3346 | 63.7 | $383 | $376 / $394 | $543 | $1,283,171 | -$32,556 | -$6,300 | 59.4 | 10 / 11 |
| v30 (persistence, 3 markers) | take profit: EXIT once worth 0.95 W | 3346 | 61.8 | $384 | $366 / $409 | $544 | $1,285,199 | -$39,950 | -$6,300 | 58.4 | 10 / 11 |
| v31 (plain, 7 markers) | hold to the close | 9170 | 56.3 | $224 | $217 / $236 | $871 | $2,058,641 | -$152,084 | -$14,720 | 49.8 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when state lost (any 5m close) | 9170 | 41.9 | $95 | $82 / $114 | $369 | $871,656 | -$241,562 | -$14,720 | 36.7 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state (any 5m close) | 9170 | 55.5 | $214 | $202 / $231 | $830 | $1,962,843 | -$162,691 | -$14,720 | 49.3 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state, 3 closes in a row | 9170 | 55.8 | $219 | $208 / $235 | $849 | $2,007,300 | -$151,396 | -$14,720 | 49.7 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when state lost (30-min looks) | 9170 | 45.8 | $99 | $98 / $101 | $384 | $907,703 | -$204,182 | -$14,720 | 38.6 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state (30-min looks) | 9170 | 55.8 | $219 | $207 / $236 | $849 | $2,007,800 | -$154,195 | -$14,720 | 49.6 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state, 2 looks in a row | 9170 | 56.0 | $219 | $211 / $232 | $851 | $2,010,668 | -$151,771 | -$14,720 | 49.8 | 9 / 11 |
| v31 (plain, 7 markers) | FLY (sell the next spread) when the state is lost (any close) | 9170 | 47.5 | $100 | $76 / $134 | $387 | $915,581 | -$250,380 | -$14,720 | 43.0 | 9 / 11 |
| v31 (plain, 7 markers) | FLY when opposite state (any close) | 9170 | 55.7 | $213 | $201 / $230 | $826 | $1,953,677 | -$163,689 | -$14,720 | 49.5 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 9170 | 56.2 | $222 | $219 / $226 | $860 | $2,031,976 | -$160,206 | -$28,300 | 51.1 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE when opposite state, 3 closes | 9170 | 56.4 | $221 | $224 / $216 | $856 | $2,023,066 | -$167,138 | -$28,300 | 51.0 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE when opposite, 2 looks in a row | 9170 | 56.6 | $229 | $231 / $226 | $887 | $2,097,975 | -$163,633 | -$28,300 | 50.7 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT + REVERSE when opposite state (any close) | 9170 | 57.6 | $211 | $204 / $221 | $819 | $1,936,178 | -$177,674 | -$28,300 | 50.6 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 9170 | 57.3 | $224 | $225 / $222 | $867 | $2,050,002 | -$163,320 | -$28,300 | 50.7 | 9 / 11 |
| v31 (plain, 7 markers) | price stop: EXIT once 1 W against (any close) | 9170 | 33.0 | -$7 | -$9 / -$4 | -$28 | -$65,979 | -$321,578 | -$13,587 | 36.1 | 3 / 11 |
| v31 (plain, 7 markers) | price stop: EXIT once 2 W against | 9170 | 43.5 | $22 | $18 / $26 | $84 | $197,596 | -$330,451 | -$14,720 | 41.2 | 6 / 11 |
| v31 (plain, 7 markers) | take profit: EXIT once the spread is worth 0.90 W | 9170 | 62.2 | $318 | $321 / $314 | $1,235 | $2,918,385 | -$91,950 | -$14,720 | 53.1 | 10 / 11 |
| v31 (plain, 7 markers) | take profit: EXIT once worth 0.95 W | 9170 | 60.4 | $327 | $325 / $329 | $1,268 | $2,998,198 | -$97,560 | -$14,720 | 52.5 | 10 / 11 |
| v32 (themes, 7 markers) | hold to the close | 6224 | 58.5 | $319 | $319 / $318 | $839 | $1,984,370 | -$84,771 | -$14,720 | 55.3 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when state lost (any 5m close) | 6224 | 44.2 | $129 | $122 / $139 | $339 | $800,912 | -$133,073 | -$14,720 | 41.1 | 9 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state (any 5m close) | 6224 | 57.6 | $302 | $296 / $310 | $794 | $1,876,888 | -$84,631 | -$14,720 | 54.5 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state, 3 closes in a row | 6224 | 58.0 | $310 | $307 / $315 | $816 | $1,929,838 | -$84,660 | -$14,720 | 55.0 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when state lost (30-min looks) | 6224 | 47.8 | $136 | $143 / $125 | $357 | $843,808 | -$123,487 | -$14,720 | 43.6 | 8 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state (30-min looks) | 6224 | 58.0 | $310 | $307 / $315 | $817 | $1,931,986 | -$84,670 | -$14,720 | 54.9 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state, 2 looks in a row | 6224 | 58.2 | $312 | $309 / $317 | $821 | $1,940,541 | -$84,758 | -$14,720 | 55.0 | 11 / 11 |
| v32 (themes, 7 markers) | FLY (sell the next spread) when the state is lost (any close) | 6224 | 47.1 | $132 | $121 / $147 | $346 | $818,799 | -$102,169 | -$14,720 | 46.7 | 9 / 11 |
| v32 (themes, 7 markers) | FLY when opposite state (any close) | 6224 | 57.7 | $299 | $293 / $307 | $787 | $1,861,209 | -$84,742 | -$14,720 | 54.5 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 6224 | 58.0 | $307 | $308 / $305 | $807 | $1,908,576 | -$90,743 | -$28,300 | 55.6 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE when opposite state, 3 closes | 6224 | 58.3 | $306 | $312 / $297 | $806 | $1,904,547 | -$90,389 | -$28,300 | 55.6 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE when opposite, 2 looks in a row | 6224 | 58.6 | $320 | $325 / $313 | $843 | $1,994,008 | -$95,071 | -$20,180 | 55.5 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT + REVERSE when opposite state (any close) | 6224 | 59.2 | $289 | $284 / $297 | $762 | $1,801,094 | -$90,603 | -$28,259 | 56.0 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 6224 | 59.1 | $313 | $314 / $312 | $825 | $1,950,179 | -$95,058 | -$20,137 | 56.0 | 11 / 11 |
| v32 (themes, 7 markers) | price stop: EXIT once 1 W against (any close) | 6224 | 33.3 | $3 | $8 / -$3 | $9 | $21,247 | -$167,744 | -$12,717 | 40.5 | 5 / 11 |
| v32 (themes, 7 markers) | price stop: EXIT once 2 W against | 6224 | 44.3 | $58 | $70 / $41 | $153 | $362,166 | -$119,420 | -$14,639 | 46.6 | 7 / 11 |
| v32 (themes, 7 markers) | take profit: EXIT once the spread is worth 0.90 W | 6224 | 64.7 | $423 | $437 / $402 | $1,114 | $2,633,281 | -$65,282 | -$14,720 | 59.6 | 11 / 11 |
| v32 (themes, 7 markers) | take profit: EXIT once worth 0.95 W | 6224 | 63.0 | $435 | $444 / $422 | $1,145 | $2,706,414 | -$68,466 | -$14,720 | 58.9 | 11 / 11 |

### 3b. By year ($ total)

| strategy | rule | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | hold to the close | -$5,135 | $62,987 | -$16,968 | $40,068 | $110,153 | $123,302 | $192,215 | $116,429 | $86,099 | $116,687 | $94,874 |
| v30 (persistence, 3 markers) | EXIT when state lost (any 5m close) | -$12,148 | $16,101 | -$24,326 | $14,905 | $45,938 | $122,311 | $140,439 | $65,464 | $49,303 | $74,778 | $60,916 |
| v30 (persistence, 3 markers) | EXIT when opposite state (any 5m close) | -$5,135 | $62,046 | -$16,688 | $40,861 | $105,263 | $118,963 | $181,614 | $108,596 | $92,158 | $110,747 | $92,172 |
| v30 (persistence, 3 markers) | EXIT when opposite state (30-min looks) | -$5,135 | $61,683 | -$16,843 | $40,068 | $110,802 | $120,181 | $181,252 | $107,103 | $89,426 | $118,110 | $95,067 |
| v30 (persistence, 3 markers) | REVERSE (add the opposite spread) when opposite state (any close) | -$5,135 | $59,360 | -$8,947 | $42,368 | $100,513 | $140,480 | $182,705 | $111,746 | $95,619 | $113,227 | $84,080 |
| v31 (plain, 7 markers) | hold to the close | -$10,632 | $203,004 | -$49,677 | $121,594 | $279,841 | $239,025 | $389,017 | $303,351 | $132,641 | $283,609 | $166,868 |
| v31 (plain, 7 markers) | EXIT when state lost (any 5m close) | -$22,931 | $32,861 | -$114,590 | $31,767 | $68,000 | $251,918 | $194,926 | $108,360 | $66,755 | $118,922 | $135,668 |
| v31 (plain, 7 markers) | EXIT when opposite state (any 5m close) | -$10,632 | $195,610 | -$61,773 | $122,695 | $265,746 | $224,189 | $356,278 | $289,346 | $148,411 | $266,647 | $166,325 |
| v31 (plain, 7 markers) | EXIT when opposite state (30-min looks) | -$10,632 | $198,185 | -$53,921 | $124,375 | $286,565 | $223,225 | $352,018 | $287,624 | $141,528 | $285,427 | $173,406 |
| v31 (plain, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | -$10,632 | $199,804 | -$26,801 | $124,611 | $251,947 | $284,980 | $358,916 | $304,249 | $151,141 | $276,542 | $117,219 |
| v32 (themes, 7 markers) | hold to the close | $14,577 | $140,653 | $94,843 | $193,787 | $267,218 | $136,394 | $336,829 | $304,619 | $120,908 | $172,723 | $201,819 |
| v32 (themes, 7 markers) | EXIT when state lost (any 5m close) | -$5,357 | -$18,016 | $21,367 | $49,972 | $94,221 | $124,193 | $185,779 | $150,686 | $26,045 | $42,224 | $129,797 |
| v32 (themes, 7 markers) | EXIT when opposite state (any 5m close) | $14,577 | $133,161 | $85,458 | $193,459 | $245,946 | $113,437 | $311,554 | $299,380 | $128,866 | $146,220 | $204,830 |
| v32 (themes, 7 markers) | EXIT when opposite state (30-min looks) | $14,577 | $132,737 | $95,918 | $195,243 | $270,271 | $120,549 | $310,262 | $298,580 | $125,467 | $165,495 | $202,886 |
| v32 (themes, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | $14,577 | $139,899 | $107,269 | $190,867 | $220,903 | $153,572 | $313,161 | $298,769 | $139,238 | $145,125 | $185,196 |

## 4. Where the exit helps and where it costs

EXIT when the state is lost (any 5m close), by the clock time of the flip. "exit minus hold" per flipped position; positive = exiting was better.

| strategy | flip before 11:00 | 11:00-12:30 | 12:30-14:00 | after 14:00 |
|---|---|---|---|---|
| v30 (persistence, 3 markers) | -$443 / -$765 (145) | -$392 / -$77 (340) | -$86 / -$361 (330) | -$361 / -$656 (276) |
| v31 (plain, 7 markers) | -$298 / -$329 (1390) | -$417 / -$72 (1285) | -$69 / -$264 (839) | -$304 / -$632 (617) |
| v32 (themes, 7 markers) | -$365 / -$553 (718) | -$482 / -$229 (1213) | -$288 / -$325 (703) | -$409 / -$725 (359) |

And by how far the price had moved against the position at the flip (widths):

| strategy | under 0.5 W | 0.5-1 W | 1-2 W | 2 W or more |
|---|---|---|---|---|
| v30 (persistence, 3 markers) | -$238 / $325 (82) | -$431 / -$569 (160) | -$245 / -$290 (282) | -$312 / -$482 (567) |
| v31 (plain, 7 markers) | -$234 / $245 (433) | -$161 / -$363 (735) | -$253 / -$189 (1205) | -$386 / -$444 (1758) |
| v32 (themes, 7 markers) | -$347 / -$153 (666) | -$236 / -$524 (453) | -$396 / -$303 (712) | -$497 / -$530 (1162) |

## 5. Taking profit — what a spread "worth 0.90 W" goes on to pay

v31 positions. The take-profit rows in section 3 sell at the MODELLED worth. If the spread then pays less than that on average, the rule's gain is the model pricing it too high, not a real edge. Shown at four volatility levels (1 = the VXN-based sigma the rest of this report uses).

| sigma x | sell once worth | positions that get there | median clock time | modelled worth when sold | what it paid at the close if held (2016-22 / 2023-26) | ended at full width | ended worthless |
|---|---|---|---|---|---|---|---|
| 0.8 | 0.90 W | 53.7% | 13:20 | 0.928 | 0.850 (0.847 / 0.856) | 80.6% | 11.7% |
| 0.8 | 0.95 W | 48.5% | 13:35 | 0.964 | 0.872 (0.868 / 0.878) | 83.4% | 10.1% |
| 1 | 0.90 W | 47.9% | 13:40 | 0.924 | 0.876 (0.871 / 0.882) | 83.8% | 9.8% |
| 1 | 0.95 W | 41.9% | 13:55 | 0.963 | 0.901 (0.897 / 0.907) | 87.3% | 7.8% |
| 1.25 | 0.90 W | 41.4% | 13:55 | 0.921 | 0.904 (0.899 / 0.910) | 87.6% | 7.6% |
| 1.25 | 0.95 W | 35.0% | 14:10 | 0.962 | 0.933 (0.930 / 0.938) | 91.5% | 5.5% |
| 1.5 | 0.90 W | 35.7% | 14:05 | 0.920 | 0.930 (0.926 / 0.936) | 91.2% | 5.7% |
| 1.5 | 0.95 W | 29.8% | 14:25 | 0.961 | 0.950 (0.943 / 0.959) | 94.0% | 4.2% |

### 5b. No model: once a spread is k widths in the money, what does it pay if held?

| in the money by | first reached | positions | paid at the close (fraction of W) | ended at full width | ended worthless |
|---|---|---|---|---|---|
| 1 W | before 12:00 | 3433 | 0.694 | 65.5% | 27.2% |
| 1 W | 12:00-14:00 | 2115 | 0.749 | 69.2% | 20.7% |
| 1 W | after 14:00 | 815 | 0.776 | 67.5% | 15.0% |
| 2 W | before 12:00 | 2068 | 0.742 | 71.1% | 23.4% |
| 2 W | 12:00-14:00 | 1581 | 0.812 | 78.2% | 15.9% |
| 2 W | after 14:00 | 897 | 0.884 | 83.8% | 8.9% |
| 3 W | before 12:00 | 1259 | 0.776 | 75.1% | 20.4% |
| 3 W | 12:00-14:00 | 1216 | 0.847 | 82.8% | 13.3% |
| 3 W | after 14:00 | 810 | 0.916 | 90.2% | 7.4% |
| 5 W | before 12:00 | 518 | 0.812 | 79.7% | 17.6% |
| 5 W | 12:00-14:00 | 682 | 0.911 | 89.9% | 7.8% |
| 5 W | after 14:00 | 567 | 0.942 | 93.3% | 4.9% |
| 8 W | before 12:00 | 179 | 0.839 | 82.7% | 15.6% |
| 8 W | 12:00-14:00 | 281 | 0.938 | 93.6% | 5.3% |
| 8 W | after 14:00 | 322 | 0.988 | 97.8% | 0.6% |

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
