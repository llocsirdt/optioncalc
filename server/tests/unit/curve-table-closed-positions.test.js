'use strict';
// STRIKE TABLE: CLOSED AND REDUCED POSITIONS (2026-12-28).
//   client/lib/closed-positions.js   how much of each side of a contract has been closed, and the cell drawn for it
//   client/lib/oc.js                 the Processed Output strike table (formatCurveTable inside processInput)
//   client/styles.css                the paler tints
// The table shows the net quantity at each strike, so a position that had been bought back left a blank cell and
// one that was partly closed just showed a smaller number. What this guards:
//   - a contract with nothing left shows 0 and then the closed quantity in parentheses, on a pale tint of the side
//     it was on; the quantity still held always comes first, a 0 included   (the user's rule, 2026-12-28)
//   - the number in parentheses is signed as the closing order, the opposite of the position it closed: a buy to
//     close is (+n), a sell to close is (-n)   (the user's rule, 2026-12-28)
//   - a contract still held keeps its solid cell and carries the closed part in parentheses after it
//   - which side was closed comes from the order of the legs (newest first in the optionArray; trade times when
//     every leg has one), and it agrees with Fidelity's own CLOSING flags on an import
//   - a book with no closes draws exactly the cells it always drew
// The table section runs the page's real processInput() in a sandbox, so it fails if the table stops using any of it.
// Run: node server/tests/unit/curve-table-closed-positions.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} (got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)})`);
const ROOT = path.join(__dirname, '../../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// ── the page's scripts, loaded the way index.html loads them, against a stand-in DOM ───────────────────────────
const els = {};
const mkEl = (id) => ({ id, style: {}, dataset: {}, value: '', innerHTML: '', textContent: '', children: [],
  classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
  addEventListener() {}, removeEventListener() {}, appendChild() {}, setAttribute() {}, getAttribute: () => null,
  querySelector: () => null, querySelectorAll: () => [], focus() {}, remove() {} });
const el = (id) => (els[id] = els[id] || mkEl(id));
const store = {};
const sandbox = {
  console: { log() {}, warn() {}, info() {}, error() {} },
  document: { getElementById: el, querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
    createElement: () => mkEl(''), hidden: false, body: mkEl('body') },
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, addEventListener() {},
  location: { protocol: 'file:', search: '', href: 'file:///x' }, navigator: {},
  fetch: () => Promise.reject(new Error('no network in tests')),
};
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const f of ['shared/portfolio-risk.js', 'client/lib/chart.js', 'client/lib/closed-positions.js', 'client/lib/oc.js',
  'client/lib/broker-import.js', 'client/lib/broker-parsers/fidelity.js']) {
  vm.runInContext(read(f), sandbox, { filename: f });
}
vm.runInContext('ChartModule.drawChart = () => {};', sandbox);          // the chart needs d3; the table does not
const CP = sandbox.ClosedPositions;
const plain = (x) => JSON.parse(JSON.stringify(x));

// "-2c27920@-1218" -> { qty, type, strike }
const leg = (s, epoch) => {
  const m = s.match(/^([+-]?\d+)([cp])(\d+)/);
  const o = { qty: parseInt(m[1], 10), type: m[2], strike: parseFloat(m[3]) };
  if (epoch !== undefined) o.epoch = epoch;
  return o;
};
const legs = (...s) => s.map((x) => leg(x));
// the tally of legs given OLDEST FIRST, as plain { c27920: { net, closedLong, closedShort } }
const tallyOf = (oldest) => {
  const out = {};
  CP.tally(oldest).forEach((c, k) => { out[k] = { net: c.net, closedLong: c.closedLong, closedShort: c.closedShort }; });
  return out;
};
const T = (net, closedLong, closedShort) => ({ net, closedLong, closedShort });

