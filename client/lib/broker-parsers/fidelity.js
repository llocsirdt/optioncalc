// Fidelity brokerage CSV adapter for the broker-import pipeline (see broker-import.js).
// Every adapter registers into window.BrokerImportParsers with this contract:
//   { label: string, detect(csvText) -> boolean,
//     extractLegs(csvText) -> { legs, skippedCount, totalRows, closingCount?, unmatchedClosing? } }
// `legs` entries are { qty, type ('c'|'p'), strike, cost, root, expiration, tradeEpoch, closing? } — cost
// follows the optionArray convention (+ = debit paid, - = credit received). tradeEpoch comes from the CSV's
// Run Date and feeds the calculator's playback slider.
//
// WHICH ROWS BECOME LEGS (2026-12-28):
//   YOU BOUGHT / SOLD OPENING TRANSACTION    a leg, as it always was
//   YOU BOUGHT / SOLD CLOSING TRANSACTION    a leg too: a real buy-to-close or sell-to-close order. It carries
//                                            the opposite quantity and its own cash, so the calculator (which
//                                            sums quantity per strike and keeps every leg's cash) shows the
//                                            position reduced and the realized result still in the curve.
//   ... ASSIGNED / EXERCISED / EXPIRED       left out, by design: that is an expiry settling, not an order,
//                                            and the user does not want settled positions to appear. These
//                                            rows also say "CLOSING TRANSACTION", so they are tested first.
// A CLOSING ORDER ONLY COUNTS AGAINST AN OPENING IN THE SAME FILE. A buy-to-close reduces contracts this file
// sold to open (same root, expiration, type and strike); a sell-to-close reduces contracts it bought to open.
// A close whose opening is on a day the export does not cover has nothing to reduce: imported on its own it
// would show as a new position on the wrong side. Those contracts are left out and reported in
// `unmatchedClosing`, so the import can say so.
// NOTE ON GRANULARITY: Fidelity's transaction export carries Run Date only — a DATE, with no time of day.
// So an import covering one session gives every leg the same epoch and the slider correctly stays in
// position-count mode; scrubbing by time only becomes meaningful across multiple days.

const FIDELITY_MONTH_NUMBERS = {
  JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06',
  JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12',
};

function fidelityParseRows(text) {
  const rows = parseCsvText(text); // shared CSV tokenizer from broker-import.js
  const headerIndex = rows.findIndex((r) => (r[0] || '').trim() === 'Run Date');
  if (headerIndex === -1) {
    throw new Error('Could not find the "Run Date" header row — is this a Fidelity transaction history CSV?');
  }
  const header = rows[headerIndex].map((h) => h.trim());
  return rows
    .slice(headerIndex + 1)
    .filter((r) => r.length === header.length)
    .map((r) => {
      const obj = {};
      header.forEach((key, i) => { obj[key] = (r[i] || '').trim(); });
      return obj;
    });
}

function fidelityParseOptionDescription(description) {
  const match = description.match(
    /^(CALL|PUT)\s*\((\w+)\)\s+.+?\s+([A-Z]{3})\s+(\d{1,2})\s+(\d{2})\s+\$([\d,.]+)/i,
  );
  if (!match) return null;

  const [, callPut, root, monthName, day, yearTwoDigit, strikeText] = match;
  const month = FIDELITY_MONTH_NUMBERS[monthName.toUpperCase()];
  if (!month) return null;

  return {
    type: callPut.toUpperCase() === 'CALL' ? 'c' : 'p',
    root: root.toUpperCase(),
    expiration: `20${yearTwoDigit}-${month}-${day.padStart(2, '0')}`,
    strike: parseFloat(strikeText.replace(/,/g, '')),
  };
}

