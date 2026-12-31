import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { checkoutReturnState, ONBOARDING_PATH, ACCOUNT_PATH } from "../assets/checkout-return.js";
import { hmacHex } from "../supabase/functions/_shared/outreacher-token.js";
import { handleRealtorBilling } from "../supabase/functions/_shared/realtor-billing-handler.js";
import { interpretStripeEvent } from "../supabase/functions/_shared/outreacher-stripe.js";
import { checkoutSessionParams } from "../supabase/functions/_shared/plan-pricing.js";
import {
  PUBLISHED_PAYMENT_LINKS,
  PUBLISHED_PLAN_PRICES,
  resolveSelfServePlan
} from "../supabase/functions/_shared/self-serve-billing.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const NOW = Date.parse("2026-12-28T15:00:00Z");
const SECRET = "whsec_test";

function createHarness(seed = {}) {
  const calls = [];
  const events = new Set();
  const profiles = (seed.profiles || []).map((row) => ({ ...row }));
  const billing = (seed.billing || []).map((row) => ({ ...row }));
  const scores = (seed.scores || []).map((row) => ({ ...row }));
  const workspaces = [
    { id: "core-roleflow", name: "Roleflow", product_module: "core" },
    { id: "core-vam", name: "Value Add Marketing", product_module: "core" },
    { id: "core-caleb", name: "Caleb Wat", product_module: "core" },
    { id: "core-acq", name: "Acquisition", product_module: "core" }
  ];
  const state = { mailError: seed.mailError || "", linePrice: seed.linePrice || PUBLISHED_PLAN_PRICES.intro_497 };

  function rowsFor(table) {
    if (table === "profiles") return profiles;
    if (table === "acq_workspace_billing") return billing;
    if (table === "acq_workspaces") return workspaces;
    if (table === "ai_visibility_weekly_scores") return scores;
    return [];
  }

  function from(table) {
    const filters = [];
    const api = {
      select() { return api; },
      eq(column, value) { filters.push([column, value]); return api; },
      ilike(column, value) { filters.push([column, value]); return api; },
      gte() { return api; },
      lte() { return api; },
      is() { return api; },
      limit() { return api; },
      maybeSingle: async () => {
        calls.push({ op: "select", table, filters: filters.slice() });
        const row = rowsFor(table).find((item) => filters.every(([column, value]) => (
          String(item[column] || "").toLowerCase() === String(value || "").toLowerCase()
        )));
        return { data: row ? { ...row } : null, error: null };
      },
      update(payload) {
        return {
          eq: async (column, value) => {
            calls.push({ op: "update", table, payload, column, value });
            const row = rowsFor(table).find((item) => item[column] === value);
            if (row) Object.assign(row, payload);
            return { error: null };
          },
          in: async () => ({ error: null })
        };
      },
      then(resolve, reject) {
        const data = rowsFor(table).filter((item) => filters.every(([column, value]) => (
          String(item[column] || "").toLowerCase() === String(value || "").toLowerCase()
        )));
        return Promise.resolve({ data, error: null }).then(resolve, reject);
      }
    };
    return api;
  }

  const admin = {
    from,
    rpc: async (name, args) => {
      calls.push({ op: "rpc", name, args });
      if (name === "realtor_note_stripe_event") {
        if (events.has(args.p_event_id)) return { data: false, error: null };
        events.add(args.p_event_id);
        return { data: true, error: null };
      }
      if (name === "realtor_release_stripe_event") {
        events.delete(args.p_event_id);
        return { data: true, error: null };
      }
      if (name === "realtor_provision_workspace") {
        assert.equal(args.p_intro_plan === "intro_397" || args.p_intro_plan === "intro_497", true);
        assert.equal(args.p_month3_option === "flat_797" || args.p_month3_option === "share_10", true);
        let row = billing.find((item) => item.owner_id === args.p_user);
        if (!row) {
          row = {
            business_id: "ws-" + args.p_user,
            owner_id: args.p_user,
            product_module: "realtor_lo",
            intro_plan: args.p_intro_plan,
            month3_option: args.p_month3_option,
            active_plan: args.p_intro_plan,
            billing_month: 1,
            transition_state: "intro",
            stripe_customer_id: args.p_customer_id,
            stripe_subscription_id: args.p_subscription_id,
            stripe_price_id: args.p_price_id,
            billing_status: args.p_status || "active"
          };
          billing.push(row);
        } else {
          Object.assign(row, {
            stripe_customer_id: args.p_customer_id || row.stripe_customer_id,
            stripe_subscription_id: args.p_subscription_id || row.stripe_subscription_id,
            stripe_price_id: args.p_price_id || row.stripe_price_id,
            billing_status: args.p_status || row.billing_status
          });
        }
        return { data: row.business_id, error: null };
      }
      return { data: null, error: { message: "unexpected rpc " + name } };
    },
    auth: {
      admin: {
        createUser: async (body) => {
          calls.push({ op: "createUser", body });
          if (profiles.some((row) => row.email === body.email)) {
            return { data: { user: null }, error: { message: "A user with this email address has already been registered" } };
          }
          const user = { id: "user-" + (profiles.length + 1), email: body.email };
          profiles.push({
            id: user.id,
            email: body.email,
            full_name: (body.user_metadata && body.user_metadata.full_name) || ""
          });
          return { data: { user }, error: null };
        }
      },
      signInWithOtp: async (body) => {
        calls.push({ op: "magiclink", body });
        if (state.mailError) return { error: { message: state.mailError } };
        return { error: null };
      }
    }
  };

  return {
    admin,
    calls,
    events,
    profiles,
    billing,
    workspaces,
    state,
    fetchImpl: async (url, options) => {
      calls.push({ op: "fetch", url: String(url), method: options && options.method, body: options && options.body });
      if (String(url).includes("/line_items")) {
        return { ok: true, json: async () => ({ data: [{ price: { id: state.linePrice } }] }) };
      }
      if (String(url).includes("/subscriptions/") && (!options || options.method !== "POST")) {
        return {
          ok: true,
          json: async () => ({
            id: "sub",
            status: state.subscriptionStatus || "active",
            trial_end: state.trialEnd || null,
            current_period_end: state.periodEnd || null,
            items: { data: [{ id: "si_1" }] }
          })
        };
      }
      return { ok: true, json: async () => ({ id: "sub_ok" }) };
    }
  };
}

