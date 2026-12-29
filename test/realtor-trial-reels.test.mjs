import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { validateOnboarding } from "../account/realtor-onboarding/form-model.js";
import { qualifyFollowers, readFollowerCount, canScheduleTrialReel, TRIAL_REEL_MIN_FOLLOWERS } from "../supabase/functions/_shared/realtor-eligibility.js";
import { shouldEnqueueGeneration, nextDueAt, CADENCE_DAYS } from "../supabase/functions/_shared/realtor-cadence.js";
import { pickPeakHour, nextLocalSlot } from "../supabase/functions/_shared/realtor-peak-hour.js";
import { trialReelPayload, TRIAL_GRADUATION, ZERNIO_V2_BASE } from "../supabase/functions/_shared/zernio-v2-posts.js";
import { buildReelScript, localMarketSeed, marketKey } from "../supabase/functions/_shared/realtor-script.js";
import { localDiscoverySeed, seededCompetitors } from "../supabase/functions/_shared/realtor-discovery.js";
import { openJobStatuses } from "../supabase/functions/_shared/realtor-cadence.js";
import {
  attachRenderPatch,
  shouldAutoScheduleRendered,
  validateHostedVideoUrl,
  validateUploadMeta
} from "../supabase/functions/_shared/realtor-reel-video.js";
import { attachRenderedVideo, marketContext, scheduleRenderedJob, writeJobScript } from "../supabase/functions/_shared/realtor-reels-pipeline.js";
import { submitReelVideo } from "../acquire/realtor-reel-upload.js";
import { reelScriptsFromJob } from "../supabase/functions/_shared/realtor-geo-handoff.js";
import { connectQuery, REALTOR_IG_SCOPES, CORE_IG_SCOPES } from "../supabase/functions/_shared/ig-gateway.js";
import { renderRealtorReels } from "../acquire/realtor-pages.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

assert.equal(TRIAL_REEL_MIN_FOLLOWERS, 200);
assert.equal(qualifyFollowers(199).status, "ineligible_under_200_followers");
assert.equal(qualifyFollowers(199).eligible, false);
assert.equal(qualifyFollowers(200).status, "qualified");
assert.equal(qualifyFollowers(200).eligible, true);
assert.equal(qualifyFollowers(null).status, "followers_unknown");
assert.equal(readFollowerCount({ followersCount: 199 }), 199);
assert.equal(readFollowerCount({ account: { follower_count: 850 } }), 850);
assert.equal(canScheduleTrialReel({ followers: 150 }).ok, false);
assert.equal(canScheduleTrialReel({ followers: 150 }).reason, "ineligible_under_200_followers");
assert.equal(canScheduleTrialReel({ followers: 240, billingActive: true, instagramConnected: true }).ok, true);

const first = shouldEnqueueGeneration({
  eligibility: "qualified",
  billingActive: true,
  instagramConnected: true,
  jobs: [],
  nextDueAt: null
});
assert.equal(first.enqueue, true);
const replay = shouldEnqueueGeneration({
  eligibility: "qualified",
  billingActive: true,
  instagramConnected: true,
  jobs: [{ status: "queued" }],
  nextDueAt: nextDueAt(Date.now())
});
assert.equal(replay.enqueue, false);
assert.equal(replay.reason, "in_flight");
const waiting = shouldEnqueueGeneration({
  eligibility: "qualified",
  billingActive: true,
  instagramConnected: true,
  jobs: [{ status: "published" }],
  nextDueAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString()
});
assert.equal(waiting.enqueue, false);
assert.equal(waiting.reason, "cadence");
assert.equal(CADENCE_DAYS, 3);
const blocked = shouldEnqueueGeneration({
  eligibility: "ineligible_under_200_followers",
  jobs: [],
  nextDueAt: null
});
assert.equal(blocked.enqueue, false);

