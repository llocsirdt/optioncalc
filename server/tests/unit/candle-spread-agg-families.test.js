'use strict';
// AGG-ROWS FAMILIES v40 / v41 / v42 (2026-12-16; simulate-only). The user's reading of the Aggregated Analysis table:
// bull when a green run stops, bear when a red one does, the spread centred on the LAST COLOURED ROW'S VALUE; v41 also
// buys the tent when a blue run stops; v42 also opens again toward the last bias at a later blue stop. Pins:
//   1) the signal (signals/agg-signal.js): run length, the wait, the 5-minute window, the most recent of two stops,
//      the blue rules per family, the anchor, read AS SEEN (never the settled table), the trace, the 1m context
//   2) roster: 3 families x 10 / 20 / 40 x (capped, -unc) = 18; price rule 0.55 / 0.50; no fallback; simulate-only
//   3) backtest options and geometry: the anchor centres the strikes, the price is the real one, bear has its own ceiling
//   4) live (trader.processCandleClose through the real buildEngineDeps): the anchored open with the basis taken out,
//      a dearer spread resting at its ceiling, the tent at the mark on a blue stop, the re-open, nothing ever sold to close
//   5) the backtest engine on real days (when the datasets are present)
// Run: node server/tests/unit/candle-spread-agg-families.test.js
const os = require('os'), path = require('path'), fs = require('fs');
process.env.CANDLE_SPREAD_RUNS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-agg-'));
const store = require('../../src/candle-spread/store');
const trader = require('../../src/candle-spread/trader');
const cs = require('../../src/candle-spread');
const AS = require('../../src/candle-spread/signals/agg-signal');
const AG = require('../../src/candle-spread/signals/agg-rows');
const SR = require('../../src/candle-spread/signals/state-rule');
const OO = require('../../src/candle-spread/backtest/opens-only');
const FA = require('../../src/candle-spread/family-about');
const ST = require('../../src/candle-spread/signals/signal-trace');
const BW = require('../../src/candle-spread/backtest/backtest-width');
const E = require('../../src/candle-spread/backtest/backtest-v6-5m');
const { optsFor } = require('../../src/candle-spread/backtest/opts-for');
const bs = require('../../src/candle-spread/bs-pricer');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

// a table we control: the 1m score carries the whole BB Σ; closes are whatever we say
const G = 2.5, R = -2.5, B = 0, U = 1.2;
const tbl = (sums) => { const n = sums.length, z = () => new Float64Array(n), e = Int32Array.from({ length: n }, (_, i) => i);
  return { n, bb1: Float64Array.from(sums), tr1: z(), p5bb: z(), p5tr: z(), p15bb: z(), p15tr: z(), e5: e, e15: e, n15: Int32Array.from({ length: n }, () => 19) }; };
const aggOf = (sums, closes) => ({ b: tbl(sums), c: sums.map((_, i) => ({ day: 'D', m: 570 + i, close: closes ? closes[i] : 22000 + i })), T: sums.length - 1, s: 0 });
const sig = (kind, sums, ctx = {}, closes) => AS.SIGNALS[kind](null, null, { agg: aggOf(sums, closes), ...ctx });

