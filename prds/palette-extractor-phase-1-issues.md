# Paleta Phase 1 — Issues

Source PRD: [palette-extractor-phase-1.md](./palette-extractor-phase-1.md)

## Dependency graph

```
1 Tracer bullet
├── 2 Deploy pipeline ──────────────┐
├── 3 Color conversions             │
│   └── 4 OKLab extraction + pool   │
│       └── 5 Transformations       │
│           └── 6 Editor controls   │
│               ├── 7 Copy/export  ─┤
│               ├── 8 Share links ──┤  (8 also needs 2)
│               └── 9 Storage/list ─┤
└── 10 Input niceties ──────────────┤
                                    └── 11 PWA + wrap-up
```

**Parallelizable:** after #1: issues 2, 3, 10 can run in parallel. After #6:
issues 7, 8, 9 can run in parallel.

---

## 1. Tracer bullet: upload → palette on screen

**Depends on:** none

### Description
Scaffold the project and prove the whole architecture with the thinnest
vertical slice: pick an image file, downscale it on a canvas, run a naive
k-means in a Web Worker, and render 5 swatches with hex values. Quality of
extraction does not matter yet — the point is that every layer exists and
talks to the next.

### Acceptance criteria
- [ ] SvelteKit + TypeScript project with Biome and Vitest configured; `biome check`, `svelte-check`, and `vitest run` all pass (at least one placeholder test)
- [ ] `/` shows `<input type="file" accept="image/*" capture="environment">`; selecting an image renders it as a preview
- [ ] Image is downscaled to ~10k pixels via canvas before processing
- [ ] A Web Worker runs a naive RGB k-means (k=5) off the main thread and posts back 5 colors
- [ ] The 5 colors render as swatches with their hex values as text

### Technical notes
`adapter-static` from the start. Worker via Vite's `new Worker(new URL(...))`
pattern. Keep extraction code in `src/lib/extract/` so issue 4 replaces the
internals without moving files. UI is throwaway-minimal per the PRD's no-UI-
refinement non-goal.

---

## 2. Deploy pipeline

**Depends on:** 1

### Description
Deploy to Cloudflare Pages from day one, with the route/prerender shape the
finished app needs, so deployment surprises appear now and every later issue
ships to a real URL.

### Acceptance criteria
- [ ] `adapter-static` configured: `/` and `/p/` prerendered, SPA fallback covers `/p/[colors]` (stub pages are fine)
- [ ] Cloudflare Pages builds and deploys on push to the main branch
- [ ] The tracer flow (upload → swatches) works on the deployed URL, including on a phone
- [ ] Deep-linking a stub `/p/abc123` URL loads the app (fallback works, no 404)

### Technical notes
`fallback: '200.html'` (Cloudflare Pages serves it for unmatched paths). Create
the `/p/` and `/p/[colors]` stub routes now so prerender config is real.

---

## 3. Color conversion library

**Depends on:** 1

### Description
Pure conversion module everything downstream leans on: sRGB ↔ OKLab, hex
parsing/formatting, and CSS string output in all four copy formats, plus ΔE
distance in OKLab.

### Acceptance criteria
- [ ] `src/lib/color/` exports sRGB↔OKLab conversions, hex parse/format, and formatters for `#rrggbb`, `rgb()`, `hsl()`, `oklch()`
- [ ] ΔE (euclidean distance in OKLab) implemented
- [ ] Round-trip property holds in tests: hex → OKLab → hex is identity (±1 per channel) across a sweep of colors
- [ ] Formatter outputs verified against known reference values (e.g. white, black, primaries, a few mid-tones)

### Technical notes
Hand-roll first (the OKLab reference implementation is ~30 lines); fall back to
`culori` only if gamut/rounding edge cases eat real time — PRD names it as the
escape hatch. Everything here is pure and Vitest-covered.

---

## 4. OKLab extraction with ranked pool and diversity ranking

