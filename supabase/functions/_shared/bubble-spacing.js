// Spacing between the messages of one setter reply.
// A reply split into several Instagram messages goes out with a random 10 to 20
// second gap between consecutive messages (a fresh uniform draw per gap). The
// first message keeps the business's own reply delay. Typing (1.5 to 6 seconds)
// runs inside the gap, just before each message, so the gap stays 10 to 20 s.
//
// Every message after the first is its own outbox row:
//   payload.replyOf  id of the first message's outbox row
//   payload.part     1, 2, ... (the first message is part 0)
//   payload.parts    how many messages the reply has
//   payload.gapMs    gap after the previous message, in ms
//   payload.prevSentAt  when the previous message went out, if known at queue time
// A sent row gets payload.sentAt. Before a later message is sent, the previous
// one must be sent and its gap must have passed; otherwise the row waits. If the
// previous one failed or was blocked, the rest of the reply is not sent, so a
// reply never arrives out of order or with a hole in the middle.

import { textLeadMs, typingLeadMs } from "./typing-plan.js";

export const BUBBLE_GAP_MIN_MS = 10000;
export const BUBBLE_GAP_MAX_MS = 20000;
// How soon a waiting message looks again when the previous one is still going out.
export const BUBBLE_RECHECK_MS = 3000;
// A sender may start this much early (clock and query jitter).
export const BUBBLE_EARLY_OK_MS = 250;
export const EARLIER_NOT_SENT = "An earlier message in this reply was not sent.";
// A previous message stuck "running" this long past its due time died mid-send;
// the rest of that reply is dropped rather than sent out of context.
export const BUBBLE_GIVE_UP_MS = 10 * 60 * 1000;

export function bubbleGapMs(random) {
  const draw = Number((typeof random === "function" ? random : Math.random)());
  const unit = Number.isFinite(draw) ? Math.min(1, Math.max(0, draw)) : 0.5;
  return Math.round(BUBBLE_GAP_MIN_MS + unit * (BUBBLE_GAP_MAX_MS - BUBBLE_GAP_MIN_MS));
}

export function clampGapMs(value) {
  const gap = Number(value);
  if (!Number.isFinite(gap)) return BUBBLE_GAP_MIN_MS;
  return Math.min(BUBBLE_GAP_MAX_MS, Math.max(BUBBLE_GAP_MIN_MS, Math.round(gap)));
}

export function partKey(replyOf, part) {
  return String(replyOf) + ":part:" + part;
}

// Payload fields for message `part` of a reply with `parts` messages.
export function partFields(replyOf, part, parts, gapMs, prevSentAt) {
  const fields = { replyOf: String(replyOf), part, parts };
  if (part > 0) fields.gapMs = clampGapMs(gapMs);
  if (part > 0 && Number.isFinite(prevSentAt)) fields.prevSentAt = new Date(prevSentAt).toISOString();
  return fields;
}

export function isLaterPart(row) {
  const payload = row && row.payload && typeof row.payload === "object" ? row.payload : {};
  return Boolean(payload.replyOf) && Number(payload.part) >= 1;
}

// When typing should start so the message lands `gapMs` after `sentAtMs`.
export function runAtAfter(sentAtMs, gapMs, text) {
  return sentAtMs + clampGapMs(gapMs) - textLeadMs(text);
}

// Planned typing-start times for messages 1..n-1, given when message 0 is due
// to land. Index 0 of the result is message 1.
export function plannedRunAts(firstSendAtMs, texts, gaps) {
  const out = [];
  let landsAt = firstSendAtMs;
  for (let index = 1; index < (texts || []).length; index += 1) {
    landsAt += clampGapMs(gaps[index]);
    out.push(landsAt - textLeadMs(texts[index]));
  }
  return out;
}

// One draw per gap; index 0 (the first message) has no gap.
export function drawGaps(count, random) {
  const gaps = [];
  for (let index = 0; index < count; index += 1) gaps.push(index === 0 ? 0 : bubbleGapMs(random));
  return gaps;
}

