// Roleflow conversation engine. verify_jwt is false because Instagram, Google,
// and pg_cron cannot send a user JWT. Each route authenticates itself.
// Outreach workers do not call this function. They call acquisition-bot.

import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { hubChallenge, verifySignature, extractEvents, eventId } from "./ig/webhook.js";
import { assignInboundBusiness } from "./ig/tenant.js";
import { planTurn } from "./ig/engine.js";
import { completeJson, resolveProvider, providerHelp, systemPrompt } from "./ig/llm.js";
import { bookingTool, loadSetterReply, logLlmError } from "../_shared/llm-provider.js";
import { splitReply } from "../_shared/split-reply.js";
import { limitTurnQuestions } from "../_shared/one-question.js";
import { bookingAllows, bookingBehaviour, storedBookingLinks } from "../_shared/booking-plan.js";
import { clipInstructions } from "../_shared/clip-plan.js";
import { expandPrompt, promptBookingLink, resolveOutgoing, staleBookingLinks, tokenGuide, voiceCatalog, voiceToken } from "../_shared/prompt-tokens.js";
import { commentSlotGuide, whenToSendFromRules } from "../_shared/comment-slot.js";
import { keyLinksBlock } from "../_shared/key-links.js";
import { pickRoutedNote } from "../_shared/voice-route.js";
import { API_BASE, interpretSend, sendRequest } from "../_shared/ig-gateway.js";
import { uploadDirect } from "../_shared/clip-send.js";
import { deliveryMime, sniffAudio } from "../_shared/clip-audio.js";
import { loadGatewayConfig } from "../_shared/gateway-http.js";
import { seedSections, PROMPT_ROLES, SECTION_KEYS } from "./ig/prompt-seed.js";
import { encryptToken, decryptToken } from "./ig/crypto.js";
import { textBody, privateReplyBody, sendWithPresence, withPolicy, retryPlan, underRateLimit } from "./ig/send.js";
import { textLeadMs } from "../_shared/typing-plan.js";
import { bubbleGapMs, drawGaps, kickOutboxTick, partFields, partKey, plannedRunAts } from "../_shared/bubble-spacing.js";
import { loadMemory, memoryRule, ourRecentBubbles, repeatedBubble, retryRule } from "../_shared/reply-memory.js";
import { VOICE_FAILED_BODY, VOICE_PENDING_BODY, graphVoiceRefresh, inboundText, modelInbound, understandVoice, voiceBody, voiceFailureMessage, voiceOptions, voiceRule } from "../_shared/voice-transcribe.js";
import { messagingDecision } from "./ig/policy.js";
import { pickSlots } from "./ig/slots.js";
import { agentEnabled, agentKeyForKind } from "../_shared/agent-control.js";
import { clientSafeText } from "../_shared/client-safe.js";
import { replyDelayMs } from "./ig/delay.js";
import { parseSignedRequest } from "./ig/deletion.js";
import { qualifiersPass } from "./ig/qualify.js";
import { readDmGate } from "../_shared/dm-gate.js";
import { queueFollowups } from "../_shared/followup-queue.js";
import { followupBrief, textBubbles, voiceForStep } from "../_shared/followup-ladder.js";
import { contactLookup, followupGate, pickChannel } from "../_shared/followup-channel.js";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json"
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GRAPH = () => Deno.env.get("GRAPH_API_VERSION") || "v21.0";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  const path = url.pathname;
  try {
    if (path.endsWith("/webhook")) return await webhook(req);
    if (path.endsWith("/meta/callback")) return await metaCallback(req, url);
    if (path.endsWith("/google/callback")) return await googleCallback(req, url);
    if (path.endsWith("/deletion")) return await deletion(req, url);
    if (path.endsWith("/tick")) return await tick(req);
    if (req.method !== "POST") return json(405, { error: "POST only." });
    const body = await readJson(req);
    if (path.endsWith("/meta/start")) return await metaStart(req, body);
    if (path.endsWith("/google/start")) return await googleStart(req, body);
    return await engine(req, body);
  } catch (error) {
    return json(500, { error: error instanceof Error ? error.message : "Request failed." });
  }
});

function json(status, payload, extra = {}) {
  return new Response(JSON.stringify(payload), { status, headers: { ...cors, ...extra } });
}

