'use strict';
// THE STRATEGY INSPECTOR PAGE (inspect.html, 2026-12-16) — the parts that decide what the user reads:
//   client/lib/strategy-inspector.js   the server's response -> the closes table, the order list, an order's life,
//                                      the signal trace and the indicator table (pure string builders)
//   client/lib/nq-chart.js             candleIndexFor: which candle a mark sits on
// A mark on the wrong candle, or an order card showing the wrong price, would mislead exactly the review this page
// exists for. Run: node server/tests/unit/strategy-inspector-view.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const SI = require('../../../client/lib/strategy-inspector.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const count = (s, re) => (s.match(re) || []).length;

// ── the chart: which candle a mark sits on ──────────────────────────────────────────────────────────────────────
{
  const chain = new Proxy(function () {}, { get: () => chain, apply: () => chain });
  const sandbox = { window: {}, d3: chain, console, localStorage: { getItem: () => null, setItem() {} },
    document: { getElementById: () => null, readyState: 'complete', addEventListener() {} } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../../client/lib/nq-chart.js'), 'utf8'), sandbox);
  const NQ = sandbox.window.NQChart;
  ok(NQ && typeof NQ.setMarkers === 'function' && typeof NQ.setSelection === 'function' && typeof NQ.candleIndexFor === 'function', 'the chart exposes the mark layer');
  ok(typeof NQ.setTrades === 'function' && typeof NQ.setSeries === 'function' && typeof NQ.setLevels === 'function' && typeof NQ.jumpToDate === 'function', 'and still everything the other pages use');
  const M = 60000, at = NQ.candleIndexFor;
  const five = [0, 5, 10, 15, 20].map((x) => x * M), fifteen = [0, 15].map((x) => x * M), one = Array.from({ length: 25 }, (_, i) => i * M);
  // a decision made at the 5m close E belongs to the candle that was closing: the page asks for E - 1 ms
  ok(at(five, 5 * M, 10 * M - 1) === 1, 'a mark at the 10-minute close sits on the 5m candle that started at minute 5');
  ok(at(five, 5 * M, 5 * M - 1) === 0 && at(five, 5 * M, 25 * M - 1) === 4, 'first and last candle');
  ok(at(fifteen, 15 * M, 10 * M - 1) === 0 && at(fifteen, 15 * M, 15 * M - 1) === 0 && at(fifteen, 15 * M, 20 * M - 1) === 1, 'on the 15m chart it sits on the 15m candle that contains that moment');
  ok(at(one, M, 10 * M - 1) === 9, 'on the 1m chart it sits on the last minute of the 5m candle');
  ok(at(five, 5 * M, -1) === -1 && at(five, 5 * M, 25 * M) === -1, 'before the first candle and after the last: no candle');
  ok(at([0, 5 * M, 30 * M], 5 * M, 20 * M) === -1 && at([0, 5 * M, 30 * M], 5 * M, 31 * M) === 2, 'a moment inside a gap is on no candle');
  ok(at([], 5 * M, 0) === -1, 'no candles');
}

// ── the page: a small day, written out by hand ──────────────────────────────────────────────────────────────────
const T = Date.parse('2026-11-19T15:40:00Z'), M5 = 300000;
const legsBull = [{ side: 'long', type: 'C', strike: 27020 }, { side: 'short', type: 'C', strike: 27040 }];
const legsTent = [{ side: 'short', type: 'P', strike: 27040 }, { side: 'long', type: 'P', strike: 27060 }];
const trace = { family: 'agg-rows', kind: 'rgb', stage: '5m', held: { bull: false, bear: false }, note: 'rows as seen',
  inputs: { asOf: '10:40', bbSum: 1.99, last20Rows: '---bb---ggg--', c5: { close: 27103.25, mid: 27224.53 }, note: 'read as they stood' },
  triggers: [
    { id: 'green', label: 'green run stopped -> bull', side: 'bull', enabled: true, active: true, parts: [{ name: 'a green run of 3+ rows', ok: true, value: 3 }, { name: 'anchor', ok: true, value: 27116.25 }] },
    { id: 'red', label: 'red run stopped -> bear', side: 'bear', enabled: true, active: false, parts: [{ name: 'a red run of 3+ rows', ok: true, value: 22 }, { name: '2 to 6 rows since it', ok: false, value: 48 }] },
    { id: 'blue', label: 'blue run stopped -> cover', side: 'cover', enabled: false, active: false, parts: [] },
  ], fired: 'green', firedAll: ['green'] };
const ind = [
  { tf: '1m', missing: true },
  { tf: '5m', open: 27223, high: 27248, low: 27038, close: 27103.25, green: false, red: true, bbUpper: 27989.42, bbMiddle: 27606.98, bbLower: 27224.53, ema9: 27405.48, bandPos: -0.16, vsEma: -302.23 },
  { tf: '15m', open: 1, high: 2, low: 1, close: 2, green: true, red: false, bbUpper: 10, bbMiddle: 5, bbLower: 0, ema9: 4, bandPos: 0.62, vsEma: 1.5 },
  { tf: '60m', open: 1, high: 2, low: 1, close: 2, green: true, red: false, bbUpper: 10, bbMiddle: 5, bbLower: 0, ema9: 4, bandPos: 1.2, vsEma: 0 },
];
const D = {
  source: { priced: 'NDX', signals: '/NQ', dataset: 'backtest-data-5m-combined', fills: { within: '1-minute candles inside each 5m bar' } },
  summary: { result: -410, floor: 30, settle: 26517.05, signalsFired: 2, opensPlaced: 2, opensFilled: 1, covered: 1, uncovered: 0, refused: 1, cancelled: 0, restruck: 1, expired: 0 },
  contexts: [{ name: 'the 1-minute table', present: false, detail: 'not here' }], warnings: ['Careful: <b>not</b> comparable'], simulateOnly: true,
  bars: [
    { epoch: T, et: '11/19 10:40', signalClose: 27103.25, underlying: 27018.08, basis: 85.17, fifteen: false, openSide: 'bull', coverSide: null, reason: 'agg-green-stopped', held: { bull: false, bear: false }, trace, indicators: ind, markers: ['m1'] },
    { epoch: T + M5, et: '11/19 10:45', signalClose: 27110, underlying: 27030, basis: 80, fifteen: true, openSide: null, coverSide: null, reason: '<script>alert(1)</script>', held: { bull: false, bear: false }, trace: null, indicators: ind, markers: [] },
    { epoch: T + 3 * M5, et: '11/19 10:55', signalClose: 27130, underlying: 27045.66, basis: 84.34, fifteen: false, openSide: 'bear', coverSide: 'bull', reason: 'flip', held: { bull: false, bear: false }, trace: { error: 'boom' }, indicators: ind, markers: ['m2', 'm3', 'm6'] },
    { epoch: T + 7 * M5, et: '11/19 11:15', signalClose: 27276, underlying: 27193.57, basis: 82.43, fifteen: true, openSide: null, coverSide: null, reason: 'agg-none', held: { bull: true, bear: false }, trace, indicators: ind, markers: ['m4', 'm5'] },
  ],
  orders: [
    { id: 'o1', kind: 'open', side: 'bull', legs: legsBull, legsText: '+C27020 -C27040', width: 20, reason: 'agg-green-stopped', anchor: 27031.08, reopen: false, restingAtCeiling: false, status: 'filled',
      placed: { epoch: T, et: '11/19 10:40', underlying: 27018.08, price: 9.35, fracOfWidth: 0.47 }, fill: { epoch: T + 3 * M5, et: '11/19 10:55', underlying: 27045.66, price: 9.8 }, walkedFrom: 9.35, ceiling: 11, end: null,
      covers: [{ legs: legsTent, legsText: '-P27040 +P27060', source: 'reversal', rest: { epoch: T + 7 * M5, et: '11/19 11:15', underlying: 27193.57, price: 4.65 },
        filledLegs: legsTent, filledLegsText: '-P27040 +P27060', fill: { epoch: T + 7 * M5, et: '11/19 11:15', underlying: 27193.57, price: 4.65, lockedFloor: 555, giveUp: false } }],
      result: { covered: true, atSettle: 555, openAlone: -980, coverStillResting: null } },
    { id: 'o2', kind: 'open', side: 'bear', legs: [{ side: 'long', type: 'P', strike: 27710 }, { side: 'short', type: 'P', strike: 27690 }], legsText: '+P27710 -P27690', width: 20, reason: 'flip', anchor: null, reopen: false, restingAtCeiling: true, status: 're-struck',
      placed: { epoch: T + 3 * M5, et: '11/19 10:55', underlying: 27045.66, price: 10, fracOfWidth: 0.5 }, fill: null, end: { epoch: T + 7 * M5, et: '11/19 11:15', underlying: 27193.57, price: 10, why: 'at its ceiling without a fill' }, covers: [], result: null },
    { id: 'h3', kind: 'floor-raise', side: 'neutral', legs: legsBull, legsText: '+C27570 -C27580', width: 10, reason: 'floor-raise hedge', anchor: null, status: 'filled', placed: null,
      fill: { epoch: T + 3 * M5, et: '11/19 10:55', underlying: 27045.66, price: 0.5 }, end: null, covers: [], result: { covered: false, atSettle: -50, openAlone: -50, coverStillResting: null } },
  ],
  refusals: [{ id: 'r1', epoch: T + 3 * M5, et: '11/19 10:55', underlying: 27045.66, side: 'bear', action: 'open-skip-governor', why: 'the day-loss cap would be breached', legsText: '+P27000 -P26980', price: 9.9, detail: "the book's floor would be -2400; the cap is -2000" }],
  markers: [
    { id: 'm1', order: 'o1', kind: 'open-placed', side: 'bull', epoch: T, text: 'bull open placed +C27020 -C27040 at 9.35' },
    { id: 'm2', order: 'o1', kind: 'open-fill', side: 'bull', epoch: T + 3 * M5, text: 'bull open filled +C27020 -C27040 at 9.8' },
    { id: 'm3', order: 'o2', kind: 'open-placed', side: 'bear', epoch: T + 3 * M5, text: 'bear open placed +P27710 -P27690 at 10' },
    { id: 'm4', order: 'o1', kind: 'cover-fill', side: 'bull', epoch: T + 7 * M5, text: 'cover filled -P27040 +P27060 at 4.65' },
    { id: 'm5', order: 'o2', kind: 'open-end', side: 'bear', epoch: T + 7 * M5, text: 'bear open re-struck +P27710 -P27690' },
    { id: 'm6', refusal: 'r1', kind: 'refused', side: 'bear', epoch: T + 3 * M5, text: 'bear open refused: the day-loss cap would be breached' },
  ],
};

// the closes table
{
  const h = SI.barsTableHtml(D, T + M5);
  ok(count(h, /<tr data-epoch="/g) === 4 && D.bars.every((b) => h.includes(`data-epoch="${b.epoch}"`)), 'one row per 5m close, each carrying its epoch');
  ok(count(h, /class="cur/g) === 1 && new RegExp(`data-epoch="${T + M5}" class="cur`).test(h), 'the selected close is marked');
  ok(/open bull<\/span>[^<]*<span class="why">agg-green-stopped/.test(h), 'a fired close shows the side and the reason');
  ok(h.includes('cover bull') && h.includes('open bear'), 'a close that opens and covers shows both');
  ok(!h.includes('<script>') && h.includes('&lt;script&gt;'), 'a reason is escaped, never injected');
  ok(h.includes('△ bull open placed +C27020 -C27040 at 9.35') && h.includes('⊖ bear open refused'), 'what the engine did is listed with the glyph the chart uses');
  ok(count(h, /class="[^"]*acted/g) === 3 && count(h, /class="[^"]*fired/g) === 2, 'rows are flagged for the "only where something happened" filter');
  ok(count(h, /<span class="q"/g) === 2, 'a close where a 15m candle closed is flagged');
  ok(h.includes('<th class="num">NDX</th>') && h.includes('27018.08') && h.includes('27103.25'), 'both prices, named');
}
// the order list
{
  const h = SI.ordersTableHtml(D, 'o2');
  ok(count(h, /<tr data-order="/g) === 3 && /data-order="o2"[^>]*class="cur"/.test(h), 'one row per order; the selected one marked');
  ok(h.includes('filled 9.80') && h.includes('covered 4.65 at 11:15') && /class="num pos">\+\$555</.test(h), 'a filled, covered order: fill, cover and result');
  ok(/re-struck/.test(h) && /data-order="o2"[\s\S]*?<td class="num ">—<\/td>/.test(h), 'an order that never filled has no result');
  ok(h.includes('floor-raise hedge') && /class="num neg">-\$50</.test(h), 'a hedge is listed with its result');
}
// one order's life
{
  const h = SI.orderCardHtml(D.orders[0], T + 3 * M5, 'NDX');
  ok(h.includes('placed at <b>9.35</b> (0.47 of the 20-wide)'), 'placed: price and share of the width');
  ok(h.includes('filled at <b>9.80</b> (walked up from 9.35; ceiling 11.00)'), 'filled: price, where it walked from, the ceiling');
  ok(h.includes('cover placed') && h.includes('cover filled <span class="legs">-P27040 +P27060</span> at <b>4.65</b>') && h.includes('locks <b class="pos">+$555</b>'), 'the cover: legs, price and what it locks');
  ok(h.includes('At the settle: <b class="pos">+$555</b>') && h.includes('the open alone would have been -$980'), 'the result, and what holding would have paid');
  ok(count(h, /<li data-epoch="/g) === 4 && count(h, /class="here"/g) === 1 && new RegExp(`data-epoch="${T + 3 * M5}" class="here"`).test(h), 'four steps, the one at this close highlighted');
  ok(h.includes('strikes centred on 27031.08 (NDX)'), 'an anchored open says where its strikes were centred, in the pricing series');
  const u = SI.orderCardHtml(D.orders[1], T, 'NDX');
  ok(u.includes('resting at the ceiling') && u.includes('<b>re-struck</b> unfilled at 10.00') && u.includes('Never filled: no position, no result'), 'an open that never filled says so and shows no result');
  const hd = SI.orderCardHtml(D.orders[2], T, 'NDX');
  ok(hd.includes('bought at <b>0.50</b>') && hd.includes('held uncovered to the settle') && !hd.includes('placed at'), 'a hedge: bought, held, never "placed"');
}
// the trace
{
  const h = SI.traceHtml(trace);
  ok(count(h, /chip fired">FIRED/g) === 1 && /FIRED<\/span><\/td><td><b>green run stopped/.test(h), 'the trigger that fired is the one marked FIRED');
  ok(count(h, /chip no">not met/g) === 1 && count(h, /chip off">off/g) === 1, 'the others: not met, or switched off');
  ok(h.includes('✓ a green run of 3+ rows <b>3</b>') && h.includes('✗ 2 to 6 rows since it <b>48</b>'), 'each condition with its tick and its value');
  ok(h.includes('<span class="k">bbSum</span> <b>1.99</b>') && h.includes('<span class="gk">c5</span>') && h.includes('read as they stood'), 'the inputs: values, grouped candles and the note');
  ok(h.includes('holding <b>nothing</b>') && h.includes('judged on the <b>5m</b> close'), 'what was held and which close was judged');
  ok(/could not be built: boom/.test(SI.traceHtml({ error: 'boom' })) && /No trace/.test(SI.traceHtml(null)), 'a failed or absent trace says so');
}
// the indicators
{
  const h = SI.indicatorsHtml(ind);
  ok(count(h, /<tr><td>/g) === 4 && h.includes('no candle'), 'one row per timeframe; a missing one says so');
  ok(h.includes('below the lower band') && h.includes('above the upper band') && h.includes('upper half'), 'where the price sits in each band');
  ok(h.includes('27989.42') && h.includes('27224.53') && h.includes('27405.48') && /class="num neg">-302\.23/.test(h), 'the band and average values, and the distance from the 9EMA');
}
// the detail panel
{
  const h = SI.detailHtml(D, { epoch: T + 3 * M5, order: 'o2' });
  ok(/<h3>10:55 ET/.test(h) && h.includes('NDX <b>27045.66</b>') && h.includes('/NQ <b>27130.00</b>'), 'the close and both prices');
  ok(h.includes('uncovered going in: <b>nothing</b>') && SI.detailHtml(D, { epoch: T + 7 * M5 }).includes('uncovered going in: <b>a bull</b>'), 'what was held uncovered going into the close');
  ok(h.indexOf('data-order="o2"') > 0 && h.indexOf('data-order="o2"') < h.indexOf('data-order="o1"'), 'the clicked order leads; the other orders touched at this close follow');
  ok(h.includes('open refused</b> — the day-loss cap would be breached') && h.includes('the cap is -2000'), 'a refusal at this close is shown with its reason');
  ok(count(h, /class="si-order/g) === 3, 'two orders and one refusal');
  ok(h.includes('open bear') && h.includes('cover bull') && h.includes('could not be built: boom'), 'the signal at this close and its trace');
  const q = SI.detailHtml(D, { epoch: T + M5 });
  ok(q.includes('Nothing was placed, filled, cancelled or refused at this close') && q.includes('no signal') && q.includes('a 15-minute candle closed too'), 'a quiet close says nothing happened and still shows the signal state');
  ok(!q.includes('<script>'), 'and escapes it');
  ok(/Click a marker/.test(SI.detailHtml(D, { epoch: 1 })) && /Click a marker/.test(SI.detailHtml(D, null)), 'nothing selected: a prompt');
}
// header pieces
{
  ok(SI.warningsHtml(D).includes('&lt;b&gt;not&lt;/b&gt;') && count(SI.warningsHtml(D), /si-warn/g) === 1, 'warnings are shown, escaped');
  const s = SI.sourceHtml(D);
  ok(s.includes('priced on <b>NDX</b>') && s.includes('class="bad">✗ the 1-minute table (not here)') && s.includes('simulate-only'), 'the source line: pricing, a missing context in red, simulate-only');
  const m = SI.summaryHtml(D);
  ok(/Result at settle<\/span><b class="neg">-\$410/.test(m) && /Locked floor<\/span><b class="pos">\+\$30/.test(m) && m.includes('0 / 1 / 0'), 'the summary chips');
}
// a clicked candle -> the close it stands for
{
  ok(SI.barForCandle(D, { t: T - M5, end: T }).epoch === T, 'a 5m candle: the close at its end');
  ok(SI.barForCandle(D, { t: T - 3 * M5 + 3 * M5, end: T + 3 * M5 }).epoch === T + 3 * M5, 'a 15m candle: the close at its end');
  ok(SI.barForCandle(D, { t: T + M5, end: T + 2 * M5 }) === null, 'a candle with no close in it (a gap in the list): nothing');
  ok(SI.barForCandle(D, { t: T + 3 * M5, end: T + 6 * M5 }) === null && SI.barForCandle(D, { t: T + 4 * M5, end: T + 8 * M5 }).epoch === T + 7 * M5, 'a longer candle: the last close inside it');
  ok(SI.barForCandle(D, { t: T - 10 * M5, end: T - 9 * M5 }) === null && SI.barForCandle({ bars: [] }, { t: 0, end: 1 }) === null, 'before the session, or no bars: nothing');
}

// ── and a real day, when the dataset is here: nothing undefined reaches the page ───────────────────────────────
(async () => {
  const DIR = path.join(__dirname, '../../../tests/backtest/backtest-data-5m-combined');
  if (fs.existsSync(DIR)) {
    const I = require('../../src/candle-spread/backtest/inspect-day');
    const dates = I.availableDates();
    for (const [variant, date] of [['v9-20', dates[dates.length - 2]], ['v30-20', dates[dates.length - 2]], ['v4-40', dates[dates.length - 3]], ['v12-20', dates[dates.length - 2]]]) {
      let x; try { x = await I.inspectDay({ date, variant }); } catch (e) { if (e.code === 'NO_SESSION') continue; throw e; }
      const html = [SI.summaryHtml(x), SI.sourceHtml(x), SI.warningsHtml(x), SI.barsTableHtml(x, null), SI.ordersTableHtml(x, null)]
        .concat(x.bars.map((b) => SI.detailHtml(x, { epoch: b.epoch }))).concat(x.orders.map((o) => SI.orderCardHtml(o, null, x.source.priced))).join('\n');
      ok(!/undefined|NaN|\[object Object\]/.test(html), `${variant} ${date}: no undefined, NaN or raw object in anything the page draws (${html.length} chars)`);
      ok(count(SI.barsTableHtml(x, null), /<tr data-epoch="/g) === x.bars.length && count(SI.ordersTableHtml(x, null), /<tr data-order="/g) === x.orders.length, `${variant} ${date}: every close and every order has its row`);
    }
  } else console.log('  (backtest dataset not present: the real-day check is skipped)');
  console.log(`strategy inspector view: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
