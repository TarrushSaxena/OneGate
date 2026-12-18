# OneGate SME · Design system v2

Tokens live in [`frontend/v2/css/tokens.css`](../../frontend/v2/css/tokens.css); every v2 page imports it first.
No colour, font, radius, shadow or spacing value may be written outside it: see [CONSISTENCY.md](CONSISTENCY.md) and `node scripts/v2-token-lint.js`.
References behind each decision are in [REFERENCES.md](REFERENCES.md).

## 1. Direction in one paragraph

**Ledger paper, one gate of light.** A warm paper canvas with a faint dot grid (the "ledger"),
solid paper cards with hairline borders for all content, and liquid glass only on the control
layer that floats above it (top bar, copilot, owner's phone, guardrail bar). The single highlight
hue is marigold, used for the vertical *gate beam* behind the hero and the runway card, the hero
CTA and the focus halo. Peacock teal is the action colour and the "with plan" line; brick is the
"without plan" line and every breach. Numbers are the heroes of every screen and are always
written in full Indian grouping (₹11,74,344).

What it is deliberately **not**: a dark canvas with purple/blue gradients, blobs or aurora, glass
on every card, borderless floating text, or stock/AI imagery.

## 2. Colour

| Token | Hex | Role |
|---|---|---|
| `--paper-1` | `#F4F0E6` | Canvas (with dot grid) |
| `--paper-0` | `#FBF9F4` | Cards, raised surfaces |
| `--paper-2` / `--paper-3` | `#ECE6D8` / `#E3DCCB` | Inset wells, skeleton base, slider track |
| `--line-1` / `--line-2` / `--line-3` | `#E2DBCB` / `#CFC6B2` / `#B5AB95` | Hairline · input border · hover border |
| `--ink-1000` | `#17181B` | Primary text, plinth edge |
| `--ink-900` | `#3D4047` | Secondary text |
| `--ink-700` | `#5C5F66` | Captions, meta (lowest step allowed for text) |
| `--ink-500` | `#85878B` | Decorative only: zero line, disabled icons |
| `--peacock` | `#0B5D5B` | Primary action, links, "with plan" line |
| `--marigold` | `#F2A900` | Highlight: gate beam, hero CTA, focus halo, rail marker, counts |
| `--leaf` / `--leaf-bg` | `#1A6E40` / `#E2EFE4` | Executed, above buffer |
| `--brick` / `--brick-bg` | `#A8241C` / `#F7E3DF` | Breach, blocked, rejected, "without plan" line |
| `--ochre` / `--ochre-bg` | `#8A5300` / `#FAEBCC` | Waiting for you, warnings, held back |
| `--night*` | `#121316` … | The one dark band on the landing (Safety) |

Semantic colour is never the only signal: every status also carries an icon, a word ("Waiting",
"Blocked") or a sign (−₹7,62,344 uses a real minus).

### Contrast (WCAG 2.1, computed with `contrast.py`; axe-core run is clean on all four views)

| Pair | Ratio | |
|---|---|---|
| ink-1000 on paper-1 | 15.60 | AA |
| ink-900 on paper-1 | 9.12 | AA |
| ink-700 on paper-1 / paper-0 / paper-2 | 5.62 / 6.08 / 5.14 | AA |
| peacock on paper-0 · white on peacock | 7.31 · 7.69 | AA |
| ink-1000 on marigold (hero CTA) | 8.83 | AA |
| leaf on leaf-bg · brick on brick-bg · ochre on ochre-bg | 5.29 · 5.80 · 5.37 | AA |
| night-text / night-muted / marigold on night | 15.46 / 7.39 / 9.24 | AA |
| ink-500 on paper-1 | 3.16 | decorative only, never text |

## 3. Type

| Role | Family | Use |
|---|---|---|
| Display | **Newsreader** (opsz 6–72, 400–600, roman + italic) | Landing headlines, dashboard runway title, calendar day numerals. Italic + peacock for the one emphasised phrase. |
| UI / body / numbers | **Schibsted Grotesk** (400–800) | Everything else. Numbers use lining, *proportional* figures: Schibsted's tabular comma is too wide for Indian grouping, so right-aligned proportional figures read better. |
| System data | **IBM Plex Mono** (400, 500) | Tool names, invoice IDs, hashes, OTP digits, tier badges. |

All three are self-hosted from Google Fonts (SIL OFL 1.1) in `frontend/v2/fonts/`, latin +
latin-ext subsets; the rupee sign (U+20B9) is present in all of them (checked with fontTools).

Scale (rem at 16 px): 11 · 12 · 13 · 14 · 16 · 18 · 20 · 24 · 30 · 38 · 48 · 60 · 76.
Line heights: 1.08 display, 1.25 headings, 1.55 body. Headings use `text-wrap: balance`.

## 4. Space, radius, borders, elevation

- **Space:** 4-px base (`--s-1` 4 … `--s-32` 128). Card padding 20–24, section rhythm 112 px (80 on mobile).
- **Radius:** 4 (tags) · 8 (inputs, small chips) · 12 (inner cards, folds) · 16 (cards) · 22 (sheets, drawer, phone) · pill (buttons, segmented controls).
- **Borders:** every card has a 1 px `--line-1` hairline; inputs `--line-2`; hover `--line-3`. Lists are separated by hairlines, not by gaps.
- **Elevation:** `--e-1` (resting card), `--e-2` (hover, the "Waiting for you" lane), `--e-3` (floating: toasts, pop-overs, the hero approval card). Paper never floats far; glass floats.
- **Plinth:** the primary and hero CTAs sit on a hard 3 px offset edge (`--plinth-*`, CRED NeoPOP idea) and press down 2 px on `:active`. One plinth CTA per view.

## 5. Components (all in v2 CSS)

| Component | Notes |
|---|---|
| Buttons `.btn` | default (paper), `.btn-primary` (peacock + plinth), `.btn-gate` (marigold + ink plinth), `.btn-ghost`, `.btn-danger`, sizes `-sm`/`-lg`. `scale(.97)` on press. Busy state swaps in a spinner and `aria-busy`. |
| Cards `.card` | solid paper + hairline + `--e-1`. Header slot `.card-h`: title left, meta/action right, always in the same place. |
| Chips / tiers | `.chip-leaf/-brick/-ochre/-peacock/-line`; tier badges `READ / SUGGEST / EXECUTE / DENY` in mono. |
| Runway steps | three numbered cells beside the chart (stacked on desktop, a row at tablet, a column on phones): low if nothing changes → plan waiting → low if you approve. Cash today lives in the KPI strip above. |
| Runway chart | shared `js/runway.js`, real pixels (ResizeObserver), hatched danger zone under the buffer, first-breach marker, low-point callout, **before → after morph** (1.4 s, in-out cubic, colour brick → peacock, ghost of the old line stays dashed). |
| Approval card `.ap` | marigold left edge while waiting; icon, summary, tier, status chip; KFS fold + tick; the **gate** block (re-type amount, 6-digit `one-time-code` input) only after "Approve · send code". Wrong code shakes the card. |
| Lanes | Waiting for you (primary, larger, marigold edge), Paid under mandate, Blocked by policy: bordered cards with an icon tile and a count chip in the header. |
| Cockpit layout | glass top bar (company · role switcher · autopilot pill) → KPI strip → runway hero (title + actions, chart with before/after morph, steps) → lanes → 12-column panel grid (forecast + GST & TDS calendar, receivables, financing + lender view, discounts & GST, mandates + audit log, red-team & guardrails). |
| Owner's phone | sandbox SMS. ≥1081 px it docks at the bottom of the rail column and the sticky rail shrinks by its height; ≤1080 px it is an SMS banner under the header and the card being approved is scrolled into the free space below it. |
| Error state `.error-state` | brick wash, what failed, the HTTP status, "Nothing was changed", Retry. Never a blank panel or a placeholder number. |
| Why-not card `.why` | rule chip, title, detail, fix line; pop-over variant `.whypop`. |
| Tables `.tbl` | hairline rows, right-aligned money, risk as a bar + number; become stacked label/value rows under 760 px. |
| Financing rows `.fo` | comparison rows with a total-cost bar; best option gets a peacock inset edge. |
| Folds `<details class="fold">` | brief, agent trace, KFS, email preview. |
| Empty states | small drawn SVG frame + icon, a title and one useful sentence (what to do next). |
| Skeletons `.sk` | shimmer on `--paper-2`; every panel renders skeletons first. |
| Toasts | ink pill, spring in, 3.4 s. |
| Glass | `.glass` = 64% paper + blur 18 px + saturate 1.7 + inner highlight + `--e-3`. Solid fallback when `backdrop-filter` is unsupported or `prefers-reduced-transparency` is set. Max three blurred layers on screen (top bar, guard bar, one floating sheet). |

## 6. Motion

| Token | Value | Used for |
|---|---|---|
| `--dur-1` | 80 ms | (reserved) instant feedback |
| `--dur-2` | 160 ms | hovers, button press, segmented control |
| `--dur-3` | 240 ms | folds, gate block, menu sheet |
| `--dur-4` | 360 ms | cards rising in, drawer, toasts |
| `--dur-5` | 640 ms | landing reveals, hero fragments, underline |
| `--dur-morph` | 1400 ms | runway before → after morph (explanatory, landing + dashboard) |
| `--ease-out` | `cubic-bezier(.22,1,.36,1)` | anything entering or responding |
| `--ease-in-out` | `cubic-bezier(.65,0,.35,1)` | things already on screen that move (the chart line) |
| `--ease-exit` | `cubic-bezier(.4,0,1,1)` | leaving (~20% faster) |
| `--ease-spring` | `cubic-bezier(.34,1.4,.64,1)` | toasts, phone sheet ping |

Frequent actions (typing, tab switching, table hover) are not animated beyond colour.
`prefers-reduced-motion: reduce` collapses all animation and transition durations to 1 ms, stops
skeleton shimmer and the beam, and the runway jumps straight to its final state.

## 7. Background motif

Dot grid: `radial-gradient(circle at 1px 1px, rgba(23,24,27,.085) 1px, transparent 1.2px)` at
22 px. The **gate**: one vertical marigold-white beam (blurred 8–10 px, a slow 7 s breathing
opacity) between two hairline "posts" on the landing, and a smaller beam behind the runway title in
the app. No blobs, no aurora, no gradient mesh.

## 8. Accessibility

- AA contrast for all text (table above); axe-core 4.14 (wcag2a/2aa/21aa) reports **0 violations** on landing and dashboard at 1440 and 390.
- `:focus-visible` ring = paper gap + ink ring + marigold halo, applied above component shadows; sticky bars never cover focus (scroll padding).
- Skip links, landmarks, `aria-pressed` segmented controls, `aria-live` for toasts, chat, phone and what-if output, `role=dialog` + Esc for pop-overs and the red-team sheet, focus returns to the trigger.
- OTP inputs use `inputmode="numeric" autocomplete="one-time-code"`; Enter submits.
- Charts have text alternatives with the real numbers.

## 9. Hero iterations (stage 3 log)

1. **v1:** four-line headline, phone + approval + audit fragments around the card. Problems: tabular figures made Indian commas look spaced out (₹9, 59, 546); the phone fragment hid the chart axis; the after-plan "Above the buffer by ₹9,816" read as weak; callout collided with the buffer label; mobile segmented control wrapped.
2. **v2:** proportional figures, phone merged into the approval card as an OTP strip, "Gap below buffer ₹0 · closed", first-breach marker added, buffer label haloed, mobile header stacked. Remaining: approval card covered x-axis ticks; stray lintel line read as a layout bug.
3. **v3 (shipped):** approval card moved to overhang only the card's footer, lintel removed, buffer label moved to the 42% point under the line where neither path crosses it, footer copy shortened. Compared against Mercury's single-chart balance card and Ramp's bento fragments: the hero now shows one real chart, one real approval, one trust chip, nothing decorative.
