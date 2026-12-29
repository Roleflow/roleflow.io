// One-minute tick. Claims due official-transport outbox rows and sends each once.
// pg_cron calls this with the acquisition cron secret. verify_jwt stays off.
// The messages of one setter reply are 10 to 20 seconds apart, which a
// once-a-minute tick cannot hit on its own: after the first pass, while any
// later message of a reply is still waiting, this run keeps watching for about
// a minute (a little past the next tick) and sends each one when it is due.

import { adminClient, json, loadGatewayConfig } from "../_shared/gateway-http.js";
import { outboxWriteStatus } from "../_shared/ig-gateway.js";
import { stampAgentEnabled } from "../_shared/agent-control.js";
import { postOfficial } from "../_shared/official-outbox.js";
import { sentMessage } from "../_shared/clip-send.js";
import { readDmGate } from "../_shared/dm-gate.js";
import { BUBBLE_RECHECK_MS, checkBubbleTurn, scheduleNextBubble, sentPayload } from "../_shared/bubble-spacing.js";
import { blockSupersededReply, replySuperseded } from "../_shared/burst-reply.js";

// Watch window after the first pass. Runs overlap the next minute's tick by a
// couple of seconds so a due message never waits for a whole minute. Rows are
// claimed with skip locked, so two runs never send the same row.
const WATCH_MS = 62000;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { ok: false, error: "POST required." });
  const admin = adminClient();
  const secret = await admin.rpc("acq_read_cron_secret");
  const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!secret.data || bearer !== secret.data) return json(401, { ok: false, error: "Unauthorized." });
  const config = await loadGatewayConfig(admin);
  if (!config.apiKey) return json(200, { ok: true, claimed: 0, sent: 0 });
  const started = Date.now();
  const claimed = await admin.rpc("acq_claim_gateway_outbox", { p_limit: 5 });
  if (claimed.error) return json(500, { ok: false, error: "Could not claim the outbox." });
  const rows = claimed.data || [];
  const sent = await sendClaimed(admin, config.apiKey, rows);
  const task = watchReplyParts(admin, config.apiKey, started + WATCH_MS).catch(() => {});
  const edge = (globalThis as { EdgeRuntime?: { waitUntil?: (task: Promise<unknown>) => void } }).EdgeRuntime;
  if (edge && edge.waitUntil) edge.waitUntil(task);
  else await task;
  return json(200, { ok: true, claimed: rows.length, sent });
});

async function sendClaimed(admin, apiKey, rows) {
  let sent = 0;
  for (const row of rows) {
    const gate = await readDmGate(admin, row.business_id);
    if (!gate.open) {
      await admin.from("ig_outbox").update({ status: "blocked", last_error: gate.reason }).eq("id", row.id).eq("status", "running");
      continue;
    }
    if (await replySuperseded(admin, row)) {
      await blockSupersededReply(admin, row, "running");
      continue;
    }
    // A later message of a reply waits for the one before it and for its gap.
    const turn = await checkBubbleTurn(admin, row, Date.now());
    if (turn.action === "hold") {
      await admin.from("ig_outbox").update({ status: "pending", attempts: Math.max(0, (Number(row.attempts) || 1) - 1), run_at: new Date(turn.runAt).toISOString() }).eq("id", row.id).eq("status", "running");
      continue;
    }
    if (turn.action === "stop") {
      await admin.from("ig_outbox").update({ status: "blocked", last_error: turn.reason }).eq("id", row.id).eq("status", "running");
      continue;
    }
    const stamped = await stampAgentEnabled(admin, row);
    const result = await postOfficial(stamped, apiKey, fetch, {
      download: (clip) => downloadOwnerClip(admin, clip)
    });
    const written = outboxWriteStatus(result);
    const sentAt = Date.now();
    const patch: { status: string; last_error: string | null; payload?: Record<string, unknown> } = { status: written.status, last_error: written.last_error };
    if (result.ok) patch.payload = sentPayload(row.payload, sentAt, result.messageId);
    await admin.from("ig_outbox").update(patch).eq("id", row.id).eq("status", "running");
    if (!result.ok) continue;
    sent += 1;
    await recordSent(admin, row);
    await scheduleNextBubble(admin, row, sentAt);
  }
  return sent;
}

// Keep sending due rows while a later message of some reply is still waiting.
async function watchReplyParts(admin, apiKey, deadline) {
  while (Date.now() < deadline) {
    const waiting = await admin.from("ig_outbox").select("run_at").eq("transport", "official").eq("status", "pending").not("payload->>replyOf", "is", null).order("run_at", { ascending: true }).limit(1);
    if (waiting.error || !waiting.data || !waiting.data.length) return;
    const due = Date.parse(waiting.data[0].run_at || "");
    const left = deadline - Date.now();
    const pause = Math.min(Number.isFinite(due) ? Math.max(0, due - Date.now()) : BUBBLE_RECHECK_MS, BUBBLE_RECHECK_MS, Math.max(0, left));
    if (pause > 0) await new Promise((resolve) => setTimeout(resolve, pause));
    if (Date.now() >= deadline) return;
    const claimed = await admin.rpc("acq_claim_gateway_outbox", { p_limit: 5 });
    if (claimed.error) return;
    await sendClaimed(admin, apiKey, claimed.data || []);
  }
}

async function recordSent(admin, row) {
  const recorded = sentMessage(row);
  const conversationId = row.payload && row.payload.conversationRowId;
  if (conversationId) {
    await admin.from("acq_messages").insert({
      business_id: row.business_id,
      conversation_id: conversationId,
      external_id: "out:" + row.id,
      role: "assistant",
      body: recorded.body,
      metadata: recorded.metadata,
      sent_at: new Date().toISOString()
    });
  }
  if (row.thread_id) {
    await admin.from("ig_messages").insert({
      business_id: row.business_id,
      thread_id: row.thread_id,
      direction: "out",
      body: recorded.body,
      kind: recorded.kind === "text" ? "text" : recorded.kind
    });
  }
}

async function downloadOwnerClip(admin, clip) {
  const file = await admin.storage.from("owner-clips").download(clip.path);
  if (file.error || !file.data) throw new Error("The voice note could not be read.");
  const bytes = new Uint8Array(await file.data.arrayBuffer());
  return { bytes, mime: clip.mime || "audio/wav", filename: clip.filename || "clip.wav" };
}
