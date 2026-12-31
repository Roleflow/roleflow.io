// Self-serve pricing checkout. Payment Links and public Checkout Sessions
// do not carry a user id. Price ids resolve the plan. Env overrides win.
// Published ids include the live $797 Starter / $997 Growth catalog and the
// legacy $397 / $497 / $797 county prices so existing subscribers still resolve.
// This file does not create users. The billing handler does that only
// after the Stripe signature has been accepted.

import { planKey } from "./plan-pricing.js";
import { normalizeIntroPlan, normalizeMonth3, planForPriceId } from "./realtor-plan.js";

export const PUBLISHED_PLAN_PRICES = {
  intro_397: "price_1UrdaqL7TLVQ4bTek61yKRBP",
  intro_497: "price_1UrdasL7TLVQ4bTedJ0rKXgY",
  flat_797: "price_1UrdauL7TLVQ4bTedanBPT0L",
  starter: "price_1UsjUZL7TLVQ4bTeFxTAqs7R",
  growth: "price_1UsjUeL7TLVQ4bTeBhpN7nqR"
};

export const PUBLISHED_PAYMENT_LINKS = {
  intro_397: "plink_1Urdb1L7TLVQ4bTehoXhZxJM",
  intro_497: "plink_1Urdb3L7TLVQ4bTex94Vx5vD",
  flat_797: "plink_1Urdb5L7TLVQ4bTeF1BRcKpH",
  starter: "plink_1UsjUfL7TLVQ4bTeDqC1JuTa",
  growth: "plink_1UsjUzL7TLVQ4bTeMfgTY4eG"
};

const PLAN_PRICE_ENVS = {
  intro_397: ["STRIPE_PLAN_397_PRICE_ID", "STRIPE_REALTOR_INTRO_397_PRICE_ID"],
  intro_497: ["STRIPE_PLAN_497_PRICE_ID", "STRIPE_REALTOR_INTRO_497_PRICE_ID"],
  flat_797: ["STRIPE_PLAN_797_PRICE_ID", "STRIPE_REALTOR_FLAT_797_PRICE_ID"],
  share_10: ["STRIPE_REALTOR_SHARE_10_PRICE_ID"]
};

const PAYMENT_LINK_ENVS = {
  intro_397: "STRIPE_PLAN_397_PAYMENT_LINK",
  intro_497: "STRIPE_PLAN_497_PAYMENT_LINK",
  flat_797: "STRIPE_PLAN_797_PAYMENT_LINK"
};

const REALTOR_ENV_FROM_PLAN = [
  ["STRIPE_REALTOR_INTRO_397_PRICE_ID", "STRIPE_PLAN_397_PRICE_ID", "intro_397"],
  ["STRIPE_REALTOR_INTRO_497_PRICE_ID", "STRIPE_PLAN_497_PRICE_ID", "intro_497"],
  ["STRIPE_REALTOR_FLAT_797_PRICE_ID", "STRIPE_PLAN_797_PRICE_ID", "flat_797"]
];

export function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

export function enrichBillingEnv(env) {
  const source = { ...(env || {}) };
  REALTOR_ENV_FROM_PLAN.forEach(([realtorKey, planKeyName, plan]) => {
    if (String(source[realtorKey] || "").trim()) return;
    source[realtorKey] = String(source[planKeyName] || "").trim() || PUBLISHED_PLAN_PRICES[plan];
  });
  return source;
}

export function billingPlanForPriceId(priceId, env) {
  const id = String(priceId || "").trim();
  if (!id) return "";
  const source = env || {};
  const fromEnv = Object.keys(PLAN_PRICE_ENVS).find((plan) => (
    PLAN_PRICE_ENVS[plan].some((name) => String(source[name] || "").trim() === id)
  ));
  if (fromEnv) return fromEnv;
  const fromRealtor = planForPriceId(id, source);
  if (fromRealtor) return fromRealtor;
  return Object.keys(PUBLISHED_PLAN_PRICES).find((plan) => PUBLISHED_PLAN_PRICES[plan] === id) || "";
}

export function isOutreacherCheckout(object) {
  const metadata = (object && object.metadata) || {};
  if (metadata.product_module === "realtor_lo" || metadata.intro_plan || metadata.plan || metadata.signup_product === "realtor_lo") {
    return false;
  }
  if (metadata.business_id || metadata.proxy_country) return true;
  const success = String((object && object.success_url) || "");
  return success.includes("/account/acquisition/") && success.includes("outreacher");
}

function stripeId(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value.id || "";
}

