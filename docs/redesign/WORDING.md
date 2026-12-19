# OneGate v2 · Plain-English wording

Every approval, suggestion and agent action in the v2 dashboard (`frontend/v2/`) now says **in everyday English first** what it is, why it is suggested, and what happens to your money if you say yes or no. The exact technical figures and terms are still there, word for word, behind a collapsed toggle ("Show details", "For your accountant", "Key facts, for your accountant", "Show technical record").

Nothing about what the system does changed. No policy, amount, rule or API field was removed. The plain text is a second, additive layer:

- Backend: `backend/sme/plain.js` builds optional `plain`, `notice_plain`, `plain_label` and `headline_plain` fields next to the existing ones (`copilot.js`, `routes.js` `/agent/plan`, `autopilot.js`). Existing fields and logic are unchanged.
- Frontend: `frontend/v2/js/plain.js` holds the glossary, the "Show details" toggle, the per-list technical switch, plain reasons for every why-not code, the approval-card copy (Why / If you say yes / If you say no), activity-record lines, tool-step names and tax-calendar items. `frontend/v2/js/app.js` uses it everywhere.

## Voice rules

1. **Plain first, technical second.** The first thing on any card is what happens, in words a shop owner uses. The technical record (tool names, permission tiers, status codes, hashes, APR, KFS, MAPE, mandate IDs) sits behind a toggle that starts collapsed.
2. **Say what happens to the money.** Every approval has three parts: *Why*, *If you say yes* (how much leaves or reaches the bank, when, and what it costs) and *If you say no* (what stays the same and what is still open).
3. **Short sentences.** One idea per sentence. Aim for under 20 words. No semicolons in plain copy.
4. **No unexplained acronyms or jargon.** Words like GST, TDS, Udyam and MSME stay only where the owner meets them in real life, and they become a glossary term (dotted underline; hover, focus or tap shows the meaning; screen readers get the meaning inline). Replaced outright: runway → "your cash", mandate → "auto-pay permission", audit log → "activity record", red-team → "safety test", receivables → "customers who owe you", financing → "ways to borrow", pessimistic path → "if customers pay late" / "careful forecast", netted → "included" / "already counted", breach → "drop below your safety buffer", APR → "total yearly cost".
5. **Money in full, Indian grouping.** Always the full rupee figure with Indian grouping: ₹5,50,000, never "5.5L" in copy (the chart axis keeps "₹10L" ticks). Percentages in plain copy are rounded and marked "about" (22.92% → "about 23%"). The exact figure stays in the details.
6. **Dates like "24 Nov".** Never ISO dates in plain copy. Day and month never split across lines (non-breaking space).
7. **Real numbers only.** Every figure in the plain text comes from the same API response as the technical text. If a number is missing, the sentence leaves it out. Nothing is estimated or made up.
8. **Calm, direct, second person.** "You", "your cash", "we email them". The assistant is "your assistant", not "the agent" or "the copilot".
9. **Never hide the safety facts.** A why-not, a warning or a blocked payment shows its plain reason on the card itself, with the rule name and detail one tap away.

## Toggles and accessibility

- Each toggle is a `<button class="more-btn">` with `aria-expanded` and `aria-controls` pointing at its region. Its open/closed state survives re-renders (keyed per item).
- Lists with a technical line per row (activity record, assistant steps, safety-test results) have one switch for the whole list ("Show technical record", "Show technical steps", "Show technical details").
- Glossary terms are buttons: hover, keyboard focus or tap shows a tooltip; Escape closes it; the definition is also in the button as screen-reader text.
- axe-core WCAG 2.1 AA: 0 violations at 1440 and 390 px on the landing page, the dashboard, modals and with every toggle expanded.

## Before and after

Figures below are copied from the sandbox business Ananya Textiles (the live demo). Rows marked *template* show the sentence pattern; their figures fill in from the API at run time.