const sparse = pickPeakHour({ analytics: { data: [] }, timezone: "America/Phoenix", postCount: 1 });
assert.equal(sparse.source, "fallback");
assert.equal(sparse.hour, 12);
assert.equal(sparse.minute, 0);
const rich = pickPeakHour({
  timezone: "America/Phoenix",
  postCount: 12,
  analytics: { data: [{ hour: 19, engagement: 40, posts: 6 }, { hour: 12, engagement: 10, posts: 6 }] }
});
assert.equal(rich.source, "analytics");
assert.equal(rich.hour, 19);
const slot = nextLocalSlot({ hour: 12, minute: 0, timezone: "America/Phoenix" }, new Date("2026-12-28T10:00:00Z"));
assert.match(slot.scheduledFor, /T12:00:00$/);
assert.equal(slot.timezone, "America/Phoenix");

const payload = trialReelPayload({
  accountId: "acct_1",
  videoUrl: "https://cdn.example.com/reel.mp4",
  caption: "Comenta CASA",
  scheduledFor: "2026-12-29T12:00:00",
  timezone: "America/Phoenix"
});
assert.equal(ZERNIO_V2_BASE, "https://api.zernio.com/v2");
assert.equal(payload.platforms[0].platform, "instagram");
assert.equal(payload.platforms[0].platformOptions.trialParams.graduationStrategy, "SS_PERFORMANCE");
assert.equal(TRIAL_GRADUATION, "SS_PERFORMANCE");
assert.equal(payload.timezone, "America/Phoenix");
assert.equal(payload.scheduledFor, "2026-12-29T12:00:00");
assert.equal(payload.mediaItems[0].type, "video");

const script = buildReelScript({
  language: "es",
  county: "Maricopa",
  state: "AZ",
  role: "realtor",
  igHandle: "thegrimaldogroup",
  keyword: "CASA",
  sequence: 1
});
assert.equal(script.structure, "Hook -> Insight -> CTA");
assert.match(script.hook, /Maricopa|Phoenix|negocio|ocupado/i);
assert.doesNotMatch(script.insight, /Home in Five|FHA|loan officer|Realtor|real estate/i);
assert.match(script.cta, /CASA|GUIA/);
assert.equal(script.publishing.isTrialReel, true);
assert.equal(script.publishing.minFollowers, 200);
assert.equal(script.geoHandoff.faqs[0].questionEn.includes("Maricopa"), true);
const adapted = reelScriptsFromJob({ id: "job-1", business_id: "biz", script, geo_handoff: script.geoHandoff });
assert.equal(adapted[0].source, "reel_script");
assert.ok(adapted[0].question_en);
assert.ok(adapted[0].answer_en);

assert.equal(connectQuery({ profileId: "p", state: "s" }).scopes, CORE_IG_SCOPES);
assert.equal(connectQuery({ profileId: "p", state: "s", scopes: REALTOR_IG_SCOPES }).scopes, "messaging,comments,posting,analytics");

const structured = validateOnboarding({
  language: "es",
  role: "realtor",
  full_name: "Juan Grimaldo",
  company: "The Grimaldo Group",
  county: "Maricopa",
  state: "AZ",
  timezone: "America/Phoenix",
  website: "https://grimaldo.example",
  instagram: "@grimaldo",
  booking_link: "https://calendly.com/juan/intro"
});
assert.equal(structured.ok, true);
assert.equal(structured.answers.market, "Maricopa, AZ");

