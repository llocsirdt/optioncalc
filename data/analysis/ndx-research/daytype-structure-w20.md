# Day type -> hold or tent (20-wide centred spreads)

Generated 2026-12-07. Walk-forward 2020-2026, 1706 days, entries at 09:46, 10:01, 10:31, 11:30, 12:00, 13:00 (always a bull call spread centred on the price). $ per one spread at today's index level (1 W = $2,000).

## 1. By trend score at entry

| group | trades | HOLD $ / trade | HOLD win % | cover filled | TENT $ / trade | covered tents that settled inside | TENT minus HOLD |
|---|---|---|---|---|---|---|---|
| all | 10236 | $46 | 55% | 90% | $3 | 11% | -$44 |
| trend score <= -10 (quiet) | 3158 | $109 | 58% | 87% | $15 | 15% | -$95 |
| -10 .. +5 | 3218 | $96 | 57% | 90% | $10 | 12% | -$86 |
| +5 .. +15 | 2173 | -$14 | 52% | 92% | -$2 | 9% | $12 |
| >= +15 (trend) | 1687 | -$87 | 48% | 94% | -$25 | 4% | $61 |

## 2. By chop score at entry

| group | trades | HOLD $ / trade | HOLD win % | cover filled | TENT $ / trade | covered tents that settled inside | TENT minus HOLD |
|---|---|---|---|---|---|---|---|
| chop score <= -10 | 2031 | -$47 | 50% | 93% | -$19 | 6% | $28 |
| -10 .. +5 | 2949 | $13 | 53% | 91% | $6 | 10% | -$7 |
| >= +5 | 2279 | $83 | 56% | 89% | $21 | 15% | -$62 |
| >= +10 (chop) | 2932 | $120 | 59% | 88% | $2 | 13% | -$118 |

## 3. By direction score at entry (bull entries only)

| group | trades | HOLD $ / trade | HOLD win % | cover filled | TENT $ / trade | covered tents that settled inside | TENT minus HOLD |
|---|---|---|---|---|---|---|---|
| bear score <= -10 | 4003 | $31 | 54% | 91% | -$5 | 9% | -$36 |
| -10 .. +10 | 3672 | $49 | 55% | 89% | $13 | 13% | -$35 |
| bull score >= +10 | 2177 | $83 | 57% | 90% | $2 | 12% | -$81 |

## 4. Per checkpoint: quiet (trend score <= -10) vs trend (>= +10)

| checkpoint | group | trades | HOLD $ | TENT $ | cover filled | settled inside |
|---|---|---|---|---|---|---|
| 09:46 | quiet | 495 | -$8 | -$25 | 89% | 12% |
| 09:46 | trend | 568 | -$54 | -$17 | 95% | 5% |
| 10:01 | quiet | 539 | $28 | -$32 | 87% | 12% |
| 10:01 | trend | 546 | -$27 | -$11 | 93% | 6% |
| 10:31 | quiet | 562 | $89 | -$10 | 90% | 10% |
| 10:31 | trend | 515 | -$70 | -$28 | 92% | 5% |
| 11:30 | quiet | 456 | $173 | $51 | 89% | 18% |
| 11:30 | trend | 504 | -$81 | -$29 | 92% | 7% |
| 12:00 | quiet | 518 | $165 | $20 | 85% | 18% |
| 12:00 | trend | 475 | -$59 | $6 | 93% | 9% |
| 13:00 | quiet | 588 | $202 | $80 | 83% | 23% |
| 13:00 | trend | 476 | -$88 | -$29 | 91% | 6% |

## 5. Books (all six entries a day)

| book | trades | $ / trade | $ / day | total | max drawdown | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| HOLD every entry | 10236 | $46 | $279 | $475,238 | -$111,235 | $98,882 | $113,784 | -$48,043 | $168,281 | $66,038 | $125,742 | -$49,445 |
| TENT every entry | 10236 | $3 | $17 | $29,212 | -$75,565 | -$31,208 | -$2,757 | -$31,177 | $45,012 | $4,096 | $43,526 | $1,720 |
| TENT when quiet (trend <= -10), else HOLD | 10236 | $17 | $103 | $176,552 | -$105,885 | $21,456 | $41,016 | -$86,585 | $108,863 | $45,915 | $90,378 | -$44,492 |
| HOLD when trend (>= +10), else TENT | 10236 | -$11 | -$63 | -$108,093 | -$163,636 | -$37,763 | $31,561 | -$143,177 | $46,201 | -$7,785 | $33,224 | -$30,355 |
| bull score >= +10 only, HOLD | 2177 | $83 | $105 | $179,945 | -$35,822 | $23,598 | $17,970 | -$588 | $59,583 | $47,168 | $22,706 | $9,508 |
| bull score >= +10 only, TENT | 2177 | $2 | $2 | $3,838 | -$23,700 | -$4,493 | -$2,091 | -$3,859 | -$3,518 | -$3,509 | $11,884 | $9,424 |
| skip bear score <= -10, HOLD | 6233 | $56 | $206 | $351,189 | -$72,369 | $53,879 | $32,081 | -$13,612 | $134,531 | $59,022 | $118,449 | -$33,162 |
| skip bear score <= -10, TENT when quiet else HOLD | 6233 | $25 | $90 | $153,730 | -$64,291 | $10,427 | $12,136 | -$31,501 | $72,967 | $30,536 | $87,728 | -$28,563 |
