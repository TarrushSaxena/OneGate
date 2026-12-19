// OneGate v2 landing: nav state, hero runway (real exported data), scroll reveals.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nav = $('#nav');
  const onScroll = () => nav && nav.classList.toggle('scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  const mb = $('#menuBtn'); const ms = $('#menuSheet');
  if (mb) { mb.addEventListener('click', () => { const o = ms.classList.toggle('open'); mb.setAttribute('aria-expanded', String(o)); });
    ms.addEventListener('click', (e) => { if (e.target.closest('a')) { ms.classList.remove('open'); mb.setAttribute('aria-expanded', 'false'); } });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { ms.classList.remove('open'); mb.setAttribute('aria-expanded', 'false'); } }); }

  // ---- Hero runway: data exported from the real backend (backend/sme/scripts/export-v2-hero.js)
  const svg = $('#heroChart');
  if (svg) fetch('/v2/data/ananya-plan.json').then((r) => r.json()).then((d) => {
    const { inr, dShort } = window.Runway;
    const chart = window.Runway.create(svg, d, { mode: 'before' });
    const btns = [...document.querySelectorAll('.seg [data-mode]')];
    const set = (mode, animate = true) => {
      btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
      const after = mode === 'after'; const low = after ? d.lowest_after : d.lowest_before;
      $('#hfLowL').textContent = `Lowest point · ${dShort(low.date)}`;
      const lv = $('#hfLow'); lv.textContent = inr(low.low); lv.className = `v num ${low.low < d.safety_buffer ? 'bad' : 'good'}`;
      const gv = $('#hfGap');
      if (after) { $('#hfGapL').textContent = 'Short of safety buffer'; gv.innerHTML = '₹0 <small>none</small>'; gv.className = 'v num good'; }
      else { $('#hfGapL').textContent = 'Short of safety buffer'; gv.textContent = inr(d.gap); gv.className = 'v num bad'; }
      chart.morphTo(mode, animate ? 1400 : 0);
    };
    btns.forEach((b) => b.addEventListener('click', () => { userTouched = true; set(b.dataset.mode); }));
    $('#hfCash').textContent = inr(d.cash_today);
    const fl = d.plan.financing_lines.length;
    $('#hfPlan').textContent = `Careful forecast · ${d.plan.reminders} reminders + ${fl} way${fl === 1 ? '' : 's'} to borrow · repayments included`;
    // Autoplay the morph once, when the hero is on screen; a click always wins.
    let userTouched = false;
    if (!reduce) setTimeout(() => { if (!userTouched) set('after'); }, 1600);
  }).catch(() => {});

  // ---- Scroll reveals (sections below the fold)
  const io = 'IntersectionObserver' in window && !reduce ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' }) : null;
  document.querySelectorAll('[data-reveal]').forEach((n) => (io ? io.observe(n) : n.classList.add('in')));
})();