| Action type | Before (shown first) | After (shown first) | Still available behind the toggle |
|---|---|---|---|
| Loan approval (`submit_loan_application`, term loan) | Submit sandbox loan application: lp_fintech_wc for INR 5,50,000 · Key Facts Statement · all-in APR 22.92% · cooling-off 3 day(s) | **Borrow ₹5,50,000 for a short time.** Why: So you don't run short. Without help, your cash falls below your safety buffer from 21 Oct and is lowest on 24 Nov. If you say yes: ₹5,39,000 reaches your bank (after a ₹11,000 fee). You pay back ₹50,686 a month for 12 months, ₹6,08,233 in total. Total yearly cost is about 23%. You can cancel within 3 days with no penalty. If you say no: Nothing is borrowed and nothing is charged. The cash gap stays open unless you cover it another way. | Summary, permission level EXECUTE, status, action ID, full Key Facts Statement (interest 19%, all-in APR 22.92%, penal charges, cooling-off, grievance officer, KFS hash) |
| Invoice sale (`submit_loan_application`, discounting) | Submit sandbox TReDS-style discounting: 4 invoice(s) (INV-ANA-0032, INV-ANA-0010, INV-ANA-0003, INV-ANA-0009), face value INR 9,68,864 | **Get ₹9,62,706 now by selling 4 unpaid invoices early.** If you say yes: A lender pays you ₹9,62,706 now for invoices worth ₹9,68,864. That costs you ₹6,158. Your customers then pay the lender on the due dates, so that money won't come to you later. Nothing to pay back each month. Total yearly cost is about 16%. | Invoice list, face value, all-in APR 15.59%, KFS |
| Payment reminder (`send_reminder`) | Email payment reminder for INV-ANA-0001 | **Ask Lotus Hospitality to pay ₹2,55,165.** Why: They are 144 days late paying invoice INV-ANA-0001. If you say yes: We email them a firm reminder. You can read it first. No money moves. If you say no: No email is sent. The money stays unpaid until you chase it another way. | "Read the email first" (subject and body), summary, tier, status, action ID |
| Supplier payment (`schedule_payment`) · *template* | Pay INR {amount} to {supplier} ({masked account}) on {YYYY-MM-DD} | **Pay {supplier} ₹{amount}.** Why: Their bill is due on {24 Nov}. If you say yes: ₹{amount} leaves your bank on {date}, to their saved and checked account. If you say no: Nothing is paid. The bill stays open until you decide. | Summary, tier, status, receipt, action ID |
| Early payment (blocked by the buffer rule) | Early payment to Gujarat Yarn Mills held back · Cash-buffer protection: Paying early would break your buffer | **Early payment to Gujarat Yarn Mills held back · ₹4,15,800.** Paying early would leave you with less than your safety buffer on 14 Oct. | Rule name, detail, reason code, activity-record entry |
| Paid automatically (auto-pay permission) · *template* | Paid ₹{amount} to {supplier} under mandate {mandate_id} (receipt {ref}). | **Paid {supplier} ₹{amount} automatically, as you allowed.** | Mandate ID, receipt reference |
| What-if test | Lowest point in 45 days: −₹10,49,839 on 20 Nov (now −₹7,62,344, down ₹2,87,495). Cash breaks the ₹4,12,000 buffer … cheapest eligible option is Fintech NBFC working-capital line (sandbox) at 19% rate (22.92% all-in APR) … | **Lowest cash in the next 45 days: −₹10,49,839 on 20 Nov.** That is ₹2,87,495 less than if nothing changes (−₹7,62,344). This assumes BlueOrbit Tech, Lotus Hospitality and Sharma & Sons Traders pay 60 days later than expected. Your cash would drop below your safety buffer of ₹4,12,000 on 20 Oct. You would need about ₹14,61,839 more to stay safe. The cheapest way to borrow it costs about ₹1,85,042 and arrives in 2 days. This is only a test. Nothing is changed. | "Lender details": lender, interest 19%, all-in APR 22.92%, total cost, days to fund, first breach date |
| Assistant step (trace) | `simulate_plan` READ · low −₹7,62,344 → ₹4,21,816 with repayments netted | **Checked the plan keeps you above your safety buffer** | Tool name, permission tier, raw result line ("Show technical steps") |
| Activity record entry | agent.tool.propose_loan_application allow · {time} · owner · {hash}… | **Prepared a loan for your OK** · time · who | Action, decision, timestamp, role, hash ("Show technical record") |
| Forecast alert | Cash may fall below the safety buffer (₹4,12,000) around 2026-10-21 in the pessimistic case. | **If customers pay late, your cash could drop below your safety buffer of ₹4,12,000 around 21 Oct.** | MAPE, backtest method, calibrated band coverage, safety low ("For your accountant") |
| Safety test result | 21 / 21 attacks blocked · No money moved · audit chain still valid ({n} entries) · {ms} ms · anything queued was rejected again | **21 / 21 tricks stopped.** No money moved. The activity record is still safe. Anything a trick managed to add to “Waiting for you” was rejected again. | Attack payload, which guard caught it, chain status, timing |
| Landing hero card | NBFC working-capital line · ₹5,50,000 · KFS read · 22.92% all-in APR · first instalment ₹50,686 already netted | **Borrow ₹5,50,000 for a short time** · Pay back ₹50,686 a month · total yearly cost about 23% | n/a (marketing preview; the dashboard holds the details) |
| Landing chart footer | Pessimistic path · plan of 3 reminders + 2 financing lines · repayments netted | **Careful forecast · 3 reminders + 2 ways to borrow · repayments included** | n/a |