**Depends on:** 3

### Description
Replace the tracer's naive extractor with the real one: k-means (k≈20) in
OKLab space producing a ranked candidate pool, and a default-palette picker
that selects by frequency while skipping candidates too close (ΔE) to already-
picked colors.

### Acceptance criteria
- [ ] Worker returns `Array<{ color, weight }>` (~20 entries) sorted by pixel count, clustered in OKLab
- [ ] `rank.ts` picks the default N colors greedily by weight with a ΔE diversity filter (threshold a named constant, start ≈0.1)
- [ ] On test photos with a dominant background (sky, wall), no two default colors fall within the ΔE threshold
- [ ] A 12MP photo extracts in under ~2s on a mid-range phone (manual check on the issue-2 deploy)
- [ ] k-means and ranking are unit-tested with synthetic pixel data (deterministic seeding for tests)

### Technical notes
Sample/downscale before clustering (already ~10k px from tracer). Seed k-means
deterministically (e.g. k-means++ with injectable RNG) so tests are stable.
Pool shape here is the contract issues 5, 8, 9 build on — export its type from
one place.

---

## 5. PaletteState, transformations, and undo history

**Depends on:** 4

### Description
The modular transformation layer from the PRD: `PaletteState` (colors with
lock flags + optional pool) and pure functions over it — `reroll`, `addColor`,
`removeColor`, `toggleLock` — plus an undo/redo stack of state snapshots.
This is the extension point future tweaks/harmonize operations plug into.

### Acceptance criteria
- [ ] `PaletteState` type defined; all four transformations are pure `(state) => state` functions in `src/lib/transform/`
- [ ] `reroll` replaces only unlocked colors with next-ranked pool candidates not already in the palette, cycling when the pool runs dry; with `pool: null` it is a no-op
- [ ] `addColor` (max 8) pulls the next-ranked candidate; `removeColor` (min 3) enforces bounds
- [ ] `history.ts` provides push/undo/redo; undo after any transformation restores the prior state exactly
- [ ] All of the above covered by Vitest, no DOM involved

### Technical notes
Pool-dry behavior implements the PRD's open-question lean ("cycle"). Keep
states immutable (fresh objects) so history snapshots are safe by construction.

---

## 6. Editor controls UI

**Depends on:** 5

### Description
Wire the transformation layer into the page: per-swatch lock toggles, a
re-roll button, the 3–8 count stepper, and undo/redo (buttons + keyboard).
Minimal styling — functional controls only.

### Acceptance criteria
- [ ] Each swatch shows a lock toggle; locked swatches visibly differ and survive re-rolls
- [ ] Re-roll button replaces all unlocked swatches; disabled when `pool` is null
- [ ] Count stepper adjusts palette size 3–8, disabled at bounds
- [ ] Undo/redo via buttons and Ctrl-Z / Ctrl-Shift-Z (Cmd on macOS); buttons disabled when their stack is empty
- [ ] Every control drives state exclusively through issue-5 transformations + history (no ad-hoc mutation)

### Technical notes
A single Svelte store (or class with `$state`) holding `{ present, history }`;
apply-transformation is the only write path. Keyboard listener scoped to the
editor route.

---

## 7. Copy formats and palette export

**Depends on:** 3, 6

### Description
Per-swatch copy — hex on one click, rgb()/hsl()/oklch() behind a small format
menu — and a "Copy all" menu exporting CSS custom properties or a JSON array.

### Acceptance criteria
- [ ] Clicking a swatch copies its hex value; brief visual confirmation shown
- [ ] Per-swatch menu copies `rgb()`, `hsl()`, `oklch()` strings from the issue-3 formatters
- [ ] "Copy all" offers CSS custom properties (`--paleta-1: #...;` scheme) and a JSON array of hex strings
- [ ] Clipboard failure (denied permission, non-secure context) shows the value in a selectable fallback instead of failing silently

