'use strict';
// FIDELITY CSV IMPORT: BUY / SELL TO CLOSE ORDERS (2026-12-28).
//   client/lib/broker-parsers/fidelity.js   which rows of the export become legs
//   client/lib/broker-import.js             the leg string handed to the calculator, and what the import reports
// The import read only "OPENING TRANSACTION" rows, so a position the user had bought back still showed in full.
// It was written that way to keep an expiry's ASSIGNED / EXERCISED / EXPIRED rows out, and those must stay out.
// What this guards:
//   - a buy-to-close / sell-to-close order becomes a leg with the opposite quantity and its own cash, so the
//     calculator (which sums quantity per strike and adds every leg's cash) shows the reduced position and keeps
//     the realized result
//   - assigned / exercised / expired rows are never legs
//   - a close whose opening is not in the file is left out and reported, never imported as a new position
// The rows below copy Fidelity's wording and columns exactly; the account fields are placeholders.
// Run: node server/tests/unit/broker-import-fidelity-closing.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} (got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)})`);

// ── the two browser scripts, loaded the way index.html loads them ──────────────────────────────────────────────
const els = {};
const el = (id) => (els[id] = els[id] || { id, style: { display: 'none' }, innerHTML: '', value: '', focus() {} });
const calls = { processInput: 0, times: null };
const sandbox = {
  window: { setPositionTimes: (s, e) => { calls.times = { s, e }; } },
  document: { getElementById: (id) => el(id) },
  processInput: () => { calls.processInput++; },
  console,
};
vm.createContext(sandbox);
const ROOT = path.join(__dirname, '../../..');
vm.runInContext(fs.readFileSync(path.join(ROOT, 'client/lib/broker-import.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'client/lib/broker-parsers/fidelity.js'), 'utf8'), sandbox);
const fn = (name) => vm.runInContext(name, sandbox);
const build = fn('buildOptionArrayFromCsv'), extract = (csv) => sandbox.window.BrokerImportParsers.fidelity.extractLegs(csv);
const plain = (x) => JSON.parse(JSON.stringify(x));

// ── a Fidelity export, written out row by row ──────────────────────────────────────────────────────────────────
const HEAD = 'Run Date,Account,Account Number,Action,Symbol,Description,Type,Price ($),Quantity,Commission ($),Fees ($),Accrued Interest ($),Amount ($),Settlement Date';
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
// what: 'BOUGHT OPENING' | 'SOLD OPENING' | 'BOUGHT CLOSING' | 'SOLD CLOSING'; exp 'YYYY-MM-DD'; amount signed as Fidelity signs it
function row(runDate, what, cp, strike, exp, price, qty, amount, tail = '') {
  const [y, m, d] = exp.split('-');
  const desc = `${cp} (NDXP) NASDAQ 100 INDEX ${MON[Number(m) - 1]} ${Number(d)} ${y.slice(2)} $${strike} (100 SHS)`;
  const sym = ` -NDXP${y.slice(2)}${m}${d}${cp[0]}${strike}`;
  const q = qty < 0 ? `"${qty}"` : String(qty), a = amount < 0 ? `"${amount}"` : String(amount);
  return `${runDate},Brokerage,X00000000,YOU ${what} TRANSACTION ${tail}${desc} (Margin),"${sym}",${desc},Margin,${price},${q},1.1,0.01,"",${a},12/29/2026`;
}
const settle = (kind, cp, strike, exp, price, qty, amount) => {            // an expiry settling, posted the next session
  const what = kind === 'ASSIGNED' ? 'BOUGHT CLOSING' : 'SOLD CLOSING';
  return row('12/28/2026', what, cp, strike, exp, price, qty, amount, `${kind} ${cp}S AS OF 12-24-26 `);
};
const expired = (cp, strike, exp, qty) => {
  const [y, m, d] = exp.split('-');
  const desc = `${cp} (NDXP) NASDAQ 100 INDEX ${MON[Number(m) - 1]} ${Number(d)} ${y.slice(2)} $${strike} (100 SHS)`;
  return `12/28/2026,Brokerage,X00000000,EXPIRED ${cp} (NDXP) NASDAQ 100 INDEX ${MON[Number(m) - 1]} ${Number(d)} ${y.slice(2)} $${strike} as of ${exp} ${desc} (Margin)," -NDXP",${desc},Margin,"",${qty < 0 ? `"${qty}"` : qty},"","","",0.00,""`;
};
const JOURNAL = '12/28/2026,Brokerage,X00000000,JOURNALED JNL VS A/C TYPES (Cash),"",No Description,Cash,"",0,"","","",32867.77,""';
const file = (...rows) => ['', '', HEAD, ...rows, '', 'The data and information in this spreadsheet is provided to you solely for your use.', '', 'Date downloaded 12/28/2026 04:00 pm'].join('\n');
const D28 = '2026-12-28', D29 = '2026-12-29', D24 = '2026-12-24';

// ── 1. the reported case: two calls sold to open, bought back in two orders ────────────────────────────────────
{
  const csv = file(
    row('12/28/2026', 'BOUGHT CLOSING', 'CALL', 27920, D28, 2.8, 1, -281.11),
    row('12/28/2026', 'BOUGHT CLOSING', 'CALL', 27920, D28, 3.86, 1, -387.11),
    row('12/28/2026', 'BOUGHT OPENING', 'CALL', 27980, D28, 1.42, 5, -715.57),
    row('12/28/2026', 'SOLD OPENING', 'CALL', 28080, D28, 0.23, -5, 109.43),
    row('12/28/2026', 'BOUGHT OPENING', 'CALL', 27870, D28, 14.37, 1, -1438.11),
    row('12/28/2026', 'SOLD OPENING', 'CALL', 27920, D28, 6.1, -2, 1217.77),
    JOURNAL,
  );
  const r = build(csv, 'auto');
  eq(r.source, 'fidelity', 'the file is recognised as Fidelity');
  eq(r.groups.length, 1, 'one expiration, one group');
  const g = r.groups[0];
  eq(g.optionArrayString, '1c27920@281,1c27920@387,5c27980@716,-5c28080@-109,1c27870@1438,-2c27920@-1218',
    'the buy-to-close orders are legs: +1 each, at the debit paid, in file order');
  eq(g.closingCount, 2, 'the group counts its two closing orders');
  eq(plain(r.unmatchedClosing), [], 'both closes had their opening in the file');
  eq(r.skippedCount, 1, 'only the journal row was skipped');
  eq(g.legEpochs.length, 6, 'one trade time per leg, so the playback slider still lines up');
  // what the calculator does with that string: quantity summed per strike, every leg's cash added
  const net = new Map(); let cash = 0;
  g.legs.forEach((l) => { net.set(l.type + l.strike, (net.get(l.type + l.strike) || 0) + l.qty); cash += l.cost; });
  eq(net.get('c27920'), 0, 'the 27920 call nets to no position');
  eq(net.get('c27980'), 5, 'the other positions are untouched');
  eq(net.get('c27870'), 1, 'the other positions are untouched (2)');
  eq(g.legs.filter((l) => l.strike === 27920).reduce((s, l) => s + l.cost, 0), -550,
    'and its cash is the realized result: $1,218 received, $668 paid back');
  eq(cash, 281 + 387 + 716 - 109 + 1438 - 1218, 'the book keeps every order\'s cash');
  eq(fn('brokerImportLegCountText')(g), '6 legs, 2 of them closing orders', 'the import says how many were closing orders');
  ok(g.legs[0].closing === true && g.legs[5].closing === undefined, 'only the closing legs are marked as such');
}

// ── 2. an expiry settling is never a leg ───────────────────────────────────────────────────────────────────────
{
  const settleRows = [
    settle('ASSIGNED', 'CALL', 28000, D24, 3.51, 3, -1053),
    settle('EXERCISED', 'CALL', 27900, D24, 103.51, -2, 20702),
    settle('ASSIGNED', 'PUT', 28030, D24, 26.49, 1, -2649),
    settle('EXERCISED', 'PUT', 28090, D24, 86.49, -2, 17298),
    expired('CALL', 28300, D24, -1),
    expired('PUT', 27750, D24, 1),
  ];
  // on their own
  const a = extract(file(...settleRows));
  eq(a.legs.length, 0, 'assigned / exercised / expired rows alone give no legs');
  eq(a.skippedCount, 6, 'all six are skipped');
  eq(plain(a.unmatchedClosing), [], 'and they are not reported as closing orders either');
  // and when the same file DOES hold the openings they settle (a multi-day export): still left out
  const b = extract(file(...settleRows,
    row('12/24/2026', 'SOLD OPENING', 'CALL', 28000, D24, 9, -3, 2696.7),
    row('12/24/2026', 'BOUGHT OPENING', 'CALL', 27900, D24, 40, 2, -8002.2),
    row('12/24/2026', 'SOLD OPENING', 'PUT', 28030, D24, 30, -1, 2998.9),
    row('12/24/2026', 'BOUGHT OPENING', 'PUT', 28090, D24, 60, 2, -12002.2)));
  eq(b.legs.map((l) => `${l.qty}${l.type}${l.strike}`), ['-3c28000', '2c27900', '-1p28030', '2p28090'],
    'with the openings in the file the settlement rows still do not reduce them');
  eq(b.closingCount, 0, 'no closing order was counted');
  eq(b.skippedCount, 6, 'the six settlement rows are skipped');
}

// ── 3. sell to close a long ────────────────────────────────────────────────────────────────────────────────────
{
  const r = extract(file(
    row('12/28/2026', 'SOLD CLOSING', 'PUT', 27860, D28, 12.4, -1, 1238.89),
    row('12/28/2026', 'BOUGHT OPENING', 'PUT', 27860, D28, 5.95, 1, -596.11),
    row('12/28/2026', 'BOUGHT OPENING', 'PUT', 27860, D28, 9.18, 1, -919.11)));
  eq(r.legs.map((l) => `${l.qty}${l.type}${l.strike}@${l.cost}`), ['-1p27860@-1239', '1p27860@596', '1p27860@919'],
    'a sell-to-close is -1 at the credit received');
  eq(r.legs.reduce((s, l) => s + l.qty, 0), 1, 'one of the two long puts is left');
  eq(r.closingCount, 1, 'counted once');
}

// ── 4. a close with no opening in the file is left out and reported ────────────────────────────────────────────
{
  const csv = file(
    row('12/29/2026', 'BOUGHT CLOSING', 'CALL', 28010, D29, 4.2, 1, -421.11),      // opened on 12/28: not in this export
    row('12/29/2026', 'SOLD CLOSING', 'CALL', 27940, D29, 60, -1, 5998.89),         // the same
    row('12/29/2026', 'BOUGHT OPENING', 'PUT', 27900, D29, 7, 1, -701.11),
    row('12/29/2026', 'SOLD OPENING', 'PUT', 27880, D29, 5, -1, 498.89));
  const r = build(csv, 'auto');
  eq(r.groups[0].optionArrayString, '1p27900@701,-1p27880@-499', 'neither close is imported as a position');
  eq(plain(r.unmatchedClosing), [
    { qty: 1, type: 'c', strike: 28010, root: 'NDXP', expiration: D29 },
    { qty: -1, type: 'c', strike: 27940, root: 'NDXP', expiration: D29 }], 'both are reported, in file order');
  eq(r.skippedCount, 2, 'and counted as skipped rows');
  eq(r.groups[0].closingCount, 0, 'no closing leg in the group');
  const html = fn('brokerImportUnmatchedHtml')(r.unmatchedClosing);
  ok(/2 closing contracts were left out/.test(html), 'the note counts the contracts');
  ok(/bought to close 1 NDXP 2026-12-29 28010 call/.test(html) && /sold to close 1 NDXP 2026-12-29 27940 call/.test(html), 'and names each one');
  ok(/date range that includes the day they were opened/.test(html), 'and says what to do about it');
  eq(fn('brokerImportUnmatchedHtml')([]), '', 'no note when every close was matched');
  ok(/1 closing contract was left out: its opening/.test(fn('brokerImportUnmatchedHtml')([r.unmatchedClosing[0]])), 'singular wording for one contract');

  // nothing but an unmatched close: no group at all, and the note still shows
  els['broker-import-results'] = undefined;
  fn('runBrokerImport')(file(row('12/29/2026', 'BOUGHT CLOSING', 'CALL', 28010, D29, 4.2, 1, -421.11)), 'auto');
  ok(/No opening option transactions found/.test(el('broker-import-results').innerHTML) && /1 closing contract was left out/.test(el('broker-import-results').innerHTML),
    'a file holding only an unmatched close says so');
}

// ── 5. direction: a buy cannot close a long, a sell cannot close a short ───────────────────────────────────────
{
  const r = extract(file(
    row('12/28/2026', 'BOUGHT CLOSING', 'CALL', 27930, D28, 3, 1, -301.11),
    row('12/28/2026', 'SOLD CLOSING', 'PUT', 27790, D28, 2, -1, 198.89),
    row('12/28/2026', 'BOUGHT OPENING', 'CALL', 27930, D28, 4.93, 2, -988.23),
    row('12/28/2026', 'SOLD OPENING', 'PUT', 27790, D28, 1.5, -2, 297.77)));
  eq(r.legs.map((l) => `${l.qty}${l.type}${l.strike}`), ['2c27930', '-2p27790'], 'a close on the wrong side of the opening is not applied');
  eq(r.unmatchedClosing.length, 2, 'both are reported');
}

// ── 6. same strike, another expiration or the other type: not the same contract ────────────────────────────────
{
  const r = extract(file(
    row('12/28/2026', 'BOUGHT CLOSING', 'CALL', 28000, D29, 20, 1, -2001.11),
    row('12/28/2026', 'BOUGHT CLOSING', 'PUT', 28000, D28, 20, 1, -2001.11),
    row('12/28/2026', 'SOLD OPENING', 'CALL', 28000, D28, 1.86, -2, 369.77)));
  eq(r.legs.map((l) => `${l.qty}${l.type}${l.strike}`), ['-2c28000'], 'neither close touches the 12-28 call');
  eq(plain(r.unmatchedClosing).map((u) => `${u.expiration}${u.type}`), [`${D29}c`, `${D28}p`], 'both reported');
}

// ── 7. more closed than the file opened ────────────────────────────────────────────────────────────────────────
{
  // one order closing 3 against 2 opened: the matched two-thirds of it, and of its cash
  const a = extract(file(
    row('12/28/2026', 'BOUGHT CLOSING', 'CALL', 27920, D28, 3, 3, -903.33),
    row('12/28/2026', 'SOLD OPENING', 'CALL', 27920, D28, 6.1, -2, 1217.77)));
  eq(a.legs.map((l) => `${l.qty}${l.type}${l.strike}@${l.cost}`), ['2c27920@602', '-2c27920@-1218'], 'only the two contracts the file opened are closed, at two-thirds of the cash');
  eq(plain(a.unmatchedClosing), [{ qty: 1, type: 'c', strike: 27920, root: 'NDXP', expiration: D28 }], 'the third contract is reported');
  eq(a.skippedCount, 0, 'the row was used, so it is not a skipped row');
  // two orders closing 1 + 2 against 2 opened: the OLDER close (lower in the file) is matched in full first
  const b = extract(file(
    row('12/28/2026', 'BOUGHT CLOSING', 'CALL', 27920, D28, 2, 2, -402.22),          // newest
    row('12/28/2026', 'BOUGHT CLOSING', 'CALL', 27920, D28, 3, 1, -301.11),          // older
    row('12/28/2026', 'SOLD OPENING', 'CALL', 27920, D28, 6.1, -2, 1217.77)));
  eq(b.legs.map((l) => `${l.qty}${l.type}${l.strike}@${l.cost}`), ['1c27920@201', '1c27920@301', '-2c27920@-1218'], 'the older close is whole; the newer one is cut to what is left');
  eq(b.legs.reduce((s, l) => s + l.qty, 0), 0, 'and the position never goes past flat');
  eq(plain(b.unmatchedClosing).map((u) => u.qty), [1], 'one contract of the newer close is reported');
}

// ── 8. a file with no closing orders imports exactly as it did before ──────────────────────────────────────────
{
  const csv = file(
    row('12/28/2026', 'SOLD OPENING', 'CALL', 28010, D29, 27.75, -1, 2773.89),
    row('12/28/2026', 'BOUGHT OPENING', 'CALL', 28070, D29, 16.65, 1, -1666.11),
    row('12/28/2026', 'BOUGHT OPENING', 'PUT', 27860, D28, 5.95, 1, -596.11),
    settle('ASSIGNED', 'CALL', 28000, D24, 3.51, 3, -1053), expired('CALL', 28300, D24, -1), JOURNAL);
  const r = build(csv, 'auto');
  eq(r.groups.map((g) => `${g.expiration}: ${g.optionArrayString}`), [`${D28}: 1p27860@596`, `${D29}: -1c28010@-2774,1c28070@1666`], 'the same groups and leg strings');
  eq(r.skippedCount, 3, 'the same rows skipped');
  eq(r.totalRows, 6, 'the same row count');
  ok(r.groups.every((g) => g.closingCount === 0 && g.legs.every((l) => !('closing' in l))), 'no leg is marked closing');
  eq(fn('brokerImportLegCountText')(r.groups[1]), '2 legs', 'and the leg count reads as before');
  eq(fn('brokerImportLegCountText')(r.groups[0]), '1 leg', 'singular');
  const t = new Date(2026, 11, 28).getTime();
  eq(r.groups[1].legEpochs, [t, t], 'trade times still come from the Run Date');
}

// ── 9. the import flow: one group loads straight in; a left-out close opens the panel so the note is seen ──────
{
  const reset = () => { Object.keys(els).forEach((k) => delete els[k]); calls.processInput = 0; calls.times = null; };
  reset();
  fn('runBrokerImport')(file(
    row('12/28/2026', 'BOUGHT CLOSING', 'CALL', 27920, D28, 2.8, 2, -562.22),
    row('12/28/2026', 'SOLD OPENING', 'CALL', 27920, D28, 6.1, -2, 1217.77),
    row('12/28/2026', 'BOUGHT OPENING', 'CALL', 27870, D28, 14.37, 1, -1438.11)), 'auto');
  eq(JSON.parse(el('textInput').value).optionArray, '2c27920@562,-2c27920@-1218,1c27870@1438', 'the calculator receives the closing leg');
  eq(calls.processInput, 1, 'and is run once');
  eq(calls.times && calls.times.e.length, 3, 'with a trade time for every leg, the closing one included');
  eq(el('broker-import-container').style.display, 'none', 'nothing was left out, so the options panel stays shut');
  ok(/3 legs, 1 of them closing order\b/.test(el('broker-import-results').innerHTML), 'the result names the closing order');

  reset();
  fn('runBrokerImport')(file(
    row('12/29/2026', 'BOUGHT CLOSING', 'CALL', 28010, D29, 4.2, 1, -421.11),
    row('12/29/2026', 'BOUGHT OPENING', 'PUT', 27900, D29, 7, 1, -701.11)), 'auto');
  eq(JSON.parse(el('textInput').value).optionArray, '1p27900@701', 'the unmatched close is not sent to the calculator');
  eq(el('broker-import-container').style.display, '', 'the panel is opened');
  ok(/1 closing contract was left out/.test(el('broker-import-results').innerHTML), 'and shows the note');
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
