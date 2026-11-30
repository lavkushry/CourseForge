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

1. **P0 — control-row overflow with no reflow, on phones.** Below ~768px, `media-control-bar`'s trailing icons overflow the viewport with no wrap, scroll, or overflow menu. At 390px, the fullscreen and quiz-opener buttons are pushed off-screen and unclickable without a wider viewport. At 320px, only CC + one study-opener (notes) survive — files, transcript, quiz and fullscreen are all unreachable. (`390-controls.png`, `320-controls.png` vs. `768-controls.png` where all controls fit.) Root cause: `row.append(studyCluster, settingsBtn, loopBtn, full, speed, pip)` in `chrome.ts` keeps appending to one flex row with no narrow-viewport variant.
2. **P0 — the video doesn't use the screen.** At every breakpoint except 1440px, the player sits in a small fixed-aspect box with large unused black bars above and below — most visible at 390px, where roughly 60% of the viewport height is empty black space while the "hero" (the thing OTT apps maximize) is a third of the screen. There's no immersive/fill-height treatment for portrait phone or tablet.
3. **P1 — lesson-complete / next-lesson actions disappear at medium width.** At 1440px, "Mark as complete" / "Next lesson →" render as a clear action row below the player. At 1024px, that same row is reduced to clipped, half-visible text pinned under the fixed bottom tab bar — functionally gone (`1024-controls.png`). Needs a defined position in the medium-breakpoint layout, not an afterthought.
4. **P1 — the chapter-segmented scrub bar is not usable on phones.** The 5-pill chapter timeline from `chrome.ts`'s `updateTimelineSegments()` degrades to a near-invisible strip of dots a few px tall at 320–390px — well under the `--touch-min: 44px` the token file already declares as the minimum. No scrubbing thumbnail preview exists at any breakpoint.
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
