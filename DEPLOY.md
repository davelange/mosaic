# Deploying Mosaic

Mosaic is a fully static SvelteKit app (`@sveltejs/adapter-static`) deployed to
Cloudflare Pages.

## Deploy from the command line

The checked-in `wrangler.jsonc` is the source of truth for the Pages project
name and build output directory. Authenticate once, then deploy:

```sh
npx wrangler login
npx wrangler pages project create mosaic --production-branch main
pnpm deploy
```

`pnpm deploy` builds the app and uploads `build/` to the `mosaic` Pages project.
The project creation command is only needed before the first deployment.

## Deploy automatically from Git

1. Push this repository to GitHub (or GitLab).
2. In the Cloudflare dashboard: **Workers & Pages → Create → Pages → Connect to
   Git**, pick the repo, and configure:
   - **Build command:** `npm run build`
   - **Build output directory:** `build`
   - **Production branch:** `main`
3. Deploy. Every push to `main` now builds and deploys automatically.

## How routing works

- `/` is prerendered to `build/index.html`.
- The `/p` subtree (`/p` saved list, `/p/[colors]` share links) is
  client-rendered. `adapter-static` emits an SPA shell at `build/200.html`, and
  `static/_redirects` rewrites `/p` and `/p/*` to it with a 200 status, so
  deep links to share URLs load the app instead of 404ing.
