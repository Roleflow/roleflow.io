import { canScheduleTrialReel, qualifyFollowers, readFollowerCount } from "./realtor-eligibility.js";
import { shouldEnqueueGeneration, shouldRunDiscovery } from "./realtor-cadence.js";
import { createDiscoveryProvider } from "./realtor-discovery.js";
import { buildReelScript, dmTextForKeyword } from "./realtor-script.js";
import { geoHandoffFromScript } from "./realtor-geo-handoff.js";
import { nextLocalSlot, pickPeakHour } from "./realtor-peak-hour.js";
import {
  attachRenderPatch,
  canAttachRender,
  isOwnedStoragePath,
  normalizePublishMode,
  shouldAutoScheduleRendered,
  storageObjectPath,
  validateHostedVideoUrl,
  validateUploadMeta
} from "./realtor-reel-video.js";
import {
  createTrialReelPost,
  idempotencyKey,
  readAccountFollowers,
  readBestTime
} from "./zernio-v2-posts.js";

export async function refreshEligibility(admin, input) {
  const account = await readAccountFollowers({
    apiKey: input.apiKey,
    accountId: input.accountId,
    fetchImpl: input.fetchImpl
  });
  const followers = account.ok ? readFollowerCount(account.payload) : null;
  const gate = qualifyFollowers(followers);
  await admin.rpc("realtor_reels_set_eligibility", {
    p_business: input.businessId,
    p_followers: gate.followers,
    p_status: gate.status
  });
  return gate;
}

export async function runDiscovery(admin, input) {
  const provider = createDiscoveryProvider(input.env || {}, input.fetchImpl);
  await admin.from("realtor_reel_pipeline").update({
    discovery_status: "running",
    updated_at: new Date().toISOString()
  }).eq("business_id", input.businessId);

  const competitors = await provider.discoverCompetitors(input);
  await admin.from("realtor_competitors").delete().eq("business_id", input.businessId);
  if (competitors.length) {
    await admin.from("realtor_competitors").insert(competitors.map((row, index) => ({
      business_id: input.businessId,
      county: input.county || "",
      state: input.state || "",
      role: input.role === "loan_officer" ? "loan_officer" : "realtor",
      handle: String(row.handle || "").replace(/^@/, "").toLowerCase(),
      display_name: row.display_name || row.handle || "",
      followers_count: row.followers_count ?? null,
      source: row.source || "hashtag_discovery",
      rank: index + 1
    })));
  }
  const stored = await admin.from("realtor_competitors").select("id, handle").eq("business_id", input.businessId);
  const reels = await provider.mineReels({ ...input, competitors: stored.data || competitors });
  await admin.from("realtor_viral_references").delete().eq("business_id", input.businessId);
  if (reels.length) {
    const byHandle = new Map((stored.data || []).map((row) => [row.handle, row.id]));
    await admin.from("realtor_viral_references").insert(reels.map((row) => ({
      business_id: input.businessId,
      competitor_id: byHandle.get(String(row.competitor_handle || "").toLowerCase()) || null,
      competitor_handle: row.competitor_handle || "",
      permalink: row.permalink || "",
      caption: String(row.caption || "").slice(0, 2000),
      views: row.views || 0,
      likes: row.likes || 0,
      comments: row.comments || 0,
      comment_like_ratio: row.comment_like_ratio || 0,
      hook: row.hook || "",
      topic: row.topic || "",
      cta: row.cta || "",
      score: row.score || 0
    })));
  }
  await admin.from("realtor_reel_pipeline").update({
    discovery_status: "ready",
    last_discovery_at: new Date().toISOString(),
    last_error: "",
    updated_at: new Date().toISOString()
  }).eq("business_id", input.businessId);
  return { competitors: competitors.length, reels: reels.length };
}