const migration = read("supabase/migrations/20261228140000_realtor_trial_reels.sql");
assert.match(migration, /NOT APPLIED/);
assert.match(migration, /realtor_competitors/);
assert.match(migration, /realtor_viral_references/);
assert.match(migration, /realtor_reel_jobs/);
assert.match(migration, /ineligible_under_200_followers/);
assert.match(migration, /interval '3 days'/);
assert.match(migration, /realtor_reels_enqueue_pipeline/);
assert.match(migration, /acq_can_read\(business_id\)/);
assert.match(migration, /20261228140000|realtor_trial_reels|Trial Reels pipeline/);
assert.match(read("supabase/functions/_shared/ig-gateway.js"), /API_BASE = "https:\/\/zernio.com\/api\/v1"/);
assert.match(read("supabase/functions/realtor-reels-tick/index.ts"), /realtor-reels-tick|tickWorkspace/);
assert.match(read("supabase/config.toml"), /\[functions\.realtor-reels-tick\]\nverify_jwt = false/);
assert.match(read("workers/realtor-reels-renderer/Dockerfile"), /realtor-reels-renderer/);
assert.match(read("account/realtor-onboarding/app.js"), /Connect Instagram|copy\.connect|copy\(\)\.connect/);
assert.doesNotMatch(read("acquire/realtor-pages.js"), /Zernio|Grok Bot/);
assert.doesNotMatch(read("account/realtor-onboarding/app.js"), /Zernio|Grok Bot/);
assert.doesNotMatch(read("account/realtor-onboarding/form-model.js"), /Zernio|Grok Bot/);

const fakeUi = {
  state: {
    language: "en",
    canEdit: true,
    businessId: "biz",
    realtorOnboarding: { market: "Maricopa, AZ", completed_at: "2026-12-28" },
    realtorPipeline: { eligibility: "ineligible_under_200_followers", followers_count: 120, automation_paused: false },
    realtorCompetitors: [],
    realtorViral: [],
    realtorJobs: [],
    ig: { status: "connected", username: "smallaccount" },
    supabase: { functions: { invoke: async () => ({ data: { ok: true } }) } }
  },
  el(tag, attrs, children) {
    return { tag, attrs: attrs || {}, children: children || [], append() {}, style: {} };
  },
  button(label) { return { label }; },
  toast() {}
};
const page = renderRealtorReels(fakeUi);
assert.equal(page.attrs.id, "realtor-reels");

const markets = [
  { county: "Los Angeles County", state: "CA", city: "Los Angeles", role: "realtor" },
  { county: "Miami-Dade", state: "FL", city: "Miami", role: "loan_officer" },
  { county: "Harris", state: "TX", city: "Houston", role: "realtor" },
  { county: "Cook", state: "IL", city: "Chicago", role: "roofing" },
  { county: "Hidalgo", state: "TX", city: "McAllen", role: "hvac" }
];
markets.forEach((row) => {
  ["en", "es"].forEach((language) => {
    const local = buildReelScript({ ...row, language, sequence: 2 });
    assert.equal(local.structure, "Hook -> Insight -> CTA");
    assert.match(local.hook, new RegExp(row.city, "i"));
    assert.match(local.insight, new RegExp(row.city, "i"));
    assert.match(local.cta, new RegExp(local.keyword));
    assert.equal(local.publishing.minFollowers, 200);
    assert.ok(local.geoHandoff.faqs[0].questionEn);
    assert.ok(local.geoHandoff.faqs[0].questionEs);
    assert.ok(local.geoHandoff.faqs[0].answerEn);
    assert.ok(local.geoHandoff.faqs[0].answerEs);
  });
  assert.equal(seededCompetitors(row.county, row.state, row.role).length, 0);
  const seed = localDiscoverySeed(row.county, row.state, row.role, row.city);
  assert.equal(seed.source, "local_market_fallback");
  assert.ok(seed.hashtags.some((tag) => tag.includes(row.city.replace(/\s+/g, ""))));
  assert.equal(localMarketSeed(row).place.includes(row.city), true);
});
const hvac = buildReelScript({ language: "es", county: "Hidalgo", state: "TX", city: "McAllen", role: "hvac" });
assert.equal(hvac.keyword, "CLIMA");
assert.match(hvac.voiceover, /McAllen/);
assert.doesNotMatch(hvac.voiceover, /Home in Five|FHA/);
const pool = buildReelScript({
  language: "en",
  county: "Orange",
  state: "CA",
  city: "Anaheim",
  role: "other",
  businessTypeOther: "Pool construction"
});
assert.match(pool.voiceover, /Pool construction/);
assert.match(pool.voiceover, /Anaheim/);
assert.doesNotMatch(pool.voiceover, /Home in Five/);
assert.equal(marketKey("Los Angeles County", "CA"), "los angeles|CA");
const fromSuccess = marketContext(
  { county: "Maricopa", state: "AZ", language: "en" },
  { target_county: "Harris", target_city: "Houston", role: "hvac", preferred_language: "es", full_name: "Maya Chen" },
  { username: "maya" }
);
assert.equal(fromSuccess.county, "Harris");
assert.equal(fromSuccess.city, "Houston");
assert.equal(fromSuccess.role, "hvac");
assert.equal(fromSuccess.language, "es");
assert.equal(openJobStatuses().includes("scripted"), true);

