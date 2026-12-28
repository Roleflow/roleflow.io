import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  BUSINESS_TYPES,
  COPY,
  TEMPLATES,
  assertClientSafe,
  businessTypeLabel,
  companyLabel,
  dunningFromFailure,
  missingFields,
  nmlsRequired,
  onboardingComplete,
  otherBusinessRequired,
  previewClients,
  previewRecord,
  renderTemplate,
  slaStatus,
  upgradeReady,
  validateIntake
} from "../acquire/realtor-lo-success.mjs";
import { billingPatch, interpretRealtorLoEvent } from "../supabase/functions/_shared/realtor-lo-billing.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const realtor = {
  full_name: "Ana Ruiz",
  role: "realtor",
  brokerage_or_lender: "Ruiz Realty",
  target_county: "Harris",
  target_city: "Houston",
  booking_link: "https://calendar.example/ana",
  preferred_language: "es"
};
assert.equal(validateIntake(realtor, { igStatus: "connected" }).ok, true);
assert.equal(validateIntake({ ...realtor, booking_link: "http://calendar.example/ana" }).ok, false);
assert.equal(validateIntake({ ...realtor, role: "loan_officer" }).errors.nmls_number, "nmls_number");
assert.equal(validateIntake({ ...realtor, role: "loan_officer", nmls_number: "123456" }, { igStatus: "connected" }).ok, true);
assert.equal(nmlsRequired("loan_officer"), true);
assert.equal(nmlsRequired("hvac"), false);
assert.equal(nmlsRequired("realtor"), false);
assert.equal(validateIntake({ ...realtor, role: "hvac", brokerage_or_lender: "Chen Climate" }, { igStatus: "connected" }).ok, true);
assert.equal(validateIntake({ ...realtor, role: "hvac", nmls_number: "" }, { igStatus: "connected" }).ok, true);
assert.equal(validateIntake({ ...realtor, role: "other" }).errors.business_type_other, "business_type_other");
assert.equal(validateIntake({ ...realtor, role: "other", business_type_other: "Pool construction" }, { igStatus: "connected" }).ok, true);
assert.equal(otherBusinessRequired("other"), true);
assert.equal(otherBusinessRequired("roofing"), false);
BUSINESS_TYPES.forEach((slug) => {
  assert.equal(typeof COPY.en[slug], "string", slug + " en");
  assert.equal(typeof COPY.es[slug], "string", slug + " es");
  assert.equal(validateIntake({ ...realtor, role: slug, nmls_number: slug === "loan_officer" ? "123456" : "", business_type_other: slug === "other" ? "Pool construction" : "" }, { igStatus: "connected" }).ok, true, slug);
});
assert.equal(companyLabel("realtor", "en"), "Brokerage");
assert.equal(companyLabel("realtor", "es"), "Brokerage / Corredora");
assert.equal(companyLabel("loan_officer", "en"), "Lender / Brokerage");
assert.equal(companyLabel("loan_officer", "es"), "Prestamista / Brokerage");
assert.equal(companyLabel("hvac", "en"), "Business / Company Name");
assert.equal(companyLabel("med_spa", "es"), "Nombre de tu negocio / empresa");
assert.equal(businessTypeLabel({ role: "hvac" }, "es"), "HVAC / Climatización");
assert.equal(businessTypeLabel({ role: "other", business_type_other: "Pool construction" }, "en"), "Pool construction");
assert.equal(COPY.en.realtor, "Realtor / Real Estate Agent");
assert.equal(COPY.es.loan_officer, "Oficial de Préstamos / LO");
assert.equal(onboardingComplete(realtor, "disconnected"), false);
assert.deepEqual(missingFields(realtor, "disconnected").includes("instagram"), true);

const started = previewRecord();
const t0 = slaStatus(started, Date.parse("2026-12-27T13:00:00Z"));
assert.equal(t0.checkpoint, "t0");
assert.equal(t0.due.includes("t6"), false);
const t6 = slaStatus({ ...started, t0_sent_at: "2026-12-27T12:05:00Z" }, Date.parse("2026-12-27T19:00:00Z"));
assert.equal(t6.checkpoint, "t6");
assert.equal(t6.due.includes("t6"), true);
const t24 = slaStatus(started, Date.parse("2026-12-28T13:00:00Z"));
assert.equal(t24.checkpoint, "t24");
assert.equal(t24.overdue, true);
assert.equal(slaStatus({ ...started, onboarding_completed_at: "2026-12-27T18:00:00Z" }, Date.parse("2026-12-28T18:00:00Z")).complete, true);

