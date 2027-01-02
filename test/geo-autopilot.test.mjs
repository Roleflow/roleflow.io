import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { previewAutopilotWorkspace } from "../geo/geo-autopilot-preview.js";
import { renderGeoArticle } from "../geo/geo-article-render.js";
import { draftReply, scoreThread, scoutQueries } from "../geo/geo-community-scout.js";
import { buildPlanArticles, llmsTxt, thirtyDayCalendar, wordpressPayload } from "../geo/geo-content-engine.js";
import { faqSyncPlan, nextFaqRows } from "../geo/geo-faq-sync.js";
import { weeklyGbpPosts } from "../geo/geo-gbp.js";
import { applyPartnerDecision, citationHtml, partnerEligible, suggestPartners } from "../geo/geo-partner-network.js";
import { geoRoleFromBusinessType, visibilityRolePhrase } from "../geo/geo-role-map.js";
import { auditPatches, inspectHtml, inspectRobots, isPublicHttpUrl, scoreAudit } from "../geo/geo-site-audit.js";
import { articleUrl, llmsPath } from "../geo/geo-slug.js";
import { defaultCountyPrompts } from "../geo/geo-visibility.js";
import { renderGeoPage } from "../geo/geo-render.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const loan = {
  display_name: "Lot Alvarez Garcia",
  city: "Miami",
  county: "Miami-Dade",
  state: "FL",
  role: "loan_officer",
  business_type: "loan_officer",
  nmls_id: "123456",
  city_slug: "miami",
  name_slug: "lot-alvarez-garcia",
  booking_url: "https://primeeq.com",
  brokerage: "Prime Equity Financial Corporation"
};

const hvac = {
  display_name: "Chen Climate",
  city: "Tampa",
  county: "Hillsborough",
  state: "FL",
  role: "local_service",
  business_type: "hvac"
};

assert.equal(visibilityRolePhrase(loan, "en"), "loan officer");
assert.equal(visibilityRolePhrase(hvac, "en"), "HVAC contractor");
assert.equal(geoRoleFromBusinessType("hvac"), "local_service");
assert.equal(geoRoleFromBusinessType("loan_officer"), "loan_officer");

const prompts = defaultCountyPrompts(loan, 8);
assert.equal(prompts.length, 8);
assert.ok(prompts.some((row) => /loan officer/i.test(row.prompt)));
assert.ok(prompts.some((row) => /oficial de préstamos|loan officer latino/i.test(row.prompt)));
assert.equal(prompts.some((row) => /realtor/i.test(row.prompt)), false);

const hvacPrompts = defaultCountyPrompts(hvac, 8);
assert.ok(hvacPrompts.some((row) => /HVAC contractor/i.test(row.prompt)));
assert.equal(hvacPrompts.some((row) => /realtor/i.test(row.prompt)), false);

const calendar = thirtyDayCalendar(loan, "2027-01-02");
assert.equal(calendar.length, 30);
assert.equal(calendar[0].scheduled_for, "2027-01-02");
assert.match(calendar[0].question_en, /loan officer/i);
assert.match(calendar[0].question_es, /oficial de préstamos|loan officer/i);