const httpUrl = validateHostedVideoUrl("http://cdn.example.com/reel.mp4");
assert.equal(httpUrl.ok, false);
assert.equal(httpUrl.reason, "https_required");
assert.equal(validateHostedVideoUrl("https://cdn.example.com/notes.txt").reason, "video_type");
assert.equal(validateHostedVideoUrl("javascript:alert(1)").ok, false);
const hosted = validateHostedVideoUrl("https://cdn.example.com/reels/launch.mov?token=1");
assert.equal(hosted.ok, true);
assert.equal(hosted.ext, "mov");
assert.equal(validateUploadMeta({ name: "clip.mp4", type: "video/mp4", size: 2048 }).ok, true);
assert.equal(validateUploadMeta({ name: "clip.mov", type: "video/quicktime", size: 2048 }).contentType, "video/quicktime");
assert.equal(validateUploadMeta({ name: "clip.txt", type: "text/plain", size: 20 }).reason, "video_type");
assert.equal(validateUploadMeta({ name: "clip.mp4", type: "video/mp4", size: 104857601 }).reason, "too_large");
assert.equal(validateUploadMeta({ name: "clip.mp4", type: "video/mp4", size: 0 }).reason, "empty_file");

const scriptedJob = {
  id: "11111111-1111-4111-8111-111111111111",
  business_id: "22222222-2222-4222-8222-222222222222",
  status: "scripted",
  script: { hook: "Hook", voiceover: "Hook insight cta", caption: "caption" },
  caption: "caption"
};
const moved = attachRenderPatch(scriptedJob, { url: hosted.url, path: "" });
assert.equal(moved.ok, true);
assert.equal(moved.from, "scripted");
assert.equal(moved.to, "rendered");
assert.equal(moved.patch.status, "rendered");
assert.equal(moved.patch.render_url, hosted.url);
assert.equal(attachRenderPatch({ ...scriptedJob, status: "rendered" }, { url: hosted.url }).reason, "not_scripted");
assert.equal(attachRenderPatch({ ...scriptedJob, script: {}, caption: "" }, { url: hosted.url }).reason, "missing_script");
assert.equal(shouldAutoScheduleRendered({ publishMode: "autopilot" }).schedule, true);
assert.equal(shouldAutoScheduleRendered({ publishMode: "approve_first" }).reason, "awaiting_approval");
assert.equal(shouldAutoScheduleRendered({ publishMode: "approve_first", approvedAt: "2026-12-28T12:00:00Z" }).schedule, true);