async function post(event, harness, env = {}, signature) {
  const raw = JSON.stringify(event);
  const stamp = String(Math.floor(NOW / 1000));
  const secret = Object.prototype.hasOwnProperty.call(env, "STRIPE_WEBHOOK_SECRET") ? env.STRIPE_WEBHOOK_SECRET : SECRET;
  const header = signature === undefined
    ? "t=" + stamp + ",v1=" + await hmacHex(secret || SECRET, stamp + "." + raw)
    : signature;
  let built = 0;
  const response = await handleRealtorBilling(new Request("https://www.roleflow.io/functions/v1/realtor-billing", {
    method: "POST",
    headers: { "stripe-signature": header, "content-type": "application/json" },
    body: raw
  }), {
    getEnv: (name) => {
      if (Object.prototype.hasOwnProperty.call(env, name)) return env[name];
      if (name === "STRIPE_WEBHOOK_SECRET") return SECRET;
      return "";
    },
    createAdmin: () => {
      built += 1;
      if (harness.failAdmin) throw new Error("admin client was created");
      return harness.admin;
    },
    fetch: harness.fetchImpl,
    now: () => NOW
  });
  const body = await response.json();
  harness.built = (harness.built || 0) + built;
  return { status: response.status, body };
}

function paymentLinkEvent(id, link, email, name) {
  return {
    id,
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_" + id,
        object: "checkout.session",
        mode: "subscription",
        payment_status: "paid",
        status: "complete",
        payment_link: link,
        customer: "cus_" + id,
        subscription: "sub_" + id,
        customer_email: email,
        customer_details: { email, name },
        amount_total: link === PUBLISHED_PAYMENT_LINKS.intro_397 ? 39700
          : link === PUBLISHED_PAYMENT_LINKS.flat_797 || link === PUBLISHED_PAYMENT_LINKS.starter ? 79700
          : link === PUBLISHED_PAYMENT_LINKS.growth ? 99700
          : 49700,
        metadata: {}
      }
    }
  };
}

const growth = paymentLinkEvent("evt_growth", PUBLISHED_PAYMENT_LINKS.intro_497, "Buyer@Example.com", "Ada Buyer");
const harness = createHarness();
harness.failAdmin = false;
const first = await post(growth, harness, { STRIPE_SECRET_KEY: "sk_test" });
assert.equal(first.status, 200);
assert.equal(first.body.ok, true);
assert.equal(first.body.kind, "provision");
assert.equal(first.body.self_serve, true);