// ── 1. the tally: what counts as closed ────────────────────────────────────────────────────────────────────────
eq(tallyOf(legs('-2c27920', '2c27920')), { c27920: T(0, 0, 2) }, '1a a short bought back in full: 2 short closed, none held');
eq(tallyOf(legs('1p27950', '-1p27950')), { p27950: T(0, 1, 0) }, '1b a long sold in full: 1 long closed, none held');
eq(tallyOf(legs('-3c27930', '1c27930')), { c27930: T(-2, 0, 1) }, '1c a short partly bought back: still short 2, 1 closed');
eq(tallyOf(legs('4p27800', '-1p27800', '-2p27800')), { p27800: T(1, 3, 0) }, '1d two sells against a long: closes add up');
eq(tallyOf(legs('-2c27960', '3c27960')), { c27960: T(1, 0, 2) }, '1e a buy larger than the short closes it and opens a long with the rest');
eq(tallyOf(legs('2c27960', '-3c27960')), { c27960: T(-1, 2, 0) }, '1f and the mirror: a sell larger than the long');
eq(tallyOf(legs('1p27950', '-1p27950', '-1p27950', '1p27950')), { p27950: T(0, 1, 1) }, '1g closed, re-opened the other way, closed again: both sides counted');
eq(tallyOf(legs('-1c27900', '-1c27900', '1c27940')), { c27900: T(-2, 0, 0), c27940: T(1, 0, 0) }, '1h adding to a position closes nothing');
eq(tallyOf(legs('-2c27920', '2p27920')), { c27920: T(-2, 0, 0), p27920: T(2, 0, 0) }, '1i a put never closes a call at the same strike');
eq(tallyOf(legs('-2c27920', '2c27930')), { c27920: T(-2, 0, 0), c27930: T(2, 0, 0) }, '1j nor does another strike');
eq(tallyOf([{ qty: 0, type: null, strike: null, costAdjustment: 2000 }, ...legs('-1c27900', '1c27900')]), { c27900: T(0, 0, 1) },
  '1k a standalone cost adjustment is not a leg');
eq(tallyOf([]), {}, '1l no legs, no entries');

// ── 2. the order: newest first in the optionArray, trade times when every leg has one ──────────────────────────
const strikes = (list) => plain(list.map((o) => `${o.qty}${o.type}${o.strike}`));
eq(strikes(CP.oldestFirst(legs('1c3', '1c2', '1c1'))), ['1c1', '1c2', '1c3'], '2a without times the array is read last leg first');
eq(strikes(CP.oldestFirst([leg('1c1', 100), leg('1c3', 300), leg('1c2', 200)])), ['1c1', '1c2', '1c3'], '2b with a time on every leg, by time');
eq(strikes(CP.oldestFirst([leg('1c4', 200), leg('1c3', 200), leg('1c2', 100), leg('1c1', 100)])), ['1c1', '1c2', '1c3', '1c4'],
  '2c legs that share a time keep the newest-first reading between them');
eq(strikes(CP.oldestFirst([leg('1c1', 100), leg('1c2', 300), leg('1c3')])), ['1c3', '1c2', '1c1'],
  '2d one leg without a time: times are not used at all, even where they disagree with the array');
eq(strikes(CP.oldestFirst([{ qty: 0, type: null, strike: null, costAdjustment: 5 }, leg('1c1')])), ['1c1'], '2e cost adjustments are dropped');
// the same two legs, either way round: the side that was closed follows the order
eq(tallyOf(CP.oldestFirst(legs('2c27920', '-2c27920'))), { c27920: T(0, 0, 2) }, '2f sold first (at the end of the array), then bought: a short was closed');
eq(tallyOf(CP.oldestFirst(legs('-2c27920', '2c27920'))), { c27920: T(0, 2, 0) }, '2g bought first, then sold: a long was closed');
eq(tallyOf(CP.oldestFirst([leg('-2c27920', 100), leg('2c27920', 200)])), { c27920: T(0, 0, 2) }, '2h times override the array order');

