// Stripe webhook for realtor_lo checkout, failed payments, and cancellations.
// verify_jwt is off. The signature is checked with STRIPE_WEBHOOK_SECRET
// or REALTOR_LO_STRIPE_WEBHOOK_SECRET. Replays of the same event id are no-ops.
// This function writes realtor_lo_success only. It does not change Outreacher machines.

import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { verifyStripeSignature } from "../_shared/outreacher-stripe.js";
import { billingPatch, interpretRealtorLoEvent } from "../_shared/realtor-lo-billing.js";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, stripe-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { ok: false, error: "POST required." });
  const secret = Deno.env.get("REALTOR_LO_STRIPE_WEBHOOK_SECRET") || Deno.env.get("STRIPE_WEBHOOK_SECRET") || "";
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
  const noted = await admin.rpc("realtor_lo_note_stripe_event", { p_event_id: event.id, p_type: event.type });
  if (noted.error) return json(500, { ok: false, error: "The event could not be recorded." });
  if (noted.data !== true) return json(200, { ok: true, duplicate: true });
  const command = interpretRealtorLoEvent(event);
  if (command.kind === "ignore") return json(200, { ok: true, ignored: true, reason: command.reason });
  const row = await loadSuccess(admin, command);
  const nowIso = new Date().toISOString();
  if (command.kind === "checkout") {
    const businessId = row?.business_id || await resolveBusiness(admin, command);
    if (!businessId) return json(200, { ok: true, ignored: true, reason: "no_workspace" });
    const patch = billingPatch(command, nowIso) || {};
    const saved = await admin.from("realtor_lo_success").upsert({
      business_id: businessId,
      module: "realtor_lo",
      ...patch
    }, { onConflict: "business_id" });
    if (saved.error) return json(500, { ok: false, error: "The onboarding record could not be saved." });
    return json(200, { ok: true, kind: "checkout", business_id: businessId });
  }
  if (!row) return json(200, { ok: true, ignored: true, reason: "unknown_subscription" });
  const patch = billingPatch(command, nowIso);
  if (!patch) return json(200, { ok: true, ignored: true });
  const updated = await admin.from("realtor_lo_success").update(patch).eq("business_id", row.business_id);
  if (updated.error) return json(500, { ok: false, error: "The billing status could not be saved." });
  return json(200, { ok: true, kind: command.kind, business_id: row.business_id });
});

async function loadSuccess(admin: ReturnType<typeof createClient>, command: { businessId?: string; subscriptionId?: string; customerId?: string }) {
  if (command.businessId) {
    const byBusiness = await admin.from("realtor_lo_success").select("business_id").eq("business_id", command.businessId).maybeSingle();
    if (byBusiness.data) return byBusiness.data;
  }
  if (command.subscriptionId) {
    const bySub = await admin.from("realtor_lo_success").select("business_id").eq("stripe_subscription_id", command.subscriptionId).maybeSingle();
    if (bySub.data) return bySub.data;
  }
  if (command.customerId) {
    const byCustomer = await admin.from("realtor_lo_success").select("business_id").eq("stripe_customer_id", command.customerId).maybeSingle();
    if (byCustomer.data) return byCustomer.data;
  }
  return null;
}

async function resolveBusiness(admin: ReturnType<typeof createClient>, command: { businessId?: string; email?: string }) {
  if (command.businessId) {
    const workspace = await admin.from("acq_workspaces").select("id").eq("id", command.businessId).maybeSingle();
    if (workspace.data) return workspace.data.id;
  }
  const email = String(command.email || "").trim().toLowerCase();
  if (!email) return "";
  const profile = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (!profile.data) return "";
  const workspace = await admin.from("acq_workspaces").select("id").eq("owner_id", profile.data.id).order("created_at", { ascending: true }).limit(1).maybeSingle();
  return workspace.data ? workspace.data.id : "";
}
