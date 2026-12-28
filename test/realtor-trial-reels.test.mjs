import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { validateOnboarding } from "../account/realtor-onboarding/form-model.js";
import { qualifyFollowers, readFollowerCount, canScheduleTrialReel, TRIAL_REEL_MIN_FOLLOWERS } from "../supabase/functions/_shared/realtor-eligibility.js";
import { shouldEnqueueGeneration, nextDueAt, CADENCE_DAYS } from "../supabase/functions/_shared/realtor-cadence.js";
import { pickPeakHour, nextLocalSlot } from "../supabase/functions/_shared/realtor-peak-hour.js";
import { trialReelPayload, TRIAL_GRADUATION, ZERNIO_V2_BASE } from "../supabase/functions/_shared/zernio-v2-posts.js";
import { buildReelScript } from "../supabase/functions/_shared/realtor-script.js";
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
assert.match(script.hook, /renta/i);
assert.match(script.insight, /Home in Five/);
assert.match(script.cta, /CASA/);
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
  timezone: "America/Phoenix"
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
assert.match(read("account/realtor-onboarding/app.js"), /Connect Instagram|copy.connect/);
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

console.log("realtor trial reels tests passed");