// ── 3. the cell ────────────────────────────────────────────────────────────────────────────────────────────────
const cell = (net, closedLong, closedShort) => CP.cellHtml({ type: 'c', strike: 1, net, closedLong, closedShort });
eq(CP.cellHtml(null), '<td></td>', '3a nothing at this strike: an empty cell');
eq(CP.cellHtml(undefined), '<td></td>', '3b same for undefined');
eq(cell(1, 0, 0), '<td class="position-long">+1</td>', '3c a long with no closes: the cell as it always was');
eq(cell(-2, 0, 0), '<td class="position-short">-2</td>', '3d a short with no closes: the cell as it always was');
eq(cell(0, 0, 2), '<td class="position-closed closed-short" title="none held now · 2 short closed (bought back)">0<span class="closed-qty">(+2)</span></td>', '3e a short closed in full by a buy: pale red, 0 then (+2)');
eq(cell(0, 1, 0), '<td class="position-closed closed-long" title="none held now · 1 long closed (sold)">0<span class="closed-qty">(-1)</span></td>', '3f a long closed in full by a sell: pale green, 0 then (-1)');
eq(cell(0, 1, 1), '<td class="position-closed closed-both" title="none held now · 1 long closed (sold) · 1 short closed (bought back)">0<span class="closed-qty">(-1) (+1)</span></td>', '3g both sides closed: grey, 0 then both numbers');
eq(cell(-2, 0, 1), '<td class="position-short position-reduced" title="short 2 now · 1 short closed (bought back)">-2<span class="closed-qty">(+1)</span></td>', '3h a reduced short: solid red, -2 then (+1) for the buy');
eq(cell(3, 2, 0), '<td class="position-long position-reduced" title="long 3 now · 2 long closed (sold)">+3<span class="closed-qty">(-2)</span></td>', '3i a reduced long: solid green, +3 then (-2) for the sell');
eq(cell(1, 0, 2), '<td class="position-long position-reduced" title="long 1 now · 2 short closed (bought back)">+1<span class="closed-qty">(+2)</span></td>', '3j a short closed and a long opened: solid green with the buy that closed the short after it');

// ── 4. the table, through the page's own processInput() ────────────────────────────────────────────────────────
// Rows of the first (or n-th) strike table as { strike: [callsCell, putsCell] }, only for rows with something in them.
function table(input, n = 0) {
  el('textInput').value = JSON.stringify(input);
  el('output').innerHTML = '';
  sandbox.processInput();
  const html = el('output').innerHTML;
  const tables = html.split('<table class="curve-table">').slice(1);
  const rows = {};
  ((tables[n] || '').split('</tbody>')[0].match(/<tr[^>]*>.*?<\/tr>/g) || []).forEach((tr) => {
    const tds = tr.match(/<td[^>]*>.*?<\/td>/g) || [];
    if (tds.length !== 5) return;
    const strike = tds[0].replace(/<[^>]+>/g, '');
    if (tds[3] !== '<td></td>' || tds[4] !== '<td></td>') rows[strike] = [tds[3], tds[4]];
  });
  return { rows, html, count: tables.length };
}
const txt = (td) => td.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const cls = (td) => (td.match(/class="([^"]*)"/) || [, ''])[1];

// every kind of cell in one book; written oldest first here, the optionArray wants newest first
const OLDEST = ['-3c27930@-900', '1c27900@700', '-1c27900@-650', '1c27930@250', '1p27950@400', '-1p27950@-300',
  '-1p27950@-350', '1p27950@200', '-2c27960@-500', '3c27960@600', '1c27940@300', '-1c27980@-100'];
const BOOK = OLDEST.slice().reverse().join(',');
const t = table({ optionArray: BOOK });
ok(!/Error:/.test(t.html), '4a the book processes without an error');
eq(Object.keys(t.rows), ['27900', '27930', '27940', '27950', '27960', '27980'], '4b a strike that was closed in full still has a marked row');
eq([cls(t.rows['27900'][0]), txt(t.rows['27900'][0])], ['position-closed closed-long', '0 (-1)'], '4c 27900 call, long sold: pale green 0 (-1)');
eq([cls(t.rows['27930'][0]), txt(t.rows['27930'][0])], ['position-short position-reduced', '-2 (+1)'], '4d 27930 call, short 3 with 1 bought back: -2 (+1)');
eq(t.rows['27940'][0], '<td class="position-long">+1</td>', '4e 27940 call, untouched: the plain cell');
eq([cls(t.rows['27950'][1]), txt(t.rows['27950'][1])], ['position-closed closed-both', '0 (-1) (+1)'], '4f 27950 put, closed both ways: grey, 0 and both numbers');
eq(t.rows['27950'][0], '<td></td>', '4g and nothing in its Calls cell');
eq([cls(t.rows['27960'][0]), txt(t.rows['27960'][0])], ['position-long position-reduced', '+1 (+2)'], '4h 27960 call, short closed then long opened: +1 (+2)');
eq(t.rows['27980'][0], '<td class="position-short">-1</td>', '4i 27980 call, untouched: the plain cell');
ok(/class="curve-strike-row"><td>27900<\/td>/.test(t.html), '4j the fully closed strike keeps the held-strike row highlight');