assert.equal(dunningFromFailure("2026-12-20T00:00:00Z", Date.parse("2026-12-20T02:00:00Z")), "day0");
assert.equal(dunningFromFailure("2026-12-20T00:00:00Z", Date.parse("2026-12-23T01:00:00Z")), "day3");
assert.equal(dunningFromFailure("2026-12-20T00:00:00Z", Date.parse("2026-12-25T01:00:00Z")), "paused");

const month3 = { ...started, checkout_at: "2026-09-01T00:00:00Z", geo_ai_rank: 4 };
assert.equal(upgradeReady(month3, { geo_page_leads: 1 }, Date.parse("2026-12-15T00:00:00Z")).eligible, true);
assert.equal(upgradeReady({ ...month3, geo_ai_rank: 9 }, { geo_page_leads: 5 }, Date.parse("2026-12-15T00:00:00Z")).basis, "geo_leads_5");
assert.equal(upgradeReady({ ...month3, geo_ai_rank: 9 }, { geo_page_leads: 2 }, Date.parse("2026-12-15T00:00:00Z")).eligible, false);
assert.equal(upgradeReady(month3, { geo_page_leads: 8 }, Date.parse("2026-10-15T00:00:00Z")).eligible, false);

const welcome = renderTemplate("t0_email", "en", realtor, {});
assert.match(welcome, /Welcome to Roleflow, Ana/);
assert.match(welcome, /account\/realtor-lo/);
assert.match(welcome, /Realtor \/ Real Estate Agent/);
assert.match(welcome, /Brokerage/);
assert.doesNotMatch(welcome, /whether you're a Realtor or Loan Officer/);
assert.doesNotMatch(welcome, /CSV|past clients|clientes anteriores/i);
const hvacWelcome = renderTemplate("t0_email", "en", { ...realtor, role: "hvac", brokerage_or_lender: "Chen Climate" }, {});
assert.match(hvacWelcome, /HVAC/);
assert.match(hvacWelcome, /Business \/ Company Name/);
assert.doesNotMatch(hvacWelcome, /brokerage or lender/i);
const hvacWelcomeEs = renderTemplate("t0_email", "es", { ...realtor, role: "hvac", brokerage_or_lender: "Chen Climate" }, {});
assert.match(hvacWelcomeEs, /HVAC \/ Climatización/);
assert.match(hvacWelcomeEs, /Nombre de tu negocio \/ empresa/);
assert.doesNotMatch(renderTemplate("t0_email", "es", realtor, {}), /CSV|past clients|clientes anteriores/i);
assert.equal(previewClients().some((row) => row.role === "hvac"), true);
assert.equal(previewClients().some((row) => row.role === "loan_officer"), true);
assert.equal(assertClientSafe(welcome), true);
assert.equal(assertClientSafe(renderTemplate("upgrade", "es", realtor, { upgrade_price: "$797", geo_leads: 5, ai_rank: 4 })), true);
Object.values(COPY).forEach((pack) => {
  Object.values(pack).forEach((text) => assert.equal(assertClientSafe(text), true, text));
});
assert.equal(JSON.stringify(TEMPLATES).includes("Zernio"), false);
assert.equal(/guarantee/i.test(JSON.stringify(COPY)), false);

const checkout = interpretRealtorLoEvent({
  type: "checkout.session.completed",
  created: 1798440000,
  data: { object: { payment_status: "paid", amount_total: 39700, metadata: { module: "realtor_lo", business_id: "biz" }, customer: "cus_1", subscription: "sub_1" } }
});
assert.equal(checkout.kind, "checkout");
assert.equal(checkout.plan.plan_tier, "starter_397");
assert.equal(billingPatch(checkout, "2026-12-28T00:00:00Z").payment_status, "active");
assert.equal(interpretRealtorLoEvent({ type: "checkout.session.completed", data: { object: { payment_status: "paid", amount_total: 24900, metadata: {} } } }).kind, "ignore");
assert.equal(interpretRealtorLoEvent({ type: "invoice.payment_failed", data: { object: { customer: "cus_1", subscription: "sub_1" } } }).kind, "payment_failed");
assert.equal(billingPatch({ kind: "payment_failed", failedAt: "2026-12-28T00:00:00Z" }).dunning_state, "day0");
assert.equal(billingPatch({ kind: "canceled", reason: "cancellation_requested" }, "2026-12-28T00:00:00Z").payment_status, "canceled");

const sql = read("supabase/migrations/20261228160000_realtor_lo_success.sql");
assert.match(sql, /create table if not exists public\.realtor_lo_success/);
assert.match(sql, /nmls_number/);
assert.match(sql, /t0_sent_at/);
assert.match(sql, /t6_nudge_at/);
assert.match(sql, /t18_nudge_at/);
assert.match(sql, /t24_escalated_at/);
assert.match(sql, /pillar_trial_reels_status/);
assert.match(sql, /pillar_dm_setter_status/);
assert.match(sql, /pillar_geo_page_status/);
assert.match(sql, /pillar_crm_status/);
assert.match(sql, /geo_ai_rank/);
assert.match(sql, /starter_397/);
assert.match(sql, /upgrade_797/);
assert.match(sql, /upgrade_897/);
assert.match(sql, /acq_can_read\(business_id\)/);
assert.match(sql, /NOT APPLIED/);
assert.match(sql, /role in \('', 'realtor', 'loan_officer'\)/);
assert.doesNotMatch(sql, /drop table/i);
assert.doesNotMatch(sql, /past_client|realtor_lo_past_clients|realtor-lo-imports/);
assert.doesNotMatch(sql, /business_type_other/);
assert.doesNotMatch(sql, /'hvac'/);

const highTicketSql = read("supabase/migrations/20261228180000_realtor_lo_high_ticket_business_types.sql");
assert.match(highTicketSql, /add column if not exists business_type_other/);
assert.match(highTicketSql, /drop constraint if exists realtor_lo_success_role_check/);
assert.match(highTicketSql, /'hvac'/);
assert.match(highTicketSql, /'roofing'/);
assert.match(highTicketSql, /'solar'/);
assert.match(highTicketSql, /'remodeling'/);
assert.match(highTicketSql, /'plumbing_electrical'/);
assert.match(highTicketSql, /'med_spa'/);
assert.match(highTicketSql, /'dental'/);
assert.match(highTicketSql, /'legal'/);
assert.match(highTicketSql, /'insurance'/);
assert.match(highTicketSql, /'coaching_consulting'/);
assert.match(highTicketSql, /'agency'/);
assert.match(highTicketSql, /'other'/);
assert.match(highTicketSql, /'realtor'/);
assert.match(highTicketSql, /'loan_officer'/);
assert.match(highTicketSql, /realtor_lo_complete_onboarding/);
assert.doesNotMatch(highTicketSql, /drop table/i);
assert.doesNotMatch(highTicketSql, /drop policy/i);
assert.doesNotMatch(highTicketSql, /disable row level security/i);

assert.match(read("account/realtor-lo/realtor-lo.css"), /label\[hidden\]/);
assert.match(read("account/realtor-lo/realtor-lo.css"), /realtor-type-grid/);
assert.match(read("account/realtor-lo/realtor-lo.css"), /white-space:pre-wrap/);
const clientPage = read("account/realtor-lo/app.js") + read("account/realtor-lo/index.html");
assert.match(clientPage, /Connect Instagram|igConnect/);
assert.match(clientPage, /realtor_lo_complete_onboarding/);
assert.match(clientPage, /Week-1|pillars/);
assert.match(clientPage, /BUSINESS_TYPES/);
assert.match(clientPage, /business_type_other/);
assert.match(clientPage, /nmlsRequired/);
assert.match(clientPage, /companyLabel/);
assert.doesNotMatch(clientPage, /zernio|grok bot|tailortalk/i);
assert.doesNotMatch(clientPage, /csv|past.client|past_client|realtor-lo-imports/i);
const adminPage = read("admin/realtor-lo/app.js") + read("admin/realtor-lo/index.html");
assert.match(adminPage, /Filter by business type/);
assert.match(adminPage, /Save business type/);
assert.match(adminPage, /businessTypeLabel/);
assert.match(adminPage, /previewClients/);
assert.match(adminPage, /realtor-client/);
assert.match(read("account/realtor-lo/app.js"), /setLanguage/);
assert.match(read("account/realtor-lo/realtor-lo.css"), /realtor-client/);
assert.doesNotMatch(adminPage, /zernio|grok bot|tailortalk/i);
assert.doesNotMatch(adminPage, /csv|past.client|past_client/i);
assert.doesNotMatch(JSON.stringify(COPY), /csv|past.client|clientes anteriores/i);
assert.doesNotMatch(JSON.stringify(TEMPLATES), /csv|past clients|clientes anteriores/i);
assert.match(read("account/index.html"), /\/account\/realtor-lo\//);
assert.match(read("admin/index.html"), /\/admin\/realtor-lo\//);
assert.match(read("supabase/config.toml"), /\[functions\.realtor-lo-billing\]\nverify_jwt = false/);
assert.match(read("supabase/functions/realtor-lo-billing/index.ts"), /realtor_lo_note_stripe_event/);
assert.doesNotMatch(read("vercel.json"), /realtor-lo/);

console.log("realtor_lo success tests passed");
