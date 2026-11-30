# Lighthouse — Step 6

Raw reports (`login-shell-prod.report.{html,json}`) stay local next to this file — same reasoning as the screenshot evidence (`docs/design/player-audit.md`): large generated artifacts, not meant to be committed, summarized here instead.

## Scope and an important caveat

This is **the login/app-shell page only** (`http://127.0.0.1:4173/`, the production `vite build` output served via `vite preview` — not the dev server, see below), not the player itself. The player requires an authenticated session with real lesson data; this PR's fixture (`installContractFixture`) works by having **Playwright** intercept network requests — a plain Lighthouse-driven Chrome instance never goes through that interception, so it has no backend to render a real player page against (no Go/Postgres stack in this environment — see `AGENTS.md`). A real player Lighthouse run needs the actual rewrite stack running, which is real follow-up work, not something to fake here.

**First run was against the Vite dev server (port 5173) and is discarded** — it scored Performance 65 with a 19.1s LCP, which is a well-known dev-server artifact (unbundled ES modules served as hundreds of individual requests, never representative of real performance) and not meaningful. Rebuilt (`npm run build`) and served via `vite preview` (port 4173, the actual production bundle) for the numbers below.

## Scores (production build, `vite preview`)

| Category | Score |
|---|---|
| Performance | 92 |
| Accessibility | 100 |
| Best Practices | 96 |

| Metric | Value |
|---|---|
| First Contentful Paint | 1.1s |
| Largest Contentful Paint | 3.4s |
| Total Blocking Time | 50ms |
| Cumulative Layout Shift | 0 |
| Speed Index | 1.1s |
| Time to Interactive | 3.4s |

## One real accessibility bug found and fixed

Lighthouse's `label-content-name-mismatch` audit failed on first run (despite the category still rounding to 100): the login page's brand link had `aria-label="CourseForge home"` while its DOM structure was `<span aria-hidden="true">F</span><span>CourseForge</span>` — axe-core's heuristic flagged the aria-label as not demonstrably corresponding to the visible-text chain. Fixed by removing the external `aria-label` and moving the " home" context into real (visually-hidden) DOM text inside the link instead, so the accessible name is now composed entirely from actual content rather than an attribute that could drift from it. Re-ran after the fix: 0 failed accessibility audits.

LCP/TTI at 3.4s is higher than ideal — likely related to the `>500kB` JS chunks the build already warns about (see `npm run build` output: a ~1MB `spatial-viewer` chunk in particular). Code-splitting that is real follow-up work, not done in this PR.
</content>