// the array is read newest first: the same legs the other way round close the other side
const flipped = table({ optionArray: '-2c27920@-1218,2c27920@668,1c27940@300' });
eq([cls(flipped.rows['27920'][0]), txt(flipped.rows['27920'][0])], ['position-closed closed-long', '0 (-2)'], '4k bought first then sold: a long was closed, by a sell');
const asTraded = table({ optionArray: '2c27920@668,-2c27920@-1218,1c27940@300' });
eq([cls(asTraded.rows['27920'][0]), txt(asTraded.rows['27920'][0])], ['position-closed closed-short', '0 (+2)'], '4l sold first then bought back: a short was closed, by a buy');

// a book with no closes: every cell is one the table drew before this feature
const openOnly = table({ optionArray: '1c27900@700,-2c27920@-900,1c27940@300,1p27800@200,-1p27780@-150' });
eq(openOnly.rows, { 27780: ['<td></td>', '<td class="position-short">-1</td>'], 27800: ['<td></td>', '<td class="position-long">+1</td>'],
  27900: ['<td class="position-long">+1</td>', '<td></td>'], 27920: ['<td class="position-short">-2</td>', '<td></td>'],
  27940: ['<td class="position-long">+1</td>', '<td></td>'] }, '4m no closes: the table is unchanged');
ok(!/position-closed|position-reduced|closed-qty/.test(openOnly.html), '4n and carries none of the new marks');

// trade times, handed over the way an import or a strategy run hands them, decide the order when every leg has one
sandbox.setPositionTimes('2c27920@668,-2c27920@-1218,1c27940@300', [100, 200, 300]);
const timed = table({ optionArray: '2c27920@668,-2c27920@-1218,1c27940@300' });
eq([cls(timed.rows['27920'][0]), txt(timed.rows['27920'][0])], ['position-closed closed-long', '0 (-2)'], '4o with times the buy came first: a long was closed');

// what-if legs (tempOptionArray) come after the book: one that offsets a held contract shows as closing it
const whatIf = table({ optionArray: '-2c27920@-1218,1c27940@300', tempOptionArray: '1c27920@400' }, 1);
eq(whatIf.count, 2, '4p a what-if draws the second (combined) table');
eq([cls(whatIf.rows['27920'][0]), txt(whatIf.rows['27920'][0])], ['position-short position-reduced', '-1 (+1)'], '4q in the combined table the what-if buy reduces the short');
const whatIfBook = table({ optionArray: '-2c27920@-1218,1c27940@300', tempOptionArray: '1c27920@400' }, 0);
eq(whatIfBook.rows['27920'][0], '<td class="position-short">-2</td>', '4r and the book table above it is untouched by the what-if');