async function readJson(req) {
  try {
    const parsed = await req.json();
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function service() {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!url || !key) throw new Error("Supabase env is not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function anonClient(req) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
  return createClient(url, key, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

async function requireBusiness(req, businessId) {
  if (!UUID.test(String(businessId || ""))) return { error: json(400, { error: "business_id is required." }) };
  const userClient = anonClient(req);
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return { error: json(401, { error: "Sign in required." }) };
  const { data } = await userClient.from("acq_workspaces").select("id").eq("id", businessId).maybeSingle();
  if (!data) return { error: json(403, { error: "That business is not available on this account." }) };
  return { user: userData.user, db: service() };
}

async function webhook(req) {
  if (req.method === "GET") {
    const url = new URL(req.url);
    const result = hubChallenge({
      mode: url.searchParams.get("hub.mode"),
      verifyToken: url.searchParams.get("hub.verify_token"),
      expected: Deno.env.get("META_WEBHOOK_VERIFY_TOKEN") || "",
      challenge: url.searchParams.get("hub.challenge")
    });
    if (!result.ok) return new Response("forbidden", { status: 403 });
    return new Response(result.body, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  if (req.method !== "POST") return json(405, { error: "POST only." });
  const raw = await req.text();
  const secret = Deno.env.get("META_APP_SECRET") || "";
  if (!verifySignature(raw, req.headers.get("X-Hub-Signature-256"), secret)) {
    return json(401, { error: "Invalid signature." });
  }
  let body;
  try { body = JSON.parse(raw); } catch { return json(400, { error: "JSON required." }); }
  const db = service();
  const { data: connections } = await db.from("ig_connections").select("business_id, ig_user_id, status").eq("status", "connected");
  for (const event of extractEvents(body)) {
    const id = eventId(event);
    const assigned = assignInboundBusiness(event.igUserId, connections || []);
    const businessId = assigned.businessId;
    if (assigned.bindUserId && businessId) {
      await db.from("ig_connections").update({ ig_user_id: String(event.igUserId) }).eq("business_id", businessId).is("ig_user_id", null);
    }
    const inserted = await db.from("ig_webhook_events").insert({
      event_id: id,
      business_id: businessId,
      kind: event.kind,
      payload: event
    }).select("event_id");
    if (inserted.error) continue;
    if (!businessId) continue;
    if (event.senderId && event.senderId === event.igUserId) continue;
    await acceptInbound(db, businessId, event);
    await db.from("ig_webhook_events").update({ processed_at: new Date().toISOString() }).eq("event_id", id);
  }
  return json(200, { ok: true });
}

async function acceptInbound(db, businessId, event) {
  if (!event.senderId) return;
  const settings = await loadSettings(db, businessId);
  const handle = String(event.username || "").replace(/^@/, "").toLowerCase();
  if (handle && await isDnc(db, businessId, handle)) {
    await escalate(db, businessId, null, "do_not_contact", handle + " is on the do-not-contact list.");
    return;
  }
  const existing = await db.from("ig_threads").select("*").eq("business_id", businessId).eq("igsid", event.senderId).maybeSingle();
  let thread = existing.data;
  const stamp = new Date(Number(event.timestamp) || Date.now()).toISOString();
  if (!thread) {
    const created = await db.from("ig_threads").insert({
      business_id: businessId,
      igsid: event.senderId,
      username: handle || null,
      state: event.kind === "comment" ? "comment_to_dm" : "qualification",
      last_user_message_at: stamp
    }).select("*").single();
    thread = created.data;
  } else if (event.kind === "message" || event.kind === "comment") {
    await db.from("ig_threads").update({
      username: handle || thread.username,
      last_user_message_at: stamp,
      followup_count: 0,
      updated_at: new Date().toISOString()
    }).eq("id", thread.id).eq("business_id", businessId);
    thread.last_user_message_at = stamp;
    thread.followup_count = 0;
  }
  if (!thread) return;
  if (event.mid || event.commentId) {
    await db.from("ig_messages").insert({
      business_id: businessId,
      thread_id: thread.id,
      direction: "in",
      body: event.text || (event.voice ? VOICE_PENDING_BODY : ""),
      meta_mid: event.mid || null,
      kind: event.kind
    });
  }
  await db.rpc("acq_log", {
    p_agent: businessId,
    p_target: thread.target_id,
    p_role: event.kind === "comment" ? "comment_to_dm" : "qualification",
    p_action: "instagram." + event.kind,
    p_result: "in",
    p_notes: (event.text || "").slice(0, 500),
    p_actor: "instagram",
    p_payload: { business_id: businessId, thread_id: thread.id },
    p_voice: null
  });
  if (event.kind === "reaction" || event.kind === "mention" || event.kind === "postback") return;
  if (thread.human_locked) return;
  if (!await agentEnabled(db, businessId, "setter")) return;
  const delay = replyDelayMs(settings?.reply_delay_seconds ?? 30, settings?.reply_delay_max_seconds ?? 120, Math.random);
  await db.from("ig_outbox").insert({
    business_id: businessId,
    thread_id: thread.id,
    kind: event.kind === "comment" ? "comment_private" : "reply",
    payload: { text: event.text || "", comment_id: event.commentId || null, event_kind: event.kind, ...(event.voice ? { voice: event.voice, mid: event.mid || "" } : {}) },
    run_at: new Date(Date.now() + delay).toISOString(),
    idempotency_key: "job:" + eventId(event)
  });
}

async function tick(req) {
  const db = service();
  const secret = await db.rpc("acq_read_cron_secret");
  const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!secret.data || bearer !== secret.data) return json(401, { error: "Unauthorized." });
  await refreshDue(db);
  await queueRecovery(db);
  const claimed = await db.rpc("acq_claim_outbox", { p_limit: 10 });
  const rows = claimed.data || [];
  for (const row of rows) {
    await runOutbox(db, row);
  }
  return json(200, { ok: true, claimed: rows.length });
}

async function runOutbox(db, row) {
  const businessId = row.business_id;
  const gate = await readDmGate(db, businessId);
  if (!gate.open) {
    return db.from("ig_outbox").update({ status: "blocked", last_error: gate.reason }).eq("id", row.id).eq("business_id", businessId);
  }
  const threadRes = await db.from("ig_threads").select("*").eq("id", row.thread_id).eq("business_id", businessId).maybeSingle();
  const thread = threadRes.data;
  const settings = await loadSettings(db, businessId);
  const finish = (status, last_error = null) => db.from("ig_outbox").update({ status, last_error }).eq("id", row.id).eq("business_id", businessId);
  if (!thread || !settings) return finish("failed", "missing thread");
  const agentKey = agentKeyForKind(row.kind);
  const setterReply = agentKey === "setter";
  if (!settings.system_enabled && row.kind !== "human" && !setterReply) return finish("blocked", "system_off");
  if (agentKey !== "human" && !await agentEnabled(db, businessId, agentKey)) return finish("blocked", "agent_off");
  if (row.kind === "recovery") {
    const channel = await sendChannel(db, businessId, thread);
    const windowCheck = messagingDecision({ lastUserMessageAt: thread.last_user_message_at, now: Date.now(), kind: "ai", humanLocked: false });
    const opened = followupGate({ dmOpen: true, followupOn: true, channel, windowOpen: windowCheck.allow, windowReason: windowCheck.reason });
    if (!opened.allow) {
      await markFollowup(db, row, "skipped", opened.reason, null);
      return finish("blocked", opened.reason);
    }
  }
  const role = row.kind === "recovery" ? "conversation_recovery" : row.kind === "comment_private" ? "comment_to_dm" : "qualification";
  const savedPrompt = agentKey === "human" ? "" : await setterPromptBody(db, businessId);
  if (agentKey === "setter" && !savedPrompt) return finish("blocked", "prompt_missing");
  const quiet = await db.rpc("acq_in_quiet_hours", {
    p_tz: settings.timezone,
    p_start: settings.quiet_start,
    p_end: settings.quiet_end
  });
  if (quiet.data === true && row.kind !== "human") {
    return db.from("ig_outbox").update({
      status: "pending",
      attempts: Math.max(0, row.attempts - 1),
      run_at: new Date(Date.now() + 15 * 60 * 1000).toISOString()
    }).eq("id", row.id).eq("business_id", businessId);
  }
  const recent = await db.from("ig_send_log").select("id", { count: "exact", head: true }).eq("business_id", businessId).gte("created_at", new Date(Date.now() - 60000).toISOString());
  if (!underRateLimit(recent.count || 0, 20)) {
    return db.from("ig_outbox").update({
      status: "pending",
      run_at: new Date(Date.now() + 30000).toISOString(),
      last_error: "rate_limit"
    }).eq("id", row.id).eq("business_id", businessId);
  }
  if (row.kind === "human") return sendHuman(db, row, thread, settings);
  const step = row.kind === "recovery" ? await loadFollowupStep(db, businessId, row.payload) : null;
  if (row.kind === "recovery" && row.payload?.step_id && !step) {
    await markFollowup(db, row, "skipped", "step_removed", null);
    return finish("blocked", "step_removed");
  }
  if (step && step.mode !== "ai") return sendStepText(db, row, thread, settings, step, finish);
  const stepContent = step ? await stepAsset(db, businessId, step) : null;
  const prompts = await currentPrompt(db, businessId, role);
  const env = Deno.env.toObject();
  let heardVoice = row.payload?.voice_heard || null;
  if (row.payload?.voice && row.kind === "reply") {
    let token = "";
    try { token = await readIgToken(db, businessId) || ""; } catch (_error) { token = ""; }
    const heard = await understandVoice(row.payload.voice, env, await voiceOptions(db, businessId, {
      refresh: graphVoiceRefresh(row.payload.mid, token, GRAPH())
    }));
    const mid = String(row.payload.mid || "");
    const typed = String(row.payload.text || "").trim();
    if (!heard.ok) {
      const message = voiceFailureMessage(heard.reason);
      await db.from("ig_threads").update({ human_locked: true, updated_at: new Date().toISOString() }).eq("id", thread.id).eq("business_id", businessId);
      await escalate(db, businessId, thread.target_id, "voice_note", message);
      if (mid) await db.from("ig_messages").update({ body: typed ? typed + "\n\n" + VOICE_FAILED_BODY : VOICE_FAILED_BODY }).eq("business_id", businessId).eq("meta_mid", mid);
      return finish("blocked", message);
    }
    if (mid) await db.from("ig_messages").update({ body: voiceBody(typed, heard.text) }).eq("business_id", businessId).eq("meta_mid", mid);
    heardVoice = { transcribed: true, language: heard.language };
    const { voice: _voice, ...rest } = row.payload;
    row.payload = { ...rest, text: inboundText(typed, heard.text), voice_heard: heardVoice };
    await db.from("ig_outbox").update({ payload: row.payload }).eq("id", row.id).eq("business_id", businessId);
  }
  const loaded = await loadSetterReply(db, businessId, env);
  const booking = await loadBooking(db, businessId, prompts, settings, savedPrompt);
  const clipRows = await db.from("acq_owner_clips").select("id, label, when_to_use, kind, storage_path, active, speech_provider").eq("business_id", businessId).eq("active", true);
  const clips = clipRows.error ? [] : (clipRows.data || []);
  const voiceRows = await db.from("acq_voice_library").select("id, title, slot, storage_path, mime_type, active").eq("agent_id", businessId).eq("active", true);
  const catalog = voiceCatalog(voiceRows.error ? [] : voiceRows.data || []);
  const bookingLink = booking.link;
  const staleLinks = staleBookingLinks(bookingLink, booking.storedLinks);
  const commentGuide = await loadCommentGuide(db, businessId, catalog);
  const keyLinks = await loadKeyLinks(db, businessId);
  let plan;
  try {
    const memory = await loadMemory(db, { businessId, threadId: thread.id, excludeId: row.id });
    const askTurn = (extra) => planTurn({
      thread: toThread(thread),
      eventKind: row.payload?.event_kind || "message",
      kind: "ai",
      dnc: false,
      now: Date.now(),
      booking,
      llm: (input) => completeJson({
        env,
        chain: loaded.chain,
        voice: loaded.voice,
        onError: (info) => logLlmError(db, {
          businessId,
          purpose: "setter",
          ...info,
          message: info.auth && info.source === "own"
            ? "This business's Claude API key was rejected. Fell back to the next model."
            : info.message
        }),
        tools: [bookingTool()],
        system: setterSystem(savedPrompt, prompts, settings, booking, clips, catalog, bookingLink, commentGuide, keyLinks) + (step ? "\n\n" + followupBrief({
          step,
          state: thread.crm_state || thread.state,
          hoursSilent: (Date.now() - Date.parse(thread.last_user_message_at || "")) / 3600000,
          content: stepContent ? stepContent.text : ""
        }) : "") + voiceRule(heardVoice) + memoryRule() + (extra || ""),
        messages: [{ role: "user", content: JSON.stringify(modelInbound({ inbound: row.payload?.text || "", state: input.thread.state, attributes: input.thread.attributes || {}, recent_messages: memory }, heardVoice)) }]
      })
    });
    plan = await askTurn("");
    const repeated = plan && !plan.noResponse ? repeatedBubble((plan.bubbles || []).join("\n"), ourRecentBubbles(memory)) : "";
    if (repeated) plan = await askTurn(retryRule(repeated));
  } catch (error) {
    const message = error instanceof Error ? error.message : "llm failed";
    if (error?.code === "llm_unconfigured" || row.attempts >= 5) {
      await escalate(db, businessId, thread.target_id, "llm", message);
      return finish("blocked", message);
    }
    const planRetry = retryPlan(503, row.attempts);
    return db.from("ig_outbox").update({
      status: "pending",
      run_at: new Date(Date.now() + planRetry.delayMs).toISOString(),
      last_error: message
    }).eq("id", row.id).eq("business_id", businessId);
  }
  await db.from("ig_threads").update({
    state: plan.state,
    score: plan.score,
    attributes: plan.attributes,
    lead_status: plan.state === "booked" ? "converted" : plan.state === "dead" ? "dead" : (plan.score || thread.lead_status),
    human_locked: thread.human_locked || plan.state === "booked" || plan.state === "human",
    updated_at: new Date().toISOString()
  }).eq("id", thread.id).eq("business_id", businessId);
  if (plan.escalate) await escalate(db, businessId, thread.target_id, plan.escalateReason || plan.state, plan.escalateReason || plan.state);
  if (plan.noResponse) {
    if (step) await markFollowup(db, row, "skipped", plan.reason || "no_response", null);
    return finish("done");
  }
  const bubbles = (await maybeBook(db, businessId, thread, settings, plan, booking)).map((text) => resolveOutgoing(text, { voices: catalog, bookingLink, staleLinks }));
  const splitWords = Number.isFinite(Number(settings.reply_split_words)) ? Number(settings.reply_split_words) : 15;
  const spoken = limitTurnQuestions(bubbles.flatMap((item) => splitReply(item.text, splitWords)).filter(Boolean));
  const tokenNote = row.kind === "comment_private" ? null : (bubbles.find((item) => item.voices && item.voices[0]) || { voices: [] }).voices[0] || null;
  const decision = messagingDecision({
    lastUserMessageAt: thread.last_user_message_at,
    now: Date.now(),
    kind: "ai",
    humanLocked: false
  });
  if (!decision.allow) {
    if (step) await markFollowup(db, row, "skipped", decision.reason, null);
    return finish("blocked", decision.reason);
  }
  if (step) {
    const voiceId = await sendStepVoice(db, businessId, thread, step);
    const sentStep = await deliver(db, businessId, thread, settings, spoken, null, decision, row.kind, null, null, row.id);
    await markFollowup(db, row, sentStep.ok ? "sent" : "failed", sentStep.error || null, voiceId);
    return finish(sentStep.ok ? "done" : "failed", sentStep.error || null);
  }
  const routed = await routedVoice(db, businessId, thread, plan.state);
  if (routed && !routed.send) {
    await db.from("acq_voice_sends").insert({
      agent_id: businessId,
      voice_note_id: routed.note.id,
      target_id: thread.target_id,
      slot: "library",
      result: "skipped",
      notes: "dm_disabled"
    });
  }
  if (routed && routed.send) {
    const audio = await sendLibraryAudio(db, businessId, thread, routed.note);
    await db.from("acq_voice_sends").insert({
      agent_id: businessId,
      voice_note_id: routed.note.id,
      target_id: thread.target_id,
      slot: "library",
      result: audio.ok ? "sent" : "skipped",
      notes: audio.ok ? "" : String(audio.error || "outside_24h").slice(0, 200)
    });
    if (audio.conversationId) await rememberVoice(db, businessId, audio.conversationId, routed.note, audio.ok ? "sent" : "failed");
  }
  const sent = await deliver(db, businessId, thread, settings, spoken, tokenNote ? null : plan.voiceNoteSlot, decision, row.kind, row.payload?.comment_id, tokenNote, row.id);
  return finish(sent.ok ? "done" : "failed", sent.error || null);
}

async function loadFollowupStep(db, businessId, payload) {
  const id = payload && payload.step_id;
  if (!id) return null;
  if (payload.track === "welcome") {
    const row = await db.from("acq_welcome_steps").select("id, position, delay_hours, body").eq("id", id).eq("business_id", businessId).maybeSingle();
    return row.error || !row.data ? null : { ...row.data, mode: "text", voice_note_id: null, asset_id: null };
  }
  const row = await db.from("acq_followup_steps").select("id, hours, mode, body, crm_state, asset_id, voice_note_id, state_prompts, enabled").eq("id", id).eq("business_id", businessId).maybeSingle();
  if (row.error || !row.data || row.data.enabled === false) return null;
  return row.data;
}

async function stepAsset(db, businessId, step) {
  if (!step || !step.asset_id) return null;
  const row = await db.from("acq_value_assets").select("kind, title, url, label, placement").eq("id", step.asset_id).eq("business_id", businessId).maybeSingle();
  if (row.error || !row.data || !row.data.url) return null;
  const text = [row.data.label || row.data.title || "", row.data.url].filter(Boolean).join(" ");
  return { text, placement: row.data.placement || "after" };
}

async function markFollowup(db, row, status, reason, voiceNoteId) {
  const payload = row.payload || {};
  if (!payload.step_id || !row.thread_id) return;
  await db.from("acq_followup_sends").update({
    status,
    reason: reason ? String(reason).slice(0, 200) : null,
    voice_note_id: voiceNoteId || null,
    updated_at: new Date().toISOString()
  }).eq("thread_id", row.thread_id).eq("step_id", payload.step_id).eq("cycle", String(payload.cycle || "0"));
}

async function sendStepVoice(db, businessId, thread, step) {
  if (!step || !step.voice_note_id) return null;
  const prior = thread.target_id
    ? await db.from("acq_voice_sends").select("voice_note_id").eq("agent_id", businessId).eq("target_id", thread.target_id).eq("result", "sent")
    : { data: [] };
  const logged = await db.from("acq_followup_sends").select("voice_note_id").eq("business_id", businessId).eq("thread_id", thread.id).not("voice_note_id", "is", null);
  const sentIds = (prior.data || []).map((item) => item.voice_note_id).concat((logged.data || []).map((item) => item.voice_note_id));
  const id = voiceForStep(step, sentIds);
  if (!id) return null;
  const note = await db.from("acq_voice_library").select("id, title, storage_path, mime_type, active, deleted_at").eq("id", id).eq("agent_id", businessId).maybeSingle();
  if (note.error || !note.data || note.data.deleted_at || note.data.active === false || !note.data.storage_path) return null;
  const audio = await sendLibraryAudio(db, businessId, thread, note.data);
  await db.from("acq_voice_sends").insert({
    agent_id: businessId,
    voice_note_id: id,
    target_id: thread.target_id || null,
    slot: "followup",
    result: audio.ok ? "sent" : "skipped",
    notes: audio.ok ? "" : String(audio.error || "not_sent").slice(0, 200)
  });
  if (audio.conversationId) await rememberVoice(db, businessId, audio.conversationId, note.data, audio.ok ? "sent" : "failed");
  return audio.ok ? id : null;
}

async function sendStepText(db, row, thread, settings, step, finish) {
  const businessId = row.business_id;
  const decision = messagingDecision({
    lastUserMessageAt: thread.last_user_message_at,
    now: Date.now(),
    kind: "ai",
    humanLocked: false
  });
  if (!decision.allow) {
    await markFollowup(db, row, "skipped", decision.reason, null);
    return finish("blocked", decision.reason);
  }
  const content = await stepAsset(db, businessId, step);
  let bubbles = textBubbles(step.body);
  if (content) bubbles = content.placement === "before" ? [content.text].concat(bubbles) : bubbles.concat([content.text]);
  if (!bubbles.length) {
    await markFollowup(db, row, "skipped", "empty_step", null);
    return finish("done");
  }
  const voiceId = await sendStepVoice(db, businessId, thread, step);
  const sent = await deliver(db, businessId, thread, settings, bubbles, null, decision, row.kind, null, null, row.id);
  await markFollowup(db, row, sent.ok ? "sent" : "failed", sent.error || null, voiceId);
  return finish(sent.ok ? "done" : "failed", sent.error || null);
}

async function sendLibraryAudio(db, businessId, thread, note) {
  const gate = await readDmGate(db, businessId);
  if (!gate.open) return { ok: false, error: gate.reason, conversationId: "" };
  const target = await gatewayTarget(db, businessId, thread);
  if (!target.ok) return { ok: false, error: target.error, conversationId: target.conversationRowId || "" };
  const config = { apiKey: target.apiKey };
  const account = { data: { account_id: target.accountId } };
  const row = { id: target.conversationRowId, external_id: target.conversationId };
  const downloaded = await db.storage.from("acq-voice").download(note.storage_path);
  if (downloaded.error || !downloaded.data) return { ok: false, error: "The voice note was not sent.", conversationId: row.id };
  const bytes = new Uint8Array(await downloaded.data.arrayBuffer());
  const file = audioUploadFile(note, bytes);
  const uploaded = await uploadDirect({
    apiKey: config.apiKey,
    fetchImpl: fetch,
    file: { bytes, mime: file.mime, filename: file.filename, kind: "audio" }
  });
  if (!uploaded.url) return { ok: false, error: uploaded.error || "The voice note was not sent.", conversationId: row.id };
  const request = sendRequest({
    kind: "reply",
    payload: {
      accountId: account.data.account_id,
      conversationId: row.external_id,
      text: "",
      attachmentUrl: uploaded.url,
      attachmentType: "audio"
    }
  });
  let response;
  try {
    response = await fetch(API_BASE + request.path, {
      method: "POST",
      headers: { Authorization: "Bearer " + config.apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(request.body)
    });
  } catch (_error) {
    return { ok: false, error: "The voice note was not sent.", conversationId: row.id };
  }
  const payload = await response.json().catch(() => ({}));
  const result = interpretSend(response.status, payload);
  return { ok: result.ok, error: result.error, conversationId: row.id };
}

function audioUploadFile(note, bytes) {
  const name = String((note && note.storage_path) || "voice-note.wav");
  const sniffed = sniffAudio(bytes);
  const mime = sniffed || deliveryMime((note && note.mime_type) || "", name);
  const filename = mime === "audio/mp4" ? "voice-note.m4a" : mime === "audio/aac" ? "voice-note.aac" : "voice-note.wav";
  return { mime, filename };
}

async function voiceSendingOn(db, businessId) {
  return (await readDmGate(db, businessId)).open;
}

async function routedVoice(db, businessId, thread, state) {
  const notes = await db.from("acq_voice_library").select("id, title, storage_path, mime_type, assignment_kind, step_name, lead_handle, active, deleted_at").eq("agent_id", businessId).eq("active", true);
  if (notes.error) return null;
  const prior = thread.target_id
    ? await db.from("acq_voice_sends").select("voice_note_id").eq("agent_id", businessId).eq("target_id", thread.target_id).eq("result", "sent")
    : { data: [] };
  const sentIds = (prior.data || []).map((row) => row.voice_note_id);
  const note = pickRoutedNote({
    notes: notes.data || [],
    handle: thread.username || "",
    state,
    sentIds
  });
  if (!note || !note.storage_path) return null;
  return { note, send: await voiceSendingOn(db, businessId) };
}

async function rememberVoice(db, businessId, conversationId, note, status) {
  await db.from("acq_messages").insert({
    business_id: businessId,
    conversation_id: conversationId,
    role: "assistant",
    sender: "ai",
    body: "Voice note: " + (note.title || "Voice note"),
    metadata: { media_path: note.storage_path, media_kind: "audio", bucket: "acq-voice", voice_note_id: note.id },
    delivery_status: status === "sent" ? "sent" : "failed"
  });
}

async function sendHuman(db, row, thread, settings) {
  const decision = messagingDecision({
    lastUserMessageAt: thread.last_user_message_at,
    now: Date.now(),
    kind: "human",
    humanLocked: true
  });
  if (!decision.allow) {
    return db.from("ig_outbox").update({ status: "blocked", last_error: decision.reason, tag: null }).eq("id", row.id).eq("business_id", row.business_id);
  }
  const sent = await deliver(db, row.business_id, thread, settings, [row.payload?.text || ""], null, decision, "human", null);
  return db.from("ig_outbox").update({
    status: sent.ok ? "done" : "failed",
    last_error: sent.error || null,
    tag: decision.tag
  }).eq("id", row.id).eq("business_id", row.business_id);
}

function setterSystem(savedPrompt, prompts, settings, booking, clips, catalog, bookingLink, commentGuide, keyLinks) {
  const knowledge = knowledgeBlock(settings);
  const sections = savedPrompt
    ? { notes: knowledge }
    : { ...prompts, notes: (prompts.notes || "") + knowledge };
  const saved = savedPrompt
    ? expandPrompt(savedPrompt, bookingLink) + "\n\n" + tokenGuide(catalog, bookingLink) + "\n\n"
    : "";
  const comment = commentGuide ? "\n\n" + commentGuide : "";
  const links = keyLinks ? "\n\n" + keyLinks : "";
  return saved + systemPrompt(sections, booking) + clipInstructions(clips) + comment + links;
}

async function loadKeyLinks(db, businessId) {
  const [assets, links] = await Promise.all([
    db.from("acq_value_assets").select("kind, title, url, label").eq("business_id", businessId),
    db.from("acq_offer_links").select("name, url").eq("business_id", businessId)
  ]);
  return keyLinksBlock(assets.error ? [] : assets.data || [], links.error ? [] : links.data || []);
}

async function loadCommentGuide(db, businessId, catalog) {
  const slot = await db.from("acq_comment_slots").select("when_to_send").eq("business_id", businessId).maybeSingle();
  let when = slot.data ? String(slot.data.when_to_send || "").trim() : "";
  if (!when) {
    const rules = await db.from("acq_comment_voice_rules").select("keywords, intent").eq("business_id", businessId);
    when = whenToSendFromRules(rules.error ? [] : rules.data || []);
  }
  const note = (catalog || []).find((item) => item.slot === "comment");
  return commentSlotGuide({
    when,
    token: note ? voiceToken(note.slug) : "",
    title: note ? note.title : "Comment"
  });
}

async function deliver(db, businessId, thread, settings, bubbles, slot, decision, kind, commentId, voiceNote, replyOf) {
  const gate = await readDmGate(db, businessId);
  if (!gate.open) return { ok: false, error: gate.reason };
  const token = await readIgToken(db, businessId);
  if (!token) return deliverGateway(db, businessId, thread, bubbles, kind, replyOf);
  const texts = (bubbles || []).filter(Boolean);
  let voiceAttached = false;
  const allowVoice = kind !== "comment_private" && kind !== "comment_voice" && await voiceSendingOn(db, businessId);
  if (allowVoice && voiceNote && voiceNote.path) {
    const note = {
      id: voiceNote.id || "",
      title: voiceNote.title || "Voice note",
      storage_path: voiceNote.path,
      mime_type: voiceNote.mime || ""
    };
    const audio = await sendLibraryAudio(db, businessId, thread, note);
    voiceAttached = audio.ok;
    if (audio.conversationId) await rememberVoice(db, businessId, audio.conversationId, note, audio.ok ? "sent" : "failed");
  } else if (allowVoice && slot) {
    const picked = await db.rpc("acq_pick_voice_note", { p_agent: businessId, p_slot: slot, p_niche: null, p_variant: null });
    const note = picked.data;
    if (note?.storage_path) {
      const audio = await sendLibraryAudio(db, businessId, thread, note);
      voiceAttached = audio.ok;
      await db.from("acq_voice_sends").insert({
        agent_id: businessId,
        voice_note_id: note.id,
        target_id: thread.target_id,
        slot,
        result: audio.ok ? "sent" : "skipped",
        notes: audio.ok ? "" : String(audio.error || "not_sent").slice(0, 200)
      });
      if (audio.conversationId) await rememberVoice(db, businessId, audio.conversationId, note, audio.ok ? "sent" : "failed");
    }
  }
  const chunks = texts.length ? texts : [];
  for (let index = 0; index < chunks.length; index += 1) {
    // 10 to 20 s between messages (fresh draw per gap). postGraph shows typing
    // for the last part of it, so only the rest is waited here.
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, Math.max(0, bubbleGapMs(Math.random) - textLeadMs(chunks[index]))));
    const text = chunks[index];
    const body = kind === "comment_private" && commentId
      ? privateReplyBody({ commentId, text })
      : withPolicy(textBody({ recipientId: thread.igsid, text }), decision);
    const result = await postGraph(token, body, kind === "reply");
    if (!result.ok) return result;
    await db.from("ig_messages").insert({
      business_id: businessId,
      thread_id: thread.id,
      direction: "out",
      body: text,
      kind: voiceAttached ? "audio+text" : "text"
    });
    await db.from("ig_send_log").insert({ business_id: businessId });
  }
  if (settings.public_comment_replies && kind === "comment_private" && commentId && texts[0]) {
    await fetch(`https://graph.instagram.com/${GRAPH()}/${commentId}/replies`, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ message: texts[0] })
    });
  }
  return { ok: true };
}

// Instagram connected through the messaging account (no stored Meta token).
async function gatewayTarget(db, businessId, thread) {
  const config = await loadGatewayConfig(db);
  if (!config.apiKey) return { ok: false, error: "Instagram is not connected." };
  const account = await db.from("ig_gateway_accounts").select("account_id").eq("business_id", businessId).eq("status", "connected").maybeSingle();
  if (account.error || !account.data || !account.data.account_id) return { ok: false, error: "Instagram is not connected." };
  const lookup = contactLookup(thread);
  let contact = null;
  if (lookup.externalId) {
    const byId = await db.from("acq_contacts").select("id").eq("business_id", businessId).eq("external_id", lookup.externalId).limit(1);
    contact = byId.data && byId.data[0] || null;
  }
  if (!contact && lookup.handle) {
    const byHandle = await db.from("acq_contacts").select("id").eq("business_id", businessId).ilike("ig_handle", lookup.handle).limit(1);
    contact = byHandle.data && byHandle.data[0] || null;
  }
  if (!contact) return { ok: false, error: "This chat has no Instagram thread yet." };
  const conversation = await db.from("acq_conversations").select("id, external_id").eq("business_id", businessId).eq("contact_id", contact.id).limit(1);
  const row = conversation.data && conversation.data[0];
  if (!row || !row.external_id) return { ok: false, error: "This chat has no Instagram thread yet.", conversationRowId: row && row.id || "" };
  return { ok: true, apiKey: config.apiKey, accountId: account.data.account_id, conversationId: row.external_id, conversationRowId: row.id };
}

async function sendChannel(db, businessId, thread) {
  const token = await readIgToken(db, businessId);
  if (token) return pickChannel({ metaToken: true });
  const target = await gatewayTarget(db, businessId, thread);
  return pickChannel({ metaToken: false, gatewayReady: target.ok });
}

// The first message goes out here. When a reply has more messages and an outbox
// row to hang them on, the rest are queued as their own rows 10 to 20 s apart and
// sent by the outbox sender (no long wait inside this tick, nothing cut off).
async function deliverGateway(db, businessId, thread, bubbles, kind, replyOf) {
  if (kind === "comment_private" || kind === "comment_voice") return { ok: false, error: "Instagram is not connected." };
  const target = await gatewayTarget(db, businessId, thread);
  if (!target.ok) return { ok: false, error: target.error };
  const texts = (bubbles || []).filter(Boolean);
  const queueRest = Boolean(replyOf) && texts.length > 1;
  for (let index = 0; index < texts.length; index += 1) {
    if (index > 0 && queueRest) {
      const queued = await queueReplyParts(db, businessId, thread, kind, replyOf, target, texts);
      return queued.ok ? { ok: true } : queued;
    }
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, bubbleGapMs(Math.random)));
    const gate = await readDmGate(db, businessId);
    if (!gate.open) return { ok: false, error: gate.reason };
    const text = texts[index];
    const request = sendRequest({ kind: "reply", payload: { accountId: target.accountId, conversationId: target.conversationId, text } });
    let result;
    try {
      const response = await fetch(API_BASE + request.path, {
        method: "POST",
        headers: { Authorization: "Bearer " + target.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(request.body)
      });
      const payload = await response.json().catch(() => ({}));
      result = interpretSend(response.status, payload);
    } catch (_error) {
      result = { ok: false, error: "The reply was not sent." };
    }
    if (!result.ok) return { ok: false, error: result.error || "The reply was not sent." };
    await db.from("ig_messages").insert({ business_id: businessId, thread_id: thread.id, direction: "out", body: text, kind: "text" });
    await db.from("acq_messages").insert({
      business_id: businessId,
      conversation_id: target.conversationRowId,
      role: "assistant",
      sender: "ai",
      body: text,
      metadata: { source: kind === "recovery" ? "followup" : kind },
      delivery_status: "sent",
      sent_at: new Date().toISOString()
    });
    await db.from("ig_send_log").insert({ business_id: businessId });
  }
  return { ok: true };
}

