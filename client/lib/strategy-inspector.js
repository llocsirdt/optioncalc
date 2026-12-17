/**
 * Strategy Inspector — presentation only (inspect.html). Turns the server's /api/v1/candle-spread/inspect response
 * into HTML: the table of 5-minute closes, the order list, and the detail panel for one close (what the engine did
 * there, the order's whole life, the signal trace, the indicator values). Nothing is computed here: every number is
 * the server's (server/src/candle-spread/backtest/inspect-day.js).
 *
 * Pure string builders, so the unit test can run them in node (server/tests/unit/strategy-inspector-view.test.js).
 */
(function (root) {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = (n) => (n == null || !isFinite(n) ? '—' : (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US'));
  const signed = (n) => (n == null || !isFinite(n) ? '—' : (n > 0 ? '+' : n < 0 ? '-' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US'));
  const px = (n, d) => (n == null || !isFinite(n) ? '—' : (+n).toFixed(d == null ? 2 : d));
  const cls = (n) => (n > 0 ? 'pos' : n < 0 ? 'neg' : 'flat');
  const hhmm = (et) => String(et || '').replace(/^\d{2}\/\d{2}\s+/, '');
  const sideChip = (side) => `<span class="si-side ${esc(side || 'neutral')}">${esc(side === 'neutral' || !side ? 'hedge' : side)}</span>`;

  // one glyph per marker kind, the same shapes the chart draws
  const GLYPH = { 'open-placed': '△', 'open-fill': '▲', 'open-end': '✕', 'cover-placed': '◇', 'cover-fill': '◆', hedge: '■', refused: '⊖' };
  const KIND_TEXT = { 'open-placed': 'open placed', 'open-fill': 'open filled', 'open-end': 'open ended unfilled', 'cover-placed': 'cover placed', 'cover-fill': 'cover filled', hedge: 'hedge bought', refused: 'open refused' };

  function summaryHtml(d) {
    const s = d.summary || {};
    const chip = (label, value, c) => `<span class="si-chip"><span class="k">${esc(label)}</span><b class="${c || ''}">${value}</b></span>`;
    return [
      chip('Result at settle', signed(s.result), cls(s.result)),
      chip('Locked floor', signed(s.floor), cls(s.floor)),
      chip('Settle', px(s.settle)),
      chip('Signals', esc(s.signalsFired)),
      chip('Opens placed', esc(s.opensPlaced)),
      chip('Filled', esc(s.opensFilled)),
      chip('Covered', esc(s.covered)),
      chip('Left uncovered', esc(s.uncovered)),
      chip('Refused', esc(s.refused)),
      chip('Cancelled / re-struck / expired', `${esc(s.cancelled)} / ${esc(s.restruck)} / ${esc(s.expired)}`),
    ].join('');
  }

  function sourceHtml(d) {
    const src = d.source || {};
    const ctx = (d.contexts || []).map((c) => `<span class="${c.present ? 'ok' : 'bad'}">${c.present ? '✓' : '✗'} ${esc(c.name)}${c.detail ? ` (${esc(c.detail)})` : ''}</span>`).join(' · ');
    return `Signals <b>${esc(src.signals)}</b> · options priced on <b>${esc(src.priced)}</b> · data <b>${esc(src.dataset)}</b>`
      + ` · fills judged on ${esc((src.fills || {}).within)}`
      + (ctx ? `<br>${ctx}` : '')
      + (d.simulateOnly ? ' · <b>simulate-only strategy</b>' : '');
  }

  function warningsHtml(d) {
    return (d.warnings || []).map((w) => `<div class="si-warn">${esc(w)}</div>`).join('');
  }

  // ── the table of 5-minute closes ─────────────────────────────────────────────────────────────────────────────
  function barsTableHtml(d, selEpoch) {
    const byId = new Map((d.markers || []).map((m) => [m.id, m]));
    const rows = (d.bars || []).map((b) => {
      const sig = b.openSide || b.coverSide
        ? `${b.openSide ? `<span class="si-side ${esc(b.openSide)}">open ${esc(b.openSide)}</span>` : ''}${b.coverSide ? ` <span class="si-side cover">cover ${esc(b.coverSide)}</span>` : ''} <span class="why">${esc(b.reason || '')}</span>`
        : `<span class="quiet">${esc(b.reason || 'no signal')}</span>`;
      const did = b.markers.map((id) => byId.get(id)).filter(Boolean)
        .map((m) => `<span class="si-act ${esc(m.kind)} ${esc(m.side)}" title="${esc(m.text)}">${GLYPH[m.kind] || '•'} ${esc(m.text)}</span>`).join('');
      return `<tr data-epoch="${b.epoch}" class="${b.epoch === selEpoch ? 'cur' : ''}${b.markers.length ? ' acted' : ''}${b.openSide || b.coverSide ? ' fired' : ''}">`
        + `<td class="t">${esc(hhmm(b.et))}${b.fifteen ? '<span class="q" title="a 15-minute candle closed here">15</span>' : ''}</td>`
        + `<td class="num">${px(b.underlying)}</td><td class="num nq">${px(b.signalClose)}</td><td class="sig">${sig}</td><td class="did">${did}</td></tr>`;
    }).join('');
    return `<table class="si-bars"><thead><tr><th>5m close</th><th class="num">${esc((d.source || {}).priced || 'price')}</th><th class="num">/NQ</th><th>Signal</th><th>What the engine did</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  // ── the order list ───────────────────────────────────────────────────────────────────────────────────────────
  const statusText = (o) => o.kind !== 'open' ? esc(o.reason || o.kind)
    : o.status === 'filled' ? `filled ${px(o.fill.price)}` : `<span class="quiet">${esc(o.status)}</span>`;
  function coverText(o) {
    if (o.kind !== 'open' || o.status !== 'filled') return '';
    const c = o.covers.filter((x) => x.fill).pop();
    if (c) return `covered ${px(c.fill.price)} at ${esc(hhmm(c.fill.et))}`;
    const r = o.result && o.result.coverStillResting;
    return r ? `<span class="quiet">cover resting ${px(r.price)}, never filled</span>` : '<span class="quiet">never covered</span>';
  }
  function ordersTableHtml(d, selOrder) {
    const rows = (d.orders || []).map((o) => {
      const t = o.placed || o.fill || {};
      return `<tr data-order="${esc(o.id)}" data-epoch="${t.epoch != null ? t.epoch : ''}" class="${o.id === selOrder ? 'cur' : ''}">`
        + `<td class="t">${esc(hhmm(t.et))}</td><td>${sideChip(o.side)}</td><td class="legs">${esc(o.legsText)}</td>`
        + `<td class="num">${o.placed ? px(o.placed.price) : '—'}</td><td>${statusText(o)}</td><td>${coverText(o)}</td>`
        + `<td class="num ${o.result ? cls(o.result.atSettle) : ''}">${o.result ? signed(o.result.atSettle) : '—'}</td>`
        + `<td class="why">${esc(o.reason || '')}</td></tr>`;
    }).join('');
    return `<table class="si-orders"><thead><tr><th>Placed</th><th>Side</th><th>Strikes</th><th class="num">At</th><th>Open</th><th>Cover</th><th class="num">At settle</th><th>Why</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  // ── one order's life ─────────────────────────────────────────────────────────────────────────────────────────
  // priced: the series the strikes live on ('NDX', or '/NQ' on a date with no NDX series). An order's anchor is on it.
  function orderCardHtml(o, hereEpoch, priced) {
    const step = (t, text, kind) => `<li data-epoch="${t.epoch}" class="${t.epoch === hereEpoch ? 'here' : ''}"><span class="t">${esc(hhmm(t.et))}</span><span class="g ${esc(kind)} ${esc(o.side)}">${GLYPH[kind] || '•'}</span><span>${text}${t.underlying != null ? ` <span class="quiet">· price ${px(t.underlying)}</span>` : ''}</span></li>`;
    const steps = [];
    if (o.placed) steps.push(step(o.placed, `placed at <b>${px(o.placed.price)}</b>${o.placed.fracOfWidth != null ? ` (${px(o.placed.fracOfWidth)} of the ${esc(o.width)}-wide)` : ''}${o.restingAtCeiling ? ' — dearer than the price rule, resting at the ceiling' : ''}${o.reopen ? ' — a reopen after a quick cover' : ''}`, 'open-placed'));
    if (o.fill) steps.push(step(o.fill, o.kind === 'open'
      ? `filled at <b>${px(o.fill.price)}</b>${o.walkedFrom != null ? ` (walked up from ${px(o.walkedFrom)}${o.ceiling != null ? `; ceiling ${px(o.ceiling)}` : ''})` : ''}`
      : `bought at <b>${px(o.fill.price)}</b>`, o.kind === 'open' ? 'open-fill' : 'hedge'));
    if (o.end) steps.push(step(o.end, `<b>${esc(o.status)}</b> unfilled${o.end.price != null ? ` at ${px(o.end.price)}` : ''}${o.end.why ? ` — ${esc(o.end.why)}` : ''}`, 'open-end'));
    for (const c of o.covers || []) {
      if (c.rest) steps.push(step(c.rest, `cover placed <span class="legs">${esc(c.legsText)}</span> at <b>${px(c.rest.price)}</b>${c.source ? ` <span class="quiet">(${esc(c.source)})</span>` : ''}`, 'cover-placed'));
      if (c.fill) steps.push(step(c.fill, `cover filled <span class="legs">${esc(c.filledLegsText || c.legsText)}</span> at <b>${px(c.fill.price)}</b> → locks <b class="${cls(c.fill.lockedFloor)}">${signed(c.fill.lockedFloor)}</b> whatever the close${c.fill.giveUp ? ' <span class="quiet">(give-up: taken at a loss to stop the risk)</span>' : ''}`, 'cover-fill'));
    }
    const r = o.result;
    const result = r ? `<div class="si-result">At the settle: <b class="${cls(r.atSettle)}">${signed(r.atSettle)}</b>`
      + (r.covered ? ` <span class="quiet">(the open alone would have been ${signed(r.openAlone)})</span>` : ' <span class="quiet">(held uncovered to the settle)</span>')
      + (r.coverStillResting ? `<br><span class="quiet">A cover was still resting at ${px(r.coverStillResting.price)} (${esc(r.coverStillResting.legsText)}) and never filled.</span>` : '') + '</div>'
      : (o.kind === 'open' && o.status !== 'filled' ? '<div class="si-result quiet">Never filled: no position, no result.</div>' : '');
    return `<div class="si-order" data-order="${esc(o.id)}">`
      + `<div class="hd">${sideChip(o.side)} <span class="legs">${esc(o.legsText)}</span>${o.width ? ` <span class="quiet">${esc(o.width)} wide</span>` : ''}</div>`
      + (o.reason ? `<div class="why">Why: <b>${esc(o.reason)}</b>${o.anchor != null ? ` <span class="quiet">· strikes centred on ${px(o.anchor)} (${esc(priced || 'price')}), not on the price at this close</span>` : ''}</div>` : '')
      + `<ol class="si-life">${steps.join('')}</ol>${result}</div>`;
  }

  // ── the signal trace (signal-trace.js): inputs, then every trigger with its conditions ──────────────────────
  function inputsHtml(inputs) {
    const scalars = [], groups = [];
    for (const [k, v] of Object.entries(inputs || {})) {
      if (v != null && typeof v === 'object' && !Array.isArray(v)) groups.push([k, v]);
      else if (k !== 'note') scalars.push([k, v]);
    }
    const val = (v) => (typeof v === 'boolean' ? (v ? 'yes' : 'no') : v == null ? '—' : esc(Array.isArray(v) ? v.join(', ') : v));
    return (scalars.length ? `<div class="si-kv">${scalars.map(([k, v]) => `<span><span class="k">${esc(k)}</span> <b>${val(v)}</b></span>`).join('')}</div>` : '')
      + groups.map(([k, g]) => `<div class="si-kv grp"><span class="gk">${esc(k)}</span>${Object.entries(g).map(([kk, vv]) => `<span><span class="k">${esc(kk)}</span> <b>${val(vv)}</b></span>`).join('')}</div>`).join('')
      + (inputs && inputs.note ? `<div class="quiet note">${esc(inputs.note)}</div>` : '');
  }
  function traceHtml(tr) {
    if (!tr) return '<div class="quiet">No trace is recorded for this family.</div>';
    if (tr.error) return `<div class="si-warn">The trace could not be built: ${esc(tr.error)}</div>`;
    const fired = new Set(tr.firedAll || (tr.fired ? [tr.fired] : []));
    const held = tr.held ? [tr.held.bull ? 'bull' : null, tr.held.bear ? 'bear' : null].filter(Boolean).join(' + ') || 'nothing' : '—';
    const trig = (tr.triggers || []).map((t) => {
      const chip = !t.enabled ? '<span class="chip off">off</span>'
        : fired.has(t.id) ? (t.blockedBy ? '<span class="chip blocked">held back</span>' : '<span class="chip fired">FIRED</span>')
        : t.active ? '<span class="chip met">met, lower priority</span>' : '<span class="chip no">not met</span>';
      const what = [t.side && t.side !== 'cover' ? `open ${t.side}` : null, t.cover ? `cover ${t.cover}` : t.side === 'cover' ? 'cover' : null].filter(Boolean).join(' + ') || 'hold';
      const parts = (t.parts || []).map((p) => `<span class="part ${p.ok ? 'ok' : 'bad'}">${p.ok ? '✓' : '✗'} ${esc(p.name)}${p.value != null ? ` <b>${esc(p.value)}</b>` : ''}</span>`).join('');
      return `<tr class="${t.enabled ? '' : 'off'}"><td class="st">${chip}</td><td><b>${esc(t.label)}</b> <span class="quiet">→ ${esc(what)}</span>`
        + (t.blockedBy && fired.has(t.id) ? ` <span class="quiet">— blocked by <b>${esc(t.blockedBy)}</b></span>` : '') + `<br>${parts}</td></tr>`;
    }).join('');
    return `<div class="si-tracehd"><b>${esc(tr.family)}</b>${tr.kind ? ` (${esc(tr.kind)})` : ''} signal · judged on the <b>${esc(tr.stage || '')}</b> close · holding <b>${esc(held)}</b></div>`
      + (tr.note ? `<div class="quiet note">${esc(tr.note)}</div>` : '')
      + inputsHtml(tr.inputs)
      + `<table class="si-trig"><tbody>${trig || '<tr><td class="quiet">no triggers</td></tr>'}</tbody></table>`;
  }

  // ── every timeframe's bands and average at this close ───────────────────────────────────────────────────────
  function indicatorsHtml(ind) {
    const rows = (ind || []).map((r) => {
      if (r.missing) return `<tr><td>${esc(r.tf)}</td><td colspan="7" class="quiet">no candle</td></tr>`;
      const p = r.bandPos, pct = p == null ? null : Math.max(0, Math.min(1, p));
      const where = p == null ? '—' : p > 1 ? 'above the upper band' : p < 0 ? 'below the lower band' : p >= 0.5 ? 'upper half' : 'lower half';
      const bar = pct == null ? '' : `<span class="si-band" title="0 = lower band, 1 = upper band"><i style="left:${Math.round(pct * 100)}%" class="${p > 1 || p < 0 ? 'out' : ''}"></i></span>`;
      return `<tr><td><b>${esc(r.tf)}</b></td><td class="num ${r.green ? 'pos' : r.red ? 'neg' : ''}">${px(r.close)}</td>`
        + `<td class="num">${px(r.bbLower)}</td><td class="num">${px(r.bbMiddle)}</td><td class="num">${px(r.bbUpper)}</td>`
        + `<td>${bar} <span class="num">${p == null ? '—' : px(p)}</span> <span class="quiet">${where}</span></td>`
        + `<td class="num">${px(r.ema9)}</td><td class="num ${cls(r.vsEma)}">${r.vsEma == null ? '—' : (r.vsEma > 0 ? '+' : '') + px(r.vsEma)}</td></tr>`;
    }).join('');
    return `<table class="si-ind"><thead><tr><th>TF</th><th class="num">Last closed candle</th><th class="num">BB lower</th><th class="num">BB mid</th><th class="num">BB upper</th><th>Price in the band</th><th class="num">9EMA</th><th class="num">Price − 9EMA</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  // ── the detail panel for one 5-minute close ─────────────────────────────────────────────────────────────────
  // sel: { epoch, order? } — the close being looked at, and the order to lead with when one was clicked
  function detailHtml(d, sel) {
    const b = (d.bars || []).find((x) => x.epoch === (sel && sel.epoch));
    if (!b) return '<div class="quiet">Click a marker, a candle or a row to see what the engine saw and did at that 5-minute close.</div>';
    const byId = new Map((d.markers || []).map((m) => [m.id, m]));
    const orders = new Map((d.orders || []).map((o) => [o.id, o])), refusals = new Map((d.refusals || []).map((r) => [r.id, r]));
    const here = b.markers.map((id) => byId.get(id)).filter(Boolean);
    const cards = [], seen = new Set();
    const lead = sel.order && orders.get(sel.order);
    const priced = (d.source || {}).priced;
    if (lead) { cards.push(orderCardHtml(lead, b.epoch, priced)); seen.add(lead.id); }
    for (const m of here) {
      if (m.order && !seen.has(m.order) && orders.get(m.order)) { seen.add(m.order); cards.push(orderCardHtml(orders.get(m.order), b.epoch, priced)); }
      if (m.refusal && refusals.get(m.refusal)) {
        const r = refusals.get(m.refusal);
        cards.push(`<div class="si-order refused"><div class="hd">${sideChip(r.side)} <b>open refused</b> — ${esc(r.why)}</div>`
          + (r.legsText ? `<div class="why"><span class="legs">${esc(r.legsText)}</span>${r.price != null ? ` at ${px(r.price)}` : ''}</div>` : '')
          + (r.detail ? `<div class="quiet">${esc(r.detail)}</div>` : '') + '</div>');
      }
    }
    const sig = b.openSide || b.coverSide
      ? `${b.openSide ? `<span class="si-side ${esc(b.openSide)}">open ${esc(b.openSide)}</span>` : ''}${b.coverSide ? ` <span class="si-side cover">cover ${esc(b.coverSide)}</span>` : ''} <b>${esc(b.reason || '')}</b>`
      : `<span class="quiet">no signal${b.reason ? ` (${esc(b.reason)})` : ''}</span>`;
    return `<h3>${esc(hhmm(b.et))} ET <span class="quiet">— the 5-minute close${b.fifteen ? ' (a 15-minute candle closed too)' : ''}</span></h3>`
      + `<div class="si-px">${esc((d.source || {}).priced || 'price')} <b>${px(b.underlying)}</b> · /NQ <b>${px(b.signalClose)}</b> · basis ${px(b.basis)} · uncovered going in: <b>${b.held.bull && b.held.bear ? 'a bull and a bear' : b.held.bull ? 'a bull' : b.held.bear ? 'a bear' : 'nothing'}</b></div>`
      + `<h4>What the engine did here</h4>${cards.join('') || '<div class="quiet">Nothing was placed, filled, cancelled or refused at this close.</div>'}`
      + `<h4>The signal at this close</h4><div class="si-sig">${sig}</div>${traceHtml(b.trace)}`
      + `<h4>Every timeframe at this close</h4>${indicatorsHtml(b.indicators)}`;
  }

  // The 5m close a clicked candle stands for: the close at the candle's own end, else the first close after it starts.
  function barForCandle(d, candle) {
    const bars = (d && d.bars) || [];
    if (!bars.length || !candle) return null;
    const exact = bars.find((b) => b.epoch === candle.end);
    if (exact) return exact;
    const inside = bars.filter((b) => b.epoch > candle.t && b.epoch <= candle.end);
    return inside.length ? inside[inside.length - 1] : null;
  }

  const api = { esc, usd, signed, px, hhmm, GLYPH, KIND_TEXT, summaryHtml, sourceHtml, warningsHtml, barsTableHtml, ordersTableHtml, orderCardHtml, traceHtml, inputsHtml, indicatorsHtml, detailHtml, barForCandle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StrategyInspector = api;
})(typeof window !== 'undefined' ? window : globalThis);
