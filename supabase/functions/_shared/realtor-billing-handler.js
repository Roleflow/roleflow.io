// Realtor/LO Stripe webhook handler. Signature is checked before any read
// or write. A paid Payment Link or public Checkout Session creates the auth
// user, realtor_lo workspace, membership, and billing row, then emails a
// magic link to onboarding. Duplicate event ids do not send a second email.
// A failed attempt releases the event id so Stripe can retry. Core
// workspaces are not updated. This file does not deploy the function.

import { verifyStripeSignature } from "./outreacher-stripe.js";
import {
  applyRealtorBilling,
  priceIdFor,
  shareFeeCents
} from "./realtor-plan.js";
import { interpretRealtorEvent, subscriptionPriceParams } from "./realtor-stripe.js";
import {
  attachCheckoutPrices,
  checkoutCustomer,
  enrichBillingEnv,
  ensurePaidCheckoutUser,
  onboardingRedirect,
  sendWorkspaceSignIn
} from "./self-serve-billing.js";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, stripe-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

const DEFAULT_GRACE_DAYS = 7;

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" }
  });
}

function envFrom(getEnv) {
  const read = (name) => String((getEnv && getEnv(name)) || "");
  return enrichBillingEnv({
    STRIPE_SECRET_KEY: read("STRIPE_SECRET_KEY"),
    STRIPE_PLAN_397_PRICE_ID: read("STRIPE_PLAN_397_PRICE_ID"),
    STRIPE_PLAN_497_PRICE_ID: read("STRIPE_PLAN_497_PRICE_ID"),
    STRIPE_PLAN_797_PRICE_ID: read("STRIPE_PLAN_797_PRICE_ID"),
    STRIPE_PLAN_397_PAYMENT_LINK: read("STRIPE_PLAN_397_PAYMENT_LINK"),
    STRIPE_PLAN_497_PAYMENT_LINK: read("STRIPE_PLAN_497_PAYMENT_LINK"),
    STRIPE_PLAN_797_PAYMENT_LINK: read("STRIPE_PLAN_797_PAYMENT_LINK"),
    STRIPE_REALTOR_INTRO_397_PRICE_ID: read("STRIPE_REALTOR_INTRO_397_PRICE_ID"),
    STRIPE_REALTOR_INTRO_497_PRICE_ID: read("STRIPE_REALTOR_INTRO_497_PRICE_ID"),
    STRIPE_REALTOR_FLAT_797_PRICE_ID: read("STRIPE_REALTOR_FLAT_797_PRICE_ID"),
    STRIPE_REALTOR_SHARE_10_PRICE_ID: read("STRIPE_REALTOR_SHARE_10_PRICE_ID"),
    STRIPE_REALTOR_SHARE_METER_EVENT_NAME: read("STRIPE_REALTOR_SHARE_METER_EVENT_NAME"),
    PLAN_SITE_ORIGIN: read("PLAN_SITE_ORIGIN"),
    REALTOR_SITE_ORIGIN: read("REALTOR_SITE_ORIGIN"),
    OUTREACH_SITE_ORIGIN: read("OUTREACH_SITE_ORIGIN"),
    REALTOR_GRACE_DAYS: read("REALTOR_GRACE_DAYS")
  });
}