// Messages 2..n of a reply, as official outbox rows: the same idempotency keys
// and spacing fields the live DM path uses, so dedupe, the on/off switches and the
// 10 to 20 s gaps are checked again right before each one is sent.
async function queueReplyParts(db, businessId, thread, kind, replyOf, target, texts) {
  const firstSentAt = Date.now();
  const gaps = drawGaps(texts.length, Math.random);
  const runAts = plannedRunAts(firstSentAt, texts, gaps);
  for (let index = 1; index < texts.length; index += 1) {
    const inserted = await db.from("ig_outbox").insert({
      business_id: businessId,
      thread_id: thread.id,
      kind: kind === "recovery" ? "recovery" : "reply",
      transport: "official",
      payload: {
        text: texts[index],
        accountId: target.accountId,
        conversationId: target.conversationId,
        conversationRowId: target.conversationRowId,
        eventKind: "message",
        ...partFields(replyOf, index, texts.length, gaps[index], index === 1 ? firstSentAt : NaN)
      },
      run_at: new Date(runAts[index - 1]).toISOString(),
      status: "pending",
      idempotency_key: partKey(replyOf, index)
    });
    if (inserted.error && !/duplicate|unique/i.test(String(inserted.error.message || ""))) {
      return { ok: false, error: "The rest of the reply was not queued." };
    }
  }
  await kickOutboxTick(db, fetch);
  return { ok: true };
}

