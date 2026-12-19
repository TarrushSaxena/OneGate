// OneGate v2 · Runway chart (shared by the landing hero and the dashboard).
// Draws the 45-day safety low "before" the plan and morphs the line to "after".
// Pure SVG, sized in real pixels (ResizeObserver) so text never stretches.
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const inr = (n) => (n < 0 ? '−' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');
  const lakh = (n) => { const v = n / 100000; const s = Math.abs(v) >= 10 || Number.isInteger(v) ? Math.round(v) : v.toFixed(1); return (n < 0 ? '−' : '') + '₹' + String(s).replace('-', '') + 'L'; };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dShort = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${d} ${MON[m - 1]}`; };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2); // in-out cubic: the line is already on screen
  // Colours come from tokens.css (read at draw time), so the chart follows the design system.
  const tok = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const el = (tag, attrs = {}, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };

  function create(svg, data, opts = {}) {
    const o = { mode: 'before', compact: false, labels: true, ...opts };
    // Day 0 is today's balance; the rest is the safety low the backend computed.
    const pts = [{ date: data.as_of, before: data.cash_today, after: data.cash_today }, ...data.path];
    let t = o.mode === 'after' ? 1 : 0; let raf = 0; let W = 0; let H = 0;
    const uid = Math.random().toString(36).slice(2, 8);

    function draw() {
      const r = svg.getBoundingClientRect(); W = Math.max(280, Math.round(r.width)); H = Math.max(180, Math.round(r.height));
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = '';
      const padL = o.compact ? 44 : 54; const padR = o.compact ? 14 : 20; const padT = o.compact ? 18 : 26; const padB = o.compact ? 26 : 30;
      const vals = pts.flatMap((p) => [p.before, p.after]).concat([data.safety_buffer, 0]);
      let min = Math.min(...vals); let max = Math.max(...vals); const span = max - min; min -= span * 0.08; max += span * 0.06;
      const x = (i) => padL + (i / (pts.length - 1)) * (W - padL - padR);
      const y = (v) => padT + (1 - (v - min) / (max - min)) * (H - padT - padB);
      const C = { brick: tok('--brick'), peacock: tok('--peacock'), ink: tok('--ink-1000'), zero: tok('--ink-500'), grid: tok('--line-1'), paper: tok('--paper-0') };
      const defs = el('defs', {}, svg);
      const hatch = el('pattern', { id: `hatch-${uid}`, width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
      el('rect', { width: 6, height: 6, fill: C.brick, 'fill-opacity': '.035' }, hatch);
      el('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: C.brick, 'stroke-opacity': '.16', 'stroke-width': 1.4 }, hatch);
      const gA = el('linearGradient', { id: `gA-${uid}`, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
      el('stop', { offset: '0%', 'stop-color': C.peacock, 'stop-opacity': '.16' }, gA);
      el('stop', { offset: '100%', 'stop-color': C.peacock, 'stop-opacity': '0' }, gA);
      const gB = el('linearGradient', { id: `gB-${uid}`, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
      el('stop', { offset: '0%', 'stop-color': C.brick, 'stop-opacity': '.10' }, gB);
      el('stop', { offset: '100%', 'stop-color': C.brick, 'stop-opacity': '0' }, gB);

      // Danger zone: everything under the safety buffer, hatched.
      const yb = y(data.safety_buffer);
      el('rect', { x: padL, y: yb, width: W - padL - padR, height: H - padB - yb, fill: `url(#hatch-${uid})` }, svg);
      // Gridlines + y ticks (lakh is fine on an axis; headline numbers stay in full).
      const step = niceStep((max - min) / (o.compact ? 3 : 4));
      for (let v = Math.ceil(min / step) * step; v <= max; v += step) {
        const yy = y(v);
        el('line', { x1: padL, x2: W - padR, y1: yy, y2: yy, stroke: v === 0 ? C.zero : C.grid, 'stroke-width': v === 0 ? 1 : 1, 'stroke-dasharray': v === 0 ? '' : '2 4' }, svg);
        const tx = el('text', { x: padL - 8, y: yy + 4, 'text-anchor': 'end', class: 'rw-tick' }, svg); tx.textContent = lakh(v);
      }
      // Buffer line with its label.
      el('line', { x1: padL, x2: W - padR, y1: yb, y2: yb, stroke: C.ink, 'stroke-width': 1.2, 'stroke-dasharray': '6 4' }, svg);
      if (o.labels) {
        const bl = el('text', { x: x(Math.round((pts.length - 1) * 0.42)), y: yb + 15, 'text-anchor': 'start', class: 'rw-lab' }, svg); bl.textContent = `Safety buffer ${inr(data.safety_buffer)}`;
      }
      // X ticks: today, then every ~2 weeks.
      const tickIdx = [0, 14, 28, pts.length - 1].filter((i, k, a) => i < pts.length && a.indexOf(i) === k);
      for (const i of tickIdx) {
        const tx = el('text', { x: x(i), y: H - 8, 'text-anchor': i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle', class: 'rw-tick' }, svg);
        tx.textContent = i === 0 ? 'Today' : dShort(pts[i].date);
      }
      // First breach marker ("the day a shortfall begins"), fades out as the plan lands.
      const bi = data.first_breach ? pts.findIndex((p) => p.date === data.first_breach) : -1;
      const brk = el('g', { class: 'rw-brk' }, svg);
      if (bi > 0) {
        el('line', { x1: x(bi), x2: x(bi), y1: padT, y2: H - padB, stroke: C.brick, 'stroke-width': 1, 'stroke-dasharray': '2 3' }, brk);
        if (o.labels) { const bt = el('text', { x: x(bi) + 6, y: padT + 10, class: 'rw-brkt' }, brk); bt.textContent = `Short of buffer from ${dShort(data.first_breach)}`; }
      }
      // Ghost of the "before" line (visible once morphing starts).
      const ghost = el('path', { fill: 'none', stroke: C.brick, 'stroke-width': 1.5, 'stroke-dasharray': '3 4', opacity: 0, class: 'rw-ghost' }, svg);
      const area = el('path', { fill: `url(#gB-${uid})` }, svg);
      const line = el('path', { fill: 'none', stroke: C.brick, 'stroke-width': o.compact ? 2.25 : 2.75, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', class: 'rw-line' }, svg);
      // Low-point marker + label.
      const mk = el('g', { class: 'rw-mk' }, svg);
      const ring = el('circle', { r: 9, fill: 'none', stroke: C.brick, 'stroke-opacity': '.25', 'stroke-width': 6 }, mk);
      const dot = el('circle', { r: 4.5, fill: C.paper, stroke: C.brick, 'stroke-width': 2.25 }, mk);
      const lab = el('g', { class: 'rw-callout' }, svg);
      const labBg = el('rect', { rx: 6, ry: 6, fill: C.ink }, lab);
      const labT1 = el('text', { class: 'rw-cl1' }, lab);
      const labT2 = el('text', { class: 'rw-cl2' }, lab);
      const lowIdx = (k) => pts.reduce((bi, p, i, a) => (p[k] < a[bi][k] ? i : bi), 0);
      const iB = lowIdx('before'); const iA = lowIdx('after');

      const COLS = [C.brick, C.peacock];
      function frame(tt) {
        const e = ease(tt);
        const v = pts.map((p) => p.before + (p.after - p.before) * e);
        const d = v.map((vv, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(vv).toFixed(1)}`).join('');
        line.setAttribute('d', d);
        area.setAttribute('d', `${d}L${x(pts.length - 1)},${H - padB}L${x(0)},${H - padB}Z`);
        const col = mix(COLS[0], COLS[1], e);
        line.setAttribute('stroke', col); dot.setAttribute('stroke', col); ring.setAttribute('stroke', col);
        area.setAttribute('fill', e > 0.5 ? `url(#gA-${uid})` : `url(#gB-${uid})`);
        ghost.setAttribute('d', pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.before).toFixed(1)}`).join(''));
        ghost.setAttribute('opacity', (Math.min(1, e * 2) * 0.55).toFixed(2));
        brk.setAttribute('opacity', (1 - e).toFixed(2));
        const li = e < 0.5 ? iB : iA; const lv = v[li];
        mk.setAttribute('transform', `translate(${x(li)},${y(lv)})`);
        if (o.labels) {
          const after = e >= 0.5;
          labT1.textContent = after ? `Lowest ${inr(pts[iA].after)}` : `Lowest ${inr(pts[iB].before)}`;
          labT2.textContent = after ? `${dShort(pts[iA].date)} · above safety buffer` : `${dShort(pts[iB].date)} · below safety buffer`;
          const w = Math.max(labT1.getComputedTextLength ? labT1.getComputedTextLength() : 120, labT2.getComputedTextLength ? labT2.getComputedTextLength() : 120) + 20;
          let lx = x(li) - w - 14; if (lx < padL + 4) lx = x(li) + 14;
          let ly = y(lv) - 52; if (ly < 4) ly = y(lv) + 14;
          if (ly + 44 > H - padB) ly = H - padB - 46;
          labBg.setAttribute('x', lx); labBg.setAttribute('y', ly); labBg.setAttribute('width', w); labBg.setAttribute('height', 42);
          labT1.setAttribute('x', lx + 10); labT1.setAttribute('y', ly + 18);
          labT2.setAttribute('x', lx + 10); labT2.setAttribute('y', ly + 34);
        }
      }
      draw.frame = frame; frame(t);
    }
    function niceStep(raw) { const p = Math.pow(10, Math.floor(Math.log10(raw))); const f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2.5 : f < 7.5 ? 5 : 10) * p; }
    function mix(a, b, k) { const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)); const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16)); return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * k).toString(16).padStart(2, '0')).join(''); }

    function morphTo(mode, dur = 1400) {
      const target = mode === 'after' ? 1 : 0; cancelAnimationFrame(raf);
      if (reduce() || dur <= 0) { t = target; draw.frame && draw.frame(t); return Promise.resolve(); }
      const from = t; const t0 = performance.now();
      return new Promise((res) => {
        const tick = (now) => { const k = Math.min(1, (now - t0) / dur); t = from + (target - from) * k; draw.frame(t); if (k < 1) raf = requestAnimationFrame(tick); else res(); };
        raf = requestAnimationFrame(tick);
      });
    }
    draw();
    const ro = new ResizeObserver(() => { const r = svg.getBoundingClientRect(); if (Math.round(r.width) !== W || Math.round(r.height) !== H) draw(); });
    ro.observe(svg);
    return { morphTo, get mode() { return t >= 0.5 ? 'after' : 'before'; }, update(d) { data = d; pts.splice(0, pts.length, { date: d.as_of, before: d.cash_today, after: d.cash_today }, ...d.path); draw(); }, destroy() { ro.disconnect(); cancelAnimationFrame(raf); } };
  }
  window.Runway = { create, inr, lakh, dShort };
})();
