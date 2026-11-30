'use strict';
// Per-day features in the handoff's definitions (HANDOFF.md §2) + the checkpoint "conditions" each read keys on.
// Prices at a checkpoint are the close of the bar that completes it (9:45 read = the 9:40 bar's close, etc.).
const barAt = (day, m) => day.bars.find((b) => b.m === m);

const zone = (pb) => (pb < 0 ? 'z<0' : pb < 0.25 ? 'z0-.25' : pb < 0.5 ? 'z.25-.5' : pb < 0.75 ? 'z.5-.75' : pb <= 1 ? 'z.75-1' : 'z>1');
const pctB = (x, bb) => (x - bb.lo) / (bb.hi - bb.lo);

// Ladder rung at a time (handoff §3.4; classification order: below open -> lost near edge -> past far -> at target
// -> WEAK (noon+, target never tagged) -> HOLDING). lean +1 green / -1 red; edges from the hour cell's p25/p75.
function rung(day, f, tbl, uptoM) {
  const h = tbl.hour[f.hcell]; if (!h) return null;
  const s = f.lean, o = day.open, px = (p) => o * (1 + p / 100);
  const target = px(h.p50), far = px(s > 0 ? h.p75 : h.p25), near = px(s > 0 ? h.p25 : h.p75);
  const after = day.bars.filter((b) => b.m >= 630 && b.m <= uptoM);
  if (!after.length) return null;
  const P = after[after.length - 1].c, tagged = after.some((b) => s * (b.c - target) >= 0);
  if (s * (P - o) < 0) return 'REVERSAL';
  if (s * (P - near) < 0) return 'REV_WATCH';
  if (s * (P - far) >= 0) return 'STRONG';
  if (s * (P - target) >= 0) return 'TREND';
  if (uptoM >= 715 && !tagged) return 'WEAK';
  return 'HOLDING';
}

function dayFeatures(day) {
  if (!day.bb || !day.full) return null;
  const b9 = barAt(day, 580), b10 = barAt(day, 595), bh = barAt(day, 625), b1130 = barAt(day, 685), b12 = barAt(day, 715);
  if (!b9 || !b10 || !bh || !b1130 || !b12) return null;
  const o = day.open, c1 = b9.c, c2 = b10.c, hour = bh.c;
  const g1 = c1 > o, g2 = c2 > c1, gh = hour > o;
  const side = (x) => (x < day.bb.mid ? 'below' : 'above');
  const seq = g1 && g2 ? 'G>G' : g1 ? (c2 > o ? 'G>R held' : 'G>R broke') : !g2 ? 'R>R' : (c2 > o ? 'R>G reclaimed' : 'R>G failed');
  return {
    d: day.d, o, c1, c2, hour, p1130: b1130.c, p1200: b12.c, close: day.settle,
    mv: (day.settle / o - 1) * 100,
    zp: day.prevClose != null ? zone(pctB(day.prevClose, day.bb)) : null,
    cell: `${g1 ? 'green' : 'red'}_${side(c1)}`, seq, hcell: `${gh ? 'green' : 'red'}_${side(hour)}`, lean: gh ? 1 : -1,
  };
}

const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); if (!s.length) return NaN; const i = p * (s.length - 1), lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
function dist(mvs) { return { n: mvs.length, green: mvs.filter((x) => x > 0).length / mvs.length, p10: q(mvs, 0.1), p25: q(mvs, 0.25), p50: q(mvs, 0.5), p75: q(mvs, 0.75), p90: q(mvs, 0.9) }; }
function groupDist(fs, key) {
  const g = new Map();
  for (const f of fs) { const k = key(f); if (k == null) continue; if (!g.has(k)) g.set(k, []); g.get(k).push(f.mv); }
  const out = {}; for (const [k, v] of g) out[k] = dist(v); return out;
}

// Tables a strategy may use, built from TRAINING days only. Close distributions are % from the open.
function buildTables(fs, days) {
  const tbl = { open: groupDist(fs, (f) => f.zp), cell: groupDist(fs, (f) => f.cell), seq: groupDist(fs, (f) => f.seq), hour: groupDist(fs, (f) => f.hcell), all: dist(fs.map((f) => f.mv)) };
  const byD = new Map(days.map((d) => [d.d, d]));
  for (const f of fs) { const d = byD.get(f.d); f.r1130 = rung(d, f, tbl, 685); f.r1200 = rung(d, f, tbl, 715); }
  tbl.r1130 = groupDist(fs, (f) => f.r1130 && `${f.lean > 0 ? 'G' : 'R'}:${f.r1130}`);
  tbl.r1200 = groupDist(fs, (f) => f.r1200 && `${f.lean > 0 ? 'G' : 'R'}:${f.r1200}`);
  return tbl;
}

// The checkpoints of the user's design: price you could trade at, and the table row that gives the median target.
const CHECKPOINTS = [
  { id: '09:31 open', m: 570, price: (f) => f.o, row: (t, f) => t.open[f.zp] },
  { id: '09:46 c1', m: 585, price: (f) => f.c1, row: (t, f) => t.cell[f.cell] },
  { id: '10:01 c2', m: 600, price: (f) => f.c2, row: (t, f) => t.seq[f.seq] },
  { id: '10:31 hour', m: 630, price: (f) => f.hour, row: (t, f) => t.hour[f.hcell] },
  { id: '11:30 ladder', m: 690, price: (f) => f.p1130, row: (t, f) => f.r1130 && t.r1130[`${f.lean > 0 ? 'G' : 'R'}:${f.r1130}`] },
  { id: '12:00 ladder', m: 720, price: (f) => f.p1200, row: (t, f) => f.r1200 && t.r1200[`${f.lean > 0 ? 'G' : 'R'}:${f.r1200}`] },
];

module.exports = { dayFeatures, buildTables, rung, CHECKPOINTS, dist, groupDist, q, barAt };
