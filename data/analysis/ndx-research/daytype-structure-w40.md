# Day type -> hold or tent (40-wide centred spreads)

Generated 2026-12-07. Walk-forward 2020-2026, 1706 days, entries at 09:46, 10:01, 10:31, 11:30, 12:00, 13:00 (always a bull call spread centred on the price). $ per one spread at today's index level (1 W = $4,000).

## 1. By trend score at entry

| group | trades | HOLD $ / trade | HOLD win % | cover filled | TENT $ / trade | covered tents that settled inside | TENT minus HOLD |
|---|---|---|---|---|---|---|---|
| all | 10236 | $88 | 55% | 80% | -$5 | 21% | -$93 |
| trend score <= -10 (quiet) | 3158 | $206 | 58% | 75% | $37 | 28% | -$170 |
| -10 .. +5 | 3218 | $191 | 57% | 79% | $36 | 25% | -$155 |
| +5 .. +15 | 2173 | -$34 | 52% | 84% | -$26 | 17% | $7 |
| >= +15 (trend) | 1687 | -$173 | 48% | 86% | -$131 | 10% | $43 |

## 2. By chop score at entry

| group | trades | HOLD $ / trade | HOLD win % | cover filled | TENT $ / trade | covered tents that settled inside | TENT minus HOLD |
|---|---|---|---|---|---|---|---|
| chop score <= -10 | 2031 | -$94 | 50% | 86% | -$97 | 11% | -$3 |
| -10 .. +5 | 2949 | $20 | 53% | 81% | -$16 | 20% | -$36 |
| >= +5 | 2279 | $163 | 56% | 76% | $51 | 28% | -$111 |
| >= +10 (chop) | 2932 | $230 | 58% | 77% | $32 | 26% | -$198 |

## 3. By direction score at entry (bull entries only)

| group | trades | HOLD $ / trade | HOLD win % | cover filled | TENT $ / trade | covered tents that settled inside | TENT minus HOLD |
|---|---|---|---|---|---|---|---|
| bear score <= -10 | 4003 | $55 | 54% | 82% | -$25 | 19% | -$80 |
| -10 .. +10 | 3672 | $93 | 55% | 78% | $17 | 24% | -$75 |
| bull score >= +10 | 2177 | $161 | 56% | 78% | $2 | 25% | -$159 |

## 4. Per checkpoint: quiet (trend score <= -10) vs trend (>= +10)

| checkpoint | group | trades | HOLD $ | TENT $ | cover filled | settled inside |
|---|---|---|---|---|---|---|
| 09:46 | quiet | 495 | -$10 | -$82 | 79% | 21% |
| 09:46 | trend | 568 | -$96 | -$86 | 88% | 10% |
| 10:01 | quiet | 539 | $46 | -$60 | 78% | 23% |
| 10:01 | trend | 546 | -$62 | -$44 | 87% | 11% |
| 10:31 | quiet | 562 | $173 | -$87 | 76% | 23% |
| 10:31 | trend | 515 | -$152 | -$177 | 83% | 10% |
| 11:30 | quiet | 456 | $337 | $126 | 75% | 30% |
| 11:30 | trend | 504 | -$166 | -$85 | 83% | 16% |
| 12:00 | quiet | 518 | $322 | $89 | 72% | 31% |
| 12:00 | trend | 475 | -$118 | $2 | 84% | 16% |
| 13:00 | quiet | 588 | $364 | $228 | 70% | 43% |
| 13:00 | trend | 476 | -$183 | -$162 | 82% | 12% |

## 5. Books (all six entries a day)

| book | trades | $ / trade | $ / day | total | max drawdown | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| HOLD every entry | 10236 | $88 | $528 | $900,197 | -$227,665 | $199,287 | $218,687 | -$95,101 | $318,867 | $121,909 | $240,996 | -$104,448 |
| TENT every entry | 10236 | -$5 | -$28 | -$47,258 | -$232,959 | -$27,539 | -$23,295 | -$153,654 | $63,369 | $12,817 | $136,482 | -$55,437 |
| TENT when quiet (trend <= -10), else HOLD | 10236 | $36 | $214 | $364,721 | -$227,457 | $92,801 | $88,542 | -$182,693 | $204,990 | $88,272 | $179,567 | -$106,757 |
| HOLD when trend (>= +10), else TENT | 10236 | -$15 | -$92 | -$157,748 | -$378,381 | -$14,818 | $50,880 | -$319,001 | $73,950 | $20,930 | $121,743 | -$91,431 |
| bull score >= +10 only, HOLD | 2177 | $161 | $205 | $350,470 | -$72,762 | $49,663 | $31,777 | -$1,955 | $118,053 | $91,915 | $44,030 | $16,988 |
| bull score >= +10 only, TENT | 2177 | $2 | $2 | $3,771 | -$96,943 | -$6,961 | -$6,161 | -$31,720 | -$12,516 | $4,387 | $39,257 | $17,485 |
| skip bear score <= -10, HOLD | 6233 | $109 | $398 | $679,303 | -$148,189 | $107,450 | $58,197 | -$26,459 | $261,779 | $115,386 | $229,583 | -$66,634 |
| skip bear score <= -10, TENT when quiet else HOLD | 6233 | $46 | $170 | $289,722 | -$137,354 | $41,433 | -$1,650 | -$71,192 | $142,737 | $58,823 | $185,293 | -$65,723 |