function collectPriceIds(object) {
  const ids = [];
  const push = (value) => {
    const id = stripeId(value);
    if (id.indexOf("price_") === 0 && ids.indexOf(id) === -1) ids.push(id);
  };
  const metadata = (object && object.metadata) || {};
  push(metadata.price_id);
  const lines = (object && object.line_items && object.line_items.data) || [];
  lines.forEach((line) => push(line && line.price));
  const display = (object && object.display_items) || [];
  display.forEach((line) => push(line && line.price));
  const item = object && object.items && object.items.data && object.items.data[0];
  push(item && item.price);
  const invoiceLine = object && object.lines && object.lines.data && object.lines.data[0];
  push(invoiceLine && invoiceLine.price);
  return ids;
}

function planForPaymentLink(value, env) {
  const id = stripeId(value);
  if (!id) return "";
  const source = env || {};
  const fromEnv = Object.keys(PAYMENT_LINK_ENVS).find((plan) => String(source[PAYMENT_LINK_ENVS[plan]] || "").trim() === id);
  if (fromEnv) return fromEnv;
  return Object.keys(PUBLISHED_PAYMENT_LINKS).find((plan) => PUBLISHED_PAYMENT_LINKS[plan] === id) || "";
}

function planFromMetadata(metadata) {
  const key = planKey(metadata && metadata.plan);
  if (key === "starter") return "starter";
  if (key === "growth") return "growth";
  if (key === "county") return "flat_797";
  return normalizeIntroPlan(metadata && metadata.intro_plan) || normalizeMonth3(metadata && metadata.active_plan) || "";
}

function starterSignal(object, env) {
  const metadata = (object && object.metadata) || {};
  if (planKey(metadata.plan) === "starter") return true;
  if (planForPaymentLink(object && object.payment_link, env) === "starter") return true;
  return collectPriceIds(object).some((id) => billingPlanForPriceId(id, env) === "starter");
}

function growthSignal(object, env) {
  const metadata = (object && object.metadata) || {};
  if (planKey(metadata.plan) === "growth") return true;
  if (planForPaymentLink(object && object.payment_link, env) === "growth") return true;
  return collectPriceIds(object).some((id) => billingPlanForPriceId(id, env) === "growth");
}

function planFromAmount(object, env) {
  if (!object || !object.payment_link) return "";
  const amount = Number(object.amount_total || object.amount_subtotal || 0);
  if (amount === 39700) return "intro_397";
  if (amount === 49700) return "intro_497";
  if (amount === 79700) return starterSignal(object, env) ? "starter" : "flat_797";
  if (amount === 99700) return "growth";
  return "";
}

function workspacePlan(billingPlan) {
  if (billingPlan === "starter") return "intro_397";
  if (billingPlan === "growth") return "intro_497";
  return billingPlan;
}

export function resolveSelfServePlan(object, env) {
  if (!object || isOutreacherCheckout(object)) return null;
  const metadata = object.metadata || {};
  const source = enrichBillingEnv(env);
  let priceId = "";
  let billingPlan = planFromMetadata(metadata);
  if (!billingPlan) {
    const match = collectPriceIds(object)
      .map((id) => ({ id, plan: billingPlanForPriceId(id, source) }))
      .find((row) => row.plan);
    if (match) {
      billingPlan = match.plan;
      priceId = match.id;
    }
  }
  if (!billingPlan) billingPlan = planForPaymentLink(object.payment_link, source);
  if (!billingPlan) billingPlan = planFromAmount(object, source);
  if (!billingPlan && starterSignal(object, source)) billingPlan = "starter";
  if (!billingPlan && growthSignal(object, source)) billingPlan = "growth";
  if (!billingPlan) return null;
  if (!priceId) {
    priceId = collectPriceIds(object).find((id) => billingPlanForPriceId(id, source) === billingPlan) || "";
  }
  if (!priceId && (billingPlan === "starter" || billingPlan === "growth")) {
    priceId = PUBLISHED_PLAN_PRICES[billingPlan];
  }
  const workspace = workspacePlan(billingPlan);
  const introPlan = workspace === "intro_397" || workspace === "intro_497" ? workspace : "intro_497";
  const month3Option = normalizeMonth3(metadata.month3_option) || (workspace === "share_10" ? "share_10" : "flat_797");
  const activePlan = workspace === "flat_797" || workspace === "share_10" ? workspace : introPlan;
  return { introPlan, month3Option, activePlan, priceId, billingPlan };
}

