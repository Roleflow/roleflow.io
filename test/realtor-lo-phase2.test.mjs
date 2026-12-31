import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NAV_GROUPS, canonicalTab as canonicalCoreTab } from "../acquire/client-nav.mjs";
import {
  REALTOR_NAV_GROUPS,
  billingAccess,
  canonicalTab,
  isRealtorModule,
  navGroupsForModule,
  normalizeModule
} from "../acquire/product-module.mjs";
import { COPY, validateOnboarding } from "../account/onboarding/form-model.js";
import {
  applyRealtorBilling,
  checkoutAvailable,
  checkoutSessionParams,
  month3Due,
  shareFeeCents,
  shouldSwitchMonth3
} from "../supabase/functions/_shared/realtor-plan.js";
import { interpretRealtorLoEvent } from "../supabase/functions/_shared/realtor-lo-billing.js";
import {
  PUBLISHED_PAYMENT_LINKS,
  PUBLISHED_PLAN_PRICES,
  billingPlanForPriceId,
  resolveSelfServePlan
} from "../supabase/functions/_shared/self-serve-billing.js";
import { interpretRealtorEvent } from "../supabase/functions/_shared/realtor-stripe.js";
import { interpretStripeEvent, verifyStripeSignature } from "../supabase/functions/_shared/outreacher-stripe.js";
import { hmacHex } from "../supabase/functions/_shared/outreacher-token.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

assert.equal(normalizeModule(undefined), "core");
assert.equal(normalizeModule("core"), "core");
assert.equal(isRealtorModule("realtor_lo"), true);
assert.equal(navGroupsForModule("core"), NAV_GROUPS);
assert.deepEqual(
  navGroupsForModule("realtor_lo").flatMap((group) => group.items.map((item) => item.tab)),
  ["dm", "reels", "visibility", "billing"]
);
assert.equal(REALTOR_NAV_GROUPS[0].items[0].label.en, "DM SDR Agent");
assert.equal(REALTOR_NAV_GROUPS[0].items[1].label.en, "Content Generator");
assert.equal(REALTOR_NAV_GROUPS[0].items[2].label.en, "AI GEO Visibility");
assert.equal(canonicalCoreTab("dashboard"), "dashboard");
assert.equal(canonicalCoreTab("billing"), "settings");
assert.equal(canonicalTab("dashboard"), "dashboard");
assert.equal(canonicalTab("chats", "core"), "chats");
assert.equal(canonicalTab("dashboard", "realtor_lo"), "reels");
assert.equal(canonicalTab("chats", "realtor_lo"), "dm");
assert.equal(canonicalTab("dm", "realtor_lo"), "dm");
assert.equal(canonicalTab("geo", "realtor_lo"), "visibility");
assert.equal(canonicalTab("geo-page", "realtor_lo"), "visibility");
assert.equal(canonicalTab("billing", "realtor_lo"), "billing");

const coreNames = ["Roleflow", "VAM", "Caleb Wat", "Acquisition"];
coreNames.forEach((name) => {
  assert.equal(normalizeModule("core"), "core", name + " stays on core");
  assert.equal(navGroupsForModule("core")[0].items[0].tab, "dashboard");
});

const migration = read("supabase/migrations/20261227120000_realtor_lo_module.sql");
assert.match(migration, /NOT APPLIED/);
assert.match(migration, /product_module text not null default 'core'/);
assert.match(migration, /product_module in \('core', 'realtor_lo'\)/);
assert.match(migration, /acq_workspace_billing/);
assert.match(migration, /intro_397/);
assert.match(migration, /intro_497/);
assert.match(migration, /flat_797/);
assert.match(migration, /share_10/);
assert.match(migration, /stripe_customer_id/);
assert.match(migration, /stripe_subscription_id/);
assert.match(migration, /stripe_price_id/);
assert.match(migration, /realtor_save_onboarding/);
assert.match(migration, /signup_product.*realtor_lo/);
assert.match(migration, /raise exception 'Sign-up is by invitation'/);
assert.doesNotMatch(migration, /drop table/i);
assert.doesNotMatch(migration, /update public\.acq_workspaces\s+set product_module/i);

