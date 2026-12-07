'use strict';
// Day-type RULE ENSEMBLE, walk-forward (2026-12-06). The combination search of daytype-study.js, but run the way it
// would have been traded: for each year 2020..2026, mine the cells (single / pair / triple conditions) on ALL EARLIER
// years only, then score every day of that year by the cells it matches. Nothing about a year is used to pick its rules.
//
//   node scripts/ndx-research/daytype-rules.js [--signal ndx|nq] [--minLift 0.05] [--z 3]
//
// Mining screen (per fold, on the earlier years): n >= max(60, 5.7% of the fold's training days), hit rate >= --minLift
// from the training base rate, |z| >= --z.
// A day's SCORE for an outcome = the mean training lift of the mined cells it matches (no match = no score).
// --signal nq: the cells are mined on NDX; the day is matched on features computed from /NQ regular-session bars.
//
// Trade test (direction): one 20-wide debit spread centred on the checkpoint price, held to the close, real-chain side
// prices (bull 0.53 W / bear 0.47 W before noon; 0.515 / 0.485 from noon). Bull when score >= +theta, bear when
// score <= -theta. $ per one spread at today's index level (1 W = $2,000).
const fs = require('fs'), path = require('path');
const { loadNDX, loadNQ } = require('./load');
const F = require('./features');
const DT = require('./daytype-features');
const { pay } = require('./sim');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const SIGNAL = arg('signal', 'ndx'), MINLIFT = +arg('minLift', 0.05), ZMIN = +arg('z', 3);
const OUT = path.join(__dirname, '..', '..', 'data', 'analysis', 'ndx-research', `daytype-rules-${SIGNAL}.md`);
const BASE = '2020-01-01', YEARS = [2020, 2021, 2022, 2023, 2024, 2025, 2026];
const TARGETS = ['up', 'dnBig', 'upBig', 'trend', 'chop'];

function prep(sig, px, preset, tblFrom) {
  const rows = DT.buildRows(sig, px), cuts = DT.applyQuantiles(rows, (r) => r.d < BASE, preset);
  const dayBy = new Map(sig.map((d) => [d.d, d])), tbl = tblFrom || F.buildTables(rows.filter((r) => r.d < BASE).map((r) => r.f0), sig);
  for (const r of rows) for (const cp of DT.CPS) if (cp.m >= 690 && r.cp[cp.id]) { const g = F.rung(dayBy.get(r.d), r.f0, tbl, cp.m - 5); r.cp[cp.id].ft.rung = g ? `${r.f0.lean > 0 ? 'G' : 'R'}:${g}` : null; }
  return { rows, cuts, tbl };
}
const ndx = loadNDX(), A = prep(ndx, null), rows = A.rows;
const featRows = SIGNAL === 'nq' ? (() => { const m = new Map(prep(loadNQ(), ndx, A.cuts, A.tbl).rows.map((r) => [r.d, r])); return rows.map((r) => m.get(r.d) || null); })() : rows;

const N = rows.length, WORDS = Math.ceil(N / 32);
const mk = () => new Uint32Array(WORDS);
const bitsOf = (pred) => { const b = mk(); for (let i = 0; i < N; i++) if (pred(rows[i], i)) b[i >> 5] |= 1 << (i & 31); return b; };
const pc = (v) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24; };
const cnt2 = (a, b) => { let n = 0; for (let i = 0; i < WORDS; i++) n += pc(a[i] & b[i]); return n; };

// score accumulators: acc[cpId][t] = { sum: Float64Array(N), n: Int32Array(N) }
const acc = {}; for (const cp of DT.CPS) { acc[cp.id] = {}; for (const t of TARGETS) acc[cp.id][t] = { sum: new Float64Array(N), n: new Int32Array(N), best: new Float64Array(N) }; }
const mined = [];   // per fold x cp x target: counts