export function marketContext(onboarding, success, ig) {
  const board = onboarding || {};
  const row = success || {};
  const preferred = row.preferred_language;
  const language = preferred === "en" || preferred === "es"
    ? preferred
    : (board.language === "en" ? "en" : "es");
  return {
    language,
    county: row.target_county || board.county || "",
    city: row.target_city || "",
    state: board.state || "",
    role: row.role || board.role || "realtor",
    businessTypeOther: row.business_type_other || "",
    name: row.full_name || board.full_name || "",
    timezone: board.timezone || "America/Chicago",
    igHandle: (ig && ig.username) || board.instagram || ""
  };
}

export async function writeJobScript(admin, job, context) {
  const script = buildReelScript({
    language: context.language,
    county: context.county,
    city: context.city,
    state: context.state,
    role: context.role,
    businessTypeOther: context.businessTypeOther,
    name: context.name,
    igHandle: context.igHandle,
    sequence: job.sequence
  });
  await syncCommentCta(admin, job.business_id, script, context);
  await admin.from("realtor_reel_jobs").update({
    status: "scripted",
    script,
    geo_handoff: geoHandoffFromScript(script),
    caption: script.caption,
    dm_keyword: script.keyword,
    timezone: context.timezone || job.timezone || "",
    last_error: "",
    updated_at: new Date().toISOString()
  }).eq("id", job.id);
  await maybeWriteGeoFaqs(admin, job.business_id, job.id, script);
  return script;
}

async function syncCommentCta(admin, businessId, script, context) {
  const existing = await admin.from("acq_comment_ctas")
    .select("id, keyword")
    .eq("business_id", businessId)
    .eq("keyword", script.keyword)
    .maybeSingle();
  const dm = dmTextForKeyword(script.keyword, script.language, context.county, context.city, context.state);
  if (existing.data && existing.data.id) {
    await admin.from("acq_comment_ctas").update({ dm_text: dm, match_mode: "contains" }).eq("id", existing.data.id);
    return;
  }
  await admin.from("acq_comment_ctas").insert({
    business_id: businessId,
    keyword: script.keyword,
    match_mode: "contains",
    dm_text: dm,
    reply_to_comments: true
  });
}

async function maybeWriteGeoFaqs(admin, businessId, jobId, script) {
  const pages = await admin.from("geo_pages").select("id").eq("business_id", businessId).limit(1);
  if (pages.error || !pages.data || !pages.data[0]) return;
  const pageId = pages.data[0].id;
  const faqs = (script.geoHandoff && script.geoHandoff.faqs) || [];
  for (const faq of faqs) {
    if (!faq.questionEn || !faq.answerEn) continue;
    await admin.from("geo_faq_items").insert({
      page_id: pageId,
      business_id: businessId,
      question_en: faq.questionEn,
      answer_en: faq.answerEn,
      question_es: faq.questionEs || faq.questionEn,
      answer_es: faq.answerEs || faq.answerEn,
      source: "reel_script",
      reel_script_id: String(jobId)
    });
  }
}

export async function attachRenderedVideo(admin, input) {
  const jobId = String((input && input.jobId) || "");
  const businessId = String((input && input.businessId) || "");
  const listed = await admin.from("realtor_reel_jobs").select("*").eq("id", jobId).eq("business_id", businessId).maybeSingle();
  const job = listed.data;
  const gate = canAttachRender(job);
  if (!gate.ok) return gate;
  let url = "";
  let path = "";
  if (input.videoUrl) {
    const valid = validateHostedVideoUrl(input.videoUrl);
    if (!valid.ok) return valid;
    url = valid.url;
  } else if (input.storagePath) {
    if (!isOwnedStoragePath(businessId, jobId, input.storagePath)) return { ok: false, reason: "invalid_path" };
    const signed = await admin.storage.from("realtor-reels").createSignedUrl(input.storagePath, 60 * 60 * 24 * 7);
    if (!signed || signed.error || !signed.data || !signed.data.signedUrl) return { ok: false, reason: "upload_missing" };
    url = signed.data.signedUrl;
    path = input.storagePath;
  } else {
    return { ok: false, reason: "missing_url" };
  }
  const next = attachRenderPatch(job, { url, path, now: (input && input.now) || new Date().toISOString() });
  if (!next.ok) return next;
  const saved = await admin.from("realtor_reel_jobs").update(next.patch).eq("id", job.id).eq("business_id", businessId).eq("status", job.status);
  if (saved.error) return { ok: false, reason: "save_failed", error: saved.error.message || "save failed" };
  return { ok: true, status: "rendered", render_url: url, render_path: path, from: next.from, to: next.to };
}