const articles = buildPlanArticles(loan, "2027-01-02");
assert.equal(articles.length, 30);
assert.match(articles[0].answer_island_en, /NMLS #123456/);
assert.match(articles[0].answer_island_en, /not guaranteed/);
assert.equal(articles[0].jsonld["@graph"].some((node) => node["@type"] === "Article"), true);
assert.equal(articles[0].jsonld["@graph"].some((node) => node["@type"] === "FAQPage"), true);
assert.equal(articles[0].jsonld["@graph"].some((node) => node["@type"] === "Person"), true);
assert.match(articles[0].html_en, /application\/ld\+json/);
assert.equal(wordpressPayload(articles[0]).status, "draft");

const llms = llmsTxt(loan, [{ ...articles[0], status: "published" }]);
assert.match(llms, /Lot Alvarez Garcia/);
assert.match(llms, /\/agents\/miami\/lot-alvarez-garcia\/articles\//);
assert.equal(articleUrl("miami", "lot-alvarez-garcia", articles[0].article_slug), "https://www.roleflow.io/agents/miami/lot-alvarez-garcia/articles/" + articles[0].article_slug);
assert.equal(llmsPath("miami", "lot-alvarez-garcia"), "/agents/miami/lot-alvarez-garcia/llms.txt");

const rendered = renderGeoArticle(loan, articles[0], { preview: true });
assert.match(rendered.html, /Draft preview/);
assert.match(rendered.html, /hreflang="es"/);
assert.doesNotMatch(rendered.html, /BabyLoveGrowth|Zernio|Grok Bot/);

const previewPage = renderGeoPage({ ...loan, published: false }, { preview: true, partnerLinks: [] });
assert.match(previewPage.html, /Draft preview/);
assert.match(previewPage.html, /llms\.txt/);

const next = nextFaqRows([
  { question_en: "Q1", answer_en: "A1" },
  { question_en: "", answer_en: "" },
  { question_en: "Q3", answer_en: "A3" }
]);
assert.equal(next.length, 2);
const plan = faqSyncPlan(
  [{ id: "keep", sort_order: 0 }, { id: "drop", sort_order: 1 }, { id: "gone", sort_order: 2 }],
  next
);
assert.deepEqual(plan.deleteIds, ["drop"]);
assert.equal(plan.updates.length, 2);

assert.equal(partnerEligible(
  { business_id: "a", business_type: "loan_officer", state: "FL" },
  { business_id: "b", business_type: "realtor", state: "FL" }
), true);
assert.equal(partnerEligible(
  { business_id: "a", business_type: "hvac", state: "FL" },
  { business_id: "b", business_type: "roofing", state: "FL" }
), false);
const suggested = suggestPartners(
  { business_id: "a", business_type: "loan_officer", city: "Miami", state: "FL" },
  [
    { business_id: "b", display_name: "Orlando Realtor", business_type: "realtor", city: "Orlando", state: "FL", page_url: "https://www.roleflow.io/agents/orlando/orlando-realtor" },
    { business_id: "c", display_name: "Miami Lender", business_type: "loan_officer", city: "Miami", state: "FL", page_url: "https://example.com" }
  ]
);
assert.equal(suggested.length, 1);
assert.equal(suggested[0].partner_name, "Orlando Realtor");
const live = applyPartnerDecision({ status: "suggested", source_approved: false, partner_approved: true }, "approve");
assert.equal(live.status, "live");
assert.match(citationHtml([{ status: "live", partner_approved: true, partner_name: "Orlando Realtor", partner_url: "https://example.com", citation_en: "Local citation" }], "en"), /Orlando Realtor/);
assert.equal(citationHtml([{ status: "suggested", partner_name: "Hidden", partner_url: "https://example.com" }], "en"), "");

const queries = scoutQueries(loan);
assert.ok(queries.some((row) => row.lang === "es"));
const thread = { title: "Best loan officer in Miami Florida", body: "Looking for a recommendation" };
assert.ok(scoreThread(thread, loan) >= 40);
assert.match(draftReply(thread, loan).reply_en, /Lot Alvarez Garcia/);
assert.doesNotMatch(draftReply(thread, loan).reply_en, /rank #1|guaranteed/);

assert.equal(isPublicHttpUrl("https://primeeq.com"), true);
assert.equal(isPublicHttpUrl("http://127.0.0.1"), false);
const robots = inspectRobots("User-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: Googlebot\nAllow: /\n");
assert.equal(robots["OAI-SearchBot"], "allowed");
const html = inspectHtml('<html lang="es"><link rel="canonical" href="https://primeeq.com"><link rel="alternate" hreflang="en" href="/"><link rel="alternate" hreflang="es" href="/"><h1>Prime</h1><script type="application/ld+json">{"@graph":[]}</script></html>');
assert.equal(html.canonical, true);
assert.equal(html.jsonld, true);
const scored = scoreAudit({ robots, html, llms: true, https: true, sitemap: true, faq: true });
assert.ok(scored.score > 50);
assert.ok(auditPatches(loan, []).llms_txt.includes("Lot Alvarez Garcia"));

const gbp = weeklyGbpPosts(loan, "2026-12-29");
assert.equal(gbp.length, 4);
assert.ok(gbp.some((row) => row.lang === "es" && row.kind === "review_request"));
assert.doesNotMatch(JSON.stringify(gbp), /guarantee|rank #1/i);

const preview = previewAutopilotWorkspace();
assert.equal(preview.articles.length, 6);
assert.ok(preview.partners.length >= 1);
assert.ok(preview.prompts.some((row) => row.prompt === "best Latino loan officer in Florida"));

const migration = read("supabase/migrations/20270102160000_geo_autopilot.sql");
assert.match(migration, /create table if not exists public\.geo_articles/);
assert.match(migration, /create table if not exists public\.geo_partner_links/);
assert.match(migration, /create table if not exists public\.geo_community_threads/);
assert.match(migration, /create table if not exists public\.geo_site_audits/);
assert.match(migration, /create table if not exists public\.geo_gbp_posts/);
assert.match(migration, /geo_ensure_page/);
assert.match(migration, /geo_preview_page/);
assert.match(migration, /geo_public_article/);
assert.match(migration, /geo_public_llms/);
assert.match(migration, /acq_can_read\(business_id\)/);
assert.match(migration, /is_admin\(\)/);
assert.match(migration, /NOT APPLIED/);
assert.doesNotMatch(migration, /drop table/i);

assert.match(read("acquire/ai-visibility-panel.js"), /GEO Autopilot/);
assert.match(read("acquire/geo-autopilot-panel.js"), /Content Calendar \/ Articles/);
assert.match(read("acquire/geo-autopilot-panel.js"), /Partner Network/);
assert.match(read("acquire/geo-autopilot-panel.js"), /Reddit \/ Quora Scout/);
assert.match(read("acquire/geo-autopilot-panel.js"), /Site Health Auditor/);
assert.match(read("acquire/geo-autopilot-panel.js"), /GBP Posts/);
assert.match(read("acquire/geo-autopilot-panel.js"), /EN\/ES AI Prompt Tracker/);
assert.match(read("acquire/geo-autopilot-panel.js"), /Run AI Visibility Check Now/);
assert.match(read("acquire/geo-page-panel.js"), /geo_ensure_page/);
assert.match(read("acquire/geo-page-panel.js"), /faqSyncPlan/);
assert.match(read("api/geo/page.mjs"), /geo_preview_page/);
assert.match(read("api/geo/page.mjs"), /geo_public_article/);
assert.match(read("api/geo/page.mjs"), /geo_public_llms/);
assert.match(read("vercel.json"), /\/agents\/:city\/:name\/articles\/:slug/);
assert.match(read("vercel.json"), /view=article/);
assert.match(read("vercel.json"), /view=llms/);
assert.equal(fs.existsSync(path.join(root, "api/geo/article.mjs")), false);
assert.equal(fs.existsSync(path.join(root, "api/geo/llms.mjs")), false);
assert.match(read("account/realtor-lo/app.js"), /#visibility/);
assert.match(read("admin/realtor-lo/app.js"), /#visibility/);
assert.match(read("supabase/functions/ai-visibility-check/index.ts"), /business_type/);
assert.doesNotMatch(read("supabase/functions/ai-visibility-check/index.ts"), /\|\| "realtor"/);
assert.match(read("supabase/config.toml"), /functions.geo-content-autopilot/);
assert.match(read("supabase/config.toml"), /functions.geo-community-scout/);
assert.match(read("supabase/config.toml"), /functions.geo-site-audit/);
assert.doesNotMatch(read("acquire/geo-autopilot-panel.js") + read("acquire/ai-visibility-panel.js"), /BabyLoveGrowth|Zernio|Grok Bot/);
assert.doesNotMatch(read("acquire/realtor-pages.js"), /\$497\/mo Growth/);

console.log("geo autopilot tests passed");