async function postGraph(token, body, replying) {
  const url = `https://graph.instagram.com/${GRAPH()}/me/messages`;
  const post = (payload) => fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const text = body && body.message && typeof body.message.text === "string" ? body.message.text : "";
  const response = await sendWithPresence(body, {
    post,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    leadMs: textLeadMs(text),
    typing: replying === true
  });
  if (response.ok) return { ok: true };
  const payload = await response.json().catch(() => ({}));
  const retry = retryPlan(response.status, 1);
  return { ok: false, error: payload?.error?.message || "Instagram send failed.", retry };
}

async function loadBooking(db, businessId, sections, settings, savedPrompt) {
  const tools = await db.from("acq_agent_tools").select("kind, name, config").eq("business_id", businessId);
  if (tools.error) throw new Error("tools lookup failed");
  const prompt = savedPrompt == null ? await setterPromptBody(db, businessId) : savedPrompt;
  const bookingSettings = { booking_fallback_url: (settings && settings.booking_fallback_url) || "" };
  // The booking link in this business's own setter prompt is the one sent.
  const promptLink = promptBookingLink(prompt);
  const booking = bookingBehaviour({
    sections,
    tools: tools.data || [],
    settings: bookingSettings,
    promptLink
  });
  return { ...booking, storedLinks: storedBookingLinks(tools.data || [], bookingSettings) };
}

