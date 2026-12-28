// One new Trial Reel every 3 days per qualified realtor_lo workspace.
// Saving onboarding more than once must not enqueue a second first Reel.

export const CADENCE_DAYS = 3;
export const CADENCE_MS = CADENCE_DAYS * 24 * 60 * 60 * 1000;

export function nextDueAt(fromMs, days = CADENCE_DAYS) {
  const start = Number(fromMs);
  const base = Number.isFinite(start) ? start : Date.now();
  return new Date(base + days * 24 * 60 * 60 * 1000).toISOString();
}

export function isDue(nextDue, nowMs = Date.now()) {
  if (!nextDue) return true;
  const due = Date.parse(nextDue);
  if (!Number.isFinite(due)) return true;
  return nowMs >= due;
}

export function openJobStatuses() {
  return ["queued", "scripting", "scripted", "rendering", "rendered", "scheduled"];
}

export function shouldEnqueueGeneration(input) {
  const row = input || {};
  if (row.paused) return { enqueue: false, reason: "paused" };
  if (row.eligibility !== "qualified") return { enqueue: false, reason: row.eligibility || "pending" };
  if (row.billingActive === false) return { enqueue: false, reason: "billing" };
  if (row.instagramConnected === false) return { enqueue: false, reason: "instagram" };
  const open = Array.isArray(row.jobs) ? row.jobs.filter((job) => openJobStatuses().includes(job.status)) : [];
  if (open.length) return { enqueue: false, reason: "in_flight" };
  if (!isDue(row.nextDueAt, row.nowMs)) return { enqueue: false, reason: "cadence" };
  return { enqueue: true, reason: "" };
}

export function discoveryKey(businessId, county, state, role) {
  return [businessId, String(county || "").toLowerCase(), String(state || "").toUpperCase(), String(role || "realtor")]
    .join(":");
}

export function shouldRunDiscovery(input) {
  const row = input || {};
  if (row.eligibility !== "qualified") return false;
  if (row.instagramConnected === false) return false;
  if (row.discoveryStatus === "running") return false;
  if (row.discoveryStatus === "ready" && row.competitorCount >= 1 && !row.force) return false;
  return true;
}
