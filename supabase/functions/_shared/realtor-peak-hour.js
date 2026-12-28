// Peak local posting hour. Prefer account analytics when enough posts exist;
// otherwise use a Latino Realtor / loan officer local-time fallback.

export const FALLBACK_HOURS = [
  { hour: 12, minute: 0, label: "12:00" },
  { hour: 18, minute: 30, label: "18:30" }
];

export const MIN_ANALYTICS_POSTS = 8;

export function parseBestTimeRows(payload) {
  const body = payload && typeof payload === "object" ? payload : {};
  const rows = Array.isArray(body.data) ? body.data
    : Array.isArray(body.rows) ? body.rows
    : Array.isArray(body.hours) ? body.hours
    : Array.isArray(payload) ? payload
    : [];
  return rows.map((row) => {
    const hour = Number(row.hour ?? row.hourOfDay ?? row.localHour);
    const score = Number(row.engagement ?? row.score ?? row.value ?? row.avgEngagement ?? 0);
    const posts = Number(row.posts ?? row.postCount ?? row.count ?? 0);
    return {
      hour: Number.isFinite(hour) ? hour : null,
      score: Number.isFinite(score) ? score : 0,
      posts: Number.isFinite(posts) ? posts : 0,
      dayOfWeek: row.dayOfWeek ?? row.day ?? null
    };
  }).filter((row) => row.hour != null && row.hour >= 0 && row.hour <= 23);
}

export function analyticsAreSufficient(rows, totalPosts) {
  const posts = Number(totalPosts);
  if (Number.isFinite(posts) && posts >= MIN_ANALYTICS_POSTS) return true;
  const counted = (rows || []).reduce((sum, row) => sum + (row.posts || 0), 0);
  return counted >= MIN_ANALYTICS_POSTS;
}

export function pickPeakHour(input) {
  const rows = parseBestTimeRows(input && input.analytics);
  const timezone = String((input && input.timezone) || "America/Chicago");
  if (analyticsAreSufficient(rows, input && input.postCount) && rows.length) {
    const best = rows.slice().sort((a, b) => b.score - a.score || b.posts - a.posts)[0];
    return {
      hour: best.hour,
      minute: 0,
      timezone,
      source: "analytics",
      label: String(best.hour).padStart(2, "0") + ":00"
    };
  }
  const fallback = (input && input.preferEvening) ? FALLBACK_HOURS[1] : FALLBACK_HOURS[0];
  return {
    hour: fallback.hour,
    minute: fallback.minute,
    timezone,
    source: "fallback",
    label: fallback.label
  };
}

export function zonedParts(date, timezone) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((part) => [part.type, part.value]));
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: Number(parts.hour),
    minute: Number(parts.minute)
  };
}

export function nextLocalSlot(peak, now = new Date()) {
  const timezone = peak.timezone || "America/Chicago";
  const targetHour = Number(peak.hour);
  const targetMinute = Number(peak.minute) || 0;
  for (let dayOffset = 0; dayOffset < 4; dayOffset += 1) {
    const probe = new Date(now.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    const local = zonedParts(probe, timezone);
    const stamp = local.year + "-" + local.month + "-" + local.day
      + "T" + String(targetHour).padStart(2, "0") + ":" + String(targetMinute).padStart(2, "0") + ":00";
    const utcGuess = Date.parse(stamp + "Z");
    // Walk nearby UTC instants until the zoned clock matches the target wall time.
    for (let delta = -14; delta <= 14; delta += 1) {
      const candidate = new Date(utcGuess + delta * 60 * 60 * 1000);
      const parts = zonedParts(candidate, timezone);
      if (
        parts.year === local.year && parts.month === local.month && parts.day === local.day
        && parts.hour === targetHour && parts.minute === targetMinute
      ) {
        if (candidate.getTime() > now.getTime() + 15 * 60 * 1000) {
          return { scheduledFor: stamp, timezone, at: candidate.toISOString() };
        }
        break;
      }
    }
  }
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const local = zonedParts(tomorrow, timezone);
  const stamp = local.year + "-" + local.month + "-" + local.day
    + "T" + String(targetHour).padStart(2, "0") + ":" + String(targetMinute).padStart(2, "0") + ":00";
  return { scheduledFor: stamp, timezone, at: tomorrow.toISOString() };
}
