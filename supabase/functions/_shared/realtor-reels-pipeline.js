import { canScheduleTrialReel, qualifyFollowers, readFollowerCount } from "./realtor-eligibility.js";
import { shouldEnqueueGeneration, shouldRunDiscovery } from "./realtor-cadence.js";
import { createDiscoveryProvider } from "./realtor-discovery.js";
import { buildReelScript, dmTextForKeyword } from "./realtor-script.js";
import { geoHandoffFromScript } from "./realtor-geo-handoff.js";
import { nextLocalSlot, pickPeakHour } from "./realtor-peak-hour.js";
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

export async function writeJobScript(admin, job, context) {
  const script = buildReelScript({
    language: context.language,
    county: context.county,
    state: context.state,
    role: context.role,
    name: context.name,
    igHandle: context.igHandle,
    sequence: job.sequence
  });
  await syncCommentCta(admin, job.business_id, script, context);
  await admin.from("realtor_reel_jobs").update({
    status: "rendering",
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
  const dm = dmTextForKeyword(script.keyword, script.language, context.county);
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

export async function scheduleRenderedJob(admin, job, context, input) {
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
  if (!workspace.data || workspace.data.product_module !== "realtor_lo") return { skipped: "module" };
  const onboarding = await admin.from("acq_realtor_onboarding").select("*").eq("business_id", businessId).maybeSingle();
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
    await runDiscovery(admin, {
      businessId,
      county: onboarding.data && onboarding.data.county,
      state: onboarding.data && onboarding.data.state,
      role: onboarding.data && onboarding.data.role,
      ownHandle: (ig.data && ig.data.username) || (onboarding.data && onboarding.data.instagram),
      accountId: ig.data && ig.data.account_id,
      apiKey: input.apiKey,
      env: input.env,
      fetchImpl: input.fetchImpl
    });
  }

  const billingActive = billing.data && ["active", "trialing", "past_due", "grace"].includes(billing.data.billing_status);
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

  const queued = await admin.from("realtor_reel_jobs").select("*").eq("business_id", businessId).eq("status", "queued");
  for (const job of queued.data || []) {
    await writeJobScript(admin, job, {
      language: onboarding.data && onboarding.data.language,
      county: onboarding.data && onboarding.data.county,
      state: onboarding.data && onboarding.data.state,
      role: onboarding.data && onboarding.data.role,
      name: onboarding.data && onboarding.data.full_name,
      igHandle: (ig.data && ig.data.username) || (onboarding.data && onboarding.data.instagram),
      timezone: (onboarding.data && onboarding.data.timezone) || "America/Chicago"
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
      timezone: (onboarding.data && onboarding.data.timezone) || job.timezone || "America/Chicago"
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
