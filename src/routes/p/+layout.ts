// The /p subtree is client-rendered: /p lists localStorage palettes and
// /p/[colors] is dynamic, so neither benefits from prerendering. Both are
// served by the SPA fallback (see _redirects).
export const prerender = false;
export const ssr = false;
