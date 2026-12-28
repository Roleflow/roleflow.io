// Realtor/LO Stripe webhook. verify_jwt is off. The signature is checked with
// STRIPE_REALTOR_WEBHOOK_SECRET, falling back to STRIPE_WEBHOOK_SECRET.
// Replays of the same event id are no-ops. Outreacher events are ignored.
// This change does not deploy the function.

import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { verifyStripeSignature } from "../_shared/outreacher-stripe.js";
import {
  applyRealtorBilling,
  DEFAULT_GRACE_DAYS,
  nextPlanAfterIntro,
  priceIdFor,
  shareFeeCents
} from "../_shared/realtor-plan.js";
import { interpretRealtorEvent, subscriptionPriceParams } from "../_shared/realtor-stripe.js";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, stripe-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

function envMap() {
  return {
    STRIPE_SECRET_KEY: Deno.env.get("STRIPE_SECRET_KEY") || "",
    STRIPE_REALTOR_INTRO_397_PRICE_ID: Deno.env.get("STRIPE_REALTOR_INTRO_397_PRICE_ID") || "",
    STRIPE_REALTOR_INTRO_497_PRICE_ID: Deno.env.get("STRIPE_REALTOR_INTRO_497_PRICE_ID") || "",
    STRIPE_REALTOR_FLAT_797_PRICE_ID: Deno.env.get("STRIPE_REALTOR_FLAT_797_PRICE_ID") || "",
    STRIPE_REALTOR_SHARE_10_PRICE_ID: Deno.env.get("STRIPE_REALTOR_SHARE_10_PRICE_ID") || "",
    STRIPE_REALTOR_SHARE_METER_EVENT_NAME: Deno.env.get("STRIPE_REALTOR_SHARE_METER_EVENT_NAME") || ""
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { ok: false, error: "POST required." });
  const secret = Deno.env.get("STRIPE_REALTOR_WEBHOOK_SECRET") || Deno.env.get("STRIPE_WEBHOOK_SECRET") || "";
  const raw = await req.text();
  const verified = await verifyStripeSignature(raw, req.headers.get("stripe-signature") || "", secret, Date.now());
  if (!verified.ok) return json(400, { ok: false, error: "Stripe signature was not accepted." });
  let event: { id?: string; type?: string; created?: number; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(raw);
  } catch {
    return json(400, { ok: false, error: "JSON object required." });
  }
  if (!event.id || !event.type) return json(400, { ok: false, error: "Stripe event id is required." });

  const admin = createClient(Deno.env.get("SUPABASE_URL") || "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "", {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const env = envMap();
  const command = interpretRealtorEvent(event, env);
  if (command.kind === "ignore") return json(200, { ok: true, ignored: true });

  if (command.kind === "provision") {
    if (!command.userId) return json(400, { ok: false, error: "The checkout is missing an account." });
    const profile = await admin.from("profiles").select("full_name").eq("id", command.userId).maybeSingle();
    const provisioned = await admin.rpc("realtor_provision_workspace", {
      p_user: command.userId,
      p_name: (profile.data && profile.data.full_name) || "Realtor",
      p_intro_plan: command.introPlan || "intro_397",
      p_month3_option: command.month3Option || "flat_797",
      p_customer_id: command.customerId || "",
      p_subscription_id: command.subscriptionId || "",
      p_price_id: command.priceId || priceIdFor(command.introPlan || "intro_397", env),
      p_status: "active",
      p_period_end: null
    });
    if (provisioned.error || !provisioned.data) return json(500, { ok: false, error: "The workspace could not be provisioned." });
    const noted = await admin.rpc("realtor_note_stripe_event", { p_event_id: event.id, p_type: event.type });
    if (noted.error) return json(500, { ok: false, error: "The event could not be recorded." });
    if (noted.data !== true) return json(200, { ok: true, duplicate: true, business_id: provisioned.data });
    return json(200, { ok: true, kind: "provision", business_id: provisioned.data });
  }

  const billing = await loadBilling(admin, command);
  if (!billing) return json(500, { ok: false, error: "Billing is not provisioned yet." });

  if (command.kind === "invoice_upcoming" && billing.active_plan === "share_10") {
    await reportShareFee(admin, env, billing);
    const notedUpcoming = await admin.rpc("realtor_note_stripe_event", { p_event_id: event.id, p_type: event.type });
    if (notedUpcoming.error) return json(500, { ok: false, error: "The event could not be recorded." });
    return json(200, { ok: true, kind: "invoice_upcoming", duplicate: notedUpcoming.data !== true });
  }

  const result = applyRealtorBilling(billing, command, Date.now(), {
    graceDays: numberEnv("REALTOR_GRACE_DAYS", DEFAULT_GRACE_DAYS)
  });
  if (!result.ok || !result.row) return json(400, { ok: false, error: "The billing row could not be updated." });

  if (result.switchTo) {
    const switched = await switchMonth3(env, billing, result.switchTo);
    if (!switched.ok) return json(500, { ok: false, error: "The month 3 plan could not be applied." });
    const applied = applyRealtorBilling(result.row, {
      kind: "month3_applied",
      plan: result.switchTo,
      priceId: switched.priceId
    }, Date.now());
    if (applied.row) Object.assign(result.row, applied.row);
  }

  const saved = await admin.from("acq_workspace_billing").update(persistBilling(result.row)).eq("business_id", billing.business_id);
  if (saved.error) return json(500, { ok: false, error: "The billing row could not be saved." });
  const noted = await admin.rpc("realtor_note_stripe_event", { p_event_id: event.id, p_type: event.type });
  if (noted.error) return json(500, { ok: false, error: "The event could not be recorded." });
  return json(200, { ok: true, kind: command.kind, duplicate: noted.data !== true });
});

