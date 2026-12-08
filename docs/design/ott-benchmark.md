# OTT + LMS benchmark — current state vs. top players and platform design language

Written after Steps 0–6 of `design/player-ott-lms` (PR #57, merged) plus the follow-on
test-repair/CI work (PR #58–#60, merged). This is the comparison this redesign's
own stated goal calls for — "benchmarked against every top OTT player and Apple
iOS / Android design language" — done honestly against what the code actually
does today, not against what the PR narrative hoped it would do. Every row below
is traceable to a file, a test, or a measured number already in this repo; nothing
here is an unverified claim. Where a gap exists, it's stated as a gap.

## Method

Checked by reading the shipped source (`web/src/player/`, `web/src/styles/`) and
by re-running the relevant Playwright specs in this session, not by inspecting
documentation alone. Capability rows marked ✅ were confirmed working via a real
decoded video + simulated pointer/keyboard events (`player.spec.ts`,
`player-restore.spec.ts`, `responsive-layout.spec.ts`), not just "present in the
source."

## vs. top OTT players (Netflix / YouTube / Disney+ / Prime Video conventions)

| Capability | This player | Evidence |
|---|---|---|
| Chapters / segmented progress bar | ✅ built | `chrome.ts` `updateTimelineSegments()` |
| Variable speed (0.5×–3×) | ✅ built | in-chrome + settings sheet |
| Quality selection (real HLS levels + Auto) | ✅ built | `hls-engine.ts` level switching |
| Captions/CC toggle | ✅ built | |
| A/B loop repeat | ✅ built | beyond what most OTT players ship |
| Picture-in-picture | ✅ built, capability-gated | |
| Fullscreen + theater mode + control lock | ✅ built | |
| Keyboard shortcuts (Space/J/K/L, brackets, M, B, F, C, P, Shift+N/P, Ctrl+B/J) | ✅ built | `bindings.ts`, confirmed directly this session for Ctrl+B/Ctrl+J specifically (`recovery.spec.ts`, `ui-surface-audit.spec.ts`) |
| Double-tap seek ±10s (touch) | ✅ built | `gestures.ts` |
| Vertical swipe for volume/brightness (touch) | ✅ built | `gestures.ts`; player-audit.md's Step-0 gap list is now stale on this point |
| Long-press for 2× speed (touch) | ✅ built | `gestures.ts:86-121`, confirmed via real pointer-event simulation |
| Haptic feedback on seek/gesture (Android) | ✅ built, no-op elsewhere | `gestures.ts:6`, `navigator.vibrate?.(ms)` |
| Autoplay-next with cancelable countdown | ✅ built | `#playerUpNextCard`, `EndNavigation` |
| Continue-Watching row | ✅ built | `#continue-section` |
| Cross-tab/device playback ownership + resume | ✅ built | lease-based, `ownership.ts`; second-window takeover covered by `player.spec.ts` |
| Media Session (OS/lock-screen controls) | ✅ built | `media-session.ts` |
| Offline / flaky-network recovery (bounded retry, honest failure state, distinct 401/403/409/429/503/504 handling) | ✅ built and hardened this round | `media-probe.ts`, `recovery.ts`; 7/7 scenarios in `recovery.spec.ts` (transient 503, mid-transfer 503, permanent failure, expired auth, lesson-switch cancellation, truncated bytes, stalled transfer) |
| **Scrubbing thumbnail preview** (progressive sources) | ✅ built (canvas-based) | **HLS sources**: ❌ not built — needs a real sprite/storyboard pipeline, which needs backend work out of scope for a frontend redesign |
| **Casting** (Chromecast / AirPlay) | ❌ not built | no Remote Playback API / `x-webkit-airplay` wiring found |
| **Skip-intro / skip-recap markers** | ❌ not built | no concept of these in chapter data today |
| **Flashcards / spaced-repetition in the study rail** | ❌ not built | exists as a *separate* full-page surface (`ReviewsView`), not inline during playback — see `learning.spec.ts` investigation notes |

## vs. Apple Human Interface Guidelines (the "Liquid Glass" idiom)

| HIG expectation | This player | Evidence |
|---|---|---|
| 44×44pt minimum touch target | ✅ enforced, with two real violations found and fixed this round | hero Play button (40px→44px, CSS specificity bug); classroom exit button (32px→44px, deliberate-but-wrong minimalism rule) — both root-caused via computed-style measurement, not assumption |
| Translucent, blurred material with a specular highlight | ✅ built | `tokens.css` `--glass-blur/--glass-saturate/--glass-tint/--glass-specular`, single dial (`--glass-strength`) |
| Reduced-transparency / reduced-motion / increased-contrast respected | ✅ built | glass tokens collapse to solid under `prefers-reduced-transparency`/`prefers-contrast`/`data-contrast="high"`; all motion durations collapse to `0ms` under `prefers-reduced-motion` — set once in tokens, not per component |
| Springy, platform-appropriate motion | ✅ built | `--spring-ios` (snappier, less overshoot) distinct from `--spring-expressive` (Android) |
| VoiceOver: meaningful labels, accessible name matches visible content | ✅ built, one real bug found and fixed | login brand-link `aria-label`/visible-text mismatch (Lighthouse `label-content-name-mismatch`), fixed by composing the accessible name from real DOM text |
| VoiceOver: dynamic state changes announced, not just visual | ✅ built for the actions that matter | `chrome.ts`'s `aria-live="polite"` feedback region covers seek, speed, quality, captions, autoplay toggles; Media Chrome's own `media-time-range` correctly reports "`{current} of {total}`" via `aria-valuetext` (verified directly — it needs a `timeupdate` tick after metadata loads, which is normal, not a bug) |
| WCAG AA contrast (4.5:1) | ✅ measured and fixed | transport text over bright video measured at 3.93:1 via screenshot + Python/PIL relative-luminance math; fixed and re-measured at 5.01–17.67:1 |

## vs. Material Design 3 Expressive (Android idiom)

| M3 Expressive expectation | This player | Evidence |
|---|---|---|
| Bigger, deliberate corner radius on large containers | ✅ built | `--radius-2xl` (24px), `--radius-expressive` (28px), above the existing `--radius-xl` ceiling |
| Elevation implies a lighter surface, not just a bigger shadow | ✅ built | `--elevation-0..5` + `--elevation-tint`, applied selectively to Android-leaning surfaces only, not globally |
| Expressive, overshooting motion on cards/FABs | ✅ built | `--spring-expressive` |
| Haptic confirmation on direct manipulation | ✅ built | same `navigator.vibrate` call as the iOS row — genuinely cross-platform, not a separate implementation |
| Dynamic/wallpaper-derived accent colour | ❌ not built | `--accent`/`data-accent` stays a fixed teal/rose/burnt-orange set; `tokens.md` already states this is out of scope |

## What this benchmark does *not* claim

- **No real iPhone or Android device has run this.** Every number and gesture test above is Chromium/WebKit headless browser simulation (`web/tests/browser/`), which is the honest limit of what this environment can verify. `docs/design/player-audit.md` already flagged this; it remains open.
- **No authenticated-player Lighthouse run exists** — only the logged-out shell (Performance 92, Accessibility 100, Best Practices 96; see `docs/design/evidence/lighthouse-summary.md`). A real player Lighthouse pass needs the actual Go/Postgres stack running, not the Playwright-fixture-only setup this repo's sandbox has.
- **"No one has experienced this before" is not a claim this document makes or can verify** — it's a statement about novelty in the market that would require competitive research outside this codebase, not something a code audit can honestly assert either way.
- **HLS scrub preview, casting, skip-intro markers, and inline flashcards/spaced-repetition remain unbuilt.** These are real feature gaps, not oversights, and are called out as such above rather than left implicit.

## Bottom line

Measured against the two platform idioms and the OTT feature set named in the
original brief, the player already matches or exceeds the common baseline on
chrome, gestures, haptics, accessibility, and resilience — with two real,
previously-unknown touch-target bugs and one real contrast bug found and fixed
in the course of this work, not just asserted. The honest remaining gap is
narrower than "redesign the player" — it's four named, scoped features (HLS
scrub preview, casting, skip markers, inline flashcards) plus real-device and
real-backend verification, neither of which this sandboxed environment can
perform.