// ── 1) the signal ───────────────────────────────────────────────────────────────────────────────────────────────
{
  const run3 = [U, U, G, G, G, U, U];
  const a = sig('rg', run3);
  ok(a.openSide === 'bull' && a.reason === 'agg-green-stopped' && a.anchor === 22004 && a.coverSide == null, `three green rows then two without -> bull, anchored on the last green row (${JSON.stringify(a)})`);
  ok(sig('rg', [U, U, G, G, U, U]).openSide === null, 'a two-row run is too short');
  ok(sig('rg', [U, G, G, G, U]).openSide === null, 'one row after it is not two');
  ok(sig('rg', [G, G, G, U, U, U, U, U, U]).openSide === 'bull' && sig('rg', [G, G, G, U, U, U, U, U, U, U]).openSide === null, 'the stop counts at one 5-minute close: 2 to 6 rows since the run, not 7');
  const r = sig('rg', [U, R, R, R, R, U, U, U]);
  ok(r.openSide === 'bear' && r.reason === 'agg-red-stopped' && r.anchor === 22004, 'red -> bear, anchored on the last red row');
  ok(sig('rg', [G, G, G, U, R, R, R, U, U]).openSide === 'bear' && sig('rg', [R, R, R, U, G, G, G, U, U]).openSide === 'bull', 'two stops in the window: the more recent one speaks');
  ok(sig('rg', [G, G, G, U, U, G, U, U]).openSide === null, 'a later, shorter run of the same colour replaces the long one (the last run is what stopped)');
  // blue
  const blue = [G, G, G, U, U, U, U, U, U, U, B, B, B, U, U];
  ok(sig('rg', blue).openSide === null && sig('rg', blue).coverSide == null, 'v40 ignores blue');
  ok(sig('rgb', blue).coverSide == null && sig('rgb', blue).reason === 'agg-blue-nothing-held', 'v41: a blue stop with nothing held does nothing');
  const cv = sig('rgb', blue, { heldBull: true });
  ok(cv.coverSide === 'both' && cv.openSide === null && cv.reason === 'agg-blue-cover', 'v41: a blue stop with a position held -> cover everything');
  ok(sig('rgbr', blue, { heldBear: true }).coverSide === 'both' && sig('rgbr', blue, { heldBear: true }).openSide === null, 'v42: the same while something is uncovered');
  const ro = sig('rgbr', blue, { coveredBull: true });
  ok(ro.openSide === 'bull' && ro.reason === 'agg-blue-reopen-bull' && ro.anchor === 22012 && ro.coverSide == null, `v42: nothing uncovered, the bull already covered -> open again toward the bias, anchored on the last blue row (${JSON.stringify(ro)})`);
  ok(sig('rgbr', blue, {}).openSide === null && sig('rgbr', blue, {}).reason === 'agg-blue-nothing-covered', 'v42: no covered position on the bias side -> no re-open');
  ok(sig('rgbr', blue, { coveredBear: true }).openSide === null, 'v42: a covered position on the OTHER side does not count');
  ok(sig('rgbr', [U, U, B, B, B, U, U], { coveredBull: true }).reason === 'agg-blue-no-bias', 'v42: no green or red run today -> no bias to re-open toward');
  ok(sig('rgbr', [R, R, R, U, U, U, U, U, U, U, B, B, B, U, U], { coveredBear: true }).openSide === 'bear', 'v42: the bias is the last colour run (red -> bear)');
  ok(sig('rgb', [B, B, B, U, G, G, G, U, U], { heldBear: true }).openSide === 'bull' && sig('rgb', [B, B, B, U, G, G, G, U, U], { heldBear: true }).coverSide === 'both', 'a colour stop and a blue stop at the same close: the open and the cover both go');
  // context problems
  ok(sig('rg', run3, {}).openSide === 'bull' && AS.SIGNALS.rg(null, null, {}).reason === 'agg-no-context' && AS.SIGNALS.rg(null, null, { agg: { error: 'x' } }).openSide === null, 'no table -> no signal, with the reason');
  const cold = aggOf(run3); cold.b.n15.fill(5);
  ok(AS.SIGNALS.rg(null, null, { agg: cold }).reason === 'agg-no-context' && /fewer than 20/.test(AS.contextProblem(cold)), 'bands not warmed up -> no signal');
  // AS SEEN: the last "green" row is green only in the settled table -> the live rule does not see a run of three
  const rp = aggOf([U, U, G, G, U, U, U]); rp.b.p5bb[4] = 0; rp.b.p5bb[9 > 6 ? 6 : 6] = 0; rp.b.e5[4] = 6; rp.b.p5bb[6] = 1.5;   // row 4: settled 1.2 + 1.5 = 2.7 (green) once its candle closes at row 6
  const seenNow = { ...rp, T: 5 }, seenLater = { ...rp, T: 6 };
  ok(AG.colourOf(AG.bbSumAt(rp.b, 4, 5)) === null && AG.colourOf(AG.bbSumAt(rp.b, 4, 6)) === 'green', 'fixture: row 4 turns green only when its 5m candle closes');
  ok(AS.SIGNALS.rg(null, null, { agg: seenNow }).openSide === null, 'as seen at row 5 there is no three-row run: nothing fires');
  ok(AS.view(seenLater)[2] === 'green' && AS.view(seenNow)[1] === null, 'the view is the table as it stood at T');
  // helpers
  ok(AS.runOf(['x', null, 'green', 'green', null], 'green').n0 === 2 && AS.runOf([null], 'green') === null && AS.biasOf([null, 'red', null, 'green', 'green', 'green']).side === 'bull', 'runOf / biasOf (a one-row red is not a bias; the green run of three is)');
  ok(AS.WAIT === 2 && AS.MIN_RUN === 3 && AS.WINDOW === 5 && AS.KINDS.join() === 'rg,rgb,rgbr', 'wait 2, runs of 3+, a 5-row window; three kinds');
  let threw = false; try { AS.aggSignal('nope'); } catch (e) { threw = true; } ok(threw, 'an unknown kind is refused');
  // trace
  const tr = AS.TRACES.rgbr(null, null, { agg: aggOf(blue), coveredBull: true });
  ok(tr.family === 'agg-rows' && tr.kind === 'rgbr' && tr.fired === 'agg-blue-reopen-bull' && tr.reason === tr.fired && tr.firedAll.join() === 'agg-blue-reopen' && tr.triggers.length === 4, 'the trace fires what decide() fires');
  ok(tr.inputs.last20Rows === 'ggg-------bbb--' && tr.inputs.bbSum === 1.2 && tr.tags.bias === 'bull' && tr.anchor === 22012, `the trace shows the rows as seen and the anchor (${tr.inputs.last20Rows})`);
  ok(AS.TRACES.rg(null, null, {}).reason === 'agg-no-context' && AS.TRACES.rg(null, null, { agg: aggOf(run3) }).triggers.length === 2 && AS.TRACES.rgb(null, null, { agg: aggOf(run3) }).triggers.length === 3, 'no context is traced; v40 has two triggers, v41 three');
  // the 1m context from raw candles
  const t0 = Date.UTC(2026, 11, 15, 14, 30), mk = (ms, close) => ({ datetime: ms, open: close, high: close + 1, low: close - 1, close });   // 09:30 ET
  const raw = []; for (let d = 0; d < 2; d++) for (let i = -30; i < 420; i++) raw.push(mk(t0 + d * 864e5 + i * 60000, 22000 + i));
  const T = t0 + 864e5 + 10 * 60000, cx = AS.contextFrom1m(raw, T, SR.etOf);
  ok(cx.c.length === 390 + 10 && cx.s === 390 && cx.T === 399 && cx.c[cx.T].m === 579 && cx.day === '2026-12-16', `regular session only, candles closed by the mark, today starts at s (${cx.c.length}, s ${cx.s}, T ${cx.T})`);
  ok(cx.c[0].m === 570 && cx.c[389].m === 959 && cx.c.every((x) => x.m >= 570 && x.m < 960), 'nothing before 09:30 or after 15:59');
  ok(/yet today/.test(AS.contextFrom1m(raw, t0 + 864e5, SR.etOf).error || '') && /no regular-session/.test(AS.contextFrom1m([], T, SR.etOf).error || ''), 'at the open (no row closed yet today) and with no candles: an error, not a table');
}