const created = harness.calls.find((call) => call.op === "createUser");
assert.equal(created.body.email, "buyer@example.com");
assert.equal(created.body.email_confirm, true);
assert.equal(created.body.user_metadata.signup_product, "realtor_lo");
assert.equal(created.body.user_metadata.full_name, "Ada Buyer");
assert.equal(created.body.app_metadata.signup_allowed, "true");
assert.equal(created.body.app_metadata.provisioned_by, "stripe_checkout");

const provision = harness.calls.find((call) => call.op === "rpc" && call.name === "realtor_provision_workspace");
assert.equal(provision.args.p_user, "user-1");
assert.equal(provision.args.p_name, "Ada Buyer");
assert.equal(provision.args.p_intro_plan, "intro_497");
assert.equal(provision.args.p_month3_option, "flat_797");
assert.equal(provision.args.p_customer_id, "cus_evt_growth");
assert.equal(provision.args.p_subscription_id, "sub_evt_growth");
assert.equal(provision.args.p_status, "active");
assert.equal(harness.billing[0].product_module, "realtor_lo");

const mailed = harness.calls.find((call) => call.op === "magiclink");
assert.equal(mailed.body.email, "buyer@example.com");
assert.equal(mailed.body.options.shouldCreateUser, false);
assert.equal(mailed.body.options.emailRedirectTo, "https://www.roleflow.io/account/onboarding/");
assert.equal(harness.calls.filter((call) => call.op === "update" && call.table === "acq_workspaces").length, 0);
assert.equal(JSON.stringify(harness.calls).includes("Roleflow"), false);
assert.equal(JSON.stringify(harness.calls).includes("Caleb Wat"), false);
assert.equal(JSON.stringify(harness.calls).includes("Value Add Marketing"), false);

const duplicate = await post(growth, harness, { STRIPE_SECRET_KEY: "sk_test" });
assert.equal(duplicate.status, 200);
assert.equal(duplicate.body.duplicate, true);
assert.equal(harness.calls.filter((call) => call.op === "createUser").length, 1);
assert.equal(harness.calls.filter((call) => call.op === "magiclink").length, 1);
assert.equal(harness.billing.length, 1);

const rejected = createHarness();
rejected.failAdmin = true;
const badSignature = await post(growth, rejected, {}, "t=" + Math.floor(NOW / 1000) + ",v1=deadbeef");
assert.equal(badSignature.status, 400);
assert.match(badSignature.body.error, /signature/i);
const missingSignature = await post(growth, rejected, {}, "");
assert.equal(missingSignature.status, 400);
const raw = JSON.stringify({ id: "evt_plain", type: "checkout.session.completed" });
const unsigned = await handleRealtorBilling(new Request("https://www.roleflow.io/functions/v1/realtor-billing", {
  method: "POST",
  body: raw
}), {
  getEnv: (name) => name === "STRIPE_WEBHOOK_SECRET" ? SECRET : "",
  createAdmin: () => { throw new Error("admin client was created"); },
  fetch: async () => { throw new Error("stripe was called"); },
  now: () => NOW
});
assert.equal(unsigned.status, 400);

const retry = createHarness({ mailError: "mailbox unavailable" });
const failedMail = await post(growth, retry, { STRIPE_SECRET_KEY: "sk_test" });
assert.equal(failedMail.status, 500);
assert.equal(retry.events.has("evt_growth"), false);
retry.state.mailError = "";
const retried = await post(growth, retry, { STRIPE_SECRET_KEY: "sk_test" });
assert.equal(retried.status, 200);
assert.equal(retried.body.kind, "provision");
assert.equal(retry.calls.filter((call) => call.op === "magiclink").length, 2);

const starter = createHarness();
const starterResult = await post(
  paymentLinkEvent("evt_starter", PUBLISHED_PAYMENT_LINKS.intro_397, "starter@example.com", "Starter Buyer"),
  starter
);
assert.equal(starterResult.body.kind, "provision");
assert.equal(starter.calls.find((call) => call.name === "realtor_provision_workspace").args.p_intro_plan, "intro_397");

