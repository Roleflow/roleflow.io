// Dedicated Zernio API v2 publishing client for Instagram Trial Reels.
// The existing v1 DM and comment client in ig-gateway.js stays unchanged.

export const ZERNIO_V2_BASE = "https://api.zernio.com/v2";
export const TRIAL_GRADUATION = "SS_PERFORMANCE";

export function trialReelPayload(input) {
  const accountId = String((input && input.accountId) || "");
  const videoUrl = String((input && input.videoUrl) || "");
  const caption = String((input && input.caption) || "");
  const scheduledFor = String((input && input.scheduledFor) || "");
  const timezone = String((input && input.timezone) || "");
  if (!accountId) throw new Error("account required");
  if (!videoUrl) throw new Error("video required");
  if (!scheduledFor) throw new Error("schedule required");
  if (!timezone) throw new Error("timezone required");
  return {
    content: caption,
    mediaItems: [{ type: "video", url: videoUrl }],
    platforms: [
      {
        platform: "instagram",
        accountId,
        platformOptions: {
          shareToFeed: false,
          trialParams: { graduationStrategy: TRIAL_GRADUATION }
        }
      }
    ],
    scheduledFor,
    timezone
  };
}

export function idempotencyKey(jobId) {
  return "realtor-reel-" + String(jobId || "");
}

export async function createTrialReelPost(input) {
  const fetchImpl = input.fetchImpl || fetch;
  const apiKey = String(input.apiKey || "");
  if (!apiKey) return { ok: false, error: "publishing is not configured" };
  const body = trialReelPayload(input);
  const response = await fetchImpl(ZERNIO_V2_BASE + "/posts", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
      "Idempotency-Key": input.idempotencyKey || idempotencyKey(input.jobId)
    },
    body: JSON.stringify(body)
  });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 409 && /duplicate/i.test(String(payload.code || payload.error || ""))) {
    return { ok: true, replayed: true, postId: String(payload.id || payload.postId || ""), payload };
  }
  if (!response.ok && response.status !== 202) {
    return {
      ok: false,
      status: response.status,
      error: String(payload.message || payload.error || "publish failed").slice(0, 240),
      payload
    };
  }
  const postId = String(payload.id || (payload.post && payload.post.id) || payload.postId || "");
  return { ok: true, postId, status: response.status, payload };
}

export async function readAccountFollowers(input) {
  const fetchImpl = input.fetchImpl || fetch;
  const apiKey = String(input.apiKey || "");
  const accountId = String(input.accountId || "");
  if (!apiKey || !accountId) return { ok: false, followers: null };
  const urls = [
    ZERNIO_V2_BASE + "/accounts/" + encodeURIComponent(accountId),
    "https://zernio.com/api/v1/accounts/" + encodeURIComponent(accountId)
  ];
  for (const url of urls) {
    try {
      const response = await fetchImpl(url, { headers: { Authorization: "Bearer " + apiKey } });
      if (!response.ok) continue;
      const payload = await response.json().catch(() => ({}));
      return { ok: true, payload, url };
    } catch (_error) {
      // Try the next known account route.
    }
  }
  return { ok: false, followers: null };
}

export async function readBestTime(input) {
  const fetchImpl = input.fetchImpl || fetch;
  const apiKey = String(input.apiKey || "");
  const accountId = String(input.accountId || "");
  if (!apiKey || !accountId) return { ok: false, payload: null };
  const url = ZERNIO_V2_BASE + "/metrics/posts?accountId=" + encodeURIComponent(accountId) + "&groupBy=dayOfWeek,hour";
  try {
    const response = await fetchImpl(url, { headers: { Authorization: "Bearer " + apiKey } });
    if (!response.ok) return { ok: false, payload: null };
    return { ok: true, payload: await response.json().catch(() => ({})) };
  } catch (_error) {
    return { ok: false, payload: null };
  }
}