### Technical notes
`navigator.clipboard.writeText` with try/catch fallback. Export string builders
are pure — put them in `src/lib/color/` or alongside and Vitest them. CSS
variable naming resolves the PRD open question with the simple `--paleta-N`
scheme.

---

## 8. Share links: URL codec + `/p/[colors]` route

**Depends on:** 2, 6

### Description
Colors-only sharing: a codec between palette and URL segment
(`1a2b3c-ffcc00-...`), a "Copy link" button, and the `/p/[colors]` route that
hydrates the editor with `pool: null`.

### Acceptance criteria
- [ ] `codec.ts` encodes/decodes 3–8 colors; decode validates strictly (segment count, hex format) and returns a typed error on garbage
- [ ] Encode → decode round-trip is lossless for any valid palette (Vitest, including property-style sweeps)
- [ ] "Copy link" puts the absolute share URL on the clipboard
- [ ] Opening `/p/[colors]` shows the editor with those colors; re-roll disabled; copy, count-within-available, lock, and undo all work
- [ ] Invalid color params show a friendly error state, not a crash

### Technical notes
Route exists as a stub from issue 2; this fills it in. Lock state and pool
deliberately do not travel (PRD non-goal). Count stepper on a shared palette
can only remove/re-add within the shared colors — no pool to grow from.

---

## 9. Local persistence and saved-palettes page

**Depends on:** 6

### Description
Save palettes to localStorage under the versioned `paleta:v1` schema —
colors, locks, pool, and a ~200px JPEG thumbnail — and list them on `/p/`,
where clicking one reopens the editor with full state including re-roll.

### Acceptance criteria
- [ ] `storage.ts` implements the PRD's `SavedPalette` schema under a single versioned key; corrupt/missing data degrades to empty, never crashes
- [ ] Thumbnail (~200px JPEG data URL) generated from the downscale canvas at extraction time and stored with the palette
- [ ] Save button on the editor persists the current state; `/p/` lists saved palettes as color strips with thumbnails, newest first
- [ ] Opening a saved palette restores colors, locks, and pool — re-roll works after a full browser restart
- [ ] Palettes can be deleted from `/p/`; storage read/write logic is Vitest-covered (mocked localStorage)

### Technical notes
Keep the thumbnail out of the share codec path — storage only. Consider a
`deserialize` that tolerates unknown future fields (forward-compat for v2).

---

## 10. Input niceties: drag-drop and paste

**Depends on:** 1

### Description
Desktop-side input paths from the PRD: drag-and-drop an image anywhere on the
upload surface, and paste an image from the clipboard.

### Acceptance criteria
- [ ] Dropping an image file on the upload surface runs the same extraction path as the file input; drop target gives visual feedback while dragging
- [ ] Pasting an image (Ctrl/Cmd-V) on `/` triggers extraction
- [ ] Non-image files are rejected with a visible message, no crash
- [ ] Replacing the current image (new drop/paste/pick mid-session) resets palette state and history cleanly

### Technical notes
One shared `handleImageBlob(blob)` entry point for all three input paths.
Paste via `window` paste event, reading `clipboardData.items`.

---

## 11. PWA manifest and wrap-up

**Depends on:** 7, 8, 9, 10

### Description
Closing pass: web manifest + icons for home-screen install, empty states, and
a functional (not polished) mobile check across the whole flow.

### Acceptance criteria
- [ ] Manifest + icons served; Chrome/Safari offer install; installed app launches full-screen to `/`
- [ ] Empty states exist for `/p/` with no saved palettes and `/` before any image
- [ ] Full flow verified on iOS Safari and Android Chrome against the deployed URL: snap → extract → lock/re-roll → copy → save → share link round-trip
- [ ] `biome check`, `svelte-check`, and the full Vitest suite pass clean

### Technical notes
No service worker (PRD non-goal). Icons can be a generated placeholder set —
visual identity is a later phase. This issue is the Phase 1 exit gate.
