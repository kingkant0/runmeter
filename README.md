# Runmeter — automation & AI-agent TCO calculator

Static Astro site (no backend). Vendor-neutral cost math for Zapier, Make, n8n Cloud and Botpress.
Pricing baseline verified against official sources on **2026-11-27**.

## Commands
| Command | What it does |
| --- | --- |
| `npm install` | install deps (Node 20+; built on Node 24) |
| `npm run dev` | local dev server |
| `npm test` | TCO / AI math unit tests (vitest) |
| `npm run build` | `astro check` (types) → `astro build` → `scripts/verify-routes.mjs` (routes, SEO tags, sitemap) |
| `npm run pricing:check` | re-fetch all 4 official pricing sources and diff against the baseline (exit 1 on change) |
| `SITE_URL=https://yourdomain.com npm run build` | build with real canonical URLs / sitemap / robots |

Output: `dist/` — pure static HTML/CSS/JS. Deploy anywhere:
- **Cloudflare Pages**: build `npm run build`, output `dist`, env `SITE_URL`. (`public/_headers` sets caching/security headers.)
- **Netlify**: same build/output.
- **Vercel**: framework preset "Astro", output `dist`.

## Where things live
- `src/data/pricing.ts` — every verified price, unit rule, source URL, `VERIFIED_DATE`.
- `src/data/snapshots/*.json` — raw tier tables pulled from official sources (Zapier, Make).
- `research-snapshots/` — raw captures (Make pricing API JSON, n8n pricing payload, Zapier pricing reference).
- `src/data/affiliates.ts` — **paste approved affiliate links here** (one place; links auto-switch to `rel="sponsored"`).
- `src/data/changelog.ts` — public pricing changelog entries.
- `src/data/compare.ts`, `src/data/scenarios.ts` — programmatic comparison pages, presets, use cases.
- `src/lib/tco.ts`, `src/lib/ai.ts` — pure calculation engines (shared by build-time SSR and browser).
- `src/lib/render.ts` — HTML renderers shared by SSR and the client islands.
- `tests/tco.test.ts` — engine tests.

## Before launch
1. Choose domain → set `SITE_URL` (currently placeholder `https://runmeter.example.com`).
2. Pick host (Cloudflare Pages recommended: free, fast, static).
3. Apply to Make / n8n / Botpress affiliate programs; paste links in `src/data/affiliates.ts`.
4. Schedule `npm run pricing:check` weekly; log changes in `src/data/changelog.ts`.
