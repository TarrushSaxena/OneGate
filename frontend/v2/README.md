# OneGate SME · v2 UI

New design, served by the same Express static handler as the classic UI. Nothing in the classic
files (`sme.html`, `sme.css`, `sme.js`, `index.html`, `pages/`, `styles/`, `components/`) was changed;
they stay as a working backup.

| URL | File | What |
|---|---|---|
| `/v2/` | `index.html` | Landing: hero with the live runway morph, problem, how it works, safety, India rules, team |
| `/v2/app.html` | `app.html` | Treasury cockpit (same `/api/sme` endpoints as `sme.html`) |
| `/v2/app.html?as=sme-owner-ananya` | | One-click demo sign-in (development mode only), used by the landing CTA |
| `/sme.html` | classic | Unchanged backup |

- `css/tokens.css` — design tokens and shared components (see `docs/redesign/DESIGN_SYSTEM.md`)
- `css/landing.css`, `css/app.css` — page styles
- `js/runway.js` — shared runway chart with the before → after morph
- `js/landing.js`, `js/app.js` — page logic (plain JS, no build step)
- `data/ananya-plan.json` — the landing's runway data, generated from the real backend by
  `node backend/sme/scripts/export-v2-hero.js` (the public landing has no session, so it can't call the tenant API)
- `fonts/` — Schibsted Grotesk, Newsreader, IBM Plex Mono, self-hosted from Google Fonts (SIL Open Font License 1.1)
- `icons.svg` — sprite of [Lucide](https://lucide.dev) icons v1.94.0 (ISC License)

Backend change for v2 (additive, read-only): `GET /api/sme/:tid/cockpit` now also returns
`runway.path`, the day-by-day 45-day safety low before and after the waiting plan, so the chart
draws real numbers. `simulate()` only adds it when the cockpit asks (`{ withPath: true }`), so the
agent's `simulate_plan` tool observation is unchanged.