for (const Y of YEARS) {
  const TR = bitsOf((r) => r.year < Y), TE = bitsOf((r, i) => r.year === Y && featRows[i]);
  const nTR = cnt2(TR, TR), MINN = Math.max(60, Math.round(0.057 * nTR));
  for (const cp of DT.CPS) {
    // conditions: mining bits from the NDX rows; matching bits from the signal rows (NQ or NDX)
    const by = new Map();
    const add = (map, feat, label, i, which) => { if (label == null) return; const k = `${feat}=${label}`; let c = map.get(k); if (!c) map.set(k, c = { feat, key: k, bits: mk(), match: mk() }); c[which][i >> 5] |= 1 << (i & 31); };
    for (let i = 0; i < N; i++) {
      const r = rows[i]; if (r.cp[cp.id]) { for (const [f, v] of Object.entries(r.st)) add(by, f, v, i, 'bits'); for (const [f, v] of Object.entries(r.cp[cp.id].ft)) add(by, f, v, i, 'bits'); }
      const q = featRows[i]; if (q && q.cp[cp.id]) { for (const [f, v] of Object.entries(q.st)) add(by, f, v, i, 'match'); for (const [f, v] of Object.entries(q.cp[cp.id].ft)) add(by, f, v, i, 'match'); }
    }
    const conds = [...by.values()].filter((c) => cnt2(c.bits, TR) >= MINN), C = conds.length;
    const T = TARGETS.map((t) => { const b = bitsOf((r) => r.cp[cp.id] && r.cp[cp.id].tg[t]); const tr = mk(); for (let i = 0; i < WORDS; i++) tr[i] = b[i] & TR[i]; return { t, tr, base: cnt2(tr, tr) / nTR, sel: 0 }; });
    const evalCell = (bits, match) => {
      let n = 0; for (let i = 0; i < WORDS; i++) n += pc(bits[i] & TR[i]); if (n < MINN) return false;
      for (const x of T) {
        let h = 0; for (let i = 0; i < WORDS; i++) h += pc(bits[i] & x.tr[i]);
        const lift = h / n - x.base, z = lift / Math.sqrt(x.base * (1 - x.base) / n);
        if (Math.abs(lift) < MINLIFT || Math.abs(z) < ZMIN) continue;
        x.sel++; const a = acc[cp.id][x.t];
        for (let w = 0; w < WORDS; w++) { let v = match[w] & TE[w]; while (v) { const b = v & -v, i = (w << 5) + (31 - Math.clz32(b)); a.sum[i] += lift; a.n[i]++; if (Math.abs(lift) > Math.abs(a.best[i])) a.best[i] = lift; v ^= b; } }
      }
      return true;
    };
    const and = (a, b) => { const o = mk(); for (let i = 0; i < WORDS; i++) o[i] = a[i] & b[i]; return o; };
    for (let i = 0; i < C; i++) evalCell(conds[i].bits, conds[i].match);
    for (let i = 0; i < C; i++) for (let j = i + 1; j < C; j++) {
      if (conds[i].feat === conds[j].feat) continue;
      const b2 = and(conds[i].bits, conds[j].bits), m2 = and(conds[i].match, conds[j].match);
      if (!evalCell(b2, m2)) continue;
      for (let k = j + 1; k < C; k++) { if (conds[k].feat === conds[i].feat || conds[k].feat === conds[j].feat) continue; evalCell(and(b2, conds[k].bits), and(m2, conds[k].match)); }
    }
    for (const x of T) mined.push({ Y, cp: cp.id, t: x.t, sel: x.sel, base: x.base });
  }
  process.stderr.write(`fold ${Y}: mined on ${nTR} days (min n ${MINN})\n`);
}

// ---------- report ----------
const pct = (x) => (x == null || Number.isNaN(x) ? '—' : (100 * x).toFixed(1));
const money = (x) => (x < 0 ? '-$' : '$') + Math.abs(Math.round(x)).toLocaleString('en-US');
const inScope = (i) => rows[i].year >= 2020 && featRows[i];
const L = [];
L.push(`# Day-type rule ensemble, walk-forward — ${SIGNAL.toUpperCase()} signals, NDX outcomes`, '', `Generated ${new Date().toISOString().slice(0, 10)}. Each year 2020-2026 is scored by cells mined on all earlier years (n >= max(60, 5.7% of training days), lift >= ${(100 * MINLIFT).toFixed(0)} points, |z| >= ${ZMIN}). Score = mean training lift of the matched cells.`, '');
L.push('## 1. How many cells each fold mined (sum over checkpoints)', '', `| outcome | ${YEARS.join(' | ')} |`, `|---|${YEARS.map(() => '---').join('|')}|`);
for (const t of TARGETS) L.push(`| ${t} | ${YEARS.map((Y) => mined.filter((m) => m.Y === Y && m.t === t).reduce((a, m) => a + m.sel, 0)).join(' | ')} |`);
L.push('');

