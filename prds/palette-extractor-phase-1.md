# Paleta — Palette Extractor (Phase 1)

## Problem

Designers, developers, and hobbyists often see a photo — a sunset, a storefront, a
painting — and want to turn it into a usable color palette. Existing tools either
extract colors with no way to refine the result, or offer refinement without being
grounded in a source image. Paleta lets a user snap or upload a photo, get a
perceptually good palette, refine it by re-rolling colors from the image itself,
and walk away with copyable color values, a saved palette, or a shareable link —
all without creating an account.

## Goals

1. A user can go from photo to displayed palette in one interaction (snap/upload →
   palette appears), on both phone and desktop.
2. Extracted palettes are visually diverse — not five near-identical shades of the
   image's dominant background.
3. A user can lock colors they like and re-roll the rest with replacements drawn
   from the image, with undo.
4. Every color is copyable as hex (one click), rgb(), hsl(), or oklch(); the whole
   palette is copyable as CSS custom properties or JSON.
5. Palettes can be saved locally and reopened later with full editing state
   (including re-roll), and shared via a self-contained URL.
6. The app is fully static, free to host, and installable to a phone home screen.

## Non-goals

- **No user accounts or backend.** All persistence is localStorage; all sharing is
  URL-encoded. (Phase 2 territory.)
- **No image sharing.** Share links carry colors only — not the source image or
  the re-roll pool.
- **No in-app live camera.** Photo capture goes through the native camera app via
  the file input, not getUserMedia.
- **No offline support.** PWA manifest only; no service worker.
- **No color tweaking (hue/saturation/lightness editing) in Phase 1** — but the
  transformation architecture must accommodate it later.
- **No exotic export formats** (Tailwind config, SCSS, design tokens, palette
  images). CSS variables and JSON only.
- **No UI/UX refinement.** Phase 1 ships a minimal, utilitarian interface —
  enough to exercise every feature. Visual design, layout polish, and
  interaction refinement are a later phase; the effort goes into getting
  extraction and rebalancing right.

## Design

### User experience

> Phase 1 UI is deliberately minimal: unstyled-but-tidy controls that expose
> every feature. The flows below describe *what* the user can do, not how it
> will eventually look — extraction and rebalancing quality is the focus.

**Entry (`/`).** An upload surface: `<input type="file" accept="image/*"
capture="environment">`. On phones this opens the camera directly; on desktop it
is a file picker, with drag-and-drop and paste-from-clipboard also accepted.
On selection, the image is downscaled and clustered in a Web Worker; the palette
(default 5 colors) appears alongside a preview of the image.

**Editing.** Each swatch supports:
- **Lock/unlock** — locked swatches survive re-rolls.
- **Copy** — one click copies hex; a small menu offers rgb(), hsl(), oklch().
- **Re-roll (palette-level)** — replaces all unlocked swatches with the
  next-best candidates from the image's ranked color pool.
- **Count stepper** — palette size adjustable 3–8 (default 5); growing pulls the
  next-ranked candidate, shrinking drops from the end.
- **Undo/redo** — every transformation pushes a state onto a history stack;
  Ctrl-Z / Ctrl-Shift-Z and visible buttons.

A "Copy all" menu exports the palette as CSS custom properties or a JSON array.

**Saving (`/p/`).** "Save" writes the palette to localStorage. The `/p/` page
lists saved palettes as color strips with a small thumbnail of the source image;
clicking one reopens the editor with full state — re-roll included.

**Sharing (`/p/[colors]`).** "Copy link" produces a URL encoding the palette
colors (e.g. `/p/1a2b3c-ffcc00-...`). Opening it hydrates the same editor with
those colors. Re-roll is disabled (no pool travels with the link); copying,
count changes within available colors, saving, and future tweaks all work.

### Technical design

**Stack.** SvelteKit + TypeScript. Biome for linting/formatting. Svelte scoped
CSS with a global design-token stylesheet (CSS custom properties for spacing,
type, radii, UI colors). No Tailwind, no component library.
`adapter-static` deployed to Cloudflare Pages: `/` and `/p/` prerendered,
SPA fallback for `/p/[colors]`. Web manifest + icons for installability.

**Key modules.**

- `src/lib/extract/` — image → color pool.
  - Canvas downscale to ~10k pixels (also produces the ~200px JPEG thumbnail).
  - `worker.ts` — Web Worker running k-means (k ≈ 20) in OKLab space over the
    downscaled pixels. Returns a **ranked candidate pool**:
    `Array<{ color: OklabColor, weight: number }>` sorted by pixel count.
  - `rank.ts` — default-palette selection: greedy pick by weight, skipping
    candidates within a ΔE threshold of already-picked colors (diversity filter).