// Decide whether `row` may go out now, given the previous message's outbox row.
// { action: "send" } | { action: "hold", runAt } | { action: "stop", reason }
export function bubbleTurn(row, previous, now) {
  if (!isLaterPart(row)) return { action: "send" };
  if (!previous) return { action: "send" };
  const status = String(previous.status || "");
  const prevDue = Date.parse(previous.run_at || "");
  if (status === "pending") {
    // Not sent yet: look again once it is due (or shortly, if it is overdue).
    const next = Number.isFinite(prevDue) ? Math.max(prevDue + clampGapMs(row.payload.gapMs) - typingLeadMs(row), now + BUBBLE_RECHECK_MS) : now + BUBBLE_RECHECK_MS;
    return { action: "hold", runAt: next };
  }
  if (status === "running") {
    // Going out right now. A send that has been "running" for ten minutes died.
    if (Number.isFinite(prevDue) && now - prevDue > BUBBLE_GIVE_UP_MS) return { action: "stop", reason: EARLIER_NOT_SENT };
    return { action: "hold", runAt: now + BUBBLE_RECHECK_MS };
  }
  if (status !== "done") return { action: "stop", reason: EARLIER_NOT_SENT };
  const payload = row.payload;
  const prevPayload = previous.payload && typeof previous.payload === "object" ? previous.payload : {};
  let sentAt = Date.parse(prevPayload.sentAt || "");
  if (!Number.isFinite(sentAt)) sentAt = Date.parse(payload.prevSentAt || "");
  if (!Number.isFinite(sentAt)) return { action: "send" };
  const startAt = sentAt + clampGapMs(payload.gapMs) - typingLeadMs(row);
  if (now + BUBBLE_EARLY_OK_MS < startAt) return { action: "hold", runAt: startAt };
  return { action: "send" };
}

// The payload written back when a row is sent.
export function sentPayload(payload, sentAtMs, messageId) {
  const next = { ...(payload && typeof payload === "object" ? payload : {}), sentAt: new Date(sentAtMs).toISOString() };
  const id = String(messageId || "").trim();
  if (id) next.sentMessageId = id;
  return next;
}

async function previousRow(db, row) {
  const payload = row.payload;
  const part = Number(payload.part);
  const query = db.from("ig_outbox").select("id, status, payload, run_at").eq("business_id", row.business_id);
  const found = part === 1
    ? await query.eq("id", payload.replyOf).maybeSingle()
    : await query.eq("idempotency_key", partKey(payload.replyOf, part - 1)).maybeSingle();
  if (found.error) throw new Error("previous message lookup failed");
  return found.data || null;
}

export async function checkBubbleTurn(db, row, now) {
  if (!isLaterPart(row)) return { action: "send" };
  try {
    return bubbleTurn(row, await previousRow(db, row), now);
  } catch (_error) {
    return { action: "hold", runAt: now + BUBBLE_RECHECK_MS };
  }
}

// After message `part` went out at sentAtMs, move the next one to land exactly
// its gap later (it was only an estimate until now).
export async function scheduleNextBubble(db, row, sentAtMs) {
  const payload = row && row.payload && typeof row.payload === "object" ? row.payload : {};
  const parts = Number(payload.parts);
  const part = Number(payload.part) || 0;
  if (!payload.replyOf || !Number.isFinite(parts) || part + 1 >= parts) return;
  const next = await db.from("ig_outbox").select("id, payload").eq("business_id", row.business_id).eq("idempotency_key", partKey(payload.replyOf, part + 1)).eq("status", "pending").maybeSingle();
  if (next.error || !next.data) return;
  const nextPayload = next.data.payload || {};
  const runAt = runAtAfter(sentAtMs, nextPayload.gapMs, nextPayload.text);
  await db.from("ig_outbox").update({ run_at: new Date(runAt).toISOString() }).eq("id", next.data.id).eq("status", "pending");
}

// Wake the outbox sender now (it also runs every minute). Best effort.
export async function kickOutboxTick(db, fetchImpl) {
  try {
    const base = (globalThis.Deno && Deno.env.get("SUPABASE_URL")) || "";
    if (!base) return false;
    const secret = await db.rpc("acq_read_cron_secret");
    if (!secret || !secret.data) return false;
    const response = await (fetchImpl || fetch)(base + "/functions/v1/ig-outbox-tick", {
      method: "POST",
      headers: { Authorization: "Bearer " + secret.data, "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "reply_parts" })
    });
    return response.ok;
  } catch (_error) {
    return false;
  }
}
