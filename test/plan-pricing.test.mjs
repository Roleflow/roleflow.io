import assert from "node:assert/strict";
import fs from "node:fs";
import {
  PLAN_ENV,
  checkoutAvailable,
  checkoutSessionParams,
  planKey,
  priceIdForPlan
} from "../supabase/functions/_shared/plan-pricing.js";

assert.equal(planKey("Growth"), "growth");
assert.equal(planKey("nope"), "");
assert.equal(priceIdForPlan("starter", { STRIPE_PLAN_397_PRICE_ID: " price_397 " }), "price_397");
assert.equal(checkoutAvailable({ secret: "", priceId: "price_397" }), false);
assert.equal(checkoutAvailable({ secret: "sk_test", priceId: "" }), false);
assert.equal(checkoutAvailable({ secret: "sk_test", priceId: "price_397" }), true);

const session = checkoutSessionParams({
  plan: "growth",
  priceId: "price_497",
  origin: "https://www.roleflow.io"
});
assert.equal(session.ok, true);
assert.equal(session.params.get("mode"), "subscription");
assert.equal(session.params.get("line_items[0][price]"), "price_497");
assert.equal(session.params.get("success_url"), "https://www.roleflow.io/pricing/?checkout=success");
assert.equal(session.params.get("subscription_data[trial_period_days]"), "3");
assert.equal(session.params.get("allow_promotion_codes"), "true");
assert.equal(checkoutSessionParams({ plan: "starter", priceId: "price_397", origin: "https://www.roleflow.io" }).params.get("subscription_data[trial_period_days]"), "3");
assert.equal(checkoutSessionParams({ plan: "county", priceId: "price_797" }).params.get("subscription_data[trial_period_days]"), null);
assert.equal(checkoutSessionParams({ plan: "growth", priceId: "" }).ok, false);

assert.equal(PLAN_ENV.starter, "STRIPE_PLAN_397_PRICE_ID");
assert.equal(PLAN_ENV.growth, "STRIPE_PLAN_497_PRICE_ID");
assert.equal(PLAN_ENV.county, "STRIPE_PLAN_797_PRICE_ID");

const checkout = fs.readFileSync(new URL("../supabase/functions/plan-checkout/index.ts", import.meta.url), "utf8");
assert.match(checkout, /STRIPE_PLAN_397_PRICE_ID/);
assert.match(checkout, /STRIPE_PLAN_497_PRICE_ID/);
assert.match(checkout, /STRIPE_PLAN_797_PRICE_ID/);
assert.match(checkout, /api.stripe.com/);

console.log("plan pricing tests passed");
