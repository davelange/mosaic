# Project status — 2026-07-23

Phase 1 of Paleta is complete. All 11 issues from
[`prds/palette-extractor-phase-1-issues.md`](../prds/palette-extractor-phase-1-issues.md)
have landed as commits, ending with the PWA/wrap-up commit (`55907dc`). The
working tree is clean on `main`, and all 40 tests across 8 files pass. The full
feature set is in: extraction, editing (locks, re-roll, count stepper,
undo/redo), copy/export formats, share links via `/p/[colors]`, localStorage
persistence with a saved-palettes page, drag-and-drop and paste input, and a
PWA manifest, deployed to Cloudflare Pages via `adapter-static`.

## How color extraction works

The pipeline runs entirely in the browser, split between the main thread and a
Web Worker:

1. **Prepare** (`src/lib/extract/prepare.ts`) — the uploaded image is decoded
   with `createImageBitmap` and downscaled on a canvas to roughly 10,000
   pixels, which keeps clustering fast regardless of source size. It also
   produces a ~200px JPEG thumbnail (for the saved-palettes list) and an
   object URL for the preview.

2. **Cluster** (`src/lib/extract/worker.ts` + `kmeans.ts`) — the pixel buffer
   is transferred to a Web Worker so the UI stays responsive. The worker drops
   mostly-transparent pixels (alpha < 128), converts the rest from sRGB to
   OKLab (a perceptually uniform color space, so distance ≈ how different
   colors *look*), then runs k-means with k=20. Seeding uses k-means++
   (distance-weighted sampling to spread initial centers) driven by a
   deterministic mulberry32 PRNG with a fixed seed, so the same image always
   yields the same palette — and tests are reproducible. It iterates up to 16
   times or until centers stop moving.

3. **Rank** (`src/lib/extract/rank.ts`) — the clusters become a 20-entry
   candidate **pool**, sorted by pixel-count weight (dominant colors first).
   The default 5-color palette is picked greedily from that pool with a
   diversity filter: any candidate within ΔE 0.1 (OKLab) of an already-picked
   color is skipped, so you don't get five near-identical shades. If the
   filter is too aggressive to fill the count, skipped candidates backfill in
   rank order.

The pool — not just the 5 picks — is kept on the palette state, which is what
powers re-roll.

## Update — 2026-07-27: scales and Tailwind exports

The ramps feature has landed. Every palette color can now expand into an
11-step tint/shade scale (Tailwind-style 50–950): `buildRamp`
(`src/lib/color/ramp.ts`) works in OKLCH with the source hue held constant,
pins each step to a tuned lightness target, tapers chroma toward the
extremes, and converts back to hex gamut-aware. In the editor, a **Scales**
toggle reveals a per-color strip (`src/lib/components/Ramp.svelte`) with
click-to-copy cells, and a **Copy all** menu exports the palette in five
formats — CSS variables, CSS variables + scales, JSON, Tailwind v4 theme,
and Tailwind v3 config (`src/lib/color/export.ts`, with slugs from
`namePalette` keying the named exports). All 76 tests across 10 files pass.

## How re-roll works

Re-roll (`reroll` in `src/lib/transform/index.ts`) is a pure
`(state) => state` transformation, like every palette operation. The state
carries the ranked 20-color pool plus a **cursor** — the next pool index a
re-roll will draw from.

For each unlocked swatch, it walks the pool from the cursor looking for the
first color not already used in the palette, assigns it, and advances the
cursor (wrapping around the pool). Locked swatches are untouched. Because the
cursor persists across calls, repeated re-rolls cycle through the whole pool
rather than repeating the same substitutions — you tour the image's extracted
colors in rank order.

Two no-op guards return the input state unchanged: when there's no pool
(shared-link palettes have `pool: null`, so they can't re-roll) or all colors
are locked, and also when a roll happens to change nothing. That identity
return matters because `EditorStore.apply` (`src/lib/editor.svelte.ts`) only
pushes to undo history when the transformation returns a new state — so no-op
re-rolls don't pollute undo/redo.
