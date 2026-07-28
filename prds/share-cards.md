# Share cards — plan (recorded, not scheduled)

Turn a palette into a shareable social artifact. Two phases: a static
PNG card (v1), then an animated MP4 loop (v2). Written 2026-07-28;
parked until picked up.

## Why

Instagram/Pinterest palette accounts (Design Seeds and its many
descendants) hand-assemble exactly what Mosaic computes: photo +
extracted swatches + hex values. Mosaic's current share story ends at
a URL, which is worthless on image-first platforms — no unfurl, no
click. The card *is* the shareable unit, and a small "made with
mosaic" mark on each one turns shares into distribution (the Spotify
Wrapped / screenshot-tool loop).

## v1 — PNG card

One action from the editor: render the session into a composed PNG
and hand it to the OS share sheet (`navigator.share({ files })`) on
mobile, download on desktop.

**Composition.** Photo + swatch strip + mono hex labels + small
wordmark, in the app's own visual language (graphite grout, Space
Mono captions — the card should be recognizably a Mosaic contact
sheet). Consider reusing the test-strip look from the scales UI.

**Sizes.** 1080×1350 (post, 4:5) and 1080×1920 (story, 9:16). Square
1080×1080 only if it falls out for free.

**No-photo fallback.** Shared links and photoless saved palettes get
a swatches-only layout — the card must never require the source
image.

**Mechanics.** All client-side, no backend: draw to an offscreen
canvas (`drawCard(ctx, layout, image, hexes)` as a pure-ish function
next to the existing canvas code in `src/lib/extract/prepare.ts`),
`canvas.toBlob('image/png')`, then Web Share API with download
fallback (`navigator.canShare({ files })` gate). The full-resolution
source bitmap is available in the session at extraction time; if only
the ~200px thumbnail survives (saved palettes), prefer the
swatches-only layout over upscaling.

**UI.** One "Card" action in the editor's output cluster (or inside
the Copy-all menu as a sixth entry — decide when building; the
controls row was just decluttered, so lean toward the menu).

**Acceptance sketch.**
- Card renders identically across devices (no font fallback drift —
  ensure the mono font is loaded before drawing, or vendor the label
  rendering).
- Works on `/p/[colors]` (swatches-only variant).
- Share sheet on iOS/Android Safari/Chrome; silent download fallback
  elsewhere.
- Wordmark present but quiet; hexes copy-checkable against the
  palette.

## v2 — animated MP4 loop

The card, but alive: a 3–6 s seamless loop of a palette-driven
gradient shader behind/around the static card content. Nobody's
palette posts move; this is the distinctive follow-up **if v1 cards
actually get shared**.

**Format facts (the reason this is MP4).** Instagram has no native
GIF posting — animated posts are MP4/H.264 (Stories 9:16, Reels 9:16,
4:5 feed video). GIF is also technically wrong for gradients: 256
colors per frame → visible banding, larger files. GIF export is a
non-goal; other platforms either take MP4 or convert to it.

**Rendering: deterministic, not screen capture.** Do not record the
live canvas (`captureStream` + MediaRecorder → WebM, which Instagram
rejects, with frame timing at the mercy of the user's machine).
Instead render offline frame-by-frame: frame N at exactly t = N/30
into an offscreen canvas, encode with WebCodecs `VideoEncoder`
(H.264), mux with a small JS muxer (`mp4-muxer` or similar — no
ffmpeg.wasm, no wasm blobs). Exact duration, identical output on
every device.

**Shader.** The current editor background shader was not built for
this and will be adapted or rewritten for the card — requirements
differ from the live background:
- Pure function of (t, palette) — no wall-clock, no reduced-motion
  branch baked in.
- Seamless loop: all animation terms periodic in the chosen loop
  duration (t normalized to [0,1), phases as integer multiples of
  2π), so frame 0 = frame N.
- Composed for the card layouts (9:16 / 4:5), not viewport-filling.

**Support matrix.** WebCodecs H.264 encode: Chrome/Edge/Safari fine
by now; Firefox lags — fall back to the v1 PNG card there. Gate on
`VideoEncoder.isConfigSupported` at runtime, never UA-sniff.

**Budget.** ~150 frames at 1080×1920 encodes in seconds on modern
hardware; show the existing "developing…" status treatment during
encode. Target < 10 MB output (well under platform limits).

**Acceptance sketch.**
- Loop is seamless (frame 0 == frame N bit-for-bit tolerance).
- MP4 plays in Instagram story/reel upload flows, WhatsApp, iMessage.
- Encoder-unsupported browsers degrade to the PNG card without error.

## Sequencing & exit criteria

1. Ship v1. It captures most of the value and shares the same
   share-sheet plumbing v2 needs.
2. Watch whether cards get shared (no analytics in the app — judge
   from the wild / feedback).
3. Only then build v2; it's a real pipeline (encoder matrix, loop
   math, size tuning), not an afternoon.

## Open questions (decide when picked up)

- Card art direction: photo-dominant (Design Seeds style) vs
  test-strip/contact-sheet (more distinctively Mosaic)?
- Do scales appear on cards (full 11-step strips make dense but
  striking cards) or palette colors only?
- Wordmark form: text "mosaic" vs favicon glyph; corner vs footer.
- v2: does the photo appear at all, or is the animated card
  swatches + shader only?
- Where the action lives once built: Copy-all menu entry vs its own
  control.
