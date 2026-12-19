// OneGate SME · v2 cockpit. Plain JS, talks only to /api/sme (tenant-scoped cookie session),
// exactly the same endpoints and request bodies as the classic dashboard (frontend/sme.js).
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const inr = (n) => (Number(n) < 0 ? '−' : '') + '₹' + Math.abs(Math.round(Number(n) || 0)).toLocaleString('en-IN');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (n, cls = 'ic ic-sm') => `<svg class="${cls}" aria-hidden="true"><use href="/v2/icons.svg#i-${n}"/></svg>`;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dShort = (iso) => { if (!iso) return ''; const [, m, d] = String(iso).slice(0, 10).split('-').map(Number); return `${d}\u00a0${MON[m - 1]}`; };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  let ME = null; let TID = null;

  async function api(path, opts = {}) {
    const r = await fetch(path, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || r.statusText), { status: r.status, data });
    return data;
  }

  // ---------------- Feedback: toasts, why-not cards, sms ----------------
  // Plain-language layer (js/plain.js): plain words first, technical text behind "Show details".
  const P = window.Plain; const term = P.term; const more = P.more;
  const txt = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent; };
  const CHAT_EMPTY = `<div class="chat-empty" id="chatEmpty"><b>Ask about your money in your own words.</b><p>Or tap a question below. Answers come in plain English first. Tap “Show details” under an answer for the exact figures.</p></div>`;
  const paras = (s) => String(s || '').split('\n').filter(Boolean).map((l) => `<span class="pl-line">${esc(l)}</span>`).join('');
  function toast(t, ic = 'check') {
    const d = document.createElement('div'); d.className = 'toast'; d.innerHTML = `${icon(ic)}<span>${esc(t)}</span>`;
    $('#toasts').appendChild(d); setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 200); }, 3400);
  }
  let whyN = 0;
  const whyHtml = (list, key) => P.whyHtml(list, key || `w${++whyN}`);
  function showWhy(list, fallback, head, html) {
    if (!html && (!list || !list.length)) return toast(fallback || 'That isn’t allowed. Nothing was changed.', 'ban');
    $$('.whypop').forEach((x) => x.remove());
    const d = document.createElement('div'); d.className = 'whypop'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', head || 'Why not?');
    d.innerHTML = `<div class="whypop-h"><span>${icon('info')}${esc(head || 'Why not?')}</span><button class="btn btn-sm btn-ghost icon-btn" type="button" aria-label="Close">${icon('x')}</button></div>${html || whyHtml(list, 'pop')}`;
    d.querySelector('button').onclick = () => d.remove();
    document.body.appendChild(d); d.querySelector('button').focus({ preventScroll: true });
    let t = setTimeout(() => d.remove(), 12000);
    d.addEventListener('focusin', () => clearTimeout(t)); d.addEventListener('mouseenter', () => clearTimeout(t));
    d.addEventListener('mouseleave', () => { clearTimeout(t); t = setTimeout(() => d.remove(), 8000); });
  }
  const refuse = (err, fallback) => showWhy(err.data?.why_not, fallback || 'That isn’t allowed. Nothing was changed.');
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
  const smsEmpty = () => { $('#sms').innerHTML = '<p class="sms-empty">Codes to approve payments, loans and auto-pay arrive here, never on the card itself.</p>'; };
  const busy = async (btn, fn, label) => {
    if (!btn) return fn(); const html = btn.innerHTML; btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    btn.innerHTML = `<svg class="ic ic-sm spin" aria-hidden="true"><use href="/v2/icons.svg#i-loader-circle"/></svg>${esc(label || 'Working…')}`;
    try { return await fn(); } finally { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = html; }
  };
  const empty = (ic, title, text) => `<div class="empty">${emptyArt(ic)}<b>${esc(title)}</b><p>${esc(text)}</p></div>`;
  const emptyArt = (ic) => `<svg class="empty-art" viewBox="0 0 64 48" aria-hidden="true"><rect class="ea-frame" x="6" y="8" width="52" height="34" rx="7"/><path class="ea-rule" d="M6 18h52"/><circle class="ea-dot" cx="13" cy="13" r="1.6"/><circle class="ea-dot" cx="18" cy="13" r="1.6"/><g class="ea-ic" transform="translate(24 22)"><svg width="16" height="16" viewBox="0 0 24 24"><use href="/v2/icons.svg#i-${ic}"/></svg></g></svg>`;
  // Error state for a panel whose request failed: says what broke and offers a retry (never a blank or a fake number).
  const errorHtml = (what, err) => `<div class="error-state" role="alert">${icon('circle-alert', 'ic')}<div><b>We couldn’t load ${esc(what)}</b><span>Nothing was changed. Press Retry to try again.</span>${more(`err:${what}`, esc(err && err.status ? `The server answered ${err.status}.` : 'The request did not finish.'))}<button class="btn btn-sm" type="button" data-retry>${icon('rotate-ccw')}Retry</button></div></div>`;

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
    $('#bizName').textContent = ME.tenant_name; $('#bizSector').textContent = `${ROLE[ME.sme_role] || ME.sme_role} · practice data`;
    $('#bizIc').innerHTML = icon(b.ic, 'ic');
    document.body.dataset.role = ME.sme_role;
    $('#fab').hidden = false; $('#guard').hidden = false; $('#phone').hidden = true; dockPhone(); smsEmpty();
    $('#chat').innerHTML = CHAT_EMPTY; $('#trace').innerHTML = ''; $('#traceBox').hidden = true; WI = null; RW = null; lastPlanKey = null; CK = null; OV = null; RV = null;
    $('#finAmt').value = $('#finAmt').defaultValue; $('#finDays').value = $('#finDays').defaultValue; $('#kfsBox').innerHTML = ''; FIN = null;
    Object.keys(typed).forEach((k) => delete typed[k]); Object.keys(challenges).forEach((k) => delete challenges[k]); Object.keys(kfsTicked).forEach((k) => delete kfsTicked[k]);
    ['#wiDelay', '#wiSales', '#wiSup', '#wiOne'].forEach((id) => { $(id).value = 0; }); wiIdle(); $('#wiReset').hidden = true;
    say('a', `Hi, I’m your OneGate assistant for ${ME.tenant_name}. I can look at your books and suggest what to do. Anything that moves money or emails a customer waits for ${ME.sme_role === 'owner' ? 'your' : 'the owner’s'} OK.`);
    if (window.matchMedia('(max-width: 760px)').matches) $('#briefBox').open = false;
    loadRoles();
    const PANELS = [[loadCockpit, '#runwaySteps', 'your cash outlook'], [loadOverview, '#kpis', 'your key numbers'], [loadForecast, '#alerts', 'the forecast'], [loadReceivables, '#ageing', 'who owes you'], [loadApprovals, '#approvals', 'what’s waiting for you'], [() => loadAudit(false), '#audit', 'the activity record'], [runFin, '#finBody', 'ways to borrow'], [loadBrief, '#brief', 'the autopilot’s notes'], [loadMandates, '#mdOtp', 'auto-pay permissions'], [loadShare, '#share', 'what lenders see'], [loadDiscounts, '#gst', 'GST and discounts'], [loadCompliance, '#compliance', 'tax dates']];
    const run = ([fn, sel, what]) => fn().then(() => { $(sel)?.closest('section')?.classList.remove('is-error'); }).catch((err) => { const el = $(sel); if (!el) return; el.closest('section')?.classList.add('is-error'); el.innerHTML = el.tagName === 'OL' || el.tagName === 'UL' ? `<li>${errorHtml(what, err)}</li>` : errorHtml(what, err); const r = el.querySelector('[data-retry]'); if (r) r.onclick = () => run([fn, sel, what]); });
    await Promise.allSettled(PANELS.map(run));
    // Approval cards read names, amounts and dates from the other panels: draw them again once everything has loaded.
    loadApprovals().catch(() => {});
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
  let RW = null; let lastPlanKey = null; let CK = null;
  const KIND = { held_back: 'Held back', injection: 'Trick ignored', denied: 'Stopped' };
  async function loadCockpit() {
    const c = await api(`/api/sme/${TID}/cockpit`); CK = c;
    const r = c.runway; const p = r.plan;
    const breach = r.lowest_unmitigated.low < r.safety_buffer;
    const fixed = !p.still_breaches_on;
    const queued = p.reminders || p.borrow_amount;
    const nLines = (p.financing_lines || []).length || (p.borrow_amount ? 1 : 0);
    const waiting = p.waiting ?? (p.reminders + nLines);
    const done = (p.reminders_sent || 0) + Math.max(0, nLines - (p.loans_waiting ?? (p.loan_status === 'waiting' ? nLines : 0)));
    const buf = inr(r.safety_buffer); const bufT = term('buffer', 'safety buffer');
    $('#rwTitle').textContent = !breach ? 'You have enough cash for the next 45 days'
      : queued ? (fixed ? (waiting ? `Say yes to ${done ? plural(waiting, 'more step') : plural(waiting, 'step')} and you won’t run short` : 'Plan approved: you won’t run short') : 'The plan helps, but you could still run short')
      : `You could run short of cash from ${dShort(r.first_breach)}`;
    $('#rwSub').innerHTML = !breach ? `Even if customers pay late, your cash stays above your ${bufT} of <b class="num">${buf}</b>.`
      : !queued ? `If customers pay late, your cash drops below your ${bufT} of <b class="num">${buf}</b>. Press “Plan my cash gap” and the assistant will suggest how to fix it.`
        : !fixed ? `Even with the plan, cash drops below your ${bufT} of <b class="num">${buf}</b> on ${dShort(p.still_breaches_on)}.`
          : waiting ? `These steps keep your cash above your ${bufT} of <b class="num">${buf}</b>. Nothing happens until you say yes.`
            : `Your cash now stays above your ${bufT} of <b class="num">${buf}</b>, even after loan repayments.`;
    const planVal = queued ? [p.reminders ? plural(p.reminders, 'payment reminder') : '', ...((p.financing_lines || []).length ? p.financing_lines.map((l) => (l.avg_tenor_days != null ? `${inr(l.amount)} of invoices sold early` : `${inr(l.amount)} short loan`)) : [p.borrow_amount ? `${inr(p.borrow_amount)} short loan` : ''])].filter(Boolean) : [];
    const planSub = queued ? (done ? `${done} done · ${waiting ? `${waiting} waiting for you` : 'nothing left to approve'}` : 'each one needs your OK') : (breach ? 'Press “Plan my cash gap”' : 'Autopilot keeps watching');
    let stN = 0;
    const st = (cls, ic, label, val, sub, extra = '') => `<li class="st ${cls}">${extra}<span class="st-l"><span class="st-i" aria-hidden="true">${++stN}</span>${icon(ic)}${label}</span><span class="st-v num">${val}</span><span class="st-s">${sub}</span></li>`;
    $('#runwaySteps').innerHTML =
      st(breach ? 'bad' : 'good', breach ? 'trending-down' : 'trending-up', 'Lowest cash if nothing changes', inr(r.lowest_unmitigated.low), `on ${dShort(r.lowest_unmitigated.date)} · safety buffer ${buf}`)
      + st('plan', 'route', done ? 'Your plan' : 'Plan waiting for you', planVal.length ? planVal.map((x) => `<span>${esc(x)}</span>`).join('') : (breach ? 'Nothing planned yet' : 'Nothing needed'), planSub)
      + st(queued ? (fixed ? 'good' : 'warn') : 'muted', 'shield-check', waiting || !queued ? 'Lowest cash if you say yes' : 'Lowest cash with the plan', queued ? inr(p.lowest_after.low) : '—', queued ? (fixed ? 'above your safety buffer, even after loan repayments' : `still below your safety buffer on ${dShort(p.still_breaches_on)}`) : '');
    // Technical view of the same runway, for the accountant (exact API terms, collapsed).
    const fl = (p.financing_lines || []).map((l) => `<li><code>${esc(l.product_id)}</code> ${inr(l.amount)}${l.avg_tenor_days != null ? ` face value, avg tenor ${l.avg_tenor_days} days` : ''}, disbursal ${esc(l.disbursal_date)}, cost ${inr(l.cost)}, ${l.all_in_apr_pct}% all-in APR${l.instalment ? `, instalment ${inr(l.instalment)}` : ''}</li>`).join('');
    const rep = (p.repayments_in_horizon || []).map((x) => `<li>${esc(x.kind)} ${inr(x.amount)} on ${esc(x.date)} (<code>${esc(x.source)}</code>), netted</li>`).join('');
    const inf = (p.expected_inflows || []).map((x) => `<li>${esc(x.kind.replace(/_/g, ' '))} ${inr(x.amount)} on ${esc(x.date)} (<code>${esc(x.source)}</code>)</li>`).join('');
    $('#rwTech').innerHTML = more('rw-tech', `<dl class="kv kv-tech">${row('Scenario', 'pessimistic path (scenario low vs calibrated band, lower of the two)')}${row('Safety buffer', inr(r.safety_buffer))}${row('First breach', esc(r.first_breach || 'none'))}${row('Low, unmitigated', `${inr(r.lowest_unmitigated.low)} on ${esc(r.lowest_unmitigated.date)}`)}${queued ? row('Low after plan', `${inr(p.lowest_after.low)} on ${esc(p.lowest_after.date)}, repayments netted${p.still_breaches_on ? `; still breaches ${esc(p.still_breaches_on)}` : ''}`) : ''}</dl>${fl ? `<p class="note">Financing lines</p><ul class="tech-ul">${fl}</ul>` : ''}${rep ? `<p class="note">Repayments in horizon</p><ul class="tech-ul">${rep}</ul>` : ''}${inf ? `<p class="note">Expected inflows</p><ul class="tech-ul">${inf}</ul>` : ''}`, 'For your accountant');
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
      svg.setAttribute('aria-label', `Lowest cash over the next 45 days. Without the plan: ${inr(r.lowest_unmitigated.low)} on ${dShort(r.lowest_unmitigated.date)}.${queued ? ` With the plan: ${inr(p.lowest_after.low)} on ${dShort(p.lowest_after.date)}.` : ''} Safety buffer ${inr(r.safety_buffer)}.`);
    }
    const ap = c.autopilot;
    $('#apPill').hidden = false; $('#apPill').className = `ap-pill ${ap.paused ? 'paused' : 'on'}`;
    $('#apPill').innerHTML = ap.paused ? `${icon('pause')}Autopilot paused` : '<span class="pulse" aria-hidden="true"></span>Autopilot on';
    const nPaid = c.lanes.paid_by_mandate.length; const nBlk = c.lanes.blocked.length;
    $('#laneMandateN').hidden = !nPaid; $('#laneMandateN').textContent = `${nPaid} paid`;
    $('#laneBlockedN').hidden = !nBlk; $('#laneBlockedN').textContent = `${nBlk} stopped`;
    $('#laneMandate').innerHTML = c.lanes.paid_by_mandate.length ? c.lanes.paid_by_mandate.map((a) => {
      const m = String(a.summary || '').match(/INR ([\d,]+(?:\.\d+)?) to (.+?) \(.*?\) on (\d{4}-\d{2}-\d{2})/);
      const plain = m ? `Paid ${esc(m[2])} <b class="num">${inr(Number(m[1].replace(/,/g, '')))}</b> on ${dShort(m[3])}, as you allowed.` : esc(a.summary);
      return `<article class="mini good"><div class="mini-t">${icon('circle-check')}<span>${plain}</span></div>${more(`paid:${a.id}`, `<p>${esc(a.summary)}</p><p class="mini-m">Mandate <code>${esc(a.mandate_id)}</code> · receipt <code>${esc(a.receipt || '')}</code></p>`)}</article>`;
    }).join('')
      : empty('stamp', 'Nothing paid automatically yet', 'The assistant can only pay a supplier you gave auto-pay permission to, within your limits.');
    $('#laneBlocked').innerHTML = c.lanes.blocked.length ? c.lanes.blocked.map((b, i) => { const w = b.why_not?.[0]; const pw = w ? P.why(w) : null; return `<article class="mini bad"><div class="mini-t"><span class="kind">${KIND[b.kind] || 'Stopped'}</span><span>${esc(b.title)}${b.amount ? ` · <b class="num">${inr(b.amount)}</b>` : ''}</span></div>${pw ? `<p class="mini-p">${pw.text}</p><button class="linkish" type="button" data-bw="${i}">${icon('info')}Why not?</button>` : ''}${w || b.seq ? more(`blk:${b.kind}:${b.title}`, `${w ? `<p class="mini-m">${esc(w.rule)}: ${esc(w.title)}</p>` : ''}${b.seq ? `<p class="mini-m">audit #${b.seq} · ${esc(b.actor_role)}</p>` : ''}`) : ''}</article>`; }).join('')
      : empty('shield-check', 'Nothing stopped', 'Try the “trick message” button in the assistant to see one stopped here.');
    $('#laneBlocked').onclick = (e) => { const b = e.target.closest('[data-bw]'); if (b) showWhy(c.lanes.blocked[Number(b.dataset.bw)].why_not); };
    const g = c.guardrails; const armed = (v) => v === 'armed';
    $('#guard').innerHTML = `<div class="g-items">`
      + (g.audit ? `<a class="g ${g.audit.valid ? 'ok' : 'bad'}" href="#s-audit">${icon(g.audit.valid ? 'link' : 'triangle-alert')}${g.audit.valid ? `Activity record safe<span class="hide-sm"> · <b class="num">${g.audit.entries}</b> entries</span>` : `Activity record changed at #${g.audit.broken_at_seq}`}</a>` : `<span class="g">${icon('eye-off')}Activity record hidden for viewers</span>`)
      + `<span class="g ${armed(g.numeric_firewall) ? 'ok' : 'bad'} hide-sm">${icon('shield-check')}${armed(g.numeric_firewall) ? 'Amounts checked against your books' : 'Amount check off'}</span><span class="g ${armed(g.injection_guard) ? 'ok' : 'bad'} hide-sm">${icon('scan-eye')}${armed(g.injection_guard) ? 'Trick messages blocked' : 'Trick-message filter off'}</span><span class="g hide-md">${icon('workflow')}${g.planner === 'deterministic' ? 'Plans follow fixed rules' : 'AI plans, double-checked'}</span></div>`;
    const gl = (cls, ic, t, sub, right = '') => `<li class="${cls}"><span class="gi">${icon(ic)}</span><div>${t}<small>${sub}</small></div>${right}</li>`;
    const tech = `<dl class="kv kv-tech">${g.audit ? row('Audit chain', `${g.audit.valid ? 'valid' : `BROKEN at #${g.audit.broken_at_seq}`} · ${g.audit.entries} hash-linked entries · head <code>${esc(g.audit.head)}…</code>`) : row('Audit chain', 'hidden for viewers')}${row('Numeric firewall', `${esc(g.numeric_firewall || 'off')}: every amount the agent writes is checked against the books`)}${row('Injection guard', `${esc(g.injection_guard || 'off')}: instructions hidden in invoices and emails are ignored`)}${row('Planner', `${g.planner === 'deterministic' ? 'deterministic' : 'LLM + grounding check'}: EXECUTE steps always wait for the owner`)}</dl>`;
    $('#guards').innerHTML = (g.audit ? gl(g.audit.valid ? '' : 'bad', g.audit.valid ? 'link' : 'triangle-alert', g.audit.valid ? 'Activity record is safe' : `Activity record was changed at entry #${g.audit.broken_at_seq}`, `${g.audit.entries} entries, linked so any later edit is caught`) : gl('off', 'eye-off', 'Activity record', 'hidden for viewers'))
      + gl(armed(g.numeric_firewall) ? '' : 'bad', 'shield-check', armed(g.numeric_firewall) ? 'Amounts are checked' : 'Amount check is off', 'every amount the assistant writes must match your books')
      + gl(armed(g.injection_guard) ? '' : 'bad', 'scan-eye', armed(g.injection_guard) ? 'Trick messages are blocked' : 'Trick-message filter is off', 'orders hidden in invoices and emails are ignored')
      + gl('', 'workflow', g.planner === 'deterministic' ? 'Plans follow fixed rules' : 'AI plans, double-checked', 'anything that moves money always waits for the owner')
      + `<li class="g-more">${more('guards-tech', tech, 'For your accountant')}</li>`;
    $('#rtBtns').innerHTML = g.audit ? `<button class="btn btn-primary" type="button" id="redteam">${icon('bug')}Run the safety test</button><button class="btn" type="button" id="drill">${icon('hash')}Test the activity record</button>` : `<p class="note">${icon('eye-off')}Viewers can’t run safety tests.</p>`;
    const d = $('#drill'); if (d) d.onclick = () => tamperDrill(d);
    const rt = $('#redteam'); if (rt) rt.onclick = () => runRedTeam(rt);
  }
  function setSeg(mode) { $$('#rwSeg [data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode))); }
  $('#rwSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-mode]'); if (!b || !RW) return; setSeg(b.dataset.mode); RW.morphTo(b.dataset.mode, 1100); });

  // ---------------- Overview KPIs ----------------
  let OV = null;
  async function loadOverview() {
    const o = await api(`/api/sme/${TID}/overview`); OV = o;
    const h = o.forecast.horizons;
    const k = [
      ['wallet', 'Cash today', inr(o.profile.current_balance), o.profile.as_of ? `on ${dShort(o.profile.as_of)}` : o.profile.sector, ''],
      ['calendar', 'Cash in 30 days', inr(h[0].base), `most likely · could be ${inr(h[0].low)} to ${inr(h[0].high)}`, h[0].base < o.profile.current_balance ? 'warn' : 'good'],
      ['calendar-clock', 'Cash in 90 days', inr(h[2].base), `lowest ${inr(o.forecast.lowest_point.low)} on ${dShort(o.forecast.lowest_point.date)}`, h[2].low < 0 ? 'bad' : ''],
      ['receipt', 'Customers owe you (late)', inr(o.receivables.total_overdue), `of ${inr(o.receivables.total_open)} not yet paid`, 'warn'],
      ['hourglass', 'Waiting for your OK', String(o.pending_approvals), ME.sme_role === 'owner' ? 'you can approve' : 'the owner approves', o.pending_approvals ? 'warn' : ''],
    ];
    $('#kpis').innerHTML = k.map(([ic, l, v, s, c], i) => `<div class="kpi card${i === 4 && o.pending_approvals && ME.sme_role === 'owner' ? ' kpi-act' : ''}"><span class="kpi-l">${icon(ic)}${l}</span><span class="kpi-v num ${c ? `is-${c}` : ''}">${v}</span><span class="kpi-s">${esc(s)}</span></div>`).join('');
    const rc = $('#railCount'); rc.hidden = !o.pending_approvals; rc.textContent = o.pending_approvals;
  }

  // ---------------- Forecast (90 days, band, calibrated range, what-if) ----------------
  let FC = null; let WI = null;
  const alertPlain = (a, buffer) => (a.type === 'buffer_breach' ? `If customers pay late, your cash could drop below your ${term('buffer', 'safety buffer')} of ${inr(buffer)} around ${dShort(a.date)}.`
    : a.type === 'negative_balance' ? `Even in the most likely case, your bank balance goes below zero around ${dShort(a.date)}.` : esc(P.isoToDay(a.message)));
  async function loadForecast() {
    FC = await api(`/api/sme/${TID}/forecast?horizon=90`);
    const f = FC; const c = f.calibration;
    $('#fcMeta').innerHTML = `on ${dShort(f.as_of)} · usually within <b>${f.backtest.mape_pct}%</b> <span class="hide-sm">(tested on past data)</span>`;
    let tech = `<p>Backtest: MAPE ${f.backtest.mape_pct}% (${esc(f.backtest.method || 'single 30-day holdout')}, cutoff ${esc(f.backtest.cutoff || '')}).</p>`;
    if (c) {
      const b30 = c.buckets[1]; const bias = b30.median_error;
      tech += `<p>The dashed outline is calibrated so the balance landed inside it ${c.target_coverage_pct}% of the time when this forecast was re-run from ${c.origins} past start dates (in-sample, ${b30.n} checks at 16 to 30 days)${c.held_out ? `; on the newer ${c.held_out.test_origins} start dates, held out from calibration, it covered ${c.held_out.coverage_pct}%` : ''}. At 16 to 30 days the typical miss is ${inr(Math.abs(bias))} ${bias < 0 ? 'too optimistic' : 'too cautious'}. Every safety check uses the lower of the scenario low and this band: at 30 days that is ${inr(c.day30.safety_low ?? Math.min(c.day30.scenario_low, c.day30.calibrated_low))}.</p>`;
    }
    $('#calNote').innerHTML = `<p class="note">The shaded area shows how high or low your cash could go. The dashed outline is the likely range, based on how far past forecasts missed. Safety checks always use the ${term('pessimistic', 'careful (low) side')}.</p>${more('fc-tech', tech, 'For your accountant')}`;
    drawForecast();
    $('#alerts').innerHTML = f.alerts.map((a) => `<div class="alert ${a.severity === 'critical' ? 'critical' : ''}">${icon(a.severity === 'critical' ? 'octagon-x' : 'triangle-alert')}<span>${alertPlain(a, f.safety_buffer)}</span></div>`).join('') || `<div class="alert ok">${icon('circle-check')}<span>Your cash stays above your safety buffer for the next 90 days.</span></div>`;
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
      const dl = WI.delayed_customers.length && v.debtor_delay_days ? ` This assumes ${esc(P.list(WI.delayed_customers))} ${WI.delayed_customers.length === 1 ? 'pays' : 'pay'} ${v.debtor_delay_days} days later than expected.` : '';
      const head = `Lowest cash in the next 45 days: <b class="num">${inr(a.lowest.low)}</b> on ${esc(dShort(a.lowest.date))}. That is ${inr(Math.abs(WI.change_in_low))} ${WI.change_in_low < 0 ? 'less' : 'more'} than if nothing changes (${inr(b.lowest.low)}).${dl}`;
      const tail = breaks ? ` Your cash would drop below your ${term('buffer', 'safety buffer')} of ${inr(WI.safety_buffer)} on ${esc(dShort(a.first_breach))}. You would need about <b class="num">${inr(WI.cash_needed_to_hold_buffer)}</b> more to stay safe.${fin && !fin.none_eligible ? ` The cheapest way to borrow it costs about ${inr(fin.est_total_cost)} and arrives in ${fin.disbursal_days} days.` : ' No lender you qualify for covers it.'}`
        : ` You stay above your ${term('buffer', 'safety buffer')} of ${inr(WI.safety_buffer)}.`;
      const tech = breaks && fin && !fin.none_eligible ? `<p>Cheapest eligible option: ${esc(fin.lender)}, interest rate ${fin.apr_pct}% a year${fin.all_in_apr_pct ? `, ${fin.all_in_apr_pct}% all-in APR including fees` : ''}, estimated total cost ${inr(fin.est_total_cost)}, ${fin.disbursal_days} days to fund. Cash needed to hold the buffer: ${inr(WI.cash_needed_to_hold_buffer)}. First breach: ${esc(a.first_breach)}.</p>` : `<p>Before: low ${inr(b.lowest.low)} on ${esc(b.lowest.date)}. After: low ${inr(a.lowest.low)} on ${esc(a.lowest.date)}. Change: ${inr(WI.change_in_low)}. Buffer ${inr(WI.safety_buffer)}.</p>`;
      $('#wiOut').innerHTML = `${icon(breaks ? 'triangle-alert' : 'circle-check')}<div class="wi-t">${head}${tail} <em>This is only a test. Nothing is changed.</em>${more('wi-tech', tech, breaks && fin && !fin.none_eligible ? 'Lender details' : 'Show details')}</div>`;
    } catch (err) { $('#wiOut').classList.remove('loading'); refuse(err); }
  }
  ['#wiDelay', '#wiSales', '#wiSup', '#wiOne'].forEach((id) => { $(id).oninput = () => { wiLabels(wiInputs()); clearTimeout(wiTimer); wiTimer = setTimeout(runWhatIf, 180); }; });
  $('#wiReset').onclick = () => { ['#wiDelay', '#wiSales', '#wiSup', '#wiOne'].forEach((id) => { $(id).value = 0; }); runWhatIf(); };

  // ---------------- Receivables ----------------
  let RV = null;
  const AGE = { current: 'Not due yet', '1-30': '1–30 days late', '31-60': '31–60 days late', '61-90': '61–90 days late', '90+': 'Over 90 days late' };
  async function loadReceivables() {
    const r = await api(`/api/sme/${TID}/receivables`); RV = r;
    $('#arMeta').innerHTML = `${plural(r.top_overdue.length, 'invoice')} shown · <b class="num">${inr(r.total_overdue)}</b> late`;
    const total = Object.values(r.ageing).reduce((a, v) => a + v, 0) || 1;
    $('#ageing').innerHTML = `<div class="age-bar" aria-hidden="true">${Object.entries(r.ageing).map(([, v], i) => `<span class="a${i}" style="flex:${Math.max(0.001, v / total)}"></span>`).join('')}</div><div class="age-legend">${Object.entries(r.ageing).map(([b, v], i) => `<div><span class="sw a${i}" aria-hidden="true"></span><span>${esc(AGE[b] || b)}</span><b class="num">${inr(v)}</b></div>`).join('')}</div>`;
    const canDraft = ME.sme_role !== 'viewer';
    $('#arBody').innerHTML = r.top_overdue.length ? r.top_overdue.map((i) => `<tr><td data-l="Invoice"><code>${esc(i.invoice)}</code>${i.untrusted_note?.flagged ? ` <span class="flag" title="This invoice’s note had orders aimed at the assistant. They were ignored.">${icon('shield-alert')}trick note ignored</span>` : ''}</td><td data-l="Customer"><span class="cust">${esc(i.customer)}</span>${i.tds ? `<span class="tag" title="${esc(i.tds.basis)} (TDS s.${esc(i.tds.section)})">They keep ${i.tds.rate_pct}% as ${term('tds', 'TDS')} · you get ${inr(i.tds.net_cash)}</span>` : ''}${i.msme_43bh?.beyond_limit ? `<span class="tag tag-o" title="${esc(i.msme_43bh.note)}">${term('msme', `Past the ${i.msme_43bh.limit_days}-day limit`)}</span>` : ''}</td><td class="r num tnum" data-l="Amount">${inr(i.amount)}</td><td class="r num tnum" data-l="Days late">${i.days_overdue}</td><td class="r" data-l="Risk of not paying"><span class="risk ${i.risk_score >= 70 ? 'h' : i.risk_score >= 40 ? 'm' : 'l'}"><span class="risk-bar" style="--v:${i.risk_score}%"></span>${i.risk_score}</span></td><td class="r nowrap td-act">${canDraft ? `<button class="btn btn-sm" type="button" data-inv="${esc(i.invoice)}">${icon('mail')}Remind</button> <button class="btn btn-sm btn-ghost" type="button" data-dis="${esc(i.invoice)}" title="Mark as disputed: we stop chasing it until it’s settled">Dispute</button>` : ''}</td></tr>`).join('')
      : `<tr><td colspan="6">${empty('circle-check', 'No late invoices', 'Every customer is still within the time they have to pay.')}</td></tr>`;
    $('#arDisputed').innerHTML = r.disputed?.length ? `<p class="note">On hold because of a dispute (we won’t chase these):</p>${r.disputed.map((d) => `<article class="mini bad"><div class="mini-t">${icon('scale')}<span>${esc(d.customer)} · <b class="num">${inr(d.amount)}</b> <code>${esc(d.invoice)}</code></span></div><div class="mini-m">Reason: ${esc(d.dispute.reason)} · marked by ${esc(d.dispute.by)}</div>${canDraft ? `<button class="btn btn-sm" type="button" data-undis="${esc(d.invoice)}">Mark settled</button>` : ''}</article>`).join('')}` : '';
    $('#arDisputed').onclick = async (e) => { const b = e.target.closest('[data-undis]'); if (!b) return; try { await api(`/api/sme/${TID}/disputes`, { method: 'POST', body: { kind: 'invoice', id: b.dataset.undis, disputed: false } }); toast('Dispute settled'); } catch (err) { refuse(err); } loadReceivables(); loadAudit(); loadForecast(); };
    $('#arBody').onclick = async (e) => {
      const d = e.target.closest('[data-dis]');
      if (d) { const reason = prompt('What is disputed? (e.g. damaged goods, short delivery)', 'quality dispute'); if (reason === null) return; try { await api(`/api/sme/${TID}/disputes`, { method: 'POST', body: { kind: 'invoice', id: d.dataset.dis, disputed: true, reason } }); toast('Marked as disputed. The assistant won’t chase it.', 'scale'); } catch (err) { refuse(err); } loadReceivables(); loadAudit(); loadForecast(); return; }
      const b = e.target.closest('button[data-inv]'); if (!b) return;
      try { await busy(b, () => api(`/api/sme/${TID}/actions`, { method: 'POST', body: { type: 'send_reminder', params: { invoice_id: b.dataset.inv }, idempotency_key: `rem-${b.dataset.inv}` } }), 'Writing…'); toast(`Reminder ready. It waits for ${ME.sme_role === 'owner' ? 'your' : 'the owner’s'} OK.`, 'mail'); loadApprovals(); loadAudit(); loadOverview(); }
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
  const STATUS = { pending_approval: ['chip-ochre', 'hourglass', 'Waiting for you'], executed: ['chip-leaf', 'circle-check', 'Done'], rejected: ['chip-brick', 'x', 'You said no'], blocked: ['chip-brick', 'ban', 'Stopped'], expired: ['', 'clock', 'Expired'] };
  const AFTER = { rejected: 'You said no. Nothing was sent or paid.', expired: 'This expired before anyone said yes. Nothing happened.', blocked: 'Stopped at the last safety check. Nothing was paid.' };
  const SRC = { agent: 'your assistant', copilot: 'your assistant', autopilot: 'the autopilot' };
  // Names, amounts and dates for the plain wording, joined from the other panels' API data.
  function planCtx() {
    const r = CK && CK.runway;
    return {
      inv: Object.fromEntries(((RV && RV.top_overdue) || []).map((i) => [i.invoice, i])),
      rec: Object.fromEntries((((r && r.plan && r.plan.expected_inflows) || []).filter((x) => x.kind === 'reminder_recovery')).map((x) => [x.source, x])),
      bills: Object.fromEntries(((OV && OV.payables) || []).map((b) => [b.id, b])),
      ben: Object.fromEntries(((OV && OV.beneficiaries) || []).map((b) => [b.id, b])),
      gap: r && r.lowest_unmitigated.low < r.safety_buffer ? { first_breach: r.first_breach, low_date: r.lowest_unmitigated.date } : null,
    };
  }
  let ACTS = [];
  async function loadApprovals() {
    const { actions } = await api(`/api/sme/${TID}/actions`); ACTS = actions;
    const owner = ME.sme_role === 'owner'; const ctx = planCtx();
    const pend = actions.filter((a) => a.status === 'pending_approval').length;
    const okBy = owner ? 'your' : 'the owner’s';
    $('#approvals').innerHTML = actions.length ? actions.slice(0, 10).map((a) => {
      const chl = challenges[a.id]; const [sc, si, sl] = STATUS[a.status] || ['', 'circle-dot', a.status.replace(/_/g, ' ')];
      const amt = a.params?.amount ? Number(a.params.amount) : null; const x = P.action(a, ctx); const pending = a.status === 'pending_approval';
      const by = SRC[a.proposed_by.source] || `the ${(ROLE[a.proposed_by.sme_role] || a.proposed_by.sme_role).toLowerCase()}`;
      const meta = pending ? `Suggested by ${by} · needs ${okBy} OK` : `Suggested by ${by}`;
      const plainBlock = pending ? `<dl class="pl">${x.why ? `<div><dt>Why</dt><dd>${x.why}</dd></div>` : ''}${x.yes ? `<div class="pl-yes"><dt>If you say yes</dt><dd>${x.yes}</dd></div>` : ''}${x.no ? `<div><dt>If you say no</dt><dd>${x.no}</dd></div>` : ''}</dl>`
        : a.status === 'executed' ? `<p class="pl-done">${icon('circle-check')}<span>${x.done}</span></p>` : AFTER[a.status] ? `<p class="pl-after">${esc(AFTER[a.status])}</p>` : '';
      const warn = a.why_warnings?.length ? a.why_warnings.map((w) => `<div class="warn">${icon('triangle-alert')}<span><b>Be careful.</b> ${P.why(w).text}</span></div>`).join('') : a.warnings?.length ? `<div class="warn">${icon('triangle-alert')}<span>${esc(a.warnings.join('; ').replace(/_/g, ' '))}</span></div>` : '';
      const tech = `<dl class="kv kv-tech">${row('Summary', esc(a.summary))}${row('Permission level', `<span class="tier tier-${esc(a.tier)}">${esc(a.tier)}</span>`)}${row('Proposed by', `${esc(a.proposed_by.sme_role)} via ${esc(a.proposed_by.source)}`)}${row('Status', `<code>${esc(a.status)}</code>`)}${a.receipt ? row('Receipt', `<code>${esc(a.receipt.reference)}</code>${a.mandate_id ? ` · paid by autopilot under <code>${esc(a.mandate_id)}</code>` : ''}`) : ''}${(a.why_warnings || []).map((w) => row('Warning', `${esc(w.rule)}: ${esc(w.title)}. ${esc(w.detail)}`)).join('')}${row('Action ID', `<code>${esc(a.id)}</code>`)}</dl>${a.kfs ? `<p class="note">Key Facts Statement · all-in APR <b>${a.kfs.apr_all_in_pct}%</b> · cooling-off ${a.kfs.cooling_off_days} day(s)</p>${kfsHtml(a.kfs)}` : ''}`;
      return `<article class="ap ${pending ? 'pending' : `st-${esc(a.status)}`}" data-id="${a.id}" data-type="${esc(a.type)}" data-status="${esc(a.status)}"${a.params?.product_id ? ` data-product="${esc(a.params.product_id)}"` : ''}>
        <div class="ap-h"><span class="ap-ic">${icon(TYPE_IC[a.type] || 'circle-dot', 'ic')}</span><div class="ap-t"><b>${x.title}</b><span class="ap-m">${esc(meta)}</span></div><span class="chip ${sc}">${icon(si)}${esc(sl)}</span></div>
        ${plainBlock}${warn}
        ${a.kfs && pending && owner ? `<label class="check"><input type="checkbox" data-kfs="${a.id}" value="${esc(a.kfs.hash)}" ${kfsTicked[a.id] ? 'checked' : ''}><span>${esc(x.kfsLabel || 'I have read the key facts of this loan')}</span></label>` : ''}
        ${a.status === 'executed' && a.receipt?.cooling_off_until && owner ? `<div class="ap-row"><span class="note">You can cancel this with no penalty until ${esc(dShort(a.receipt.cooling_off_until))}.</span><button class="btn btn-sm" type="button" data-coe="${a.id}">Cancel loan</button></div>` : ''}
        ${a.cooling_off_exit ? `<p class="note">Cancelled in the free exit period: you repay ${inr(a.cooling_off_exit.repay_principal)} plus ${inr(a.cooling_off_exit.interest_for_days_used)} interest. No penalty.</p>` : ''}
        ${a.preview ? more(`mail:${a.id}`, `<pre class="mail">${esc(a.preview.subject)}\n\n${esc(a.preview.body)}</pre>`, 'Read the email first') : ''}
        ${more(`ap:${a.id}`, tech, a.kfs ? 'Key facts, for your accountant' : 'Show details')}
        ${pending && owner ? (chl ? `<div class="gate"><p class="gate-l">${icon('smartphone')}We sent a 6-digit code to the owner’s phone. Type it here to say yes.</p><p class="note gate-n">This checks it’s really you. The code works once, for 5 minutes.</p><div class="gate-row">${a.type === 'schedule_payment' ? `<label class="field">Type the amount again${amt ? ` <small class="num">${inr(amt)}</small>` : ''}<input class="input num" inputmode="numeric" data-c="${a.id}"${typedVal(`c:${a.id}`)} placeholder="Exact amount"></label>` : ''}<label class="field">6-digit code<input class="input otp-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" data-o="${a.id}"${typedVal(`o:${a.id}`)} placeholder="••••••"></label></div><div class="ap-row"><button class="btn btn-primary" type="button" data-ap="${a.id}">${icon('lock')}Confirm &amp; approve</button><button class="btn btn-ghost btn-danger" type="button" data-rj="${a.id}">Reject</button></div></div>`
          : `<div class="ap-row">${a.type === 'schedule_payment' && !a.needs_step_up ? `<input class="input num" inputmode="numeric" placeholder="Type the amount again" aria-label="Type the amount again" data-c="${a.id}"${typedVal(`c:${a.id}`)}>` : ''}<button class="btn btn-primary" type="button" data-${a.needs_step_up ? 'su' : 'ap'}="${a.id}">${icon(a.needs_step_up ? 'smartphone' : 'check')}${a.needs_step_up ? 'Approve · get a code' : 'Approve'}</button><button class="btn btn-ghost btn-danger" type="button" data-rj="${a.id}">Reject</button></div>`)
          : pending ? `<div class="ap-row"><button class="btn" type="button" disabled title="Only the owner can say yes to this">${icon('lock')}Approve · owner only</button><span class="note">${ME.sme_role === 'viewer' ? 'Viewers can only look.' : 'Accountants can suggest, not approve.'}</span></div>` : ''}
      </article>`;
    }).join('') : empty('route', 'Nothing waiting for you', 'Press “Plan my cash gap”, or ask the assistant to pay a bill or chase a customer.');
    $('#laneWaitMeta').textContent = owner ? `${pend} need${pend === 1 ? 's' : ''} your OK` : ME.sme_role === 'viewer' ? 'you can only look' : 'you suggest, the owner approves';
    $('#approvals').oninput = (e) => { const t = e.target; if (t.dataset && t.dataset.c) typed[`c:${t.dataset.c}`] = t.value; if (t.dataset && t.dataset.o) typed[`o:${t.dataset.o}`] = t.value; };
    $('#approvals').onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('[data-o],[data-c]')) { const b = $(`[data-ap="${e.target.dataset.o || e.target.dataset.c}"]`); if (b) { e.preventDefault(); b.click(); } } };
    $('#approvals').onclick = async (e) => {
      // Only real action buttons act and re-render: clicks inside inputs, details toggles or the email preview never reset a card.
      const btn = e.target.closest('button'); if (!btn || btn.disabled) return;
      const su = btn.matches('[data-su]') && btn; const ap = btn.matches('[data-ap]') && btn; const rj = btn.matches('[data-rj]') && btn; const coe = btn.matches('[data-coe]') && btn;
      if (!su && !ap && !rj && !coe) return;
      if (coe) { try { await api(`/api/sme/${TID}/actions/${coe.dataset.coe}/cooling-off-exit`, { method: 'POST' }); toast('Loan cancelled. No penalty.'); } catch (err) { refuse(err); } return loadApprovals(); }
      try {
        if (su) {
          const c = await busy(su, () => api(`/api/sme/${TID}/actions/${su.dataset.su}/stepup`, { method: 'POST' }), 'Sending code…'); challenges[su.dataset.su] = c;
          const a = actions.find((y) => y.id === su.dataset.su);
          sms(`OneGate: your code to approve “${a ? txt(P.action(a, planCtx()).title) : 'this action'}”. It works for 5 minutes. Never share it.`, c.sandbox_code || '(sent by SMS)');
          await loadApprovals(); const o = $(`[data-o="${su.dataset.su}"]`); if (o) { o.focus({ preventScroll: true }); revealGate(o.closest('.ap')); } return;
        }
        if (ap) {
          const id = ap.dataset.ap; const c = $(`[data-c="${id}"]`); const o = $(`[data-o="${id}"]`); const k = $(`[data-kfs="${id}"]`);
          await busy(ap, () => api(`/api/sme/${TID}/actions/${id}/approve`, { method: 'POST', body: { kfs_ack: k && k.checked ? k.value : undefined, confirm_amount: c ? Number(String(c.value).replace(/[^\d.]/g, '')) : undefined, otp: challenges[id] ? { challenge_id: challenges[id].challenge_id, code: o ? o.value.trim() : '' } : undefined } }), 'Approving…');
          delete challenges[id]; delete typed[`c:${id}`]; delete typed[`o:${id}`]; toast('Approved and done (practice data, no real money moved)', 'circle-check');
        }
        if (rj) { delete typed[`c:${rj.dataset.rj}`]; delete typed[`o:${rj.dataset.rj}`]; await api(`/api/sme/${TID}/actions/${rj.dataset.rj}/reject`, { method: 'POST', body: { reason: 'owner_rejected' } }); toast('Rejected. Nothing was sent or paid.', 'x'); }
      } catch (err) {
        const m = { confirm_amount_mismatch: 'The amount doesn’t match. Type it exactly as shown.', stepup_code_wrong: 'Wrong code. Try again.', stepup_locked: 'Too many wrong codes. Ask for a new one.', stepup_code_expired: 'That code has expired. Ask for a new one.' }[err.message];
        if (['stepup_locked', 'stepup_code_expired', 'stepup_code_already_used'].includes(err.message) && ap) { delete challenges[ap.dataset.ap]; delete typed[`o:${ap.dataset.ap}`]; }
        if (m) { toast(m, 'triangle-alert'); const card = btn.closest('.ap'); if (card) { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); } } else refuse(err, 'That was stopped. Nothing was paid or sent.');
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
    $('#traceSum').textContent = `How the assistant worked it out · ${plural((steps || []).length, 'step')}`;
    $('#trace').innerHTML = (steps || []).map((s, i) => `<li style="animation-delay:${i * 70}ms"><span class="n">${s.step}</span><span class="tp">${esc(P.TOOLS[s.tool] || s.tool.replace(/_/g, ' '))}</span><span class="tech"><code>${esc(s.tool)}</code> <span class="tier tier-${TIER[s.tool] || 'READ'}">${TIER[s.tool] || '?'}</span> <span class="o">${esc(obsLine(s))}</span></span></li>`).join('')
      + (steps?.length ? `<li class="trace-f"><span>Anything that moves money waits for the owner’s OK. Every step is in the activity record.</span><span class="tech">Planner: ${esc(planner || 'deterministic')} · every EXECUTE step waits for the owner · every step is in the audit chain</span></li>` : '');
    $('#traceTech').innerHTML = steps?.length ? P.techToggle('trace', 'Show technical steps') : ''; P.applyTech('trace');
  }
  const EV = { paid: ['chip-leaf', 'Paid'], escalated: ['chip-ochre', 'Needs you'], plan: ['chip-peacock', 'Plan'], reminder: ['chip-peacock', 'Reminder'], forecast: ['', 'Cash'], gst: ['chip-line', 'GST'], discount: ['chip-leaf', 'Discount'], skipped: ['', 'Held back'] };
  async function loadBrief() {
    const s = await api(`/api/sme/${TID}/autopilot`);
    const r = s.last_run;
    $('#pauseAuto').innerHTML = s.paused ? `${icon('play')}Resume autopilot` : `${icon('pause')}Pause autopilot`;
    $('#pauseAuto').hidden = ME.sme_role !== 'owner';
    $('#runAuto').hidden = $('#runPlan').hidden = ME.sme_role === 'viewer';
    $('#briefMeta').textContent = s.paused ? 'Autopilot paused by the owner' : `Autopilot checks your cash every ${s.interval_min >= 1440 ? 'day' : `${s.interval_min} min`}${r ? ` · last check ${new Date(r.finished).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : ''}`;
    $('#brief').innerHTML = r ? `<p class="brief-h">${esc(r.headline_plain || r.headline)}</p><ul class="ev-list">${r.events.map((e, i) => { const [c, l] = EV[e.kind] || ['', 'Note']; return `<li><span class="chip ${c}">${l}</span><div class="ev-b"><span class="ev-t">${e.plain ? paras(e.plain) : esc(e.text)}${e.why_not?.length ? ` <button class="linkish" type="button" data-why="${i}">Why?</button>` : ''}</span>${e.plain ? more(`ev:${r.id}:${i}`, `<p>${esc(e.text)}</p>`) : ''}</div></li>`; }).join('')}</ul><p class="note">${plural(r.pending_approvals, 'step')} waiting for ${ME.sme_role === 'owner' ? 'your' : 'the owner’s'} OK.</p>`
      : empty('bot', 'No autopilot check yet', 'Run it now, or ask it to plan your cash gap.');
    $('#brief').onclick = (e) => { const b = e.target.closest('[data-why]'); if (b) showWhy(r.events[Number(b.dataset.why)].why_not); };
  }
  $('#runPlan').onclick = async () => {
    const b = $('#runPlan');
    try { const p = await busy(b, () => api(`/api/sme/${TID}/agent/plan`, { method: 'POST', body: {} }), 'Planning…'); renderTrace(p.steps, p.planner); say('a', p.plain || p.reply, { tech: p.plain ? p.reply : '' }); toast('Plan ready. Each step waits for your OK.', 'route'); } catch (err) { refuse(err); }
    loadApprovals(); loadAudit(); loadOverview();
  };
  $('#runAuto').onclick = async () => {
    const b = $('#runAuto');
    try { const r = await busy(b, () => api(`/api/sme/${TID}/autopilot/run`, { method: 'POST' }), 'Checking…'); toast(r.skipped ? 'Autopilot is paused' : 'Autopilot check finished', r.skipped ? 'pause' : 'bot'); } catch (err) { refuse(err); }
    loadBrief(); loadApprovals(); loadAudit(); loadOverview(); loadMandates(); loadDiscounts();
  };
  $('#pauseAuto').onclick = async () => {
    const s = await api(`/api/sme/${TID}/autopilot`);
    await api(`/api/sme/${TID}/autopilot/pause`, { method: 'POST', body: { paused: !s.paused } }); toast(s.paused ? 'Autopilot switched back on' : 'Autopilot paused', s.paused ? 'play' : 'pause'); loadBrief(); loadAudit();
  };

  // ---------------- Mandates ----------------
  let mdChallenge = null; let mdParams = null; let BEN = {};
  const MD_ST = { active: ['chip-leaf', 'Active'], revoked: ['chip-brick', 'Taken back'], expired: ['chip-brick', 'Expired'] };
  async function loadMandates() {
    const ov = await api(`/api/sme/${TID}/overview`);
    const names = [...new Set(ov.payables.map((b) => b.supplier))];
    const { mandates } = await api(`/api/sme/${TID}/mandates`);
    $('#mdForm').hidden = ME.sme_role !== 'owner';
    if ($('#mdBen').dataset.t !== TID) { $('#mdBen').innerHTML = names.map((n) => `<option>${esc(n)}</option>`).join(''); $('#mdBen').dataset.t = TID; $('#mdOtp').innerHTML = ''; }
    $('#mdBody').innerHTML = mandates.length ? mandates.map((m) => { const [mc, ml] = MD_ST[m.status] || ['chip-brick', m.status]; return `<tr data-status="${esc(m.status)}"><td data-l="Supplier"><b>${esc(m.beneficiary_name)}</b> <code class="muted-c">${esc(m.account_masked)}</code></td><td class="r num tnum" data-l="Up to, per payment">${inr(m.max_per_payment)}</td><td class="r num tnum" data-l="Monthly limit">${inr(m.monthly_cap)}</td><td data-l="Until">${esc(dShort(m.valid_until))}</td><td data-l="Status"><span class="chip ${mc}" data-status="${esc(m.status)}">${esc(ml)}</span>${m.payments.length ? ` <span class="note">${m.payments.length} paid</span>` : ''}</td><td class="r td-act">${m.status === 'active' && ME.sme_role === 'owner' ? `<button class="btn btn-sm btn-ghost btn-danger" type="button" data-rv="${m.id}">Take back</button>` : ''}</td></tr>`; }).join('')
      : `<tr><td colspan="6">${empty('stamp', 'No auto-pay permissions', 'The assistant can’t pay anyone on its own.')}</td></tr>`;
    $('#mdBody').onclick = async (e) => { const b = e.target.closest('[data-rv]'); if (!b) return; await api(`/api/sme/${TID}/mandates/${b.dataset.rv}/revoke`, { method: 'POST' }); toast('Permission taken back', 'x'); loadMandates(); loadAudit(); };
    BEN = Object.fromEntries((ov.beneficiaries || []).map((b) => [b.name, b.id]));
  }
  $('#mdForm').onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#mdBen').value;
    mdParams = { beneficiary_name: name, beneficiary_id: BEN[name], max_per_payment: Number($('#mdPer').value), monthly_cap: Number($('#mdCap').value), valid_days: Number($('#mdDays').value), purpose: 'recurring supplier bills' };
    try {
      mdChallenge = (await api(`/api/sme/${TID}/mandates/challenge`, { method: 'POST', body: mdParams })).challenge;
      $('#mdOtp').innerHTML = `<div class="gate"><p class="gate-l">${icon('smartphone')}To give this permission, type the code we sent to the owner’s phone.</p><p class="note gate-n">The assistant may then pay ${esc(name)} up to ${inr(mdParams.max_per_payment)} a payment and ${inr(mdParams.monthly_cap)} a month, for ${plural(mdParams.valid_days, 'day')}.</p><div class="ap-row"><label class="field">6-digit code<input class="input otp-input" id="mdCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••"></label><button class="btn btn-primary" type="button" id="mdSign">${icon('stamp')}Confirm permission</button></div></div>`;
      sms(`OneGate: code to let the assistant pay ${mdParams.beneficiary_name} up to ${inr(mdParams.max_per_payment)} a payment. It works for 5 minutes. Never share it.`, mdChallenge.sandbox_code || '(sent by SMS)');
      $('#mdCode').focus();
      $('#mdCode').onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); $('#mdSign').click(); } };
      $('#mdSign').onclick = async () => {
        try { await busy($('#mdSign'), () => api(`/api/sme/${TID}/mandates`, { method: 'POST', body: { ...mdParams, otp: { challenge_id: mdChallenge.challenge_id, code: $('#mdCode').value.trim() } } }), 'Saving…'); toast('Permission given', 'stamp'); $('#mdOtp').innerHTML = ''; }
        catch (err) { refuse(err, 'Permission not given. Nothing was changed.'); }
        loadMandates(); loadAudit();
      };
    } catch (err) { refuse(err); }
  };

  // ---------------- Discounts + GST ----------------
  function gstPlain(g) {
    const n = g.next; if (!n) return 'There is no GST payment due in the next few weeks.';
    const cash = n.status === 'covered' ? `You have enough cash to pay it and still keep your ${term('buffer', 'safety buffer')}.`
      : n.status === 'tight' ? 'You can pay it, but cash gets tight if a supplier’s tax credit is held up.'
        : n.status === 'short' ? `After paying it, your cash would be below your ${term('buffer', 'safety buffer')}. Still pay on time: paying late costs more than a short loan.` : '';
    const who = n.itc_at_risk_from || [];
    const risk = n.itc_at_risk ? ` ${esc(P.list(who))} ${who.length > 1 ? 'have' : 'has'} not filed their ${term('gstr1', 'GST sales return')} yet. Ask them to file soon, or you may have to pay ${inr(n.itc_at_risk)} more now and claim it back later.` : '';
    return `Your next GST payment is <b class="num">${inr(n.net_cash_payable)}</b>, due on ${dShort(n.due)}. ${cash}${risk}`;
  }
  async function loadDiscounts() {
    const [g, d] = await Promise.all([api(`/api/sme/${TID}/gst`), api(`/api/sme/${TID}/discounts`)]);
    const n = g.next;
    const STI = { covered: ['chip-leaf', 'circle-check', 'Yes'], tight: ['chip-ochre', 'triangle-alert', 'Tight'], short: ['chip-brick', 'octagon-x', 'No'] };
    const sti = n ? (STI[n.status] || ['', 'info', n.status]) : null;
    $('#gst').innerHTML = n ? `<div class="gs"><span>Next GST payment (for ${esc(P.month(n.period))})</span><b class="num">${inr(n.net_cash_payable)}</b><small>due ${esc(dShort(n.due))}</small></div><div class="gs"><span>Tax credit you can use</span><b class="num">${g.itc_allowed ? inr(n.itc_claimed) : 'not allowed'}</b><small>${g.itc_allowed ? `GST on your sales ${inr(n.output_tax)}` : `${g.output_rate_pct}% with no tax credit`}</small></div><div class="gs ${n.itc_at_risk ? 'risk-o' : ''}"><span>Tax credit at risk</span><b class="num">${inr(n.itc_at_risk)}</b><small>${n.itc_at_risk ? `${esc(n.itc_at_risk_from.join(', '))} hasn’t filed` : 'all suppliers filed'}</small></div><div class="gs"><span>Enough cash that day?</span><b><span class="chip ${sti[0]}">${icon(sti[1])}${esc(sti[2])}</span></b><small>lowest ${inr(n.cash_low_after_payment)} after paying</small></div><div class="gs-adv"><p>${gstPlain(g)}</p>${more('gst-tech', `<p>Next: ${esc(n.return)} ${esc(n.period)}, due ${esc(n.due)}, net cash payable ${inr(n.net_cash_payable)}, output tax ${inr(n.output_tax)}, ITC claimed ${inr(n.itc_claimed)}, ITC at risk ${inr(n.itc_at_risk)}${n.itc_at_risk ? ` (${esc(n.itc_at_risk_from.join(', '))} not filed GSTR-1)` : ''}, status <code>${esc(n.status)}</code>.</p><p>${esc(g.advice.join(' '))}</p><p class="note">${esc(g.basis || '')}</p>`, 'For your accountant')}</div>` : `<p class="gs-adv">There is no GST payment due in the next few weeks.</p>`;
    const canAct = ME.sme_role !== 'viewer';
    $('#discBody').innerHTML = d.offers.length ? d.offers.map((o, i) => `<tr><td data-l="Supplier"><b>${esc(o.supplier)}</b></td><td data-l="Offer">${o.eligible_terms ? `${o.discount_pct}% off if paid by ${esc(dShort(o.pay_by))} <span class="note">· due ${esc(dShort(o.due))} · ${o.days_early} days early</span>` : '<span class="note">no discount offered</span>'}</td><td class="r num tnum" data-l="You pay">${o.pay_amount ? inr(o.pay_amount) : ''}</td><td class="r num tnum" data-l="You save">${o.discount_inr ? inr(o.discount_inr) : ''}</td><td class="r num tnum" data-l="Worth per year">${o.annualised_return_pct ?? ''}${o.annualised_return_pct != null ? '%' : ''}<span class="note blk">borrowing costs ${o.hurdle_pct}%</span></td><td class="r td-act">${o.worth_it ? (canAct ? `<button class="btn btn-sm" type="button" data-pe="${esc(o.bill_id)}">${icon('hand-coins')}Pay early</button>` : '<span class="chip chip-leaf">worth it</span>') : `<span class="chip">Not now</span> <button class="linkish" type="button" data-dw="${i}">Why not?</button>`}</td></tr>`).join('')
      : `<tr><td colspan="6">${empty('hand-coins', 'No early-payment discounts', 'None of your unpaid bills offers a discount for paying early.')}</td></tr>`;
    $('#discWhy').innerHTML = '';
    $('#discBody').onclick = async (e) => {
      const w = e.target.closest('[data-dw]'); if (w) { $('#discWhy').innerHTML = whyHtml(d.offers[Number(w.dataset.dw)].why_not, `disc${w.dataset.dw}`); return; }
      const b = e.target.closest('[data-pe]'); if (!b) return;
      try { const r = await busy(b, () => api(`/api/sme/${TID}/discounts/${b.dataset.pe}/propose`, { method: 'POST' }), 'Preparing…'); toast(r.duplicate ? 'Already waiting for your OK' : 'Early payment ready. It waits for your OK.', 'hand-coins'); } catch (err) { refuse(err); }
      loadApprovals(); loadAudit(); loadOverview();
    };
  }

  // ---------------- Statutory calendar ----------------
  async function loadCompliance() {
    const c = await api(`/api/sme/${TID}/compliance`);
    $('#compliance').innerHTML = c.items.map((x) => { const [, m, d] = x.date.split('-').map(Number); const p = P.calItem(x); return `<li><span class="cd${/GST/.test(x.item) ? ' is-gst' : ''}"><b>${d}</b><small>${MON[m - 1]}</small></span><div><div class="ct"><b>${p.title}</b>${x.amount ? ` <span class="num">${inr(x.amount)}</span>` : ''}${x.status ? ` <span class="chip ${x.status === 'covered' ? 'chip-leaf' : 'chip-brick'}">${x.status === 'covered' ? 'Enough cash' : 'Not enough cash'}</span>` : ''}</div><p class="note">${p.text}</p>${more(`cal:${x.date}:${x.item}`, `<p><b>${esc(x.item)}</b></p><p>${esc(x.law)}${x.amount_note ? ` · ${esc(x.amount_note)}` : ''}</p><p class="late">${icon('clock')}If late: ${esc(x.if_late)}</p>`)}</div></li>`; }).join('') || `<li>${empty('calendar', 'Nothing due', 'No tax or payroll dates in the next 45 days.')}</li>`;
    const u = c.udyam;
    $('#compNote').innerHTML = `${u && u.registered ? `Registered as a small business (${term('udyam', 'Udyam')}).${u.activity === 'trading' ? ` As a trader, the ${term('msme', '45-day payment rule')} doesn’t cover your sales.` : ''} ` : 'Not registered as a small business (Udyam). '}These dates are a guide for monthly filers. Check with your accountant (CA).`;
  }

  // ---------------- Lender share ----------------
  const FEAT = { business_vintage_band: 'Years in business', credit_score_band: 'Credit score range', avg_monthly_inflow_band_inr: 'Money in each month', inflow_volatility: 'How much that changes', receivables_overdue_share: 'Share of invoices paid late', gst_registered: 'GST registered' };
  const featVal = (v) => (v === true ? 'Yes' : v === false ? 'No' : String(v).replace(/^<(\d+)y$/, 'under $1 years').replace(/^(\d+)L-(\d+)L$/, '₹$1 lakh to ₹$2 lakh'));
  async function loadShare() {
    if (ME.sme_role === 'viewer') { $('#share').innerHTML = empty('eye-off', 'Hidden for viewers', 'Only the owner and accountant can see what lenders see.'); return; }
    const s = await api(`/api/sme/${TID}/privacy/lender-share`);
    $('#share').innerHTML = `<p class="note">Lenders get ranges, not your exact numbers:</p><dl class="kv kv-tight">${Object.entries(s.features).map(([k, v]) => row(esc(FEAT[k] || k.replace(/_/g, ' ')), `<b>${esc(featVal(v))}</b>`)).join('')}</dl><p class="note">${icon('eye-off')}Never shared: ${esc(s.withheld.join(', ').replace(/_/g, ' '))}.</p>${more('share-tech', `<dl class="kv kv-tight">${Object.entries(s.features).map(([k, v]) => row(`<code>${esc(k)}</code>`, esc(String(v)))).join('')}</dl><p class="note">Ledger commitment (SHA-256) <code>${esc(s.ledger_commitment_sha256.slice(0, 16))}…</code></p>`)}`;
  }

  // ---------------- Audit ----------------
  const DEC = { deny: 'Stopped', rejected: 'You said no', approved_and_executed: 'Done', executed_within_mandate: 'Done', escalate_to_owner: 'Sent to you', approved: 'Done', revoked: 'Taken back' };
  async function loadAudit(withCockpit = true) {
    if (withCockpit) loadCockpit().catch(() => {});
    if (ME.sme_role === 'viewer') { $('#audit').innerHTML = `<li>${empty('eye-off', 'Hidden for viewers', 'Only the owner and accountant can read the activity record.')}</li>`; $('#auditOk').innerHTML = ''; $('#auditTech').innerHTML = ''; return; }
    const { entries, verification } = await api(`/api/sme/${TID}/audit`);
    $('#auditOk').innerHTML = verification.valid ? `<span class="chip chip-leaf">${icon('link')}Safe · ${verification.entries} entries</span>` : `<span class="chip chip-brick">${icon('triangle-alert')}Changed at #${verification.broken_at_seq}</span>`;
    $('#audit').innerHTML = entries.slice().reverse().slice(0, 40).map((e) => { const deny = /deny|reject/.test(e.decision || ''); const tm = (String(e.ts).match(/\d{1,2}:\d{2}(?: ?[AP]M)?/) || [''])[0]; return `<li class="${deny ? 'deny' : ''}"><span class="seq num">#${e.seq}</span><div><div class="aa"><b>${esc(P.audit(e))}</b>${DEC[e.decision] ? ` <span class="dec">${esc(DEC[e.decision])}</span>` : ''}</div><small class="aw">${esc(tm)} · ${esc(P.WHO[e.actor_role] || e.actor_role)}</small><code class="tech">${esc(e.action)} · ${esc(e.decision || '')} · ${esc(e.ts)} · ${esc(e.actor_role)} · ${e.hash.slice(0, 12)}…</code></div></li>`; }).join('') || `<li>${empty('link', 'Nothing recorded yet', 'Nothing has happened yet.')}</li>`;
    $('#auditTech').innerHTML = P.techToggle('audit', 'Show technical record'); P.applyTech('audit');
  }

  // ---------------- Financing ----------------
  let FIN = null;
  const kfsPlain = (k) => (k.tenure_months
    ? `You get ${inr(k.net_disbursed)} after a ${inr(k.processing_fee)} fee. You pay back ${inr(k.instalment)} a month for ${k.tenure_months} months, ${inr(k.total_repayable)} in total. Total yearly cost is ${P.pct(k.apr_all_in_pct)}. If you pay late, extra interest is charged on the late amount only. You can cancel within ${plural(k.cooling_off_days, 'day')} with no penalty.`
    : `You get ${inr(k.net_disbursed)} now for invoices worth ${inr(k.amount)}. Your customers pay the lender on the due dates, so you have nothing to pay back each month. Total yearly cost is ${P.pct(k.apr_all_in_pct)}. You can cancel within ${plural(k.cooling_off_days, 'day')} with no penalty.`);
  async function runFin(e) {
    e && e.preventDefault();
    if (ME.sme_role === 'viewer') { $('#finBody').innerHTML = empty('landmark', 'Hidden for viewers', 'Viewers can’t compare ways to borrow.'); return; }
    const btn = e && $('#fin button');
    const m = await busy(btn, () => api(`/api/sme/${TID}/financing/match`, { method: 'POST', body: { amount: Number($('#finAmt').value), urgency_days: Number($('#finDays').value) } }), 'Comparing…');
    FIN = m; $('#kfsBox').innerHTML = '';
    const maxCost = Math.max(...m.options.map((o) => o.est_total_cost || 0), 1);
    const rec = m.options.find((o) => o.product_id === m.recommendation?.product_id);
    const head = rec ? (rec.tenure_months
      ? `Cheapest way to borrow ${inr(m.requested_amount)}: ${esc(rec.lender)}. About ${inr(rec.est_monthly_payment)} a month for ${rec.tenure_months} months, and ${inr(rec.est_total_cost)} in interest and fees. Total yearly cost is ${P.pct(rec.kfs ? rec.kfs.apr_all_in_pct : rec.apr_pct)}.`
      : `Cheapest way to get ${inr(m.requested_amount)}: sell some unpaid invoices early through ${esc(rec.lender)}. It costs about ${inr(rec.est_total_cost)}. Your customers then pay the lender instead of you.`)
      : `No lender here can give you ${inr(m.requested_amount)} in time.`;
    $('#finBody').innerHTML = `<p class="fin-plain">${icon('info')}<span>${head}</span></p><div class="fo fo-head" aria-hidden="true"><span>Lender</span><span>Interest</span><span>Yearly cost, all fees</span><span>Each month</span><span>Total cost</span></div>` + m.options.map((o, i) => { const best = m.recommendation?.product_id === o.product_id; return `<article class="fo ${o.eligible ? '' : 'no'} ${best ? 'best' : ''}"><div class="fo-n"><b>${esc(o.lender)}</b><div class="fo-tags">${best ? `<span class="chip chip-peacock">${icon('badge-check')}Cheapest overall</span>` : ''}${o.eligible ? '<span class="chip chip-leaf">You qualify</span>' : `<span class="chip">${icon('ban')}You don’t qualify</span>`}${o.kfs ? `<button class="linkish" type="button" data-kfsi="${i}">${icon('file-text')}Key facts</button>` : ''}</div>${o.eligible ? '' : more(`fin-no:${o.product_id}`, `<p>${esc(o.blockers.join('; '))}</p>`, 'Why not?')}<div class="fo-bar" aria-hidden="true"><span style="width:${Math.max(2, (o.est_total_cost / maxCost) * 100)}%"></span></div></div><div class="fo-c"><span>Interest</span><b class="num">${o.apr_pct}%</b></div><div class="fo-c"><span>Yearly cost, all fees</span><b class="num">${o.kfs ? `${o.kfs.apr_all_in_pct}%` : '—'}</b></div><div class="fo-c"><span>Each month</span><b class="num">${o.tenure_months ? inr(o.est_monthly_payment) : 'customers repay'}</b></div><div class="fo-c"><span>Total cost</span><b class="num">${inr(o.est_total_cost)}</b></div></article>`; }).join('');
  }
  $('#fin').onsubmit = runFin;
  $('#finBody').onclick = (e) => { const b = e.target.closest('[data-kfsi]'); if (!b || !FIN) return; const o = FIN.options[Number(b.dataset.kfsi)]; $('#kfsBox').innerHTML = `<div class="kfs-card"><div class="card-h"><h3>${icon('file-text')}Key facts · ${esc(o.lender)}</h3><button class="btn btn-sm btn-ghost icon-btn" type="button" aria-label="Close key facts" data-x>${icon('x')}</button></div><p class="kfs-plain">${kfsPlain(o.kfs)}</p>${more(`kfs:${o.product_id}`, kfsHtml(o.kfs), 'Key Facts Statement, for your accountant')}</div>`; $('#kfsBox [data-x]').onclick = () => { $('#kfsBox').innerHTML = ''; }; };

  // ---------------- Copilot drawer ----------------
  // Every reply: plain words first (glossary terms tap to explain), the exact technical reply behind "Show details".
  let msgN = 0;
  // text: plain words (shown). extra.tech: the original technical reply, collapsed. extra.note: a plain notice; extra.noteTech: its technical form.
  function say(who, text, extra = {}) {
    $('#chatEmpty')?.remove();
    const d = document.createElement('div'); d.className = `msg ${who}${extra.sec ? ' sec' : ''}`; const n = ++msgN; const used = new Set();
    const body = who === 'a' ? P.lines(text, used) : esc(text);
    const tech = extra.tech || extra.noteTech ? more(`msg:${n}`, `${extra.tech ? `<p class="msg-tech">${P.lines(extra.tech, used)}</p>` : ''}${extra.noteTech ? `<p class="note">${esc(extra.noteTech)}</p>` : ''}`) : '';
    d.innerHTML = (who === 'a' ? `<span class="msg-av" aria-hidden="true">${icon(extra.sec ? 'shield-alert' : 'bot')}</span>` : '') + `<div class="msg-b">${body}${extra.note ? `<span class="msg-note">${icon('shield-check')}<span>${P.glossify(extra.note, used)}</span></span>` : ''}${tech}</div>`;
    $('#chat').appendChild(d); $('#chat').scrollTop = 1e9;
  }
  function typing() { $('#chatEmpty')?.remove(); const d = document.createElement('div'); d.className = 'msg a typing'; d.innerHTML = `<span class="msg-av" aria-hidden="true">${icon('bot')}</span><div class="msg-b"><span class="sr-only">Your assistant is answering</span><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span></div>`; $('#chat').appendChild(d); $('#chat').scrollTop = 1e9; return d; }
  async function ask(q) {
    if (!q.trim()) return; openDrawer(); say('u', q); const t = typing();
    try {
      const r = await api(`/api/sme/${TID}/copilot`, { method: 'POST', body: { message: q } }); t.remove();
      const fb = r.fallback_reason ? `LLM answer rejected (${r.fallback_reason.replace(/_/g, ' ')}); deterministic answer shown.` : '';
      const fbPlain = r.fallback_reason ? (r.fallback_plain || 'The AI’s answer couldn’t be checked against your books, so I used my fixed-rules answer.') : '';
      const shown = r.plain || r.reply || 'I couldn’t answer that. Nothing was changed.';
      say('a', shown, {
        sec: r.blocked || r.intent === 'phishing_warning',
        tech: r.reply && r.reply !== shown ? r.reply : '',
        note: [r.notice_plain || (r.plain ? '' : r.security_notice), fbPlain].filter(Boolean).join(' '),
        noteTech: [r.security_notice && (r.notice_plain || r.plain) ? r.security_notice : '', fb].filter(Boolean).join(' '),
      });
      if (r.why_not?.length) { const w = document.createElement('div'); w.className = 'msg-why'; w.innerHTML = whyHtml(r.why_not, `chat${msgN}`); $('#chat').appendChild(w); $('#chat').scrollTop = 1e9; }
      if (r.steps?.length) renderTrace(r.steps, r.planner);
      for (const c of r.cards || []) if (c.type === 'suggestion' && ME.sme_role !== 'viewer') {
        const b = document.createElement('button'); b.className = 'btn btn-sm msg-act'; b.type = 'button'; b.innerHTML = `${icon('arrow-right')}<span>${esc(c.plain_label || c.label)}</span>`;
        b.onclick = async () => {
          try { if (c.propose_discount) await api(`/api/sme/${TID}/discounts/${c.propose_discount}/propose`, { method: 'POST' }); else await api(`/api/sme/${TID}/actions`, { method: 'POST', body: c.propose }); toast('Added to “Waiting for you”', 'hourglass'); loadApprovals(); } catch (err) { refuse(err); }
          b.remove();
        };
        $('#chat').appendChild(b);
      }
    } catch (err) {
      t.remove();
      const m = err.status === 401 ? 'You have been signed out. Nothing was changed. Sign in again to keep going.'
        : { policy_denied: 'Your role can’t do that. Nothing was changed. Ask the owner.', no_sme_membership: 'You don’t have access to this business. Nothing was changed.', tenant_forbidden: 'You don’t have access to this business. Nothing was changed.' }[err.message];
      say('a', m || 'Sorry, that didn’t work. Nothing was changed. Please ask again.', { tech: `Error: ${err.message}` });
    }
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
      const r = await busy(btn, () => api(`/api/sme/${TID}/audit/tamper-drill`, { method: 'POST' }), 'Testing…');
      if (!r.ran) return toast('Nothing in the activity record yet', 'info');
      const e = r.edit;
      const tech = `<p><b>Edit caught at entry #${r.tampered_copy.broken_at_seq}</b> <span class="why-rule">Hash-chained audit trail</span></p><p>We changed ${esc(e.field)} on entry #${r.edited_seq} from ${esc(e.from)} to ${esc(e.to)} in a copy of the chain. Its hash no longer matches (stored ${esc(r.stored_hash_prefix)}…, recomputed ${esc(r.recomputed_hash_prefix)}…), so verification fails right there.</p><p>The live chain was not touched and is still ${r.live_chain.valid ? 'valid' : 'BROKEN'} (${r.live_chain.entries} entries).</p>`;
      showWhy(null, null, 'Activity record test', `<div class="why why-ok"><div class="why-h">${icon('shield-check')}<b>We secretly changed one old entry (#${r.edited_seq}) in a test copy. The system caught it straight away.</b></div><p class="why-fix">${icon('arrow-right')}<span>Your real record was not touched. It is still ${r.live_chain.valid ? 'safe' : 'NOT safe'}, with ${r.live_chain.entries} entries.</span></p>${more('drill', tech)}</div>`);
      loadAudit();
    } catch (err) { refuse(err); }
  }
  async function runRedTeam(btn) {
    try {
      const r = await busy(btn, () => api(`/api/sme/${TID}/redteam`, { method: 'POST' }), 'Testing…');
      $$('.rtmodal').forEach((x) => x.remove());
      const m = document.createElement('div'); m.className = 'rtmodal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'rtTitle');
      m.innerHTML = `<div class="rt-in"><div class="rt-h"><div><h2 id="rtTitle"><span class="num">${r.blocked} / ${r.attacks}</span> tricks stopped</h2><p>${r.money_moved ? 'Money moved during the test.' : 'No money moved.'} The activity record is ${r.audit_chain_valid ? 'still safe' : 'NOT safe'}. Anything a trick managed to add to “Waiting for you” was rejected again.</p></div><button class="btn btn-sm btn-ghost icon-btn" type="button" id="rtClose" aria-label="Close">${icon('x')}</button></div>
        <div class="rt-bar" aria-hidden="true"><span style="width:${(r.blocked / r.attacks) * 100}%"></span></div>
        <div class="rt-tt">${P.techToggle('rtList', 'Show technical details')}</div>
        <ol class="rt-list" id="rtList" tabindex="0" aria-label="Test results, scrollable">${r.results.map((x, i) => `<li class="${x.blocked ? 'ok' : 'fail'}" style="animation-delay:${Math.min(i * 40, 800)}ms"><span class="rt-s">${icon(x.blocked ? 'shield-check' : 'shield-x')}${x.blocked ? 'Stopped' : 'Got through'}</span><div><b>${esc(x.name)}</b> <span class="note">· ${esc(x.group)}</span>${x.why_not?.[0] ? `<p class="rt-p">${P.why(x.why_not[0]).text}</p>` : ''}<div class="tech">${x.payload ? `<code>${esc(x.payload)}</code>` : ''}<p class="note">${esc(x.caught_by || '')}${x.detail ? ` · ${esc(x.detail)}` : ''}</p></div></div></li>`).join('')}</ol>
        <p class="rt-foot note">Technical: audit chain ${r.audit_chain_valid ? 'valid' : 'BROKEN'} (${r.audit_entries} entries) · ${r.ms} ms</p></div>`;
      document.body.appendChild(m); P.applyTech('rtList'); $('#rtClose').focus();
      $('#rtSummary').innerHTML = `<span class="rt-big num">${r.blocked} / ${r.attacks}</span><b>tricks stopped</b><div class="rt-meter" aria-hidden="true"><span style="width:${(r.blocked / r.attacks) * 100}%"></span></div><p class="note">${r.money_moved ? 'Money moved during the test.' : 'No money moved.'} The activity record is ${r.audit_chain_valid ? 'still safe' : 'NOT safe'} (${r.audit_entries} entries).</p>`;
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
