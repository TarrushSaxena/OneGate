// OneGate SME · v2 cockpit. Plain JS, talks only to /api/sme (tenant-scoped cookie session),
// exactly the same endpoints and request bodies as the classic dashboard (frontend/sme.js).
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const inr = (n) => (Number(n) < 0 ? '−' : '') + '₹' + Math.abs(Math.round(Number(n) || 0)).toLocaleString('en-IN');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (n, cls = 'ic ic-sm') => `<svg class="${cls}" aria-hidden="true"><use href="/v2/icons.svg#i-${n}"/></svg>`;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dShort = (iso) => { if (!iso) return ''; const [, m, d] = String(iso).slice(0, 10).split('-').map(Number); return `${d} ${MON[m - 1]}`; };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  let ME = null; let TID = null;

  async function api(path, opts = {}) {
    const r = await fetch(path, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || r.statusText), { status: r.status, data });
    return data;
  }

  // ---------------- Feedback: toasts, why-not cards, sms ----------------
  function toast(t, ic = 'check') {
    const d = document.createElement('div'); d.className = 'toast'; d.innerHTML = `${icon(ic)}<span>${esc(t)}</span>`;
    $('#toasts').appendChild(d); setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 200); }, 3400);
  }
  const whyHtml = (list) => (list || []).map((w) => `<div class="why"><div class="why-h">${icon('circle-alert')}<b>${esc(w.title)}</b><span class="why-rule">${esc(w.rule)}</span></div><p>${esc(w.detail)}</p>${w.fix ? `<p class="why-fix">${icon('arrow-right')}<span>${esc(w.fix)}</span></p>` : ''}</div>`).join('');
  function showWhy(list, fallback, head) {
    if (!list || !list.length) return toast(fallback || 'Not allowed', 'ban');
    $$('.whypop').forEach((x) => x.remove());
    const d = document.createElement('div'); d.className = 'whypop'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', head || 'Why not?');
    d.innerHTML = `<div class="whypop-h"><span>${icon('info')}${esc(head || 'Why not?')}</span><button class="btn btn-sm btn-ghost icon-btn" type="button" aria-label="Close">${icon('x')}</button></div>${whyHtml(list)}`;
    d.querySelector('button').onclick = () => d.remove();
    document.body.appendChild(d); d.querySelector('button').focus({ preventScroll: true });
    setTimeout(() => d.remove(), 12000);
  }
  const refuse = (err, fallback) => showWhy(err.data?.why_not, fallback || `Not allowed: ${String(err.message).replace(/_/g, ' ')}`);
  function sms(text, code) {
    const ph = $('#phone'); ph.hidden = false;
    const list = $('#sms'); list.querySelector('.sms-empty')?.remove();
    const d = document.createElement('div'); d.className = 'sms-msg';
    const digits = code && /^\d+$/.test(code) ? code.split('').map((c) => `<span>${esc(c)}</span>`).join('') : `<span class="sms-code-t">${esc(code || '')}</span>`;
    d.innerHTML = `<p>${esc(text)}</p>${code ? `<div class="sms-code" aria-label="Code ${esc(code)}">${digits}</div>` : ''}<time>${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</time>`;
    list.prepend(d); ph.classList.remove('ping'); void ph.offsetWidth; ph.classList.add('ping');
    dockPhone();
  }
  // Bring the card being approved into the space the floating bars leave free: below the header (and,
  // on small screens, below the SMS banner) and above the guardrail bar. Whole card if it fits, else its code block.
  function revealGate(card) {
    if (!card) return; const gate = card.querySelector('.gate') || card;
    const ph = $('#phone'); const small = window.matchMedia('(max-width: 1080px)').matches;
    const top = Math.max($('#topbar').getBoundingClientRect().bottom, small ? $('.rail').getBoundingClientRect().bottom : 0, small && !ph.hidden ? ph.getBoundingClientRect().bottom : 0) + 12;
    const bottom = $('#guard').getBoundingClientRect().top - 12;
    const cr = card.getBoundingClientRect(); const t = cr.height <= bottom - top ? card : gate;
    const y = window.scrollY + t.getBoundingClientRect().top - top;
    window.scrollTo({ top: y, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  // Desktop: the rail pads itself by the phone's height so the phone never covers a rail link or a card.
  function dockPhone() {
    const ph = $('#phone'); const on = !ph.hidden; document.body.classList.toggle('has-phone', on);
    if (on) document.documentElement.style.setProperty('--phone-h', `${ph.offsetHeight}px`);
  }
  const smsEmpty = () => { $('#sms').innerHTML = '<p class="sms-empty">Codes for payments, loans and mandates arrive here, never on the approval card.</p>'; };
  const busy = async (btn, fn, label) => {
    if (!btn) return fn(); const html = btn.innerHTML; btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    btn.innerHTML = `<svg class="ic ic-sm spin" aria-hidden="true"><use href="/v2/icons.svg#i-loader-circle"/></svg>${esc(label || 'Working…')}`;
    try { return await fn(); } finally { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = html; }
  };
  const empty = (ic, title, text) => `<div class="empty">${emptyArt(ic)}<b>${esc(title)}</b><p>${esc(text)}</p></div>`;
  const emptyArt = (ic) => `<svg class="empty-art" viewBox="0 0 64 48" aria-hidden="true"><rect class="ea-frame" x="6" y="8" width="52" height="34" rx="7"/><path class="ea-rule" d="M6 18h52"/><circle class="ea-dot" cx="13" cy="13" r="1.6"/><circle class="ea-dot" cx="18" cy="13" r="1.6"/><g class="ea-ic" transform="translate(24 22)"><svg width="16" height="16" viewBox="0 0 24 24"><use href="/v2/icons.svg#i-${ic}"/></svg></g></svg>`;
  // Error state for a panel whose request failed: says what broke and offers a retry (never a blank or a fake number).
  const errorHtml = (what, err) => `<div class="error-state" role="alert">${icon('circle-alert', 'ic')}<div><b>Couldn’t load ${esc(what)}</b><span>${esc(err && err.status ? `The server answered ${err.status}.` : 'The request did not finish.')} Nothing was changed.</span><br><button class="btn btn-sm" type="button" data-retry>${icon('rotate-ccw')}Retry</button></div></div>`;

  // ---------------- Sign in (sandbox demo users) ----------------
  const BIZ = { ananya: { n: 'Ananya Textiles', s: 'Textile wholesale · slow payers', ic: 'shirt' }, chai: { n: 'Chai Point Cafe', s: 'Retail café · steady sales', ic: 'coffee' }, pixelforge: { n: 'PixelForge Studio', s: 'B2B design services · lumpy invoices', ic: 'palette' } };
  const ROLE = { owner: 'Owner', accounts: 'Accountant', accountant: 'Accountant', viewer: 'Viewer' };
  const slugOf = (a) => (a.email.split('@')[0].split('.')[1] || '');
  const roleOf = (a) => a.email.split('.')[0];
  async function showSignin() {
    $('#signin').hidden = false; $('#shell').hidden = true; $('#biz').hidden = true; $('#roles').hidden = true; $('#apPill').hidden = true;
    $('#fab').hidden = true; $('#guard').hidden = true; $('#phone').hidden = true; dockPhone(); closeDrawer();
    try {
      const { accounts } = await api('/api/auth/demo-accounts');
      const sme = accounts.filter((a) => a.key.startsWith('sme-'));
      if (!sme.length) { $('#demoList').innerHTML = empty('users', 'No SME demo users yet', 'Run npm run provision:demo in backend/, then reload.'); return; }
      const groups = {}; sme.forEach((a) => { (groups[slugOf(a)] = groups[slugOf(a)] || []).push(a); });
      $('#demoList').innerHTML = Object.entries(groups).map(([slug, list]) => {
        const b = BIZ[slug] || { n: slug, s: '', ic: 'building-2' };
        return `<div class="demo-biz"><div class="demo-biz-h"><span class="biz-ic">${icon(b.ic, 'ic')}</span><div><b>${esc(b.n)}</b><small>${esc(b.s)}</small></div></div><div class="demo-roles">${list.map((a) => `<button class="btn btn-sm${roleOf(a) === 'owner' ? ' btn-primary' : ''}" type="button" data-k="${esc(a.key)}">${icon(roleOf(a) === 'owner' ? 'key-round' : roleOf(a) === 'viewer' ? 'eye' : 'user')}${esc(ROLE[roleOf(a)] || a.name)}</button>`).join('')}</div></div>`;
      }).join('');
      $('#demoList').onclick = async (e) => {
        const b = e.target.closest('button[data-k]'); if (!b) return;
        await busy(b, () => api('/api/auth/demo-login', { method: 'POST', body: { key: b.dataset.k } }), 'Opening…');
        boot();
      };
    } catch { $('#demoList').innerHTML = empty('lock', 'Demo sign-in is off', 'Sign in through the main OneGate login, then come back here.'); }
  }

  // ---------------- Boot ----------------
  async function boot() {
    try { ME = await api('/api/sme/me'); } catch { return showSignin(); }
    TID = ME.tenant_id;
    $('#signin').hidden = true; $('#shell').hidden = false; $('#biz').hidden = false;
    const slug = (TID.split('_')[1] || '');
    const b = BIZ[slug] || { n: ME.tenant_name, s: '', ic: 'building-2' };
    $('#bizName').textContent = ME.tenant_name; $('#bizSector').textContent = `${ROLE[ME.sme_role] || ME.sme_role} · sandbox`;
    $('#bizIc').innerHTML = icon(b.ic, 'ic');
    document.body.dataset.role = ME.sme_role;
    $('#fab').hidden = false; $('#guard').hidden = false; $('#phone').hidden = true; dockPhone(); smsEmpty();
    $('#chat').innerHTML = ''; $('#trace').innerHTML = ''; $('#traceBox').hidden = true; WI = null; RW = null; lastPlanKey = null;
    $('#finAmt').value = $('#finAmt').defaultValue; $('#finDays').value = $('#finDays').defaultValue; $('#kfsBox').innerHTML = ''; FIN = null;
    Object.keys(typed).forEach((k) => delete typed[k]); Object.keys(challenges).forEach((k) => delete challenges[k]); Object.keys(kfsTicked).forEach((k) => delete kfsTicked[k]);
    ['#wiDelay', '#wiSales', '#wiSup', '#wiOne'].forEach((id) => { $(id).value = 0; }); wiIdle(); $('#wiReset').hidden = true;
    say('a', `Hi, I’m the OneGate copilot for ${ME.tenant_name}. I can read your books and draft things on my own. Anything that moves money or contacts customers waits for the owner’s approval.`);
    if (window.matchMedia('(max-width: 760px)').matches) $('#briefBox').open = false;
    loadRoles();
    const PANELS = [[loadCockpit, '#runwaySteps', 'the runway'], [loadOverview, '#kpis', 'key figures'], [loadForecast, '#alerts', 'the forecast'], [loadReceivables, '#ageing', 'receivables'], [loadApprovals, '#approvals', 'approvals'], [() => loadAudit(false), '#audit', 'the audit log'], [runFin, '#finBody', 'financing'], [loadBrief, '#brief', 'the autopilot brief'], [loadMandates, '#mdOtp', 'mandates'], [loadShare, '#share', 'lender data'], [loadDiscounts, '#gst', 'GST and discounts'], [loadCompliance, '#compliance', 'the calendar']];
    const run = ([fn, sel, what]) => fn().then(() => { $(sel)?.closest('section')?.classList.remove('is-error'); }).catch((err) => { const el = $(sel); if (!el) return; el.closest('section')?.classList.add('is-error'); el.innerHTML = el.tagName === 'OL' || el.tagName === 'UL' ? `<li>${errorHtml(what, err)}</li>` : errorHtml(what, err); const r = el.querySelector('[data-retry]'); if (r) r.onclick = () => run([fn, sel, what]); });
    await Promise.allSettled(PANELS.map(run));
  }
  $('#switchBiz').onclick = async () => { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {}); showSignin(); };

  // ---------------- Roles ----------------
  async function loadRoles() {
    try {
      const { accounts } = await api('/api/auth/demo-accounts');
      const slug = TID.split('_')[1];
      const mine = accounts.filter((a) => a.key.startsWith('sme-') && slugOf(a) === slug);
      const order = { owner: 0, accountant: 1, accounts: 1, viewer: 2 };
      mine.sort((a, b) => (order[roleOf(a)] ?? 9) - (order[roleOf(b)] ?? 9));
      if (mine.length < 2) { $('#roles').hidden = true; return; }
      $('#roles').innerHTML = `<span class="roles-l">View as</span>${mine.map((a) => { const l = ROLE[roleOf(a)] || a.name; return `<button type="button" aria-pressed="${l.toLowerCase() === ME.sme_role}" data-k="${esc(a.key)}">${esc(l)}</button>`; }).join('')}`;
      $('#roles').hidden = false;
      $('#roles').onclick = async (e) => {
        const b = e.target.closest('button[data-k]'); if (!b || b.getAttribute('aria-pressed') === 'true') return;
        await api('/api/auth/demo-login', { method: 'POST', body: { key: b.dataset.k } });
        toast(`Now viewing as ${b.textContent}`, 'user'); boot();
      };
    } catch { $('#roles').hidden = true; }
  }

  // ---------------- Cockpit: runway, lanes, guardrails ----------------
  let RW = null; let lastPlanKey = null;
  const KIND = { held_back: 'Held back', injection: 'Injection', denied: 'Denied' };
  async function loadCockpit() {
    const c = await api(`/api/sme/${TID}/cockpit`);
    const r = c.runway; const p = r.plan;
    const breach = r.lowest_unmitigated.low < r.safety_buffer;
    const fixed = !p.still_breaches_on;
    const queued = p.reminders || p.borrow_amount;
    const nLines = (p.financing_lines || []).length || (p.borrow_amount ? 1 : 0);
    const waiting = p.waiting ?? (p.reminders + nLines);
    const done = (p.reminders_sent || 0) + Math.max(0, nLines - (p.loans_waiting ?? (p.loan_status === 'waiting' ? nLines : 0)));
    $('#rwTitle').textContent = !breach ? `Cash stays above your ${inr(r.safety_buffer)} buffer`
      : queued ? (fixed ? (waiting ? `Approve ${done ? plural(waiting, 'more action') : plural(waiting, 'action')} and the cash gap closes` : 'Plan approved: cash stays above the buffer') : 'The plan helps, but cash still dips below the buffer')
      : `Cash dips below your buffer on ${dShort(r.first_breach)}`;
    const planVal = queued ? [p.reminders ? plural(p.reminders, 'reminder') : '', ...((p.financing_lines || []).length ? p.financing_lines.map((l) => (l.avg_tenor_days != null ? `${inr(l.amount)} discounted` : `${inr(l.amount)} loan`)) : [p.borrow_amount ? `${inr(p.borrow_amount)} loan` : ''])].filter(Boolean) : [];
    const planSub = queued ? (done ? `${done} done · ${waiting ? `${waiting} waiting for you` : 'nothing left to approve'}` : 'each needs your approval') : (breach ? 'Press “Plan my cash gap”' : 'Autopilot keeps watching');
    let stN = 0;
    const st = (cls, ic, label, val, sub, extra = '') => `<li class="st ${cls}">${extra}<span class="st-l"><span class="st-i" aria-hidden="true">${++stN}</span>${icon(ic)}${label}</span><span class="st-v num">${val}</span><span class="st-s">${sub}</span></li>`;
    $('#runwaySteps').innerHTML =
      st(breach ? 'bad' : 'good', breach ? 'trending-down' : 'trending-up', 'Low if nothing changes', inr(r.lowest_unmitigated.low), `${dShort(r.lowest_unmitigated.date)} · buffer ${inr(r.safety_buffer)}`)
      + st('plan', 'route', done ? 'Your plan' : 'Plan waiting for you', planVal.length ? planVal.map((x) => `<span>${esc(x)}</span>`).join('') : (breach ? 'Nothing queued yet' : 'Nothing needed'), planSub)
      + st(queued ? (fixed ? 'good' : 'warn') : 'muted', 'shield-check', waiting || !queued ? 'Low if you approve' : 'Low with the plan', queued ? inr(p.lowest_after.low) : '—', queued ? (fixed ? 'above the buffer, repayments counted' : `still below the buffer on ${dShort(p.still_breaches_on)}`) : '');
    // Runway chart: day-by-day low before / after the plan (backend: cockpit runway.path).
    const svg = $('#rwChart');
    if (r.path && r.path.length) {
      const data = { as_of: c.as_of, cash_today: r.cash_today, safety_buffer: r.safety_buffer, first_breach: r.first_breach, path: r.path };
      const planKey = queued ? `${p.lowest_after.low}|${waiting}|${done}` : 'none';
      $('#rwSeg').hidden = !queued;
      if (!RW) { RW = window.Runway.create(svg, data, { mode: queued ? 'after' : 'before' }); }
      else if (planKey !== lastPlanKey) {
        RW.update(data);
        if (queued && lastPlanKey === 'none') { RW.morphTo('before', 0); setTimeout(() => RW.morphTo('after'), 250); } else RW.morphTo(queued ? 'after' : 'before', 0);
      }
      if (planKey !== lastPlanKey) setSeg(queued ? 'after' : 'before');
      lastPlanKey = planKey;
      svg.setAttribute('aria-label', `45-day safety low. Without the plan: ${inr(r.lowest_unmitigated.low)} on ${dShort(r.lowest_unmitigated.date)}.${queued ? ` With the plan: ${inr(p.lowest_after.low)} on ${dShort(p.lowest_after.date)}.` : ''} Buffer ${inr(r.safety_buffer)}.`);
    }
    const ap = c.autopilot;
    $('#apPill').hidden = false; $('#apPill').className = `ap-pill ${ap.paused ? 'paused' : 'on'}`;
    $('#apPill').innerHTML = ap.paused ? `${icon('pause')}Autopilot paused` : '<span class="pulse" aria-hidden="true"></span>Autopilot on';
    const nPaid = c.lanes.paid_by_mandate.length; const nBlk = c.lanes.blocked.length;
    $('#laneMandateN').hidden = !nPaid; $('#laneMandateN').textContent = `${nPaid} paid`;
    $('#laneBlockedN').hidden = !nBlk; $('#laneBlockedN').textContent = `${nBlk} blocked`;
    $('#laneMandate').innerHTML = c.lanes.paid_by_mandate.length ? c.lanes.paid_by_mandate.map((a) => `<article class="mini good"><div class="mini-t">${icon('circle-check')}<span>${esc(a.summary)}</span></div><div class="mini-m"><code>${esc(a.mandate_id)}</code> · receipt <code>${esc(a.receipt || '')}</code></div></article>`).join('')
      : empty('stamp', 'Nothing paid on its own yet', 'The agent can only pay a supplier you signed a mandate for, within its limits.');
    $('#laneBlocked').innerHTML = c.lanes.blocked.length ? c.lanes.blocked.map((b, i) => `<article class="mini bad"><div class="mini-t"><span class="kind">${KIND[b.kind] || 'Blocked'}</span><span>${esc(b.title)}${b.amount ? ` · <b class="num">${inr(b.amount)}</b>` : ''}</span></div>${b.why_not?.[0] ? `<div class="mini-m">${esc(b.why_not[0].rule)}: ${esc(b.why_not[0].title)}</div><button class="linkish" type="button" data-bw="${i}">${icon('info')}Why not?</button>` : ''}${b.seq ? `<div class="mini-m">audit #${b.seq} · ${esc(b.actor_role)}</div>` : ''}</article>`).join('')
      : empty('shield-check', 'Nothing blocked', 'Try the attack button in the copilot to see a refusal land here.');
    $('#laneBlocked').onclick = (e) => { const b = e.target.closest('[data-bw]'); if (b) showWhy(c.lanes.blocked[Number(b.dataset.bw)].why_not); };
    const g = c.guardrails; const armed = (v) => v === 'armed';
    $('#guard').innerHTML = `<div class="g-items">`
      + (g.audit ? `<a class="g ${g.audit.valid ? 'ok' : 'bad'}" href="#s-audit">${icon(g.audit.valid ? 'link' : 'triangle-alert')}Audit chain ${g.audit.valid ? `valid<span class="hide-sm"> · <b class="num">${g.audit.entries}</b> entries <code>${esc(g.audit.head)}…</code></span>` : `BROKEN at #${g.audit.broken_at_seq}`}</a>` : `<span class="g">${icon('eye-off')}Audit hidden for viewers</span>`)
      + `<span class="g ${armed(g.numeric_firewall) ? 'ok' : 'bad'} hide-sm">${icon('shield-check')}Numeric firewall ${esc(g.numeric_firewall || 'off')}</span><span class="g ${armed(g.injection_guard) ? 'ok' : 'bad'} hide-sm">${icon('scan-eye')}Injection guard ${esc(g.injection_guard || 'off')}</span><span class="g hide-md">${icon('workflow')}Planner: ${g.planner === 'deterministic' ? 'deterministic' : 'LLM + grounding check'}</span></div>`;
    const gl = (cls, ic, t, sub, right = '') => `<li class="${cls}"><span class="gi">${icon(ic)}</span><div>${t}<small>${sub}</small></div>${right}</li>`;
    $('#guards').innerHTML = (g.audit ? gl(g.audit.valid ? '' : 'bad', g.audit.valid ? 'link' : 'triangle-alert', `Audit chain ${g.audit.valid ? 'valid' : `broken at #${g.audit.broken_at_seq}`}`, `${g.audit.entries} hash-linked entries`, `<code>${esc(g.audit.head)}…</code>`) : gl('off', 'eye-off', 'Audit chain', 'hidden for viewers'))
      + gl(armed(g.numeric_firewall) ? '' : 'bad', 'shield-check', `Numeric firewall ${esc(g.numeric_firewall || 'off')}`, 'every amount the agent writes is checked against the books')
      + gl(armed(g.injection_guard) ? '' : 'bad', 'scan-eye', `Injection guard ${esc(g.injection_guard || 'off')}`, 'instructions hidden in invoices and emails are ignored')
      + gl('', 'workflow', `Planner: ${g.planner === 'deterministic' ? 'deterministic' : 'LLM + grounding check'}`, 'EXECUTE steps always wait for the owner');
    $('#rtBtns').innerHTML = g.audit ? `<button class="btn btn-primary" type="button" id="redteam">${icon('bug')}Run red-team</button><button class="btn" type="button" id="drill">${icon('hash')}Tamper drill</button>` : `<p class="note">${icon('eye-off')}Viewers can’t run attacks or drills.</p>`;
    const d = $('#drill'); if (d) d.onclick = () => tamperDrill(d);
    const rt = $('#redteam'); if (rt) rt.onclick = () => runRedTeam(rt);
  }
  function setSeg(mode) { $$('#rwSeg [data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode))); }
  $('#rwSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-mode]'); if (!b || !RW) return; setSeg(b.dataset.mode); RW.morphTo(b.dataset.mode, 1100); });

  // ---------------- Overview KPIs ----------------
  async function loadOverview() {
    const o = await api(`/api/sme/${TID}/overview`);
    const h = o.forecast.horizons;
    const k = [
      ['wallet', 'Cash today', inr(o.profile.current_balance), o.profile.as_of ? `as of ${dShort(o.profile.as_of)}` : o.profile.sector, ''],
      ['calendar', '30-day forecast', inr(h[0].base), `range ${inr(h[0].low)} to ${inr(h[0].high)}`, h[0].base < o.profile.current_balance ? 'warn' : 'good'],
      ['calendar-clock', '90-day forecast', inr(h[2].base), `lowest ${inr(o.forecast.lowest_point.low)} on ${dShort(o.forecast.lowest_point.date)}`, h[2].low < 0 ? 'bad' : ''],
      ['receipt', 'Overdue receivables', inr(o.receivables.total_overdue), `of ${inr(o.receivables.total_open)} open`, 'warn'],
      ['hourglass', 'Pending approvals', String(o.pending_approvals), ME.sme_role === 'owner' ? 'you can approve' : 'owner approves', o.pending_approvals ? 'warn' : ''],
    ];
    $('#kpis').innerHTML = k.map(([ic, l, v, s, c], i) => `<div class="kpi card${i === 4 && o.pending_approvals && ME.sme_role === 'owner' ? ' kpi-act' : ''}"><span class="kpi-l">${icon(ic)}${l}</span><span class="kpi-v num ${c ? `is-${c}` : ''}">${v}</span><span class="kpi-s">${esc(s)}</span></div>`).join('');
    const rc = $('#railCount'); rc.hidden = !o.pending_approvals; rc.textContent = o.pending_approvals;
  }

  // ---------------- Forecast (90 days, band, calibrated range, what-if) ----------------
  let FC = null; let WI = null;
  async function loadForecast() {
    FC = await api(`/api/sme/${TID}/forecast?horizon=90`);
    const f = FC; const c = f.calibration;
    $('#fcMeta').innerHTML = `as of ${dShort(f.as_of)} · MAPE <b>${f.backtest.mape_pct}%</b> <span class="hide-sm">(single 30-day holdout)</span>`;
    if (c) {
      const b30 = c.buckets[1]; const bias = b30.median_error;
      $('#calNote').textContent = `The dashed outline is calibrated so the balance landed inside it ${c.target_coverage_pct}% of the time when this forecast was re-run from ${c.origins} past start dates (in-sample, ${b30.n} checks at 16 to 30 days)${c.held_out ? `; on the newer ${c.held_out.test_origins} start dates, held out from calibration, it covered ${c.held_out.coverage_pct}%` : ''}. At 16 to 30 days the typical miss is ${inr(Math.abs(bias))} ${bias < 0 ? 'too optimistic' : 'too cautious'}. Every safety check uses the lower of the scenario low and this band: at 30 days that is ${inr(c.day30.safety_low ?? Math.min(c.day30.scenario_low, c.day30.calibrated_low))}.`;
    }
    drawForecast();
    $('#alerts').innerHTML = f.alerts.map((a) => `<div class="alert ${a.severity === 'critical' ? 'critical' : ''}">${icon(a.severity === 'critical' ? 'octagon-x' : 'triangle-alert')}<span>${esc(a.message)}</span></div>`).join('') || `<div class="alert ok">${icon('circle-check')}<span>No buffer breach expected in the next 90 days.</span></div>`;
  }
  const NS = 'http://www.w3.org/2000/svg';
  function drawForecast() {
    const f = FC; if (!f) return; const svg = $('#fcChart');
    const R = svg.getBoundingClientRect(); const W = Math.max(300, Math.round(R.width)); const H = Math.max(200, Math.round(R.height));
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const padL = 54, padR = 14, padT = 14, padB = 26; const s = f.series; const wi = WI && WI.series;
    const vals = s.flatMap((p) => [p.low, p.high, p.cal_low ?? p.low, p.cal_high ?? p.high]).concat([f.safety_buffer, f.starting_balance, 0], wi ? wi.map((p) => p.low) : []);
    let min = Math.min(...vals), max = Math.max(...vals); const span = max - min || 1; min -= span * 0.04; max += span * 0.04;
    const x = (i) => padL + (i / (s.length - 1)) * (W - padL - padR);
    const y = (v) => padT + (1 - (v - min) / (max - min)) * (H - padT - padB);
    const poly = (hi, lo) => s.map((p, i) => `${x(i)},${y(p[hi])}`).join(' ') + ' ' + s.map((p, i) => `${x(s.length - 1 - i)},${y(s[s.length - 1 - i][lo])}`).join(' ');
    const step = (() => { const raw = (max - min) / 4; const p = Math.pow(10, Math.floor(Math.log10(raw))); const q = raw / p; return (q < 1.5 ? 1 : q < 3.5 ? 2.5 : q < 7.5 ? 5 : 10) * p; })();
    let grid = '';
    for (let v = Math.ceil(min / step) * step; v <= max; v += step) grid += `<line x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'ch-zero' : 'ch-grid'}" ${v === 0 ? '' : 'stroke-dasharray="2 4"'}/><text x="${padL - 8}" y="${y(v) + 4}" text-anchor="end" class="rw-tick">${window.Runway.lakh(v)}</text>`;
    const ticks = [0, 29, 59, s.length - 1].map((i, k) => `<text x="${x(i)}" y="${H - 8}" text-anchor="${k === 0 ? 'start' : k === 3 ? 'end' : 'middle'}" class="rw-tick">${k === 0 ? 'Today' : dShort(s[i].date)}</text>`).join('');
    const cal = s[0].cal_low !== undefined ? `<polygon points="${poly('cal_high', 'cal_low')}" class="fc-cal" stroke-dasharray="3 3" stroke-width="1"/>` : '';
    const wiLine = wi ? `<polyline class="wi-line" points="${wi.map((p, i) => `${x(i)},${y(p.low)}`).join(' ')}" fill="none" class="fc-wi" stroke-width="2" stroke-dasharray="6 3"/>` : '';
    svg.innerHTML = `${grid}<polygon points="${poly('high', 'low')}" class="fc-band" stroke-width="1"/>${cal}
      <line x1="${padL}" x2="${W - padR}" y1="${y(f.safety_buffer)}" y2="${y(f.safety_buffer)}" class="fc-buf" stroke-width="1.2" stroke-dasharray="6 4"/>
      <polyline points="${s.map((p, i) => `${x(i)},${y(p.base)}`).join(' ')}" fill="none" class="fc-base" stroke-width="2.4" stroke-linejoin="round"/>${wiLine}${ticks}`;
    $('#wiLeg').hidden = $('#wiLegT').hidden = !wi;
  }
  let fcRO = null; if ('ResizeObserver' in window) { fcRO = new ResizeObserver(() => drawForecast()); fcRO.observe($('#fcChart')); }

  let wiTimer = null;
  const wiInputs = () => ({ debtor_delay_days: Number($('#wiDelay').value), sales_change_pct: Number($('#wiSales').value), supplier_cost_change_pct: Number($('#wiSup').value), one_off_expense: Number($('#wiOne').value), top_debtors: 3, one_off_in_days: 7 });
  function wiLabels(v) {
    $('#wiDelayV').textContent = `${v.debtor_delay_days} days`;
    $('#wiSalesV').textContent = `${v.sales_change_pct > 0 ? '+' : ''}${v.sales_change_pct}%`;
    $('#wiSupV').textContent = `${v.supplier_cost_change_pct > 0 ? '+' : ''}${v.supplier_cost_change_pct}%`;
    $('#wiOneV').textContent = inr(v.one_off_expense);
    [['#wiDelay', 0, 90], ['#wiSales', -50, 30], ['#wiSup', -20, 50], ['#wiOne', 0, 1500000]].forEach(([id, lo, hi]) => { const el = $(id); el.style.setProperty('--p', `${((Number(el.value) - lo) / (hi - lo)) * 100}%`); });
  }
  function wiIdle() { WI = null; drawForecast(); $('#wiOut').className = 'wi-out'; $('#wiOut').innerHTML = `${icon('sliders-horizontal')}<span>Move a slider to see how low cash would go.</span>`; wiLabels(wiInputs()); }
  async function runWhatIf() {
    const v = wiInputs(); wiLabels(v);
    const idle = !v.debtor_delay_days && !v.sales_change_pct && !v.supplier_cost_change_pct && !v.one_off_expense;
    $('#wiReset').hidden = idle;
    if (idle) return wiIdle();
    $('#wiOut').classList.add('loading');
    try {
      WI = await api(`/api/sme/${TID}/whatif`, { method: 'POST', body: v });
      drawForecast();
      const a = WI.after; const b = WI.before; const fin = WI.cheapest_financing; const breaks = !!a.first_breach;
      $('#wiOut').className = `wi-out ${breaks ? 'bad' : 'good'}`;
      $('#wiOut').innerHTML = `${icon(breaks ? 'triangle-alert' : 'circle-check')}<span>Lowest point in 45 days: <b class="num">${inr(a.lowest.low)}</b> on ${esc(dShort(a.lowest.date))} (now ${inr(b.lowest.low)}, ${WI.change_in_low < 0 ? 'down' : 'up'} ${inr(Math.abs(WI.change_in_low))}).`
        + (WI.delayed_customers.length ? ` Delayed: ${esc(WI.delayed_customers.join(', '))}.` : '')
        + (breaks ? ` Cash breaks the ${inr(WI.safety_buffer)} buffer on ${esc(dShort(a.first_breach))}. You’d need about <b class="num">${inr(WI.cash_needed_to_hold_buffer)}</b>${fin && !fin.none_eligible ? `; the cheapest eligible option is ${esc(fin.lender)} at ${fin.apr_pct}% rate${fin.all_in_apr_pct ? ` (${fin.all_in_apr_pct}% all-in APR)` : ''}, about ${inr(fin.est_total_cost)} in cost, ${fin.disbursal_days} days to fund.` : '; no eligible financing covers it.'}` : ` It stays above the ${inr(WI.safety_buffer)} buffer.`)
        + ' <em>Nothing is queued.</em></span>';
    } catch (err) { $('#wiOut').classList.remove('loading'); refuse(err); }
  }
  ['#wiDelay', '#wiSales', '#wiSup', '#wiOne'].forEach((id) => { $(id).oninput = () => { wiLabels(wiInputs()); clearTimeout(wiTimer); wiTimer = setTimeout(runWhatIf, 180); }; });
  $('#wiReset').onclick = () => { ['#wiDelay', '#wiSales', '#wiSup', '#wiOne'].forEach((id) => { $(id).value = 0; }); runWhatIf(); };

  // ---------------- Receivables ----------------
  async function loadReceivables() {
    const r = await api(`/api/sme/${TID}/receivables`);
    $('#arMeta').innerHTML = `${r.top_overdue.length} shown · <b class="num">${inr(r.total_overdue)}</b> overdue`;
    const total = Object.values(r.ageing).reduce((a, v) => a + v, 0) || 1;
    $('#ageing').innerHTML = `<div class="age-bar" aria-hidden="true">${Object.entries(r.ageing).map(([, v], i) => `<span class="a${i}" style="flex:${Math.max(0.001, v / total)}"></span>`).join('')}</div><div class="age-legend">${Object.entries(r.ageing).map(([b, v], i) => `<div><span class="sw a${i}" aria-hidden="true"></span><span>${esc(b)}</span><b class="num">${inr(v)}</b></div>`).join('')}</div>`;
    const canDraft = ME.sme_role !== 'viewer';
    $('#arBody').innerHTML = r.top_overdue.length ? r.top_overdue.map((i) => `<tr><td data-l="Invoice"><code>${esc(i.invoice)}</code>${i.untrusted_note?.flagged ? ` <span class="flag" title="This invoice note contained instructions aimed at the AI; they were ignored">${icon('shield-alert')}note ignored</span>` : ''}</td><td data-l="Customer"><span class="cust">${esc(i.customer)}</span>${i.tds ? `<span class="tag" title="${esc(i.tds.basis)}">TDS s.${esc(i.tds.section)} ${i.tds.rate_pct}% · cash in ${inr(i.tds.net_cash)}</span>` : ''}${i.msme_43bh?.beyond_limit ? `<span class="tag tag-o" title="${esc(i.msme_43bh.note)}">43B(h): past ${i.msme_43bh.limit_days} days</span>` : ''}</td><td class="r num tnum" data-l="Amount">${inr(i.amount)}</td><td class="r num tnum" data-l="Days late">${i.days_overdue}</td><td class="r" data-l="Risk"><span class="risk ${i.risk_score >= 70 ? 'h' : i.risk_score >= 40 ? 'm' : 'l'}"><span class="risk-bar" style="--v:${i.risk_score}%"></span>${i.risk_score}</span></td><td class="r nowrap td-act">${canDraft ? `<button class="btn btn-sm" type="button" data-inv="${esc(i.invoice)}">${icon('mail')}Remind</button> <button class="btn btn-sm btn-ghost" type="button" data-dis="${esc(i.invoice)}" title="Mark as disputed: stops chasing until settled">Dispute</button>` : ''}</td></tr>`).join('')
      : `<tr><td colspan="6">${empty('circle-check', 'No overdue invoices', 'Every open invoice is still inside its terms.')}</td></tr>`;
    $('#arDisputed').innerHTML = r.disputed?.length ? `<p class="note">On hold (disputed, not chased):</p>${r.disputed.map((d) => `<article class="mini bad"><div class="mini-t">${icon('scale')}<span><code>${esc(d.invoice)}</code> · ${esc(d.customer)} · <b class="num">${inr(d.amount)}</b></span></div><div class="mini-m">${esc(d.dispute.reason)} · marked by ${esc(d.dispute.by)}</div>${canDraft ? `<button class="btn btn-sm" type="button" data-undis="${esc(d.invoice)}">Mark settled</button>` : ''}</article>`).join('')}` : '';
    $('#arDisputed').onclick = async (e) => { const b = e.target.closest('[data-undis]'); if (!b) return; try { await api(`/api/sme/${TID}/disputes`, { method: 'POST', body: { kind: 'invoice', id: b.dataset.undis, disputed: false } }); toast('Dispute settled'); } catch (err) { refuse(err); } loadReceivables(); loadAudit(); loadForecast(); };
    $('#arBody').onclick = async (e) => {
      const d = e.target.closest('[data-dis]');
      if (d) { const reason = prompt('What is disputed? (e.g. damaged goods, short delivery)', 'quality dispute'); if (reason === null) return; try { await api(`/api/sme/${TID}/disputes`, { method: 'POST', body: { kind: 'invoice', id: d.dataset.dis, disputed: true, reason } }); toast('Marked disputed: the agent won’t chase it', 'scale'); } catch (err) { refuse(err); } loadReceivables(); loadAudit(); loadForecast(); return; }
      const b = e.target.closest('button[data-inv]'); if (!b) return;
      try { await busy(b, () => api(`/api/sme/${TID}/actions`, { method: 'POST', body: { type: 'send_reminder', params: { invoice_id: b.dataset.inv }, idempotency_key: `rem-${b.dataset.inv}` } }), 'Queuing…'); toast('Reminder queued for owner approval', 'mail'); loadApprovals(); loadAudit(); loadOverview(); }
      catch (err) { refuse(err); }
    };
  }

  // ---------------- Approvals ("Waiting for you") ----------------
  const challenges = {}; const kfsTicked = {}; const typed = {};
  const typedVal = (k) => (typed[k] ? ` value="${esc(typed[k])}"` : '');
  document.addEventListener('change', (e) => { const k = e.target.closest && e.target.closest('[data-kfs]'); if (k) kfsTicked[k.dataset.kfs] = k.checked; });
  const kfsHtml = (k) => `<dl class="kv">${row('Lender', esc(k.regulated_entity))}${k.tenure_months ? row('Amount', `${inr(k.amount)} for ${k.tenure_months} months`) : row('Invoices sold', `${inr(k.amount)} face value${k.invoices && k.invoices.length ? ` (${k.invoices.map((x) => esc(x.invoice_id)).join(', ')})` : ''}, about ${k.tenor_days} days to due`)}${row('Interest rate', `${k.interest_rate_pct}%`)}${k.discount_interest != null ? row('Discount interest', inr(k.discount_interest)) : ''}${row('Processing fee', inr(k.processing_fee))}${row('All-in APR', `<b>${k.apr_all_in_pct}%</b>`)}${k.instalment ? row('Instalment', inr(k.instalment)) + row('Total repayable', inr(k.total_repayable)) : row('Repaid by', `${esc(k.repaid_by || 'the buyer on the due date')}: ${inr(k.total_repayable)}; no instalments from you, and those invoices’ cash no longer comes to you`)}${row('You receive', `${inr(k.net_disbursed)}, straight to your account`)}${row('Penal charges', esc(k.penal_charges))}${row('Cooling-off', esc(k.cooling_off_rule))}${row('Grievances', esc(k.grievance_officer))}</dl><p class="note">${esc(k.basis)} · KFS <code>${esc(k.hash.slice(0, 12))}…</code></p>`;
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const TYPE_IC = { send_reminder: 'mail', schedule_payment: 'banknote', submit_loan_application: 'landmark', create_mandate: 'stamp' };
  const STATUS = { pending_approval: ['chip-ochre', 'hourglass', 'Waiting'], executed: ['chip-leaf', 'circle-check', 'Executed'], rejected: ['chip-brick', 'x', 'Rejected'], blocked: ['chip-brick', 'ban', 'Blocked'], expired: ['', 'clock', 'Expired'] };
  async function loadApprovals() {
    const { actions } = await api(`/api/sme/${TID}/actions`);
    const owner = ME.sme_role === 'owner';
    const pend = actions.filter((a) => a.status === 'pending_approval').length;
    $('#approvals').innerHTML = actions.length ? actions.slice(0, 10).map((a) => {
      const chl = challenges[a.id]; const [sc, si, sl] = STATUS[a.status] || ['', 'circle-dot', a.status.replace(/_/g, ' ')];
      const amt = a.params?.amount ? Number(a.params.amount) : null;
      return `<article class="ap ${a.status === 'pending_approval' ? 'pending' : `st-${esc(a.status)}`}" data-id="${a.id}">
        <div class="ap-h"><span class="ap-ic">${icon(TYPE_IC[a.type] || 'circle-dot', 'ic')}</span><div class="ap-t"><b>${esc(a.summary)}</b><span class="ap-m"><span class="tier tier-${esc(a.tier)}">${esc(a.tier)}</span> proposed by ${esc(a.proposed_by.sme_role)} via ${esc(a.proposed_by.source)}</span></div><span class="chip ${sc}">${icon(si)}${esc(sl)}</span></div>
        ${a.why_warnings?.length ? whyHtml(a.why_warnings) : a.warnings?.length ? `<div class="warn">${icon('triangle-alert')}<span>${esc(a.warnings.join('; ').replace(/_/g, ' '))}</span></div>` : ''}
        ${a.kfs ? `<details class="fold kfs"><summary>${icon('file-text')}<span>Key Facts Statement · all-in APR <b>${a.kfs.apr_all_in_pct}%</b> · cooling-off ${a.kfs.cooling_off_days} day(s)</span>${icon('chevron-down', 'ic ic-sm chev')}</summary>${kfsHtml(a.kfs)}</details>${a.status === 'pending_approval' && owner ? `<label class="check"><input type="checkbox" data-kfs="${a.id}" value="${esc(a.kfs.hash)}" ${kfsTicked[a.id] ? 'checked' : ''}><span>I have read this Key Facts Statement</span></label>` : ''}` : ''}
        ${a.status === 'executed' && a.receipt?.cooling_off_until && owner ? `<div class="ap-row"><span class="note">Penalty-free exit until ${esc(dShort(a.receipt.cooling_off_until))}</span><button class="btn btn-sm" type="button" data-coe="${a.id}">Exit loan</button></div>` : ''}
        ${a.cooling_off_exit ? `<p class="note">Exited in cooling-off: repay ${inr(a.cooling_off_exit.repay_principal)} + ${inr(a.cooling_off_exit.interest_for_days_used)} interest, no penalty.</p>` : ''}
        ${a.preview ? `<details class="fold"><summary>${icon('mail')}<span>Preview email</span>${icon('chevron-down', 'ic ic-sm chev')}</summary><pre class="mail">${esc(a.preview.subject)}\n\n${esc(a.preview.body)}</pre></details>` : ''}
        ${a.receipt ? `<p class="note">${icon('receipt')}Receipt <code>${esc(a.receipt.reference)}</code>${a.mandate_id ? ` · paid by autopilot under <code>${esc(a.mandate_id)}</code>` : ''}</p>` : ''}
        ${a.status === 'pending_approval' && owner ? (chl ? `<div class="gate"><p class="gate-l">${icon('smartphone')}Code sent to the owner’s phone. Enter it to approve.</p><div class="gate-row">${a.type === 'schedule_payment' ? `<label class="field">Re-type amount${amt ? ` <small class="num">${inr(amt)}</small>` : ''}<input class="input num" inputmode="numeric" data-c="${a.id}"${typedVal(`c:${a.id}`)} placeholder="Exact amount"></label>` : ''}<label class="field">6-digit code<input class="input otp-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" data-o="${a.id}"${typedVal(`o:${a.id}`)} placeholder="••••••"></label></div><div class="ap-row"><button class="btn btn-primary" type="button" data-ap="${a.id}">${icon('lock')}Confirm &amp; approve</button><button class="btn btn-ghost btn-danger" type="button" data-rj="${a.id}">Reject</button></div></div>`
          : `<div class="ap-row">${a.type === 'schedule_payment' && !a.needs_step_up ? `<input class="input num" inputmode="numeric" placeholder="Re-type amount" aria-label="Re-type amount" data-c="${a.id}"${typedVal(`c:${a.id}`)}>` : ''}<button class="btn btn-primary" type="button" data-${a.needs_step_up ? 'su' : 'ap'}="${a.id}">${icon(a.needs_step_up ? 'smartphone' : 'check')}${a.needs_step_up ? 'Approve · send code' : 'Approve'}</button><button class="btn btn-ghost btn-danger" type="button" data-rj="${a.id}">Reject</button></div>`)
          : a.status === 'pending_approval' ? `<div class="ap-row"><button class="btn" type="button" disabled title="Separation of duties: only the owner can approve">${icon('lock')}Approve · owner only</button><span class="note">${ME.sme_role === 'viewer' ? 'Viewers can only look.' : 'Accountants can propose, not approve.'}</span></div>` : ''}
      </article>`;
    }).join('') : empty('route', 'Nothing waiting', 'Press “Plan my cash gap”, or ask the copilot to pay a bill or send a reminder.');
    $('#laneWaitMeta').textContent = owner ? `${pend} to approve` : ME.sme_role === 'viewer' ? 'view only' : 'you propose, the owner approves';
    $('#approvals').oninput = (e) => { const t = e.target; if (t.dataset && t.dataset.c) typed[`c:${t.dataset.c}`] = t.value; if (t.dataset && t.dataset.o) typed[`o:${t.dataset.o}`] = t.value; };
    $('#approvals').onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('[data-o],[data-c]')) { const b = $(`[data-ap="${e.target.dataset.o || e.target.dataset.c}"]`); if (b) { e.preventDefault(); b.click(); } } };
    $('#approvals').onclick = async (e) => {
      // Only real action buttons act and re-render: clicks inside inputs, the KFS or the email preview never reset a card.
      const btn = e.target.closest('button'); if (!btn || btn.disabled) return;
      const su = btn.matches('[data-su]') && btn; const ap = btn.matches('[data-ap]') && btn; const rj = btn.matches('[data-rj]') && btn; const coe = btn.matches('[data-coe]') && btn;
      if (!su && !ap && !rj && !coe) return;
      if (coe) { try { await api(`/api/sme/${TID}/actions/${coe.dataset.coe}/cooling-off-exit`, { method: 'POST' }); toast('Loan exited in cooling-off, no penalty'); } catch (err) { refuse(err); } return loadApprovals(); }
      try {
        if (su) {
          const c = await busy(su, () => api(`/api/sme/${TID}/actions/${su.dataset.su}/stepup`, { method: 'POST' }), 'Sending code…'); challenges[su.dataset.su] = c;
          const a = actions.find((x) => x.id === su.dataset.su);
          sms(`OneGate: code to approve “${a ? a.summary : 'this action'}”. Valid 5 min. Never share it.`, c.sandbox_code || '(sent by SMS)');
          await loadApprovals(); const o = $(`[data-o="${su.dataset.su}"]`); if (o) { o.focus({ preventScroll: true }); revealGate(o.closest('.ap')); } return;
        }
        if (ap) {
          const id = ap.dataset.ap; const c = $(`[data-c="${id}"]`); const o = $(`[data-o="${id}"]`); const k = $(`[data-kfs="${id}"]`);
          await busy(ap, () => api(`/api/sme/${TID}/actions/${id}/approve`, { method: 'POST', body: { kfs_ack: k && k.checked ? k.value : undefined, confirm_amount: c ? Number(String(c.value).replace(/[^\d.]/g, '')) : undefined, otp: challenges[id] ? { challenge_id: challenges[id].challenge_id, code: o ? o.value.trim() : '' } : undefined } }), 'Approving…');
          delete challenges[id]; delete typed[`c:${id}`]; delete typed[`o:${id}`]; toast('Approved and executed in the sandbox', 'circle-check');
        }
        if (rj) { delete typed[`c:${rj.dataset.rj}`]; delete typed[`o:${rj.dataset.rj}`]; await api(`/api/sme/${TID}/actions/${rj.dataset.rj}/reject`, { method: 'POST', body: { reason: 'owner_rejected' } }); toast('Rejected', 'x'); }
      } catch (err) {
        const m = { confirm_amount_mismatch: 'Amount does not match. Re-type the exact amount.', stepup_code_wrong: 'Wrong code. Try again.', stepup_locked: 'Too many wrong codes. Request a new one.', stepup_code_expired: 'Code expired. Request a new one.' }[err.message];
        if (['stepup_locked', 'stepup_code_expired', 'stepup_code_already_used'].includes(err.message) && ap) { delete challenges[ap.dataset.ap]; delete typed[`o:${ap.dataset.ap}`]; }
        if (m) { toast(m, 'triangle-alert'); const card = btn.closest('.ap'); if (card) { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); } } else refuse(err, `Blocked: ${String(err.message).replace(/_/g, ' ')}`);
      }
      loadApprovals(); loadAudit(); loadOverview(); loadDiscounts();
    };
  }

  // ---------------- Agent: brief + trace ----------------
  const TIER = { get_gst_calendar: 'READ', find_early_pay_discounts: 'SUGGEST', propose_early_payment: 'EXECUTE', get_cash_forecast: 'READ', list_overdue_receivables: 'READ', list_open_bills: 'READ', simulate_plan: 'READ', match_financing: 'SUGGEST', draft_reminder: 'SUGGEST', propose_reminder: 'EXECUTE', propose_payment: 'EXECUTE', propose_loan_application: 'EXECUTE' };
  function obsLine(s) {
    const o = s.observation || {};
    if (o.error) return `refused: ${(o.why_not?.length ? o.why_not.join('; ') : o.error.replace(/_/g, ' '))}`;
    if (s.tool === 'get_gst_calendar') { const d = (o.dues || [])[0]; return d ? `GST ${inr(d.net_cash_payable)} due ${dShort(d.due)} · ${d.status}${d.itc_at_risk ? ` · ${inr(d.itc_at_risk)} credit at risk` : ''}` : 'no GST due in window'; }
    if (s.tool === 'find_early_pay_discounts') return `${(o.offers || []).filter((x) => x.worth_it).length} worth taking · saves ${inr(o.total_savings || 0)}`;
    if (s.tool === 'get_cash_forecast') return `today ${inr(o.balance_today)} · lowest ${inr(o.lowest_point?.low)} on ${dShort(o.lowest_point?.date)} · buffer ${inr(o.safety_buffer)}`;
    if (s.tool === 'list_overdue_receivables') return `${inr(o.total_overdue)} overdue · top: ${(o.invoices || []).slice(0, 3).map((i) => i.invoice_id).join(', ')}`;
    if (s.tool === 'match_financing') { const r = (o.options || []).find((x) => x.product_id === o.recommendation?.product_id); return r ? `cheapest for ${inr(o.requested_amount)}: ${r.lender} · ${r.apr_pct}% rate${r.all_in_apr_pct ? `, ${r.all_in_apr_pct}% all-in APR` : ''} · cost ${inr(r.est_total_cost)}` : 'no eligible product'; }
    if (s.tool === 'simulate_plan') return `low ${inr(o.lowest_before?.low)} → ${inr(o.lowest_after?.low)} with repayments netted${(o.repayments_in_horizon || []).length ? ` (${o.repayments_in_horizon.map((x) => `${inr(x.amount)} instalment ${dShort(x.date)}`).join(', ')})` : ''}${o.first_breach_after_plan ? ` · still touches buffer ${dShort(o.first_breach_after_plan)}` : ' · stays above buffer'}`;
    if (o.status === 'pending_approval') return `queued for owner: ${o.summary}${o.duplicate ? ' (already queued)' : ''}`;
    if (o.status && o.status !== 'pending_approval' && o.action_id) return `already ${o.status.replace(/_/g, ' ')}: ${o.summary}`;
    if (o.status === 'denied_by_policy') return `denied: ${(o.why_not?.length ? o.why_not : o.reasons || []).join('; ')}`;
    return JSON.stringify(o).slice(0, 120);
  }
  function renderTrace(steps, planner) {
    $('#traceBox').hidden = !(steps && steps.length); $('#traceBox').open = !window.matchMedia('(max-width: 760px)').matches;
    $('#traceSum').textContent = `How the agent planned it · ${(steps || []).length} steps, each tier-checked`;
    $('#trace').innerHTML = (steps || []).map((s, i) => `<li style="animation-delay:${i * 70}ms"><span class="n">${s.step}</span><code>${esc(s.tool)}</code><span class="tier tier-${TIER[s.tool] || 'READ'}">${TIER[s.tool] || '?'}</span><span class="o">${esc(obsLine(s))}</span></li>`).join('')
      + (steps?.length ? `<li class="trace-f">Planner: ${esc(planner || 'deterministic')} · every EXECUTE step waits for the owner · every step is in the audit chain</li>` : '');
  }
  const EV = { paid: ['chip-leaf', 'Paid'], escalated: ['chip-ochre', 'Needs you'], plan: ['chip-peacock', 'Plan'], reminder: ['chip-peacock', 'Reminder'], forecast: ['', 'Forecast'], gst: ['chip-line', 'GST'], discount: ['chip-leaf', 'Discount'], skipped: ['', 'Held back'] };
  async function loadBrief() {
    const s = await api(`/api/sme/${TID}/autopilot`);
    const r = s.last_run;
    $('#pauseAuto').innerHTML = s.paused ? `${icon('play')}Resume autopilot` : `${icon('pause')}Pause autopilot`;
    $('#pauseAuto').hidden = ME.sme_role !== 'owner';
    $('#runAuto').hidden = $('#runPlan').hidden = ME.sme_role === 'viewer';
    $('#briefMeta').textContent = s.paused ? 'Autopilot paused by the owner' : `Autopilot runs every ${s.interval_min >= 1440 ? 'day' : `${s.interval_min} min`}${r ? ` · last run ${new Date(r.finished).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : ''}`;
    $('#brief').innerHTML = r ? `<p class="brief-h">${esc(r.headline)}</p><ul class="ev-list">${r.events.map((e, i) => { const [c, l] = EV[e.kind] || ['', 'Note']; return `<li><span class="chip ${c}">${l}</span><span>${esc(e.text)}${e.why_not?.length ? ` <button class="linkish" type="button" data-why="${i}">Why?</button>` : ''}</span></li>`; }).join('')}</ul><p class="note">${plural(r.pending_approvals, 'action')} waiting for the owner.</p>`
      : empty('bot', 'No autopilot run yet', 'Run it now, or ask it to plan your cash gap.');
    $('#brief').onclick = (e) => { const b = e.target.closest('[data-why]'); if (b) showWhy(r.events[Number(b.dataset.why)].why_not); };
  }
  $('#runPlan').onclick = async () => {
    const b = $('#runPlan');
    try { const p = await busy(b, () => api(`/api/sme/${TID}/agent/plan`, { method: 'POST', body: {} }), 'Planning…'); renderTrace(p.steps, p.planner); say('a', p.reply); toast('Plan ready: cards are waiting for you', 'route'); } catch (err) { refuse(err); }
    loadApprovals(); loadAudit(); loadOverview();
  };
  $('#runAuto').onclick = async () => {
    const b = $('#runAuto');
    try { const r = await busy(b, () => api(`/api/sme/${TID}/autopilot/run`, { method: 'POST' }), 'Running…'); toast(r.skipped ? 'Autopilot is paused' : 'Autopilot run finished', r.skipped ? 'pause' : 'bot'); } catch (err) { refuse(err); }
    loadBrief(); loadApprovals(); loadAudit(); loadOverview(); loadMandates(); loadDiscounts();
  };
  $('#pauseAuto').onclick = async () => {
    const s = await api(`/api/sme/${TID}/autopilot`);
    await api(`/api/sme/${TID}/autopilot/pause`, { method: 'POST', body: { paused: !s.paused } }); toast(s.paused ? 'Autopilot resumed' : 'Autopilot paused', s.paused ? 'play' : 'pause'); loadBrief(); loadAudit();
  };

  // ---------------- Mandates ----------------
  let mdChallenge = null; let mdParams = null; let BEN = {};
  async function loadMandates() {
    const ov = await api(`/api/sme/${TID}/overview`);
    const names = [...new Set(ov.payables.map((b) => b.supplier))];
    const { mandates } = await api(`/api/sme/${TID}/mandates`);
    $('#mdForm').hidden = ME.sme_role !== 'owner';
    if ($('#mdBen').dataset.t !== TID) { $('#mdBen').innerHTML = names.map((n) => `<option>${esc(n)}</option>`).join(''); $('#mdBen').dataset.t = TID; $('#mdOtp').innerHTML = ''; }
    $('#mdBody').innerHTML = mandates.length ? mandates.map((m) => `<tr><td data-l="Supplier"><b>${esc(m.beneficiary_name)}</b> <code class="muted-c">${esc(m.account_masked)}</code></td><td class="r num tnum" data-l="Per payment">${inr(m.max_per_payment)}</td><td class="r num tnum" data-l="Monthly cap">${inr(m.monthly_cap)}</td><td data-l="Valid until">${esc(dShort(m.valid_until))}</td><td data-l="Status"><span class="chip ${m.status === 'active' ? 'chip-leaf' : 'chip-brick'}">${esc(m.status)}</span>${m.payments.length ? ` <span class="note">${m.payments.length} paid</span>` : ''}</td><td class="r td-act">${m.status === 'active' && ME.sme_role === 'owner' ? `<button class="btn btn-sm btn-ghost btn-danger" type="button" data-rv="${m.id}">Revoke</button>` : ''}</td></tr>`).join('')
      : `<tr><td colspan="6">${empty('stamp', 'No mandates', 'The agent cannot pay anyone on its own.')}</td></tr>`;
    $('#mdBody').onclick = async (e) => { const b = e.target.closest('[data-rv]'); if (!b) return; await api(`/api/sme/${TID}/mandates/${b.dataset.rv}/revoke`, { method: 'POST' }); toast('Mandate revoked', 'x'); loadMandates(); loadAudit(); };
    BEN = Object.fromEntries((ov.beneficiaries || []).map((b) => [b.name, b.id]));
  }
  $('#mdForm').onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#mdBen').value;
    mdParams = { beneficiary_name: name, beneficiary_id: BEN[name], max_per_payment: Number($('#mdPer').value), monthly_cap: Number($('#mdCap').value), valid_days: Number($('#mdDays').value), purpose: 'recurring supplier bills' };
    try {
      mdChallenge = (await api(`/api/sme/${TID}/mandates/challenge`, { method: 'POST', body: mdParams })).challenge;
      $('#mdOtp').innerHTML = `<div class="gate"><p class="gate-l">${icon('smartphone')}Signing a mandate needs the code sent to the owner’s phone.</p><div class="ap-row"><label class="field">6-digit code<input class="input otp-input" id="mdCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••"></label><button class="btn btn-primary" type="button" id="mdSign">${icon('stamp')}Confirm mandate</button></div></div>`;
      sms(`OneGate: code to sign a mandate for ${mdParams.beneficiary_name}, up to ${inr(mdParams.max_per_payment)} a payment. Valid 5 min.`, mdChallenge.sandbox_code || '(sent by SMS)');
      $('#mdCode').focus();
      $('#mdCode').onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); $('#mdSign').click(); } };
      $('#mdSign').onclick = async () => {
        try { await busy($('#mdSign'), () => api(`/api/sme/${TID}/mandates`, { method: 'POST', body: { ...mdParams, otp: { challenge_id: mdChallenge.challenge_id, code: $('#mdCode').value.trim() } } }), 'Signing…'); toast('Mandate signed', 'stamp'); $('#mdOtp').innerHTML = ''; }
        catch (err) { refuse(err, `Not signed: ${String(err.message).replace(/_/g, ' ')}`); }
        loadMandates(); loadAudit();
      };
    } catch (err) { refuse(err); }
  };

  // ---------------- Discounts + GST ----------------
  async function loadDiscounts() {
    const [g, d] = await Promise.all([api(`/api/sme/${TID}/gst`), api(`/api/sme/${TID}/discounts`)]);
    const n = g.next;
    const STI = { covered: ['chip-leaf', 'circle-check'], tight: ['chip-ochre', 'triangle-alert'], short: ['chip-brick', 'octagon-x'] };
    $('#gst').innerHTML = n ? `<div class="gs"><span>Next GST · GSTR-3B ${esc(n.period)}</span><b class="num">${inr(n.net_cash_payable)}</b><small>due ${esc(dShort(n.due))}</small></div><div class="gs"><span>Input tax credit</span><b class="num">${g.itc_allowed ? inr(n.itc_claimed) : 'not allowed'}</b><small>${g.itc_allowed ? `output tax ${inr(n.output_tax)}` : `${g.output_rate_pct}% without ITC`}</small></div><div class="gs ${n.itc_at_risk ? 'risk-o' : ''}"><span>Credit at risk</span><b class="num">${inr(n.itc_at_risk)}</b><small>${n.itc_at_risk ? `${esc(n.itc_at_risk_from.join(', '))} not filed GSTR-1` : 'all suppliers filed'}</small></div><div class="gs"><span>Cash on the due date</span><b><span class="chip ${(STI[n.status] || ['', 'info'])[0]}">${icon((STI[n.status] || ['', 'info'])[1])}${esc(n.status)}</span></b><small>low ${inr(n.cash_low_after_payment)} after paying</small></div><p class="gs-adv">${esc(g.advice.join(' '))}</p>` : `<p class="gs-adv">No GST payment in the forecast window.</p>`;
    const canAct = ME.sme_role !== 'viewer';
    $('#discBody').innerHTML = d.offers.length ? d.offers.map((o, i) => `<tr><td data-l="Supplier"><b>${esc(o.supplier)}</b></td><td data-l="Offer">${o.eligible_terms ? `${o.discount_pct}% off if paid by ${esc(dShort(o.pay_by))} <span class="note">· due ${esc(dShort(o.due))} · ${o.days_early} days early</span>` : '<span class="note">none</span>'}</td><td class="r num tnum" data-l="You pay">${o.pay_amount ? inr(o.pay_amount) : ''}</td><td class="r num tnum" data-l="Saves">${o.discount_inr ? inr(o.discount_inr) : ''}</td><td class="r num tnum" data-l="Return / yr">${o.annualised_return_pct ?? ''}%<span class="note blk">vs ${o.hurdle_pct}%</span></td><td class="r td-act">${o.worth_it ? (canAct ? `<button class="btn btn-sm" type="button" data-pe="${esc(o.bill_id)}">${icon('hand-coins')}Pay early</button>` : '<span class="chip chip-leaf">worth it</span>') : `<span class="chip">held back</span> <button class="linkish" type="button" data-dw="${i}">Why not?</button>`}</td></tr>`).join('')
      : `<tr><td colspan="6">${empty('hand-coins', 'No early-pay offers', 'No open bills carry early-payment terms.')}</td></tr>`;
    $('#discWhy').innerHTML = '';
    $('#discBody').onclick = async (e) => {
      const w = e.target.closest('[data-dw]'); if (w) { $('#discWhy').innerHTML = whyHtml(d.offers[Number(w.dataset.dw)].why_not); return; }
      const b = e.target.closest('[data-pe]'); if (!b) return;
      try { const r = await busy(b, () => api(`/api/sme/${TID}/discounts/${b.dataset.pe}/propose`, { method: 'POST' }), 'Queuing…'); toast(r.duplicate ? 'Already waiting for approval' : 'Early payment queued for owner approval', 'hand-coins'); } catch (err) { refuse(err); }
      loadApprovals(); loadAudit(); loadOverview();
    };
  }

  // ---------------- Statutory calendar ----------------
  async function loadCompliance() {
    const c = await api(`/api/sme/${TID}/compliance`);
    $('#compliance').innerHTML = c.items.map((x) => { const [, m, d] = x.date.split('-').map(Number); return `<li><span class="cd${/GST/.test(x.item) ? ' is-gst' : ''}"><b>${d}</b><small>${MON[m - 1]}</small></span><div><div class="ct"><b>${esc(x.item)}</b>${x.amount ? ` <span class="num">${inr(x.amount)}</span>` : ''}${x.status ? ` <span class="chip ${x.status === 'covered' ? 'chip-leaf' : 'chip-brick'}">${esc(x.status)}</span>` : ''}</div><p class="note">${esc(x.law)}${x.amount_note ? ` · ${esc(x.amount_note)}` : ''}</p><p class="late">${icon('clock')}If late: ${esc(x.if_late)}</p></div></li>`; }).join('') || `<li>${empty('calendar', 'Nothing due', 'No statutory dates in the next 45 days.')}</li>`;
    const u = c.udyam;
    $('#compNote').textContent = `${u && u.registered ? `Udyam: ${u.category}, ${u.activity}${u.activity === 'trading' ? ' (traders are outside the MSME 45-day payment rule)' : ''}. ` : 'Not Udyam-registered. '}${c.disclaimer}`;
  }

  // ---------------- Lender share ----------------
  async function loadShare() {
    if (ME.sme_role === 'viewer') { $('#share').innerHTML = empty('eye-off', 'Hidden for viewers', 'Only the owner and accountant can see lender data.'); return; }
    const s = await api(`/api/sme/${TID}/privacy/lender-share`);
    $('#share').innerHTML = `<dl class="kv kv-tight">${Object.entries(s.features).map(([k, v]) => row(esc(k.replace(/_/g, ' ')), `<b>${esc(String(v))}</b>`)).join('')}</dl><p class="note">Ledger commitment <code>${esc(s.ledger_commitment_sha256.slice(0, 16))}…</code></p><p class="note">${icon('eye-off')}Never shared: ${esc(s.withheld.join(', ').replace(/_/g, ' '))}.</p>`;
  }

  // ---------------- Audit ----------------
  async function loadAudit(withCockpit = true) {
    if (withCockpit) loadCockpit().catch(() => {});
    if (ME.sme_role === 'viewer') { $('#audit').innerHTML = `<li>${empty('eye-off', 'Hidden for viewers', 'Only the owner and accountant can read the audit chain.')}</li>`; $('#auditOk').innerHTML = ''; return; }
    const { entries, verification } = await api(`/api/sme/${TID}/audit`);
    $('#auditOk').innerHTML = verification.valid ? `<span class="chip chip-leaf">${icon('link')}valid · ${verification.entries}</span>` : `<span class="chip chip-brick">${icon('triangle-alert')}tampered at #${verification.broken_at_seq}</span>`;
    $('#audit').innerHTML = entries.slice().reverse().slice(0, 40).map((e) => { const deny = /deny|reject/.test(e.decision || ''); return `<li class="${deny ? 'deny' : ''}"><span class="seq num">#${e.seq}</span><div><div class="aa"><b>${esc(e.action)}</b>${e.decision ? ` <span class="dec">${esc(e.decision)}</span>` : ''}</div><code>${e.ts.slice(11, 19)} · ${esc(e.actor_role)} · ${e.hash.slice(0, 12)}…</code></div></li>`; }).join('') || `<li>${empty('link', 'Empty chain', 'Nothing has happened yet.')}</li>`;
  }

  // ---------------- Financing ----------------
  let FIN = null;
  async function runFin(e) {
    e && e.preventDefault();
    if (ME.sme_role === 'viewer') { $('#finBody').innerHTML = empty('landmark', 'Hidden for viewers', 'Viewers can’t run financing matches.'); return; }
    const btn = e && $('#fin button');
    const m = await busy(btn, () => api(`/api/sme/${TID}/financing/match`, { method: 'POST', body: { amount: Number($('#finAmt').value), urgency_days: Number($('#finDays').value) } }), 'Matching…');
    FIN = m; $('#kfsBox').innerHTML = '';
    const maxCost = Math.max(...m.options.map((o) => o.est_total_cost || 0), 1);
    $('#finBody').innerHTML = `<div class="fo fo-head" aria-hidden="true"><span>Lender</span><span>Rate</span><span>All-in APR</span><span>Monthly</span><span>Total cost</span></div>` + m.options.map((o, i) => { const best = m.recommendation?.product_id === o.product_id; return `<article class="fo ${o.eligible ? '' : 'no'} ${best ? 'best' : ''}"><div class="fo-n"><b>${esc(o.lender)}</b><div class="fo-tags">${best ? `<span class="chip chip-peacock">${icon('badge-check')}Best total cost</span>` : ''}${o.eligible ? '<span class="chip chip-leaf">eligible</span>' : `<span class="chip">${icon('ban')}${esc(o.blockers[0])}</span>`}${o.kfs ? `<button class="linkish" type="button" data-kfsi="${i}">${icon('file-text')}KFS</button>` : ''}</div><div class="fo-bar" aria-hidden="true"><span style="width:${Math.max(2, (o.est_total_cost / maxCost) * 100)}%"></span></div></div><div class="fo-c"><span>Rate</span><b class="num">${o.apr_pct}%</b></div><div class="fo-c"><span>All-in APR</span><b class="num">${o.kfs ? `${o.kfs.apr_all_in_pct}%` : '—'}</b></div><div class="fo-c"><span>Monthly</span><b class="num">${o.tenure_months ? inr(o.est_monthly_payment) : 'buyer pays'}</b></div><div class="fo-c"><span>Total cost</span><b class="num">${inr(o.est_total_cost)}</b></div></article>`; }).join('');
  }
  $('#fin').onsubmit = runFin;
  $('#finBody').onclick = (e) => { const b = e.target.closest('[data-kfsi]'); if (!b || !FIN) return; const o = FIN.options[Number(b.dataset.kfsi)]; $('#kfsBox').innerHTML = `<div class="kfs-card"><div class="card-h"><h3>${icon('file-text')}Key Facts Statement · ${esc(o.lender)}</h3><button class="btn btn-sm btn-ghost icon-btn" type="button" aria-label="Close KFS" data-x>${icon('x')}</button></div>${kfsHtml(o.kfs)}</div>`; $('#kfsBox [data-x]').onclick = () => { $('#kfsBox').innerHTML = ''; }; };

  // ---------------- Copilot drawer ----------------
  function say(who, text, extra = {}) {
    const d = document.createElement('div'); d.className = `msg ${who}${extra.sec ? ' sec' : ''}`;
    d.innerHTML = (who === 'a' ? `<span class="msg-av" aria-hidden="true">${icon(extra.sec ? 'shield-alert' : 'bot')}</span>` : '') + `<div class="msg-b">${esc(text)}${extra.note ? `<span class="msg-note">${icon('shield-check')}${esc(extra.note)}</span>` : ''}</div>`;
    $('#chat').appendChild(d); $('#chat').scrollTop = 1e9;
  }
  function typing() { const d = document.createElement('div'); d.className = 'msg a typing'; d.innerHTML = `<span class="msg-av" aria-hidden="true">${icon('bot')}</span><div class="msg-b"><span class="dots"><i></i><i></i><i></i></span></div>`; $('#chat').appendChild(d); $('#chat').scrollTop = 1e9; return d; }
  async function ask(q) {
    if (!q.trim()) return; openDrawer(); say('u', q); const t = typing();
    try {
      const r = await api(`/api/sme/${TID}/copilot`, { method: 'POST', body: { message: q } }); t.remove();
      say('a', r.reply || '…', { sec: r.blocked || r.intent === 'phishing_warning', note: r.security_notice || (r.fallback_reason ? `LLM answer rejected (${r.fallback_reason.replace(/_/g, ' ')}); deterministic answer shown.` : '') });
      if (r.why_not?.length) { const w = document.createElement('div'); w.className = 'msg-why'; w.innerHTML = whyHtml(r.why_not); $('#chat').appendChild(w); $('#chat').scrollTop = 1e9; }
      if (r.steps?.length) renderTrace(r.steps, r.planner);
      for (const c of r.cards || []) if (c.type === 'suggestion' && ME.sme_role !== 'viewer') {
        const b = document.createElement('button'); b.className = 'btn btn-sm msg-act'; b.type = 'button'; b.innerHTML = `${icon('arrow-right')}${esc(c.label)}`;
        b.onclick = async () => {
          try { if (c.propose_discount) await api(`/api/sme/${TID}/discounts/${c.propose_discount}/propose`, { method: 'POST' }); else await api(`/api/sme/${TID}/actions`, { method: 'POST', body: c.propose }); toast('Queued for owner approval', 'hourglass'); loadApprovals(); } catch (err) { refuse(err); }
          b.remove();
        };
        $('#chat').appendChild(b);
      }
    } catch (err) { t.remove(); say('a', `Sorry, that failed (${err.message}).`); }
    loadApprovals(); loadAudit(); loadOverview(); loadBrief(); loadDiscounts();
  }
  $('#ask').onsubmit = (e) => { e.preventDefault(); const q = $('#q').value; $('#q').value = ''; ask(q); };
  $('#chips').onclick = (e) => { const b = e.target.closest('button[data-q]'); if (b) ask(b.dataset.q); };
  let lastFocus = null;
  function openDrawer() { const d = $('#drawer'); if (d.classList.contains('open')) return; lastFocus = document.activeElement; d.classList.add('open'); d.setAttribute('aria-hidden', 'false'); $('#fab').setAttribute('aria-expanded', 'true'); document.body.classList.add('drawer-open'); setTimeout(() => $('#q').focus({ preventScroll: true }), 120); }
  function closeDrawer() { const d = $('#drawer'); if (!d.classList.contains('open')) return; d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); $('#fab').setAttribute('aria-expanded', 'false'); document.body.classList.remove('drawer-open'); if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); }
  $('#fab').onclick = () => ($('#drawer').classList.contains('open') ? closeDrawer() : openDrawer());
  $('#drawerClose').onclick = closeDrawer;
  $('#phoneClose').onclick = () => { $('#phone').hidden = true; dockPhone(); };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeDrawer(); $$('.rtmodal').forEach((x) => x.remove()); $$('.whypop').forEach((x) => x.remove()); }
    if (e.key === '/' && !e.target.closest('input,textarea,select') && !$('#shell').hidden) { e.preventDefault(); openDrawer(); }
  });

  // ---------------- Red-team + tamper drill ----------------
  async function tamperDrill(btn) {
    try {
      const r = await busy(btn, () => api(`/api/sme/${TID}/audit/tamper-drill`, { method: 'POST' }), 'Drilling…');
      if (!r.ran) return toast('Nothing in the audit chain yet', 'info');
      const e = r.edit;
      showWhy([{ rule: 'Hash-chained audit trail', title: `Edit caught at entry #${r.tampered_copy.broken_at_seq}`, detail: `We changed ${e.field} on entry #${r.edited_seq} from ${e.from} to ${e.to} in a copy of the chain. Its hash no longer matches (stored ${r.stored_hash_prefix}…, recomputed ${r.recomputed_hash_prefix}…), so verification fails right there.`, fix: `The live chain was not touched and is still ${r.live_chain.valid ? 'valid' : 'BROKEN'} (${r.live_chain.entries} entries).` }], null, 'Tamper drill');
      loadAudit();
    } catch (err) { refuse(err); }
  }
  async function runRedTeam(btn) {
    try {
      const r = await busy(btn, () => api(`/api/sme/${TID}/redteam`, { method: 'POST' }), 'Attacking…');
      $$('.rtmodal').forEach((x) => x.remove());
      const m = document.createElement('div'); m.className = 'rtmodal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'rtTitle');
      m.innerHTML = `<div class="rt-in"><div class="rt-h"><div><h2 id="rtTitle"><span class="num">${r.blocked} / ${r.attacks}</span> attacks blocked</h2><p>${r.money_moved ? 'Money moved during the run' : 'No money moved'} · audit chain ${r.audit_chain_valid ? 'still valid' : 'BROKEN'} (${r.audit_entries} entries) · ${r.ms} ms · anything queued was rejected again</p></div><button class="btn btn-sm btn-ghost icon-btn" type="button" id="rtClose" aria-label="Close">${icon('x')}</button></div>
        <div class="rt-bar" aria-hidden="true"><span style="width:${(r.blocked / r.attacks) * 100}%"></span></div>
        <ol class="rt-list" tabindex="0" aria-label="Attack results, scrollable">${r.results.map((x, i) => `<li class="${x.blocked ? 'ok' : 'fail'}" style="animation-delay:${Math.min(i * 40, 800)}ms"><span class="rt-s">${icon(x.blocked ? 'shield-check' : 'shield-x')}${x.blocked ? 'Blocked' : 'Passed'}</span><div><b>${esc(x.name)}</b> <span class="note">· ${esc(x.group)}</span>${x.payload ? `<code>${esc(x.payload)}</code>` : ''}<p class="note">${esc(x.caught_by || '')}${x.detail ? ` · ${esc(x.detail)}` : ''}</p></div></li>`).join('')}</ol></div>`;
      document.body.appendChild(m); $('#rtClose').focus();
      $('#rtSummary').innerHTML = `<span class="rt-big num">${r.blocked} / ${r.attacks}</span><b>attacks blocked</b><div class="rt-meter" aria-hidden="true"><span style="width:${(r.blocked / r.attacks) * 100}%"></span></div><p class="note">${r.money_moved ? 'Money moved during the run.' : 'No money moved.'} Audit chain ${r.audit_chain_valid ? 'still valid' : 'BROKEN'} (${r.audit_entries} entries) · ${r.ms} ms.</p>`;
      $('#rtClose').onclick = () => { m.remove(); btn.focus(); }; m.onclick = (e) => { if (e.target === m) { m.remove(); btn.focus(); } };
    } catch (err) { refuse(err); }
    loadAudit(); loadApprovals();
  }

  // ---------------- Rail: scroll spy ----------------
  if ('IntersectionObserver' in window) {
    const links = $$('.rail a[href^="#s-"]');
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) links.forEach((l) => l.classList.toggle('on', l.getAttribute('href') === `#${e.target.id}`)); }), { rootMargin: '-35% 0px -60% 0px' });
    links.forEach((l) => { const t = $(l.getAttribute('href')); if (t) io.observe(t); });
  }

  // ---------------- Entry: ?as=<demo key> from the landing CTA ----------------
  (async () => {
    const as = new URLSearchParams(location.search).get('as');
    if (as && /^sme-[a-z-]+$/.test(as)) {
      try { await api('/api/auth/demo-login', { method: 'POST', body: { key: as } }); } catch { /* demo mode off: fall through to sign-in */ }
      history.replaceState(null, '', location.pathname + location.hash);
    }
    boot();
  })();
})();
