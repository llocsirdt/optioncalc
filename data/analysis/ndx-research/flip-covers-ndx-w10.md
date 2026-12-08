# Covers on state flips (10-wide, NDX)

Generated 2026-12-08. 2364 days (2016-12-16 .. 2026-11-25). Entries are the engine's v30 / v31 / v32 rules on the research data. Pairs "a / b" are 2016-22 / 2023-26. $ per one spread at today's index level (1 W = $1,000).

## 1. What a flip looks like

"adverse move" = how far the price has gone against the position when the flip is read, in widths. "worth" = the spread's modelled mid at that moment as a fraction of its width (it cost 0.47-0.53).

| strategy | flip | positions | flip happens | median minutes after entry | median clock time | median adverse move (W) | median worth at the flip | held to the close anyway: win % | $ / trade |
|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | state lost (any 5m close) | 3346 | 32.6% | 60 | 13:00 | 8.38 | 0.17 | 27.5 | -$231 |
| v30 (persistence, 3 markers) | opposite state (any 5m close) | 3346 | 3.6% | 120 | 13:45 | 18.26 | 0.02 | 13.2 | -$370 |
| v30 (persistence, 3 markers) | opposite state, 3 closes in a row | 3346 | 2.5% | 125 | 13:30 | 22.57 | 0.01 | 12.2 | -$377 |
| v30 (persistence, 3 markers) | state lost (30-min looks) | 3346 | 28.1% | 90 | 13:30 | 10.50 | 0.10 | 23.3 | -$273 |
| v30 (persistence, 3 markers) | opposite state (30-min looks) | 3346 | 3.1% | 150 | 14:00 | 23.63 | 0.00 | 9.6 | -$405 |
| v30 (persistence, 3 markers) | opposite state, 2 looks in a row | 3346 | 1.9% | 180 | 14:30 | 25.04 | 0.01 | 7.9 | -$420 |
| v31 (plain, 7 markers) | state lost (any 5m close) | 9170 | 45.0% | 35 | 11:40 | 6.79 | 0.27 | 31.9 | -$187 |
| v31 (plain, 7 markers) | opposite state (any 5m close) | 9170 | 5.5% | 95 | 12:35 | 17.32 | 0.06 | 14.7 | -$356 |
| v31 (plain, 7 markers) | opposite state, 3 closes in a row | 9170 | 4.2% | 110 | 12:45 | 20.64 | 0.04 | 10.9 | -$392 |
| v31 (plain, 7 markers) | state lost (30-min looks) | 9170 | 39.4% | 60 | 12:00 | 9.07 | 0.18 | 26.7 | -$238 |
| v31 (plain, 7 markers) | opposite state (30-min looks) | 9170 | 4.8% | 120 | 13:00 | 20.16 | 0.03 | 10.5 | -$397 |
| v31 (plain, 7 markers) | opposite state, 2 looks in a row | 9170 | 3.4% | 150 | 13:30 | 22.61 | 0.02 | 9.0 | -$411 |
| v32 (themes, 7 markers) | state lost (any 5m close) | 6224 | 48.1% | 25 | 11:55 | 5.90 | 0.29 | 38.5 | -$121 |
| v32 (themes, 7 markers) | opposite state (any 5m close) | 6224 | 5.3% | 90 | 13:00 | 16.89 | 0.05 | 19.4 | -$314 |
| v32 (themes, 7 markers) | opposite state, 3 closes in a row | 6224 | 3.8% | 110 | 13:15 | 20.03 | 0.03 | 15.0 | -$358 |
| v32 (themes, 7 markers) | state lost (30-min looks) | 6224 | 42.5% | 60 | 12:30 | 8.31 | 0.20 | 33.8 | -$166 |
| v32 (themes, 7 markers) | opposite state (30-min looks) | 6224 | 4.4% | 120 | 13:30 | 20.03 | 0.02 | 13.1 | -$375 |
| v32 (themes, 7 markers) | opposite state, 2 looks in a row | 6224 | 2.9% | 150 | 14:00 | 22.15 | 0.02 | 13.1 | -$376 |