// ── 5. a Fidelity import: the tally agrees with Fidelity's own CLOSING flags ───────────────────────────────────
const HEAD = 'Run Date,Account,Account Number,Action,Symbol,Description,Type,Price ($),Quantity,Commission ($),Fees ($),Accrued Interest ($),Amount ($),Settlement Date';
function row(what, cp, strike, price, qty, amount) {
  const desc = `${cp} (NDXP) NASDAQ 100 INDEX DEC 28 26 $${strike} (100 SHS)`;
  const q = qty < 0 ? `"${qty}"` : String(qty), a = amount < 0 ? `"${amount}"` : String(amount);
  return `12/28/2026,Brokerage,X00000000,YOU ${what} TRANSACTION ${desc} (Margin)," -NDXP261228${cp[0]}${strike}",${desc},Margin,${price},${q},1.1,0.01,"",${a},12/29/2026`;
}
const CSV = ['', '', HEAD,                                              // newest first, as Fidelity writes it
  row('SOLD CLOSING', 'PUT', 27800, 2.1, -1, 208.89),                    // sell to close 1 of the 3 long puts
  row('BOUGHT CLOSING', 'CALL', 27920, 3.34, 2, -668.22),                // buy back both short calls
  row('BOUGHT OPENING', 'PUT', 27800, 4.0, 3, -1203.33),
  row('SOLD OPENING', 'CALL', 27920, 6.1, -2, 1217.77),
  row('BOUGHT OPENING', 'CALL', 27900, 12.0, 1, -1201.11),
  '', 'Date downloaded 12/28/2026 04:00 pm'].join('\n');
const imported = sandbox.buildOptionArrayFromCsv(CSV, 'auto').groups[0];
eq(imported.closingCount, 2, '5a the import carries two closing orders');
const flagged = {};
imported.legs.filter((l) => l.closing).forEach((l) => {
  const k = `${l.type}${l.strike}`;
  flagged[k] = flagged[k] || { closedLong: 0, closedShort: 0 };
  if (l.qty > 0) flagged[k].closedShort += l.qty; else flagged[k].closedLong += -l.qty;
});
const derived = {};
CP.tally(CP.oldestFirst(imported.legs)).forEach((c, k) => { if (c.closedLong || c.closedShort) derived[k] = { closedLong: c.closedLong, closedShort: c.closedShort }; });
eq(derived, { c27920: { closedLong: 0, closedShort: 2 }, p27800: { closedLong: 1, closedShort: 0 } }, '5b read from the leg order: 2 short calls and 1 long put closed');
const sorted = (o) => Object.keys(o).sort().map((k) => [k, o[k]]);
eq(sorted(derived), sorted(flagged), '5c which is exactly what Fidelity flagged as CLOSING');
const imp = table({ optionArray: imported.optionArrayString });
eq([cls(imp.rows['27920'][0]), txt(imp.rows['27920'][0])], ['position-closed closed-short', '0 (+2)'], '5d the imported book shows the bought-back call as pale red 0 (+2)');
eq([cls(imp.rows['27800'][1]), txt(imp.rows['27800'][1])], ['position-long position-reduced', '+2 (-1)'], '5e and the partly sold put as +2 (-1)');
eq(imp.rows['27900'][0], '<td class="position-long">+1</td>', '5f with the untouched call as it was');

// ── 6. the page: script order, styles, version ─────────────────────────────────────────────────────────────────
const index = read('index.html'), css = read('client/styles.css');
const at = (s) => index.indexOf(`<script src="${s}"></script>`);
ok(at('client/lib/closed-positions.js') > 0 && at('client/lib/closed-positions.js') < at('client/lib/oc.js'), '6a index.html loads closed-positions.js before oc.js');
for (const c of ['position-closed', 'closed-short', 'closed-long', 'closed-both', 'position-reduced', 'closed-qty']) {
  ok(new RegExp(`\\.curve-table td[ .]\\.?${c}\\b`).test(css), `6b styles.css styles .${c} in the strike table`);
}
const tint = (c) => (css.match(new RegExp(`td\\.${c} \\{[^}]*background-color: (#[0-9a-f]{6})`)) || [])[1];
ok(tint('closed-short') && tint('closed-long') && tint('closed-both'), '6c each kind of closed cell has its own background');
ok(new Set([tint('closed-short'), tint('closed-long'), tint('closed-both'), '#f44336', '#4caf50']).size === 5, '6d and none of them is the solid red or green of a held position');
const ver = (index.match(/Option Calc v(\d+)\.(\d+)\.(\d+)/) || []).slice(1).map(Number);
ok(ver.length === 3 && (ver[0] > 3 || (ver[0] === 3 && ver[1] >= 23)), `6e index.html version was bumped for this change (v${ver.join('.')})`);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
