# OneGate SME · Redesign v2 · References

Stage 1 of the redesign. Each entry is a real, public reference that was opened while
researching, plus the one specific idea taken from it. The aim is not to copy any of
these products; it is to borrow proven decisions and combine them into something that
belongs to an Indian SME treasury tool.

| # | Reference | URL | Idea taken for OneGate v2 |
|---|---|---|---|
| 1 | **Linear — "How we redesigned the Linear UI (part II)"** | https://linear.app/now/how-we-redesigned-the-linear-ui | Generate the whole theme from very few inputs (base, accent, contrast) and *cap how much of the accent leaks into neutrals*. Our neutrals are warm paper greys with no blue tint, so the single accent stays meaningful. Also: less chrome, more content. |
| 2 | **Linear — "A calmer interface for a product in motion" (2026 refresh)** | https://linear.app/now/behind-the-latest-design-refresh | Header actions always sit in the same place. Every v2 panel has one fixed header slot (title left, meta + one action right), so "where do I act?" never changes between cards. |
| 3 | **Stripe — "Designing accessible color systems"** | https://stripe.com/blog/accessible-color-systems | Pick colours in a perceptual space and guarantee contrast by *step distance*, not by eyeballing. Our tokens were checked numerically: every text/background pair used for body copy is ≥ 4.5:1 (see DESIGN_SYSTEM.md, Contrast table). |
| 4 | **Vercel Geist — Colors** | https://vercel.com/geist/colors | A 10-step scale where each step has a job (100 bg, 400 border, 900 secondary text, 1000 primary text). v2 uses the same "step = role" naming for ink and line tokens so hairlines and text never drift. |
| 5 | **Vercel — Web Interface Guidelines** (by Rauno Freiberg et al.) | https://vercel.com/design/guidelines · https://interfaces.rauno.me/ | Visible `:focus-visible` rings that are never covered by sticky bars; forms submit on Enter; inputs have correct `type`/`inputmode` (OTP uses `inputmode="numeric" autocomplete="one-time-code"`). |
| 6 | **Emil Kowalski — "You don't need animations" / "7 practical animation tips"** | https://emilkowal.ski/ui/you-dont-need-animations · https://emilkowal.ski/ui/7-practical-animation-tips | Motion has a purpose and stays under ~300 ms for UI; ease-out for anything entering; `scale(.97)` on press; frequent actions are not animated. Long, explanatory motion is reserved for the landing (runway morph). |
| 7 | **Apple HIG — Materials / Liquid Glass** | https://developer.apple.com/design/human-interface-guidelines/materials | Glass belongs to the *navigation/control layer that floats above content*, never to content itself, and never glass-on-glass. v2 uses glass only for: top bar, floating copilot button, chat drawer, the owner's-phone sheet and the hero "gate" card stack. Data cards are solid paper. |
| 8 | **Jupiter (India) — "Put numbers in the spotlight"** | https://life.jupiter.money/put-numbers-in-the-spotlight-2ff555e71d1a | Numbers are the hero: large tabular figures, Indian digit grouping always written out (₹11,74,344, never "₹11.74 L"), negatives with a real minus and colour + sign, not colour alone. |
| 9 | **CRED — NeoPOP design system** | https://github.com/CRED-CLUB/neopop-web | Indian fintech can be confident and tactile instead of generic. Taken: a hard-edged "plinth" shadow on the primary CTA (a solid offset edge, not a blur), so the one action that matters feels physical. Used once per screen. |
| 10 | **Razorpay — Blade design system (motion & spacing tokens)** | https://blade.razorpay.com/?path=/docs/tokens-motion--docs · https://blade.razorpay.com/?path=/docs/tokens-spacing--docs | A named motion scale (2xquick 80 ms … gentle 480 ms) with separate entrance/exit easings, and a 4-px-based spacing scale. v2's `--dur-*` / `--ease-*` and `--s-*` tokens follow that structure. |
| 11 | **Ramp × Bakken & Baeck — "Bento box" product graphic system** | https://bakkenbaeck.com/case/ramp | Show the product with *real UI fragments in a flexible grid* (low- and high-density tiles) instead of stock illustration. The landing's "How it works" and hero use composed fragments of the actual cockpit (runway, approval card, OTP sheet, audit chain). |
| 12 | **Ramp brand ("Solar System")** | https://www.itsnicethat.com/articles/ramp-rebrand-graphic-design-sponsored-content-101226 | One unmistakable hero hue plus a mono secondary typeface for system data. v2: marigold as the single highlight hue, IBM Plex Mono for hashes, tool names and codes. |
| 13 | **Mercury — typography & palette (public site)** | https://mercury.com · type analysis: https://fasterui.com/sites/mercury-com | Calm, sophisticated banking: a grotesk for UI with a serif (Tiempos) for editorial moments, pill CTAs, 12 px card radius. v2 pairs Schibsted Grotesk with Newsreader for the same "trusted finance press" register, but on warm paper instead of Mercury's indigo. |
| 14 | **Mobbin — Mercury web finance dashboard screens** | https://mobbin.com/explore/web/screens/finance-dashboard | Balance card with one area chart, then "money in / money out" lists with thin coloured bars. v2's cockpit opens on one chart (the runway) and keeps everything else as lists with hairline separators. |
| 15 | **Awwwards — Razorpay Sprint 26 (Site of the Day, May 2026)** | https://www.awwwards.com/sites/razorpay-sprint-26 | An Indian payments brand telling an *agentic* story with scroll-driven product reveals. v2's landing explains the agent's 9 tool steps as a numbered, scroll-revealed sequence rather than a feature grid. |

## What we deliberately did not take

- **Dark canvas with purple/blue gradient glow** (the generic "AI product" look the owner rejected).
- **Blob/aurora backgrounds** (rejected earlier). The background is a dot grid on paper with one vertical "gate" light beam.
- **Glass everywhere.** Per Apple's guidance, glass is a layer, not a style.
- **Stock or AI-generated imagery.** Every graphic is either real product UI or an SVG drawn for this project.

## How the references map to the brief

| Owner's brief | Where it comes from |
|---|---|
| Real cards, borders/hairlines | Geist step roles (4), Linear chrome reduction (1, 2), Mercury dashboard lists (14) |
| Liquid glass, used with purpose | Apple Materials (7) |
| Motion and loading animations | Emil Kowalski (6), Blade motion tokens (10), runway morph on the landing |
| Not AI-looking | Jupiter numbers (8), NeoPOP plinth CTA (9), Ramp bento of real UI (11), editorial serif (13) |
| Accessible | Stripe contrast-by-design (3), Vercel guidelines (5) |