const starter797 = createHarness();
const starter797Result = await post(
  paymentLinkEvent("evt_starter_797", PUBLISHED_PAYMENT_LINKS.starter, "starter797@example.com", "Starter 797"),
  starter797,
  { STRIPE_SECRET_KEY: "sk_test" }
);
assert.equal(starter797Result.status, 200);
assert.equal(starter797Result.body.kind, "provision");
const starter797Rpc = starter797.calls.find((call) => call.name === "realtor_provision_workspace");
assert.equal(starter797Rpc.args.p_intro_plan, "intro_397");
assert.equal(starter797Rpc.args.p_price_id, PUBLISHED_PLAN_PRICES.starter);
assert.equal(starter797.calls.some((call) => call.op === "update" && call.table === "acq_workspace_billing" && call.payload.active_plan === "flat_797"), false);
assert.equal(resolveSelfServePlan(paymentLinkEvent("evt_check_starter", PUBLISHED_PAYMENT_LINKS.starter, "a@b.c", "A").data.object, {}).billingPlan, "starter");

const growth997 = createHarness();
const growth997Result = await post(
  paymentLinkEvent("evt_growth_997", PUBLISHED_PAYMENT_LINKS.growth, "growth997@example.com", "Growth 997"),
  growth997,
  { STRIPE_SECRET_KEY: "sk_test" }
);
assert.equal(growth997Result.status, 200);
assert.equal(growth997Result.body.kind, "provision");
const growth997Rpc = growth997.calls.find((call) => call.name === "realtor_provision_workspace");
assert.equal(growth997Rpc.args.p_intro_plan, "intro_497");
assert.equal(growth997Rpc.args.p_price_id, PUBLISHED_PLAN_PRICES.growth);
assert.equal(resolveSelfServePlan(paymentLinkEvent("evt_check_growth", PUBLISHED_PAYMENT_LINKS.growth, "a@b.c", "A").data.object, {}).billingPlan, "growth");

const upgrade = createHarness();
const upgradeResult = await post(
  paymentLinkEvent("evt_797", PUBLISHED_PAYMENT_LINKS.flat_797, "upgrade@example.com", "Month Three"),
  upgrade,
  { STRIPE_SECRET_KEY: "sk_test" }
);
assert.equal(upgradeResult.status, 200);
const upgradeRpc = upgrade.calls.find((call) => call.name === "realtor_provision_workspace");
assert.equal(upgradeRpc.args.p_intro_plan, "intro_497");
assert.equal(upgradeRpc.args.p_month3_option, "flat_797");
const month3Patch = upgrade.calls.find((call) => call.op === "update" && call.table === "acq_workspace_billing");
assert.equal(month3Patch.payload.active_plan, "flat_797");
assert.equal(month3Patch.payload.transition_state, "month3");
assert.equal(month3Patch.payload.billing_month, 3);

const existing = createHarness({
  profiles: [{ id: "user-existing", email: "member@example.com", full_name: "Existing Member" }]
});
const existingResult = await post(
  paymentLinkEvent("evt_existing", PUBLISHED_PAYMENT_LINKS.intro_497, "member@example.com", "Existing Member"),
  existing
);
assert.equal(existingResult.body.kind, "provision");
assert.equal(existing.calls.some((call) => call.op === "createUser"), false);
assert.equal(existing.calls.find((call) => call.name === "realtor_provision_workspace").args.p_user, "user-existing");
assert.equal(existing.calls.some((call) => call.op === "magiclink"), true);

const signedIn = createHarness({
  profiles: [{ id: "user-signed-in", email: "signed@example.com", full_name: "Signed In" }]
});
const signedInEvent = {
  id: "evt_signed_in",
  type: "checkout.session.completed",
  data: {
    object: {
      id: "cs_signed",
      payment_status: "paid",
      status: "complete",
      customer: "cus_signed",
      subscription: "sub_signed",
      client_reference_id: "user-signed-in",
      customer_details: { email: "signed@example.com", name: "Signed In" },
      metadata: {
        product_module: "realtor_lo",
        user_id: "user-signed-in",
        intro_plan: "intro_397",
        month3_option: "share_10"
      }
    }
  }
};
const signedInResult = await post(signedInEvent, signedIn);
assert.equal(signedInResult.body.self_serve, false);
assert.equal(signedIn.calls.some((call) => call.op === "createUser"), false);
assert.equal(signedIn.calls.some((call) => call.op === "magiclink"), false);
const signedRpc = signedIn.calls.find((call) => call.name === "realtor_provision_workspace");
assert.equal(signedRpc.args.p_user, "user-signed-in");
assert.equal(signedRpc.args.p_intro_plan, "intro_397");
assert.equal(signedRpc.args.p_month3_option, "share_10");
assert.equal(signedRpc.args.p_name, "Signed In");