const EDGES = [-0.15, -0.10, -0.05, 0.05, 0.10, 0.15];
const lab = ['<= -15', '-15..-10', '-10..-5', '-5..+5', '+5..+10', '+10..+15', '>= +15'];
for (const t of TARGETS) {
  L.push(`## 2. ${t}: realized hit rate by score (rows matched by mined cells), walk-forward 2020-2026`, '', `Score = mean training lift (points) of matched cells. "no rule" = days no mined cell matched. Cells: hit % (days).`, '');
  L.push(`| checkpoint | all days | no rule | ${lab.join(' | ')} |`, `|---|---|---|${lab.map(() => '---').join('|')}|`);
  for (const cp of DT.CPS) {
    const a = acc[cp.id][t], b = lab.map(() => [0, 0]), none = [0, 0], all = [0, 0];
    for (let i = 0; i < N; i++) { if (!inScope(i) || !rows[i].cp[cp.id]) continue; const y = rows[i].cp[cp.id].tg[t] ? 1 : 0; all[0]++; all[1] += y; if (!a.n[i]) { none[0]++; none[1] += y; continue; } const s = a.sum[i] / a.n[i]; let k = 0; while (k < EDGES.length && s >= EDGES[k]) k++; b[k][0]++; b[k][1] += y; }
    const f = ([n, h]) => (n >= 15 ? `${pct(h / n)} (${n})` : `— (${n})`);
    L.push(`| ${cp.id} | ${f(all)} | ${f(none)} | ${b.map(f).join(' | ')} |`);
  }
  L.push('');
}

const WF = 20 / 26000, DOLLARS = 2000;
function trade(cpId, theta, mode, minCells = 1) {
  const cp = DT.CPS.find((c) => c.id === cpId), fBull = cp.m < 720 ? 0.53 : 0.515, a = acc[cpId].up, out = [];
  for (let i = 0; i < N; i++) { if (!inScope(i) || !rows[i].cp[cpId]) continue; const r = rows[i];
    let dir = 0; if (mode === 'bull') dir = 1; else if (a.n[i] >= minCells) { const s = a.sum[i] / a.n[i]; if (s >= theta && mode !== 'bear-only') dir = 1; else if (s <= -theta && mode !== 'bull-only') dir = -1; }
    if (mode === 'bull-unless-bear') { dir = 1; if (a.n[i] >= minCells && a.sum[i] / a.n[i] <= -theta) dir = -1; }
    if (mode === 'bull-skip-bear') { dir = 1; if (a.n[i] >= minCells && a.sum[i] / a.n[i] <= -theta) dir = 0; }
    if (!dir) { out.push({ r, pnl: 0, traded: false }); continue; }
    const P = r.cp[cpId].P, W = P * WF, v = (pay(dir, P, W, r.settle) - (dir > 0 ? fBull : 1 - fBull) * W) / W;
    out.push({ r, pnl: v * DOLLARS, traded: true, dir, win: v > 0 }); }
  return out;
}
const stats = (o) => { const t = o.filter((x) => x.traded), tot = o.reduce((a, x) => a + x.pnl, 0); let eq = 0, pk = 0, dd = 0; for (const x of o) { eq += x.pnl; pk = Math.max(pk, eq); dd = Math.min(dd, eq - pk); }
  return { days: o.length, trades: t.length, bulls: t.filter((x) => x.dir > 0).length, win: t.length ? t.filter((x) => x.win).length / t.length : NaN, perTrade: t.length ? tot / t.length : 0, perDay: o.length ? tot / o.length : 0, total: tot, dd }; };