const env = {
  STRIPE_SECRET_KEY: "sk_test",
  STRIPE_REALTOR_INTRO_397_PRICE_ID: "price_397",
  STRIPE_REALTOR_INTRO_497_PRICE_ID: "price_497",
  STRIPE_REALTOR_FLAT_797_PRICE_ID: "price_797",
  STRIPE_REALTOR_SHARE_10_PRICE_ID: "price_share"
};
assert.equal(checkoutAvailable(env), true);
assert.equal(checkoutAvailable({}), false);
const session = checkoutSessionParams({
  introPlan: "intro_497",
  month3Option: "share_10",
  userId: "11111111-1111-4111-8111-111111111111",
  email: "ada@example.com",
  origin: "https://www.roleflow.io",
  priceId: "price_497"
});
assert.equal(session.ok, true);
assert.equal(session.params.get("line_items[0][price]"), "price_497");
assert.equal(session.params.get("metadata[product_module]"), "realtor_lo");
assert.equal(session.params.get("success_url"), "https://www.roleflow.io/account/onboarding/?checkout=success");
assert.equal(session.params.get("subscription_data[trial_period_days]"), "3");
assert.equal(session.params.get("allow_promotion_codes"), "true");
assert.doesNotMatch(read("supabase/functions/realtor-checkout/index.ts"), /price_live|sk_live/);
assert.match(read("supabase/functions/realtor-checkout/index.ts"), /STRIPE_REALTOR_INTRO_397_PRICE_ID/);
assert.match(read("supabase/config.toml"), /\[functions\.realtor-billing\]\nverify_jwt = false/);
assert.match(read("supabase/config.toml"), /\[functions\.realtor-checkout\]\nverify_jwt = false/);

const checkoutEvent = {
  id: "evt_checkout",
  type: "checkout.session.completed",
  data: {
    object: {
      payment_status: "paid",
      status: "complete",
      customer: "cus_1",
      subscription: "sub_1",
      client_reference_id: "11111111-1111-4111-8111-111111111111",
      metadata: {
        product_module: "realtor_lo",
        user_id: "11111111-1111-4111-8111-111111111111",
        intro_plan: "intro_397",
        month3_option: "flat_797"
      }
    }
  }
};
const provision = interpretRealtorEvent(checkoutEvent, env);
assert.equal(provision.kind, "provision");
assert.equal(provision.introPlan, "intro_397");
assert.equal(interpretStripeEvent(checkoutEvent).kind, "ignore");
assert.equal(interpretRealtorEvent({ type: "checkout.session.completed", data: { object: { payment_status: "paid", metadata: { business_id: "biz" } } } }, env).kind, "ignore");

const started = applyRealtorBilling(null, provision, Date.parse("2026-12-01T00:00:00Z"));
assert.equal(started.row.active_plan, "intro_397");
assert.equal(started.row.billing_month, 1);
assert.equal(started.row.transition_state, "intro");

const trialInvoice = applyRealtorBilling(started.row, {
  kind: "invoice_paid",
  invoiceId: "in_trial",
  billingReason: "subscription_create",
  amountPaid: 0,
  total: 0,
  periodEnd: "2026-12-04T00:00:00.000Z"
}, Date.parse("2026-12-01T00:00:00Z"));
assert.equal(trialInvoice.row.billing_month, 1);
assert.equal(trialInvoice.row.billing_status, "trialing");
assert.equal(trialInvoice.row.last_paid_invoice_id, "in_trial");
assert.equal(trialInvoice.switchTo, "");

