// Coalesce a lead's rapid Instagram DMs into one setter turn.
// Consecutive inbound messages from the same thread wait for a short quiet
// window. Only the latest inbound message plans the reply, using every
// unanswered lead message since our last outbound. A newer inbound supersedes
// any still-pending plan or scheduled bubble (including later 10–20 s parts).
// Already-sent bubbles stay sent. Comment replies, follow-ups, and human
// inbox sends are left alone.

export const BURST_QUIET_MS = 3500;
export const BURST_POLL_MS = 250;
export const BURST_MAX_WAIT_MS = 10000;
export const BURST_MESSAGE_LIMIT = 20;
export const SUPERSEDED_REASON = "Superseded by a newer message from this lead.";

const clip = (value, max) => String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);

export function isLeadDm(row) {
  if (!row) return false;
  const inbound = row.direction ? row.direction === "in" : row.role === "user";
  if (!inbound) return false;
  return String(row.kind || "text") !== "comment";
}

export function coalesceBurst(messages) {
  const texts = [];
  for (const row of messages || []) {
    const text = clip(row && (row.body || row.text), 1000);
    if (text) texts.push(text);
  }
  return texts.join("\n").slice(0, 4000);
}

export function pickLatestInbound(messages) {
  const rows = (messages || []).filter(isLeadDm);
  if (!rows.length) return null;
  return rows.slice().sort((left, right) => {
    const delta = Date.parse(right.created_at || right.sent_at || 0) - Date.parse(left.created_at || left.sent_at || 0);
    if (delta) return delta;
    return String(right.id || "").localeCompare(String(left.id || ""));
  })[0];
}

export function unansweredInbound(messages, lastOutboundAt) {
  const cutoff = Date.parse(lastOutboundAt || "");
  return (messages || []).filter(isLeadDm).filter((row) => {
    if (!Number.isFinite(cutoff)) return true;
    const at = Date.parse(row.created_at || row.sent_at || "");
    return !Number.isFinite(at) || at > cutoff;
  }).sort((left, right) => {
    const delta = Date.parse(left.created_at || left.sent_at || 0) - Date.parse(right.created_at || right.sent_at || 0);
    if (delta) return delta;
    return String(left.id || "").localeCompare(String(right.id || ""));
  }).slice(-BURST_MESSAGE_LIMIT);
}

export function jobOwnsTurn({ inboundMid, latestMid }) {
  const job = String(inboundMid || "").trim();
  const latest = String(latestMid || "").trim();
  if (!job || !latest) return true;
  return job === latest;
}

export function burstQuietLeftMs({ latestAt, now, quietMs }) {
  const at = Date.parse(latestAt || "");
  const clock = Number(now);
  if (!Number.isFinite(at) || !Number.isFinite(clock)) return 0;
  return Math.max(0, (Number(quietMs) || BURST_QUIET_MS) - (clock - at));
}

export function isSetterReplyRow(row) {
  if (!row || row.kind !== "reply") return false;
  const payload = row.payload && typeof row.payload === "object" ? row.payload : {};
  const eventKind = String(payload.eventKind || payload.event_kind || "message");
  return eventKind === "message";
}

export function isSupersedableReply(row) {
  return Boolean(row && row.status === "pending" && isSetterReplyRow(row));
}

export function replyIsStale({ inboundMid, latestMid, latestAt, rowCreatedAt }) {
  if (!jobOwnsTurn({ inboundMid, latestMid })) return true;
  if (String(inboundMid || "").trim()) return false;
  const latest = Date.parse(latestAt || "");
  const created = Date.parse(rowCreatedAt || "");
  return Number.isFinite(latest) && Number.isFinite(created) && latest > created + 50;
}

export function stampInboundMid(payload, inboundMid) {
  const next = payload && typeof payload === "object" ? { ...payload } : {};
  const mid = String(inboundMid || "").trim();
  if (mid) next.inboundMid = mid;
  return next;
}

async function rows(query) {
  const found = await query;
  if (!found || found.error) return [];
  return found.data || [];
}