// ── 2) roster ───────────────────────────────────────────────────────────────────────────────────────────────────
const RUNS = cs.buildRuns();
const by = new Map(RUNS.map((r) => [r.variant, r]));
const NEW = RUNS.filter((r) => /^v4[012]-/.test(r.variant));
const KIND = { v40: 'rg', v41: 'rgb', v42: 'rgbr' };
{
  const want = []; for (const f of ['v40', 'v41', 'v42']) for (const w of [10, 20, 40]) want.push(`${f}-${w}`, `${f}-${w}-unc`);
  ok(NEW.length === 18 && want.every((n) => by.has(n)), `18 agg-rows variants (${NEW.length})`);
  ok(RUNS.length === 202, `roster 184 + 18 = 202 (${RUNS.length})`);
  ok(cs.AGG_FAMILIES.map((f) => `${f.fam}:${f.kind}`).join() === 'v40:rg,v41:rgb,v42:rgbr', 'v40 opens only, v41 + blue cover, v42 + re-open');
  for (const v of NEW) {
    const fam = v.variant.slice(0, 3), w = Number(/-(\d+)/.exec(v.variant)[1]), unc = /-unc$/.test(v.variant), p = by.get(w === 10 ? 'v9-10' : `v9-${w}-cATM`);
    ok(v.signalFn === AS.SIGNALS[KIND[fam]] && v.aggRule === KIND[fam], `${v.variant}: the shared ${KIND[fam]} signal`);
    ok(v.opensOnly === true && v.simulateOnly === true && v.dryRun === true && v.spreadWidth === w, `${v.variant}: opens-only base, simulate-only, ${w} wide`);
    ok(v.openAnchor === 'centre' && v.spreadShift === 0 && v.capFrac === 0.55 && v.capFracBear === 0.5 && v.openOverCapBelow === 0 && v.openNeverOtm === false,
      `${v.variant}: centred on the anchor; bull at 0.55 W or less, bear at 0.50 W or less; a dearer spread rests at its ceiling`);
    for (const k of ['openFallbackUntilMin', 'openFallbackBull', 'openFallbackBear', 'adaptiveGeo', 'maxItmStrikes', 'minDebitFrac', 'openWalkCapFrac', 'openPriceTarget', 'stateRule', 'lockCover',
      'coverLadder', 'coverGiveUp', 'stallCoverMin', 'proactiveCoverFrac', 'reopenOnCover', 'floorRaise', 'wingConvert', 'continuousCoverMinLockFrac'])
      ok(v[k] == null || v[k] === false, `${v.variant}: ${k} off (${JSON.stringify(v[k])})`);
    ok(v.continuousCover === false && v.coverToStack === false && v.capitalRecapture === false && v.lossTarget == null, `${v.variant}: no continuous cover, stack locks, recapture or loss target`);
    if (fam === 'v40') ok(v.signalCover === undefined && v.coverPriceMode === undefined, `${v.variant}: no cover of any kind`);
    else ok(v.signalCover === true && v.coverPriceMode === 'mark' && v.coverGeometry === 'tent' && v.coverFillThroughTicks === 1, `${v.variant}: the signal's tent, paid at the mark`);
    ok(unc ? v.lossMax == null : v.lossMax === p.lossMax, `${v.variant}: cap ${v.lossMax}`);
    ok(v.openLadder === true && v.openRestrikeMin === p.openRestrikeMin && v.enforceLegUniqueness === true && v.bidirectional === true, `${v.variant}: open walk, re-strike timer, leg ledger, both sides`);
  }
  let threw = null; try { cs.assertDeps(RUNS); } catch (e) { threw = e.message; }
  ok(threw === null, `startup check accepts the roster (${threw})`);
  const d = cs.buildEngineDeps(by.get('v41-20'), {});
  ok(d.aggRule === 'rgb' && d.coverPriceMode === 'mark' && d.dryRun === true && !('signalCover' in d) && cs.buildEngineDeps(by.get('v9-20'), {}).aggRule === null, 'live deps: the rule and mark-priced covers; other families carry no agg rule');
  ok(/simulate-only/.test(cs.armableReason('v42-40') || '') && cs.fillSourceFor(by.get('v40-10')) === 'mark', 'never armable; fills from the mark');
  ok(ST.traceFor('v40-10') === AS.TRACES.rg && ST.traceFor('v41-20-unc') === AS.TRACES.rgb && ST.traceFor('v42-40') === AS.TRACES.rgbr, 'signal trace: each family traces its own rule');
  const a40 = FA.describeVariant('v40-20'), a42 = FA.describeVariant('v42-10-unc');
  ok(a40 && /LAST COLOURED ROW/.test(a40.open) && /Nothing/.test(a40.cover) && /no edge/.test(a40.what) && a42 && /bias/.test(a42.cover) && /Uncapped twin/.test(a42.suffix), 'family-about: v40 and v42 described, with the study\'s finding');
  ok(/nothing is ever sold to close/.test(FA.describeVariant('v41-40').cover), 'family-about: v41 covers by offsetting');
  const names = cs.listVariants().map((x) => x.variant), at = (n) => names.indexOf(n);
  ok(at('v32tp-40-unc') < at('v40-10') && at('v40-40-unc') < at('v41-10') && at('v41-40-unc') < at('v42-10'), 'listVariants: v40, v41, v42 after the state families');
  ok(cs.status().aggContext !== undefined, 'status() publishes the agg context');
}

