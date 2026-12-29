// CLOSED / REDUCED POSITIONS, for the Processed Output strike table (oc.js, formatCurveTable).
//
// The table shows the NET quantity at each strike. A position that was bought back therefore vanished from
// it, and one that was partly closed just showed a smaller number, with nothing to say it had ever been
// larger. This works out, per contract, how much of each side has been closed, and draws the cell.
//
// THE RULE. Walk the legs oldest first, keeping a running position per contract (calls and puts apart). A
// leg that moves that position toward zero CLOSES that much of it; whatever is left of the leg once the
// position reaches zero opens the other side. This is the broker's own rule: one account cannot hold both
// sides of one contract, so an order against an existing position is a closing order. It is why nothing
// here needs a "closing" flag from the import: the legs alone say it, so hand-typed legs, a Fidelity import
// and a strategy run are all read the same way, and the marks survive a re-submit or an edit of the textarea.
//
// THE ORDER. The optionArray is newest first, oldest last (strategy-positions.js, ORDERING CONVENTION; the
// playback slider relies on the same thing). Trade times are the better clock when every leg has one.
//
// WHAT IS SHOWN. The closed quantity goes in parentheses, signed as the CLOSING ORDER was, which is the
// opposite of the position it closed (the user's rule, 2026-12-28): a buy to close is (+2), a sell to close
// is (-2). A cell then reads as arithmetic: -2 (+1) was short 3 and had 1 bought back.
//   nothing left    pale tint of the side that was closed; a short bought back is  0 (+2)  on pale red
//   still held      the usual solid cell, then the closed part:  -2 (+1)
// The quantity still held always comes first, a 0 included (the user's rule, 2026-12-28), so every marked
// cell has the same shape: what is left, then what was closed.
(function () {
  const isLeg = (o) => !!o && (o.type === 'c' || o.type === 'p') && o.strike != null
    && Number.isFinite(o.qty) && o.qty !== 0;

  // The option legs of an optionArray, oldest first. Standalone cost adjustments ("@2000") are not legs.
  function oldestFirst(legs) {
    const list = (legs || []).filter(isLeg).map((leg, i) => ({ leg, i }));
    const timed = list.length > 0 && list.every((x) => Number.isFinite(x.leg.epoch));
    // A higher index is an older leg. That is the whole order without times, and the tie-break with them
    // (a Fidelity export dates its rows but does not time them, so one day's legs share an epoch).
    list.sort((a, b) => (timed ? a.leg.epoch - b.leg.epoch : 0) || b.i - a.i);
    return list.map((x) => x.leg);
  }

  // Map "c27920" -> { type, strike, net, closedLong, closedShort }. closedLong = long contracts since sold,
  // closedShort = short contracts since bought back; both are counts, never negative.
  function tally(legsOldestFirst) {
    const byContract = new Map();
    (legsOldestFirst || []).forEach((leg) => {
      if (!isLeg(leg)) return;
      const key = `${leg.type}${leg.strike}`;
      if (!byContract.has(key)) {
        byContract.set(key, { type: leg.type, strike: leg.strike, net: 0, closedLong: 0, closedShort: 0 });
      }
      const c = byContract.get(key);
      if (c.net !== 0 && Math.sign(leg.qty) !== Math.sign(c.net)) {
        const closed = Math.min(Math.abs(leg.qty), Math.abs(c.net));
        if (c.net > 0) c.closedLong += closed; else c.closedShort += closed;
      }
      c.net += leg.qty;
    });
    return byContract;
  }

  const signed = (q) => (q > 0 ? `+${q}` : `${q}`);

  // Signed as the closing order: selling a long is (-n), buying back a short is (+n).
  function closedText(c) {
    const parts = [];
    if (c.closedLong) parts.push(`(-${c.closedLong})`);
    if (c.closedShort) parts.push(`(+${c.closedShort})`);
    return parts.join(' ');
  }

  // The hover text, in words: "short 2 now · 1 short closed (bought back)".
  function titleText(c) {
    const parts = [c.net > 0 ? `long ${c.net} now` : c.net < 0 ? `short ${-c.net} now` : 'none held now'];
    if (c.closedLong) parts.push(`${c.closedLong} long closed (sold)`);
    if (c.closedShort) parts.push(`${c.closedShort} short closed (bought back)`);
    return parts.join(' · ');
  }

  // One Calls / Puts cell of the strike table, from that contract's tally entry (or nothing). A contract
  // with no closes draws exactly the cell the table always drew.
  function cellHtml(c) {
    const net = c ? c.net : 0;
    const closed = c ? closedText(c) : '';
    if (!net && !closed) return '<td></td>';
    const held = net > 0 ? 'position-long' : 'position-short';
    if (!closed) return `<td class="${held}">${signed(net)}</td>`;
    if (!net) {
      const side = c.closedLong && c.closedShort ? 'closed-both' : c.closedLong ? 'closed-long' : 'closed-short';
      return `<td class="position-closed ${side}" title="${titleText(c)}">0`
        + `<span class="closed-qty">${closed}</span></td>`;
    }
    return `<td class="${held} position-reduced" title="${titleText(c)}">${signed(net)}`
      + `<span class="closed-qty">${closed}</span></td>`;
  }

  window.ClosedPositions = { oldestFirst, tally, cellHtml };
})();
