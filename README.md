# Mosaic

Turn any photo into a color palette. Snap or upload an image, get five
perceptually distinct colors extracted from it, lock the ones you like and
re-roll the rest, expand each color into a tint/shade scale, then copy the
values (hex, rgb, hsl, oklch), export the whole palette (CSS variables,
JSON, Tailwind), save it in your browser, or share it as a link.

Fully static, no accounts, no backend — palettes live in localStorage and
share links carry the colors in the URL.

- **PRD:** [prds/palette-extractor-phase-1.md](prds/palette-extractor-phase-1.md)
- **Issues:** [prds/palette-extractor-phase-1-issues.md](prds/palette-extractor-phase-1-issues.md)
- **Deploying:** [DEPLOY.md](DEPLOY.md)

## How it works

Images are downscaled on a canvas (~10k px) and clustered with k-means
(k≈20) in OKLab space inside a Web Worker. The ranked cluster pool feeds a
diversity-filtered default palette (greedy by weight, skipping candidates
within ΔE 0.1 of a pick) and powers per-color re-rolls. Palette operations
are pure `(PaletteState) => PaletteState` transformations over an undo/redo
stack — new operations (tweaks, harmonize, …) plug into the same contract.

Each color can also fan out into an 11-step tint/shade ramp (Tailwind-style
50–950), computed in OKLCH with the source hue held constant and mapped back
to hex gamut-aware. The same ramps feed the whole-palette exports: CSS
variables (flat or with scales), JSON, and Tailwind v4 theme / v3 config.

Phase 1 keeps the UI deliberately minimal; the focus is extraction and
rebalancing quality.

## Commands

```sh
npm run dev       # dev server
npm run test      # vitest (pure logic: color, extract, transform, codec, storage)
npm run check     # svelte-check
npm run lint      # biome
npm run build     # static production build (build/)
npm run preview   # serve the production build
node scripts/make-icons.mjs  # regenerate placeholder PWA icons
```
