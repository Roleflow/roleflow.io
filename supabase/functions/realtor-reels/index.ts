// Client actions for the Realtor/LO Reels dashboard. The browser never sees a
// vendor name. Eligibility re-check reads the connected Instagram account.

import { adminClient, cors, json, loadGatewayConfig, userClientFrom } from "../_shared/gateway-http.js";
import { attachRenderedVideo, prepareReelUpload, refreshEligibility } from "../_shared/realtor-reels-pipeline.js";
import { eligibilityNotice } from "../_shared/realtor-eligibility.js";
import { normalizePublishMode, videoErrorMessage } from "../_shared/realtor-reel-video.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Use POST." });
  const userClient = userClientFrom(req);
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json(401, { error: "Sign in required." });
  let body: {
    business_id?: string;
    action?: string;
    job_id?: string;
    paused?: boolean;
    language?: string;
    video_url?: string;
    storage_path?: string;
    filename?: string;
    content_type?: string;
    size?: number;
    publish_mode?: string;
  } = {};
  try { body = await req.json(); } catch (_error) { body = {}; }
  const businessId = String(body.business_id || "");
  if (!UUID.test(businessId)) return json(400, { error: "That business was not found." });
  const allowed = await userClient.rpc("acq_can_edit", { p_workspace: businessId });
  if (allowed.error || allowed.data !== true) return json(403, { error: "You can't edit this business." });
  const admin = adminClient();
  const action = String(body.action || "recheck");
  if (action === "recheck") {
    const ig = await admin.from("ig_gateway_accounts").select("account_id, status").eq("business_id", businessId).maybeSingle();
    if (!ig.data || ig.data.status !== "connected" || !ig.data.account_id) {
      return json(200, { ok: false, error: "Connect Instagram to check eligibility." });
    }
    const config = await loadGatewayConfig(admin);
    const gate = await refreshEligibility(admin, {
      businessId,
      accountId: ig.data.account_id,
      apiKey: config.apiKey,
      fetchImpl: fetch
    });
    return json(200, {
      ok: true,
      eligibility: gate.status,
      followers: gate.followers,
      notice: eligibilityNotice(gate.status, body.language === "es" ? "es" : "en")
    });
  }
  if (action === "pause" || action === "resume") {
    const saved = await userClient.rpc("realtor_reels_set_paused", {
      p_business: businessId,
      p_paused: action === "pause"
    });
    if (saved.error) return json(200, { ok: false, error: "Could not update automation." });
    return json(200, { ok: true, paused: action === "pause" });
  }
  if (action === "skip") {
    const jobId = String(body.job_id || "");
    if (!UUID.test(jobId)) return json(400, { error: "That Reel was not found." });
    const saved = await userClient.rpc("realtor_reels_skip_job", { p_business: businessId, p_job: jobId });
    if (saved.error) return json(200, { ok: false, error: "Could not skip that Reel." });
    return json(200, { ok: true });
  }
  const language = body.language === "es" ? "es" : "en";
  if (action === "prepare_upload" || action === "attach_render" || action === "approve") {
    const jobId = String(body.job_id || "");
    if (!UUID.test(jobId)) return json(400, { error: "That Reel was not found." });
    if (action === "prepare_upload") {
      const prepared = await prepareReelUpload(admin, {
        businessId,
        jobId,
        filename: body.filename,
        contentType: body.content_type,
        size: body.size
      });
      if (!prepared.ok) return json(200, { ok: false, error: videoErrorMessage(prepared.reason, language) });
      return json(200, prepared);
    }
    if (action === "approve") {
      const approved = await admin.from("realtor_reel_jobs").update({
        approved_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }).eq("id", jobId).eq("business_id", businessId).eq("status", "rendered").select("id");
      if (!approved.data || !approved.data.length) {
        return json(200, { ok: false, error: language === "es" ? "Ese Reel no está listo para aprobar." : "That Reel is not ready to approve." });
      }
      return json(200, { ok: true });
    }
    const attached = await attachRenderedVideo(admin, {
      businessId,
      jobId,
      videoUrl: body.video_url,
      storagePath: body.storage_path
    });
    if (!attached.ok) return json(200, { ok: false, error: videoErrorMessage(attached.reason, language) });
    return json(200, { ok: true, status: "rendered" });
  }
  if (action === "set_mode") {
    const mode = normalizePublishMode(body.publish_mode);
    const saved = await admin.from("realtor_reel_pipeline").upsert({
      business_id: businessId,
      publish_mode: mode,
      updated_at: new Date().toISOString()
    }, { onConflict: "business_id" });
    if (saved.error) return json(200, { ok: false, error: language === "es" ? "No se pudo guardar el modo." : "Could not save that mode." });
    return json(200, { ok: true, publish_mode: mode });
  }
  return json(400, { error: "Unknown action." });
});