export async function prepareReelUpload(admin, input) {
  const jobId = String((input && input.jobId) || "");
  const businessId = String((input && input.businessId) || "");
  const listed = await admin.from("realtor_reel_jobs").select("*").eq("id", jobId).eq("business_id", businessId).maybeSingle();
  const job = listed.data;
  const gate = canAttachRender(job);
  if (!gate.ok) return gate;
  const meta = validateUploadMeta({
    name: input.filename,
    type: input.contentType,
    size: input.size
  });
  if (!meta.ok) return meta;
  const path = storageObjectPath(businessId, jobId, meta.ext);
  const signed = await admin.storage.from("realtor-reels").createSignedUploadUrl(path, { upsert: true });
  if (!signed || signed.error || !signed.data) return { ok: false, reason: "upload_unavailable" };
  return {
    ok: true,
    path,
    token: signed.data.token || "",
    signedUrl: signed.data.signedUrl || signed.data.signed_url || "",
    contentType: meta.contentType
  };
}

export async function scheduleRenderedJob(admin, job, context, input) {
  const auto = shouldAutoScheduleRendered({
    publishMode: context.publishMode,
    approvedAt: job.approved_at
  });
  if (!auto.schedule) return { ok: false, reason: auto.reason };
  const gate = canScheduleTrialReel({
    followers: context.followers,
    paused: context.paused,
    billingActive: context.billingActive,
    instagramConnected: context.instagramConnected
  });
  if (!gate.ok) {
    await admin.from("realtor_reel_jobs").update({
      status: gate.reason === "ineligible_under_200_followers" ? "failed" : job.status,
      last_error: gate.reason,
      updated_at: new Date().toISOString()
    }).eq("id", job.id);
    return { ok: false, reason: gate.reason };
  }
  const analytics = await readBestTime({
    apiKey: input.apiKey,
    accountId: context.accountId,
    fetchImpl: input.fetchImpl
  });
  const peak = pickPeakHour({
    analytics: analytics.payload,
    timezone: context.timezone,
    postCount: analytics.payload && analytics.payload.postCount
  });
  const slot = nextLocalSlot(peak, input.now || new Date());
  const videoUrl = job.render_url || input.videoUrl;
  if (!videoUrl) return { ok: false, reason: "missing_render" };
  const posted = await createTrialReelPost({
    apiKey: input.apiKey,
    accountId: context.accountId,
    videoUrl,
    caption: job.caption || (job.script && job.script.caption) || "",
    scheduledFor: slot.scheduledFor,
    timezone: slot.timezone,
    jobId: job.id,
    idempotencyKey: job.idempotency_key || idempotencyKey(job.id),
    fetchImpl: input.fetchImpl
  });
  if (!posted.ok) {
    await admin.from("realtor_reel_jobs").update({
      status: "failed",
      last_error: posted.error || "publish failed",
      attempts: (job.attempts || 0) + 1,
      updated_at: new Date().toISOString()
    }).eq("id", job.id);
    return posted;
  }
  await admin.from("realtor_reel_jobs").update({
    status: "scheduled",
    scheduled_local: slot.scheduledFor,
    scheduled_for: slot.at,
    peak_hour: peak.hour,
    peak_minute: peak.minute,
    timezone: slot.timezone,
    zernio_post_id: posted.postId || "",
    idempotency_key: job.idempotency_key || idempotencyKey(job.id),
    last_error: "",
    updated_at: new Date().toISOString()
  }).eq("id", job.id);
  await admin.from("realtor_reel_pipeline").update({
    peak_hour: peak.hour,
    peak_minute: peak.minute,
    peak_source: peak.source,
    updated_at: new Date().toISOString()
  }).eq("business_id", job.business_id);
  return { ok: true, postId: posted.postId, slot, peak };
}

