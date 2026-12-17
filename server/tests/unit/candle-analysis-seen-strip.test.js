'use strict';
// THE DRAWER'S "SEEN" COLUMN (2026-12-16): how a row's colour changed during the minutes its 15m candle was forming.
//   server  signals/agg-rows.seenStrip + persistence/candle-analyzer.seenStrips / createAggregatedAnalysis: one
//           character per minute ('g' | 'r' | 'b' | '-'), at most 15, null until the 15m bands have history
//   client  client/lib/candle-analysis.js seenStripCell: 3px per minute in a 45px cell, oldest on the left
// Run: node server/tests/unit/candle-analysis-seen-strip.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const AG = require('../../src/candle-spread/signals/agg-rows');
const CA = require('../../src/persistence/candle-analyzer');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

const fx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'agg-rows-served-nq-2026-12-16.json'), 'utf8'));
const chron = fx.rows.map((r) => ({ day: r[0], m: r[1], open: r[2], high: r[3], low: r[4], close: r[5] }));
const b = AG.build(chron);

// ── server: the strip of one row ────────────────────────────────────────────────────────────────────────────────
{
  let n = 0, lastOk = 0, lenOk = 0, changed = 0, never = 0;
  for (let i = 0; i < chron.length; i++) { if (!AG.warm(b, i) || b.e15[i] >= chron.length - 1) continue; n++;
    const s = AG.seenStrip(b, i), settled = AG.colourOf(fx.rows[i][6]);
    if ((settled ? settled[0] : '-') === s[s.length - 1]) lastOk++;
    if (s.length === 15 - (chron[i].m % 15)) lenOk++;
    if (new Set(s).size > 1) changed++; else never++; }
  ok(n > 500, `warmed-up rows with a closed 15m candle (${n})`);
  ok(lastOk === n, `the last character is the colour the page shows for the row (${lastOk} of ${n})`);
  ok(lenOk === n, `one character per minute from the row to the end of its 15m candle (${lenOk} of ${n})`);
  ok(changed > 20 && never > changed, `some rows repaint and most do not (${changed} changed, ${never} did not)`);
  const first = chron.findIndex((c, i) => AG.warm(b, i));
  ok(b.n15[first] === 19 && b.n15[first - 1] === 18 && chron[first].m % 15 === 0, 'a row is warm from the 20th 15m candle on');
  const i0 = chron.findIndex((c, i) => AG.warm(b, i) && c.m % 15 === 0), i14 = i0 + 14;
  ok(AG.seenStrip(b, i0).length === 15 && AG.seenStrip(b, i14).length === 1, 'the first minute of a 15m candle has 15 looks, the last has one');
  const end = chron.length - 1;
  ok(AG.seenStrip(b, end).length === 1 && AG.seenStrip(b, end - 3).length <= 4, 'rows of the candle still forming show only the minutes so far');
  ok(/^[grb-]+$/.test(AG.seenStrip(b, i0)), 'only g, r, b and -');
  const k = (() => { for (let i = first; i < end - 20; i++) { const s = AG.seenStrip(b, i); if (new Set(s).size > 1) return i; } return -1; })();
  const s = AG.seenStrip(b, k); let good = true;
  for (let j = 0; j < s.length; j++) { const c = AG.colourOf(AG.bbSumAt(b, k, k + j)); if ((c ? c[0] : '-') !== s[j]) good = false; }
  ok(good, 'character j is the row as seen j minutes after it appeared');
}
// ── server: the analyzer attaches it ────────────────────────────────────────────────────────────────────────────
{
  // December: ET = UTC-5. Newest first, as the analyzer holds its candles.
  const epoch = (day, m) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), 5, m);
  const c1 = chron.map((c) => ({ datetime: epoch(c.day, c.m), open: c.open, high: c.high, low: c.low, close: c.close, bbScore: 0, trendScore: 0 })).reverse();
  const strips = CA.seenStrips(c1);
  ok(strips.length === c1.length && strips[strips.length - 1] === null && typeof strips[0] === 'string', 'newest first like the input; the oldest rows (no 15m history yet) have none');
  let same = true; for (let i = 0; i < chron.length; i++) { const want = AG.warm(b, i) ? AG.seenStrip(b, i) : null; if (strips[chron.length - 1 - i] !== want) same = false; }
  ok(same, 'the analyzer\'s strips are the module\'s, row for row (its ET bucketing matches)');
  const quiet = console.log; console.log = () => {};
  let agg; try { agg = CA.createAggregatedAnalysis({ '1m': { candles: c1 }, '5m': {}, '15m': {} }); } finally { console.log = quiet; }
  ok(agg.candles.length === c1.length && agg.candles[0].seen === strips[0] && agg.candles[200].seen === strips[200] && agg.candles[agg.candles.length - 1].seen === null, 'createAggregatedAnalysis puts `seen` on every row');
  ok(agg.candles[0].bbSum === 0 && agg.candles[0].trendSum === 0 && agg.candles[0].close === c1[0].close, 'and leaves the rest of the row as it was');
  const bad = c1.map((c, i) => (i === 5 ? { ...c, datetime: 'x' } : c));
  console.log = () => {}; const err = console.error; console.error = () => {};
  let agg2; try { agg2 = CA.createAggregatedAnalysis({ '1m': { candles: bad }, '5m': {}, '15m': {} }); } finally { console.log = quiet; console.error = err; }
  ok(agg2.candles.length === bad.length, 'a strip failure never costs the table');
}
// ── client: the cell ────────────────────────────────────────────────────────────────────────────────────────────
{
  const els = new Map();
  const el = { id: 'd', style: {}, _html: '' }; Object.defineProperty(el, 'innerHTML', { get() { return this._html; }, set(h) { this._html = h; } }); els.set('d', el);
  const ctx = vm.createContext({ document: { getElementById: (id) => els.get(id) || null }, console: { log() {}, error() {} }, window: {}, setInterval() {}, clearInterval() {}, fetch: async () => ({}) });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'client', 'lib', 'candle-analysis.js'), 'utf8'), ctx);
  const cell = (seen) => vm.runInContext(`seenStripCell(${JSON.stringify(seen)})`, ctx);
  const full = cell('gggg--bbbbbbbbb');
  ok(/width: 45px/.test(full) && /class="seen-strip" style="width: 45px;/.test(full), '15 minutes fill the 45px cell');
  ok(/rgb\(40, 167, 69\) 0px 12px, #cfcfcf 12px 18px, rgb\(13, 110, 253\) 18px 45px/.test(full), `3px per minute, oldest on the left, equal neighbours merged (${(full.match(/linear-gradient\([^)]*\)[^)]*\)[^)]*\)/) || [''])[0].slice(0, 120)})`);
  ok(/title="as seen, minute by minute: green, green, green, green, none, none, blue[^"]*\(2 changes\)"/.test(full), 'the tooltip spells the minutes out and counts the changes');
  const short = cell('rr');
  ok(/class="seen-strip" style="width: 6px;/.test(short) && /rgb\(220, 53, 69\) 0px 6px/.test(short) && /\(0 changes\)/.test(short) && /<div style="width: 45px;/.test(short), 'a row seen for two minutes draws 6px inside the same 45px cell');
  ok(/\(1 change\)/.test(cell('gb')), 'singular');
  const none = cell(null);
  ok(/class="seen-cell"/.test(none) && !/seen-strip/.test(none) && /width: 45px/.test(none), 'no strip yet: an empty 45px cell, not a broken row');
  // in the table
  const data = { candles: [{ timeEST: '10:01', close: 21000, trendSum: 1, bbSum: 2.4, seen: 'ggg-' }, { timeEST: '10:00', close: 21001, trendSum: 1, bbSum: 0.1 }] };
  vm.runInContext(`displayAggregatedAnalysis('d', ${JSON.stringify(data)})`, ctx);
  const html = el.innerHTML;
  ok(/<th title="[^"]*3px per minute[^"]*">Seen<\/th>/.test(html) && html.indexOf('>Seen<') > html.indexOf('>15m BB<'), 'the column is added after the existing ones');
  ok((html.match(/class="seen-cell"/g) || []).length === 2 && (html.match(/class="seen-strip"/g) || []).length === 1, 'every row has the cell; only rows with data have a strip');
  ok((html.match(/<th[ >]/g) || []).length === 11 && /Trend Σ/.test(html) && /BB Σ/.test(html), 'the ten existing columns are still there');
}
console.log(`candle-analysis seen strip: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