export async function handleRealtorBilling(req, deps) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { ok: false, error: "POST required." });
  const getEnv = deps && deps.getEnv;
  const read = (name) => String((getEnv && getEnv(name)) || "");
  const secret = read("STRIPE_REALTOR_WEBHOOK_SECRET") || read("STRIPE_WEBHOOK_SECRET");
  const raw = await req.text();
  const nowMs = deps && deps.now ? deps.now() : Date.now();
  const verified = await verifyStripeSignature(raw, req.headers.get("stripe-signature") || "", secret, nowMs);
  if (!verified.ok) return json(400, { ok: false, error: "Stripe signature was not accepted." });
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return json(400, { ok: false, error: "JSON object required." });
  }
  if (!event || !event.id || !event.type) return json(400, { ok: false, error: "Stripe event id is required." });

  const env = envFrom(getEnv);
  const fetchImpl = (deps && deps.fetch) || globalThis.fetch;
  const priced = await attachCheckoutPrices(event, { secret: env.STRIPE_SECRET_KEY, fetchImpl });
  const command = interpretRealtorEvent(priced, env);
  if (command.kind === "ignore") {
    return json(200, { ok: true, ignored: true, reason: command.reason || "" });
  }

  const admin = deps.createAdmin();
  const claim = await admin.rpc("realtor_note_stripe_event", { p_event_id: event.id, p_type: event.type });
  if (claim.error) return json(500, { ok: false, error: "The event could not be recorded." });
  if (claim.data !== true) return json(200, { ok: true, duplicate: true });

  const outcome = await runCommand(admin, env, command, fetchImpl, nowMs, read).catch((error) => ({
    response: json(500, { ok: false, error: error && error.message ? error.message : "The billing event could not be applied." })
  }));
  if (outcome.response.status >= 400) {
    await admin.rpc("realtor_release_stripe_event", { p_event_id: event.id });
  }
  return outcome.response;
}

async function runCommand(admin, env, command, fetchImpl, nowMs, read) {
  if (command.kind === "provision") return provisionCheckout(admin, env, command, fetchImpl);
  const billing = await loadBilling(admin, command);
  if (!billing) return { response: json(500, { ok: false, error: "Billing is not provisioned yet." }) };

  if (command.kind === "invoice_upcoming" && billing.active_plan === "share_10") {
    await reportShareFee(admin, env, billing, fetchImpl);
    return { response: json(200, { ok: true, kind: "invoice_upcoming" }) };
  }

  const graceDays = numberEnv(read("REALTOR_GRACE_DAYS"), DEFAULT_GRACE_DAYS);
  if (command.kind === "invoice_paid") {
    command = { ...command, top5: await growthTop5Reached(admin, billing) };
  }
  const result = applyRealtorBilling(billing, command, nowMs, { graceDays });
  if (!result.ok || !result.row) {
    return { response: json(400, { ok: false, error: "The billing row could not be updated." }) };
  }

  if (result.switchTo) {
    const switched = await switchMonth3(env, billing, result.switchTo, fetchImpl);
    if (!switched.ok) return { response: json(500, { ok: false, error: "The month 3 plan could not be applied." }) };
    const applied = applyRealtorBilling(result.row, {
      kind: "month3_applied",
      plan: result.switchTo,
      priceId: switched.priceId
    }, nowMs);
    if (applied.row) Object.assign(result.row, applied.row);
  }

  const saved = await admin.from("acq_workspace_billing").update(persistBilling(result.row)).eq("business_id", billing.business_id);
  if (saved.error) return { response: json(500, { ok: false, error: "The billing row could not be saved." }) };
  return { response: json(200, { ok: true, kind: command.kind }) };
}

