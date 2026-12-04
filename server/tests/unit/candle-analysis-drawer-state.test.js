'use strict';
// AGGREGATED ANALYSIS DRAWER KEEPS ITS STATE (2026-12-04). The index page re-renders every candle-analysis drawer on
// each data refresh. The 1m/5m/15m/60m drawers kept their open/closed state; the aggregated drawer was rebuilt
// hard-coded closed, so it snapped shut on every refresh. Both now read the state from the live DOM first.
//
// Runs client/lib/candle-analysis.js in a vm with a tiny fake DOM: an element's innerHTML is parsed for the
// `id="...-details" ... style="display: X"` and `id="...-toggle" ...>ARROW<` it renders.
// Run: node server/tests/unit/candle-analysis-drawer-state.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

const els = new Map();
function makeEl(id) {
  const el = { id, style: {}, textContent: '', _html: '' };
  Object.defineProperty(el, 'innerHTML', {
    get() { return this._html; },
    set(h) {
      this._html = h;
      for (const m of h.matchAll(/id="([^"]+-details)"[^>]*style="display: (\w+);?"/g)) { const d = makeEl(m[1]); d.style.display = m[2]; els.set(m[1], d); }
      for (const m of h.matchAll(/id="([^"]+-toggle)"[^>]*>([▼▲])</g)) { const t = makeEl(m[1]); t.textContent = m[2]; els.set(m[1], t); }
    },
  });
  return el;
}
const document = { getElementById: (id) => els.get(id) || null };
const ctx = vm.createContext({ document, console: { log() {}, error() {} }, window: {}, setInterval() {}, clearInterval() {}, fetch: async () => ({}) });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'client', 'lib', 'candle-analysis.js'), 'utf8'), ctx);

const ID = 'candle-analysis-aggregated';
els.set(ID, makeEl(ID));
const data = { candles: [{ timeEST: '10:00', close: 21000, trendSum: 1, bbSum: 0.5, bbScore: 0.1, trendScore: 1 }] };
const render = () => vm.runInContext(`displayAggregatedAnalysis('${ID}', ${JSON.stringify(data)})`, ctx);
const shown = () => els.get(`${ID}-details`).style.display;

render();
ok(shown() === 'none', 'first render: closed by default');
vm.runInContext(`toggleCandleAnalysis('${ID}')`, ctx);
ok(shown() === 'block', 'the toggle opens it');
render();
ok(shown() === 'block', 'a data refresh keeps it OPEN (the bug: it snapped shut)');
ok(els.get(`${ID}-toggle`).textContent === '▲', 'and the arrow still says open');
render();
ok(shown() === 'block', 'still open after a second refresh');
vm.runInContext(`toggleCandleAnalysis('${ID}')`, ctx);
render();
ok(shown() === 'none', 'closed by the user -> stays closed after a refresh');
ok(els.get(`${ID}-toggle`).textContent === '▼', 'and the arrow says closed');

// the timeframe drawers still behave (shared helper)
const TF = 'candle-analysis-5m'; els.set(TF, makeEl(TF));
const tf = { candles: [{ timeEST: '10:00', open: 1, high: 2, low: 0.5, close: 1.5, indicators: {} }], trendScore: 0, bbScore: 0 };
const renderTf = () => vm.runInContext(`displayCandleAnalysis('${TF}', ${JSON.stringify(tf)}, '5m')`, ctx);
renderTf(); ok(els.get(`${TF}-details`).style.display === 'none', '5m: closed by default');
vm.runInContext(`toggleCandleAnalysis('${TF}')`, ctx); renderTf();
ok(els.get(`${TF}-details`).style.display === 'block', '5m: stays open across a refresh');

console.log(`candle-analysis drawer state: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
