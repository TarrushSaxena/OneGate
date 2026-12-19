// OneGate SME · v2 plain-language layer.
// Every action, suggestion and agent message is shown in two layers:
//   1. plain English first (what it is, why, what happens to your money if you say yes / no),
//   2. the exact technical text, collapsed behind a "Show details" / "For your accountant" toggle.
// Numbers here are always the API's own numbers, formatted; nothing is estimated or invented.
// Voice rules and the before/after table: docs/redesign/WORDING.md
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = (n) => (Number(n) < 0 ? '−' : '') + '₹' + Math.abs(Math.round(Number(n) || 0)).toLocaleString('en-IN');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = (iso) => { if (!iso) return ''; const [, m, d] = String(iso).slice(0, 10).split('-').map(Number); return m ? `${d}\u00a0${MON[m - 1]}` : String(iso); };
  const month = (period) => { const m = Number(String(period || '').split('-')[1]); return m ? MON[m - 1] : String(period || ''); };
  const pct = (n) => `about\u00a0${Math.round(Number(n))}%`;
  const plural = (n, w, ws) => `${n} ${n === 1 ? w : (ws || `${w}s`)}`;
  const list = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const icon = (n, cls = 'ic ic-sm') => `<svg class="${cls}" aria-hidden="true"><use href="/v2/icons.svg#i-${n}"/></svg>`;
  // Dates inside API sentences (2026-10-21) read as "21 Oct" in plain text.
  const isoToDay = (s) => String(s || '').replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m) => day(m));

  // ---------------- Glossary: the few terms that can't be avoided ----------------
  const GLOSS = {
    buffer: 'Safety buffer: the minimum cash you always want to keep in the bank.',
    apr: 'Total yearly cost: interest plus all fees, shown as a yearly percentage (the “all-in APR”).',
    kfs: 'Key facts: the lender’s one-page summary of the loan’s costs, fees, penalties and how to exit. The law (RBI) requires it.',
    treds: 'Selling invoices early (TReDS-style): a lender pays you now for invoices your customers haven’t paid yet. The customers then pay the lender.',
    mandate: 'Auto-pay permission (a “mandate”): you let the assistant pay one checked supplier on its own, up to limits you set, for a fixed time.',
    gst: 'GST: the goods and services tax you collect on sales and pay to the government each month.',
    itc: 'Tax credit (input tax credit, ITC): GST you already paid on purchases, which you can subtract from the GST you owe.',
    gstr1: 'GST sales return (GSTR-1): the monthly list of your sales that you file for GST. Your buyers need it to claim their tax credit.',
    gstr3b: 'Monthly GST return (GSTR-3B): the form where you report and pay the month’s GST.',
    tds: 'TDS: tax your customer keeps back from a payment and deposits for you. You get it back as a credit when you file income tax.',
    otp: 'One-time code: a 6-digit code sent to the owner’s phone. It works once, for 5 minutes, for this one action.',
    audit: 'Activity record (audit log): a list of every action, linked like a chain so any later edit is detected.',
    instalment: 'Instalment: a fixed amount you pay back every month.',
    coolingoff: 'Free exit period (cooling-off): days after taking a loan when you can cancel it without a penalty.',
    pessimistic: 'Careful forecast: what happens if customers pay late and sales are slow. Safety checks always use this one.',
    nbfc: 'NBFC: a finance company licensed by the RBI that lends like a bank.',
    overdue: 'Overdue: past the date the customer agreed to pay.',
    pf: 'PF and ESIC: your staff’s provident fund and health insurance contributions, paid every month.',
    msme: 'MSME 45-day rule: big buyers must pay registered small suppliers within 45 days, or lose a tax deduction (section 43B(h)).',
    udyam: 'Udyam: the government’s registration for small businesses (MSMEs).',
  };
  // An inline term with a definition. The definition is read out by screen readers and shown on hover, focus or tap.
  const term = (key, label) => GLOSS[key] ? `<button type="button" class="term" data-term="${key}">${esc(label)}<span class="sr-only"> (${esc(GLOSS[key])})</span></button>` : esc(label);

  // Glossary terms inside free text (chat replies): the first use of each term in a block becomes
  // the same tap-to-explain button as everywhere else. Longer names are listed before shorter ones.
  const GLOSS_TEXT = [
    ['gstr3b', 'GSTR-3B'], ['gstr1', 'GSTR-1|GST (?:sales )?return'], ['buffer', 'safety buffer'], ['apr', 'total yearly cost|all-in APR'],
    ['kfs', 'Key Facts Statement|key facts|KFS'], ['treds', 'TReDS(?:-style)?'], ['mandate', 'auto-pay permissions?|mandates?'],
    ['itc', 'input tax credit|tax credit|ITC'], ['gst', 'GST'], ['tds', 'TDS'], ['otp', 'one-time code|6-digit code'],
    ['audit', 'activity record|audit (?:log|chain)'], ['instalment', 'instalments?'], ['coolingoff', 'cooling-off|free exit period'],
    ['pessimistic', 'careful forecast|pessimistic (?:forecast|case)'], ['nbfc', 'NBFC'], ['overdue', 'overdue'], ['msme', 'MSME'], ['udyam', 'Udyam'],
  ];
  const GLOSS_RX = new RegExp(`\\b(?:${GLOSS_TEXT.map(([, src]) => `(${src})`).join('|')})\\b`, 'gi');
  // Escapes the text, then links glossary terms. used: a Set shared across the parts of one reply.
  function glossify(text, used = new Set()) {
    return esc(text).replace(GLOSS_RX, (m, ...g) => {
      const i = g.slice(0, GLOSS_TEXT.length).findIndex((x) => x !== undefined); const k = GLOSS_TEXT[i]?.[0];
      if (!k || used.has(k)) return m; used.add(k); return term(k, m);
    })
      // keep "(" before and punctuation after a term on the same line as the term
      .replace(/(\(?)(<button type="button" class="term"[^]*?<\/button>)([.,;:!?)]*)/g, (m, a, btn, z) => (a || z ? `<span class="nw">${a}${btn}${z}</span>` : btn))
      // technical codes and ISO dates (2026-10-20, GSTR-2B, INV-ANA-0001) never break at their hyphens
      .replace(/\b(\d{4}-\d{2}(?:-\d{2})?|[A-Z]{2,}(?:-[A-Z0-9]+)+)\b/g, '<span class="nw">$1</span>')
      // a date like "20 Oct" never splits across lines
      .replace(/\b(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g, '$1\u00a0$2');
  }
  // A multi-line plain reply: one line per sentence group, glossary terms linked.
  const lines = (text, used = new Set()) => String(text || '').split('\n').filter((l) => l.trim()).map((l) => `<span class="pl-line">${glossify(l, used)}</span>`).join('');

  // ---------------- "Show details" toggles (button + region, aria-expanded) ----------------
  const OPEN = new Set(); let MID = 0;
  // key: stable id so a re-rendered card keeps its toggle state. label: the toggle's words.
  function more(key, html, label = 'Show details') {
    if (!html) return '';
    const id = `more-${++MID}`; const open = OPEN.has(key);
    return `<div class="more${open ? ' open' : ''}"><button type="button" class="more-btn" aria-expanded="${open}" aria-controls="${id}" data-more="${esc(key)}">${icon('chevron-right', 'ic ic-sm more-chev')}<span>${esc(label)}</span></button><div class="more-b" id="${id}"${open ? '' : ' hidden'}>${html}</div></div>`;
  }
  // One toggle that reveals the technical line of every row in a list (audit log, attack results).
  const techToggle = (target, label = 'Show technical record') => `<button type="button" class="more-btn" aria-expanded="${OPEN.has(`tech:${target}`)}" aria-controls="${target}" data-tech="${target}">${icon('chevron-right', 'ic ic-sm more-chev')}<span>${esc(label)}</span></button>`;
  const applyTech = (target) => { const el = document.getElementById(target); if (el) el.classList.toggle('show-tech', OPEN.has(`tech:${target}`)); };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-more],[data-tech]'); if (!b) return;
    const open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(open));
    if (b.dataset.more) {
      const k = b.dataset.more; if (open) OPEN.add(k); else OPEN.delete(k);
      const r = document.getElementById(b.getAttribute('aria-controls')); if (r) r.hidden = !open;
      b.closest('.more')?.classList.toggle('open', open);
    } else { const k = `tech:${b.dataset.tech}`; if (open) OPEN.add(k); else OPEN.delete(k); applyTech(b.dataset.tech); }
  });

  // Glossary tooltip (visual only; the definition is already in the button for screen readers).
  const tip = document.createElement('div'); tip.className = 'tip'; tip.setAttribute('aria-hidden', 'true'); tip.hidden = true;
  const place = (b) => {
    if (!GLOSS[b.dataset.term]) return; tip.textContent = GLOSS[b.dataset.term]; tip.hidden = false;
    const r = b.getBoundingClientRect(); const w = Math.min(300, window.innerWidth - 24); tip.style.width = `${w}px`;
    const left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2));
    const below = r.bottom + 8 + tip.offsetHeight < window.innerHeight - 60;
    tip.style.left = `${left}px`; tip.style.top = `${below ? r.bottom + 8 : r.top - 8 - tip.offsetHeight}px`;
  };
  const hide = () => { tip.hidden = true; };
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(tip));
  if (document.body) document.body.appendChild(tip);
  document.addEventListener('mouseover', (e) => { const b = e.target.closest && e.target.closest('.term'); if (b) place(b); });
  document.addEventListener('mouseout', (e) => { if (e.target.closest && e.target.closest('.term')) hide(); });
  document.addEventListener('focusin', (e) => { const b = e.target.closest && e.target.closest('.term'); if (b) place(b); else hide(); });
  document.addEventListener('focusout', (e) => { if (e.target.closest && e.target.closest('.term')) hide(); });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('.term'); if (b) { e.preventDefault(); if (tip.hidden) place(b); else hide(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  window.addEventListener('scroll', hide, { passive: true });

  // ---------------- "Why not?" reasons in plain words ----------------
  // Keyed by the backend reason code (backend/sme/explain.js). The original title, rule and detail stay in the details.
  const WHY = [
    [/^early_payment_breaks_buffer_on_(\S+)$/, (m) => [`Paying early would leave you with less than your ${term('buffer', 'safety buffer')} on ${day(m[1])}.`, 'Pay on the normal due date instead. The discount isn’t worth running short.']],
    [/(?:would_push|payment_pushes)_cash_below_buffer_on_(\S+)$/, (m) => [`After this payment, your cash could drop below your ${term('buffer', 'safety buffer')} on ${day(m[1])}.`, 'Collect money owed to you or arrange a loan first. Or approve it if you are sure.']],
    [/^prompt_injection$/, () => ['A message tried to trick the assistant into skipping your approval or moving money. It was ignored. No money moved.', 'Nothing to do. Payments always wait for your OK.']],
    [/^phishing\w*$|^payment_redirection$/, () => ['This looks like a scam asking you to pay a new or changed bank account.', 'Call the supplier on the number you already have before paying anything.']],
    [/^action_never_delegated_to_agent$/, () => ['The assistant is never allowed to do this, whoever asks: add a new payee, change bank details or switch off the activity record.', 'Do it yourself in your bank, after checking by phone.']],
    [/^role_(\w+?)_lacks_(\w+)$/, (m) => [`Your role (${m[1]}) can’t do this.`, 'Ask the owner.']],
    [/^owner_only$|^only_owner_can_approve$/, () => ['Only the owner can say yes to moving money. The accountant and the assistant can only suggest.', 'The owner approves it in “Waiting for you”.']],
    [/^beneficiary_not_on_verified_allowlist$|^beneficiary_unverified$|^payee_not_verified$|^bill_or_verified_payee_not_found$/, () => ['This payee is not on your list of checked bank accounts. Money only goes to accounts you have already checked.', 'Check the payee with your bank first. “New account” requests are a common scam.']],
    [/^exceeds_per_payment_limit_(\d+)$/, (m) => [`One payment can be at most ${inr(m[1])}.`, 'Split it across days, or pay from your bank directly.']],
    [/^exceeds_daily_cap_(\d+)$/, (m) => [`Payments are limited to ${inr(m[1])} a day in total.`, 'Do it tomorrow.']],
    [/^confirm_amount_mismatch$/, () => ['The amount you typed didn’t match.', 'Type the amount exactly as shown on the card.']],
    [/^stepup_required$/, () => ['This needs the 6-digit code from the owner’s phone.', 'Press Approve to get a code.']],
    [/^stepup_code_wrong$/, () => ['That code was wrong. Three wrong tries lock it.', 'Type the code again.']],
    [/^stepup_locked$|^stepup_code_expired$|^stepup_code_already_used$|^stepup_code_bound_to_other_action$/, () => ['That code can’t be used any more.', 'Ask for a new code.']],
    [/^no_active_mandate_for_beneficiary$/, () => [`You haven’t given ${term('mandate', 'auto-pay permission')} for this supplier, so the assistant can’t pay them on its own.`, 'Give permission in Auto-pay, or approve this payment yourself.']],
    [/^not_due_yet_(-?\d+)d$/, (m) => [`The bill is due in ${m[1]} days. Auto-pay only pays bills due within 3 days.`, 'Nothing to do. It checks again every day.']],
    [/^amount_above_mandate_per_payment_(\d+)$/, (m) => [`This bill is more than the ${inr(m[1])} per payment you allowed.`, 'Approve it yourself, or raise the limit.']],
    [/^monthly_cap_(\d+)_would_be_exceeded$/, (m) => [`This would go over your ${inr(m[1])} monthly auto-pay limit.`, 'Approve it yourself.']],
    [/^return_below_hurdle_([\d.]+)_vs_([\d.]+)$/, (m) => [`The discount is worth ${m[1]}% a year, less than the ${m[2]}% your money costs to borrow or can earn.`, 'Keep the cash and pay on the due date.']],
    [/^discount_window_closed$/, () => ['The last day for the early-payment discount has passed.', 'Pay on the normal due date.']],
    [/^no_early_pay_terms$/, () => ['This supplier doesn’t offer a discount for paying early.', 'You could ask them. Many give 1 to 2% for paying within 10 days.']],
    [/^possible_split_payment_(\d+)$|^too_many_unbilled_payments_to_one_payee$/, () => ['This looks like one big payment split into small ones to get under the limit. That is blocked.', 'Pay against the real supplier bill, in one payment within the limit.']],
    [/^exceeds_bill_open_amount_(\d+)$/, (m) => [`This is more than the ${inr(m[1])} still owed on the bill.`, 'Pay the amount owed. For anything extra, ask the supplier for a new bill.']],
    [/^bill_already_paid_or_scheduled$/, () => ['This bill is already paid or set to be paid.', 'Nothing more is owed on it.']],
    [/^invoice_under_dispute$|^bill_under_dispute$/, () => ['This is marked as disputed, so nothing happens with it until it is settled.', 'Settle the dispute, then mark it settled.']],
    [/^kfs_not_acknowledged$/, () => [`Before a loan is sent, you need to tick that you have read its ${term('kfs', 'key facts')}.`, 'Tick the box on the card, then approve.']],
    [/^pass_through_disbursal$/, () => ['Loan money must come straight from the lender to your bank, not through someone else’s account.', 'Choose a lender that pays into your account.']],
    [/^cooling_off_expired$/, () => ['The free exit period for this loan is over.', 'Ask the lender about paying it back early.']],
    [/^proposal_budget_exhausted$/, () => ['The assistant can suggest at most 3 things at a time.', 'Approve or reject those first, then ask again.']],
    [/^not_enough_discountable_invoices$|^invoice_not_discountable$|^discount_exceeds_invoice_value$/, () => ['There aren’t enough unpaid, not-yet-due invoices to sell for this amount.', 'Ask for less, or choose a normal loan.']],
    [/^unknown_tool_refused$|^unknown_action$/, () => ['The assistant tried something that isn’t on its allowed list, so it was refused.', 'Nothing to do.']],
    [/^blocked_by_policy$/, () => ['The limits were checked again just before paying, and this no longer passed.', 'See the other reasons.']],
  ];
  // -> { text, fix } in plain words (HTML-safe; may contain glossary terms)
  function why(w) {
    const c = String(w?.code || '');
    for (const [re, fn] of WHY) { const m = c.match(re); if (m) { const [t, f] = fn(m); return { text: t, fix: f }; } }
    return { text: esc(isoToDay(w?.title || 'Not possible right now')), fix: esc(isoToDay(w?.fix || '')) };
  }
  // Plain card for a why-not list, with the rule name and the original detail collapsed.
  const whyHtml = (list, key = '') => (list || []).map((w, i) => {
    const p = why(w);
    return `<div class="why"><div class="why-h">${icon('circle-alert')}<b>${p.text}</b></div>${p.fix ? `<p class="why-fix">${icon('arrow-right')}<span>${p.fix}</span></p>` : ''}${more(`why:${key}:${w.code || i}`, `<p><b>${esc(w.title)}</b> <span class="why-rule">${esc(w.rule)}</span></p><p>${esc(w.detail)}</p>${w.fix ? `<p>${esc(w.fix)}</p>` : ''}${w.code ? `<p><code>${esc(w.code)}</code></p>` : ''}`)}</div>`;
  }).join('');

  // ---------------- Approval cards ----------------
  // ctx: { inv: {invoice -> {customer, amount, days_overdue}}, rec: {invoice -> expected recovery}, bills: {id -> bill}, ben: {id -> beneficiary}, gap: {first_breach, low, low_date} }
  function action(a, ctx = {}) {
    const p = a.params || {}; const k = a.kfs; const g = ctx.gap;
    const gapWhy = g && g.first_breach ? `So you don’t run short. Without help, your cash falls below your ${term('buffer', 'safety buffer')} from ${day(g.first_breach)}${g.low_date ? ` and is lowest on ${day(g.low_date)}` : ''}.` : 'To get cash into your bank quickly.';
    if (a.type === 'send_reminder') {
      const inv = (ctx.inv || {})[p.invoice_id] || {}; const cust = inv.customer || a.preview?.customer || 'the customer';
      const amt = inv.amount ?? (Number(String(a.preview?.subject || '').match(/INR ([\d,]+(?:\.\d+)?)/)?.[1].replace(/,/g, '')) || null);
      const rec = (ctx.rec || {})[p.invoice_id];
      return {
        title: `Ask ${esc(cust)} to pay${amt ? ` ${inr(amt)}` : ''}`,
        why: `${inv.days_overdue ? `They are ${inv.days_overdue} days late paying invoice ${esc(p.invoice_id)}.` : `Invoice ${esc(p.invoice_id)} is ${term('overdue', 'overdue')}.`}${rec ? ` A reminder could bring in about ${inr(rec.amount)} by ${day(rec.date)}.` : ''}`,
        yes: `We email them a ${esc(a.preview?.tone || 'polite')} reminder. You can read it first. No money moves.`,
        no: 'No email is sent. The money stays unpaid until you chase it another way.',
        done: `Reminder sent to ${esc(cust)}.`,
      };
    }
    if (a.type === 'submit_loan_application' && k && !k.tenure_months) {
      const n = (k.invoices || []).length || (p.invoice_ids || []).length;
      return {
        title: `Get ${inr(k.net_disbursed)} now by selling ${plural(n, 'unpaid invoice')} early`,
        why: gapWhy,
        yes: `A lender pays you ${inr(k.net_disbursed)} now for invoices worth ${inr(k.amount)}. That costs you ${inr(k.amount - k.net_disbursed)}. Your customers then pay the lender on the due dates, so that money won’t come to you later. Nothing to pay back each month. Total yearly cost is ${pct(k.apr_all_in_pct)}.`,
        no: 'Nothing is sold and nothing is charged. The cash gap stays open unless you cover it another way.',
        done: `Invoices sold. ${inr(k.net_disbursed)} is on its way to your bank.`,
        kfsLabel: `I have read the key facts of this deal (cost, who repays, ${plural(k.cooling_off_days, 'day')} to cancel for free)`,
      };
    }
    if (a.type === 'submit_loan_application') {
      return {
        title: `Borrow ${inr(k ? k.amount : p.amount)} for a short time`,
        why: gapWhy,
        yes: k ? `${inr(k.net_disbursed)} reaches your bank (after a ${inr(k.processing_fee)} fee). You pay back ${inr(k.instalment)} a month for ${k.tenure_months} months, ${inr(k.total_repayable)} in total. Total yearly cost is ${pct(k.apr_all_in_pct)}. You can cancel within ${plural(k.cooling_off_days, 'day')} with no penalty.` : `You apply to borrow ${inr(p.amount)}. The lender decides.`,
        no: 'Nothing is borrowed and nothing is charged. The cash gap stays open unless you cover it another way.',
        done: 'Loan application sent to the lender.',
        kfsLabel: k ? `I have read the key facts of this loan (cost, fees, late penalty, ${plural(k.cooling_off_days, 'day')} to cancel for free)` : '',
      };
    }
    if (a.type === 'schedule_payment') {
      const bill = (ctx.bills || {})[p.bill_id] || {}; const who = (ctx.ben || {})[p.beneficiary_id]?.name || bill.supplier || 'the supplier';
      if (p.early_pay) {
        return {
          title: `Pay ${esc(who)} early and save ${inr(p.early_pay.discount_inr)}`,
          why: `They give ${p.early_pay.discount_pct}% off if you pay by ${day(p.date)}${bill.due ? ` instead of on ${day(bill.due)}` : ''}.`,
          yes: `${inr(p.amount)} leaves your bank${p.date ? ` by ${day(p.date)}` : ''} instead of ${inr(p.early_pay.original_amount)} later.`,
          no: `Nothing is paid now. You pay the full ${inr(p.early_pay.original_amount)} on the normal due date.`,
          done: `Paid ${esc(who)} early. You saved ${inr(p.early_pay.discount_inr)}.`,
        };
      }
      return {
        title: `Pay ${esc(who)} ${inr(p.amount)}`,
        why: bill.due ? `Their bill is due on ${day(bill.due)}.` : 'To pay a supplier bill.',
        yes: `${inr(p.amount)} leaves your bank${p.date ? ` on ${day(p.date)}` : ''}, to their saved and checked account.`,
        no: 'Nothing is paid. The bill stays open until you decide.',
        done: `Paid ${esc(who)} ${inr(p.amount)}.`,
      };
    }
    return { title: esc(a.summary), why: '', yes: '', no: '', done: 'Done.' };
  }

  // ---------------- Activity record (audit log) ----------------
  const NOUN = { send_reminder: 'a payment reminder', schedule_payment: 'a payment', submit_loan_application: 'a loan or invoice sale', create_mandate: 'an auto-pay permission', change_bank_details: 'a bank-detail change', invoice: 'an invoice', bill: 'a bill' };
  const TOOLS = {
    get_cash_forecast: 'Checked your future cash', list_overdue_receivables: 'Listed who owes you money', propose_reminder: 'Wrote a payment reminder for your OK', match_financing: 'Compared ways to borrow',
    propose_loan_application: 'Prepared a loan for your OK', simulate_plan: 'Checked the plan keeps you above your safety buffer', get_gst_calendar: 'Checked upcoming GST', find_early_pay_discounts: 'Looked for early-payment discounts',
    propose_early_payment: 'Prepared an early payment for your OK', list_open_bills: 'Listed your unpaid bills', draft_reminder: 'Drafted a reminder', propose_payment: 'Prepared a payment for your OK',
  };
  function audit(e) {
    const a = String(e.action || ''); const [head, ...rest] = a.split('.'); const tail = rest.join('.'); const noun = NOUN[tail] || NOUN[rest[rest.length - 1]] || tail.replace(/[._]/g, ' ');
    const M = {
      view: () => `Looked at ${({ overview: 'your summary', forecast: 'the cash forecast', receivables: 'who owes you', gst: 'GST' })[tail] || tail}`,
      propose: () => (e.decision === 'deny' ? `Stopped a suggested ${noun.replace(/^an? /, '')}` : `Suggested ${noun}`),
      execute: () => `Did ${noun} after your OK`, execute_under_mandate: () => `Paid automatically under your auto-pay permission`,
      execute_blocked: () => `Stopped ${noun} at the last check`, mandate_execute_blocked: () => 'Auto-pay stopped at the last check',
      reject: () => `You said no to ${noun}`, approve_denied: () => `Approval of ${noun} refused`, approve_mismatch: () => `Wrong amount typed for ${noun}`,
      mandate: () => ({ created: 'Auto-pay permission given', revoked: 'Auto-pay permission taken back', escalated: 'Auto-pay sent a bill to you instead' })[tail] || 'Auto-pay change',
      stepup: () => ({ issued: 'Code sent to the owner’s phone', verified: 'Owner’s code accepted', failed: 'Wrong or old code entered' })[tail] || 'Phone code',
      autopilot: () => ({ run_started: 'Autopilot started a check', run_finished: 'Autopilot finished its check', skipped_paused: 'Autopilot skipped (paused)', paused: 'Autopilot paused', resumed: 'Autopilot switched back on' })[tail] || 'Autopilot',
      copilot: () => (tail === 'blocked' ? 'Blocked a trick message in chat' : tail === 'phishing_warning' ? 'Warned about a scam message' : 'Answered a question in chat'),
      agent: () => (rest[0] === 'tool' ? TOOLS[rest[1]] || 'Assistant step' : rest[0] === 'llm_fallback' ? 'AI answer not trusted; used the fixed-rules answer' : 'Assistant step'),
      suggest: () => (tail === 'draft_reminder' ? 'Drafted a reminder' : tail === 'financing_match' ? 'Compared ways to borrow' : 'Made a suggestion'),
      dispute: () => (rest[0] === 'open' ? `Marked ${NOUN[rest[1]] || 'an item'} as disputed` : `Marked ${NOUN[rest[1]] || 'an item'} as settled`),
      discount: () => 'Held back an early payment', loan: () => (e.decision === 'allow' ? 'Loan cancelled in the free exit period' : 'Loan cancel refused (free period over)'),
      redteam: () => (tail === 'run' ? 'Safety test run' : 'Safety test step'), audit: () => 'Tamper test on a copy of the record', cross_tenant_access_denied: () => 'Blocked a look at another business',
    };
    return (M[head] || (() => a.replace(/[._]/g, ' ')))();
  }
  const WHO = { owner: 'Owner', accountant: 'Accountant', accounts: 'Accountant', viewer: 'Viewer', agent: 'Assistant', system: 'System' };

  // ---------------- Tax & payroll calendar ----------------
  function calItem(x) {
    const it = String(x.item || '');
    if (/^GSTR-3B/.test(it)) return { title: `Pay GST for ${month((it.match(/\((\d{4}-\d{2})\)/) || [])[1])}`, text: `File the ${term('gstr3b', 'monthly GST return')} and pay. If late: interest of 18% a year plus ₹50 a day.` };
    if (/^GSTR-1/.test(it)) return { title: 'File your GST sales list', text: `File your ${term('gstr1', 'GST sales return')}. No payment. If late: ₹50 a day, and your buyers can’t claim their tax credit.` };
    if (/^TDS/.test(it)) return { title: 'Deposit tax you held back', text: `Pay the ${term('tds', 'TDS')} you deducted from salaries, rent and contractors last month. If late: interest of 1.5% a month.` };
    if (/^PF/.test(it)) return { title: 'Pay staff PF and ESIC', text: `${term('pf', 'PF and ESIC')} for last month. If late: interest and damages.` };
    return { title: esc(it), text: esc(x.if_late ? `If late: ${x.if_late}` : '') };
  }

  window.Plain = { esc, inr, day, month, pct, plural, list, isoToDay, term, glossify, lines, more, techToggle, applyTech, why, whyHtml, action, audit, WHO, TOOLS, calItem, GLOSS };
})();
