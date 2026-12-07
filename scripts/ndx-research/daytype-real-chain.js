#!/usr/bin/env node
'use strict';
// Day-type predictions vs REAL option prices (2026-12-06). The historical study measures "trend" and "chop" against
// a VXN-based sigma, which is only a proxy for what 0DTE options actually charged. On the days we have real chain
// snapshots (prod archive, 08-2026 on) this asks the question directly:
//   - does the walk-forward score (daytype-rules.js, the 2026 fold = cells mined on 2017-2025) sort days by the
//     realized move measured in the CHAIN's own sigma?
//   - do structures bought at real mids earn more on the days the score points to?
// Structures (W = 20, real mids, settled at the official close):
//   wings   bull call spread centred +0.5 chain-sigma above spot  +  bear put spread centred 0.5 sigma below
//   fly     call butterfly centred on the strike nearest spot, wings 20 and 40
//   bear05  the bear put spread 0.5 sigma below spot on its own;  bull05 the bull call spread 0.5 sigma above
// Run AFTER daytype-rules.js (reads its -scores.json).
const fs = require('fs'), path = require('path');
const { loadNDX } = require('./load');
const ROOT = path.join(__dirname, '..', '..'), AN = path.join(ROOT, 'data/analysis/ndx-research');
const cal = JSON.parse(fs.readFileSync(path.join(AN, 'fill-calibration.json'), 'utf8'));
const scores = JSON.parse(fs.readFileSync(path.join(AN, 'daytype-rules-ndx-scores.json'), 'utf8'));
const by = new Map(loadNDX().map((d) => [d.d, d]));
const CPS = [['10:01', 600], ['10:31', 630], ['11:30', 690], ['12:00', 720], ['13:00', 780], ['14:00', 840]];
const etMin = (iso) => { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso)); const o = {}; for (const x of p) o[x.type] = +x.value; return (o.hour % 24) * 60 + o.minute; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const obs = [];
for (const f of cal.filesUsed) {
  const d = by.get(f.date); if (!d || !d.full) continue;   // d.full (78 bars) already drops half days
  const rows = cal.rows.filter((r) => r.date === f.date);
  const run = JSON.parse(fs.readFileSync(path.join(ROOT, 'candle-spread-archive', path.basename(f.file)), 'utf8'));
  const evs = (run.events || []).filter((e) => e.chainSnapshot);
  for (const [id, m] of CPS) {
    const row = rows.filter((r) => Math.abs(r.etMin - m) <= 3).sort((a, b) => Math.abs(a.etMin - m) - Math.abs(b.etMin - m))[0]; if (!row) continue;
    const ev = evs.find((e) => etMin(e.time) === Math.round(row.etMin)); if (!ev) continue;
    const S = row.spot, sg = row.sigmaPts, z = (d.settle - S) / sg;
    const st = new Map(ev.chainSnapshot.strikes.filter((s) => s.call && s.put && s.call.mid > 0 && s.put.mid > 0).map((s) => [s.strike, s]));
    const vert = (dir, want) => { let K = null; for (const k of st.keys()) { if (!st.has(k + 20)) continue; if (K == null || Math.abs(k + 10 - want) < Math.abs(K + 10 - want)) K = k; } if (K == null || Math.abs(K + 10 - want) > 10) return null;
      const lo = st.get(K), hi = st.get(K + 20), mid = dir > 0 ? lo.call.mid - hi.call.mid : hi.put.mid - lo.put.mid; if (!(mid > 0)) return null;
      return ((dir > 0 ? clamp(d.settle - K, 0, 20) : clamp(K + 20 - d.settle, 0, 20)) - mid) * 100; };
    const fly = (W) => { let K = null; for (const k of st.keys()) if (K == null || Math.abs(k - S) < Math.abs(K - S)) K = k; const lo = st.get(K - W), hi = st.get(K + W), c = st.get(K); if (!lo || !hi) return null; const mid = lo.call.mid - 2 * c.call.mid + hi.call.mid; if (!(mid > 0)) return null; return (Math.max(0, W - Math.abs(d.settle - K)) - mid) * 100; };
    const bull05 = vert(1, S + 0.5 * sg), bear05 = vert(-1, S - 0.5 * sg);
    const sc = (t) => { const v = scores[id] && scores[id][t] && scores[id][t][f.date]; return v == null ? null : v; };
    obs.push({ date: f.date, id, z, trend: sc('trend'), chop: sc('chop'), dnBig: sc('dnBig'), up: sc('up'), bull05, bear05, wings: bull05 != null && bear05 != null ? bull05 + bear05 : null, fly20: fly(20), fly40: fly(40), bull0: vert(1, S), bear0: vert(-1, S) });
  }
}
const L = [];
const pct = (x) => (Number.isNaN(x) ? '—' : (100 * x).toFixed(0) + '%');
const money = (x) => (x == null || Number.isNaN(x) ? '—' : (x < 0 ? '-$' : '$') + Math.abs(Math.round(x)).toLocaleString('en-US'));
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
L.push('# Day-type predictions vs real option prices', '', `Generated ${new Date().toISOString().slice(0, 10)}. ${new Set(obs.map((o) => o.date)).size} days with real chain snapshots (${obs[0].date} .. ${obs[obs.length - 1].date}), ${obs.length} day-checkpoints (${CPS.map((c) => c[0]).join(', ')}). z = (official close - spot) / the chain's own implied sigma to the close. Scores are the walk-forward 2026 fold (cells mined on 2017-2025). A day contributes up to ${CPS.length} checkpoints, so the effective sample is closer to the day count.`, '');
function table(title, key, groups, note) {
  L.push(`## ${title}`, '', note, '', '| group | checkpoints | days | settled 1+ sigma away | settled within 0.4 sigma | RMS z | wings $ / trade | 20-wide fly $ / trade | 40-wide fly $ / trade | bear 0.5 sigma OTM $ | bull 0.5 sigma OTM $ | centred bull $ | centred bear $ |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const [name, f] of groups) { const o = obs.filter((x) => x[key] != null || key === 'all').filter(f); if (!o.length) { L.push(`| ${name} | 0 | | | | | | | | | | | |`); continue; }
    const m = (k) => money(mean(o.map((x) => x[k]).filter((v) => v != null)));
    L.push(`| ${name} | ${o.length} | ${new Set(o.map((x) => x.date)).size} | ${pct(mean(o.map((x) => +(Math.abs(x.z) >= 1))))} | ${pct(mean(o.map((x) => +(Math.abs(x.z) <= 0.4))))} | ${Math.sqrt(mean(o.map((x) => x.z * x.z))).toFixed(2)} | ${m('wings')} | ${m('fly20')} | ${m('fly40')} | ${m('bear05')} | ${m('bull05')} | ${m('bull0')} | ${m('bear0')} |`); }
  L.push('');
}
table('All day-checkpoints', 'all', [['all', () => true]], 'The baseline: a normal distribution would settle 1+ sigma away 32% of the time and within 0.4 sigma 31%.');
table('By TREND score (historical: high score = more 1+ sigma moves)', 'trend', [['score <= -10 (quiet predicted)', (x) => x.trend <= -0.10], ['-10 .. +5', (x) => x.trend > -0.10 && x.trend < 0.05], ['+5 .. +15', (x) => x.trend >= 0.05 && x.trend < 0.15], ['>= +15 (trend predicted)', (x) => x.trend >= 0.15]], 'If the options market already charges for what the score sees, the rows look alike. If the top row settles nearer and the bottom row further (in the chain\'s OWN sigma), the score carries information the prices do not.');
table('By CHOP score', 'chop', [['score <= -5 (not chop)', (x) => x.chop <= -0.05], ['-5 .. +5', (x) => x.chop > -0.05 && x.chop < 0.05], ['>= +5 (chop predicted)', (x) => x.chop >= 0.05]], 'Flies should earn on the bottom row if the score is real.');
table('By BIG-DOWN score', 'dnBig', [['score < 0', (x) => x.dnBig < 0], ['0 .. +10', (x) => x.dnBig >= 0 && x.dnBig < 0.10], ['>= +10 (big down predicted)', (x) => x.dnBig >= 0.10]], 'The bear 0.5-sigma OTM spread should earn on the bottom row if the score is real.');
table('By DIRECTION score', 'up', [['bear score <= -10', (x) => x.up <= -0.10], ['-10 .. +10', (x) => x.up > -0.10 && x.up < 0.10], ['bull score >= +10', (x) => x.up >= 0.10]], 'Centred bull / bear at real mids.');
// per checkpoint for the trend split
L.push('## Trend score, per checkpoint (score >= +10 vs below)', '', '| checkpoint | group | n | 1+ sigma | within 0.4 | RMS z | wings $ | 40-wide fly $ |', '|---|---|---|---|---|---|---|---|');
for (const [id] of CPS) for (const [name, f] of [['>= +10', (x) => x.trend >= 0.10], ['< +10', (x) => x.trend < 0.10]]) { const o = obs.filter((x) => x.id === id && x.trend != null).filter(f); if (!o.length) continue;
  L.push(`| ${id} | ${name} | ${o.length} | ${pct(mean(o.map((x) => +(Math.abs(x.z) >= 1))))} | ${pct(mean(o.map((x) => +(Math.abs(x.z) <= 0.4))))} | ${Math.sqrt(mean(o.map((x) => x.z * x.z))).toFixed(2)} | ${money(mean(o.map((x) => x.wings).filter((v) => v != null)))} | ${money(mean(o.map((x) => x.fly40).filter((v) => v != null)))} |`); }
L.push('');
fs.writeFileSync(path.join(AN, 'daytype-real-chain.md'), L.join('\n'));
console.log(L.join('\n'));