async function provisionCheckout(admin, env, command, fetchImpl) {
  const customer = checkoutCustomer({
    customer_details: { email: command.email, name: command.name },
    customer: command.customerId,
    subscription: command.subscriptionId
  });
  let userId = String(command.userId || "");
  let name = customer.name;
  if (!userId) {
    const ensured = await ensurePaidCheckoutUser(admin, { email: customer.email, name: customer.name });
    if (!ensured.ok) {
      const status = ensured.error === "email_required" ? 400 : 500;
      const error = status === 400 ? "The checkout is missing an email." : "The account could not be created.";
      return { response: json(status, { ok: false, error }) };
    }
    userId = ensured.userId;
    name = ensured.name || name;
  }
  if (!userId) return { response: json(400, { ok: false, error: "The checkout is missing an account." }) };
  const introPlan = command.introPlan === "intro_497" || command.introPlan === "growth"
    ? "intro_497"
    : command.introPlan === "intro_397" || command.introPlan === "starter"
      ? "intro_397"
      : "";
  const month3Option = command.month3Option === "share_10" ? "share_10" : "flat_797";
  if (!introPlan) return { response: json(400, { ok: false, error: "The checkout is missing a plan." }) };

  const profile = await admin.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  const subscription = await readSubscription(fetchImpl, env.STRIPE_SECRET_KEY, command.subscriptionId);
  const trialing = (subscription && subscription.status === "trialing") || command.status === "trialing";
  const trialEnd = unixIso(subscription && subscription.trial_end) || command.trialEnd || null;
  const periodEnd = trialEnd || unixIso(subscription && subscription.current_period_end) || command.periodEnd || null;
  const provisioned = await admin.rpc("realtor_provision_workspace", {
    p_user: userId,
    p_name: (profile.data && profile.data.full_name) || name || "Cliente",
    p_intro_plan: introPlan,
    p_month3_option: month3Option,
    p_customer_id: command.customerId || "",
    p_subscription_id: command.subscriptionId || "",
    p_price_id: command.priceId || priceIdFor(introPlan, env),
    p_status: trialing ? "trialing" : "active",
    p_period_end: periodEnd
  });
  if (provisioned.error || !provisioned.data) {
    return { response: json(500, { ok: false, error: "The workspace could not be provisioned." }) };
  }

  const activePlan = command.activePlan === "starter"
    ? "intro_397"
    : command.activePlan === "growth"
      ? "intro_497"
      : (command.activePlan || introPlan);
  if (activePlan === "flat_797" || activePlan === "share_10") {
    const nowIso = new Date().toISOString();
    const patched = await admin.from("acq_workspace_billing").update({
      active_plan: activePlan,
      month3_option: activePlan,
      transition_state: "month3",
      month3_transition_at: nowIso,
      billing_month: 3,
      stripe_price_id: command.priceId || priceIdFor(activePlan, env),
      updated_at: nowIso
    }).eq("business_id", provisioned.data);
    if (patched.error) return { response: json(500, { ok: false, error: "The month 3 plan could not be saved." }) };
  }

  if (command.selfServe) {
    const origin = env.PLAN_SITE_ORIGIN || env.REALTOR_SITE_ORIGIN || env.OUTREACH_SITE_ORIGIN || "https://www.roleflow.io";
    const mailed = await sendWorkspaceSignIn(admin.auth, customer.email, onboardingRedirect(origin));
    if (!mailed.ok) return { response: json(500, { ok: false, error: "The sign-in email could not be sent." }) };
  }

  await tagSubscription(fetchImpl, env.STRIPE_SECRET_KEY, command.subscriptionId, {
    userId,
    introPlan,
    month3Option
  });
  return {
    response: json(200, {
      ok: true,
      kind: "provision",
      business_id: provisioned.data,
      self_serve: command.selfServe === true
    })
  };
}

async function tagSubscription(fetchImpl, secret, subscriptionId, fields) {
  if (!secret || !subscriptionId || typeof fetchImpl !== "function") return;
  const params = new URLSearchParams();
  params.set("metadata[product_module]", "realtor_lo");
  params.set("metadata[user_id]", fields.userId);
  params.set("metadata[intro_plan]", fields.introPlan);
  params.set("metadata[month3_option]", fields.month3Option);
  params.set("metadata[provisioned_by]", "self_serve_checkout");
  await fetchImpl("https://api.stripe.com/v1/subscriptions/" + encodeURIComponent(subscriptionId), {
    method: "POST",
    headers: { Authorization: "Bearer " + secret, "Content-Type": "application/x-www-form-urlencoded" },
    body: params
  }).catch(() => null);
}

function persistBilling(row) {
  return {
    intro_plan: row.intro_plan,
    month3_option: row.month3_option,
    active_plan: row.active_plan,
    billing_month: row.billing_month,
    intro_started_at: row.intro_started_at,
    month3_transition_at: row.month3_transition_at,
    transition_state: row.transition_state,
    stripe_customer_id: row.stripe_customer_id,
    stripe_subscription_id: row.stripe_subscription_id,
    stripe_price_id: row.stripe_price_id,
    last_paid_invoice_id: row.last_paid_invoice_id,
    billing_status: row.billing_status,
    current_period_end: row.current_period_end,
    cancel_at_period_end: row.cancel_at_period_end === true,
    grace_until: row.grace_until,
    past_due_at: row.past_due_at,
    canceled_at: row.canceled_at,
    updated_at: row.updated_at
  };
}