function memoryAdmin(job) {
  const store = { job: { ...job }, comments: 0 };
  function chain(done) {
    const query = {
      eq() { return query; },
      limit() { return query; },
      select() { return query; },
      maybeSingle: async () => done(),
      then(resolve, reject) { return Promise.resolve(done()).then(resolve, reject); }
    };
    return query;
  }
  return {
    store,
    from(table) {
      if (table === "acq_comment_ctas") {
        return {
          select() { return chain(() => ({ data: null, error: null })); },
          insert: async () => { store.comments += 1; return { error: null }; },
          update() { return chain(() => ({ error: null })); }
        };
      }
      if (table === "geo_pages") {
        return { select() { return chain(() => ({ data: [], error: null })); } };
      }
      return {
        select() { return chain(() => ({ data: store.job, error: null })); },
        update(patch) {
          return chain(() => {
            store.job = { ...store.job, ...patch };
            return { data: [store.job], error: null };
          });
        }
      };
    },
    storage: {
      from() {
        return {
          createSignedUrl: async (path) => ({ data: { signedUrl: "https://project.supabase.co/storage/v1/object/sign/realtor-reels/" + path + "?token=1" } }),
          createSignedUploadUrl: async (path) => ({ data: { path, token: "upload-token", signedUrl: "https://project.supabase.co/storage/v1/object/upload/sign/" + path } })
        };
      }
    }
  };
}

const writer = memoryAdmin({ id: "job-9", business_id: "biz-9", sequence: 1, status: "queued" });
const written = await writeJobScript(writer, writer.store.job, {
  language: "en",
  county: "Cook",
  city: "Chicago",
  state: "IL",
  role: "agency",
  name: "Ada Agency"
});
assert.match(written.hook, /Chicago/);
assert.equal(writer.store.job.status, "scripted");
assert.equal(writer.store.comments, 1);

const biz = scriptedJob.business_id;
const jobId = scriptedJob.id;
const attacher = memoryAdmin(scriptedJob);
const rejectedUrl = await attachRenderedVideo(attacher, { businessId: biz, jobId, videoUrl: "http://cdn.example.com/reel.mp4" });
assert.equal(rejectedUrl.reason, "https_required");
assert.equal(attacher.store.job.status, "scripted");
const foreign = await attachRenderedVideo(attacher, { businessId: biz, jobId, storagePath: "other-business/" + jobId + ".mp4" });
assert.equal(foreign.reason, "invalid_path");
const attached = await attachRenderedVideo(attacher, { businessId: biz, jobId, videoUrl: "https://cdn.example.com/houston.mp4" });
assert.equal(attached.ok, true);
assert.equal(attached.from, "scripted");
assert.equal(attached.to, "rendered");
assert.equal(attacher.store.job.status, "rendered");
assert.equal(attacher.store.job.render_url, "https://cdn.example.com/houston.mp4");

const uploadJob = memoryAdmin({ ...scriptedJob, status: "scripted" });
const fromStorage = await attachRenderedVideo(uploadJob, {
  businessId: biz,
  jobId,
  storagePath: biz + "/" + jobId + ".mov"
});
assert.equal(fromStorage.ok, true);
assert.match(fromStorage.render_url, /supabase\.co\/storage/);
assert.equal(uploadJob.store.job.status, "rendered");

const gated = memoryAdmin({ ...scriptedJob, status: "rendered", render_url: "https://cdn.example.com/houston.mp4" });
const under = await scheduleRenderedJob(gated, gated.store.job, { followers: 150, billingActive: true, instagramConnected: true, publishMode: "autopilot" }, {});
assert.equal(under.ok, false);
assert.equal(under.reason, "ineligible_under_200_followers");
assert.equal(gated.store.job.status, "failed");
const held = memoryAdmin({ ...scriptedJob, status: "rendered", render_url: "https://cdn.example.com/houston.mp4", approved_at: null });
const waitingApproval = await scheduleRenderedJob(held, held.store.job, {
  followers: 840,
  billingActive: true,
  instagramConnected: true,
  publishMode: "approve_first"
}, {});
assert.equal(waitingApproval.reason, "awaiting_approval");
assert.equal(held.store.job.status, "rendered");

