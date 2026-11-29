'use strict';
// A PREFERRED CREDIT IS NOT A FORCED ONE (2026-11-29). openPosition abandoned an open whenever the credit twin was
// unquotable and legStyle was set, but the leg-uniqueness resolver sets legStyle for EVERY resolution, including
// 'ideal' (credit only preferred). 883 opens on 11-20..11-27 were dropped although the debit legs were free.
//   - credit unquotable, debit legs free, no funds flip  -> falls back to the debit and sends it
//   - credit unquotable, debit legs CONFLICT with the ledger -> still abandoned (truly forced)
//   - credit unquotable, the funds guard flipped this open to credit -> still abandoned
// Run: node server/tests/unit/candle-spread-credit-preferred.test.js
const T = require('../../src/candle-spread/trader');
const { makeLegLedger } = require('../../src/candle-spread/leg-ledger');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

const cfg = { symbol: 'NDX', spreadWidth: 10, strikeIncrement: 10, tickIncrement: 0.05, quantity: 1, expiration: '2026-11-23', fundsGuard: false };
// a chain whose PUT side is unquoted, so the bull's put credit twin cannot be priced
const getLeg = (type, strike) => (type === 'P' ? null : { mid: Math.max(0.05, 26700 - strike) / 2 + 3, bid: 1, ask: 9, symbol: `C${strike}` });
const res = { lower: 26670, upper: 26680, legs: [{ side: 'long', type: 'C', strike: 26670 }, { side: 'short', type: 'C', strike: 26680 }],
  limit: 5.5, mark: 5.4, payload: { orderType: 'NET_DEBIT', price: 5.5 } };
const run = async (ledgerSides, preDecisions) => {
  const st = { positions: [], pendingOpenId: null, realizedPnl: 0, cashDeployed: 0, openN: 0, legLedger: {} };
  const ledger = makeLegLedger(st.legLedger);
  if (ledgerSides) ledger.record(ledgerSides);
  const sent = [];
  const deps = { getLeg, dryRun: true, underlying: 26700, enforceLegUniqueness: true, _ledger: ledger,
    placeOrder: async (p, meta) => { sent.push(meta); return { status: 'sent', filled: false, orderId: 'o1' }; } };
  const decisions = [...(preDecisions || [])];
  await T.openPosition(st, res, 'bull', cfg, deps, decisions, 'credit');
  return { decisions, sent };
};

(async () => {
  {
    const { decisions, sent } = await run(null);
    ok(decisions.some((d) => d.action === 'credit-open-fallback') && !decisions.some((d) => d.action === 'open-skip-leg'), 'preferred credit, debit free: falls back to debit');
    ok(sent.length === 1 && sent[0].net === 'DEBIT', `and the DEBIT is sent (${JSON.stringify(sent.map((s) => s.net))})`);
  }
  {
    // the ledger already holds C26670 SHORT, so the debit's long C26670 would trade it the other way
    const { decisions, sent } = await run([{ side: 'short', type: 'C', strike: 26670 }]);
    ok(decisions.some((d) => d.action === 'open-skip-leg' && d.error === 'twin credit unquotable') && sent.length === 0, 'debit legs conflict: still abandoned (truly forced)');
  }
  {
    const { decisions, sent } = await run(null, [{ action: 'funds-style', kind: 'open', side: 'bull', from: 'debit', to: 'credit' }]);
    ok(decisions.some((d) => d.action === 'open-skip-leg') && sent.length === 0, 'funds guard forced credit: still abandoned (a debit would overrun funds)');
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL: threw ->', e && e.stack); process.exit(1); });