function persistBilling(row: Record<string, unknown>) {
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

async function loadBilling(admin: ReturnType<typeof createClient>, command: { subscriptionId?: string; customerId?: string }) {
  let query = admin.from("acq_workspace_billing").select("*");
  if (command.subscriptionId) query = query.eq("stripe_subscription_id", command.subscriptionId);
  else if (command.customerId) query = query.eq("stripe_customer_id", command.customerId);
  else return null;
  const found = await query.limit(1).maybeSingle();
  return found.data || null;
}

async function switchMonth3(env: Record<string, string>, billing: Record<string, unknown>, plan: string) {
  const key = env.STRIPE_SECRET_KEY;
  const priceId = priceIdFor(plan || nextPlanAfterIntro(billing), env);
  const subscriptionId = String(billing.stripe_subscription_id || "");
  if (!key || !priceId || !subscriptionId) return { ok: false, priceId: "" };
  const current = await fetch("https://api.stripe.com/v1/subscriptions/" + encodeURIComponent(subscriptionId), {
    headers: { Authorization: "Bearer " + key }
  });
  const subscription = await current.json().catch(() => ({}));
  const itemId = subscription.items && subscription.items.data && subscription.items.data[0] && subscription.items.data[0].id;
  if (!itemId) return { ok: false, priceId };
  const params = subscriptionPriceParams(priceId, plan === "share_10");
  params.set("items[0][id]", itemId);
  const response = await fetch("https://api.stripe.com/v1/subscriptions/" + encodeURIComponent(subscriptionId), {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded" },
    body: params
  });
  const payload = await response.json().catch(() => ({}));
  return { ok: Boolean(response.ok && payload.id), priceId };
}

async function reportShareFee(admin: ReturnType<typeof createClient>, env: Record<string, string>, billing: Record<string, unknown>) {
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
  const total = rows.reduce((sum: number, row: { amount_cents?: number }) => sum + (Number(row.amount_cents) || 0), 0);
  const fee = shareFeeCents(total);
  if (fee <= 0) {
    if (rows.length) {
      await admin.from("acq_realtor_sales").update({ reported_at: new Date().toISOString() }).in("id", rows.map((row: { id: string }) => row.id));
    }
    return;
  }
  const params = new URLSearchParams();
  params.set("event_name", meter);
  params.set("payload[stripe_customer_id]", String(billing.stripe_customer_id));
  params.set("payload[value]", String(fee));
  params.set("identifier", "realtor-share:" + billing.business_id + ":" + periodStart);
  const response = await fetch("https://api.stripe.com/v1/billing/meter_events", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded" },
    body: params
  });
  if (!response.ok) return;
  if (rows.length) {
    await admin.from("acq_realtor_sales").update({ reported_at: new Date().toISOString() }).in("id", rows.map((row: { id: string }) => row.id));
  }
}

function numberEnv(name: string, fallback: number) {
  const value = Number(Deno.env.get(name) || "");
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}
