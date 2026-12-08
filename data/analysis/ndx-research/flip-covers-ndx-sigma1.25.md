# Covers on state flips (20-wide, NDX, sigma x1.25)

Generated 2026-12-08. 2364 days (2016-12-16 .. 2026-11-25). Entries are the engine's v30 / v31 / v32 rules on the research data. Pairs "a / b" are 2016-22 / 2023-26. $ per one spread at today's index level (1 W = $2,000).

## 1. What a flip looks like

"adverse move" = how far the price has gone against the position when the flip is read, in widths. "worth" = the spread's modelled mid at that moment as a fraction of its width (it cost 0.47-0.53).

| strategy | flip | positions | flip happens | median minutes after entry | median clock time | median adverse move (W) | median worth at the flip | held to the close anyway: win % | $ / trade |
|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | state lost (any 5m close) | 3346 | 32.6% | 60 | 13:00 | 4.19 | 0.22 | 27.5 | -$464 |
| v30 (persistence, 3 markers) | opposite state (any 5m close) | 3346 | 3.6% | 120 | 13:45 | 9.13 | 0.04 | 13.2 | -$740 |
| v30 (persistence, 3 markers) | opposite state, 3 closes in a row | 3346 | 2.5% | 125 | 13:30 | 11.28 | 0.02 | 12.2 | -$753 |
| v30 (persistence, 3 markers) | state lost (30-min looks) | 3346 | 28.1% | 90 | 13:30 | 5.25 | 0.15 | 23.3 | -$547 |
| v30 (persistence, 3 markers) | opposite state (30-min looks) | 3346 | 3.1% | 150 | 14:00 | 11.82 | 0.02 | 9.6 | -$809 |
| v30 (persistence, 3 markers) | opposite state, 2 looks in a row | 3346 | 1.9% | 180 | 14:30 | 12.52 | 0.02 | 7.9 | -$840 |
| v31 (plain, 7 markers) | state lost (any 5m close) | 9170 | 45.0% | 35 | 11:40 | 3.40 | 0.31 | 31.9 | -$372 |
| v31 (plain, 7 markers) | opposite state (any 5m close) | 9170 | 5.5% | 95 | 12:35 | 8.66 | 0.09 | 14.7 | -$713 |
| v31 (plain, 7 markers) | opposite state, 3 closes in a row | 9170 | 4.2% | 110 | 12:45 | 10.32 | 0.07 | 10.9 | -$785 |
| v31 (plain, 7 markers) | state lost (30-min looks) | 9170 | 39.4% | 60 | 12:00 | 4.53 | 0.23 | 26.7 | -$474 |
| v31 (plain, 7 markers) | opposite state (30-min looks) | 9170 | 4.8% | 120 | 13:00 | 10.08 | 0.05 | 10.5 | -$795 |
| v31 (plain, 7 markers) | opposite state, 2 looks in a row | 9170 | 3.4% | 150 | 13:30 | 11.30 | 0.04 | 9.0 | -$822 |
| v32 (themes, 7 markers) | state lost (any 5m close) | 6224 | 48.1% | 25 | 11:55 | 2.95 | 0.33 | 38.5 | -$242 |
| v32 (themes, 7 markers) | opposite state (any 5m close) | 6224 | 5.3% | 90 | 13:00 | 8.45 | 0.09 | 19.4 | -$626 |
| v32 (themes, 7 markers) | opposite state, 3 closes in a row | 6224 | 3.8% | 110 | 13:15 | 10.02 | 0.06 | 15.0 | -$714 |
| v32 (themes, 7 markers) | state lost (30-min looks) | 6224 | 42.5% | 60 | 12:30 | 4.15 | 0.25 | 33.8 | -$332 |
| v32 (themes, 7 markers) | opposite state (30-min looks) | 6224 | 4.4% | 120 | 13:30 | 10.02 | 0.04 | 13.1 | -$748 |
| v32 (themes, 7 markers) | opposite state, 2 looks in a row | 6224 | 2.9% | 150 | 14:00 | 11.08 | 0.04 | 13.1 | -$749 |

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
| v30 (persistence, 3 markers) | state lost (any 5m close) | 668 / 423 | 48.4 / 48.2 | -$25 / -$23 | $86 / $128 | 28.1 / 29.8 |
| v30 (persistence, 3 markers) | opposite state (any 5m close) | 73 / 48 | 49.3 / 45.8 | $18 / -$111 | $91 / $52 | 12.3 / 14.6 |
| v30 (persistence, 3 markers) | opposite state, 3 closes in a row | 48 / 34 | 54.2 / 29.4 | $79 / -$307 | $115 / $13 | 12.5 / 11.8 |
| v30 (persistence, 3 markers) | state lost (30-min looks) | 560 / 380 | 49.3 / 46.8 | -$11 / -$55 | $79 / $169 | 23.2 / 26.6 |
| v30 (persistence, 3 markers) | opposite state (30-min looks) | 62 / 42 | 54.8 / 35.7 | $123 / -$283 | $80 / $5 | 9.7 / 9.5 |
| v30 (persistence, 3 markers) | opposite state, 2 looks in a row | 41 / 22 | 58.5 / 40.9 | $199 / -$168 | $65 / $32 | 7.3 / 9.1 |
| v31 (plain, 7 markers) | state lost (any 5m close) | 2502 / 1629 | 48.2 / 47.6 | -$25 / -$37 | $80 / $75 | 33.4 / 32.7 |
| v31 (plain, 7 markers) | opposite state (any 5m close) | 297 / 207 | 49.8 / 45.4 | $17 / -$101 | $84 / -$25 | 15.8 / 14.0 |
| v31 (plain, 7 markers) | opposite state, 3 closes in a row | 220 / 167 | 54.1 / 35.3 | $77 / -$230 | $60 / -$51 | 12.3 / 10.2 |
| v31 (plain, 7 markers) | state lost (30-min looks) | 2148 / 1461 | 49.5 / 46.7 | -$2 / -$52 | $80 / $103 | 28.0 / 28.3 |
| v31 (plain, 7 markers) | opposite state (30-min looks) | 254 / 186 | 55.1 / 39.8 | $124 / -$202 | $57 / -$61 | 11.8 / 9.7 |
| v31 (plain, 7 markers) | opposite state, 2 looks in a row | 184 / 127 | 58.7 / 41.7 | $199 / -$162 | $48 / $5 | 9.8 / 10.2 |
| v32 (themes, 7 markers) | state lost (any 5m close) | 1829 / 1164 | 46.0 / 43.8 | -$70 / -$115 | $148 / $140 | 39.5 / 39.0 |
| v32 (themes, 7 markers) | opposite state (any 5m close) | 204 / 126 | 43.6 / 42.9 | -$113 / -$148 | $157 / $28 | 20.6 / 17.5 |
| v32 (themes, 7 markers) | opposite state, 3 closes in a row | 139 / 95 | 44.6 / 30.5 | -$111 / -$287 | $113 / -$10 | 16.5 / 12.6 |
| v32 (themes, 7 markers) | state lost (30-min looks) | 1596 / 1052 | 46.1 / 43.8 | -$67 / -$118 | $150 / $173 | 34.9 / 35.2 |
| v32 (themes, 7 markers) | opposite state (30-min looks) | 167 / 107 | 49.1 / 40.2 | -$1 / -$247 | $87 / -$16 | 14.4 / 11.2 |
| v32 (themes, 7 markers) | opposite state, 2 looks in a row | 116 / 67 | 51.7 / 43.3 | $86 / -$127 | $124 / -$27 | 15.5 / 10.4 |

