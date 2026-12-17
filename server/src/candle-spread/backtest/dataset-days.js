'use strict';
/**
 * dataset-days.js — which days of a 5m dataset are TRADED, and which sessions the SIGNALS read (2026-12-17).
 *
 * The user's rule: "the signals should continue to read any days that have NQ data as those sessions still affect the
 * moving averages and technicals we're watching, but we should not incorporate or include any trading sessions for
 * those days if NDX was not open."
 *
 * /NQ trades the morning of most US market holidays (to 13:00 ET) while the NDX cash index, whose options we trade,
 * is shut. Live has always handled it: the signal series runs on, and the tradability gate skips every tick with no
 * NDX market. The backtest did not:
 *   - 2022-2025 (the /NQ-only history): 22 such days were in the day list and were TRADED, priced off /NQ.
 *   - 2026 (the dual set, one file per NDX session): those days do not exist at all, so the state rule's 20-session
 *     window was missing sessions the live engine counts (Labor Day 09-07, Thanksgiving 11-26).
 *
 * cashShut()        the evidence, on the data itself. A day that carries the pricing series was open by definition.
 *                   A day without one is shut when the futures' regular session stops by 13:00 ET: on a cash HALF day
 *                   (07-03, the Friday after Thanksgiving, 12-24) the futures run to 13:15, on a holiday to 13:00.
 *                   load5mDays marks such a day (day.noCash, and each bar) and runDay5m takes no action on its bars,
 *                   so no script can trade it. The unit test pins the dates this finds against the named holidays.
 * tradeable()       a day with a regular session that is not cash-shut: the day list of the baselines build.
 * signalSessions()  every regular /NQ session the signals read, oldest first: the dataset's days INCLUDING the
 *                   cash-shut ones, and, wherever the 1-minute capture has the date, the session read off the capture
 *                   (the whole session to 16:00, as live reads it; also days the dataset has no file for).
 *                   Shared by the baselines build and the Strategy Inspector, so they cannot disagree.
 */
const fs = require('fs');
const path = require('path');
const SR = require('../signals/state-rule');

const NO_CASH_LAST_MARK = 13 * 60 + 5;   // the last 5m close of a session the futures stopped at 13:00 ET
const inRth = (ms) => { const m = SR.etOf(ms).min; return m >= 570 && m < 960; };
const hasRth = (d) => !!d && Array.isArray(d.bars) && d.bars.some((b) => inRth(b.dt));
const isoOfDay = (d) => { const b = d.bars.find((x) => inRth(x.dt)); return SR.etOf((b || d.bars[0]).dt).date; };

// bars: one day's 5m bars ({ dt = the 5m close, px? }). true = the cash index was shut that day.
function cashShut(bars) {
  const reg = (bars || []).filter((b) => inRth(b.dt) && !b.officialClose);
  if (!reg.length || reg.some((b) => b.px)) return false;
  return Math.max(...reg.map((b) => SR.etOf(b.dt).min)) <= NO_CASH_LAST_MARK;
}
const tradeable = (d) => hasRth(d) && !d.noCash;

// One regular /NQ session from the 1-minute capture (rawDir/NQ-<date>.json), with its gap to NDX when NDX-<date>.json
// is there too; null when the capture has no regular session for the date. A session from 1m candles is the same
// thing the live engine builds from 30m candles: the 09:30 bar's open, the close of the last regular bar (15:59 on a
// full day = the 16:00 price), and the gap at the last bar both series have. Cached: the files do not change.
const _capture = new Map();
function captureSession(rawDir, date) {
  const key = `${rawDir}|${date}`;
  if (_capture.has(key)) return _capture.get(key);
  let out = null;
  try {
    const nq = JSON.parse(fs.readFileSync(path.join(rawDir, `NQ-${date}.json`), 'utf8')).candles || [];
    const s = SR.sessionsFrom30m(nq).find((x) => x.date === date);
    if (s) {
      let ndx = [];
      try { ndx = JSON.parse(fs.readFileSync(path.join(rawDir, `NDX-${date}.json`), 'utf8')).candles || []; } catch (e) { /* the index was shut, or not captured */ }
      const gap = SR.gapsFrom30m(nq, ndx).get(date);
      out = { ...s, ...(gap != null ? { gap } : {}), fromCapture: true };
    }
  } catch (e) { /* no capture for the date */ }
  _capture.set(key, out);
  return out;
}

// THE CAPTURE WINS OVER THE DATASET'S OWN BARS, where it has the date. The dual dataset's days stop at the 15:55 mark
// (the last bar the engine acts on), so a session read off them closes at the 15:55 /NQ price; the live engine's
// closes are the 16:00 price (2026-11: up to 150 points apart on a volatile close, e.g. 11-05 and 11-17). The capture
// is the same 1m data that dataset was built from, with the whole session in it.
function signalSessions(allDays, { rawDir = null } = {}) {
  const by = new Map();
  for (const d of allDays || []) {
    if (!hasRth(d)) continue;
    const iso = isoOfDay(d), s = SR.sessionOfDayBars(iso, d.bars);
    if (s) by.set(iso, s);
  }
  if (rawDir) {
    const all = (allDays || []).filter(hasRth).map(isoOfDay).sort(), lo = all[0], hi = all[all.length - 1];
    let names = [];
    try { names = fs.readdirSync(rawDir); } catch (e) { /* no capture on this host */ }
    for (const f of names) {
      const m = /^NQ-(\d{4}-\d\d-\d\d)\.json$/.exec(f);
      if (!m || !lo || m[1] < lo || m[1] > hi) continue;           // inside the dataset's own range only
      const s = captureSession(rawDir, m[1]);
      if (s) by.set(m[1], s);
    }
  }
  return [...by.keys()].sort().map((k) => by.get(k));
}

module.exports = { NO_CASH_LAST_MARK, inRth, hasRth, isoOfDay, cashShut, tradeable, signalSessions, captureSession };