const lines = createHarness();
lines.state.linePrice = "price_from_lines";
const linesResult = await post({
  id: "evt_lines",
  type: "checkout.session.completed",
  data: {
    object: {
      id: "cs_lines",
      payment_status: "paid",
      status: "complete",
      customer: "cus_lines",
      subscription: "sub_lines",
      customer_details: { email: "lines@example.com", name: "Line Buyer" },
      metadata: {}
    }
  }
}, lines, { STRIPE_SECRET_KEY: "sk_test", STRIPE_PLAN_497_PRICE_ID: "price_from_lines" });
assert.equal(lines.calls.some((call) => call.op === "fetch" && call.url.includes("/line_items")), true);
assert.equal(linesResult.body.kind, "provision");
assert.equal(lines.calls.find((call) => call.name === "realtor_provision_workspace").args.p_intro_plan, "intro_497");
assert.equal(lines.calls.find((call) => call.name === "realtor_provision_workspace").args.p_price_id, "price_from_lines");

const meta = createHarness();
const metaResult = await post({
  id: "evt_meta",
  type: "checkout.session.completed",
  data: {
    object: {
      id: "cs_meta",
      payment_status: "paid",
      status: "complete",
      customer: "cus_meta",
      subscription: "sub_meta",
      customer_details: { email: "meta@example.com", name: "Meta Buyer" },
      metadata: { plan: "starter", source: "plan_checkout", product_module: "realtor_lo" }
    }
  }
}, meta);
assert.equal(metaResult.body.kind, "provision");
assert.equal(meta.calls.find((call) => call.name === "realtor_provision_workspace").args.p_intro_plan, "intro_397");

const ignored = createHarness();
ignored.failAdmin = true;
const unpaid = await post({
  id: "evt_unpaid",
  type: "checkout.session.completed",
  data: { object: { id: "cs_unpaid", payment_status: "unpaid", status: "complete", payment_link: PUBLISHED_PAYMENT_LINKS.intro_397, metadata: {} } }
}, ignored);
assert.equal(unpaid.body.ignored, true);
const outreach = await post({
  id: "evt_outreach",
  type: "checkout.session.completed",
  data: { object: { payment_status: "paid", metadata: { business_id: "biz-outreach" }, client_reference_id: "biz-outreach", customer: "cus_out", subscription: "sub_out" } }
}, ignored);
assert.equal(outreach.body.ignored, true);
assert.equal(outreach.body.reason, "outreacher");

function billingSeed() {
  return {
    billing: [{
      business_id: "ws-life",
      owner_id: "user-life",
      intro_plan: "intro_497",
      month3_option: "share_10",
      active_plan: "intro_497",
      billing_month: 2,
      transition_state: "intro",
      intro_started_at: "2026-12-01T00:00:00.000Z",
      stripe_customer_id: "cus_life",
      stripe_subscription_id: "sub_life",
      stripe_price_id: "price_497",
      billing_status: "active",
      cancel_at_period_end: false,
      last_paid_invoice_id: "in_1"
    }]
  };
}

const lifecycleEnv = {
  STRIPE_SECRET_KEY: "sk_test",
  STRIPE_REALTOR_SHARE_10_PRICE_ID: "price_share"
};
const paid = createHarness(billingSeed());
const invoice = await post({
  id: "evt_invoice",
  type: "invoice.paid",
  data: { object: { id: "in_2", customer: "cus_life", subscription: "sub_life" } }
}, paid, lifecycleEnv);
assert.equal(invoice.status, 200);
assert.equal(invoice.body.kind, "invoice_paid");
assert.equal(paid.billing[0].active_plan, "intro_497");
assert.equal(paid.billing[0].billing_month, 3);
assert.equal(paid.calls.some((call) => call.op === "fetch" && call.method === "POST" && String(call.url).includes("/subscriptions/")), false);

const paidTop5 = createHarness({
  ...billingSeed(),
  scores: [{ business_id: "ws-life", passed: true, month3_status: "month3_option_review" }]
});
const invoiceTop5 = await post({
  id: "evt_invoice_top5",
  type: "invoice.paid",
  data: { object: { id: "in_2", customer: "cus_life", subscription: "sub_life", amount_paid: 49700, billing_reason: "subscription_cycle" } }
}, paidTop5, lifecycleEnv);
assert.equal(invoiceTop5.status, 200);
assert.equal(paidTop5.billing[0].active_plan, "share_10");
assert.equal(paidTop5.billing[0].transition_state, "month3");
assert.equal(paidTop5.billing[0].billing_month, 3);
const switchCall = paidTop5.calls.find((call) => call.op === "fetch" && call.method === "POST" && String(call.url).includes("/subscriptions/"));
assert.match(String(switchCall.body), /price_share/);
assert.doesNotMatch(String(switchCall.body), /items\[0\]\[quantity\]/);

