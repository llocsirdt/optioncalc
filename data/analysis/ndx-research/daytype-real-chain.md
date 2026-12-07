# Day-type predictions vs real option prices

Generated 2026-12-07. 60 days with real chain snapshots (2026-08-20 .. 2026-11-25), 321 day-checkpoints (10:01, 10:31, 11:30, 12:00, 13:00, 14:00). z = (official close - spot) / the chain's own implied sigma to the close. Scores are the walk-forward 2026 fold (cells mined on 2017-2025). A day contributes up to 6 checkpoints, so the effective sample is closer to the day count.

## All day-checkpoints

The baseline: a normal distribution would settle 1+ sigma away 32% of the time and within 0.4 sigma 31%.

| group | checkpoints | days | settled 1+ sigma away | settled within 0.4 sigma | RMS z | wings $ / trade | 20-wide fly $ / trade | 40-wide fly $ / trade | bear 0.5 sigma OTM $ | bull 0.5 sigma OTM $ | centred bull $ | centred bear $ |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| all | 321 | 60 | 27% | 31% | 1.07 | $31 | -$23 | -$54 | $12 | $35 | -$5 | -$21 |

## By TREND score (historical: high score = more 1+ sigma moves)

If the options market already charges for what the score sees, the rows look alike. If the top row settles nearer and the bottom row further (in the chain's OWN sigma), the score carries information the prices do not.

| group | checkpoints | days | settled 1+ sigma away | settled within 0.4 sigma | RMS z | wings $ / trade | 20-wide fly $ / trade | 40-wide fly $ / trade | bear 0.5 sigma OTM $ | bull 0.5 sigma OTM $ | centred bull $ | centred bear $ |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| score <= -10 (quiet predicted) | 45 | 16 | 38% | 31% | 1.17 | $99 | -$5 | $50 | $74 | $83 | -$8 | $13 |
| -10 .. +5 | 142 | 40 | 25% | 33% | 0.98 | -$26 | -$5 | -$50 | -$141 | $84 | $117 | -$190 |
| +5 .. +15 | 117 | 36 | 23% | 31% | 1.08 | $81 | -$40 | -$64 | $332 | -$172 | -$161 | $176 |
| >= +15 (trend predicted) | 17 | 8 | 53% | 18% | 1.35 | $792 | -$136 | -$316 | -$254 | $407 | $63 | -$54 |

## By CHOP score

Flies should earn on the bottom row if the score is real.

| group | checkpoints | days | settled 1+ sigma away | settled within 0.4 sigma | RMS z | wings $ / trade | 20-wide fly $ / trade | 40-wide fly $ / trade | bear 0.5 sigma OTM $ | bull 0.5 sigma OTM $ | centred bull $ | centred bear $ |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| score <= -5 (not chop) | 120 | 38 | 30% | 29% | 1.18 | -$57 | -$39 | -$79 | $95 | -$63 | -$75 | $91 |
| -5 .. +5 | 82 | 40 | 17% | 33% | 0.88 | -$39 | -$4 | $1 | $71 | -$120 | $27 | -$26 |
| >= +5 (chop predicted) | 119 | 37 | 32% | 32% | 1.07 | $102 | -$22 | -$67 | -$58 | $163 | $43 | -$129 |

## By BIG-DOWN score

The bear 0.5-sigma OTM spread should earn on the bottom row if the score is real.

| group | checkpoints | days | settled 1+ sigma away | settled within 0.4 sigma | RMS z | wings $ / trade | 20-wide fly $ / trade | 40-wide fly $ / trade | bear 0.5 sigma OTM $ | bull 0.5 sigma OTM $ | centred bull $ | centred bear $ |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| score < 0 | 94 | 31 | 31% | 33% | 1.09 | $80 | $14 | $6 | -$73 | $161 | -$30 | -$80 |
| 0 .. +10 | 117 | 41 | 20% | 34% | 0.89 | -$28 | -$16 | -$16 | $21 | -$85 | -$42 | $46 |
| >= +10 (big down predicted) | 110 | 38 | 33% | 26% | 1.21 | $53 | -$67 | -$149 | $170 | -$0 | $57 | -$43 |

## By DIRECTION score

Centred bull / bear at real mids.

| group | checkpoints | days | settled 1+ sigma away | settled within 0.4 sigma | RMS z | wings $ / trade | 20-wide fly $ / trade | 40-wide fly $ / trade | bear 0.5 sigma OTM $ | bull 0.5 sigma OTM $ | centred bull $ | centred bear $ |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| bear score <= -10 | 117 | 47 | 29% | 27% | 1.13 | -$27 | -$47 | -$76 | $17 | $44 | $188 | -$174 |
| -10 .. +10 | 155 | 48 | 23% | 34% | 0.97 | $72 | -$21 | -$63 | $51 | $16 | -$135 | $68 |
| bull score >= +10 | 47 | 22 | 36% | 34% | 1.21 | -$29 | $22 | $59 | -$103 | $83 | -$51 | $51 |

## Trend score, per checkpoint (score >= +10 vs below)

| checkpoint | group | n | 1+ sigma | within 0.4 | RMS z | wings $ | 40-wide fly $ |
|---|---|---|---|---|---|---|---|
| 10:01 | >= +10 | 20 | 30% | 30% | 0.97 | — | $116 |
| 10:01 | < +10 | 25 | 28% | 32% | 1.02 | $809 | -$56 |
| 10:31 | >= +10 | 16 | 25% | 38% | 1.13 | — | $65 |
| 10:31 | < +10 | 37 | 24% | 32% | 1.15 | -$227 | $36 |
| 11:30 | >= +10 | 16 | 44% | 19% | 1.47 | -$1,215 | -$305 |
| 11:30 | < +10 | 39 | 28% | 36% | 1.00 | $71 | -$58 |
| 12:00 | >= +10 | 13 | 54% | 0% | 1.65 | $812 | -$369 |
| 12:00 | < +10 | 43 | 26% | 33% | 0.94 | $60 | -$173 |
| 13:00 | >= +10 | 14 | 36% | 36% | 1.19 | $505 | $219 |
| 13:00 | < +10 | 40 | 18% | 38% | 0.85 | -$33 | $48 |
| 14:00 | >= +10 | 18 | 17% | 22% | 0.97 | -$225 | -$308 |
| 14:00 | < +10 | 40 | 28% | 33% | 0.97 | $27 | -$39 |
