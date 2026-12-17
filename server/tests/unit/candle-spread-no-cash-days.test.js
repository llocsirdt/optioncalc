'use strict';
// DAYS THE CASH INDEX WAS SHUT (backtest/dataset-days.js, 2026-12-17). The user's rule: the signals read every day that
// has /NQ data; no trading session on a day NDX was not open. Live has always done both. The backtest traded 22 market
// holidays in the 2022-2025 history (priced off /NQ), and in 2026 its state-rule sessions were missing the /NQ
// sessions of the days the index was shut and closed five minutes early on every other day.
// Pins:
//   1) cashShut: what the evidence is, on made-up days
//   2) the dataset: the days it marks ARE the market holidays, by name; the half days are not marked
//   3) nothing trades a marked day, in the engine itself (and they WERE traded: the same bars unmarked open positions)
//   4) the signals still read them: the sessions list has them, and the day after a holiday counts it
//   5) LIVE = BACKTEST for the state rule's 20 sessions: against the real 30m history the live engine read
// Run: node server/tests/unit/candle-spread-no-cash-days.test.js
const fs = require('fs'), path = require('path');
const DD = require('../../src/candle-spread/backtest/dataset-days');
const SR = require('../../src/candle-spread/signals/state-rule');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

// ── 1) the evidence ─────────────────────────────────────────────────────────────────────────────────────────────
{
  const et = (min) => Date.parse('2024-01-15T00:00:00Z') + 5 * 3600e3 + min * 60000;   // winter: ET = UTC-5
  const day = (from, to, px) => { const b = []; for (let m = from; m <= to; m += 5) b.push({ dt: et(m), analysis: { '5m': { close: 1 } }, ...(px ? { px: { close: 1 } } : {}) }); return b; };
  ok(DD.cashShut(day(0, 785)) === true, 'no index prices and the futures stop by 13:00 ET (last 5m close 13:05): the cash market was shut');
  ok(DD.cashShut(day(0, 800)) === false, 'the futures run to 13:15 (last close 13:20): a cash HALF day, open');
  ok(DD.cashShut(day(0, 1435)) === false, 'a full day: open');
  ok(DD.cashShut(day(570, 785, true)) === false, 'a day that carries index prices was open, however short (the 2026 half day)');
  ok(DD.cashShut(day(0, 575)) === true, 'trading stopped at the open (the 2025-01-09 day of mourning): shut');
  ok(DD.cashShut(day(1080, 1435)) === false && DD.cashShut([]) === false, 'no regular bars at all (a Sunday evening): not a trading day, and not "shut" either');
  ok(DD.tradeable({ bars: day(0, 1435) }) && !DD.tradeable({ bars: day(0, 785), noCash: true }) && !DD.tradeable({ bars: day(1080, 1435) }), 'tradeable = a regular session, and not marked shut');
}

