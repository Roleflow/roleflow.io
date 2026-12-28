// Public plan checkout. verify_jwt is off so the pricing page can open a session
// without a signed-in user. Status never calls the payment processor.
// This change does not deploy the function.

import { checkoutAvailable, checkoutSessionParams, planKey, priceIdForPlan } from "../_shared/plan-pricing.js";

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
    STRIPE_PLAN_397_PRICE_ID: Deno.env.get("STRIPE_PLAN_397_PRICE_ID") || "",
    STRIPE_PLAN_497_PRICE_ID: Deno.env.get("STRIPE_PLAN_497_PRICE_ID") || "",
    STRIPE_PLAN_797_PRICE_ID: Deno.env.get("STRIPE_PLAN_797_PRICE_ID") || ""
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { ok: false, error: "POST required." });
  let body: { action?: string; plan?: string } = {};
  try { body = await req.json(); } catch { body = {}; }
  const secret = Deno.env.get("STRIPE_SECRET_KEY") || "";
  const env = envMap();
  if (body.action === "status") {
    return json(200, {
      available: {
        starter: checkoutAvailable({ secret, priceId: priceIdForPlan("starter", env) }),
        growth: checkoutAvailable({ secret, priceId: priceIdForPlan("growth", env) }),
        county: checkoutAvailable({ secret, priceId: priceIdForPlan("county", env) })
      }
    });
  }
  const plan = planKey(body.plan);
  if (!plan) return json(400, { ok: false, error: "Choose a plan." });
  const priceId = priceIdForPlan(plan, env);
  const origin = Deno.env.get("PLAN_SITE_ORIGIN") || "https://www.roleflow.io";
  const session = checkoutSessionParams({ plan, priceId, origin });
  if (!secret || !session.ok) {
    return json(200, { ok: false, error: "Checkout is not available right now. Apply on the site or contact Roleflow." });
  }
  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: "Bearer " + secret, "Content-Type": "application/x-www-form-urlencoded" },
    body: session.params
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.url) return json(502, { ok: false, error: "Checkout could not be opened." });
  return json(200, { ok: true, url: payload.url });
});