## 3. The books

Every position of the strategy, with the rule applied to those that flip.

| strategy | rule | trades | win % | $ / trade | $ / trade 2016-22 / 2023-26 | $ / day | total | max drawdown | worst day | traded days positive | years positive |
|---|---|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | hold to the close | 3346 | 57.8 | $140 | $132 / $152 | $199 | $470,069 | -$31,776 | -$3,150 | 54.5 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when state lost (any 5m close) | 3346 | 48.9 | $107 | $103 / $113 | $152 | $358,193 | -$28,504 | -$3,150 | 44.9 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state (any 5m close) | 3346 | 57.4 | $138 | $129 / $151 | $195 | $460,955 | -$31,725 | -$3,150 | 54.0 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state, 3 closes in a row | 3346 | 57.5 | $139 | $129 / $152 | $196 | $464,119 | -$31,730 | -$3,150 | 54.1 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when state lost (30-min looks) | 3346 | 51.3 | $108 | $110 / $106 | $153 | $361,503 | -$30,341 | -$3,150 | 46.8 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state (30-min looks) | 3346 | 57.5 | $139 | $130 / $152 | $197 | $464,891 | -$31,732 | -$3,150 | 54.2 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT when opposite state, 2 looks in a row | 3346 | 57.7 | $139 | $131 / $152 | $197 | $466,680 | -$31,768 | -$3,150 | 54.4 | 9 / 11 |
| v30 (persistence, 3 markers) | FLY (sell the next spread) when the state is lost (any close) | 3346 | 51.0 | $110 | $107 / $116 | $156 | $369,631 | -$29,081 | -$3,150 | 47.8 | 10 / 11 |
| v30 (persistence, 3 markers) | FLY when opposite state (any close) | 3346 | 57.4 | $137 | $128 / $150 | $194 | $459,052 | -$31,746 | -$3,150 | 54.1 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 3346 | 58.0 | $139 | $133 / $149 | $197 | $466,043 | -$33,836 | -$6,060 | 55.0 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE when opposite state, 3 closes | 3346 | 58.0 | $139 | $134 / $145 | $196 | $463,423 | -$33,836 | -$6,060 | 55.0 | 9 / 11 |
| v30 (persistence, 3 markers) | REVERSE when opposite, 2 looks in a row | 3346 | 58.2 | $142 | $136 / $150 | $201 | $474,547 | -$33,836 | -$6,060 | 55.1 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT + REVERSE when opposite state (any close) | 3346 | 58.7 | $137 | $129 / $147 | $193 | $456,929 | -$33,785 | -$6,060 | 55.2 | 9 / 11 |
| v30 (persistence, 3 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 3346 | 58.5 | $141 | $135 / $149 | $199 | $471,159 | -$33,828 | -$6,060 | 55.2 | 9 / 11 |
| v30 (persistence, 3 markers) | price stop: EXIT once 1 W against (any close) | 3346 | 24.9 | $35 | $26 / $48 | $49 | $116,375 | -$12,200 | -$3,150 | 36.2 | 9 / 11 |
| v30 (persistence, 3 markers) | price stop: EXIT once 2 W against | 3346 | 36.0 | $55 | $50 / $61 | $77 | $182,938 | -$25,247 | -$3,150 | 42.7 | 8 / 11 |
| v30 (persistence, 3 markers) | take profit: EXIT once the spread is worth 0.90 W | 3346 | 61.9 | $161 | $154 / $172 | $228 | $539,943 | -$20,251 | -$3,150 | 57.1 | 10 / 11 |
| v30 (persistence, 3 markers) | take profit: EXIT once worth 0.95 W | 3346 | 60.0 | $161 | $152 / $174 | $228 | $538,893 | -$28,402 | -$3,150 | 56.4 | 10 / 11 |
| v31 (plain, 7 markers) | hold to the close | 9170 | 56.4 | $114 | $110 / $119 | $441 | $1,043,318 | -$76,806 | -$7,360 | 49.7 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when state lost (any 5m close) | 9170 | 42.0 | $79 | $73 / $87 | $305 | $720,512 | -$76,655 | -$7,360 | 37.2 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state (any 5m close) | 9170 | 55.6 | $112 | $105 / $120 | $433 | $1,023,573 | -$79,317 | -$7,360 | 49.5 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state, 3 closes in a row | 9170 | 55.9 | $113 | $108 / $121 | $439 | $1,038,632 | -$76,207 | -$7,360 | 49.7 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when state lost (30-min looks) | 9170 | 45.9 | $79 | $78 / $79 | $305 | $721,329 | -$76,490 | -$7,360 | 38.7 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state (30-min looks) | 9170 | 55.9 | $113 | $107 / $122 | $440 | $1,040,087 | -$77,457 | -$7,360 | 49.7 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT when opposite state, 2 looks in a row | 9170 | 56.1 | $113 | $108 / $119 | $437 | $1,033,896 | -$76,534 | -$7,360 | 49.8 | 9 / 11 |
| v31 (plain, 7 markers) | FLY (sell the next spread) when the state is lost (any close) | 9170 | 45.4 | $82 | $75 / $91 | $317 | $748,252 | -$69,638 | -$7,360 | 41.1 | 9 / 11 |
| v31 (plain, 7 markers) | FLY when opposite state (any close) | 9170 | 55.7 | $111 | $104 / $120 | $430 | $1,016,768 | -$80,577 | -$7,360 | 49.4 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 9170 | 56.2 | $112 | $111 / $114 | $435 | $1,027,616 | -$82,776 | -$14,150 | 51.1 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE when opposite state, 3 closes | 9170 | 56.5 | $111 | $113 / $109 | $432 | $1,021,806 | -$84,317 | -$14,150 | 51.0 | 9 / 11 |
| v31 (plain, 7 markers) | REVERSE when opposite, 2 looks in a row | 9170 | 56.7 | $116 | $117 / $114 | $448 | $1,059,332 | -$82,236 | -$14,150 | 50.8 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT + REVERSE when opposite state (any close) | 9170 | 57.8 | $110 | $106 / $115 | $426 | $1,007,871 | -$86,543 | -$14,150 | 50.8 | 9 / 11 |
| v31 (plain, 7 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 9170 | 57.5 | $114 | $115 / $113 | $444 | $1,049,911 | -$81,963 | -$14,149 | 50.8 | 9 / 11 |
| v31 (plain, 7 markers) | price stop: EXIT once 1 W against (any close) | 9170 | 23.4 | $34 | $32 / $37 | $132 | $312,752 | -$23,541 | -$4,883 | 35.0 | 10 / 11 |
| v31 (plain, 7 markers) | price stop: EXIT once 2 W against | 9170 | 33.1 | $46 | $43 / $50 | $178 | $421,945 | -$45,214 | -$6,710 | 38.2 | 9 / 11 |
| v31 (plain, 7 markers) | take profit: EXIT once the spread is worth 0.90 W | 9170 | 60.3 | $127 | $128 / $127 | $495 | $1,169,051 | -$53,724 | -$7,360 | 51.3 | 10 / 11 |
| v31 (plain, 7 markers) | take profit: EXIT once worth 0.95 W | 9170 | 58.7 | $133 | $131 / $135 | $516 | $1,219,234 | -$63,881 | -$7,360 | 50.7 | 10 / 11 |
| v32 (themes, 7 markers) | hold to the close | 6224 | 58.6 | $162 | $162 / $161 | $425 | $1,005,189 | -$41,941 | -$7,360 | 55.1 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when state lost (any 5m close) | 6224 | 44.4 | $92 | $89 / $96 | $242 | $572,786 | -$51,824 | -$7,360 | 41.2 | 10 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state (any 5m close) | 6224 | 57.7 | $156 | $153 / $159 | $410 | $969,558 | -$41,760 | -$7,360 | 54.3 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state, 3 closes in a row | 6224 | 58.1 | $159 | $158 / $161 | $419 | $990,414 | -$41,782 | -$7,360 | 54.8 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when state lost (30-min looks) | 6224 | 47.8 | $94 | $98 / $89 | $247 | $584,820 | -$48,720 | -$7,360 | 43.7 | 10 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state (30-min looks) | 6224 | 58.1 | $159 | $158 / $161 | $420 | $992,257 | -$41,791 | -$7,360 | 54.7 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT when opposite state, 2 looks in a row | 6224 | 58.3 | $159 | $158 / $161 | $420 | $992,591 | -$41,911 | -$7,360 | 54.8 | 11 / 11 |
| v32 (themes, 7 markers) | FLY (sell the next spread) when the state is lost (any close) | 6224 | 45.5 | $97 | $95 / $100 | $256 | $606,096 | -$41,266 | -$7,360 | 44.9 | 11 / 11 |
| v32 (themes, 7 markers) | FLY when opposite state (any close) | 6224 | 57.7 | $155 | $152 / $159 | $407 | $962,224 | -$41,836 | -$7,360 | 54.3 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | 6224 | 58.1 | $155 | $156 / $153 | $408 | $963,552 | -$47,091 | -$14,150 | 55.4 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE when opposite state, 3 closes | 6224 | 58.4 | $155 | $158 / $150 | $407 | $962,431 | -$47,091 | -$14,150 | 55.3 | 11 / 11 |
| v32 (themes, 7 markers) | REVERSE when opposite, 2 looks in a row | 6224 | 58.7 | $162 | $165 / $157 | $426 | $1,006,636 | -$47,091 | -$10,090 | 55.3 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT + REVERSE when opposite state (any close) | 6224 | 59.5 | $149 | $147 / $152 | $393 | $927,922 | -$46,910 | -$14,073 | 56.0 | 11 / 11 |
| v32 (themes, 7 markers) | EXIT + REVERSE when opposite, 2 looks in a row | 6224 | 59.4 | $160 | $161 / $158 | $420 | $994,039 | -$47,061 | -$10,027 | 55.9 | 11 / 11 |
| v32 (themes, 7 markers) | price stop: EXIT once 1 W against (any close) | 6224 | 23.9 | $39 | $38 / $40 | $102 | $241,716 | -$23,551 | -$5,240 | 39.2 | 11 / 11 |
| v32 (themes, 7 markers) | price stop: EXIT once 2 W against | 6224 | 33.4 | $52 | $52 / $52 | $137 | $322,829 | -$42,974 | -$5,897 | 42.2 | 11 / 11 |
| v32 (themes, 7 markers) | take profit: EXIT once the spread is worth 0.90 W | 6224 | 63.0 | $182 | $187 / $174 | $480 | $1,133,957 | -$34,689 | -$7,360 | 57.8 | 11 / 11 |
| v32 (themes, 7 markers) | take profit: EXIT once worth 0.95 W | 6224 | 61.2 | $185 | $189 / $180 | $487 | $1,151,981 | -$39,985 | -$7,360 | 56.4 | 11 / 11 |

### 3b. By year ($ total)

| strategy | rule | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v30 (persistence, 3 markers) | hold to the close | -$3,775 | $32,463 | -$5,248 | $21,736 | $54,594 | $63,678 | $96,960 | $58,778 | $41,027 | $62,713 | $47,143 |
| v30 (persistence, 3 markers) | EXIT when state lost (any 5m close) | -$6,254 | $15,927 | -$2,910 | $16,564 | $29,909 | $71,469 | $78,060 | $40,078 | $30,712 | $48,574 | $36,064 |
| v30 (persistence, 3 markers) | EXIT when opposite state (any 5m close) | -$3,775 | $33,187 | -$4,951 | $22,361 | $52,733 | $62,264 | $91,973 | $55,092 | $45,169 | $60,216 | $46,686 |
| v30 (persistence, 3 markers) | EXIT when opposite state (30-min looks) | -$3,775 | $32,906 | -$5,099 | $21,738 | $55,143 | $62,750 | $91,768 | $54,345 | $43,450 | $63,654 | $48,012 |
| v30 (persistence, 3 markers) | REVERSE (add the opposite spread) when opposite state (any close) | -$3,775 | $30,181 | -$1,957 | $22,886 | $49,774 | $72,186 | $92,390 | $57,106 | $45,787 | $60,983 | $40,480 |
| v31 (plain, 7 markers) | hold to the close | -$6,787 | $104,438 | -$21,488 | $61,454 | $139,695 | $121,436 | $196,309 | $151,898 | $67,073 | $146,930 | $82,361 |
| v31 (plain, 7 markers) | EXIT when state lost (any 5m close) | -$11,273 | $41,060 | -$29,040 | $45,539 | $63,013 | $156,963 | $127,590 | $81,953 | $62,239 | $91,339 | $91,128 |
| v31 (plain, 7 markers) | EXIT when opposite state (any 5m close) | -$6,787 | $104,444 | -$26,099 | $63,379 | $135,673 | $117,664 | $181,938 | $147,761 | $77,994 | $141,211 | $86,396 |
| v31 (plain, 7 markers) | EXIT when opposite state (30-min looks) | -$6,787 | $105,282 | -$22,592 | $63,533 | $144,545 | $116,738 | $179,764 | $146,651 | $73,793 | $149,691 | $89,467 |
| v31 (plain, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | -$6,787 | $102,122 | -$9,222 | $62,600 | $125,325 | $144,171 | $181,998 | $153,895 | $76,323 | $144,350 | $52,841 |
| v32 (themes, 7 markers) | hold to the close | $7,447 | $71,253 | $51,847 | $97,435 | $133,572 | $69,942 | $169,419 | $152,694 | $61,367 | $90,241 | $99,973 |
| v32 (themes, 7 markers) | EXIT when state lost (any 5m close) | -$3,020 | $1,631 | $30,776 | $43,283 | $64,607 | $79,499 | $114,301 | $89,598 | $30,691 | $41,757 | $79,664 |
| v32 (themes, 7 markers) | EXIT when opposite state (any 5m close) | $7,447 | $70,114 | $48,254 | $98,228 | $125,510 | $60,860 | $158,401 | $150,894 | $66,716 | $79,384 | $103,749 |
| v32 (themes, 7 markers) | EXIT when opposite state (30-min looks) | $7,447 | $69,792 | $52,891 | $98,470 | $135,834 | $64,187 | $157,699 | $150,522 | $64,597 | $88,047 | $102,769 |
| v32 (themes, 7 markers) | REVERSE (add the opposite spread) when opposite state (any close) | $7,447 | $68,939 | $58,640 | $95,975 | $109,992 | $78,450 | $158,512 | $150,525 | $70,217 | $76,591 | $88,265 |

## 4. Where the exit helps and where it costs

EXIT when the state is lost (any 5m close), by the clock time of the flip. "exit minus hold" per flipped position; positive = exiting was better.

| strategy | flip before 11:00 | 11:00-12:30 | 12:30-14:00 | after 14:00 |
|---|---|---|---|---|
| v30 (persistence, 3 markers) | -$157 / -$307 (145) | -$125 / $32 (340) | $26 / -$105 (330) | -$123 / -$288 (276) |
| v31 (plain, 7 markers) | -$87 / -$106 (1390) | -$140 / $35 (1285) | $37 / -$54 (839) | -$92 / -$265 (617) |
| v32 (themes, 7 markers) | -$121 / -$208 (718) | -$195 / -$69 (1213) | -$92 / -$107 (703) | -$148 / -$309 (359) |

And by how far the price had moved against the position at the flip (widths):

| strategy | under 0.5 W | 0.5-1 W | 1-2 W | 2 W or more |
|---|---|---|---|---|
| v30 (persistence, 3 markers) | -$129 / $145 (26) | -$78 / $201 (56) | -$165 / -$227 (160) | -$72 / -$141 (849) |
| v31 (plain, 7 markers) | -$21 / $262 (132) | -$132 / $105 (301) | -$33 / -$130 (735) | -$90 / -$92 (2963) |
| v32 (themes, 7 markers) | -$158 / -$145 (444) | -$229 / $48 (222) | -$67 / -$204 (453) | -$156 / -$148 (1874) |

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