- `src/lib/color/` — pure conversions between OKLab, sRGB, hex, hsl, oklch, and
  ΔE distance. No dependency unless conversions prove fiddly (then `culori`).
- `src/lib/transform/` — the modular transformation layer. A transformation is a
  pure function `(state: PaletteState) => PaletteState` where

    ```ts
    interface PaletteState {
      colors: Array<{ color: Color; locked: boolean }>;
      pool: Array<{ color: Color; weight: number }> | null; // null for shared links
    }
    ```

  Phase 1 ships `reroll`, `addColor`, `removeColor`, `toggleLock`. Future
  transformations (tweak, harmonize) implement the same signature.
- `src/lib/history.ts` — undo/redo stack of `PaletteState` snapshots; every
  transformation application pushes.
- `src/lib/codec.ts` — palette ↔ URL string (`1a2b3c-ffcc00-...`, 3–8 hex
  segments) with validation on decode.
- `src/lib/storage.ts` — localStorage schema, versioned:

    ```ts
    interface SavedPalette {
      id: string;            // crypto.randomUUID()
      createdAt: number;
      colors: string[];      // hex
      locked: boolean[];
      pool: Array<{ hex: string; weight: number }>;
      thumbnail: string;     // JPEG data URL, ~200px, ~15KB
    }
    ```

  Stored under one key (`paleta:v1`) as `{ version: 1, palettes: SavedPalette[] }`.

**Routes.**

| Route | Rendering | Purpose |
|---|---|---|
| `/` | prerendered | upload + editor; editor also hydrated by saved/shared palettes |
| `/p/` | prerendered | saved palettes list |
| `/p/[colors]` | SPA fallback | decodes param, opens editor with `pool: null` |

**Image input handling.** iOS Safari delivers HEIC as JPEG through the file
input; anything the canvas can decode works. Images are never uploaded, so
there is no size limit — large files are simply downscaled client-side before
clustering.

### Dependencies

- SvelteKit, `@sveltejs/adapter-static`, TypeScript, Biome, Vitest — dev only.
- Runtime: zero, unless color conversions warrant `culori`.
- Hosting: Cloudflare Pages (free tier).

## Implementation plan

1. **Scaffold** — SvelteKit + TS + Biome + Vitest; token stylesheet; adapter-static
   config with the three routes; deploy pipeline to Cloudflare Pages from day one.
2. **Core logic (pure, test-first)** — `color/` conversions, `extract/rank.ts`,
   k-means, `codec.ts`, `transform/`, `history.ts`, `storage.ts`. All Vitest-covered.
3. **Extraction path** — upload input (+ drag-drop, paste), canvas downscale,
   worker wiring, thumbnail generation. Photo → palette on screen.
4. **Editor UI** — swatches, lock, copy (formats menu), re-roll, count stepper,
   undo/redo, copy-all export.
5. **Persistence & sharing** — save flow, `/p/` list page, share-link generation,
   `/p/[colors]` hydration.
6. **Wrap-up & PWA** — make it usable on mobile (functional, not polished),
   manifest + icons, empty states, clipboard fallbacks. Visual/UX refinement is
   explicitly deferred to a later phase.

## Success criteria

- Photo-to-palette works end to end on iOS Safari, Android Chrome, and desktop
  browsers; extraction of a 12MP photo completes in under ~2s on a mid-range phone.
- Default palettes pass the diversity check: no two of the 5 default colors
  within the ΔE threshold on representative test photos.
- Share-link round-trip is lossless: encode → open → identical hex values.
- Saved palettes reopen with re-roll functional after a browser restart.
- All pure modules (extract, color, codec, transform, history, storage) have
  Vitest coverage; `biome check` and `svelte-check` pass clean.
- App is installable from the browser to a phone home screen.

## Open questions

- **ΔE diversity threshold** — needs empirical tuning on real photos (start
  around ΔE ≈ 0.1 in OKLab and adjust).
- **Re-roll exhaustion** — with ~20 candidates and repeated re-rolls, the pool
  can run dry; cycle back to the start, or re-cluster with a different seed?
  (Lean: cycle.)
- **Naming** — "re-roll" vs "shuffle" vs "rebalance" in the UI copy.
- **Copy-all format details** — CSS variable naming scheme (`--paleta-1` vs
  `--color-primary`-style semantic names).