const growth997Life = createHarness({
  billing: [{
    business_id: "ws-997",
    owner_id: "user-997",
    intro_plan: "intro_497",
    month3_option: "flat_797",
    active_plan: "intro_497",
    billing_month: 2,
    transition_state: "intro",
    intro_started_at: "2026-12-01T00:00:00.000Z",
    stripe_customer_id: "cus_997",
    stripe_subscription_id: "sub_997",
    stripe_price_id: PUBLISHED_PLAN_PRICES.growth,
    billing_status: "active",
    cancel_at_period_end: false,
    last_paid_invoice_id: "in_997_1"
  }],
  scores: [{ business_id: "ws-997", passed: true, month3_status: "month3_option_review" }]
});
const invoice997 = await post({
  id: "evt_invoice_997",
  type: "invoice.paid",
  data: { object: { id: "in_997_2", customer: "cus_997", subscription: "sub_997", amount_paid: 99700, billing_reason: "subscription_cycle" } }
}, growth997Life, lifecycleEnv);
assert.equal(invoice997.status, 200);
assert.equal(growth997Life.billing[0].active_plan, "intro_497");
assert.equal(growth997Life.billing[0].transition_state, "intro");
assert.equal(growth997Life.billing[0].billing_month, 3);
assert.equal(growth997Life.calls.some((call) => call.op === "fetch" && call.method === "POST" && String(call.url).includes("/subscriptions/")), false);

const trialHarness = createHarness({
  billing: [{
    business_id: "ws-trial",
    owner_id: "user-trial",
    intro_plan: "intro_397",
    month3_option: "flat_797",
    active_plan: "intro_397",
    billing_month: 1,
    transition_state: "intro",
    stripe_customer_id: "cus_trial",
    stripe_subscription_id: "sub_trial",
    billing_status: "trialing",
    last_paid_invoice_id: null
  }]
});
const trialInvoice = await post({
  id: "evt_trial_invoice",
  type: "invoice.paid",
  data: {
    object: {
      id: "in_trial",
      customer: "cus_trial",
      billing_reason: "subscription_create",
      amount_paid: 0,
      total: 0,
      parent: { subscription_details: { subscription: "sub_trial" } }
    }
  }
}, trialHarness);
assert.equal(trialInvoice.status, 200);
assert.equal(trialHarness.billing[0].billing_month, 1);
assert.equal(trialHarness.billing[0].billing_status, "trialing");
assert.equal(trialHarness.billing[0].last_paid_invoice_id, "in_trial");

const trialProvision = createHarness();
trialProvision.state.subscriptionStatus = "trialing";
trialProvision.state.trialEnd = 1798761600;
const trialCheckout = await post({
  id: "evt_trial_checkout",
  type: "checkout.session.completed",
  data: {
    object: {
      id: "cs_trial",
      payment_status: "no_payment_required",
      status: "complete",
      customer: "cus_trial_checkout",
      subscription: "sub_trial_checkout",
      customer_details: { email: "trial@example.com", name: "Trial Buyer" },
      metadata: { plan: "growth", source: "plan_checkout", product_module: "realtor_lo" }
    }
  }
}, trialProvision, { STRIPE_SECRET_KEY: "sk_test" });
assert.equal(trialCheckout.status, 200);
assert.equal(trialCheckout.body.kind, "provision");
assert.equal(trialProvision.calls.find((call) => call.name === "realtor_provision_workspace").args.p_status, "trialing");
assert.equal(trialProvision.calls.find((call) => call.name === "realtor_provision_workspace").args.p_period_end, "2027-01-01T00:00:00.000Z");

const failedPay = createHarness(billingSeed());
const failed = await post({
  id: "evt_failed",
  type: "invoice.payment_failed",
  data: { object: { customer: "cus_life", subscription: "sub_life" } }
}, failedPay);
assert.equal(failed.body.kind, "payment_failed");
assert.equal(failedPay.billing[0].billing_status, "past_due");
assert.ok(failedPay.billing[0].grace_until);