### 1b. Positions that never flip vs positions that do (held to the close)

| strategy | flip | never flipped: positions | win % | $ / trade | flipped: positions | win % | $ / trade |
|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | state lost (any 5m close) | 2255 | 72.6 | $217 | 1091 | 27.5 | -$231 |
| v30 (persistence, 3 markers) | opposite state (any 5m close) | 3225 | 59.6 | $88 | 121 | 13.2 | -$370 |
| v31 (plain, 7 markers) | state lost (any 5m close) | 5039 | 76.5 | $256 | 4131 | 31.9 | -$187 |
| v31 (plain, 7 markers) | opposite state (any 5m close) | 8666 | 58.9 | $81 | 504 | 14.7 | -$356 |
| v32 (themes, 7 markers) | state lost (any 5m close) | 3231 | 77.3 | $268 | 2993 | 38.5 | -$121 |
| v32 (themes, 7 markers) | opposite state (any 5m close) | 5894 | 60.8 | $103 | 330 | 19.4 | -$314 |

## 2. From the flip onward — does the move continue?

Flipped positions only. "continues against" = the day closes further against the position than the flip price (no option model: it is the win rate of the opposite spread centred on the flip price). "hold from here" = what holding earned AFTER the flip: the spread's payoff at the close minus its modelled worth at the flip. Negative = exiting at the flip was better.

| strategy | flip | flipped positions | continues against % | opposite spread at the flip: $ / trade | hold from here: $ / trade | spread ends worth more than at the flip % |
|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | state lost (any 5m close) | 668 / 423 | 48.4 / 48.2 | -$10 / -$10 | $78 / $97 | 27.7 / 29.1 |
| v30 (persistence, 3 markers) | opposite state (any 5m close) | 73 / 48 | 49.3 / 45.8 | $3 / -$49 | $64 / $52 | 12.3 / 14.6 |
| v30 (persistence, 3 markers) | opposite state, 3 closes in a row | 48 / 34 | 54.2 / 29.4 | $39 / -$160 | $74 / $32 | 12.5 / 11.8 |
| v30 (persistence, 3 markers) | state lost (30-min looks) | 560 / 380 | 49.3 / 46.8 | -$4 / -$27 | $73 / $117 | 22.5 / 26.6 |
| v30 (persistence, 3 markers) | opposite state (30-min looks) | 62 / 42 | 54.8 / 35.7 | $55 / -$135 | $55 / $24 | 9.7 / 9.5 |
| v30 (persistence, 3 markers) | opposite state, 2 looks in a row | 41 / 22 | 58.5 / 40.9 | $97 / -$90 | $48 / $38 | 7.3 / 9.1 |
| v31 (plain, 7 markers) | state lost (any 5m close) | 2502 / 1629 | 48.2 / 47.6 | -$11 / -$17 | $72 / $69 | 32.9 / 32.0 |
| v31 (plain, 7 markers) | opposite state (any 5m close) | 297 / 207 | 49.8 / 45.4 | $6 / -$47 | $66 / $18 | 15.8 / 13.5 |
| v31 (plain, 7 markers) | opposite state, 3 closes in a row | 220 / 167 | 54.1 / 35.3 | $41 / -$119 | $53 / $3 | 12.3 / 10.2 |
| v31 (plain, 7 markers) | state lost (30-min looks) | 2148 / 1461 | 49.5 / 46.7 | $1 / -$27 | $73 / $85 | 27.5 / 27.8 |
| v31 (plain, 7 markers) | opposite state (30-min looks) | 254 / 186 | 55.1 / 39.8 | $57 / -$99 | $50 / -$3 | 11.8 / 9.1 |
| v31 (plain, 7 markers) | opposite state, 2 looks in a row | 184 / 127 | 58.7 / 41.7 | $99 / -$81 | $43 / $28 | 9.2 / 10.2 |
| v32 (themes, 7 markers) | state lost (any 5m close) | 1829 / 1164 | 46.0 / 43.8 | -$34 / -$57 | $102 / $97 | 39.2 / 38.7 |
| v32 (themes, 7 markers) | opposite state (any 5m close) | 204 / 126 | 43.6 / 42.9 | -$58 / -$72 | $101 / $37 | 20.6 / 17.5 |
| v32 (themes, 7 markers) | opposite state, 3 closes in a row | 139 / 95 | 44.6 / 30.5 | -$53 / -$148 | $79 / $16 | 16.5 / 12.6 |
| v32 (themes, 7 markers) | state lost (30-min looks) | 1596 / 1052 | 46.1 / 43.8 | -$34 / -$59 | $103 / $115 | 34.5 / 34.8 |
| v32 (themes, 7 markers) | opposite state (30-min looks) | 167 / 107 | 49.1 / 40.2 | -$5 / -$115 | $63 / $13 | 14.4 / 11.2 |
| v32 (themes, 7 markers) | opposite state, 2 looks in a row | 116 / 67 | 51.7 / 43.3 | $40 / -$66 | $80 / $6 | 14.7 / 10.4 |