const RULES = [['always bull', 0, 'bull'], ['rules, score >= 5', 0.05, 'model'], ['rules, score >= 10', 0.10, 'model'], ['rules, score >= 15', 0.15, 'model'], ['bull side only, >= 10', 0.10, 'bull-only'], ['bear side only, >= 10', 0.10, 'bear-only'], ['bear side only, >= 15', 0.15, 'bear-only'], ['always bull, flip to bear on a bear score >= 10', 0.10, 'bull-unless-bear'], ['always bull, stand aside on a bear score >= 10', 0.10, 'bull-skip-bear']];
L.push('## 3. Trade test — direction, walk-forward 2020-2026', '', 'One 20-wide centred debit spread per checkpoint per day, held to the close. $/day is over ALL days in scope.', '');
L.push('| checkpoint | rule | trades | % bull | win % | $ / trade | $ / day | total | max drawdown |', '|---|---|---|---|---|---|---|---|---|');
for (const cp of DT.CPS) for (const [name, th, mode] of RULES) { const s = stats(trade(cp.id, th, mode)); L.push(`| ${cp.id} | ${name} | ${s.trades} | ${pct(s.bulls / Math.max(1, s.trades))} | ${pct(s.win)} | ${money(s.perTrade)} | ${money(s.perDay)} | ${money(s.total)} | ${money(s.dd)} |`); }
L.push('');
L.push('### 3.1 By year — bear side only, score >= 10 ($ total / trades / win %)', '', `| checkpoint | ${YEARS.join(' | ')} |`, `|---|${YEARS.map(() => '---').join('|')}|`);
for (const cp of DT.CPS) { const o = trade(cp.id, 0.10, 'bear-only'); L.push(`| ${cp.id} | ${YEARS.map((Y) => { const s = stats(o.filter((x) => x.r.year === Y)); return s.days ? `${money(s.total)} / ${s.trades} / ${pct(s.win)}` : '—'; }).join(' | ')} |`); }
L.push('', '### 3.2 By year — bull side only, score >= 10 ($ total / trades / win %), always-bull $ total in brackets', '', `| checkpoint | ${YEARS.join(' | ')} |`, `|---|${YEARS.map(() => '---').join('|')}|`);
for (const cp of DT.CPS) { const o = trade(cp.id, 0.10, 'bull-only'), b = trade(cp.id, 0, 'bull'); L.push(`| ${cp.id} | ${YEARS.map((Y) => { const s = stats(o.filter((x) => x.r.year === Y)), sb = stats(b.filter((x) => x.r.year === Y)); return s.days ? `${money(s.total)} / ${s.trades} / ${pct(s.win)} (${money(sb.total)})` : '—'; }).join(' | ')} |`); }
L.push('');
for (const set of [['10:31', '11:00', '11:30', '12:00', '13:00'], ['09:46', '10:01', '10:31', '11:30'], DT.CPS.map((c) => c.id)]) {
  L.push(`### Combined book: ${set.join(', ')}`, '', `| rule | trades | win % | $ / trade | $ / day | total | max drawdown | ${YEARS.join(' | ')} |`, `|---|---|---|---|---|---|---|${YEARS.map(() => '---').join('|')}|`);
  for (const [name, th, mode] of RULES) {
    const byD = new Map(); let tr = 0, wn = 0;
    for (const id of set) for (const x of trade(id, th, mode)) { byD.set(x.r.d, (byD.get(x.r.d) || 0) + x.pnl); if (x.traded) { tr++; if (x.win) wn++; } }
    const ds = [...byD.keys()].sort(); let eq = 0, pk = 0, dd = 0; const yr = {}; for (const d of ds) { eq += byD.get(d); pk = Math.max(pk, eq); dd = Math.min(dd, eq - pk); yr[d.slice(0, 4)] = (yr[d.slice(0, 4)] || 0) + byD.get(d); }
    L.push(`| ${name} | ${tr} | ${pct(wn / Math.max(1, tr))} | ${money(eq / Math.max(1, tr))} | ${money(eq / ds.length)} | ${money(eq)} | ${money(dd)} | ${YEARS.map((Y) => (yr[Y] == null ? '—' : money(yr[Y]))).join(' | ')} |`);
  }
  L.push('');
}
fs.writeFileSync(OUT, L.join('\n'));
// scores for downstream use (structure tests)
fs.writeFileSync(OUT.replace(/\.md$/, '-scores.json'), JSON.stringify(Object.fromEntries(DT.CPS.map((cp) => [cp.id, Object.fromEntries(TARGETS.map((t) => [t, Object.fromEntries(rows.map((r, i) => [r.d, acc[cp.id][t].n[i] ? +(acc[cp.id][t].sum[i] / acc[cp.id][t].n[i]).toFixed(4) : null]).filter(([d, v]) => v != null && d >= BASE))]))]))));
console.log(`wrote ${OUT}`);
