# Browser test suite status (point-in-time, this PR)

Full `npx playwright test --project=chromium` run: **12 passed, 44 failed, 7 skipped** (live-stack.spec.ts — needs a real Go+Postgres stack, not the fixture; correctly environment-gated, not a failure). Runtime: 42.8 minutes.

## What this PR fixed

- **Systemic login-selector bug, all 13 affected files.** Every browser spec's login helper used `getByLabel('Email address')` / `getByRole('button', {name:'Sign in'})`. The live form (`src/app/shell.ts`) has used `#email`/`#password` labeled "Email"/"Password" and a submit button labeled "Continue" for some time — none of these tests could get past login. Fixed by scoping to `#login-form` and using `#email`/`#password`/`button[type="submit"]` directly, across all 13 files.
- **`player.spec.ts` / `player-restore.spec.ts`'s "Open course" step.** Both assumed a separate course-detail page with a `#lesson-list`/`#drawer-lessons` picker that no longer exists in the current navigation — clicking a course now goes straight into the player (confirmed via direct Playwright probing of the live app, not guessed). Fixed the shared `openLesson` helpers and the one inline duplicate to match.

## What's still broken, and why it's out of scope here

Fixing the login step and the "Open course" step got these tests *past* those points, but most still fail deeper in — each on its own, unrelated stale assumption:

- `player-restore.spec.ts` / `player.spec.ts`: several assert `.getByLabel('In-player playback speed')` is **visible**, but that element (`<select class="cinema-speed sr-only-speed">`) is deliberately `display: none` — a hidden state-sync proxy for the real UI, which moved into the settings popover (chrome.ts) at some earlier point. The tests predate that move.
- `discovery.spec.ts`, `learning.spec.ts`, `planning.spec.ts`, `button-audit.spec.ts`, `ui-surface-audit.spec.ts`, `a11y-surfaces.spec.ts`, `recovery.spec.ts`, `header-bottom-nav-fit.spec.ts`, `mobile-menu-sheet.spec.ts`, `responsive-layout.spec.ts`, `focus-layout.spec.ts`, `dribbble-ui.spec.ts`: each fails for its own reason, unrelated to the player redesign and unrelated to each other — stale selectors against UI that has since changed, in features this PR does not touch (catalog search, spaced review, daily planning, the admin button audit, etc.).

This is pre-existing test debt — the suite was already silently broken (never wired into CI, see `ci.yml`) before this PR, across features far outside a player redesign's scope. Properly repairing each one needs its own investigation (the same depth of work as the dock-overlap bug fix earlier in this PR, repeated ~10-15 times) and is real, separate follow-up work, not something to rush here. Listing it plainly rather than silently leaving it undiscovered is the point of this file.
</content>