async function readSubscription(fetchImpl, secret, subscriptionId) {
  if (!secret || !subscriptionId || typeof fetchImpl !== "function") return null;
  const response = await fetchImpl("https://api.stripe.com/v1/subscriptions/" + encodeURIComponent(subscriptionId), {
    headers: { Authorization: "Bearer " + secret }
  }).catch(() => null);
  if (!response) return null;
  return response.json().catch(() => null);
}

function unixIso(unix) {
  if (!unix) return "";
  const ms = Number(unix) * (Number(unix) < 1e12 ? 1000 : 1);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : "";
}

async function growthTop5Reached(admin, billing) {
  if (!billing || billing.intro_plan !== "intro_497") return false;
  const scores = await admin.from("ai_visibility_weekly_scores")
    .select("passed, month3_status, week_start")
    .eq("business_id", billing.business_id);
  const rows = (scores && scores.data) || [];
  return rows.some((row) => row && (row.passed === true || row.month3_status === "month3_option_review"));
}

async function loadBilling(admin, command) {
  let query = admin.from("acq_workspace_billing").select("*");
  if (command.subscriptionId) query = query.eq("stripe_subscription_id", command.subscriptionId);
  else if (command.customerId) query = query.eq("stripe_customer_id", command.customerId);
  else return null;
  const found = await query.limit(1).maybeSingle();
  return found.data || null;
}

async function switchMonth3(env, billing, plan, fetchImpl) {
  const key = env.STRIPE_SECRET_KEY;
  const priceId = priceIdFor(plan, env);
  const subscriptionId = String(billing.stripe_subscription_id || "");
  if (!key || !priceId || !subscriptionId) return { ok: false, priceId: "" };
  const current = await fetchImpl("https://api.stripe.com/v1/subscriptions/" + encodeURIComponent(subscriptionId), {
    headers: { Authorization: "Bearer " + key }
  });
  const subscription = await current.json().catch(() => ({}));
  const itemId = subscription.items && subscription.items.data && subscription.items.data[0] && subscription.items.data[0].id;
  if (!itemId) return { ok: false, priceId };
  const params = subscriptionPriceParams(priceId, plan === "share_10");
  params.set("items[0][id]", itemId);
  const response = await fetchImpl("https://api.stripe.com/v1/subscriptions/" + encodeURIComponent(subscriptionId), {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded" },
    body: params
  });
  const payload = await response.json().catch(() => ({}));
  return { ok: Boolean(response.ok && payload.id), priceId };
}

async function reportShareFee(admin, env, billing, fetchImpl) {
  const meter = env.STRIPE_REALTOR_SHARE_METER_EVENT_NAME;
  const key = env.STRIPE_SECRET_KEY;
  if (!meter || !key || !billing.stripe_customer_id) return;
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() - 1);
  const periodStart = start.toISOString().slice(0, 10);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  const sales = await admin.from("acq_realtor_sales")
    .select("id, amount_cents")
    .eq("business_id", billing.business_id)
    .gte("closed_on", periodStart)
    .lte("closed_on", end)
    .is("reported_at", null);
  const rows = sales.data || [];
  const total = rows.reduce((sum, row) => sum + (Number(row.amount_cents) || 0), 0);
  const fee = shareFeeCents(total);
  if (fee <= 0) {
    if (rows.length) {
      await admin.from("acq_realtor_sales").update({ reported_at: new Date().toISOString() }).in("id", rows.map((row) => row.id));
    }
    return;
  }
  const params = new URLSearchParams();
  params.set("event_name", meter);
  params.set("payload[stripe_customer_id]", String(billing.stripe_customer_id));
  params.set("payload[value]", String(fee));
  params.set("identifier", "realtor-share:" + billing.business_id + ":" + periodStart);
  const response = await fetchImpl("https://api.stripe.com/v1/billing/meter_events", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded" },
    body: params
  });
  if (!response.ok) return;
  if (rows.length) {
    await admin.from("acq_realtor_sales").update({ reported_at: new Date().toISOString() }).in("id", rows.map((row) => row.id));
  }
}

function numberEnv(value, fallback) {
  const parsed = Number(value || "");
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}
