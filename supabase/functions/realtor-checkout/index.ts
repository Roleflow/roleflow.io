// Realtor/LO Checkout, Customer Portal, and plan switches.
// verify_jwt is off so the public signup page can ask whether checkout is configured.
// Checkout, portal, and plan switches still require the caller's user JWT.
// This change does not deploy the function.

import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import {
  checkoutAvailable,
  checkoutSessionParams,
  normalizeIntroPlan,
  normalizeMonth3,
  priceIdFor
} from "../_shared/realtor-plan.js";
import { portalSessionParams, subscriptionPriceParams } from "../_shared/realtor-stripe.js";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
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
    STRIPE_REALTOR_SHARE_10_PRICE_ID: Deno.env.get("STRIPE_REALTOR_SHARE_10_PRICE_ID") || ""
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { ok: false, error: "POST required." });
  let body: { action?: string; intro_plan?: string; month3_option?: string; business_id?: string; plan?: string } = {};
  try { body = await req.json(); } catch { body = {}; }
  const env = envMap();
  if (body.action === "status") {
    return json(200, { available: checkoutAvailable(env) });
  }

  const userClient = createClient(Deno.env.get("SUPABASE_URL") || "", Deno.env.get("SUPABASE_ANON_KEY") || "", {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const user = await userClient.auth.getUser();
  if (!user.data.user) return json(401, { ok: false, error: "Sign in again." });

  const key = env.STRIPE_SECRET_KEY;
  const origin = Deno.env.get("REALTOR_SITE_ORIGIN") || Deno.env.get("OUTREACH_SITE_ORIGIN") || "https://www.roleflow.io";
  const admin = createClient(Deno.env.get("SUPABASE_URL") || "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "", {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  if (body.action === "portal") return openPortal(admin, userClient, key, origin, String(body.business_id || ""), user.data.user.id);
  if (body.action === "switch") return switchPlan(admin, userClient, key, env, String(body.business_id || ""), String(body.plan || ""), user.data.user.id);

  const intro = normalizeIntroPlan(body.intro_plan);
  const month3 = normalizeMonth3(body.month3_option);
  const priceId = priceIdFor(intro, env);
  const session = checkoutSessionParams({
    introPlan: intro,
    month3Option: month3,
    userId: user.data.user.id,
    email: user.data.user.email || "",
    origin,
    priceId
  });
  if (!key || !session.ok) return json(200, { ok: false, error: "Checkout is not available right now. Contact Roleflow support." });
  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded" },
    body: session.params
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.url) return json(502, { ok: false, error: "Checkout could not be opened." });
  return json(200, { ok: true, url: payload.url });
});

async function ownedBilling(admin: ReturnType<typeof createClient>, userClient: ReturnType<typeof createClient>, businessId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(businessId)) return { error: json(400, { ok: false, error: "Choose a business." }) };
  const allowed = await userClient.rpc("acq_can_edit", { p_workspace: businessId });
  if (allowed.error || allowed.data !== true) return { error: json(403, { ok: false, error: "You cannot change billing for this business." }) };
  const workspace = await admin.from("acq_workspaces").select("id, product_module").eq("id", businessId).maybeSingle();
  if (!workspace.data || workspace.data.product_module !== "realtor_lo") {
    return { error: json(404, { ok: false, error: "This business is not on the Realtor/LO plan." }) };
  }
  const billing = await admin.from("acq_workspace_billing").select("*").eq("business_id", businessId).maybeSingle();
  if (billing.error || !billing.data) return { error: json(404, { ok: false, error: "Billing is not on file yet." }) };
  return { billing: billing.data };
}

async function openPortal(
  admin: ReturnType<typeof createClient>,
  userClient: ReturnType<typeof createClient>,
  key: string,
  origin: string,
  businessId: string,
  _userId: string
) {
  const loaded = await ownedBilling(admin, userClient, businessId);
  if (loaded.error) return loaded.error;
  if (!key || !loaded.billing.stripe_customer_id) return json(503, { ok: false, error: "The billing portal is not available right now." });
  const response = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded" },
    body: portalSessionParams({ customerId: loaded.billing.stripe_customer_id, origin })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.url) return json(502, { ok: false, error: "The billing portal could not be opened." });
  return json(200, { ok: true, url: payload.url });
}

async function switchPlan(
  admin: ReturnType<typeof createClient>,
  userClient: ReturnType<typeof createClient>,
  key: string,
  env: Record<string, string>,
  businessId: string,
  plan: string,
  _userId: string
) {
  const loaded = await ownedBilling(admin, userClient, businessId);
  if (loaded.error) return loaded.error;
  const next = plan === "intro_497" || plan === "intro_397" || plan === "flat_797" || plan === "share_10" ? plan : "";
  const priceId = priceIdFor(next, env);
  if (!key || !priceId || !loaded.billing.stripe_subscription_id) {
    return json(503, { ok: false, error: "The plan could not be changed. Contact Roleflow support." });
  }
  const current = await fetch("https://api.stripe.com/v1/subscriptions/" + encodeURIComponent(loaded.billing.stripe_subscription_id), {
    headers: { Authorization: "Bearer " + key }
  });
  const subscription = await current.json().catch(() => ({}));
  const itemId = subscription.items && subscription.items.data && subscription.items.data[0] && subscription.items.data[0].id;
  if (!itemId) return json(502, { ok: false, error: "The plan could not be changed." });
  const params = subscriptionPriceParams(priceId, next === "share_10");
  params.set("items[0][id]", itemId);
  const response = await fetch("https://api.stripe.com/v1/subscriptions/" + encodeURIComponent(loaded.billing.stripe_subscription_id), {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded" },
    body: params
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.id) return json(502, { ok: false, error: "The plan could not be changed." });
  const patch: Record<string, unknown> = {
    stripe_price_id: priceId,
    active_plan: next,
    updated_at: new Date().toISOString()
  };
  if (next === "intro_397" || next === "intro_497") patch.intro_plan = next;
  if (next === "flat_797" || next === "share_10") {
    patch.month3_option = next;
    patch.transition_state = "month3";
    patch.month3_transition_at = new Date().toISOString();
  }
  await admin.from("acq_workspace_billing").update(patch).eq("business_id", businessId);
  return json(200, { ok: true, plan: next });
}
