# Phase 4: hosted bilingual GEO pages and AI visibility

This is the $497 plan foundation: hosted bilingual GEO pages plus a weekly AI visibility scorecard. Database changes are additive. Core workspaces (Roleflow, VAM, Caleb Wat, Acquisition) keep their current tables and navigation. Public marketing pages such as `index.html` and `/pricing` are unchanged.

## Architecture

The site is static HTML on Vercel. Crawlable agent pages cannot be a client-only app.

1. `vercel.json` rewrites `/agents/:city/:name` to `/api/geo/page`.
2. That function calls `geo_public_page` and renders HTML with `geo/geo-render.js`.
3. Canonical URLs stay `https://www.roleflow.io/agents/[city]/[name]`.
4. `/sitemap-agents.xml` rewrites to `/api/geo/sitemap`. `robots.txt` lists that sitemap next to `sitemap.xml`.
5. The same renderer is available from the `geo-page` Edge Function if a rewrite ever needs to point there.
6. Lead forms POST to the `geo-lead` Edge Function.

Shared modules live in `geo/` so Vercel, the browser panel, Node tests, and Edge Functions can import the same code. `supabase/functions` is vercelignored, so the browser must not import from that folder.

## Apply and deploy

The migration `supabase/migrations/20261228200000_phase4_geo_visibility.sql` is **NOT APPLIED** by this pull request. Apply it, then deploy:

- `geo-lead` (`verify_jwt = false`)
- `geo-page` (`verify_jwt = false`)
- `ai-visibility-check` (`verify_jwt = false`)

Weekly cron uses the existing acquisition cron secret. It does not print the secret.

Visibility keys, when present: `OPENAI_API_KEY`, `GEMINI_API_KEY` or `GOOGLE_API_KEY`, `ANTHROPIC_API_KEY`. A missing key is stored as `missing_key` for that model. The run continues.

## County workbook (P4.2)

The workbook is not in the repo yet. When Diego provides a CSV, JSON, or XLSX export:

```bash
node scripts/import_county_workbook.mjs path/to/workbook.xlsx --out /tmp/county.json
```

Column aliases live in `COUNTY_WORKBOOK_COLUMNS`. Insert the normalized rows into `geo_county_facts`. Page generation reads those rows for FAQ fallback and local notes.

## Phase 5 Reel scripts (P5.10)

Scripts are not in the repo yet. Map each script through `adaptReelScripts` / `mergeFaqsWithReels` in `geo/geo-reel-adapter.js` and write `geo_faq_items` with `source = 'reel_script'`.

## Phase 2 hooks

Phase 2 `product_module` is on main. GEO tables still key off `acq_workspaces.id`. Agent Workforce mounts AI GEO Visibility, which includes the hosted page controls and the scorecard. Old `#geo` and `#geo-page` links open that same view. A workspace that has not finished onboarding still sees the market line and the link to finish onboarding above that panel.

## Configurable scorecard defaults (P4.11, P4.13)

Per workspace on `ai_visibility_settings`:

- `prompt_count` default 8 (allowed 4–20)
- `top_n` default 5
- `min_models_for_pass` default 2
- `weekly_call_budget` default 48
- `monthly_usd_cap` default 25
- pass definition default: client named in top 5 on at least 2 of 3 models

## Local checks

```bash
node --test test/geo-page.test.mjs test/geo-leads.test.mjs test/ai-visibility.test.mjs test/county-workbook.test.mjs
node scripts/render_geo_sample.mjs realtor --out /tmp/geo-realtor.html
node scripts/render_geo_sample.mjs loan_officer --out /tmp/geo-lo.html
```

## Website-sourced sales

Lead capture writes `acq_contacts.lead_source = 'website'` and a `geo_lead_submissions` audit row. Deals can store `contact_id` and `lead_source`. `acq_website_sales_summary(business_id)` returns closed website volume and the 10% figure for the month 3+ option.