// ── 3) backtest options and geometry ────────────────────────────────────────────────────────────────────────────
{
  const env = { intradayIV: true, hasPx: true, where: 'test', openFillModel: 'ladder', subBarFill: '1m' };
  for (const v of NEW) {
    const o = optsFor(v, env), fam = v.variant.slice(0, 3);
    ok(o.aggRule === v.aggRule && o.openAnchor === 'centre' && o.capFracBear === 0.5 && o.geo.capFrac === 0.55 && o.geo.capFracBear === 0.5, `${v.variant}: the rule, the anchor and both ceilings reach the backtest`);
    ok(o.coverToStack === false && o.continuousCover === undefined && o.openFallbackUntilMin === undefined && o.openNeverOtm === undefined && o.openLadder === true, `${v.variant}: opens-only set, no fallback`);
    if (fam === 'v40') ok(o.perPositionCovers === false && o.signalCover === undefined && o.coverPriceMode === undefined, `${v.variant}: no cover path`);
    else ok(o.perPositionCovers === undefined && o.signalCover === true && o.coverPriceMode === 'mark' && o.coverSelector === 'fixed-mark' && o.fillThroughTicksCover === 1 && o.coverFillAtResting === true,
      `${v.variant}: the signal-cover path only (mark-priced)`);
    for (const k of ['coverLadder', 'coverGiveUp', 'stallCoverMin', 'proactiveCoverFrac', 'reopenOnCover', 'floorRaise', 'lossTarget']) ok(o[k] === undefined, `${v.variant}: ${k} absent in the backtest`);
  }
  ok(OO.SIGNAL_COVER_KEEP.includes('coverPriceMode') && !OO.SIGNAL_COVER_KEEP.includes('continuousCover') && OO.KEEP.includes('aggRule') && OO.KEEP.includes('openAnchor'), 'the keep lists');
  // geometry: the anchor moves the strikes, not the price
  const g = BW.makeGeo({ width: 20, capFrac: 0.55, capFracBear: 0.5, overCapBelow: 0 }), tau = 3 / (24 * 365), iv = 0.4, S = 22003;
  const ks = (o) => o.legs.map((l) => l.strike).sort((a, b) => a - b).join('/');
  const atm = g.buildOpen('bull', S, tau, iv), anc = g.buildOpen('bull', S, tau, iv, 21990.4), low = g.buildOpen('bull', S, tau, iv, 21950);
  ok(ks(atm) === '21990/22010' && ks(anc) === '21980/22000' && ks(low) === '21940/21960', `strikes centred on the anchor (${ks(atm)} | ${ks(anc)} | ${ks(low)})`);
  ok(anc.limit > atm.limit && !anc.overCap && anc.limit <= 11 + 1e-9, 'the lower strikes cost more at the same real price, and still fit under 0.55 W');
  ok(low.overCap === true && near(low.limit, 11, 0.051), `far in the money: over the ceiling, so it rests AT 0.55 W (${low.limit})`);
  const bearAtm = g.buildOpen('bear', S, tau, iv, 22010), bearFar = g.buildOpen('bear', S, tau, iv, 21960);
  ok(ks(bearAtm) === '22000/22020' && bearAtm.overCap === true && near(bearAtm.limit, 10, 0.051), `a bear spread dearer than 0.50 W rests at 0.50 W (${bearAtm.limit})`);
  ok(!bearFar.overCap && bearFar.limit < 10, 'a cheaper bear spread is placed at its own price');
  const plain = BW.makeGeo({ width: 20, capFrac: 0.55 });
  ok(plain.capFracBear === null && plain.buildOpen('bear', S, tau, iv).limit === BW.makeGeo({ width: 20, capFrac: 0.55, capFracBear: 0.55 }).buildOpen('bear', S, tau, iv).limit, 'no bear ceiling = the common one; no anchor = the price');
}