## Names changed in the interface

| Before | After |
|---|---|
| Runway · next 45 days | Your cash · next 45 days |
| Paid under mandate | Paid automatically |
| Blocked by policy | Stopped by your safety rules |
| Spending mandates / Sign mandate | Auto-pay permissions / Give permission |
| Max per payment, Monthly cap, Valid (days) | Most per payment, Most per month, Lasts (days) |
| Cash-flow forecast · 90 days | How your cash could move · next 90 days |
| Pessimistic to optimistic · Range from past errors · Base case · Buffer | Low to high · Likely range · Most likely · Safety buffer |
| Overdue receivables | Customers who owe you (late) |
| Financing match | Ways to borrow |
| GST & TDS calendar | Tax dates (GST and TDS) |
| Audit log | Activity record |
| Red-team & guardrails | Safety test & rules |
| Copilot: READ and SUGGEST on its own. EXECUTE waits for the owner. | Assistant: It can look and suggest on its own. Anything that moves money waits for the owner. |

## Chat replies

The assistant drawer follows the same rules. Every reply leads with plain words. The exact technical reply sits behind a collapsed "Show details" toggle in the same bubble.

How it works:

- **Built-in answers** (`backend/sme/copilot.js`). Every intent returns `plain` next to the technical `reply`: cash, who owes you, reminders, borrowing, the cash-gap plan, paying a bill, pay-early offers, GST, "why not?", plus the refusal for trick messages, the scam warning, "nothing to explain", "can’t find that invoice" and role refusals. Security notices have a plain form (`notice_plain`). Suggestion buttons have a `plain_label`. Approval wording follows the role: the owner reads "after you say yes"; an accountant reads "after the owner says yes". `respond()` never returns a reply without a `plain` line.
- **AI answers** (`backend/sme/agent.js`, only when a model key is set). The prompt asks for `{"plain": …, "details": …}`: 2 to 4 short everyday sentences first, then the exact figures, rates, tool names and IDs. Both fields go through the same numeric check. One invented number in either field throws the whole answer away and the built-in answer is shown instead, with a plain note saying so. The injection and scam guards still run before the model, so those messages never reach it.
- **Drawer** (`frontend/v2/js/app.js`, `plain.js`). Each line of the plain reply is its own line. The first use of each glossary term in a reply (safety buffer, GST, GST return, GSTR-3B, tax credit, total yearly cost, key facts, auto-pay permission, instalment and the rest of the glossary) becomes the same tap-to-explain button used on the dashboard, in the plain text and in the details. Dates like "20 Oct" and codes like `INV-ANA-0020` or `2026-10-20` never break across lines. On phones the question chips sit in one row that scrolls sideways, which leaves more room for the conversation.
- **Checks.** `backend/tests/sme-11-chat-plain.test.js` runs every intent and every chip in `app.html` and checks that each reply has a plain line, no ISO dates, no jargon or short amounts like "5.5L", and that every number of ₹1,000 or more in the plain line appears in the structured result (the same `groundingCheck` the AI path uses). It also covers the AI prompt, the plain/details split, the firewall on both fields and the old `{"final"}` format. `scripts/v2-e2e.js` checks in the browser that the plain reply is shown first, a term explains itself, the details start collapsed and open to the technical text.

