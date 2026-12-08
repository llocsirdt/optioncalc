# v30tp / v31tp / v32tp — "take-profit tent"

`buildStateFamilies` in `server/src/candle-spread/index.js` (`STATE_LOCKS`): a full copy of each state family
([v30](v30.md), [v31](v31.md), [v32](v32.md)) — 10 / 20 / 40 wide, capped and `-unc` — plus **one** thing: a resting tent
on every filled open. 18 variants. **SIMULATE-ONLY** (`simulateOnly: true, dryRun: true`): never armed, never sent.

## Intent

**No position is ever closed** (user, 2026-12-08): a same-day close can trip day-trade limits on the funds, and an
opposite spread is an opening trade. So profit is taken by **offsetting**: once the open has run far enough, the
opposite spread on its short strike locks a share of the width, and the pair is held to the 16:00 NDX settlement.

The research rule this replaces was "sell the spread once it is worth 0.90 of its width". At that point the tent costs
about 0.17 of the width, which locks **0.30** — so the family rests the tent at exactly that price.

## Open signal

The parent's, unchanged: same signal function object, same markers, same centred strikes, same day-loss cap, same
open walk. See [v30](v30.md) (persistence, 3 markers), [v31](v31.md) (plain state, 7 markers), [v32](v32.md) (themes).

## Cover: one resting tent per open

| | |
|---|---|
| When it is placed | the moment the open's fill is confirmed (30-second pass), or at the next 5m close |
| Strikes | the **tent**: the opposite spread sharing the open's short strike, same width. Bull call 21990 / 22010 → bear put short 22010, long 22030 |
| Limit | `width - open cost - 0.30 x width` (`continuousCoverMinLockFrac: 0.30`). Open at 10.30 on a 20-wide → tent rests at 3.70 |
| Fill (simulated) | two looks at or through the limit on separate chain fetches, booked **at** the limit |
| After the fill | the pair pays **30% of the width** in both tails and up to **130%** if the close lands on the shared strike |
| If it never fills | the open stays uncovered and settles on its own, exactly like the parent |

The order **never moves**: no cover ladder, give-up, stall cover, cover range, strike steps or re-strike. Nothing else
from the cover toolbox runs either — no signal covers, proactive covers, cover-to-stack, reopen-on-cover, hedges, floor
raise, wings or flies. A debit unless the leg ledger or the funds guard sends its credit twin (the same payoff).

Every order leg is an opening instruction (`BUY_TO_OPEN` / `SELL_TO_OPEN`); the engine has no closing order.

## Configuration

`opensOnlyVariant(parent, { ..., extra: { stateRule, spreadShift: 0, lockCover: true, continuousCover: true,
continuousCoverMinLockFrac: 0.30, coverGeometry: 'tent', coverFillThroughTicks: 1 } })`.

`lockCover` tells `backtest/opens-only.js` to keep the resting tent's options (`LOCK_KEEP`) on top of the opens-only
whitelist and to leave the per-position cover path on for it. Live, the tent is the ordinary continuous cover
(`trader.placeContinuousCovers` → `placeRestingCover` → `resolveRestingCovers`) with nothing else switched on.

## What the research and the engine say

Research (`scripts/ndx-research/tent-locks.js`, 2,364 days, modelled option prices, one 20-wide spread per entry):

| | hold to the close | tent, lock 0.30 W |
|---|---|---|
| v30 $ / trade | $140 | $132 |
| v31 $ / trade | $114 | $100 |
| v32 $ / trade | $162 | $138 |
| v30 max drawdown | -$31,776 | -$19,509 |
| v31 max drawdown | -$76,806 | -$47,995 |
| v32 max drawdown | -$41,941 | -$35,000 |

About the parent's result per trade with a 17-39% smaller drawdown, in 10-11 of 11 years. That table fills the tent
only when a 5-minute close clears its price; filled on a touch inside the bar (the backtest engine's rule for a resting
cover) the tent is ahead of holding: $173 / $141 / $175 per trade. A lower lock covers earlier
and gives the edge away (lock 0.10: $15 / -$3 / $15 per trade); a higher lock earns more per trade and protects less
(lock 0.40: $159 / $133 / $184). The size depends on the volatility stand-in: at 0.8x the tent beats holding, at 1.25x
it trails it by about a third.

Engine backtest (857 days, /NQ signals, NDX pricing, the engine's fill model; `data/sweeps/take-profit-tent-2026-12-08/`,
parents and tents built together), avg / day, parent → tent:

| | 10 wide | 20 wide | 40 wide | 10 uncapped | 20 uncapped | 40 uncapped |
|---|---|---|---|---|---|---|
| v30 → v30tp | $95 → $108 | $158 → $182 | $298 → $340 | $95 → $108 | $158 → $182 | $298 → $340 |
| v31 → v31tp | $90 → $227 | $242 → $335 | $244 → $485 | $173 → $250 | $248 → $338 | $481 → $632 |
| v32 → v32tp | $110 → $173 | $228 → $306 | $313 → $481 | $142 → $188 | $227 → $306 | $467 → $562 |

Days ending with a locked floor go from 0% to 34-57%. The worst day does not change (nothing was covered on those
days) and the 30-day drawdown improves only a little. The capped v31 / v32 gain more than their uncapped twins because
a locked pair lifts the book floor and the cap then admits more opens. The engine fills a resting cover on a touch
inside the bar, which is why it is more favourable than the close-based research table above.

## Tests

`server/tests/unit/candle-spread-take-profit-tent.test.js` (roster, guards, backtest options, live gates including
"nothing is ever sold to close", the engine on real days) and `ndx-research-tent-locks.test.js` (the research maths).