const firstPaid = applyRealtorBilling(trialInvoice.row, {
  kind: "invoice_paid",
  invoiceId: "in_1",
  billingReason: "subscription_cycle",
  amountPaid: 39700,
  total: 39700
}, Date.parse("2026-12-04T00:00:00Z"));
assert.equal(firstPaid.row.billing_month, 1);
assert.equal(firstPaid.row.billing_status, "active");
assert.equal(firstPaid.switchTo, "");
const replay = applyRealtorBilling(firstPaid.row, { kind: "invoice_paid", invoiceId: "in_1" }, Date.parse("2026-12-04T00:00:00Z"));
assert.equal(replay.duplicate, true);
const secondPaid = applyRealtorBilling(firstPaid.row, {
  kind: "invoice_paid",
  invoiceId: "in_2",
  billingReason: "subscription_cycle",
  amountPaid: 39700
}, Date.parse("2027-01-04T00:00:00Z"));
assert.equal(secondPaid.row.billing_month, 2);
assert.equal(secondPaid.switchTo, "");
const thirdPaid = applyRealtorBilling(secondPaid.row, {
  kind: "invoice_paid",
  invoiceId: "in_3",
  billingReason: "subscription_cycle",
  amountPaid: 39700
}, Date.parse("2027-02-04T00:00:00Z"));
assert.equal(thirdPaid.row.billing_month, 3);
assert.equal(thirdPaid.switchTo, "");
assert.equal(month3Due(thirdPaid.row), true);

const growthStarted = applyRealtorBilling(null, { ...provision, introPlan: "intro_497", month3Option: "flat_797" }, Date.parse("2026-12-01T00:00:00Z"));
const growthTrial = applyRealtorBilling(growthStarted.row, {
  kind: "invoice_paid",
  invoiceId: "in_g0",
  billingReason: "subscription_create",
  amountPaid: 0,
  total: 0
}, Date.parse("2026-12-01T00:00:00Z"));
const growthFirst = applyRealtorBilling(growthTrial.row, { kind: "invoice_paid", invoiceId: "in_g1", amountPaid: 49700 }, Date.parse("2026-12-04T00:00:00Z"));
const growthSecond = applyRealtorBilling(growthFirst.row, { kind: "invoice_paid", invoiceId: "in_g2", amountPaid: 49700 }, Date.parse("2027-01-04T00:00:00Z"));
assert.equal(growthSecond.row.billing_month, 2);
const growthThirdNoTop5 = applyRealtorBilling(growthSecond.row, { kind: "invoice_paid", invoiceId: "in_g3", amountPaid: 49700, top5: false }, Date.parse("2027-02-04T00:00:00Z"));
assert.equal(growthThirdNoTop5.row.billing_month, 3);
assert.equal(growthThirdNoTop5.switchTo, "");
const growthThirdTop5 = applyRealtorBilling(growthSecond.row, { kind: "invoice_paid", invoiceId: "in_g3b", amountPaid: 49700, top5: true }, Date.parse("2027-02-04T00:00:00Z"));
assert.equal(growthThirdTop5.row.billing_month, 3);
assert.equal(growthThirdTop5.switchTo, "flat_797");
const switched = applyRealtorBilling(growthThirdTop5.row, { kind: "month3_applied", plan: "flat_797", priceId: "price_797" }, Date.parse("2027-02-04T00:00:00Z"));
assert.equal(switched.row.active_plan, "flat_797");
assert.equal(switched.row.transition_state, "month3");

assert.equal(billingPlanForPriceId(PUBLISHED_PLAN_PRICES.starter, {}), "starter");
assert.equal(billingPlanForPriceId(PUBLISHED_PLAN_PRICES.growth, {}), "growth");
assert.equal(billingPlanForPriceId(PUBLISHED_PLAN_PRICES.intro_397, {}), "intro_397");
assert.equal(billingPlanForPriceId(PUBLISHED_PLAN_PRICES.intro_497, {}), "intro_497");
assert.equal(billingPlanForPriceId(PUBLISHED_PLAN_PRICES.flat_797, {}), "flat_797");
assert.equal(resolveSelfServePlan({ payment_link: PUBLISHED_PAYMENT_LINKS.starter, amount_total: 79700, metadata: {} }, {}).billingPlan, "starter");
assert.equal(resolveSelfServePlan({ payment_link: PUBLISHED_PAYMENT_LINKS.growth, amount_total: 99700, metadata: {} }, {}).billingPlan, "growth");
assert.equal(resolveSelfServePlan({ payment_link: PUBLISHED_PAYMENT_LINKS.flat_797, amount_total: 79700, metadata: {} }, {}).billingPlan, "flat_797");

