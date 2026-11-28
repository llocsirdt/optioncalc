#!/usr/bin/env node
'use strict';
/**
 * LOCK-AND-STOP ON THE LIVE DAYS (2026-11-18). Runs the backtest (baseline fill model: open ladder + 1m sub-bar, NDX
 * pricing off raw 1m, /NQ signals, settled at the archived official close — the same day building as
 * analyze-live-floors.js --backtest) on exactly the archived prod days in [from, to], for every roster variant that
 * traded live on them, three ways:
 *   control  — the variant as configured;
 *   lockstop — the same with lockStopFloor (default 0): a real simulation, opens refused after the latch;
 *   cf       — the LIVE-STYLE COUNTERFACTUAL applied to the control run: drop every non-hedge position placed at or after
 *              the first bar the floor reached the threshold, settle the rest as they were managed. This is the method
 *              the live -$601k -> +$480k figure used, so (cf vs lockstop) isolates the method from the backtest.
 * And the live counterfactual itself, from the archive (candle-spread-archive): per variant-day, the settled P&L of
 * positions filled before the first minute the rebuilt floor reached the threshold (eod_settlement per-position pnl).
 *
 * Usage: node scripts/candle-spread/analyze-lock-stop-same-days.js --from 2026-10-14 --to 2026-11-17 [--floor 0]
 *          [--json out.json] [--md out.md]
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const FROM = arg('--from', '2026-10-14'), TO = arg('--to', '2026-11-17');
const THR = Number(arg('--floor', '0'));
const MD = arg('--md'), JSON_OUT = arg('--json');
const WANT = arg('--variants') ? new Set(arg('--variants').split(',')) : null;
const ARCH = path.join(ROOT, 'candle-spread-archive');
const RAW = path.join(ROOT, 'signal-lab-data', 'raw-1m');
const RC = require(path.join(ROOT, 'server/src/candle-spread/risk-curve'));

// ── LIVE (archive) ──────────────────────────────────────────────────────────────────────────────────────────────
const live = new Map();   // `${variant}|${date}` -> { terminal, cf, latched }
const sessionClose = {};
for (const f of fs.readdirSync(ARCH)) {
  const m = /^NDX_(\d{4}-\d{2}-\d{2})_\1_(.+)\.json$/.exec(f);
  if (!m || m[1] < FROM || m[1] > TO || (WANT && !WANT.has(m[2]))) continue;
  const rec = JSON.parse(fs.readFileSync(path.join(ARCH, f), 'utf8'));
  const st = [...(rec.events || [])].reverse().find((e) => e.type === 'eod_settlement');
  const variant = rec.config && rec.config.variant;
  if (!variant || !st || st.terminalPnl == null) continue;
  sessionClose[m[1]] = sessionClose[m[1]] || rec.state.sessionClose || st.settle;
  const pos = (rec.state.positions || []).filter((p) => p && p.filled && p.legs);
  const fa = (p) => p.fillEpoch || p.openEpoch || p.placedEpoch || null, ca = (p) => p.coverFilledAt || p.coverEpoch || null;
  let at = null;
  const ts = pos.map(fa).filter(Boolean);
  if (ts.length) {
    for (let t = Math.min(...ts); t <= Date.parse(`${m[1]}T21:00:00Z`); t += 60000) {
      const b = pos.filter((p) => fa(p) != null && fa(p) <= t).map((p) => ({ ...p, covered: !!(p.covered && ca(p) != null && ca(p) <= t) }));
      if (b.length && RC.bookFloor(b, null, 10) >= THR) { at = t; break; }
    }
  }
  const pnl = Object.fromEntries((st.positions || []).map((x) => [x.id, x.pnl]));
  const cf = at == null ? st.terminalPnl : pos.filter((p) => fa(p) <= at).reduce((a, p) => a + (pnl[p.id] || 0), 0);
  // after the latch minute: what the NEW opens settled at, and what the hedges (floor raises / wings) bought then settled at
  const isH = (p) => !!(p.hedge || p.raise || p.side === 'hedge' || p.side === 'raise' || p.side === 'wing');
  const after = at == null ? [] : pos.filter((p) => fa(p) > at);
  const postOpens = after.filter((p) => !isH(p)).reduce((a, p) => a + (pnl[p.id] || 0), 0);
  const postHedges = after.filter(isH).reduce((a, p) => a + (pnl[p.id] || 0), 0);
  live.set(`${variant}|${m[1]}`, { terminal: st.terminalPnl, cf, latched: at != null, postOpens, postHedges, postOpenN: after.filter((p) => !isH(p)).length });
}

// ── BACKTEST on the same days ───────────────────────────────────────────────────────────────────────────────────
async function main() {
  const { buildDualDay } = require(path.join(ROOT, 'server/src/candle-spread/backtest/day-builder'));
  const E = require(path.join(ROOT, 'server/src/candle-spread/backtest/backtest-v6-5m'));
  const { optsFor } = require(path.join(ROOT, 'server/src/candle-spread/backtest/opts-for'));
  const { buildRuns } = require(path.join(ROOT, 'server/src/candle-spread/index'));
  const rawCache = {};
  const loadRaw = (sym) => {
    if (rawCache[sym]) return rawCache[sym];
    const seen = new Set(), out = [];
    for (const f of fs.readdirSync(RAW).filter((x) => x.startsWith(sym + '-') && x.endsWith('.json')).sort()) {
      for (const c of JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8')).candles || []) {
        if (c.datetime == null || seen.has(c.datetime)) continue; seen.add(c.datetime); out.push(c);
      }
    }
    return (rawCache[sym] = out.sort((a, b) => a.datetime - b.datetime));
  };
  const priceHistory = async (sym, { startDate, endDate }) => {
    const src = sym.includes('NQ') ? loadRaw('NQ') : loadRaw('NDX');
    return { candles: src.filter((c) => c.datetime >= startDate && c.datetime < endDate) };
  };
  const dates = Object.keys(sessionClose).sort();
  const days = [];
  for (const d of dates) {
    const day = await buildDualDay(d, priceHistory);
    if (!day) { console.error(`backtest: no bars for ${d}`); continue; }
    const close = sessionClose[d];
    if (close > 0) {
      const last = day.bars[day.bars.length - 1];
      const t1600 = Date.parse(`${d}T21:00:00Z`);
      if (t1600 > last.dt) day.bars.push({ dt: t1600, analysis: last.analysis, px: { open: close, high: close, low: close, close }, fifteen: true, officialClose: true });
    }
    days.push(day);
  }
  E.attachSub1m(days, RAW);
  const liveVariants = new Set([...live.keys()].map((k) => k.split('|')[0]));
  const runs = buildRuns().filter((r) => liveVariants.has(r.variant));
  const rows = [];
  for (const run of runs) {
    const o = optsFor(run, { intradayIV: true, hasPx: true, where: 'analyze-lock-stop-same-days', openFillModel: 'ladder', subBarFill: '1m' });
    const fn = (A, p, ctx) => run.signalFn(A, p, { ...ctx, cfg: run.signalCfg || {} });
    for (const day of days) {
      const iso = /^\d{4}-/.test(day.date) ? day.date : `${day.date.split('/')[2]}-${day.date.split('/')[0].padStart(2, '0')}-${day.date.split('/')[1].padStart(2, '0')}`;
      const L = live.get(`${run.variant}|${iso}`);
      if (!L) continue;
      const c = E.runDay5m(day.bars, fn, { ...o, recordReplay: true });
      const r = E.runDay5m(day.bars, fn, { ...o, recordReplay: true, lockStopFloor: THR });
      const X = c.settle;
      // the method check: the control's own positions, settled, must add up to its terminal
      const full = (c.positions || []).reduce((a, p) => a + RC.positionPnl({ ...p, quantity: 1 }, X), 0);
      let cf = c.terminal, btPostOpens = 0, btPostOpenN = 0, btHedgeDelta = 0;
      const hedgeSum = (ps) => (ps || []).filter((p) => p.hedge).reduce((a, p) => a + RC.positionPnl({ ...p, quantity: 1 }, X), 0);
      if (r.lockStop.latchedEpoch != null) {
        const post = (c.positions || []).filter((p) => !p.hedge && p.sigEpoch >= r.lockStop.latchedEpoch);
        btPostOpens = post.reduce((a, p) => a + RC.positionPnl({ ...p, quantity: 1 }, X), 0); btPostOpenN = post.length;
        // hedges the CONTROL bought that the lock-stop run did not (both runs are identical up to the latch)
        btHedgeDelta = hedgeSum(c.positions) - hedgeSum(r.positions);
        cf = (c.positions || []).filter((p) => p.hedge || !(p.sigEpoch >= r.lockStop.latchedEpoch))
          .reduce((a, p) => a + RC.positionPnl({ ...p, quantity: 1 }, X), 0);
      }
      rows.push({ variant: run.variant, date: iso, control: Math.round(c.terminal), lockstop: Math.round(r.terminal), cf: Math.round(cf),
        recon: Math.round(full - c.terminal), btLatched: r.lockStop.latchedAt != null, latchedAt: r.lockStop.latchedAt, blocked: r.lockStop.opensBlocked + r.lockStop.reopensBlocked,
        btPostOpens: Math.round(btPostOpens), btPostOpenN, btHedgeDelta: Math.round(btHedgeDelta),
        live: Math.round(L.terminal), liveCf: Math.round(L.cf), liveLatched: L.latched,
        livePostOpens: Math.round(L.postOpens), livePostHedges: Math.round(L.postHedges), livePostOpenN: L.postOpenN });
    }
  }
  return { dates, rows };
}

const money = (n) => (n == null ? '—' : (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US'));
main().then(({ dates, rows }) => {
  const sum = (rs, k) => rs.reduce((a, r) => a + r[k], 0);
  const cmp = (rs, a, b) => ({ better: rs.filter((r) => r[b] > r[a]).length, worse: rs.filter((r) => r[b] < r[a]).length });
  const L = [];
  L.push(`# Lock-and-stop at floor >= ${money(THR)} on the live days ${dates[0]} .. ${dates[dates.length - 1]} (${dates.length} days)`);
  L.push('');
  L.push(`Method check: the backtest control's positions settled one by one sum to its terminal on ${rows.filter((r) => Math.abs(r.recon) <= 1).length}/${rows.length} variant-days.`);
  L.push('');
  const scopes = [
    ['all variant-days', rows],
    ['LIVE floor reached the threshold (the live counterfactual\'s set)', rows.filter((r) => r.liveLatched)],
    ['BACKTEST floor reached the threshold', rows.filter((r) => r.btLatched)],
    ['both reached it', rows.filter((r) => r.liveLatched && r.btLatched)],
  ];
  L.push('| scope | variant-days | live actual | live counterfactual | bt control | bt lock-stop (simulated) | bt counterfactual (live method) | bt lock-stop better / worse |');
  L.push('|---|---|---|---|---|---|---|---|');
  for (const [name, rs] of scopes) {
    const bw = cmp(rs, 'control', 'lockstop');
    L.push(`| ${name} | ${rs.length} | ${money(sum(rs, 'live'))} | ${money(sum(rs, 'liveCf'))} | ${money(sum(rs, 'control'))} | ${money(sum(rs, 'lockstop'))} | ${money(sum(rs, 'cf'))} | ${bw.better} / ${bw.worse} |`);
  }
  L.push('');
  L.push('WHERE THE DIFFERENCE IS: on latched days, what the opens made after the latch settled at, and the hedges (floor raises,');
  L.push('wings, offsets) the book bought because of them. Live: positions filled after the first threshold minute. Backtest: the');
  L.push('control\'s opens placed at/after the latch bar, and control hedges minus lock-stop hedges (identical runs up to the latch).');
  L.push('');
  L.push('| scope | variant-days | live opens after (n) | live opens after $ | live hedges after $ | bt opens after (n) | bt opens after $ | bt extra hedges $ |');
  L.push('|---|---|---|---|---|---|---|---|');
  for (const [name, rs] of [['live latched', rows.filter((r) => r.liveLatched)], ['bt latched', rows.filter((r) => r.btLatched)]]) {
    L.push(`| ${name} | ${rs.length} | ${sum(rs, 'livePostOpenN')} | ${money(sum(rs, 'livePostOpens'))} | ${money(sum(rs, 'livePostHedges'))} | ${sum(rs, 'btPostOpenN')} | ${money(sum(rs, 'btPostOpens'))} | ${money(sum(rs, 'btHedgeDelta'))} |`);
  }
  L.push('');
  L.push('Per variant (governed v0-v9 shapes + all others that traded live), totals over the window:');
  L.push('');
  L.push('| variant | days | live | live cf | bt control | bt lock-stop | bt cf | bt latched days | live latched days |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  const byV = new Map();
  for (const r of rows) { if (!byV.has(r.variant)) byV.set(r.variant, []); byV.get(r.variant).push(r); }
  for (const [v, rs] of [...byV].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }))) {
    L.push(`| ${v} | ${rs.length} | ${money(sum(rs, 'live'))} | ${money(sum(rs, 'liveCf'))} | ${money(sum(rs, 'control'))} | ${money(sum(rs, 'lockstop'))} | ${money(sum(rs, 'cf'))} | ${rs.filter((r) => r.btLatched).length} | ${rs.filter((r) => r.liveLatched).length} |`);
  }
  const md = L.join('\n') + '\n';
  if (MD) fs.writeFileSync(MD, md); else process.stdout.write(md);
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify({ from: FROM, to: TO, threshold: THR, dates, rows }, null, 1));
  if (MD) console.log(`wrote ${MD}`);
  process.exit(0);
}).catch((e) => { console.error(e); process.exit(1); });