export async function loadLatestInbound(db, businessId, threadId) {
  if (!db || !businessId || !threadId) return null;
  const found = await db.from("ig_messages")
    .select("id, meta_mid, body, created_at, kind, direction")
    .eq("business_id", businessId)
    .eq("thread_id", threadId)
    .eq("direction", "in")
    .neq("kind", "comment")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!found || found.error) return null;
  return found.data || null;
}

export async function loadUnansweredBurst(db, businessId, threadId) {
  if (!db || !businessId || !threadId) return [];
  const lastOut = await db.from("ig_messages")
    .select("created_at")
    .eq("business_id", businessId)
    .eq("thread_id", threadId)
    .eq("direction", "out")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const inbound = await rows(db.from("ig_messages")
    .select("id, meta_mid, body, created_at, kind, direction")
    .eq("business_id", businessId)
    .eq("thread_id", threadId)
    .eq("direction", "in")
    .neq("kind", "comment")
    .order("created_at", { ascending: true })
    .limit(BURST_MESSAGE_LIMIT));
  return unansweredInbound(inbound, lastOut && lastOut.data && lastOut.data.created_at);
}

export async function waitForBurstTurn(db, input) {
  const opts = input || {};
  const sleep = typeof opts.sleep === "function" ? opts.sleep : (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const now = typeof opts.now === "function" ? opts.now : () => Date.now();
  const inboundMid = String(opts.inboundMid || "").trim();
  if (!opts.threadId || !inboundMid) {
    return { action: "plan", text: "", messages: [], latest: null };
  }
  const started = now();
  while (true) {
    const latest = await loadLatestInbound(db, opts.businessId, opts.threadId);
    if (!jobOwnsTurn({ inboundMid, latestMid: latest && latest.meta_mid })) {
      return { action: "supersede", latest };
    }
    const clock = now();
    const quietLeft = burstQuietLeftMs({ latestAt: latest && latest.created_at, now: clock });
    const maxLeft = BURST_MAX_WAIT_MS - (clock - started);
    if (quietLeft <= 0 || maxLeft <= 0) {
      const messages = await loadUnansweredBurst(db, opts.businessId, opts.threadId);
      return { action: "plan", text: coalesceBurst(messages), messages, latest };
    }
    await sleep(Math.min(BURST_POLL_MS, quietLeft, Math.max(0, maxLeft)));
  }
}

export async function stillOwnsBurstTurn(db, { businessId, threadId, inboundMid }) {
  const latest = await loadLatestInbound(db, businessId, threadId);
  return jobOwnsTurn({ inboundMid, latestMid: latest && latest.meta_mid });
}

export async function supersedeThreadReplies(db, { businessId, threadId, keepId }) {
  if (!db || !businessId || !threadId) return 0;
  const pending = await rows(db.from("ig_outbox")
    .select("id, kind, status, payload")
    .eq("business_id", businessId)
    .eq("thread_id", threadId)
    .eq("status", "pending")
    .eq("kind", "reply"));
  let cancelled = 0;
  for (const row of pending) {
    if (keepId && row.id === keepId) continue;
    if (!isSupersedableReply(row)) continue;
    const written = await db.from("ig_outbox")
      .update({ status: "blocked", last_error: SUPERSEDED_REASON })
      .eq("id", row.id)
      .eq("status", "pending");
    if (!written || !written.error) cancelled += 1;
  }
  return cancelled;
}

export async function replySuperseded(db, row) {
  if (!isSetterReplyRow(row) || !row.thread_id) return false;
  const latest = await loadLatestInbound(db, row.business_id, row.thread_id);
  if (!latest) return false;
  const payload = row.payload && typeof row.payload === "object" ? row.payload : {};
  return replyIsStale({
    inboundMid: payload.inboundMid,
    latestMid: latest.meta_mid,
    latestAt: latest.created_at,
    rowCreatedAt: row.created_at
  });
}

export async function blockSupersededReply(db, row, fromStatus) {
  if (!db || !row || !row.id) return;
  await db.from("ig_outbox")
    .update({ status: "blocked", last_error: SUPERSEDED_REASON })
    .eq("id", row.id)
    .eq("status", fromStatus || row.status || "pending");
  if (row.thread_id) {
    await supersedeThreadReplies(db, { businessId: row.business_id, threadId: row.thread_id, keepId: null });
  }
}
