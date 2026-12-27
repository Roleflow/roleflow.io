import assert from "node:assert/strict";
import fs from "node:fs";
import {
  attributionPatch,
  contactExternalId,
  dealAttribution,
  month3WebsiteOption,
  validateLeadSubmission,
  websiteSourcedClosedSales
} from "../geo/geo-leads.js";

const good = validateLeadSubmission({
  name: "Jordan Hale",
  email: "Jordan@Example.com",
  phone: "5125550100",
  message: "I want to tour homes in Austin next month.",
  lang: "en",
  city_slug: "austin",
  name_slug: "luis-ortega"
});
assert.equal(good.ok, true);
assert.equal(good.lead.email, "jordan@example.com");
assert.equal(good.lead.lead_source, "website");
assert.equal(good.lead.page_slug, "austin/luis-ortega");

assert.equal(validateLeadSubmission({ ...good.lead, email: "bad" }).ok, false);
assert.equal(validateLeadSubmission({ ...good.lead, company_website: "http://spam.test" }).spam, true);
assert.equal(contactExternalId("Jordan@Example.com"), "website:jordan@example.com");

const patch = attributionPatch(good.lead, { id: "page-1" });
assert.equal(patch.lead_source, "website");
assert.equal(patch.geo_page_id, "page-1");

assert.deepEqual(dealAttribution({ contact_id: "c1" }, { id: "c1", lead_source: "website" }), {
  contact_id: "c1",
  lead_source: "website"
});

const sales = websiteSourcedClosedSales(
  [
    { id: "d1", contact_id: "c1", amount_cents: 500000, lead_source: "website" },
    { id: "d2", contact_id: "c2", amount_cents: 200000, lead_source: "instagram" },
    { id: "d3", contact_id: "c3", amount_cents: 300000 }
  ],
  [
    { id: "c1", lead_source: "website" },
    { id: "c2", lead_source: "instagram" },
    { id: "c3", lead_source: "website" }
  ]
);
assert.equal(sales.deal_count, 2);
assert.equal(sales.volume_cents, 800000);
assert.equal(sales.website_share_cents, 80000);

const early = month3WebsiteOption("2026-12-01T00:00:00Z", "2026-12-20T00:00:00Z", sales);
assert.equal(early.eligible, false);
const later = month3WebsiteOption("2026-09-01T00:00:00Z", "2026-12-20T00:00:00Z", sales);
assert.equal(later.eligible, true);
assert.ok(later.month_index >= 3);

const migration = fs.readFileSync(new URL("../supabase/migrations/20261227120000_phase4_geo_visibility.sql", import.meta.url), "utf8");
assert.match(migration, /geo_lead_submissions/);
assert.match(migration, /lead_source/);
assert.match(migration, /acq_website_sales_summary/);
assert.match(migration, /add column if not exists contact_id/);
assert.doesNotMatch(migration, /drop table /i);
assert.match(fs.readFileSync(new URL("../supabase/functions/geo-lead/index.ts", import.meta.url), "utf8"), /lead_source: "website"/);

console.log("geo lead tests passed");
