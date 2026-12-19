// ============================================================
// OneGate SME: plain-English summaries (additive, display only)
// The v2 dashboard shows these first and keeps the technical text
// (`reply`, `text`, `why_not`) behind a "Show details" toggle.
// Rules: short everyday sentences, no unexplained acronyms, full ₹
// amounts in Indian grouping, dates like "24 Nov". Every number here is
// copied from the structured result the technical text was built from;
// nothing is estimated or invented, and no decision is made here.
// ============================================================
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (iso) => { if (!iso) return ''; const [, m, d] = String(iso).slice(0, 10).split('-').map(Number); return `${d} ${MON[m - 1]}`; };
const month = (period) => { const m = Number(String(period || '').split('-')[1]); return m ? MON[m - 1] : String(period || ''); };
const inr = (n) => `${Number(n) < 0 ? '−' : ''}₹${Math.abs(Math.round(Number(n) || 0)).toLocaleString('en-IN')}`;
const pct = (n) => `about ${Math.round(Number(n))}%`;
const list = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** One forecast alert in plain words. */
function alert(a, buffer) {
  if (!a) return '';
  if (a.type === 'buffer_breach') return `If customers pay late, your cash could drop below your safety buffer${buffer != null ? ` of ${inr(buffer)}` : ''} around ${day(a.date)}.`;
  if (a.type === 'negative_balance') return `Even in the most likely case, your bank balance goes below zero around ${day(a.date)}.`;
  return a.message || '';
}

/** The cash-gap plan (agent.planCashGap result) in plain words, one sentence group per line. */
function plan(p, role = 'owner') {
  if (!p) return '';
  const r = p.result || {};
  if (!p.gap) {
    const low = r.lowest || {};
    return `You have enough cash for now. Even if customers pay late, your lowest cash is ${inr(low.low)} on ${day(low.date)}, which is ${inr(r.headroom)} more than your safety buffer. You don’t need to borrow.`;
  }
  const sim = r.simulation || {};
  const lines = [];
  lines.push(`If customers pay late, your cash could fall to ${inr(sim.lowest_before?.low)} by ${day(sim.lowest_before?.date)}. That is ${inr(p.gap)} less than the safety buffer you want to keep (${inr(sim.safety_buffer)}). The trouble starts on ${day(p.breach_date)}.`);
  let n = 1;
  const chase = r.chase || [];
  if (chase.length) {
    const late = r.expected_recovery > 0 && r.residual === p.gap;
    lines.push(`Step ${n++}: Send payment reminders to ${list(chase.map((c) => c.customer))}. They could bring in about ${inr(r.expected_recovery)}.${late ? ' This money may come too late for the first shortfall.' : ''}`);
  }
  for (const l of (r.financing?.lines || [])) {
    const s = (sim.financing_lines || []).find((x) => x.product_id === l.product_id) || {};
    if (l.invoice_ids && l.invoice_ids.length) {
      const net = (sim.expected_inflows || []).find((x) => x.source === l.product_id);
      lines.push(`Step ${n++}: Sell ${plural(l.invoice_ids.length, 'unpaid invoice')} (worth ${inr(l.amount)}) to a lender before ${l.invoice_ids.length > 1 ? 'they are' : 'it is'} due.${net ? ` About ${inr(net.amount)} reaches you on ${day(s.disbursal_date)}.` : ''} It costs ${inr(s.cost)}. Your customers then pay the lender instead of you, so there is nothing to pay back each month.`);
    } else {
      const rep = (sim.repayments_in_horizon || []).find((x) => x.source === l.product_id);
      lines.push(`Step ${n++}: Borrow ${inr(l.amount)} for a short time.${rep ? ` You pay it back in monthly instalments of ${inr(rep.amount)}, starting ${day(rep.date)}.` : ''} Interest and fees come to about ${inr(s.cost)} in total. Total yearly cost is ${pct(s.all_in_apr_pct)}.`);
    }
  }
  if (!r.financing && r.residual > 0) lines.push(`No lender here can give you the remaining ${inr(r.residual)} in time. You could ask your biggest supplier for a little more time to pay.`);
  lines.push(sim.first_breach_after_plan
    ? `If you say yes to all of this, your lowest cash improves to ${inr(sim.lowest_after?.low)} on ${day(sim.lowest_after?.date)}. But it still drops below your safety buffer on ${day(sim.first_breach_after_plan)}.`
    : `If you say yes to all of this, your lowest cash becomes ${inr(sim.lowest_after?.low)} on ${day(sim.lowest_after?.date)}. That stays above your safety buffer, even after loan repayments.`);
  const cards = (p.cards || []).length;
  if (cards) lines.push(role === 'owner' ? `${plural(cards, 'step')} ${cards === 1 ? 'is' : 'are'} waiting for your OK. Nothing happens until you say yes.` : `${plural(cards, 'step')} ${cards === 1 ? 'is' : 'are'} waiting for the owner’s OK. Nothing happens until they say yes.`);
  return lines.join('\n');
}

/** GST next-payment status in plain words (from gst.calendar().next). */
function gstNext(n) {
  if (!n) return 'There is no GST payment due in the next few weeks.';
  const cash = n.status === 'covered' ? 'You have enough cash to pay it and still keep your safety buffer.'
    : n.status === 'tight' ? 'You can pay it, but cash gets tight if a supplier’s tax credit is held up.'
      : n.status === 'short' ? 'After paying it, your cash would be below your safety buffer. Still pay on time: paying late costs more than a short loan.' : '';
  const risk = n.itc_at_risk ? ` ${list(n.itc_at_risk_from)} ${n.itc_at_risk_from.length > 1 ? 'have' : 'has'} not filed their GST return yet. Ask them to file soon, or you may have to pay ${inr(n.itc_at_risk)} more now and claim it back later.` : '';
  return `Your next GST payment is ${inr(n.net_cash_payable)}, due on ${day(n.due)} (for ${month(n.period)}). ${cash}${risk}`;
}

/** Plain sentence for a "why not" reason code (falls back to the explain() card's own title and fix). */
function why(w) {
  const c = String(w?.code || '');
  let m;
  if ((m = c.match(/^early_payment_breaks_buffer_on_(\d{4}-\d{2}-\d{2})$/))) return `Paying early would leave you with less than your safety buffer on ${day(m[1])}. Pay on the normal due date instead.`;
  if ((m = c.match(/(?:would_push|payment_pushes)_cash_below_buffer_on_(\d{4}-\d{2}-\d{2})$/))) return `After this payment, your cash could drop below your safety buffer on ${day(m[1])}.`;
  if (c === 'prompt_injection') return 'A message tried to trick the assistant into skipping your approval. It was ignored. No money moved.';
  return [w?.title, w?.fix].filter(Boolean).join('. ').replace(/\.\./g, '.');
}

module.exports = { plan, alert, gstNext, why, day, inr, list, plural, pct };