export function isSelfServePlanEvent(event, env) {
  const type = event && event.type || "";
  const object = event && event.data && event.data.object ? event.data.object : {};
  if (isOutreacherCheckout(object)) return false;
  if (type.indexOf("checkout.session.") === 0) return Boolean(resolveSelfServePlan(object, env));
  if (type.indexOf("customer.subscription.") === 0 || type.indexOf("invoice.") === 0) {
    const metadata = object.metadata || {};
    if (metadata.product_module === "realtor_lo" || metadata.plan || metadata.intro_plan) return true;
    return collectPriceIds(object).some((id) => Boolean(billingPlanForPriceId(id, env)));
  }
  return false;
}

export function checkoutCustomer(object) {
  const details = (object && object.customer_details) || {};
  return {
    email: normalizeEmail(details.email || object.customer_email || ""),
    name: String(details.name || object.customer_name || "").trim(),
    customerId: stripeId(object && object.customer),
    subscriptionId: stripeId(object && object.subscription)
  };
}

export async function ensurePaidCheckoutUser(admin, { email, name }) {
  const normalized = normalizeEmail(email);
  if (!normalized || normalized.indexOf("@") === -1) return { ok: false, error: "email_required" };
  const existing = await findProfileByEmail(admin, normalized);
  if (existing) {
    return { ok: true, userId: existing.id, created: false, name: existing.full_name || name || "" };
  }
  const created = await admin.auth.admin.createUser({
    email: normalized,
    email_confirm: true,
    user_metadata: {
      full_name: String(name || "").trim(),
      signup_product: "realtor_lo"
    },
    app_metadata: {
      signup_allowed: "true",
      provisioned_by: "stripe_checkout"
    }
  });
  const user = created && created.data && created.data.user;
  if (user && user.id) return { ok: true, userId: user.id, created: true, name: name || "" };
  const message = (created && created.error && created.error.message) || "";
  if (/already registered|already exists|duplicate/i.test(message)) {
    const again = await findProfileByEmail(admin, normalized);
    if (again) return { ok: true, userId: again.id, created: false, name: again.full_name || name || "" };
  }
  return { ok: false, error: message || "user_create_failed" };
}

async function findProfileByEmail(admin, email) {
  const exact = await admin.from("profiles").select("id, full_name, email").eq("email", email).maybeSingle();
  if (exact && exact.data) return exact.data;
  if (!admin.from("profiles").ilike) return null;
  const loose = await admin.from("profiles").select("id, full_name, email").ilike("email", email).maybeSingle();
  return (loose && loose.data) || null;
}

export async function sendWorkspaceSignIn(auth, email, redirectTo) {
  const normalized = normalizeEmail(email);
  if (!normalized) return { ok: false, error: "email_required" };
  if (auth && typeof auth.signInWithOtp === "function") {
    const mailed = await auth.signInWithOtp({
      email: normalized,
      options: {
        emailRedirectTo: redirectTo,
        shouldCreateUser: false
      }
    });
    if (!mailed || !mailed.error) return { ok: true, method: "magiclink" };
    if (!(auth.admin && typeof auth.admin.inviteUserByEmail === "function")) {
      return { ok: false, error: mailed.error.message || "magiclink_failed" };
    }
  }
  if (auth && auth.admin && typeof auth.admin.inviteUserByEmail === "function") {
    const invited = await auth.admin.inviteUserByEmail(normalized, {
      redirectTo,
      data: { signup_product: "realtor_lo" }
    });
    if (!invited || !invited.error) return { ok: true, method: "invite" };
    return { ok: false, error: (invited.error && invited.error.message) || "invite_failed" };
  }
  return { ok: false, error: "no_mailer" };
}

export function onboardingRedirect(origin) {
  const site = String(origin || "https://www.roleflow.io").replace(/\/$/, "");
  return site + "/account/onboarding/";
}

export async function attachCheckoutPrices(event, { secret, fetchImpl }) {
  const type = event && event.type;
  const object = event && event.data && event.data.object;
  if (!object || (type !== "checkout.session.completed" && type !== "checkout.session.async_payment_succeeded")) {
    return event;
  }
  if (resolveSelfServePlan(object) || isOutreacherCheckout(object) || !secret || !object.id || typeof fetchImpl !== "function") {
    return event;
  }
  const response = await fetchImpl(
    "https://api.stripe.com/v1/checkout/sessions/" + encodeURIComponent(object.id) + "/line_items?limit=5",
    { headers: { Authorization: "Bearer " + secret } }
  );
  const payload = await response.json().catch(() => ({}));
  const lineItems = payload && payload.data;
  if (!response.ok || !lineItems || !lineItems.length) return event;
  return {
    ...event,
    data: {
      ...event.data,
      object: { ...object, line_items: { data: lineItems } }
    }
  };
}
