# Design tokens — OTT + LMS redesign (Step 1)

Extends `web/src/styles/tokens.css`. Nothing documented in `docs/design/README.md`'s four reference files was removed or renamed; this is additive. **No component should hardcode a colour, blur, radius, shadow or duration value — if it isn't a token yet, add one here first.**

## Colour roles

Four states, cascading in this precedence (later wins):

1. **Dark** (`:root`, unguarded) — the existing always-on default. Unchanged.
2. **System** (new) — `@media (prefers-color-scheme: light)` scoped to `html:not([data-theme='light']):not([data-theme='dark'])`. Fires only when nothing has explicitly picked a theme, i.e. "system" in the eventual toggle UI *is* the absence of the attribute, not a third value to set.
3. **Light** (`html[data-theme='light']`, existing) — unchanged, and now also the thing System mirrors.
4. **High contrast** (new) — `html[data-contrast='high']` or `@media (prefers-contrast: more)`. Composable with either dark or light (`html[data-theme='light'][data-contrast='high']` exists).

**Known gap, not fixed in this step**: nothing in `web/src/` ever sets `data-theme` today — the light theme CSS has existed but been unreachable in the rewrite (see `docs/design/player-audit.md`). Step 1 makes "system" actually work via media query; an explicit user-facing toggle that sets `data-theme` is still unbuilt.

## Glass material (`iOS 27` Liquid Glass, strength-adjustable)

One dial, `--glass-strength` (0–1), drives four derived tokens:

| Token | Purpose |
|---|---|
| `--glass-blur` | `backdrop-filter: blur(...)` amount |
| `--glass-saturate` | paired `saturate(...)` so blur doesn't wash colour out |
| `--glass-tint` / `--glass-tint-strong` | the translucent fill itself (two intensities) |
| `--glass-border` | 1px hairline edge |
| `--glass-specular` | an `inset box-shadow` simulating a top highlight |
| `--glass-scrim-top` / `--glass-scrim-bottom` | gradients to put *behind* text/icons drawn on glass over arbitrary content (video, art), so contrast holds regardless of what's under the glass — top-anchored for a top bar, bottom-anchored for a bottom transport bar; pick the one matching which edge of the surface should read darkest |

A glass surface is built from these four lines only:

```css
.glass-surface {
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  background: var(--glass-tint);
  border: 1px solid var(--glass-border);
  box-shadow: var(--elevation-3), var(--glass-specular);
}
```

`--glass-strength` collapses to `0` (blur `0px`, tint becomes `var(--surface)`, border becomes `var(--line)`) automatically under `prefers-reduced-transparency: reduce`, `prefers-contrast: more`, or `data-contrast="high"` — any component built from the tokens gets the solid fallback for free; don't write a second fallback rule per component.

## Elevation

`--elevation-0` through `--elevation-5` are single `box-shadow` values (0 = none, 5 = the new `--shadow-2xl`, deepest — reserved for a fully-raised sheet/modal). `--elevation-tint` is a faint surface-lightening overlay for the Material-3 "higher elevation = lighter surface" cue; apply it as an extra background layer only where that specific product reads as Material (the Android-leaning surfaces), not globally.

## Expressive shape

`--radius-2xl` (24px) and `--radius-expressive` (28px) sit above the existing `--radius-xl` (16px) for large containers — hero cards, sheets — where Material 3 Expressive's shape language wants a bigger, more deliberate corner than the existing scale's `--radius-xl` ceiling.

## Motion

`--ease-spring` (existing) stays the general-purpose spring. Two new named feels for when a surface should read as specifically one platform's idiom:

- `--spring-ios` — snappier, less overshoot; use for iOS-presenting sheets/transitions.
- `--spring-expressive` — more overshoot; use for Material-3-presenting card/FAB motion.

`--motion-slow` (320ms) and `--motion-settle` (480ms) extend the existing `--motion-fast`/`--motion-med` pair for larger surface transitions (sheet detents, route changes). All four durations collapse to `0ms` under `prefers-reduced-motion: reduce` — set once here, not per component.

## z-index

One addition: `--z-sheet: 400`, between `--z-overlay` (250) and `--z-modal` (500), for Step 3's bottom sheet / side rail — it should float above page content but never trap focus the way a true modal (`--z-modal`) does.

## Still open for Step 2+

- No explicit theme-toggle UI yet (see Colour roles gap above).
- No dynamic accent-colour (Android dynamic colour / wallpaper-derived) — `--accent`/`data-accent` stays the existing fixed teal/rose/burnt-orange set; wiring a true dynamic-colour source is out of scope here.
</content>
