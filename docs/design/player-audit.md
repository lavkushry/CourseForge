# Player audit — Step 0 (OTT + LMS redesign)

No code changes in this step. Evidence-gathering only, for the `design/player-ott-lms` branch (see `docs/design/README.md` for the existing style-reference set this redesign extends, not replaces).

## Method

- Web dev server (`npm run dev`, already running on `:5173`) + `web/tests/browser/fixture.ts`'s `installContractFixture`, which simulates the Go/Postgres API contract at the network layer (no real backend/Postgres needed — matches how `player.spec.ts` already tests this surface).
- Synthetic decodable media via `scripts/rewrite_media_fixture.sh` (30s SMPTE color-bars clip, not real course content).
- New tool: `web/tests/browser/player-audit.spec.ts` — not a CI gate (CI's `ci.yml` web job only runs `npx vitest run`, never `test:browser`), reusable for the "after" screenshots in Step 6:
  ```bash
  AUDIT_OUT=docs/design/evidence/before npx playwright test player-audit --project=chromium
  AUDIT_OUT=docs/design/evidence/after  npx playwright test player-audit --project=chromium   # after the redesign
  ```
- **Found and fixed in the audit script, not in the app**: the shared browser-test login helper (same pattern in `player.spec.ts`, `player-restore.spec.ts`, and others) uses stale selectors — `getByLabel('Email address')` / `getByRole('button', {name:'Sign in'})`. The live form (`src/app/shell.ts`) actually renders `#email`/`#password` labeled "Email"/"Password" and a submit button labeled "Continue". Because `test:browser` isn't wired into CI, this has silently broken the existing browser suite with no one noticing. **Not fixed here** (out of scope for a design audit) — flagging for separate attention since it means today's existing Playwright coverage after login is not actually running.
- Not yet done: a real lecture video, a real iPhone/Android device, Safari/WebKit and Firefox passes, and the 1440px breakpoint's desktop top-nav vs. the ≤1024px bottom-tab-bar shell under real content length (the fixture course has one short lesson).

## Screenshots

`docs/design/evidence/before/{320,390,768,1024,1440}-{paused,playing,controls}.png` (15 total).

## Measured (chromium, this sandbox — not a device number, a relative baseline for the "after" comparison)

| Breakpoint | nav→player-ready | ready→first decoded frame | play-tap→playing | CLS |
|---|---|---|---|---|
| 320px | 2354ms | 217ms | 72ms | 0.0000 |
| 390px | 2519ms | 28ms | 91ms | 0.0000 |
| 768px | 2171ms | 277ms | 83ms | 0.0000 |
| 1024px | 2258ms | 123ms | 65ms | 0.0000 |
| 1440px | 2552ms | 41ms | 79ms | 0.0000 |

CLS reads zero because the fixture course's single 30s lesson has no late-loading chapter/transcript data to shift layout — worth re-measuring post-redesign with a multi-chapter lesson. `nav→ready` includes a full fixture login + home-feed render, not just player mount; it is not a startup-latency number to quote externally.

## Defects found (not opinions — reproducible at the breakpoints/screenshots noted)

**Two of the four items below were corrected after closer investigation while fixing them — recorded here so the history stays honest, not quietly edited away.**

1. **P0 — control-row overflow with no reflow, on phones. Fixed (`design(player): glass chrome + discoverable mobile control overflow`).** Below ~768px, `media-control-bar`'s trailing icons overflowed the viewport. Correction: the row was already `overflow-x: auto` (scrollable), just with no visual hint that it was — so "unreachable" really meant "undiscoverable." Fixed with a `mask-image` edge fade + scroll-snap, not a DOM reorder (lower risk; reordering so fullscreen is guaranteed visible without scrolling at all is still a follow-up).
2. ~~**P0 — the video doesn't use the screen.**~~ **Not a bug — retracted.** Re-investigated while planning the fix: a 16:9 video at full viewport width on a 390px-wide phone is mathematically ~219px tall; there is no way to make it taller without either exceeding the screen width or cropping the real aspect ratio. This matches YouTube's own mobile portrait layout (modest-height video, content below it) and is correct, not a defect. The actual gap is that nothing meaningful renders below the video yet in this fixture (no chapters/materials/notes) — that's Step 3's learning layer, not a player CSS fix.
3. **P1 — lesson-complete / next-lesson actions overlapped by the bottom dock at 1024px. Fixed and root-caused (`fix(classroom): mark-complete/next-lesson no longer hidden under bottom dock`).** Correction: my first pass misread this as the actions being hidden/removed. They weren't — `focus-workspace.css` claimed `100dvh` for the content shell starting at `min-width: 901px`, assuming the fixed bottom dock was hidden whenever that happened, but the dock only actually hides at `<=768px` and `>=1025px`. In the 901–1024px gap the dock stayed fixed on top of unreserved content. Verified by measuring `#mark-complete`'s rect against `#primary-nav`'s rect directly (not just screenshots) before and after.
4. **P1 — the chapter-segmented scrub bar is not usable on phones. Not yet fixed.** The 5-pill chapter timeline from `chrome.ts`'s `updateTimelineSegments()` degrades to a near-invisible strip of dots a few px tall at 320–390px — well under the `--touch-min: 44px` the token file already declares as the minimum. No scrubbing thumbnail preview exists at any breakpoint.
5. **P2 — settings popover, study openers and the loop/A-B control have no visual language yet.** They work, but render as plain dark boxes/ghost icon buttons with no elevation, materiality or motion — the thing Steps 1–2 are for.

## What's already there (don't rebuild it — redesign around it)

The player is considerably more built-out than "make it better from scratch" implies. Confirmed in `chrome.ts`, `gestures.ts`, `controller.ts`, `shell.ts`, `bindings.ts`:

| Capability | Status |
|---|---|
| Chapters (segmented progress bar, real or default pills) | ✅ built |
| Variable playback speed (0.5×–3×, in-chrome + settings sheet) | ✅ built |
| Quality selection (real HLS levels + Auto) | ✅ built |
| Captions/CC toggle | ✅ built |
| A/B loop repeat | ✅ built (beyond what most OTT players offer) |
| Picture-in-picture | ✅ built, capability-gated |
| Fullscreen + theater mode + control lock | ✅ built |
| Keyboard shortcuts (Space/J/K/L, brackets, M, B, F, C, P, Shift+N/P, ⌘B) | ✅ built |
| Double-tap seek ±10s (touch) | ✅ built |
| Swipe-up to open notes (touch) | ✅ built |
| Autoplay-next with a cancelable countdown | ✅ built (`#next-countdown`, `EndNavigation`) |
| Continue-Watching row on the home feed | ✅ built (`#continue-section`) |
| Cross-tab/device playback ownership + resume | ✅ built (lease-based, see `ownership.ts`) |
| Media Session (lock-screen/OS media controls) | ✅ built (`media-session.ts`) |
| Glassmorphic settings sheet, iOS-style switches | ✅ started — visual base exists, pre-dates this redesign's token system |

## Genuine gaps vs. top OTT players

- **Scrubbing thumbnail preview** on the timeline — absent.
- **Swipe for volume/brightness** (phone) — only double-tap-seek and swipe-up-to-notes exist; no vertical volume/brightness drag.
- **Long-press for 2× speed** — absent (speed is menu-only).
- **Skip intro / skip recap** markers — no concept of these in chapter data today.
- **Casting (Chromecast/AirPlay)** — no Remote Playback API / `x-webkit-airplay` wiring found.
- The three P0/P1 layout defects above are gaps against *any* decent player, OTT or otherwise.

## Carries into Step 1/2

Token work (Step 1) should not block on the above — but Step 2's chrome rebuild should treat defects #1–#4 as required fixes, not nice-to-haves, since they're reachability/usability breaks on phone, not polish.
</content>
