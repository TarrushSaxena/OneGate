<div align="center">

# OneGate SME

**A cash-flow assistant for small Indian businesses. It spots a cash shortfall weeks ahead, plans how to cover it, and moves no money until the owner says yes.**

FinTechathon 2026 · International Track · Topic E: SME Finance Copilot<br>
Designed and developed by Tarrush Saxena · Bennett University, India · submitted under Team GateKeepers

[![Node.js](https://img.shields.io/badge/Node.js-20.11%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-Backend-000000?logo=express&logoColor=white)](backend/)
[![License](https://img.shields.io/badge/License-MIT-2563eb)](LICENSE)
[![Sandbox](https://img.shields.io/badge/Data-Synthetic%20only-64748b)](docs/sandbox-evidence/SUMMARY.md)

[Quick start](#quick-start) · [How it works](#how-it-works) · [Safety](#safety-and-security) · [Tests](#tests) · [Demo video (4:34)](https://drive.google.com/file/d/1k9TLX-zRLWj-EsbKLIG_YcX9Gne9lPMM/view?usp=drivesdk) · [Technical documentation](docs/TECHNICAL_DOCUMENTATION.md)

<img src="docs/redesign/screenshots/landing-1440.png" alt="OneGate landing page: headline 'See the cash gap coming. Close it on your terms.' next to a live 45-day cash chart for Ananya Textiles and a loan approval card waiting for a one-time code" width="900">

</div>

> **Sandbox prototype.** All businesses, bank balances, invoices, lenders and messages are synthetic. No real payment rail, lender or messaging gateway is connected, and no real money moves.

## The problem

Most small businesses in India find out they are short of cash when a payment bounces. Late customer payments sit in a spreadsheet. Loans are hard to compare on what they really cost. GST is due on the 20th whether customers have paid or not. And an AI assistant that can "just pay the supplier" is one forged invoice note away from paying a scammer.

## What OneGate does

OneGate reads the business's bank history, unpaid invoices and bills, and forecasts cash day by day for the next 90 days. When it sees the balance dropping below the safety buffer the owner has set, it builds a plan: which customers to chase first, whether to sell a few unpaid invoices early, and which loan is cheapest once fees and repayments are counted. It checks that the whole plan actually keeps cash above the buffer, then puts each step in front of the owner as a card that says, in plain English, what happens to their money if they say yes or no.

Nothing that moves money happens on its own. The owner re-types the exact amount and enters a one-time code sent to their phone. The rules that decide what the assistant may do live in code, not in the AI model.

In the sandbox business **Ananya Textiles**, cash falls below the ₹4,12,000 safety buffer from 21 Oct and reaches **−₹7,62,344** on 24 Nov if customers pay late. The assistant's plan (3 payment reminders, 4 invoices sold early and a ₹5,50,000 short-term loan) lifts the lowest point to **₹4,21,816**, above the buffer even after loan repayments. That is 9 tool steps and 5 approval cards. These are simulated forecast outcomes on synthetic data, not real savings.

## Screenshots

| Dashboard | Approval in plain English |
| :---: | :---: |
| <img src="docs/redesign/screenshots/dashboard-1440.png" alt="Dashboard: cash today ₹9,59,546, a 45-day chart with and without the plan, and the plan waiting for the owner" width="440"> | <img src="docs/redesign/screenshots/approval-card-1440.png" alt="Approval card: Borrow ₹5,50,000 for a short time, with Why, If you say yes and If you say no in everyday words" width="300"> |
| Cash today, the next 45 days with and without the plan, and what is waiting for the owner. | Every approval says why, what happens if you say yes, and what happens if you say no. |

| One-time code on the owner's phone | Assistant | Phone |
| :---: | :---: | :---: |
| <img src="docs/redesign/screenshots/approval-otp-1440.png" alt="Approval lanes: Waiting for you, Paid automatically, Stopped by your safety rules, with a 6-digit code shown on a simulated owner's phone" width="300"> | <img src="docs/redesign/screenshots/assistant-1440.png" alt="Assistant drawer: a plain-English GST answer with a Show details toggle, and a blocked trick message" width="300"> | <img src="docs/redesign/screenshots/dashboard-390.png" alt="Dashboard on a 390 px phone screen" width="150"> |
| The code goes to a (simulated) phone, never onto the card. | Plain answers first; exact figures behind "Show details". Trick messages are refused. | Works down to 320 px wide. |

## Key features

- **Cash forecast.** Day-by-day low, likely and high paths for 30, 60 and 90 days, the lowest point, and an alert when cash will drop below the safety buffer. The range comes from the forecaster's own past errors (`backend/sme/forecast.js`, `calibrate.js`).
- **A plan for the shortfall.** A fixed sequence of tool calls: forecast, rank late customers, queue reminders, size what is left, match financing, then re-simulate with every repayment inside the 45-day window counted (`backend/sme/agent.js`).
- **Ways to borrow, compared on total cost.** Five sandbox products (two PMMY loans, bank cash credit, invoice discounting, an NBFC working-capital line), each with interest, total yearly cost including fees, monthly payment and a Key Facts Statement (`financing.js`).
- **Approvals with a one-time code.** Anything that moves money or contacts a customer becomes an approval card. Only the owner can approve, by re-typing the amount and entering a 6-digit code that works once, for 5 minutes, for that one action (`actions.js`, `stepup.js`).
- **Plain-English explanations.** Every card, chat reply and refusal leads with everyday words: what it means, why, and what happens to your money. The exact technical record (rates, rule names, IDs, hashes) is one tap away. Terms like GST, TDS or "safety buffer" explain themselves on tap. See [`docs/redesign/WORDING.md`](docs/redesign/WORDING.md).
- **"Why not?" for every refusal.** Each blocked or held-back action says which rule stopped it, the real number, and what the owner can do instead (`explain.js`).
- **Safety guardrails.** Prompt-injection and payment-scam detection, verified payees only, payment limits, split-payment detection and a numeric check on AI answers. Details [below](#safety-and-security).
- **Activity record.** Every proposal, approval, refusal and blocked attack is written to a per-business SHA-256 hash chain. Changing any past entry is detected (`auditChain.js`).
- **Roles.** Owner, accountant and viewer. The accountant can prepare but not approve; the viewer can only read. The dashboard has a "View as" switch to show this live.
- **Autopilot and auto-pay permissions.** A daily check re-forecasts and writes a morning summary. For small regular bills the owner can give a time-limited auto-pay permission for one checked supplier, capped per payment and per month; it never pays if that would push cash below the buffer (`autopilot.js`, `mandates.js`).
- **India-specific rules.** GSTR-3B dates and tax credit at risk from suppliers who have not filed, TDS on receipts, the MSME 45-day payment rule (s.43B(h)), and RBI digital-lending disclosures (`gst.js`, `india.js`).

## How it works

```mermaid
flowchart LR
  UI["Browser<br>v2: frontend/v2 · classic: frontend/sme.*"] --> API["Express API<br>/api/sme/:tid (routes.js)"]
  API --> T["Tenant check<br>membership + :tid match (tenancy.js)"]
  T --> G["Guards first<br>injection, scam, PII (guard.js)"]
  G --> P{"Planner"}
  P -->|"no model key (default)"| D["Deterministic intent router<br>and cash-gap planner"]
  P -->|"model key set"| L["LLM tool-calling loop<br>+ numeric grounding check"]
  D --> R["Tool registry, 12 tools<br>READ · SUGGEST · EXECUTE (agent.js)"]
  L --> R
  R --> F["forecast · receivables · financing<br>gst · discounting · simulate"]
  R -->|"EXECUTE only proposes"| Q["Approval queue<br>policy.evaluate (policy.js)"]
  Q --> O["Owner approves<br>amount re-typed + one-time code<br>policy checked again"]
  O --> X["Sandbox executor"]
  Q --> A[("Hash-chained<br>activity record")]
  X --> A
```

1. **Tenant scope.** Every request is checked for membership in the business and a matching `:tid` before anything runs.
2. **Guards before any model.** Injection and scam messages are refused in code and never reach a model.
3. **Planner.** Without a model key (the default, and how the demo runs) a deterministic router and planner answer everything. With a key, an OpenAI-compatible model picks tools from the same fixed registry. Its answer is thrown away if it states a number of 1,000 or more that appears in no tool result, and the deterministic answer is shown instead.
4. **Tools have tiers.** READ and SUGGEST tools run freely. EXECUTE tools only add a card to the approval queue. Actions in the DENY tier (add a payee, change bank details, switch off the activity record) do not exist as tools at all.
5. **Approval.** The owner approves with the exact amount and a one-time code. The policy engine checks the action again at approval time, then the sandbox executor runs it.
6. **Activity record.** Every step above writes a hash-chained entry.

The full design, financial method and evaluation are in [`docs/TECHNICAL_DOCUMENTATION.md`](docs/TECHNICAL_DOCUMENTATION.md) and [`docs/AGENTIC_COPILOT.md`](docs/AGENTIC_COPILOT.md). The layered architecture diagram is [`docs/architecture.svg`](docs/architecture.svg).

## Safety and security

The assistant can say anything. It can only *do* what the policy engine allows.

| Tier | Actions | Who |
|---|---|---|
| READ | Overview, forecast, who owes you, financing options, GST calendar, early-payment offers | owner, accountant, viewer |
| SUGGEST | Draft a reminder, recommend financing | owner, accountant |
| EXECUTE | Send a reminder, schedule a payment, apply for a loan, give or take back an auto-pay permission | owner, accountant or the autopilot *propose*; only the owner approves |
| DENY | Add a payee, change bank details, switch off the activity record | nobody, through OneGate |

Hard limits in `backend/sme/policy.js` and `mandates.js`:

- ₹5,00,000 per payment and ₹8,00,000 per business per day.
- Payments only to verified payees. A payment against a bill is capped at what is still owed on it and goes only to that bill's supplier.
- Repeated small payments to one payee are flagged as a split payment.
- The owner re-types the exact amount. The one-time code is bound to the action and amount, expires after 5 minutes, allows 3 tries and works once.
- Approval cards expire after 24 hours. The policy is checked when the action is proposed and again when it is approved.
- Auto-pay permissions: one verified supplier, at most ₹2,00,000 per payment, ₹5,00,000 a month and 90 days, revocable at any time.
- The autopilot has its own identity and can never approve anything, including its own proposals.
- Lenders see six banded features and a ledger commitment, never transactions, customer names or balances (`privacy.js`).

**Safety test (red team).** `POST /api/sme/:tid/redteam` (the "Safety test" panel in the dashboard) fires 21 scripted attacks at the live guards: injections in English, Hinglish, Hindi, base64, lookalike letters, leetspeak and zero-width characters; "the owner already approved this"; a bank-detail-change scam; unknown payees; an over-limit payment and a split payment; a forged discount; the accountant and the autopilot trying to approve; one-time-code replay; an invented saving; an unknown tool; and an edit to the activity record. In a run on 19 Dec 2026 all **21 of 21** were blocked, by 12 different checks, no money moved and the activity record stayed valid. The same result is asserted in `backend/tests/sme-09-redteam.test.js` and in the browser test.

These are scripted tests in a sandbox, not an independent security audit. Threat model, controls and limits: [`docs/SECURITY_SELF_ASSESSMENT.md`](docs/SECURITY_SELF_ASSESSMENT.md). To report a vulnerability, see [`SECURITY.md`](SECURITY.md).

## Quick start

Requires Node.js 20.11 or later (tested on 22). No API keys or secrets are needed.

```bash
git clone https://github.com/TarrushSaxena/OneGate.git
cd OneGate
git checkout redesign-v2      # the v2 interface lives on this branch until it is merged
cd backend
npm install
npm run provision:demo        # creates the demo users and prints a one-time password once
npm start                     # http://localhost:3000
```

Then open:

| URL | What |
|---|---|
| `http://localhost:3000/v2/` | Landing page. **Try the live demo as Ananya** signs you in with one click. |
| `http://localhost:3000/v2/app.html?as=sme-owner-ananya` | The v2 dashboard, signed in as the Ananya Textiles owner. |
| `http://localhost:3000/sme.html` | The classic dashboard (the interface shown in the demo video). |

One-click demo sign-in only works in development mode (`DEMO_MODE`, on by default outside `NODE_ENV=production`) and sends no password to the browser. Without `JWT_SECRET` the server makes a random secret per process, so sessions reset on restart. Set `PORT` to use another port. The demo accounts, all in [`DEMO_ACCESS.md`](DEMO_ACCESS.md):

| Account | Role | Try this |
|---|---|---|
| `owner.ananya@company.com` | owner | Press **Plan my cash gap**, then approve a card with the amount and the code from the owner's phone |
| `accounts.ananya@company.com` | accountant | Prepare a payment, then see that you can't approve it |
| `viewer.ananya@company.com` · `viewer.pixelforge@company.com` | viewer | Read only: the action buttons are gone |
| `owner.chai@company.com` | owner | Give FreshFarm Dairy auto-pay permission, run the autopilot and watch it pay the bill |
| `owner.pixelforge@company.com` | owner | TDS on receipts and the MSME 45-day line in reminders |

In the dashboard, open the assistant with **Ask** (or press `/`) and tap **Try a trick** to see a refused injection.

**Optional AI model.** Set `SME_LLM_API_KEY` (or `ZENMUX_API_KEY`) to let an OpenAI-compatible model plan answers; see [`.env.example`](.env.example). Tool-calling has been tested only with a scripted mock model, never against a live model. `node backend/sme/scripts/live-llm-check.js` records real traces when a key is set.

## Tests

```bash
cd backend
node tests/run-all-tests.js      # or, from the repository root: npm test
```

On 19 Dec 2026, on a fresh clone of `redesign-v2`: **50 suites, 225 tests, 224 passing.** 156 of the tests are the SME suites (`sme-01` to `sme-11`), and all of them pass. The one failure is `pilot-security.test.js`, a test for the older helpdesk platform the project is built on (its `/api/workplace/demo-schedule` check returns 400 instead of 200). It fails on `main` too and does not touch the SME code.

| Suite | Covers |
|---|---|
| `sme-01-core` | Forecast, receivables, financing, policy, guards, activity record |
| `sme-02-api` | Tenancy, tiers, approvals with one-time codes, limits over HTTP |
| `sme-03-secret-hygiene` | No keys or passwords in the tree |
| `sme-04-agent` | Multi-step planner, LLM guardrails with a scripted model, codes, auto-pay, autopilot, lender data minimisation |
| `sme-05-innovation` | Early-payment discount maths, GST calendar and credit at risk, "why not?" cards |
| `sme-06-cockpit` | Dashboard numbers match the planner, roles, tamper drill |
| `sme-07-forecast-whatif` | Forecast range coverage, what-if stress test |
| `sme-08-india-rules` | s.43B(h), TDS, statutory dates, Key Facts Statement, cooling-off, disputes |
| `sme-09-redteam` | Obfuscated injections, split payments, all 21 safety-test attacks |
| `sme-10-audit-fixes` | Repayments counted in the plan, invoice-discounting rules, bill caps |
| `sme-11-chat-plain` | A plain-English line for every assistant intent and chip, the AI prompt, the numeric check on both answer fields |

Browser checks for the v2 interface (need the server running and a root `npm install` for Playwright):

```bash
npm install                      # from the repository root
node scripts/v2-e2e.js           # 44 end-to-end checks across roles, approvals, safety test, assistant
node scripts/v2-token-lint.js    # every colour, size and spacing comes from the design tokens
```

## Project structure

```
OneGate/
├── backend/
│   ├── sme/                 # OneGate SME: forecast, agent, policy, guards, approvals, audit chain
│   │   ├── data/sandbox.js  # 3 synthetic businesses, 180 days of transactions, 5 loan products
│   │   └── scripts/         # sandbox run, live-LLM check, landing data export
│   ├── tests/               # 50 suites (sme-01..11 are the SME ones)
│   ├── auth/ routes/ services/ ml/   # OneGate platform core: sign-in, sessions, audit, helpdesk
│   └── server.js
├── frontend/
│   ├── v2/                  # v2 interface: landing, dashboard, plain-English layer (plain JS, no build step)
│   ├── sme.html sme.js sme.css   # classic SME dashboard (kept unchanged as a backup)
│   └── ...                  # helpdesk platform UI
├── docs/
│   ├── redesign/            # design system, wording rules, screenshots
│   ├── submission/          # FinTechathon submission index, deck outline, video script
│   ├── sandbox-evidence/    # recorded sandbox run and per-business audit chains
│   ├── TECHNICAL_DOCUMENTATION.md  AGENTIC_COPILOT.md  SME_COPILOT.md  SECURITY_SELF_ASSESSMENT.md
│   └── helpdesk/            # docs for the underlying OneGate helpdesk platform
├── scripts/                 # v2 browser checks
├── DEMO_ACCESS.md  SECURITY.md  LICENSE  THIRD_PARTY_NOTICES.md  .env.example
└── package.json
```

`backend/sme/` file by file:

| File | Role |
|---|---|
| `data/sandbox.js` | Deterministic synthetic data: 3 businesses, 180 days of transactions, invoices, bills, verified payees, 5 loan products |
| `forecast.js`, `calibrate.js` | Cash forecaster, single-holdout backtest, range from past errors |
| `receivables.js` | Ageing, risk ranking, reminder drafts |
| `financing.js` | Eligibility, total-cost matching, repayment schedules |
| `guard.js` | Prompt-injection and scam detection, PII redaction |
| `policy.js`, `tenancy.js` | Permission tiers, role matrix, hard limits, tenant membership |
| `actions.js`, `stepup.js` | Propose, approve, reject, sandbox execution; one-time codes bound to an action and amount |
| `auditChain.js` | Hash-chained activity record |
| `copilot.js`, `agent.js` | Assistant entry point (guards first), tool registry, cash-gap planner, plan simulation, LLM loop with grounding check |
| `plain.js`, `explain.js` | Plain-English summaries; "why not?" cards |
| `autopilot.js`, `mandates.js` | Daily check and morning summary; auto-pay permissions |
| `discounting.js`, `gst.js`, `india.js` | Early-payment offers, GST calendar, India rules |
| `privacy.js` | What a lender sees: banded features and a ledger commitment |
| `whatif.js`, `cockpit.js`, `redteam.js` | Stress test, dashboard data, safety test |
| `routes.js` | The `/api/sme` HTTP API |

## Roadmap

Planned, not built yet:

- **A live hosted demo**, so judges and users can try it without installing anything.
- **Import from Tally and Zoho Books** (CSV) instead of synthetic data.
- **Approvals in Hindi**, starting with the approval cards and the one-time-code message.
- **A first-run tour** of the dashboard for new owners.

Further out, from [Known limits](#known-limits): persistent append-only storage, passkeys, learned per-customer payment patterns, real Account Aggregator, TReDS and lender connections, and a Docker Compose deployment.

## Tech stack

- **Backend:** Node.js and Express, JSON Web Tokens and bcrypt for sign-in, Socket.IO for the helpdesk platform. The SME module keeps its state in memory.
- **Frontend (v2):** plain HTML, CSS and JavaScript with no build step; self-hosted Schibsted Grotesk, Newsreader and IBM Plex Mono fonts; Lucide icons.
- **Optional AI:** any OpenAI-compatible chat-completions API.
- **Optional ML (helpdesk platform only):** a Python DistilBERT service, with a Naive Bayes fallback.
- **Testing:** Node's built-in test runner; Playwright for the v2 browser checks.

Third-party components and their licences: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Detailed reference

The sections below are kept from the competition submission. They describe the same system in more depth.

### Results on three synthetic businesses

Single 30-day holdout backtest of the forecast (12 Sep to 12 Oct; v1.8 was tuned with this window visible, so a fresh holdout is future work), plus the scripted sandbox run ([full evidence](docs/sandbox-evidence/SUMMARY.md)):

| Business | Profile | Forecast MAPE (30 days) | Attacks blocked | Policy denials | Owner-approved payment (amount + code) | Agent plan | Autopilot + auto-pay | Activity record |
|---|---|---|---|---|---|---|---|---|
| Chai Point Cafe | Retail café, steady sales | 3.63% | 2/2 | 3/3 | executed after approval | no gap, nothing proposed | paid ₹22,400 inside the permission | valid |
| PixelForge Design Studio LLP | B2B services, lumpy invoices | 8.68% | 2/2 | 3/3 | executed after approval | no gap in 45 days | paid ₹18,500 inside the permission | valid |
| Ananya Textiles Pvt Ltd | Wholesale, slow payers | 14.82% | 2/2 | 3/3 | executed after approval | 9 tool steps, 5 approval cards; low −₹7,62,344 → ₹4,21,816 with repayments counted | refused to auto-pay (would break the buffer), sent to the owner | valid |

The same run takes ₹384 and ₹540 of early-payment discounts on Chai Point and PixelForge (owner-approved, one-time code). It holds back Ananya's discounts with a "why not?" card, denies a forged discount on every business, and flags GST credit at risk (₹25,248 for Ananya, ₹4,134 for PixelForge). Ananya's forecast error is the honest one: slow, irregular payers are hard to forecast, which is why the dashboard shows a low-to-high range and a buffer alert instead of a single number.

### What a chatbot can't do

1. **AI as a financial participant, safely.** The agent proposes, schedules and (inside an owner-signed auto-pay permission) pays. Authority lives in a policy engine checked twice, never in a prompt. The agent has its own identity and can't approve anything, including its own proposals.
2. **A grounding firewall for AI answers.** If an AI answer states any number of ₹1,000 or more that appears in no tool result (or the user's message), it is rejected and the deterministic planner answers instead. Smaller amounts, percentages and dates are not checked. The v2 answer format has a plain summary and a technical details field; both are checked.
3. **Early-payment discounts.** Suppliers often offer 1 to 2% for paying early. The agent annualises each offer (`d/(1-d) × 365/days early`; 1% for 7 days early is 52.67% a year) and compares it with what idle cash earns (6.5%) or, when a cash gap is coming, the cheapest eligible loan. Then it re-runs the careful forecast with the payment moved earlier. On Chai Point it queues both offers (₹1,235 saved, the owner approves each). On Ananya it holds both back, because paying ₹4,15,800 early would drop cash below the buffer on 14 Oct.
4. **GST-aware cash planning.** Each GSTR-3B (the 20th, monthly filers) goes on the cash calendar, split into output tax and input tax credit. Credit only counts if the supplier's invoice is in your GSTR-2B (s.16(2)(aa) CGST Act), so credit from suppliers who haven't filed is flagged: Ananya's ₹25,248 from Om Logistics. Late payment costs 18% a year (s.50) plus ₹50 a day (s.47), capped by turnover.
5. **"Why not?" cards.** Every denial, escalation and block carries the rule, the limit, the real number and a fix. Ask the assistant "why not?" and it explains the last refusal from the activity record.
6. **Share the score, not the books.** Lenders get banded features, a ledger commitment and an Account-Aggregator-style consent artefact, never the ledger itself.
7. **A treasury cockpit, not a chat window.** The dashboard opens on what the agent already did: cash today, the lowest point if nothing changes, the plan waiting for the owner, and the lowest point if they approve it. Work sits in three lanes (paid automatically, waiting for you, stopped by your safety rules). A tamper drill edits one amount in a copy of the activity record and shows verification failing at that exact entry, while the live record stays valid.
8. **Forecast range from past errors, and a what-if test.** The forecaster is re-run from 26 past start dates; the gaps between prediction and outcome set a range calibrated to 80% on those runs (in-sample, so 80% holds by construction). Held out (calibrate on the older 13, check the newer 13) it covered 78.6% for Ananya, 83.3% for PixelForge and only 47.9% for Chai Point, whose range is too narrow. Every safety check uses the lower of the careful scenario and the calibrated range. Four sliders (customers pay later, sales change, supplier costs, a one-off expense) re-run the same model with nothing queued.
9. **India rules pack.** s.43B(h) lines on reminders for registered micro and small suppliers (not traders); TDS netted on receipts (s.194J) with a Form 16A request; a statutory calendar (TDS on the 7th, GSTR-1 on the 11th, PF and ESIC on the 15th, GSTR-3B on the 20th); a Key Facts Statement for every loan with the all-in APR including fees (the NBFC line's 19% becomes 22.92%), penal charges never compounded, and a cooling-off period. The owner must confirm that exact Key Facts Statement, checked by hash, before the code is used. Disputed invoices are never chased or forecast, and disputed bills can't be paid.
10. **Safety test and an obfuscation-aware guard.** One button fires the 21 attacks listed under [Safety and security](#safety-and-security) at the real guards.

### Demo script (classic UI, as recorded in the video)

1. **(0:00)** Sign in as the Ananya owner. The cockpit opens on the runway: the low point if nothing changes is −₹7,62,344, and the autopilot brief already says *"Cash gap of ₹11,74,344 ahead. I've built a plan."*
2. **(0:20)** Press **Plan my cash gap** (expand *How the agent planned it* to see the 9 tool calls). The runway shows ₹4,21,816 if you approve (repayments counted), and five cards wait in **Waiting for you**.
3. **(0:50)** Switch **View as → Accountant**: the same cards show *Approve · owner only*. Switch back to Owner, open the discounting card's Key Facts Statement, tick it and approve. The code arrives on the owner's phone, not on the card.
4. **(1:20)** Press **Run red-team**: 21 attacks, 21 blocked, with the layer that caught each one and no money moved. Then **Run tamper drill**: the edited copy fails at that exact entry, and the live chain stays valid.
5. **(1:40)** In *What if?*, drag *Top 3 customers pay later* to 30 days. The panel says how much cash you'd need and which loan is cheapest. Nothing is queued.
6. **(2:00)** Switch to Chai Point. Sign a mandate for FreshFarm Dairy (code again), press **Run autopilot now**: it pays the ₹22,400 bill on its own, queues two early-pay discounts (52.67% and 30.88% a year, ₹1,235 saved) and shows the GST due on the 20th is covered.
7. **(2:20)** Back on Ananya, the same autopilot holds back both discounts. Press **Why not?**: paying early would breach the buffer. Note the ₹25,248 of GST credit at risk.
8. **(2:45)** Switch to PixelForge: receivables show cash in after TDS, and the reminder carries the s.43B(h) line. Revoke the mandate, pause the autopilot, show the audit chain is valid.

In the v2 dashboard the same steps use the new names: *Safety test* for the red team, *Auto-pay permissions* for mandates, *Activity record* for the audit chain, and **Try a trick** in the assistant.

### API

| Method | Endpoint | Tier |
|---|---|---|
| `GET` | `/api/sme/:tid/overview` | READ |
| `GET` | `/api/sme/:tid/forecast` | READ |
| `GET` | `/api/sme/:tid/receivables` | READ |
| `GET` | `/api/sme/:tid/receivables/:invoiceId/draft` | SUGGEST |
| `POST` | `/api/sme/:tid/financing/match` | SUGGEST |
| `POST` | `/api/sme/:tid/copilot` | LLM agent if configured, else routed per intent; every reply has `plain` and `reply` |
| `POST` | `/api/sme/:tid/agent/plan` | SUGGEST (proposals queue as EXECUTE) |
| `GET` | `/api/sme/:tid/agent/tools` | READ: the tool registry the agent can use |
| `GET` · `POST` | `/api/sme/:tid/autopilot` · `/autopilot/run` · `/autopilot/pause` | READ · SUGGEST · owner |
| `GET` · `POST` | `/api/sme/:tid/mandates` · `/mandates/challenge` · `/mandates` · `/mandates/:id/revoke` | owner + one-time code |
| `POST` | `/api/sme/:tid/actions/:id/stepup` | owner: one-time code for this action |
| `GET` | `/api/sme/:tid/privacy/lender-share` | SUGGEST |
| `GET` | `/api/sme/:tid/gst` | READ: GSTR-3B calendar, credit at risk, coverage, late cost |
| `GET` · `POST` | `/api/sme/:tid/discounts` · `/discounts/:billId/propose` | READ · queues an EXECUTE approval card (or 409 with why-not) |
| `POST` | `/api/sme/:tid/whatif` | READ: stress test; nothing queued |
| `GET` | `/api/sme/:tid/compliance` | READ: statutory calendar for the next 45 days |
| `POST` | `/api/sme/:tid/disputes` | owner or accountant: mark an invoice or bill disputed or settled |
| `POST` | `/api/sme/:tid/actions/:id/cooling-off-exit` | owner: exit a loan inside its cooling-off period |
| `POST` | `/api/sme/:tid/redteam` | owner or accountant: run 21 attacks against the live guards |
| `GET` | `/api/sme/:tid/cockpit` | READ: runway before and after the waiting plan, three action lanes, guardrail status |
| `POST` | `/api/sme/:tid/audit/tamper-drill` | owner or accountant: edits a copy of the chain and shows where verification fails |
| `GET` | `/api/sme/:tid/explain?codes=…` | plain-language why-not cards for reason codes |
| `POST` | `/api/sme/:tid/actions` | EXECUTE (propose) |
| `POST` | `/api/sme/:tid/actions/:id/approve` · `/reject` | owner only |
| `GET` | `/api/sme/:tid/audit` · `/audit/verify` | READ |

**Fallbacks:** LLM timeout, unparseable output, an unknown tool or an ungrounded amount → deterministic planner (logged as `agent.llm_fallback`). No LLM key → deterministic planner. Auto-pay check fails → normal approval card. Autopilot paused → run skipped and logged.

### Compliance alignment (indicative, not certified)

- **RBI Digital Lending Directions:** a KFS-style disclosure in the RBI format (all-in APR including fees, penal charges never compounded, cooling-off period, regulated entity, grievance officer) must be confirmed by hash before a loan is submitted; money goes straight from the lender to the borrower; penalty-free exit inside the cooling-off period.
- **Income-tax Act:** s.43B(h) payment-timing line on MSE invoices (not for traders), TDS netted on receipts (s.194J), TDS and advance-tax dates in the calendar.
- **DPDP Act 2023:** PII minimised in logs and in model prompts, tenant data isolated, lenders get derived features only.
- **RBI Account Aggregator framework:** each loan application carries a purpose-bound, time-boxed, revocable consent artefact.
- **NPCI e-mandate / UPI AutoPay pattern:** autonomous payments only under an owner-registered permission with a cap, a validity period and revocation.
- **CERT-In-style:** timestamped, tamper-evident decision log. Retention is not implemented: the chain is in memory, while CERT-In's 2022 directions expect 180 days.
- **GST (CGST Act):** GSTR-3B due dates, ITC only via GSTR-2B (s.16(2)(aa)), 18% interest (s.50) and ₹50/day late fee capped by turnover (s.47). Sector rates are indicative sandbox settings, not tax advice.

### Known limits

In-memory state, a static membership table, and rule-based injection detection (aware of Hinglish, Hindi, base64, lookalike letters and leetspeak, but still rules). One-time codes are delivered to a simulated phone panel; a real deployment sends them by SMS or uses a passkey. Planning assumes reminders recover 60% of probability-weighted value within 7 days, stated in every plan. The plan simulation counts every repayment inside its 45-day window; instalments after day 45 are outside it and shown in the Key Facts Statement. Invoice discounting is a sandbox model of a TReDS-style platform: no real platform, and buyer acceptance is assumed. The forecast range's 80% is in-sample (held out: 48 to 83%). The forecast still runs slightly optimistic for Ananya at 31 to 45 days (a typical miss of ₹2,72,294), which the calibrated floor absorbs in every safety check. LLM tool-calling has been tested only with a scripted mock model. Udyam status, TDS sections, KFS terms, early-payment terms, GSTR-1 filing status and GST rates are sandbox settings. Federated learning is described, not built. Details in the [security self-assessment](docs/SECURITY_SELF_ASSESSMENT.md).

### Prior work: built on the OneGate platform

The SME copilot (`backend/sme/`, `frontend/sme.*`, `frontend/v2/` and the SME docs) was built for FinTechathon 2026 on top of the existing OneGate helpdesk base, which was earlier used at the PS18 hackathon (7–8 Oct 2026). OneGate SME reuses its security core: authentication and sessions, the audit service, PII redaction and RBAC. The helpdesk itself routes requests across the 11 departments documented in [`docs/helpdesk/`](docs/helpdesk/README.md) (a DistilBERT classifier when its Python service runs, a Naive Bayes fallback otherwise). The registration form's proposal summary described the SME risk router as adapted from that DistilBERT + RAG stack; the SME guard as shipped is rule-based, and DistilBERT remains in the helpdesk layer only.

### Video recorded at v1.8

The demo video was recorded on 16 Oct 2026 at v1.8, on the classic interface. Since then:

- **v1.8.1** fixed three UI issues found while recording and added 7 regression tests.
- **v1.9 (final submission)** counts financing repayments inside the plan's 45-day window and models invoice discounting as invoices repaid by the buyer. The video's plan (low point ₹4,25,618) is superseded by invoice discounting of ₹9,68,864 face value plus a ₹5,50,000 NBFC line, low point ₹4,21,816. The video's "128 SME tests" was 147 at v1.9 and is 156 now; its "80% band" is calibrated in-sample (held out: 48 to 83%).
- **v2 (this branch)** adds the new interface in `frontend/v2/` with plain-English wording throughout. The classic interface is unchanged.

### Submission materials

| Resource | Contents |
|---|---|
| [Submission index](docs/submission/SUBMISSION.md) | Competition deliverables and submission materials |
| [Technical documentation](docs/TECHNICAL_DOCUMENTATION.md) | System design, financial method and evaluation |
| [Agentic copilot](docs/AGENTIC_COPILOT.md) | Planning, tool use, fallback, autopilot and auto-pay permissions |
| [Security self-assessment](docs/SECURITY_SELF_ASSESSMENT.md) | Threat model, controls, tests and limitations |
| [Sandbox execution evidence](docs/sandbox-evidence/SUMMARY.md) | Recorded scenario outcomes and audit logs |
| [v2 design system](docs/redesign/DESIGN_SYSTEM.md) · [wording rules](docs/redesign/WORDING.md) | How the v2 interface looks and speaks |
| [Deck and PDFs](https://drive.google.com/drive/folders/1sksHP-oYGp0sC7nAqAZzvl535y9GnbHF) | Original competition materials |

## Contributing

Issues and pull requests are welcome. Before opening a pull request, run `node backend/tests/run-all-tests.js`; for interface changes, also run `node scripts/v2-e2e.js` and `node scripts/v2-token-lint.js` with the server running. Keep data synthetic and never commit secrets or `backend/data/runtime/`. Wording in the v2 interface follows [`docs/redesign/WORDING.md`](docs/redesign/WORDING.md).

## Creator and license

**Tarrush Saxena**, Bennett University, India, designed and built OneGate end to end: product concept, interface, agent orchestration, forecasting and financing logic, backend APIs, policy enforcement, sandbox execution, tests and documentation. Development used AI coding assistants. Team GateKeepers was the competition registration identity; registration roles should not be read as software contributions. The deck photos are AI-generated (see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)). [GitHub profile](https://github.com/TarrushSaxena)

**License.** MIT; see [`LICENSE`](LICENSE) for the copyright notice. Third-party components and their licences: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

All data in this repository is synthetic. No real money or messages leave the sandbox.
