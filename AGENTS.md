# AGENTS.md

## Overview

Spir Shop — an Arabic (RTL) cosmetics store for Iraq, built Cloudflare-native.
The whole store is ONE Worker (`spir-shop`) with one D1 database and one R2 bucket.
Guiding rule: minimal consumption — pages are prerendered and served from cache; the
Worker only handles `/api/*`, `/img/*` and `/data/*`.

## Directory Structure

```text
.
├── apps/shop/                 # the store (@spir/shop)
│   ├── src/                   # Preact + preact-iso front end (pages/, components/, admin/, lib/)
│   ├── worker/                # Worker code: API, auth, admin, catalog publish, image serving
│   ├── migrations/            # D1 SQL migrations
│   ├── data/                  # seed catalog + product images
│   ├── scripts/               # build-data, images, after-build, seed-sql, upload-media, new-store
│   ├── tests/                 # vitest unit tests
│   ├── e2e/                   # Playwright end-to-end tests
│   └── wrangler.jsonc         # Worker, D1, R2, assets and per-store `env` blocks
├── docs/                      # architecture notes and saved plans (Arabic)
└── .github/workflows/         # ci.yml (tests) and shop-deploy.yml (auto deploy)
```

## Commands

Run from `apps/shop` (or from the root, which forwards to it):

| Task | Command |
| --- | --- |
| Install | `npm install` (root) |
| Dev server | `npm run dev` |
| Build | `npm run build` (set `SITE_URL` for the live address) |
| Type check | `npm run typecheck` |
| Unit tests | `npm test` |
| E2E tests | `npm run e2e -- --trace off` |
| Local database | `npm run db:local` |
| Local Worker | `npm run preview` |
| New independent store | `npm run new-store` |

## Conventions

- All customer-facing text is Arabic; layout is RTL.
- Never show invented data (reviews, counts, sales) to customers.
- Input from the admin is validated in `worker/validate.ts`; add tests in `tests/validate.test.ts`.
- New pages: add the route in `src/main.tsx`, the prerender path in `vite.config.ts`,
  and the sitemap entry in `scripts/after-build.mjs`.
- Keep to one Cloudflare service per store; do not add new Workers, queues or KV.

## Off-limits

- `node_modules/`, `dist/`, `build/`, `.wrangler/` — generated.
- `package-lock.json` — never hand-edit; let `npm install` update it.
- `.env`, `.dev.vars` and any secrets — never commit.