const createdSub = createHarness(billingSeed());
const createdEvent = await post({
  id: "evt_sub_created",
  type: "customer.subscription.created",
  data: {
    object: {
      id: "sub_life",
      customer: "cus_life",
      status: "active",
      cancel_at_period_end: false,
      items: { data: [{ price: { id: PUBLISHED_PLAN_PRICES.flat_797 } }] },
      metadata: {}
    }
  }
}, createdSub);
assert.equal(createdEvent.body.kind, "plan_changed");
assert.equal(createdSub.billing[0].active_plan, "flat_797");
assert.equal(createdSub.billing[0].transition_state, "month3");

const updated = createHarness(billingSeed());
const updatedEvent = {
  id: "evt_sub_updated",
  type: "customer.subscription.updated",
  data: {
    object: {
      id: "sub_life",
      customer: "cus_life",
      status: "past_due",
      cancel_at_period_end: false,
      items: { data: [{ price: { id: PUBLISHED_PLAN_PRICES.intro_497 } }] }
    }
  }
};
const updatedResult = await post(updatedEvent, updated);
assert.equal(updatedResult.body.kind, "payment_failed");
assert.equal(updated.billing[0].billing_status, "past_due");
const updatedAgain = await post(updatedEvent, updated);
assert.equal(updatedAgain.body.duplicate, true);
assert.equal(updated.calls.filter((call) => call.op === "update" && call.table === "acq_workspace_billing").length, 1);

const canceled = createHarness(billingSeed());
const canceledResult = await post({
  id: "evt_deleted",
  type: "customer.subscription.deleted",
  data: { object: { id: "sub_life", customer: "cus_life" } }
}, canceled);
assert.equal(canceledResult.body.kind, "canceled");
assert.equal(canceled.billing[0].billing_status, "canceled");
assert.equal(canceled.billing[0].transition_state, "canceled");

assert.equal(resolveSelfServePlan({
  metadata: { plan: "growth" },
  payment_status: "paid"
}, {}).introPlan, "intro_497");
assert.equal(resolveSelfServePlan({
  metadata: { plan: "growth" },
  payment_status: "paid"
}, {}).billingPlan, "growth");
assert.equal(resolveSelfServePlan({
  metadata: { plan: "starter" },
  payment_status: "paid"
}, {}).billingPlan, "starter");
assert.equal(resolveSelfServePlan({
  metadata: { plan: "starter" },
  payment_status: "paid"
}, {}).introPlan, "intro_397");
assert.equal(resolveSelfServePlan({
  line_items: { data: [{ price: { id: "price_custom_397" } }] },
  metadata: {}
}, { STRIPE_PLAN_397_PRICE_ID: "price_custom_397" }).billingPlan, "intro_397");
assert.equal(resolveSelfServePlan({
  line_items: { data: [{ price: { id: PUBLISHED_PLAN_PRICES.starter } }] },
  metadata: {}
}, {}).billingPlan, "starter");
assert.equal(resolveSelfServePlan({
  line_items: { data: [{ price: { id: PUBLISHED_PLAN_PRICES.growth } }] },
  metadata: {}
}, {}).billingPlan, "growth");
assert.equal(resolveSelfServePlan({
  payment_link: PUBLISHED_PAYMENT_LINKS.starter,
  amount_total: 79700,
  metadata: {}
}, {}).billingPlan, "starter");
assert.equal(resolveSelfServePlan({
  payment_link: PUBLISHED_PAYMENT_LINKS.growth,
  amount_total: 99700,
  metadata: {}
}, {}).billingPlan, "growth");
assert.equal(resolveSelfServePlan({
  payment_link: PUBLISHED_PAYMENT_LINKS.flat_797,
  amount_total: 79700,
  metadata: {}
}, {}).billingPlan, "flat_797");
assert.equal(resolveSelfServePlan({
  payment_link: "plink_unknown",
  amount_total: 79700,
  metadata: { plan: "starter" }
}, {}).billingPlan, "starter");
assert.equal(resolveSelfServePlan({
  payment_link: "plink_unknown",
  amount_total: 99700,
  metadata: {}
}, {}).billingPlan, "growth");
assert.equal(resolveSelfServePlan({
  line_items: { data: [{ price: { id: PUBLISHED_PLAN_PRICES.intro_397 } }] },
  metadata: {}
}, {}).billingPlan, "intro_397");
assert.equal(resolveSelfServePlan({
  line_items: { data: [{ price: { id: PUBLISHED_PLAN_PRICES.intro_497 } }] },
  metadata: {}
}, {}).billingPlan, "intro_497");
assert.equal(resolveSelfServePlan({
  line_items: { data: [{ price: { id: PUBLISHED_PLAN_PRICES.flat_797 } }] },
  metadata: {}
}, {}).billingPlan, "flat_797");
assert.equal(resolveSelfServePlan({
  payment_status: "paid",
  metadata: { business_id: "biz-1" }
}, {}), null);