async function maybeBook(db, businessId, thread, settings, plan, booking) {
  const bubbles = [...(plan.bubbles || [])];
  if (plan.state !== "booking" && plan.bookingAction !== "book") return bubbles;
  const allowed = booking ? bookingAllows(booking, plan.attributes) : qualifiersPass(plan.attributes);
  if (!allowed) return bubbles;
  const calendar = await db.from("google_connections").select("*").eq("business_id", businessId).maybeSingle();
  if (plan.bookingAction === "book" && plan.slotStart) {
    const offered = Array.isArray(thread.offered_slots) ? thread.offered_slots : [];
    const match = offered.find((slot) => slot.start === plan.slotStart);
    if (!match) {
      bubbles.push("those times are no longer open. want me to look at another day?");
      return bubbles;
    }
    if (calendar.data?.status === "connected") {
      const created = await createEvent(db, businessId, thread, match, plan.email);
      if (created?.hangoutLink || created?.htmlLink) {
        bubbles.push(`locked in for ${match.label}. the invite is on its way.`);
      }
    }
    return bubbles;
  }
  if (calendar.data?.status === "connected") {
    const slots = await freeSlots(db, businessId, thread.timezone || settings.timezone || "Europe/Madrid");
    if (slots.length >= 2) {
      await db.from("ig_threads").update({ offered_slots: slots }).eq("id", thread.id).eq("business_id", businessId);
      bubbles.push(`I've got ${slots[0].label} or ${slots[1].label} your time. which works better?`);
      return bubbles.slice(-2);
    }
  }
  const link = String((plan && plan.link) || (settings && settings.booking_fallback_url) || "").trim();
  if (link.startsWith("https://")) bubbles.push(link);
  return bubbles.slice(-2);
}