const growth997Started = applyRealtorBilling(null, {
  kind: "provision",
  introPlan: "growth",
  month3Option: "flat_797",
  priceId: PUBLISHED_PLAN_PRICES.growth
}, Date.parse("2026-12-01T00:00:00Z"));
assert.equal(growth997Started.row.intro_plan, "intro_497");
assert.equal(growth997Started.row.stripe_price_id, PUBLISHED_PLAN_PRICES.growth);
const growth997Month3 = applyRealtorBilling({
  ...growth997Started.row,
  billing_month: 2,
  billing_status: "active",
  last_paid_invoice_id: "in_997_prev"
}, {
  kind: "invoice_paid",
  invoiceId: "in_997_m3",
  amountPaid: 99700,
  priceId: PUBLISHED_PLAN_PRICES.growth,
  top5: true
}, Date.parse("2027-02-04T00:00:00Z"));
assert.equal(growth997Month3.row.billing_month, 3);
assert.equal(growth997Month3.switchTo, "");
assert.equal(shouldSwitchMonth3({
  intro_plan: "intro_497",
  billing_month: 3,
  transition_state: "intro",
  stripe_price_id: PUBLISHED_PLAN_PRICES.growth
}, { top5: true, amountPaid: 99700 }), false);
assert.equal(shouldSwitchMonth3({
  intro_plan: "intro_497",
  billing_month: 3,
  transition_state: "intro",
  stripe_price_id: "price_497"
}, { top5: true, amountPaid: 49700 }), true);

const starter797Lo = interpretRealtorLoEvent({
  type: "checkout.session.completed",
  data: { object: { payment_status: "paid", amount_total: 79700, payment_link: PUBLISHED_PAYMENT_LINKS.starter, metadata: { plan: "starter", product_module: "realtor_lo" } } }
});
assert.equal(starter797Lo.plan.plan_tier, "starter_397");
assert.equal(starter797Lo.plan.plan_price_cents, 79700);
const legacyUpgradeLo = interpretRealtorLoEvent({
  type: "checkout.session.completed",
  data: { object: { payment_status: "paid", amount_total: 79700, metadata: { module: "realtor_lo" } } }
});
assert.equal(legacyUpgradeLo.plan.plan_tier, "upgrade_797");

const upgraded = applyRealtorBilling(started.row, interpretRealtorEvent({
  type: "customer.subscription.updated",
  data: { object: { id: "sub_1", customer: "cus_1", status: "active", cancel_at_period_end: false, items: { data: [{ price: { id: "price_497" } }] }, metadata: { product_module: "realtor_lo" } } }
}, env), Date.parse("2026-12-02T00:00:00Z"));
assert.equal(upgraded.row.active_plan, "intro_497");

const failed = applyRealtorBilling(started.row, { kind: "payment_failed" }, Date.parse("2026-12-10T00:00:00Z"), { graceDays: 7 });
assert.equal(failed.row.billing_status, "past_due");
assert.equal(billingAccess(failed.row, Date.parse("2026-12-12T00:00:00Z")).allowed, true);
assert.equal(billingAccess(failed.row, Date.parse("2026-12-12T00:00:00Z")).banner, "past_due");
assert.equal(billingAccess(failed.row, Date.parse("2026-12-20T00:00:00Z")).allowed, false);

const scheduled = applyRealtorBilling(started.row, { kind: "plan_changed", status: "active", cancelAtPeriodEnd: true, periodEnd: "2027-01-01T00:00:00Z" }, Date.parse("2026-12-15T00:00:00Z"));
assert.equal(scheduled.row.cancel_at_period_end, true);
assert.equal(billingAccess(scheduled.row, Date.parse("2026-12-16T00:00:00Z")).banner, "cancel_scheduled");
const canceled = applyRealtorBilling(scheduled.row, { kind: "canceled" }, Date.parse("2027-01-01T00:00:00Z"));
assert.equal(canceled.row.billing_status, "canceled");
assert.equal(billingAccess(canceled.row, Date.parse("2027-01-02T00:00:00Z")).allowed, false);