const DIR = path.join(__dirname, '../../../tests/backtest/backtest-data-5m-combined');
if (!fs.existsSync(DIR)) { console.log('  (backtest dataset not present: the data checks are skipped)'); console.log(`no-cash days: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }

const E = require('../../src/candle-spread/backtest/backtest-v6-5m');
const I = require('../../src/candle-spread/backtest/inspect-day');
const cs = require('../../src/candle-spread');
const { optsFor } = require('../../src/candle-spread/backtest/opts-for');

// US market holidays on which /NQ traded its morning, 2022-12-27 .. 2025-12-11 (public record)
const HOLIDAYS = {
  '2023-01-16': 'Martin Luther King Jr. Day', '2023-02-20': 'Presidents\' Day', '2023-05-29': 'Memorial Day', '2023-06-19': 'Juneteenth',
  '2023-07-04': 'Independence Day', '2023-09-04': 'Labor Day', '2023-11-23': 'Thanksgiving',
  '2024-01-15': 'Martin Luther King Jr. Day', '2024-02-19': 'Presidents\' Day', '2024-05-27': 'Memorial Day', '2024-06-19': 'Juneteenth',
  '2024-07-04': 'Independence Day', '2024-09-02': 'Labor Day', '2024-11-28': 'Thanksgiving',
  '2025-01-09': 'National Day of Mourning (President Carter)', '2025-01-20': 'Martin Luther King Jr. Day', '2025-02-17': 'Presidents\' Day',
  '2025-05-26': 'Memorial Day', '2025-06-19': 'Juneteenth', '2025-07-04': 'Independence Day', '2025-09-01': 'Labor Day', '2025-11-27': 'Thanksgiving',
};
// cash half days in the same range: the index was open to 13:00, the futures to 13:15
const HALF_DAYS = ['2023-07-03', '2023-11-24', '2024-07-03', '2024-11-29', '2024-12-24', '2025-07-03', '2025-11-28'];

(async () => {
  const all = E.load5mDays(DIR);
  const iso = DD.isoOfDay, byIso = new Map(all.filter(DD.hasRth).map((d) => [iso(d), d]));
  // ── 2) the marked days are the holidays ──
  const marked = all.filter((d) => d.noCash).map(iso).sort();
  ok(JSON.stringify(marked) === JSON.stringify(Object.keys(HOLIDAYS).sort()), `the days marked shut are exactly the ${Object.keys(HOLIDAYS).length} market holidays (${marked.length} marked${marked.length ? `: ${marked.filter((d) => !HOLIDAYS[d]).join(' ') || 'no extras'}` : ''})`);
  ok(HALF_DAYS.every((d) => byIso.has(d) && !byIso.get(d).noCash && DD.tradeable(byIso.get(d))), 'the seven cash half days are not marked: they are traded');
  ok(all.filter((d) => d.noCash).every((d) => d.bars.every((b) => b.noCash === true)) && all.filter((d) => !d.noCash).every((d) => d.bars.every((b) => !b.noCash)), 'every bar of a shut day carries the mark, and no other bar does');
  const traded = all.filter(DD.tradeable);
  ok(all.filter(DD.hasRth).length - traded.length === 22 && traded.every((d) => !HOLIDAYS[iso(d)]), `the day list loses those 22 days and nothing else (${all.filter(DD.hasRth).length} -> ${traded.length})`);
  ok(all.filter((d) => d.bars.some((b) => b.px)).every((d) => !d.noCash), 'no day that carries NDX prices is marked');

  // ── 3) nothing trades them ──
  const by = new Map(cs.buildRuns().map((r) => [r.variant, r]));
  const env = { intradayIV: true, hasPx: true, noWings: false, where: 'test', openFillModel: 'ladder', subBarFill: '1m' };
  let wereTraded = 0, runs = 0;
  for (const d of ['2023-05-29', '2024-05-27', '2024-11-28', '2025-06-19']) for (const name of ['v9-20', 'v4-40', 'v20-20', 'v7-10']) {
    const v = by.get(name), fn = (A, p, c) => v.signalFn(A, p, { ...c, cfg: v.signalCfg || {} }), log = [];
    const r = E.runDay5m(byIso.get(d).bars, fn, { ...optsFor(v, env), recordReplay: true, decisionLog: log });
    runs++;
    ok(r.opens === 0 && r.terminal === 0 && r.positions.length === 0 && log.length === 0, `${name} on ${d} (${HOLIDAYS[d]}): nothing placed, nothing held (${r.opens} opens, ${r.terminal})`);
    // the same bars WITHOUT the mark: what the backtest did until now
    const bare = E.runDay5m(byIso.get(d).bars.map(({ noCash, ...b }) => b), fn, { ...optsFor(v, env), recordReplay: true });
    if (bare.opens > 0) wereTraded++;
  }
  ok(wereTraded >= runs / 2, `and these days were being traded before: unmarked, ${wereTraded} of the ${runs} runs open positions`);
  ok((await I.inspectDay({ date: '2024-05-27', variant: 'v9-20' }).then(() => 'ran', (e) => `${e.code}: ${e.message}`)).startsWith('NO_SESSION: NDX was shut on 2024-05-27'), 'the inspector says the index was shut, instead of showing a quiet day');

  // ── 4) the signals still read them ──
  const sessions = DD.signalSessions(all, { rawDir: I.RAW_1M });
  ok(sessions.every((s, k) => k === 0 || s.date > sessions[k - 1].date), `the sessions are in date order, one per date (${sessions.length})`);
  const have = new Set(sessions.map((s) => s.date));
  ok(Object.keys(HOLIDAYS).filter((d) => d !== '2025-01-09').every((d) => have.has(d)), 'every holiday with a morning session is among the sessions the signals read');
  { const d = SR.dailyFor(sessions, '2024-05-28'), hol = sessions.find((s) => s.date === '2024-05-27');
    ok(d.asOf === '2024-05-27' && d.prevClose === hol.close && hol.lastMin < 800 && d.window.some((s) => s.date === '2024-05-27'), `the day after Memorial Day, "yesterday" is the holiday's /NQ session (close ${hol.close})`);
    const without = SR.dailyFor(sessions.filter((s) => !HOLIDAYS[s.date]), '2024-05-28');
    ok(without.asOf === '2024-05-24' && Math.abs(without.mid - d.mid) > 1, 'leaving it out would change the midline and yesterday\'s close'); }

  // ── 5) live = backtest, on the real history ──
  const FX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'state-rule-roll-2026-12.json'), 'utf8'));
  const cand = (r) => ({ datetime: r[0], open: r[1], high: r[2], low: r[3], close: r[4] });
  const nq30 = FX.nq30.map(cand), live = SR.withGaps(SR.sessionsFrom30m(nq30), SR.gapsFrom30m(nq30, FX.ndx30.map(cand)));
  if (fs.existsSync(path.join(I.RAW_1M, 'NQ-2026-11-26.json'))) {
    const lm = new Map(live.map((s) => [s.date, s]));
    const both = sessions.filter((s) => lm.has(s.date));
    ok(both.length === 20 && both.some((s) => s.date === '2026-11-26') && both.some((s) => s.date === '2026-11-27'), `the backtest has a session for every date the live history has, 2026-11-02 .. 11-27, Thanksgiving included (${both.length})`);
    ok(both.every((s) => s.open === lm.get(s.date).open && s.close === lm.get(s.date).close && s.high === lm.get(s.date).high && s.low === lm.get(s.date).low && s.lastMin >= lm.get(s.date).lastMin),
      'and every one of them has the open, high, low and close the live engine read');
    ok(both.every((s) => (s.gap == null) === (lm.get(s.date).gap == null) && (s.gap == null || Math.abs(s.gap - lm.get(s.date).gap) < 0.011)), 'and the same gap to NDX (none on Thanksgiving)');
    const a = SR.dailyFor(live, '2026-11-30'), b = SR.dailyFor(sessions, '2026-11-30');
    ok(a && b && Math.abs(a.mid - b.mid) < 1e-6 && a.prevClose === b.prevClose && a.asOf === b.asOf && Math.abs(a.adr - b.adr) < 1e-12 && Math.abs(a.lastGap - b.lastGap) < 0.011,
      `so the state rule's context for 2026-11-30 is the live engine's: midline ${b && b.mid.toFixed(2)} / ${a && a.mid.toFixed(2)}, yesterday ${b && b.prevClose}`);
    // what it was: the dataset's own bars (closing at 15:55) and no Thanksgiving
    const old = SR.dailyFor(DD.signalSessions(all.filter((d) => DD.hasRth(d) && iso(d) >= '2026-10-01'), {}), '2026-11-30');
    ok(Math.abs(old.mid - a.mid) > 100 && old.prevClose !== a.prevClose, `before, the backtest's midline for that day was ${(old.mid - a.mid).toFixed(1)} points from live's, and yesterday's close ${old.prevClose} against ${a.prevClose}`);
    const cap = sessions.filter((s) => s.fromCapture);
    ok(cap.some((s) => s.date === '2026-09-07') && cap.find((s) => s.date === '2026-09-07').gap === undefined && sessions.filter((s) => s.date >= '2026-08-01' && !s.fromCapture).length === 0,
      'in 2026 every session comes from the 1m capture, Labor Day among them');
    ok(sessions.filter((s) => s.date < '2026-01-01').every((s) => !s.fromCapture && s.gap === undefined), 'before 2026 they come from the dataset, with no gap (no pricing series there)');
    // the 2026 data starts seven months after the 2025 history ends: no context until 20 sessions of 2026 are behind the day
    const d2026 = traded.map(iso).filter((d) => d >= '2026-01-01'), ctx = d2026.filter((d) => SR.dailyFor(sessions, d));
    ok(ctx[0] === '2026-08-18' && d2026.filter((d) => d < '2026-08-18').length === 20 && SR.dailyFor(sessions, '2026-08-18').window[0].date === '2026-07-21',
      `the first 2026 day with a state context is the one with twenty 2026 sessions behind it (${ctx[0]}); the twenty days before it have none`);
  } else console.log('  (1m capture not present: the live-parity check is skipped)');

  console.log(`no-cash days: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