async function setterPromptBody(db, businessId) {
  const row = await db.from("acq_agent_prompts").select("body").eq("business_id", businessId).maybeSingle();
  if (!row || row.error || !row.data) return "";
  return String(row.data.body || "").trim();
}

async function queueRecovery(db) {
  const { data: businesses } = await db.from("acq_settings").select("agent_id, system_enabled, timezone, followup_restart_on_reply, followup_before_close, skip_followed, office_mode, office_start, office_end").eq("system_enabled", true);
  for (const settings of businesses || []) {
    await queueFollowups(db, settings, Date.now());
  }
}

async function engine(req, body) {
  const action = String(body.action || "");
  const businessId = String(body.business_id || body.agent_id || "");
  const auth = await requireBusiness(req, businessId);
  if (auth.error) return auth.error;
  const db = auth.db;
  if (action === "playground") return playground(db, businessId, body);
  if (action === "prompts_get") return json(200, { ok: true, roles: await allPrompts(db, businessId) });
  if (action === "prompts_save") return savePrompt(db, businessId, auth.user.id, body);
  if (action === "seed_prompts") return json(200, await ensurePrompts(db, businessId, auth.user.id));
  if (action === "lock") return lockThread(db, businessId, auth.user.id, body);
  if (action === "inbox_send") return inboxSend(db, businessId, body);
  if (action === "disconnect_instagram") return disconnectIg(db, businessId);
  if (action === "disconnect_google") return disconnectGoogle(db, businessId);
  if (action === "health") return json(200, { ok: true, llm: resolveProvider(Deno.env.toObject()) ? "configured" : providerHelp() });
  return json(400, { error: "Unknown action." });
}

async function playground(db, businessId, body) {
  const role = PROMPT_ROLES.includes(body.role) ? body.role : "qualification";
  await ensurePrompts(db, businessId, null);
  const prompts = await currentPrompt(db, businessId, role);
  const settings = await loadSettings(db, businessId);
  const env = Deno.env.toObject();
  const loaded = await loadSetterReply(db, businessId, env);
  const booking = await loadBooking(db, businessId, prompts, settings);
  try {
    const plan = await planTurn({
      thread: {
        state: body.state || "qualification",
        lastUserMessageAt: new Date().toISOString(),
        human_locked: false,
        attributes: body.attributes || {}
      },
      eventKind: "message",
      kind: "ai",
      now: Date.now(),
      booking,
      llm: () => completeJson({
        env,
        chain: loaded.chain,
        voice: loaded.voice,
        onError: (info) => logLlmError(db, {
          businessId,
          purpose: "setter",
          ...info,
          message: info.auth && info.source === "own"
            ? "This business's Claude API key was rejected. Fell back to the next model."
            : info.message
        }),
        tools: [bookingTool()],
        system: systemPrompt({ ...prompts, notes: (prompts.notes || "") + knowledgeBlock(settings) }, booking),
        messages: Array.isArray(body.messages) ? body.messages : [{ role: "user", content: String(body.text || "") }]
      })
    });
    return json(200, { ok: true, plan, sent: false });
  } catch (error) {
    return json(400, { error: error instanceof Error ? error.message : "Playground failed.", sent: false });
  }
}

async function savePrompt(db, businessId, userId, body) {
  const role = String(body.role || "");
  if (!PROMPT_ROLES.includes(role)) return json(400, { error: "Unknown agent." });
  const sections = {};
  for (const key of SECTION_KEYS) sections[key] = String(body.sections?.[key] || "");
  const { data: latest } = await db.from("acq_prompt_versions").select("version").eq("business_id", businessId).eq("role", role).order("version", { ascending: false }).limit(1);
  const version = (latest?.[0]?.version || 0) + 1;
  const inserted = await db.from("acq_prompt_versions").insert({
    business_id: businessId, role, version, sections, created_by: userId
  }).select("id").single();
  if (inserted.error) return json(400, { error: inserted.error.message });
  await db.from("acq_prompt_current").upsert({ business_id: businessId, role, version_id: inserted.data.id });
  return json(200, { ok: true, version });
}

