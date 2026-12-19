# OneGate v2 · Consistency checklist

One brand, one source of truth: [`frontend/v2/css/tokens.css`](../../frontend/v2/css/tokens.css).
Enforced by `node scripts/v2-token-lint.js` (exits 1 and prints `file:line [rule]` for every violation).
Current result: **0 violations** across `frontend/v2/**/*.css|html|js`.

## What the lint enforces

| Rule | Allowed | Not allowed |
|---|---|---|
| Colour | `var(--token)`, `currentColor`, `transparent` | any `#hex`, `rgb()/rgba()`, `hsl()` outside `:root` in tokens.css, in any CSS, HTML attribute or JS string |
| Font family | `var(--font-ui)`, `var(--font-display)`, `var(--font-mono)` | literal family names |
| `font` shorthand | must contain a `var(--t-*)` size and a `var(--font-*)` family | px sizes |
| Font size | `var(--t-10 … --t-76)`, `em` relative sizes, `clamp()` that ends on a `--t-*` token | px / rem literals |
| Radius | `var(--r-2xs … --r-pill)`, `0`, `50%` (dots, avatars) | px literals |
| Shadow | only tokens (`--e-*`, `--plinth-*`, `--ring-*`, `--edge-*`, `--focus`, `--glass-shadow`, `--e-selected`, `--e-inset-hi`, `--pulse-*`) or `none` | composed literals |
| Spacing (`padding`, `margin`, `gap`, `scroll-margin/padding`) | `var(--s-*)`, `calc()` of them, `0`, `auto`, `%`, `env(safe-area-*)` | px literals |

## Deliberate exceptions (documented, not linted)

- **`<meta name="theme-color">` and the favicon data-URI** in `index.html` / `app.html` must be literal colours: the browser reads them before CSS exists. They use the exact token values (`--paper-1`, `--ink-1000`, `--paper-0`, `--marigold`).
- **Component dimensions** (icon tiles 28/34/36 px, control heights 30–52 px, chart heights, 1 px hairlines, the 3 px plinth/edge depth) are fixed sizes, not spacing, colour, type, radius or shadow; they stay as px in the component rule.
- **SVG geometry** in `runway.js` / the forecast chart (stroke widths, dash arrays, padding inside the plot) is drawing geometry. Every **colour** in the charts is read from tokens at draw time (`getComputedStyle(...).getPropertyValue('--brick')`) or set through token-backed CSS classes (`.fc-band`, `.fc-cal`, `.ch-grid` …).

## Tokens added in this pass

- Spacing half-steps for dense UI: `--s-px` 1, `--s-0_5` 2, `--s-1_5` 6, `--s-2_5` 10, `--s-3_5` 14.
- Type: `--t-10`, `--t-15`. Radius: `--r-2xs` 2, `--r-2xl` 28 (phone).
- Palette steps that were hard-coded before: `--marigold-50/200/300/400/900`, `--leaf-50`, `--brick-50`, `--ochre-50`, `--white`, `--paper-shine`, `--night-3`, `--peacock-night`, the receivable ageing ramp `--age-0…4`.
- Alpha tints, each derived from a palette colour: `--ink-a03…a42`, `--paper-a0…a92`, `--white-a60/a85`, `--marigold-a0…a45`, `--beam-core`, `--peacock-a04/a35/a60`, `--brick-a035/a16/a35`, `--leaf-a0/a30/a45`, `--ochre-a28/a35`, night-band tints.
- Shadows: `--plinth-*-down` (pressed), `--plinth-night`, `--e-selected`, `--e-inset-hi`, `--ring-marigold`, `--ring-thumb`, `--edge-peacock/marigold/leaf/brick`, `--pulse-0/1`.
- Layout: `--topbar-h` 64, `--guard-h` 52, `--rail-w` 220.

## Shared components now defined once (in tokens.css)

Logo mark (`.logo` with `.logo-bg/-arch/-beam`, used by landing nav and cockpit top bar), `.brand`, `.seg`
segmented control (landing runway toggle, cockpit runway toggle, role switcher), chart text
(`.rw-tick/-lab/-cl1/-cl2/-brkt`) and legend swatches. Landing and cockpit no longer carry diverging copies.

## Per-surface audit

| Surface | Fonts | Colour | Radius / shadow / spacing | Notes |
|---|---|---|---|---|
| Landing `index.html` | ✅ | ✅ | ✅ | logo moved to token classes; closing CTA plinth now `--plinth-night` (was `#8A6300`) |
| Dashboard `app.html` | ✅ | ✅ | ✅ | rebuilt layout (below) |
| Sign-in / role states | ✅ | ✅ | ✅ | role switcher is the shared `.seg` |
| Approval cards + OTP gate | ✅ | ✅ | ✅ | waiting edge `--edge-marigold`, gate wash `--marigold-50`, dashed `--marigold-300` |
| Owner's phone (SMS) | ✅ | ✅ | ✅ | docked in the rail column ≥1081 px, SMS banner ≤1080 px |
| Chat drawer | ✅ | ✅ | ✅ | glass (control layer), bubbles `--r-md` |
| Why-not pop-over, red-team modal, KFS card | ✅ | ✅ | ✅ | modal list made keyboard-scrollable (axe) |
| Empty states | ✅ | ✅ | ✅ | drawn frame uses `.ea-*` classes, not inline hex |
| Loading | ✅ | ✅ | ✅ | `.sk` skeletons everywhere; charts shimmer until first draw |
| Error | ✅ | ✅ | ✅ | new `.error-state` per panel with Retry; failed charts drop the shimmer |
| Runway + forecast charts (JS) | ✅ | ✅ | n/a | colours read from tokens at draw time |

## Checks run for this pass

- `node scripts/v2-token-lint.js` → 0 violations.
- `node scripts/v2-e2e.js` → 39/39.
- axe-core 4.10 (wcag2a/2aa/21aa) → 0 violations on landing and dashboard at 1440 and 390, plus drawer, why-not pop-over, red-team modal and sign-in.
- Overlap check after "Approve · send code" at 390, 768, 1024, 1180, 1280 and 1440 px: the owner's phone, header and guardrail bar never cover the code block; on desktop the phone never covers a rail link or content; no horizontal scroll.
