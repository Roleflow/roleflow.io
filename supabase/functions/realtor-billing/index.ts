// Realtor/LO Stripe webhook. verify_jwt is off. The signature is checked with
// STRIPE_REALTOR_WEBHOOK_SECRET, falling back to STRIPE_WEBHOOK_SECRET.
// Paid Payment Links and Checkout Sessions provision the auth user, the
// realtor_lo workspace, and the onboarding magic link. Replays of the same
// event id are no-ops. Outreacher events are ignored. This change does not
// deploy the function.

import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { handleRealtorBilling } from "../_shared/realtor-billing-handler.js";

Deno.serve((req) => handleRealtorBilling(req, {
  getEnv: (name) => Deno.env.get(name) || "",
  createAdmin: () => createClient(
    Deno.env.get("SUPABASE_URL") || "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
    { auth: { persistSession: false, autoRefreshToken: false } }
  ),
  fetch: globalThis.fetch.bind(globalThis),
  now: () => Date.now()
}));
