# Deploying Mosaic

Mosaic is a fully static SvelteKit app (`@sveltejs/adapter-static`) deployed to
Cloudflare Pages.

## One-time setup (manual)

1. Push this repository to GitHub (or GitLab).
2. In the Cloudflare dashboard: **Workers & Pages → Create → Pages → Connect to
   Git**, pick the repo, and configure:
   - **Build command:** `npm run build`
   - **Build output directory:** `build`
   - **Production branch:** `main`
3. Deploy. Every push to `main` now builds and deploys automatically.

Alternatively, deploy directly from a local build:

```sh
npm run build
npx wrangler pages deploy build --project-name mosaic
```

## How routing works

- `/` is prerendered to `build/index.html`.
- The `/p` subtree (`/p` saved list, `/p/[colors]` share links) is
  client-rendered. `adapter-static` emits an SPA shell at `build/200.html`, and
  `static/_redirects` rewrites `/p` and `/p/*` to it with a 200 status, so
  deep links to share URLs load the app instead of 404ing.