async function ensurePrompts(db, businessId, userId) {
  const { data: current } = await db.from("acq_prompt_current").select("role").eq("business_id", businessId);
  const have = new Set((current || []).map((row) => row.role));
  for (const role of PROMPT_ROLES) {
    if (have.has(role)) continue;
    const sections = seedSections(role);
    const inserted = await db.from("acq_prompt_versions").insert({
      business_id: businessId, role, version: 1, sections, created_by: userId
    }).select("id").single();
    if (inserted.data) {
      await db.from("acq_prompt_current").upsert({ business_id: businessId, role, version_id: inserted.data.id });
    }
  }
  return { ok: true };
}

async function allPrompts(db, businessId) {
  await ensurePrompts(db, businessId, null);
  const { data } = await db.from("acq_prompt_current").select("role, version_id").eq("business_id", businessId);
  const ids = (data || []).map((row) => row.version_id);
  const versions = ids.length
    ? await db.from("acq_prompt_versions").select("id, role, version, sections").in("id", ids).eq("business_id", businessId)
    : { data: [] };
  return versions.data || [];
}

async function currentPrompt(db, businessId, role) {
  const rows = await allPrompts(db, businessId);
  return rows.find((row) => row.role === role)?.sections || seedSections(role) || {};
}

async function lockThread(db, businessId, userId, body) {
  const locked = body.locked !== false;
  const updated = await db.from("ig_threads").update({
    human_locked: locked,
    human_locked_by: locked ? userId : null,
    state: locked ? "human" : "qualification",
    updated_at: new Date().toISOString()
  }).eq("id", body.thread_id).eq("business_id", businessId).select("id");
  if (!updated.data?.length) return json(404, { error: "Thread not found." });
  return json(200, { ok: true, human_locked: locked });
}

async function inboxSend(db, businessId, body) {
  const text = String(body.text || "").trim();
  if (!text) return json(400, { error: "Write a reply first." });
  const thread = await db.from("ig_threads").select("*").eq("id", body.thread_id).eq("business_id", businessId).maybeSingle();
  if (!thread.data) return json(404, { error: "Thread not found." });
  await db.from("ig_threads").update({ human_locked: true, state: "human" }).eq("id", thread.data.id).eq("business_id", businessId);
  const key = "human:" + thread.data.id + ":" + crypto.randomUUID();
  await db.from("ig_outbox").insert({
    business_id: businessId,
    thread_id: thread.data.id,
    kind: "human",
    payload: { text },
    run_at: new Date().toISOString(),
    idempotency_key: key,
    tag: null
  });
  return json(200, { ok: true, queued: true });
}

async function metaStart(req, body) {
  const auth = await requireBusiness(req, body.business_id || body.agent_id);
  if (auth.error) return auth.error;
  const appId = Deno.env.get("META_APP_ID") || "";
  if (!appId || !Deno.env.get("META_APP_SECRET")) return json(503, { error: "Set META_APP_ID and META_APP_SECRET." });
  const state = crypto.randomUUID();
  await auth.db.from("acq_oauth_states").insert({
    state,
    provider: "instagram",
    business_id: body.business_id || body.agent_id,
    user_id: auth.user.id,
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString()
  });
  const redirect = Deno.env.get("META_REDIRECT_URI") || `${Deno.env.get("SUPABASE_URL")}/functions/v1/roleflow-acquisition/meta/callback`;
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirect,
    response_type: "code",
    scope: "instagram_business_basic,instagram_business_manage_messages,instagram_business_manage_comments",
    state
  });
  return json(200, { ok: true, url: "https://www.instagram.com/oauth/authorize?" + params.toString() });
}

async function metaCallback(req, url) {
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const db = service();
  const found = await db.from("acq_oauth_states").select("*").eq("state", state).eq("provider", "instagram").maybeSingle();
  const row = found.data;
  if (!row || new Date(row.expires_at).getTime() < Date.now()) return redirectAccount("", "Instagram connect expired. Try again.");
  await db.from("acq_oauth_states").delete().eq("state", state);
  const redirectUri = Deno.env.get("META_REDIRECT_URI") || `${Deno.env.get("SUPABASE_URL")}/functions/v1/roleflow-acquisition/meta/callback`;
  const tokenRes = await fetch("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: Deno.env.get("META_APP_ID") || "",
      client_secret: Deno.env.get("META_APP_SECRET") || "",
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
      code: code || ""
    })
  });
  const short = await tokenRes.json();
  if (!tokenRes.ok) return redirectAccount(row.business_id, short?.error_message || "Instagram did not return a token.");
  const longRes = await fetch(`https://graph.instagram.com/access_token?${new URLSearchParams({
    grant_type: "ig_exchange_token",
    client_secret: Deno.env.get("META_APP_SECRET") || "",
    access_token: short.access_token
  })}`);
  const long = await longRes.json();
  const access = long.access_token || short.access_token;
  const profile = await fetch(`https://graph.instagram.com/${GRAPH()}/me?fields=user_id,username`, {
    headers: { Authorization: "Bearer " + access }
  });
  const me = await profile.json();
  const igUserId = String(me.user_id || me.id || short.user_id || "");
  const cipher = await encryptToken(access, Deno.env.get("META_TOKEN_KEY") || "");
  await db.rpc("acq_put_ig_token", { p_business: row.business_id, p_token: cipher });
  await db.from("ig_connections").upsert({
    business_id: row.business_id,
    ig_user_id: igUserId || null,
    username: me.username || null,
    expires_at: new Date(Date.now() + (Number(long.expires_in) || 3600) * 1000).toISOString(),
    scopes: "instagram_business_basic,instagram_business_manage_messages,instagram_business_manage_comments",
    status: "connected",
    last_error: null,
    connected_at: new Date().toISOString()
  });
  return redirectAccount(row.business_id, "");
}