export async function tickWorkspace(admin, businessId, input) {
  const workspace = await admin.from("acq_workspaces").select("id, product_module").eq("id", businessId).maybeSingle();
  if (!workspace.data) return { skipped: "module" };
  const realtorModule = workspace.data.product_module === "realtor_lo";
  const onboarding = await admin.from("acq_realtor_onboarding").select("*").eq("business_id", businessId).maybeSingle();
  const success = await admin.from("realtor_lo_success").select("target_county, target_city, role, business_type_other, preferred_language, full_name").eq("business_id", businessId).maybeSingle();
  const pipeline = await admin.from("realtor_reel_pipeline").select("*").eq("business_id", businessId).maybeSingle();
  const ig = await admin.from("ig_gateway_accounts").select("account_id, username, status").eq("business_id", businessId).maybeSingle();
  const billing = await admin.from("acq_workspace_billing").select("billing_status, grace_until, current_period_end, cancel_at_period_end").eq("business_id", businessId).maybeSingle();
  const jobs = await admin.from("realtor_reel_jobs").select("*").eq("business_id", businessId).order("created_at", { ascending: false });
  const pipe = pipeline.data || {};
  const connected = ig.data && ig.data.status === "connected";

  if (connected && ig.data.account_id && input.apiKey) {
    await refreshEligibility(admin, {
      businessId,
      accountId: ig.data.account_id,
      apiKey: input.apiKey,
      fetchImpl: input.fetchImpl
    });
  }

  const fresh = await admin.from("realtor_reel_pipeline").select("*").eq("business_id", businessId).maybeSingle();
  const state = fresh.data || pipe;
  if (shouldRunDiscovery({
    eligibility: state.eligibility,
    instagramConnected: connected,
    discoveryStatus: state.discovery_status,
    competitorCount: 0
  }) || state.discovery_status === "queued") {
    const market = marketContext(onboarding.data, success.data, ig.data);
    await runDiscovery(admin, {
      businessId,
      county: market.county,
      city: market.city,
      state: market.state,
      role: market.role,
      ownHandle: market.igHandle,
      accountId: ig.data && ig.data.account_id,
      apiKey: input.apiKey,
      env: input.env,
      fetchImpl: input.fetchImpl
    });
  }

  const billingActive = realtorModule
    ? Boolean(billing.data && ["active", "trialing", "past_due", "grace"].includes(billing.data.billing_status))
    : true;
  const enqueue = shouldEnqueueGeneration({
    paused: state.automation_paused,
    eligibility: state.eligibility,
    billingActive,
    instagramConnected: connected,
    jobs: jobs.data || [],
    nextDueAt: state.next_reel_due_at,
    nowMs: Date.now()
  });
  if (enqueue.enqueue) {
    await admin.rpc("realtor_reels_enqueue_pipeline", { p_business: businessId });
  }

  const market = marketContext(onboarding.data, success.data, ig.data);
  const queued = await admin.from("realtor_reel_jobs").select("*").eq("business_id", businessId).eq("status", "queued");
  for (const job of queued.data || []) {
    await writeJobScript(admin, job, {
      ...market,
      timezone: market.timezone || job.timezone || "America/Chicago"
    });
  }

  const rendered = await admin.from("realtor_reel_jobs").select("*").eq("business_id", businessId).eq("status", "rendered");
  for (const job of rendered.data || []) {
    await scheduleRenderedJob(admin, job, {
      followers: state.followers_count,
      paused: state.automation_paused,
      billingActive,
      instagramConnected: connected,
      accountId: ig.data && ig.data.account_id,
      timezone: market.timezone || job.timezone || "America/Chicago",
      publishMode: normalizePublishMode(state.publish_mode)
    }, input);
  }

  const due = await admin.from("realtor_reel_jobs")
    .select("id")
    .eq("business_id", businessId)
    .eq("status", "scheduled")
    .lte("scheduled_for", new Date().toISOString());
  for (const job of due.data || []) {
    await admin.from("realtor_reel_jobs").update({
      status: "published",
      updated_at: new Date().toISOString()
    }).eq("id", job.id);
  }
  return { ok: true };
}