const calls = [];
const pasted = await submitReelVideo({
  supabase: {
    functions: { invoke: async (_name, opts) => { calls.push(opts.body); return { data: { ok: true, status: "rendered" } }; } }
  },
  businessId: biz,
  jobId,
  videoUrl: "https://cdn.example.com/reel.mp4",
  language: "en"
});
assert.equal(pasted.ok, true);
assert.equal(calls[0].action, "attach_render");
assert.equal(calls[0].video_url, "https://cdn.example.com/reel.mp4");
const badFile = await submitReelVideo({
  supabase: { functions: { invoke: async () => { throw new Error("should not upload"); } } },
  businessId: biz,
  jobId,
  file: { name: "notes.txt", type: "text/plain", size: 40 },
  language: "es"
});
assert.equal(badFile.ok, false);
assert.match(badFile.error, /mp4|mov/i);
const uploaded = [];
const fileResult = await submitReelVideo({
  supabase: {
    functions: {
      invoke: async (_name, opts) => {
        uploaded.push(opts.body);
        if (opts.body.action === "prepare_upload") {
          return { data: { ok: true, path: biz + "/" + jobId + ".mp4", token: "tok", signedUrl: "https://example.com/upload" } };
        }
        return { data: { ok: true, status: "rendered" } };
      }
    },
    storage: { from() { return { uploadToSignedUrl: async () => ({ error: null }) }; } }
  },
  businessId: biz,
  jobId,
  file: { name: "finished.mp4", type: "video/mp4", size: 4096 },
  language: "en"
});
assert.equal(fileResult.status, "rendered");
assert.equal(uploaded[0].action, "prepare_upload");
assert.equal(uploaded[0].content_type, "video/mp4");
assert.equal(uploaded[1].action, "attach_render");
assert.equal(uploaded[1].storage_path, biz + "/" + jobId + ".mp4");

function recordingUi(job) {
  function el(tag, attrs, children) {
    const node = { tag, attrs: attrs || {}, children: [], style: {}, append(child) { if (child) node.children.push(child); } };
    (children || []).forEach((child) => { if (child) node.children.push(child); });
    return node;
  }
  return {
    state: {
      language: "en",
      canEdit: true,
      businessId: biz,
      realtorOnboarding: null,
      realtorSuccess: { target_city: "Houston", target_county: "Harris" },
      realtorPipeline: { eligibility: "qualified", followers_count: 840, publish_mode: "autopilot" },
      realtorCompetitors: [],
      realtorViral: [],
      realtorJobs: [job],
      ig: { status: "connected", username: "houstonhomes" },
      supabase: { functions: { invoke: async () => ({ data: { ok: true } }) } }
    },
    el,
    button(label, _click, type) { return el("button", { type: type || "button", text: label }); },
    toast() {}
  };
}
const panel = renderRealtorReels(recordingUi(scriptedJob));
const flat = JSON.stringify(panel);
assert.match(flat, /reel-attach/);
assert.match(flat, /reel-file-/);
assert.match(flat, /Houston, Harris/);
assert.match(flat, /Upload video/);
assert.match(read("account/realtor-lo/app.js"), /submitReelVideo/);
assert.match(read("account/realtor-lo/app.js"), /realtor-lo-reels/);
assert.match(read("supabase/functions/realtor-reels/index.ts"), /attach_render|prepare_upload/);
const renderMigration = read("supabase/migrations/20261228210000_realtor_reels_scripted_render.sql");
assert.match(renderMigration, /scripted/);
assert.match(renderMigration, /approve_first/);
assert.match(renderMigration, /video\/quicktime/);
assert.match(renderMigration, /realtor_reels_storage_insert/);
assert.match(renderMigration, /acq_can_edit/);
assert.match(read("supabase/functions/_shared/realtor-reels-pipeline.js"), /status: "scripted"/);
assert.doesNotMatch(read("acquire/realtor-pages.js") + read("account/realtor-lo/app.js") + read("acquire/realtor-reel-upload.js"), /Zernio|Grok Bot|BabyLoveGrowth|Valiant/i);

console.log("realtor trial reels tests passed");
