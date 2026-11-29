'use strict';
// -cATM ON A SPARSE GRID (2026-11-29). buildOpen centred the spread at center ± W/2, which lands between strikes when
// W/2 is not a multiple of the grid: 20W -> 25W on a 25-pt grid (half 12.5), 40W -> 50W on a 50-pt grid (half 25).
// 340 -cATM opens on 11-20 asked for strikes like P25587.5 and failed over to another geometry.
// Pins: on-grid strikes, width kept, the middle as near spot as the grid allows; the normal 10-pt grid is unchanged.
const T = require('../../src/candle-spread/trader');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const bs = require('../../src/candle-spread/bs-pricer');
let SPOT = 25600;
const getLeg = (type, strike) => { const mid = Math.round(bs.bsPrice(type, SPOT, strike, 3 / (365 * 24), 0.22) * 100) / 100;
  return { mid, bid: Math.max(0, mid - 0.2), ask: mid + 0.2, symbol: `${type}${strike}` }; };
const on = (k, incr) => Math.abs(k / incr - Math.round(k / incr)) < 1e-9;
for (const [W, incr, u] of [[25, 25, 25590], [25, 25, 25612], [50, 50, 25590], [50, 50, 25640]]) {
  for (const side of ['bull', 'bear']) {
    SPOT = u;
    const r = T.buildOpen(side, u, { spreadWidth: W, strikeIncrement: incr, tickIncrement: 0.05, quantity: 1, capFrac: 0.99 }, getLeg);
    ok(r && !r.error && on(r.lower, incr) && on(r.upper, incr) && r.upper - r.lower === W,
      `${W}W on a ${incr} grid, spot ${u}, ${side}: on-grid ${r && r.lower}/${r && r.upper}${r && r.error ? ' ERR ' + r.error : ''}`);
    ok(r && Math.abs((r.lower + r.upper) / 2 - u) <= incr / 2 + 1e-9, `  and centred within half a strike of spot (${r && (r.lower + r.upper) / 2} vs ${u})`);
  }
}
SPOT = 25603;
const n = T.buildOpen('bull', 25603, { spreadWidth: 20, strikeIncrement: 10, tickIncrement: 0.05, quantity: 1, capFrac: 0.99 }, getLeg);
ok(n && n.lower === 25590 && n.upper === 25610, `10-pt grid 20W unchanged (${n && n.lower}/${n && n.upper})`);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