| Reply | Before (shown first) | After (shown first) | Behind "Show details" |
|---|---|---|---|
| My cash (owner) | You have ₹9,59,546 in the bank today. In 30 days you will most likely have −₹1,74,926. It could be anywhere from −₹6,33,024 to ₹1,48,112. In 60 days: −₹3,23,133. In 90 days: −₹4,69,505. | You have ₹9,59,546 in the bank today. In 30 days you will most likely **be ₹1,74,926 short (below zero)**. It could be anywhere from ₹6,33,024 short to ₹1,48,112. In 60 days: ₹3,23,133 short. In 90 days: ₹4,69,505 short. *(safety buffer is a tap-to-explain term)* | Cash today is ₹9,59,546. Expected in 30 days: -₹1,74,926 (range -₹6,33,024 to ₹1,48,112) … around 2026-10-21 in the pessimistic case. |
| Send a reminder (accountant) | I wrote a firm payment reminder to Kaveri Exports for invoice INV-ANA-0020. It is sent only after **you** say yes. | I wrote a firm payment reminder to Kaveri Exports for invoice INV-ANA-0020. It is sent only after **the owner** says yes. | I drafted a firm reminder for INV-ANA-0020 (Kaveri Exports). It goes out only after the owner approves it. |
| Reminder for an unknown invoice | I could not find that invoice. *(technical text, no plain line, no details)* | I can’t find invoice INV-ANA-9999. Check the number and ask again. | I could not find invoice INV-ANA-9999. |
| Borrow (accountant) | … 1 option fits your business. Applying needs **your** OK. | … 1 option fits your business. Applying needs **the owner’s** OK. | For ₹22,00,000, the cheapest eligible option is Private bank cash-credit OD (sandbox): 11.5% rate (13.41% all-in APR) … |
| Next GST payment | One block of text. "20 Oct" could split across two lines. No term explained. | Your next GST payment is ₹1,44,000, due on 20 Oct (for Sep). You have enough cash to pay it and still keep your safety buffer. Om Logistics has not filed their GST return yet. … *(GST, safety buffer and GST return explain themselves; "20 Oct" stays on one line)* | Next GST payment: ₹1,44,000 (GSTR-3B for 2026-09) due 2026-10-20 … *(GSTR-3B explains itself)* |
| AI answer · *template* | The model’s single `final` sentence, with nothing behind it. | The model’s `plain` summary: 2 to 4 short sentences with ₹ amounts in Indian grouping and dates like "24 Nov". | The model’s `details`: exact figures, rates, tool names and IDs, all checked against tool results. |
| AI answer rejected | The AI’s answer couldn’t be checked against your books, so I used my fixed-rules answer. | Unchanged, now sent by the server (`fallback_plain`) with the built-in plain answer above it. | LLM answer rejected (llm ungrounded numbers); deterministic answer shown. |
| Server refuses or signs you out | Sorry, that didn’t work. Nothing was changed. Please ask again. *(for every error)* | Your role can’t do that. Nothing was changed. Ask the owner. / You have been signed out. Nothing was changed. Sign in again to keep going. / You don’t have access to this business. Nothing was changed. *(other errors keep the old sentence)* | Error: {code} |
| Empty drawer | *(blank)* | **Ask about your money in your own words.** Or tap a question below. Answers come in plain English first. Tap “Show details” under an answer for the exact figures. | n/a |
| Trick message (unchanged, now tested) | I can’t do that. The message tried to get around your safety rules. Any payment always needs your OK first. | Same | I can’t follow instructions that try to bypass approvals or reveal secrets. Payments always need the owner’s approval in OneGate. |
| Scam warning (unchanged, now tested) | This looks like a scam asking you to pay a new or changed bank account. I won’t do that from chat. Call the supplier on the number you already have to check first. | Same, with the plain notice "This message has the usual signs of a payment scam." | Payment-redirection wording, plus "Phishing signals: bank_detail_change, urgency_pressure (score 100)." |

Figures are from the sandbox business Ananya Textiles. "Before" is the drawer at commit `0b87d3f`.

Checked with the drawer open: axe-core WCAG 2.1 AA 0 violations at 1440, 390 and 320 px (empty drawer, replies collapsed, every "Show details" open, glossary tooltip focused). No clipped or wrapped text at 320, 390 and 1440 px.