async function googleStart(req, body) {
  const auth = await requireBusiness(req, body.business_id || body.agent_id);
  if (auth.error) return auth.error;
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID") || "";
  if (!clientId || !Deno.env.get("GOOGLE_CLIENT_SECRET")) return json(503, { error: "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET." });
  const state = crypto.randomUUID();
  await auth.db.from("acq_oauth_states").insert({
    state,
    provider: "google",
    business_id: body.business_id || body.agent_id,
    user_id: auth.user.id,
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString()
  });
  const redirect = Deno.env.get("GOOGLE_REDIRECT_URI") || `${Deno.env.get("SUPABASE_URL")}/functions/v1/roleflow-acquisition/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirect,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly",
    state
  });
  return json(200, { ok: true, url: "https://accounts.google.com/o/oauth2/v2/auth?" + params.toString() });
}

async function googleCallback(_req, url) {
  const db = service();
  const state = url.searchParams.get("state");
  const found = await db.from("acq_oauth_states").select("*").eq("state", state).eq("provider", "google").maybeSingle();
  const row = found.data;
  if (!row || new Date(row.expires_at).getTime() < Date.now()) return redirectAccount("", "Google connect expired. Try again.");
  await db.from("acq_oauth_states").delete().eq("state", state);
  const redirectUri = Deno.env.get("GOOGLE_REDIRECT_URI") || `${Deno.env.get("SUPABASE_URL")}/functions/v1/roleflow-acquisition/google/callback`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: url.searchParams.get("code") || "",
      client_id: Deno.env.get("GOOGLE_CLIENT_ID") || "",
      client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET") || "",
      redirect_uri: redirectUri,
      grant_type: "authorization_code"
    })
  });
  const token = await tokenRes.json();
  if (!tokenRes.ok || !token.refresh_token) return redirectAccount(row.business_id, token.error_description || "Google did not return a refresh token.");
  const key = Deno.env.get("GOOGLE_TOKEN_KEY") || Deno.env.get("META_TOKEN_KEY") || "";
  await db.rpc("acq_put_google_token", {
    p_business: row.business_id,
    p_refresh: await encryptToken(token.refresh_token, key),
    p_access: await encryptToken(token.access_token, key)
  });
  await db.from("google_connections").upsert({
    business_id: row.business_id,
    calendar_id: "primary",
    expires_at: new Date(Date.now() + (Number(token.expires_in) || 3600) * 1000).toISOString(),
    status: "connected",
    last_error: null,
    connected_at: new Date().toISOString()
  });
  return redirectAccount(row.business_id, "");
}

async function deletion(req, url) {
  if (req.method === "GET") {
    const db = service();
    const status = await db.rpc("meta_deletion_status", { p_code: url.searchParams.get("code") || "" });
    return json(200, status.data || { ok: false });
  }
  const form = await req.formData().catch(() => null);
  const signed = form?.get("signed_request") || (await readJson(req)).signed_request;
  const data = parseSignedRequest(String(signed || ""), Deno.env.get("META_APP_SECRET") || "");
  if (!data?.user_id) return json(400, { error: "Invalid signed_request." });
  const db = service();
  const code = crypto.randomUUID().slice(0, 12);
  const igUserId = String(data.user_id);
  const connection = await db.from("ig_connections").select("business_id").eq("ig_user_id", igUserId).maybeSingle();
  await db.from("meta_deletion_requests").insert({
    confirmation_code: code,
    ig_user_id: igUserId,
    business_id: connection.data?.business_id || null,
    status: "received"
  });
  const threads = await db.from("ig_threads").select("id, business_id").eq("igsid", igUserId);
  for (const thread of threads.data || []) {
    await db.from("ig_messages").delete().eq("thread_id", thread.id).eq("business_id", thread.business_id);
    await db.from("ig_threads").delete().eq("id", thread.id).eq("business_id", thread.business_id);
  }
  if (connection.data?.business_id) {
    await db.rpc("acq_delete_ig_token", { p_business: connection.data.business_id });
    await db.from("ig_connections").update({ status: "disconnected", ig_user_id: null, last_error: "Data deletion request" }).eq("business_id", connection.data.business_id);
  }
  await db.from("meta_deletion_requests").update({ status: "completed" }).eq("confirmation_code", code);
  return json(200, {
    url: `https://www.roleflow.io/data-deletion/?code=${code}`,
    confirmation_code: code
  });
}

function redirectAccount(businessId, message) {
  const next = new URL("https://www.roleflow.io/account/acquisition/");
  if (businessId) next.searchParams.set("business", businessId);
  next.hash = "integrations";
  const notice = clientSafeText(message).slice(0, 180);
  if (notice) next.searchParams.set("notice", notice);
  return Response.redirect(next.toString(), 302);
}

async function disconnectIg(db, businessId) {
  await db.rpc("acq_delete_ig_token", { p_business: businessId });
  await db.from("ig_connections").upsert({
    business_id: businessId,
    ig_user_id: null,
    status: "disconnected",
    last_error: null
  });
  return json(200, { ok: true });
}

async function disconnectGoogle(db, businessId) {
  await db.rpc("acq_delete_google_token", { p_business: businessId });
  await db.from("google_connections").upsert({ business_id: businessId, status: "disconnected", last_error: null });
  return json(200, { ok: true });
}

async function loadSettings(db, businessId) {
  const { data } = await db.from("acq_settings").select("*").eq("agent_id", businessId).maybeSingle();
  return data;
}

async function isDnc(db, businessId, handle) {
  const { data } = await db.from("acq_dnc").select("handle").eq("business_id", businessId).eq("handle", handle).maybeSingle();
  return Boolean(data);
}

async function escalate(db, businessId, targetId, kind, message) {
  await db.from("acq_exceptions").insert({
    agent_id: businessId,
    kind: String(kind || "escalation").slice(0, 80),
    message: String(message || "Needs a look.").slice(0, 500),
    target_id: targetId
  });
}

function toThread(row) {
  return {
    state: row.state,
    lastUserMessageAt: row.last_user_message_at,
    human_locked: row.human_locked,
    attributes: row.attributes || {},
    score: row.score
  };
}

function knowledgeBlock(settings) {
  if (!settings) return "";
  return `\n\nBusiness knowledge\nOffer: ${settings.offer_summary || ""}\nICP: ${settings.icp_notes || ""}\nNotes: ${settings.knowledge_base || ""}`;
}

async function readIgToken(db, businessId) {
  const { data } = await db.rpc("acq_read_ig_token", { p_business: businessId });
  if (!data) return null;
  return decryptToken(data, Deno.env.get("META_TOKEN_KEY") || "");
}

async function refreshDue(db) {
  const soon = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: rows } = await db.from("ig_connections").select("business_id, expires_at, status").eq("status", "connected").lt("expires_at", soon);
  for (const row of rows || []) {
    try {
      const token = await readIgToken(db, row.business_id);
      if (!token) continue;
      const response = await fetch(`https://graph.instagram.com/refresh_access_token?${new URLSearchParams({
        grant_type: "ig_refresh_token",
        access_token: token
      })}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || "refresh failed");
      await db.rpc("acq_put_ig_token", {
        p_business: row.business_id,
        p_token: await encryptToken(payload.access_token, Deno.env.get("META_TOKEN_KEY") || "")
      });
      await db.from("ig_connections").update({
        expires_at: new Date(Date.now() + Number(payload.expires_in) * 1000).toISOString(),
        status: "connected",
        last_error: null
      }).eq("business_id", row.business_id);
    } catch (error) {
      await db.from("ig_connections").update({
        status: "error",
        last_error: error instanceof Error ? error.message : "refresh failed"
      }).eq("business_id", row.business_id);
    }
  }
}

async function freeSlots(db, businessId, timeZone) {
  const access = await googleAccess(db, businessId);
  if (!access) return [];
  const timeMin = new Date().toISOString();
  const timeMax = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
  const response = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" },
    body: JSON.stringify({ timeMin, timeMax, items: [{ id: "primary" }] })
  });
  const payload = await response.json();
  const busy = payload?.calendars?.primary?.busy || [];
  return pickSlots({ busy, now: Date.now(), timeZone, count: 2 });
}

async function createEvent(db, businessId, thread, slot, email) {
  const access = await googleAccess(db, businessId);
  if (!access) return null;
  const response = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1", {
    method: "POST",
    headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" },
    body: JSON.stringify({
      summary: "Roleflow call",
      start: { dateTime: slot.start },
      end: { dateTime: slot.end },
      attendees: email ? [{ email }] : [],
      conferenceData: { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } }
    })
  });
  const event = await response.json();
  if (!response.ok) return null;
  await db.from("ig_threads").update({
    calendar_event_id: event.id,
    meet_link: event.hangoutLink || null,
    state: "booked",
    human_locked: true,
    lead_status: "converted"
  }).eq("id", thread.id).eq("business_id", businessId);
  if (thread.target_id) {
    await db.from("acq_bookings").insert({
      agent_id: businessId,
      target_id: thread.target_id,
      scheduled_at: slot.start,
      show_status: "scheduled",
      calendar_ref: event.id,
      source: "instagram"
    });
  }
  return event;
}

async function googleAccess(db, businessId) {
  const { data } = await db.rpc("acq_read_google_token", { p_business: businessId });
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.refresh_encrypted) return null;
  const key = Deno.env.get("GOOGLE_TOKEN_KEY") || Deno.env.get("META_TOKEN_KEY") || "";
  const refresh = await decryptToken(row.refresh_encrypted, key);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: Deno.env.get("GOOGLE_CLIENT_ID") || "",
      client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET") || "",
      refresh_token: refresh,
      grant_type: "refresh_token"
    })
  });
  const payload = await response.json();
  return payload.access_token || null;
}
