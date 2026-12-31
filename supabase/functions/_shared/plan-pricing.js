// Public Roleflow plans. Price IDs stay in the function environment.
// Checkout stays inert until STRIPE_SECRET_KEY and the matching price id are set.

export const PLAN_PRICE_COPY = {
  starter: "$397/mo Content + DM SDR Agent",
  growth: "$497/mo Content + DM SDR Agent + Local GEO",
  county: "$797/mo or 10% of website sales, only on $497/mo after Top-5"
};

export const PLAN_ENV = {
  starter: "STRIPE_PLAN_397_PRICE_ID",
  growth: "STRIPE_PLAN_497_PRICE_ID",
  county: "STRIPE_PLAN_797_PRICE_ID"
};

export function planKey(value) {
  const key = String(value || "").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(PLAN_ENV, key) ? key : "";
}

export function priceIdForPlan(plan, env) {
  const key = planKey(plan);
  if (!key) return "";
  return String((env && env[PLAN_ENV[key]]) || "").trim();
}

export function checkoutAvailable({ secret, priceId }) {
  return Boolean(String(secret || "").trim() && String(priceId || "").trim());
}

export function checkoutSessionParams({ plan, priceId, origin }) {
  const key = planKey(plan);
  const price = String(priceId || "").trim();
  const site = String(origin || "https://www.roleflow.io").replace(/\/$/, "");
  if (!key || !price) return { ok: false };
  const params = new URLSearchParams();
  params.set("mode", "subscription");
  params.set("success_url", site + "/pricing/?checkout=success");
  params.set("cancel_url", site + "/pricing/?checkout=cancel");
  params.set("line_items[0][price]", price);
  params.set("line_items[0][quantity]", "1");
  params.set("metadata[plan]", key);
  params.set("metadata[source]", "plan_checkout");
  params.set("metadata[product_module]", "realtor_lo");
  params.set("subscription_data[metadata][plan]", key);
  params.set("subscription_data[metadata][source]", "plan_checkout");
  params.set("subscription_data[metadata][product_module]", "realtor_lo");
  if (key === "starter" || key === "growth") {
    params.set("subscription_data[trial_period_days]", "3");
  }
  params.set("allow_promotion_codes", "true");
  return { ok: true, params, plan: key };
}