assert.equal(shareFeeCents(10000), 1000);
assert.equal(interpretRealtorEvent({ type: "invoice.payment_failed", data: { object: { customer: "cus_1", subscription: "sub_1" } } }, env).kind, "payment_failed");
const cloverInvoice = interpretRealtorEvent({
  type: "invoice.paid",
  data: {
    object: {
      id: "in_clover",
      customer: "cus_1",
      billing_reason: "subscription_create",
      amount_paid: 0,
      total: 0,
      parent: { subscription_details: { subscription: "sub_clover" } }
    }
  }
}, env);
assert.equal(cloverInvoice.kind, "invoice_paid");
assert.equal(cloverInvoice.subscriptionId, "sub_clover");
assert.equal(cloverInvoice.billingReason, "subscription_create");
assert.equal(cloverInvoice.amountPaid, 0);
assert.equal(cloverInvoice.total, 0);
assert.equal(interpretRealtorEvent({ type: "customer.subscription.deleted", data: { object: { id: "sub_1", customer: "cus_1" } } }, env).kind, "canceled");
assert.equal(interpretRealtorEvent({
  type: "customer.subscription.updated",
  data: { object: { id: "sub_1", customer: "cus_1", status: "active", cancel_at_period_end: true, items: { data: [{ price: { id: "price_397" } }] } } }
}, env).cancelAtPeriodEnd, true);

const payload = JSON.stringify(checkoutEvent);
const secret = "whsec_test";
const now = Date.parse("2026-12-27T00:00:00Z");
const stamp = String(Math.floor(now / 1000));
const header = "t=" + stamp + ",v1=" + await hmacHex(secret, stamp + "." + payload);
assert.equal((await verifyStripeSignature(payload, header, secret, now)).ok, true);
assert.equal((await verifyStripeSignature(payload, header, secret, now + 10 * 60 * 1000)).reason, "tolerance");
assert.match(read("supabase/functions/_shared/realtor-billing-handler.js"), /realtor_note_stripe_event/);
assert.match(read("supabase/functions/realtor-billing/index.ts"), /handleRealtorBilling/);
assert.match(read("supabase/functions/_shared/realtor-billing-handler.js"), /verifyStripeSignature/);

assert.equal(validateOnboarding({}).ok, false);
const valid = validateOnboarding({
  language: "es",
  role: "loan_officer",
  full_name: "Ada Ruiz",
  company: "Ruiz Lending",
  market: "Miami",
  website: "https://example.com",
  instagram: "@ada.ruiz",
  booking_link: "https://calendly.com/ada/intro"
});
assert.equal(valid.ok, true);
assert.equal(valid.answers.language, "es");
assert.equal(valid.answers.instagram, "ada.ruiz");
assert.equal(validateOnboarding({ ...valid.answers, website: "example.com" }).ok, true);
assert.equal(validateOnboarding({ ...valid.answers, website: "example.com" }).answers.website, "https://example.com");
assert.equal(validateOnboarding({ ...valid.answers, website: "" }).ok, false);
assert.equal(validateOnboarding({ ...valid.answers, instagram: "" }).ok, false);
assert.equal(COPY.es.save, "Guardar y abrir mi espacio");
assert.match(read("account/onboarding/index.html"), /\/account\/onboarding\/app.js/);
assert.match(read("account/onboarding/app.js"), /realtor_save_onboarding/);
assert.match(read("signup/realtor/app.js"), /signup_product: "realtor_lo"/);
assert.match(read("acquire/app.js"), /product_module/);
assert.match(read("acquire/home.js"), /navGroupsForModule/);
assert.match(read("acquire/client-nav.mjs"), /tab: "dashboard"/);
assert.doesNotMatch(read("acquire/client-nav.mjs"), /realtor_lo/);

console.log("realtor lo phase 2 tests passed");