const planLink = interpretStripeEvent({
  type: "checkout.session.completed",
  data: { object: { payment_status: "paid", payment_link: PUBLISHED_PAYMENT_LINKS.intro_397, metadata: {} } }
});
assert.equal(planLink.kind, "ignore");
assert.equal(planLink.reason, "self_serve_plan");
const outreachMachine = interpretStripeEvent({
  type: "checkout.session.completed",
  data: { object: { payment_status: "paid", metadata: { business_id: "biz-1" }, client_reference_id: "biz-1" } }
});
assert.equal(outreachMachine.kind, "provision");
assert.equal(outreachMachine.businessId, "biz-1");

const session = checkoutSessionParams({ plan: "growth", priceId: "price_497", origin: "https://www.roleflow.io" });
assert.equal(session.params.get("success_url"), "https://www.roleflow.io/pricing/?checkout=success");
assert.equal(session.params.get("metadata[plan]"), "growth");
assert.equal(session.params.get("metadata[product_module]"), "realtor_lo");
assert.equal(session.params.get("subscription_data[metadata][product_module]"), "realtor_lo");
assert.equal(session.params.get("subscription_data[trial_period_days]"), "3");
assert.equal(session.params.get("allow_promotion_codes"), "true");
assert.equal(checkoutSessionParams({ plan: "starter", priceId: "price_397", origin: "https://www.roleflow.io" }).params.get("subscription_data[trial_period_days]"), "3");
assert.equal(checkoutSessionParams({ plan: "county", priceId: "price_797", origin: "https://www.roleflow.io" }).params.get("subscription_data[trial_period_days]"), null);

const success = checkoutReturnState("?checkout=success");
assert.equal(success.kind, "success");
assert.equal(success.title, "Prueba gratuita de 3 días activada");
assert.match(success.body, /Prueba gratuita de 3 días activada/);
assert.match(success.body, /correo/);
assert.match(success.body, /configuración inicial/);
assert.equal(success.primaryHref, ONBOARDING_PATH);
assert.equal(success.primaryLabel, "Abrir onboarding");
assert.equal(success.secondaryHref, ACCOUNT_PATH);
assert.equal(success.secondaryLabel, "Iniciar sesión");
assert.equal(checkoutReturnState("?checkout=cancel").kind, "cancel");
assert.equal(checkoutReturnState("?checkout=nope"), null);
assert.equal(checkoutReturnState(""), null);

const pricing = read("pricing/index.html");
const checkoutJs = read("assets/plan-checkout.js");
assert.match(pricing, /id="checkout-result"/);
assert.match(pricing, /type="module" src="\/assets\/plan-checkout\.js"/);
assert.match(checkoutJs, /checkoutReturnState/);
assert.match(checkoutJs, /data-checkout-result/);
assert.match(read("account/onboarding/app.js"), /resolveSession/);
assert.match(read("supabase/functions/realtor-checkout/index.ts"), /action === "portal"/);
assert.match(read("supabase/functions/realtor-checkout/index.ts"), /action === "switch"/);
assert.match(read("supabase/functions/realtor-billing/index.ts"), /STRIPE_WEBHOOK_SECRET/);
assert.match(read("supabase/migrations/20261228220000_realtor_billing_event_release.sql"), /realtor_release_stripe_event/);
assert.match(read("signup/signup.js"), /signupAllowed/);
assert.match(read("signup/entry.js"), /export function signupAllowed/);
assert.match(read("supabase/migrations/20261112130000_signup_invite_only.sql"), /Sign-up is by invitation/);
assert.doesNotMatch(read("signup/signup.js"), /auth\.admin\.createUser|signup_allowed/);
assert.doesNotMatch(pricing + checkoutJs + read("assets/checkout-return.js"), /BabyLoveGrowth|Valiant|Zernio|Grok Bot/);
assert.doesNotMatch(success.title + success.body, /guarantee/i);

const options = await handleRealtorBilling(new Request("https://www.roleflow.io/functions/v1/realtor-billing", { method: "OPTIONS" }), {
  getEnv: () => "",
  createAdmin: () => { throw new Error("admin client was created"); },
  fetch: async () => { throw new Error("stripe was called"); },
  now: () => NOW
});
assert.equal(options.status, 200);

console.log("self-serve checkout tests passed");