// "MM/DD/YYYY" (Fidelity's Run Date) -> epoch ms at local midnight. Built from parts rather than passed
// to Date.parse, which reads a bare ISO-looking date as UTC and would shift the day in western timezones.
function fidelityRunDateEpoch(runDate) {
  const m = String(runDate || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const t = new Date(Number(m[3]), Number(m[1]) - 1, Number(m[2])).getTime();
  return Number.isFinite(t) ? t : null;
}

function fidelityDetect(csvText) {
  return /^Run Date,/m.test(csvText) || csvText.includes('Run Date,Action,Symbol');
}

// 'open' | 'close' | null (not an order: an expiry settling, a journal entry, anything else).
function fidelityRowKind(action) {
  const a = String(action || '').toUpperCase();
  if (a.includes('EXPIRED') || a.includes('ASSIGNED') || a.includes('EXERCISED')) return null;
  if (a.includes('OPENING TRANSACTION')) return 'open';
  if (a.includes('CLOSING TRANSACTION')) return 'close';
  return null;
}

function fidelityContractKey(o) {
  return `${o.root}|${o.expiration}|${o.type}|${o.strike}`;
}

function fidelityExtractLegs(csvText) {
  const rowObjects = fidelityParseRows(csvText);
  let skippedCount = 0;

  // Pass 1: every order row, in file order (Fidelity lists the newest first).
  const orders = [];
  rowObjects.forEach((row) => {
    const kind = fidelityRowKind(row.Action);
    const parsed = kind && fidelityParseOptionDescription(row.Description || '');
    const qty = parseInt(row.Quantity, 10);
    const amount = parseFloat(row['Amount ($)'] || row.Amount || '0');
    if (!parsed || Number.isNaN(qty) || Number.isNaN(amount) || (kind === 'close' && qty === 0)) {
      skippedCount++;
      return;
    }
    orders.push({ kind, qty, amount, ...parsed, tradeEpoch: fidelityRunDateEpoch(row['Run Date']) });
  });

  // What this file opened, per contract: contracts sold to open and contracts bought to open.
  const opened = new Map();
  orders.filter((o) => o.kind === 'open').forEach((o) => {
    const k = fidelityContractKey(o);
    const cur = opened.get(k) || { short: 0, long: 0 };
    if (o.qty < 0) cur.short += -o.qty; else cur.long += o.qty;
    opened.set(k, cur);
  });

  // Pass 2: how much of each closing order this file can account for. Oldest close first (the bottom of the
  // file), so when the file closed more contracts than it opened, it is the latest close that goes unmatched.
  const unmatchedClosing = [];
  for (let i = orders.length - 1; i >= 0; i--) {
    const o = orders[i];
    if (o.kind !== 'close') continue;
    const cur = opened.get(fidelityContractKey(o)) || { short: 0, long: 0 };
    const side = o.qty > 0 ? 'short' : 'long';        // a buy closes a short, a sell closes a long
    const want = Math.abs(o.qty);
    o.matched = Math.min(want, cur[side]);
    cur[side] -= o.matched;
    if (o.matched < want) {
      unmatchedClosing.unshift({
        qty: Math.sign(o.qty) * (want - o.matched), type: o.type, strike: o.strike, root: o.root, expiration: o.expiration,
      });
    }
  }

  // Pass 3: the legs, in file order.
  const legs = [];
  let closingCount = 0;
  orders.forEach((o) => {
    const leg = {
      qty: o.qty,
      type: o.type,
      strike: o.strike,
      cost: Math.round(-o.amount),
      root: o.root,
      expiration: o.expiration,
      tradeEpoch: o.tradeEpoch,
    };
    if (o.kind === 'close') {
      if (!o.matched) { skippedCount++; return; }
      if (o.matched < Math.abs(o.qty)) {
        // Part of this order closed contracts the file never opened: keep the matched share, and of its cash.
        leg.qty = Math.sign(o.qty) * o.matched;
        leg.cost = Math.round(-o.amount * o.matched / Math.abs(o.qty));
      }
      leg.closing = true;
      closingCount++;
    }
    legs.push(leg);
  });

  return { legs, skippedCount, totalRows: rowObjects.length, closingCount, unmatchedClosing };
}

(window.BrokerImportParsers = window.BrokerImportParsers || {}).fidelity = {
  label: 'Fidelity',
  detect: fidelityDetect,
  extractLegs: fidelityExtractLegs,
};