// ── fixtures for the live gates ─────────────────────────────────────────────────────────────────────────────────
const TODAY = '2026-12-04', TAU = 3 / (24 * 365), BASIS = 300;
const legFor = (Ux) => (type, strike) => { const mid = bs.bsPrice(type, Ux, strike, TAU, 0.4); return { mid: Math.round(mid * 100) / 100, symbol: `NDX_${type}${strike}`, bid: Math.round((mid - 0.05) * 100) / 100, ask: Math.round((mid + 0.05) * 100) / 100 }; };
const C = (close) => ({ open: close, high: close + 1, low: close - 1, close, bblower: close - 100, bbupper: close + 100, bbmiddle: close, ema: close - 50 });
const A0 = { '1m': C(22300), '5m': C(22300), '15m': C(22300), '60m': C(22300) };
let clock = 0, sent = [];
const placeOrder = async (payload, meta) => { sent.push({ payload, meta }); return { status: 'simulated', filled: true }; };
const cfgOf = (variant, tag) => { const r = { ...by.get(variant), expiration: TODAY, captureChain: false, variant: `${variant}-${tag}` }; delete r.signalFn; return r; };
// one 5m close: NDX at Ux, the signal candle (/NQ) BASIS above it, and the table we hand the signal
async function step(rec, run, Ux, aggCtx) {
  clock += 5 * 60000;
  const d = new Date(clock), et = `${String(d.getUTCHours() - 5).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  const candle = { timeEST: `12/04 ${et}`, datetime: clock, open: Ux + BASIS, high: Ux + BASIS + 1, low: Ux + BASIS - 1, close: Ux + BASIS };
  const r = await trader.processCandleClose(rec, candle, null, cs.buildEngineDeps(run, { getLeg: legFor(Ux), placeOrder, A: A0, priorA: null, underlying: Ux, isFifteen: true, nowMs: clock, aggCtx }));
  return { acts: r.decisions.map((x) => x.action), dec: r.decisions, ev: rec.events[rec.events.length - 1] };
}
const start = (variant, tag) => { clock = Date.UTC(2026, 11, 4, 15, 0); sent = []; return { run: by.get(variant), rec: store.initRun(cfgOf(variant, tag), TODAY) }; };
const str = (legs) => (legs || []).map((l) => `${l.side[0]}${l.type}${l.strike}`).join(' ');
const quiet = [U, U, U, U, U, U, U, U, U, U, U, U];
const closesWith = (n, idx, value) => Array.from({ length: n }, (_, i) => (i === idx ? value : 22300 + i));

(async () => {
  // ── 4) live ───────────────────────────────────────────────────────────────────────────────────────────────────
  // v40 bull: anchored on the last green row, with the /NQ - NDX basis taken out
  {
    const { run, rec } = start('v40-20', 'a');
    const sums = [U, U, G, G, G, U, U];
    const s1 = await step(rec, run, 22003, aggOf(sums, closesWith(7, 4, 21990 + BASIS)));   // last green row closed at NDX 21990
    const pos = rec.state.positions[0];
    ok(s1.acts.includes('open') && pos && pos.side === 'bull', `green stopped -> a bull open (${s1.acts.join(',')})`);
    ok(str(pos.legs) === 'lC21980 sC22000', `centred on the ANCHOR in NDX terms (21990), not on the price 22003 (${str(pos.legs)})`);
    ok(pos.limit <= 11 + 1e-9 && pos.limit > 10, `priced on the real chain at the real price, under 0.55 W (${pos.limit})`);
    ok(s1.ev.signal.reason === 'agg-green-stopped' && s1.ev.signal.trace && s1.ev.signal.trace.family === 'agg-rows' && s1.ev.signal.trace.anchor === 21990 + BASIS, 'the candle records the reason and the trace (anchor on the signal series)');
    const s2 = await step(rec, run, 22003, aggOf(sums.concat(quiet)));
    ok(pos.filled === true && !s2.acts.includes('open') && s2.ev.signal.reason === 'agg-none', 'it fills on a later look; the same run does not fire again');
    const s3 = await step(rec, run, 22003, aggOf([B, B, B, U, U]));
    ok(!s3.acts.some((x) => /cover/.test(x)) && pos.pendingCover == null && pos.covered === false, 'v40 never covers, blue or not');
    const none = await step(rec, run, 22003, undefined);
    ok(none.ev.signal.reason === 'agg-no-context' && !none.acts.includes('open'), 'no table -> no signal, recorded');
  }
  // dearer than the price rule: it rests at the ceiling instead of chasing or falling back to the money
  {
    const { run, rec } = start('v40-20', 'b');
    const s = await step(rec, run, 22003, aggOf([G, G, G, U, U], closesWith(5, 2, 21950 + BASIS)));
    const pos = rec.state.positions[0];
    ok(s.acts.includes('open') && str(pos.legs) === 'lC21940 sC21960' && near(pos.limit, 11) && pos.mark > 11 && pos.filled === false, `bull over 0.55 W: placed AT 0.55 W on the anchored strikes and left to work (limit ${pos && pos.limit}, mark ${pos && pos.mark})`);
    ok(!s.acts.includes('open-fallback'), 'no at-the-money fallback');
    const { run: run2, rec: rec2 } = start('v40-20', 'c');
    const sb = await step(rec2, run2, 22003, aggOf([R, R, R, U, U], closesWith(5, 2, 22010 + BASIS)));
    const pb = rec2.state.positions[0];
    ok(pb && pb.side === 'bear' && str(pb.legs) === 'lP22020 sP22000' && near(pb.limit, 10) && pb.mark > 10, `bear over 0.50 W rests at 0.50 W (limit ${pb && pb.limit}, mark ${pb && pb.mark})`);
    ok(sb.ev.signal.reason === 'agg-red-stopped', 'red stopped -> bear');
  }
  // v41: the tent at the mark when blue stops; v42: then opens again toward the bias
  for (const fam of ['v41', 'v42']) {
    const { run, rec } = start(`${fam}-20`, 'd');
    let sums = [U, U, G, G, G, U, U];
    await step(rec, run, 22003, aggOf(sums, closesWith(7, 4, 21990 + BASIS)));
    sums = sums.concat(quiet); await step(rec, run, 22003, aggOf(sums));
    const pos = rec.state.positions[0];
    ok(pos.filled && pos.side === 'bull', `${fam}: the bull is on`);
    sums = sums.concat([B, B, B, U, U]);
    const c1 = await step(rec, run, 21990, aggOf(sums));   // the price has fallen under the open's short strike
    ok(c1.ev.signal.reason === 'agg-blue-cover' && pos.pendingCover && str(pos.pendingCover.legs) === 'sP22000 lP22020', `${fam}: blue stopped -> the tent on the open's short strike (${c1.acts.join(',')})`);
    const mark = Math.round((legFor(21990)('P', 22020).mid - legFor(21990)('P', 22000).mid) * 100) / 100;
    ok(pos.pendingCover.target >= mark && pos.pendingCover.target <= mark + 0.101, `${fam}: priced at the MARK plus a tick (${pos.pendingCover.target} vs ${mark}), not at a hoped-for lock`);
    ok(pos.pendingCover.target > 20 - pos.limit, `${fam}: here that is dearer than break-even, and it is bought anyway`);
    sums = sums.concat(quiet); await step(rec, run, 21990, aggOf(sums)); sums = sums.concat(quiet); await step(rec, run, 21990, aggOf(sums));
    ok(pos.covered === true && pos.coverLimit >= mark && str(pos.coverLegs) === 'sP22000 lP22020' && str(pos.legs) === 'lC21980 sC22000', `${fam}: the tent fills in an unchanged market, at its price; the open's legs are still on the book`);
    const n = sums.length; sums = sums.concat([B, B, B, U, U]);
    const again = await step(rec, run, 21990, aggOf(sums, closesWith(sums.length, n + 2, 21981 + BASIS)));
    if (fam === 'v41') ok(!again.acts.includes('open') && again.ev.signal.reason === 'agg-blue-nothing-held' && rec.state.positions.length === 1, 'v41: a later blue stop with everything covered does nothing');
    else {
      const p2 = rec.state.positions[1];
      ok(again.acts.includes('open') && again.ev.signal.reason === 'agg-blue-reopen-bull' && p2 && p2.side === 'bull', `v42: opens again toward the bias (${again.acts.join(',')})`);
      ok(p2 && str(p2.legs) === 'lC21970 sC21990', `v42: centred on the last blue row's value, 21981 -> 21980 (${p2 && str(p2.legs)})`);
    }
    const ins = sent.flatMap((o) => (o.payload.orderLegCollection || []).map((l) => l.instruction));
    ok(ins.length >= 4 && ins.every((x) => x === 'BUY_TO_OPEN' || x === 'SELL_TO_OPEN'), `${fam}: every order leg is an opening instruction (${ins.length} legs)`);
    const all = rec.events.flatMap((e) => (e.decisions || []).map((x) => x.action));
    ok(!all.some((x) => /giveup|cover-reprice|cover-restrike|cover-stall|raise|wing|fly|open-fallback/.test(x)), `${fam}: no give-up, cover ladder, stall, hedge or fallback (${[...new Set(all)].join(',')})`);
  }

  // ── 5) the backtest engine on real days, when the datasets are present ────────────────────────────────────────
  const DIR = path.join(__dirname, '../../../tests/backtest/backtest-data-5m-combined');
  const CSV = path.join(os.homedir(), 'Downloads', 'Dataset_NQ_1min_2022_2025.csv');
  if (fs.existsSync(DIR) && fs.existsSync(CSV)) {
    const { load } = require(path.join(__dirname, '..', '..', '..', 'scripts', 'ndx-research', 'agg-rows-data.js'));
    const { c1, days: ad } = load(), b = AG.build(c1), adBy = new Map(ad.map((x) => [x.d, x]));
    const days = E.load5mDays(DIR).slice(-10);
    const env = { intradayIV: true, hasPx: days.some((d) => d.bars.some((x) => x.px)), where: 'test', openFillModel: 'ladder', subBarFill: '1m' };
    const wrap = (v) => (A, p, ctx) => v.signalFn(A, p, { ...ctx, cfg: v.signalCfg || {} });
    let opens = 0, covers = 0, more = 0, used = 0;
    for (const d of days) {
      const rb = d.bars.find((x) => { const m = SR.etOf(x.dt).min; return m >= 570 && m < 960; }), x = adBy.get(SR.etOf(rb.dt).date);
      if (!x || !x.warm) continue; used++;
      const aggDay = { b, c: c1, s: x.s, e: x.e }, run = (n, extra) => { const v = by.get(n); return E.runDay5m(d.bars, wrap(v), { ...optsFor(v, env), ...extra }); };
      const r40 = run('v40-20-unc', { aggDay }), r41 = run('v41-20-unc', { aggDay }), r42 = run('v42-20-unc', { aggDay }), none = run('v40-20-unc', {});
      ok(r40.filled === 0 && Object.values(r40.coverBySrc).every((n) => n === 0), `v40 ${d.date}: opens only, no cover placed`);
      ok(none.opens === 0, `v40 ${d.date}: without the 1m table nothing opens`);
      const src = r41.coverBySrc;
      ok(Object.keys(src).every((k) => k === 'reversal' || src[k] === 0) && r41.filled <= r41.opens && r41.giveUps === 0 && !r41.stallFires, `v41 ${d.date}: covers come from the signal only (${JSON.stringify(src)})`);
      ok(r41.opens === r40.opens, `v41 ${d.date}: the same opens as v40 (${r41.opens} vs ${r40.opens})`);
      ok(r42.opens >= r41.opens, `v42 ${d.date}: at least v41's opens (${r42.opens} vs ${r41.opens})`);
      for (const p of r40.positions || []) if (p.side === 'bull' || p.side === 'bear') ok(p.limit <= (p.side === 'bear' ? 10 : 11) + 1e-9, `v40 ${d.date}: ${p.side} bought at ${p.limit}, inside the price rule`);
      opens += r40.opens; covers += r41.filled; if (r42.opens > r41.opens) more++;
    }
    ok(used >= 5 && opens > 0 && covers > 0 && more > 0, `on real days: v40 opens (${opens}), v41 covers (${covers}), v42 re-opens on ${more} of ${used} days`);
  } else console.log('  (datasets not present: engine-on-real-days section skipped)');

  console.log(`agg families: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