## 3. The books

Every position of the strategy, with the rule applied to those that flip.

| strategy | rule | trades | win % | $ / trade | $ / trade 2016-22 / 2023-26 | $ / day | total | max drawdown | worst day | traded days positive | years positive |
|---|---|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | hold to the close | 3346 | 57.9 | $71 | $66 / $78 | $100 | $237,535 | -$15,545 | -$1,575 | 54.4 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when state lost (any 5m close) | 3346 | 49.0 | $43 | $40 / $48 | $61 | $144,849 | -$18,667 | -$1,575 | 45.0 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state (any 5m close) | 3346 | 57.4 | $69 | $64 / $76 | $97 | $230,360 | -$15,535 | -$1,575 | 54.0 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state, 3 closes in a row | 3346 | 57.6 | $70 | $65 / $77 | $99 | $232,861 | -$15,537 | -$1,575 | 54.0 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when state lost (30-min looks) | 3346 | 51.3 | $45 | $46 / $45 | $64 | $152,199 | -$16,409 | -$1,575 | 46.8 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state (30-min looks) | 3346 | 57.6 | $70 | $65 / $77 | $99 | $233,140 | -$15,538 | -$1,575 | 54.2 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state, 2 looks in a row | 3346 | 57.7 | $70 | $65 / $77 | $99 | $234,742 | -$15,544 | -$1,575 | 54.3 | 9 / 11 |
| v30 (persistence, 3 markers) | FLY (sell the next spread) when the state is lost (any close) | 3346 | 50.1 | $44 | $41 / $48 | $62 | $147,170 | -$17,106 | -$1,575 | 46.7 | 9 / 11 |
| v30 (persistence, 3 markers) | FLY when opposite state (any close) | 3346 | 57.4 | $69 | $64 / $75 | $97 | $229,309 | -$15,538 | -$1,575 | 54.0 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 3346 | 58.1 | $70 | $66 / $76 | $100 | $235,353 | -$16,575 | -$3,030 | 55.0 | 10 / 11 |
| v30 (persistence, 3 markers) | REVERSE when opposite state, 3 closes | 3346 | 58.1 | $70 | $67 / $74 | $99 | $233,979 | -$16,575 | -$3,030 | 54.9 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE when opposite, 2 looks in a row | 3346 | 58.2 | $72 | $68 / $76 | $101 | $239,509 | -$16,575 | -$3,030 | 55.0 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT + REVERSE when opposite state (any close) | 3346 | 58.8 | $68 | $64 / $74 | $97 | $228,179 | -$16,565 | -$3,030 | 55.2 | 10 / 11 |
| v30 (persistence, 3 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 3346 | 58.5 | $71 | $67 / $76 | $100 | $236,716 | -$16,574 | -$3,030 | 55.1 | 9 / 11 |
| v30 (persistence, 3 markers) | price stop: EXIT once 1 W against (any close) | 3346 | 18.5 | -$2 | -$2 / -$3 | -$3 | -$7,961 | -$24,000 | -$1,154 | 31.4 | 4 / 11 |
| v30 (persistence, 3 markers) | price stop: EXIT once 2 W against | 3346 | 24.9 | -$3 | -$7 / $4 | -$4 | -$8,992 | -$31,132 | -$1,575 | 35.8 | 5 / 11 |
| v30 (persistence, 3 markers) | take profit: EXIT once the spread is worth 0.90 W | 3346 | 64.0 | $97 | $95 / $101 | $137 | $325,020 | -$8,295 | -$1,575 | 58.9 | 10 / 11 |
| v30 (persistence, 3 markers) | take profit: EXIT once worth 0.95 W | 3346 | 62.0 | $98 | $93 / $104 | $138 | $326,475 | -$9,916 | -$1,575 | 57.9 | 10 / 11 |
| v31 (plain, 7 markers) | hold to the close | 9170 | 56.4 | $57 | $55 / $60 | $220 | $519,820 | -$38,400 | -$3,680 | 49.2 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when state lost (any 5m close) | 9170 | 42.1 | $25 | $21 / $30 | $96 | $227,805 | -$58,983 | -$3,680 | 36.3 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state (any 5m close) | 9170 | 55.6 | $54 | $51 / $59 | $210 | $496,448 | -$39,901 | -$3,680 | 49.0 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state, 3 closes in a row | 9170 | 56.0 | $55 | $52 / $60 | $215 | $507,500 | -$38,228 | -$3,680 | 49.3 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when state lost (30-min looks) | 9170 | 45.9 | $26 | $25 / $27 | $101 | $238,558 | -$49,921 | -$3,680 | 38.1 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state (30-min looks) | 9170 | 55.9 | $55 | $52 / $60 | $215 | $507,666 | -$38,928 | -$3,680 | 49.2 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state, 2 looks in a row | 9170 | 56.1 | $55 | $53 / $59 | $215 | $508,228 | -$38,322 | -$3,680 | 49.2 | 9 / 11 |
| v31 (plain, 7 markers) | FLY (sell the next spread) when the state is lost (any close) | 9170 | 43.7 | $24 | $20 / $29 | $92 | $217,126 | -$56,819 | -$3,680 | 38.2 | 9 / 11 |
| v31 (plain, 7 markers) | FLY when opposite state (any close) | 9170 | 55.7 | $54 | $51 / $59 | $209 | $494,968 | -$40,066 | -$3,680 | 49.0 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 9170 | 56.3 | $56 | $55 / $57 | $217 | $511,826 | -$41,385 | -$7,075 | 50.7 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE when opposite state, 3 closes | 9170 | 56.5 | $55 | $56 / $55 | $215 | $508,917 | -$41,000 | -$7,075 | 50.6 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE when opposite, 2 looks in a row | 9170 | 56.8 | $58 | $58 / $57 | $223 | $527,704 | -$40,960 | -$7,075 | 50.4 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT + REVERSE when opposite state (any close) | 9170 | 57.9 | $53 | $51 / $56 | $207 | $488,453 | -$43,726 | -$7,075 | 50.3 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 9170 | 57.5 | $56 | $56 / $56 | $218 | $516,112 | -$40,882 | -$7,075 | 50.3 | 9 / 11 |
| v31 (plain, 7 markers) | price stop: EXIT once 1 W against (any close) | 9170 | 17.8 | -$3 | -$2 / -$3 | -$10 | -$23,628 | -$56,559 | -$2,084 | 31.9 | 4 / 11 |
| v31 (plain, 7 markers) | price stop: EXIT once 2 W against | 9170 | 23.4 | -$3 | -$4 / -$1 | -$11 | -$24,988 | -$68,686 | -$2,672 | 32.9 | 3 / 11 |
| v31 (plain, 7 markers) | take profit: EXIT once the spread is worth 0.90 W | 9170 | 62.3 | $79 | $79 / $78 | $306 | $723,924 | -$22,399 | -$3,680 | 52.8 | 10 / 11 |
| v31 (plain, 7 markers) | take profit: EXIT once worth 0.95 W | 9170 | 60.5 | $82 | $81 / $82 | $317 | $748,579 | -$25,114 | -$3,680 | 52.0 | 10 / 11 |
| v32 (themes, 7 markers) | hold to the close | 6224 | 58.6 | $81 | $81 / $81 | $214 | $504,834 | -$20,563 | -$3,680 | 55.1 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when state lost (any 5m close) | 6224 | 44.3 | $33 | $31 / $36 | $87 | $205,822 | -$35,040 | -$3,680 | 40.7 | 9 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state (any 5m close) | 6224 | 57.7 | $77 | $75 / $79 | $203 | $479,559 | -$20,467 | -$3,680 | 54.3 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state, 3 closes in a row | 6224 | 58.1 | $79 | $78 / $81 | $208 | $492,401 | -$20,474 | -$3,680 | 54.8 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when state lost (30-min looks) | 6224 | 47.9 | $35 | $36 / $33 | $92 | $218,468 | -$32,010 | -$3,680 | 43.0 | 8 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state (30-min looks) | 6224 | 58.1 | $79 | $78 / $81 | $209 | $492,979 | -$20,476 | -$3,680 | 54.7 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state, 2 looks in a row | 6224 | 58.3 | $80 | $79 / $81 | $209 | $495,110 | -$20,498 | -$3,680 | 54.7 | 11 / 11 |
| v32 (themes, 7 markers) | FLY (sell the next spread) when the state is lost (any close) | 6224 | 44.6 | $33 | $31 / $36 | $86 | $203,350 | -$27,205 | -$3,680 | 42.8 | 10 / 11 |
| v32 (themes, 7 markers) | FLY when opposite state (any close) | 6224 | 57.7 | $77 | $75 / $79 | $202 | $476,421 | -$20,478 | -$3,680 | 54.3 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 6224 | 58.2 | $78 | $78 / $78 | $205 | $483,850 | -$23,077 | -$7,075 | 55.4 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE when opposite state, 3 closes | 6224 | 58.4 | $78 | $79 / $76 | $204 | $483,411 | -$23,077 | -$7,075 | 55.3 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE when opposite, 2 looks in a row | 6224 | 58.7 | $81 | $82 / $80 | $214 | $505,090 | -$23,077 | -$5,045 | 55.3 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT + REVERSE when opposite state (any close) | 6224 | 59.5 | $74 | $72 / $76 | $194 | $458,575 | -$23,042 | -$7,065 | 56.0 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 6224 | 59.3 | $80 | $80 / $79 | $210 | $495,365 | -$23,073 | -$5,034 | 55.8 | 11 / 11 |
| v32 (themes, 7 markers) | price stop: EXIT once 1 W against (any close) | 6224 | 18.5 | -$1 | $1 / -$4 | -$2 | -$4,849 | -$36,798 | -$1,988 | 35.0 | 7 / 11 |
| v32 (themes, 7 markers) | price stop: EXIT once 2 W against | 6224 | 23.9 | -$1 | -$1 / -$0 | -$2 | -$4,342 | -$37,674 | -$2,620 | 37.7 | 4 / 11 |
| v32 (themes, 7 markers) | take profit: EXIT once the spread is worth 0.90 W | 6224 | 64.9 | $106 | $109 / $101 | $279 | $659,472 | -$16,359 | -$3,680 | 59.3 | 11 / 11 |
| v32 (themes, 7 markers) | take profit: EXIT once worth 0.95 W | 6224 | 63.1 | $109 | $112 / $106 | $288 | $680,897 | -$16,931 | -$3,680 | 58.4 | 11 / 11 |

### 3b. By year ($ total)

| strategy | rule | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | hold to the close | -$2,233 | $16,097 | -$1,376 | $11,035 | $26,660 | $32,206 | $48,316 | $30,226 | $20,203 | $32,764 | $23,636 |
| v30 (persistence, 3 markers) | EXIT when state lost (any 5m close) | -$3,354 | $4,598 | -$4,471 | $4,038 | $10,731 | $32,037 | $35,269 | $17,517 | $10,496 | $21,858 | $16,129 |
| v30 (persistence, 3 markers) | EXIT when opposite state (any 5m close) | -$2,233 | $16,119 | -$1,306 | $11,234 | $25,438 | $31,122 | $45,666 | $28,120 | $21,884 | $31,279 | $23,039 |
| v30 (persistence, 3 markers) | EXIT when opposite state (30-min looks) | -$2,233 | $16,028 | -$1,345 | $11,036 | $26,823 | $31,426 | $45,575 | $27,747 | $21,201 | $33,119 | $23,763 |
| v30 (persistence, 3 markers) | REVERSE (add the opposite spread) when opposite state (any close) | -$2,233 | $14,672 | $2 | $11,610 | $24,250 | $36,379 | $46,217 | $29,980 | $22,583 | $31,899 | $19,994 |
| v31 (plain, 7 markers) | hold to the close | -$3,847 | $52,365 | -$9,886 | $29,318 | $69,037 | $60,199 | $97,454 | $76,110 | $34,353 | $74,684 | $40,032 |
| v31 (plain, 7 markers) | EXIT when state lost (any 5m close) | -$5,998 | $9,236 | -$26,885 | $7,971 | $17,052 | $64,648 | $48,870 | $27,629 | $16,502 | $33,889 | $34,892 |
| v31 (plain, 7 markers) | EXIT when opposite state (any 5m close) | -$3,847 | $51,239 | -$13,287 | $29,615 | $65,513 | $56,490 | $89,269 | $72,759 | $38,175 | $70,525 | $39,997 |
| v31 (plain, 7 markers) | EXIT when opposite state (30-min looks) | -$3,847 | $51,882 | -$11,324 | $30,014 | $70,718 | $56,249 | $88,204 | $72,329 | $36,454 | $75,220 | $41,767 |
| v31 (plain, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | -$3,847 | $50,635 | -$4,305 | $29,753 | $61,852 | $71,324 | $91,038 | $78,413 | $38,978 | $73,589 | $24,394 |
| v32 (themes, 7 markers) | hold to the close | $3,776 | $36,392 | $26,805 | $47,711 | $66,332 | $35,124 | $84,266 | $76,833 | $31,882 | $46,812 | $48,900 |
| v32 (themes, 7 markers) | EXIT when state lost (any 5m close) | -$1,801 | -$5,909 | $7,741 | $12,139 | $24,007 | $31,560 | $46,844 | $37,515 | $7,314 | $13,618 | $32,794 |
| v32 (themes, 7 markers) | EXIT when opposite state (any 5m close) | $3,776 | $35,240 | $24,459 | $47,650 | $61,347 | $29,385 | $77,947 | $75,471 | $34,259 | $40,288 | $49,737 |
| v32 (themes, 7 markers) | EXIT when opposite state (30-min looks) | $3,776 | $35,134 | $27,074 | $48,075 | $67,096 | $31,163 | $77,624 | $75,271 | $33,409 | $45,107 | $49,251 |
| v32 (themes, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | $3,776 | $34,252 | $29,959 | $46,981 | $54,542 | $39,297 | $79,739 | $76,424 | $36,307 | $39,987 | $42,585 |

## 4. Where the exit helps and where it costs

EXIT when the state is lost (any 5m close), by the clock time of the flip. "exit minus hold" per flipped position; positive = exiting was better.

| strategy | flip before 11:00 | 11:00-12:30 | 12:30-14:00 | after 14:00 |
|---|---|---|---|---|
| v30 (persistence, 3 markers) | -$110 / -$187 (145) | -$103 / -$23 (340) | -$22 / -$84 (330) | -$89 / -$168 (276) |
| v31 (plain, 7 markers) | -$73 / -$84 (1390) | -$104 / -$17 (1285) | -$15 / -$59 (839) | -$75 / -$159 (617) |
| v32 (themes, 7 markers) | -$92 / -$135 (718) | -$123 / -$62 (1213) | -$72 / -$78 (703) | -$105 / -$180 (359) |

And by how far the price had moved against the position at the flip (widths):

| strategy | under 0.5 W | 0.5-1 W | 1-2 W | 2 W or more |
|---|---|---|---|---|
| v30 (persistence, 3 markers) | $516 / $3 (3) | -$117 / $99 (23) | -$63 / $89 (56) | -$78 / -$112 (1009) |
| v31 (plain, 7 markers) | $72 / $206 (35) | -$51 / $92 (97) | -$86 / $43 (301) | -$73 / -$84 (3698) |
| v32 (themes, 7 markers) | -$61 / -$72 (331) | -$134 / -$68 (112) | -$138 / $14 (222) | -$103 / -$114 (2327) |

## 5. Taking profit — what a spread "worth 0.90 W" goes on to pay

v31 positions. The take-profit rows in section 3 sell at the MODELLED worth. If the spread then pays less than that on average, the rule's gain is the model pricing it too high, not a real edge. Shown at four volatility levels (1 = the VXN-based sigma the rest of this report uses).

| sigma x | sell once worth | positions that get there | median clock time | modelled worth when sold | what it paid at the close if held (2016-22 / 2023-26) | ended at full width | ended worthless |
|---|---|---|---|---|---|---|---|
| 0.8 | 0.90 W | 53.7% | 13:20 | 0.928 | 0.853 (0.850 / 0.858) | 84.3% | 13.7% |
| 0.8 | 0.95 W | 48.5% | 13:35 | 0.964 | 0.875 (0.870 / 0.880) | 86.7% | 11.8% |
| 1 | 0.90 W | 47.9% | 13:40 | 0.924 | 0.878 (0.873 / 0.885) | 87.1% | 11.4% |
| 1 | 0.95 W | 41.9% | 13:55 | 0.963 | 0.903 (0.899 / 0.909) | 89.8% | 9.2% |
| 1.25 | 0.90 W | 41.4% | 13:55 | 0.921 | 0.905 (0.901 / 0.912) | 90.0% | 8.9% |
| 1.25 | 0.95 W | 35.0% | 14:10 | 0.962 | 0.934 (0.931 / 0.939) | 93.1% | 6.2% |
| 1.5 | 0.90 W | 35.7% | 14:05 | 0.920 | 0.932 (0.928 / 0.938) | 92.9% | 6.5% |
| 1.5 | 0.95 W | 29.8% | 14:25 | 0.961 | 0.950 (0.944 / 0.959) | 94.9% | 4.8% |

### 5b. No model: once a spread is k widths in the money, what does it pay if held?

| in the money by | first reached | positions | paid at the close (fraction of W) | ended at full width | ended worthless |
|---|---|---|---|---|---|
| 1 W | before 12:00 | 4951 | 0.636 | 62.4% | 35.1% |
| 1 W | 12:00-14:00 | 2547 | 0.654 | 63.9% | 33.1% |
| 1 W | after 14:00 | 388 | 0.678 | 65.5% | 29.4% |
| 2 W | before 12:00 | 4405 | 0.657 | 64.7% | 33.0% |
| 2 W | 12:00-14:00 | 2434 | 0.695 | 68.0% | 28.9% |
| 2 W | after 14:00 | 538 | 0.719 | 69.7% | 26.0% |
| 3 W | before 12:00 | 3868 | 0.679 | 66.9% | 30.9% |
| 3 W | 12:00-14:00 | 2281 | 0.730 | 71.6% | 25.6% |
| 3 W | after 14:00 | 705 | 0.740 | 72.3% | 23.8% |
| 5 W | before 12:00 | 3018 | 0.711 | 70.3% | 27.9% |
| 5 W | 12:00-14:00 | 1962 | 0.767 | 75.7% | 22.4% |
| 5 W | after 14:00 | 885 | 0.823 | 80.6% | 16.0% |
| 8 W | before 12:00 | 2068 | 0.744 | 73.6% | 24.8% |
| 8 W | 12:00-14:00 | 1581 | 0.812 | 80.6% | 18.2% |
| 8 W | after 14:00 | 897 | 0.887 | 88.0% | 10.4% |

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
