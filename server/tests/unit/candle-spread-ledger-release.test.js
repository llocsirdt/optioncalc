'use strict';
// A STRIKE HELD BY SOMETHING THAT NEVER TRADED IS FREED (2026-11-29). Cancelled / stale / re-struck opens and expired
// hedges kept their leg-ledger reservations all day (194 runs held strikes of never-filled opens; 5,751 strikes from
// hedges never owned on 11-09..11-27), forcing later opens to shift. Pins on trader.releaseLegsIfUnused:
//   - a strike only a dead unfilled row uses is freed
//   - a strike ANY live thing uses (filled position, working open, its resting cover, a working hedge's sent legs)
//     is never freed
const T = require('../../src/candle-spread/trader');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const L = (side, type, strike) => ({ side, type, strike });
const deadOpen = { id: 'd1', side: 'bull', filled: false, orderStatus: 'cancelled', legs: [L('long', 'C', 100), L('short', 'C', 110)] };
const live = { id: 'f1', side: 'bull', filled: true, covered: false, legs: [L('long', 'C', 110), L('short', 'C', 120)],
  pendingCover: { legs: [L('short', 'P', 130), L('long', 'P', 140)] } };
const hedge = { id: 'h1', side: 'raise', filled: false, legs: [L('long', 'P', 90)], pendingHedge: { sentLegs: [L('short', 'P', 80)] } };
const expiredHedge = { id: 'h2', side: 'raise', filled: false, expired: true, orderStatus: 'expired', legs: [L('long', 'P', 70)] };
const st = { positions: [deadOpen, live, hedge, expiredHedge],
  legLedger: { C100: 'long', C110: 'short', C120: 'short', P130: 'short', P140: 'long', P90: 'long', P80: 'short', P70: 'long' } };
ok(T.isDeadUnfilled(deadOpen) && T.isDeadUnfilled(expiredHedge) && !T.isDeadUnfilled(live) && !T.isDeadUnfilled(hedge), 'dead vs live classification');
const freed = T.releaseLegsIfUnused(st, [...deadOpen.legs, ...expiredHedge.legs]);
ok(freed.includes('C100') && freed.includes('P70'), `strikes only dead rows used are freed (${freed})`);
ok(!freed.includes('C110') && st.legLedger.C110, 'C110 is also a leg of a FILLED position: kept');
const freed2 = T.releaseLegsIfUnused(st, [L('long', 'P', 140), L('short', 'P', 80), L('short', 'C', 120)]);
ok(freed2.length === 0 && st.legLedger.P140 && st.legLedger.P80 && st.legLedger.C120, 'resting cover / working hedge sent legs / filled legs: never freed');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
