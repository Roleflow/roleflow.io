// Inbox webhook. Verifies the signature, stores the inbound message, and
// replies through the official inbox from the outbox. Ack stays under the
// provider's retry window; the setter runs after the response.

import { completeJson, systemPrompt } from "../roleflow-acquisition/ig/llm.js";
import { bookingTool, loadBusinessRuntime, loadSetterReply, logLlmError } from "../_shared/llm-provider.js";
import { splitReply } from "../_shared/split-reply.js";
import { limitTurnQuestions } from "../_shared/one-question.js";
import { chooseClip, clipFromSlot, clipInstructions } from "../_shared/clip-plan.js";
import { sentMessage, withAttachment } from "../_shared/clip-send.js";
import {
  API_BASE,
  enqueueBody,
  handleWebhook,
  idempotencyKey,
  inboundStoreBody,
  interpretSend,
  outboxWriteStatus,
  normalizeEvent,
  planGatewayReply,
  planPayload,
  readWebhookHeaders,
  privateReplyKind,
  replyText,
  safeWebhookError,
  sendRequest,
  voiceRefreshRequest, fromConnectedAccount, connectedSenderAllowed, CONNECTED_SENDER_WINDOW_MS } from "../_shared/ig-gateway.js";
import { VOICE_FAILED_BODY, VOICE_PENDING_BODY, inboundText, modelInbound, understandVoice, voiceBody, voiceFailureMessage, voiceMetadata, voiceOptions, voiceRule } from "../_shared/voice-transcribe.js";
import { adminClient, json, loadGatewayConfig } from "../_shared/gateway-http.js";
import { shouldAutoReply } from "../_shared/inbox-send.js";
import { bookingBehaviour, storedBookingLinks } from "../_shared/booking-plan.js";
import { agentEnabled, stampAgentEnabled, sendBlocked } from "../_shared/agent-control.js";
import { readDmGate } from "../_shared/dm-gate.js";
import { loadMemory, memoryRule, ourRecentBubbles, repeatedBubble, retryRule } from "../_shared/reply-memory.js";
import { markSeen, nextDueInMs, pauseThenSend, waitBeforeTypingMs } from "../_shared/typing-plan.js";
import { BUBBLE_GAP_MAX_MS, checkBubbleTurn, drawGaps, kickOutboxTick, partFields, partKey, plannedRunAts, scheduleNextBubble, sentPayload } from "../_shared/bubble-spacing.js";
import { SUPERSEDED_REASON, blockSupersededReply, coalesceBurst, loadUnansweredBurst, replySuperseded, stampInboundMid, stillOwnsBurstTurn, supersedeThreadReplies, waitForBurstTurn } from "../_shared/burst-reply.js";
import { briefKnowledge, chooseModel, delaySeconds, handoffOnManualIgReply, handoverOnSent, leadPatch, lockOnOutbound, officeOpen, ownSendRecords, releaseAutomationLock } from "../_shared/setter-gate.js";
import { classifierSystem, classifyComment, commentVoicePlan, madridDayStartIso, parseClassifier } from "../_shared/comment-voice.js";
import { expandPrompt, promptBookingLink, resolveOutgoing, staleBookingLinks, tokenGuide, voiceCatalog, voiceClipPayload } from "../_shared/prompt-tokens.js";
import { crmProgress } from "../_shared/crm-sync.js";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { ok: false, error: "Use POST." });
  const raw = await req.text();
  const headers = readWebhookHeaders(req.headers);
  const admin = adminClient();
  const config = await loadGatewayConfig(admin);
  const jobs = [];
  let businessId: string | null = null;
  let result;
  try {
    result = await handleWebhook({
      raw,
      secret: config.webhookSecret,
      signature: headers.signature,
      eventId: headers.eventId,
      lookupAccount: async (accountId) => {
        const account = await lookupAccount(admin, accountId);
        if (account) businessId = account.businessId;
        return account;
      },
      remember: async (event) => {
        const seen = await admin.rpc("acq_gateway_seen_event", {
          p_event: event.id,
          p_business: businessId,
          p_name: event.event || ""
        });
        if (seen.error) throw new Error("dedupe failed");
      },
      seen: async (eventId) => {
        const seen = await admin.rpc("acq_gateway_seen_event", {
          p_event: eventId,
          p_business: businessId,
          p_name: ""
        });
        if (seen.error) throw new Error("dedupe failed");
        return seen.data === true;
      },
      forget: async (eventId) => {
        await admin.from("ig_gateway_events").delete().eq("event_id", eventId);
      },
      ingest: async ({ event, account, queued, kind }) => {
        businessId = account.businessId;
        const stored = await admin.rpc("acq_gateway_store_inbound", {
          p_business: account.businessId,
          p_sender: event.senderId,
          p_username: event.username,
          p_conversation: event.conversationId || event.commentId || "",
          p_external: event.externalId,
          p_body: inboundStoreBody(event),
          p_at: new Date().toISOString(),
          p_kind: event.kind
        });
        if (stored.error || !stored.data || stored.data.ok !== true) {
          const detail = stored.error ? String(stored.error.code || stored.error.message || "rpc") : "rejected";
          throw new Error("store failed: " + detail.slice(0, 120));
        }
        if (event.kind === "sent") {
          let stop = await admin.from("acq_settings").select("stop_on_human, pause_on_manual_ig_reply").eq("agent_id", account.businessId).maybeSingle();
          if (stop.error && /pause_on_manual_ig_reply|schema cache|column/i.test(String(stop.error.message || ""))) {
            stop = await admin.from("acq_settings").select("stop_on_human").eq("agent_id", account.businessId).maybeSingle();
          }
          if (stop.error) throw new Error("settings lookup failed");
          const pauseManual = stop.data && stop.data.pause_on_manual_ig_reply === true;
          if (pauseManual && stored.data.thread_id) {
            const own = await recentOwnSends(admin, account.businessId, stored.data.thread_id);
            if (handoffOnManualIgReply({
              pauseOnManual: true,
              sentVia: event.sentVia,
              messageId: event.messageId || event.externalId,
              text: event.text,
              ownIds: own.ids,
              ownTexts: own.texts
            })) {
              await admin.from("ig_threads").update({ human_locked: true, updated_at: new Date().toISOString() }).eq("id", stored.data.thread_id).eq("business_id", account.businessId);
              await admin.from("acq_contacts").update({ ai_enabled: false, automated: false }).eq("business_id", account.businessId).eq("external_id", event.senderId);
            }
          } else if (handoverOnSent(stop.data && stop.data.stop_on_human) && stored.data.thread_id) {
            const own = await recentOwnTexts(admin, account.businessId, stored.data.thread_id);
            if (lockOnOutbound({ stopOnHuman: true, sentVia: event.sentVia, text: event.text, ownTexts: own })) {
              await admin.from("ig_threads").update({ human_locked: true, updated_at: new Date().toISOString() }).eq("id", stored.data.thread_id).eq("business_id", account.businessId);
            }
          }
        }
        if (!queued) return;
        if (event.kind === "message" && !await connectedSenderOk(admin, account.businessId, stored.data.thread_id, event.username)) return;
        const lead = await admin.from("acq_contacts").select("ai_enabled").eq("business_id", account.businessId).eq("external_id", event.senderId).maybeSingle();
        if (lead.error) throw new Error("lead lookup failed");
        if (!shouldAutoReply(true, lead.data)) return;
        const queuedRow = await admin.rpc("acq_gateway_enqueue", {
          p_business: account.businessId,
          p_thread: stored.data.thread_id,
          p_kind: kind,
          p_payload: planPayload(event, stored.data.conversation_id),
          p_key: idempotencyKey(event.id)
        });
        if (queuedRow.error || !queuedRow.data) throw new Error("queue failed");
        jobs.push({
          id: queuedRow.data,
          event,
          account,
          threadId: stored.data.thread_id
        });
        if (event.kind === "message" && stored.data.thread_id) {
          await supersedeThreadReplies(admin, {
            businessId: account.businessId,
            threadId: stored.data.thread_id,
            keepId: queuedRow.data
          });
        }
      }
    });
  } catch (error) {
    console.error("webhook_failed", safeWebhookError(error));
    return json(500, { ok: false, error: "Could not store the event." });
  }
  if (result.body && result.body.duplicate) {
    try { await resumeStuck(admin, raw, jobs); } catch (_error) { /* the next delivery can plan it */ }
  }
  if (jobs.length) {
    const task = settle(admin, config.apiKey, jobs).catch(() => {});
    const edge = (globalThis as { EdgeRuntime?: { waitUntil?: (task: Promise<unknown>) => void } }).EdgeRuntime;
    if (edge && edge.waitUntil) edge.waitUntil(task);
    else await task;
  }
  return json(result.status, result.body);
});

// Replies to another Roleflow-connected account stop after a few in a row, so
// two setters cannot loop. Real leads are never affected.
async function connectedSenderOk(admin, businessId, threadId, username) {
  if (!String(username || "").trim() || !threadId) return true;
  const rows = await admin.from("ig_gateway_accounts").select("username").eq("status", "connected");
  if (rows.error) throw new Error("account lookup failed");
  const connected = fromConnectedAccount(username, (rows.data || []).map((row) => row.username));
  if (!connected) return true;
  const since = new Date(Date.now() - CONNECTED_SENDER_WINDOW_MS).toISOString();
  const out = await admin.from("ig_messages").select("id", { count: "exact", head: true }).eq("business_id", businessId).eq("thread_id", threadId).eq("direction", "out").gte("created_at", since);
  if (out.error) throw new Error("message count failed");
  return connectedSenderAllowed(true, out.count || 0);
}

// A delivery that was stored but whose reply was never planned (the background
// task was killed, or the provider retried) is planned on the next delivery.
async function resumeStuck(admin, raw: string, jobs) {
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch (_error) { return; }
  const event = normalizeEvent(payload, "");
  if (!event.id || event.ignored || !event.accountId) return;
  const account = await lookupAccount(admin, event.accountId);
  if (!account) return;
  const row = await admin.from("ig_outbox").select("id, thread_id, status, payload").eq("business_id", account.businessId).eq("idempotency_key", idempotencyKey(event.id)).maybeSingle();
  if (row.error || !row.data || row.data.status !== "pending" || !row.data.payload || row.data.payload.needsPlan !== true || !row.data.thread_id) return;
  jobs.push({ id: row.data.id, event, account, threadId: row.data.thread_id });
}

async function recentOwnTexts(admin, businessId, threadId) {
  const own = await recentOwnSends(admin, businessId, threadId);
  return own.texts;
}

async function recentOwnSends(admin, businessId, threadId) {
  if (!threadId) return { ids: [], texts: [] };
  const rows = await admin.from("ig_outbox").select("id, payload").eq("business_id", businessId).eq("thread_id", threadId).in("status", ["pending", "running", "done"]).order("run_at", { ascending: false }).limit(30);
  if (rows.error || !rows.data) return { ids: [], texts: [] };
  return ownSendRecords(rows.data);
}

async function lookupAccount(admin, accountId) {
  if (!accountId) return null;
  const row = await admin.from("ig_gateway_accounts").select("business_id, account_id, status").eq("account_id", accountId).eq("status", "connected").maybeSingle();
  if (row.error || !row.data) return null;
  const settings = await admin.from("acq_settings").select("system_enabled").eq("agent_id", row.data.business_id).maybeSingle();
  const role = await admin.rpc("acq_role_on", { p_agent: row.data.business_id, p_role: "comment_to_dm" });
  const commentVoice = await agentEnabled(admin, row.data.business_id, "comment_voice");
  const setterOn = await agentEnabled(admin, row.data.business_id, "setter");
  return {
    businessId: row.data.business_id,
    accountId: row.data.account_id,
    systemEnabled: Boolean(settings.data && settings.data.system_enabled),
    setterOn,
    commentToDm: role.data === true,
    commentVoice
  };
}

// Later messages of a reply (10 to 20 s apart) due within this window go out
// from this request. The request stops after the budget, well inside the edge
// time limit; anything still waiting is handed to the outbox tick, which keeps
// sending at the same spacing.
const FOLLOW_ON_HORIZON_MS = BUBBLE_GAP_MAX_MS + 1000;
const FOLLOW_ON_BUDGET_MS = 60000;

async function settle(admin, apiKey, jobs) {
  for (const job of jobs) await planJob(admin, job, apiKey);
  const businesses = [...new Set(jobs.map((job) => job.account.businessId))];
  const started = Date.now();
  for (const businessId of businesses) {
    await sendPending(admin, apiKey, businessId);
    while (Date.now() - started < FOLLOW_ON_BUDGET_MS) {
      const next = await admin.from("ig_outbox").select("run_at").eq("business_id", businessId).eq("transport", "official").eq("status", "pending").order("run_at", { ascending: true }).limit(5);
      const delay = nextDueInMs(next.data || [], Date.now(), FOLLOW_ON_HORIZON_MS);
      if (delay === null) break;
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      await sendPending(admin, apiKey, businessId);
    }
  }
  const left = await admin.from("ig_outbox").select("id").in("business_id", businesses).eq("transport", "official").eq("status", "pending").not("payload->>replyOf", "is", null).limit(1);
  if (left.data && left.data.length) await kickOutboxTick(admin, fetch);
}

async function planJob(admin, job, apiKey) {
  const current = await admin.from("ig_outbox").select("id, status, payload, kind").eq("id", job.id).maybeSingle();
  if (!current.data || current.data.status !== "pending" || !current.data.payload || current.data.payload.needsPlan !== true) return;
  if (current.data.kind === "comment_voice") {
    await planCommentVoice(admin, job, current.data);
    return;
  }
  if (job.event.kind === "message" && job.threadId) {
    const turn = await waitForBurstTurn(admin, {
      businessId: job.account.businessId,
      threadId: job.threadId,
      inboundMid: job.event.externalId || current.data.payload.inboundMid
    });
    if (turn.action === "supersede") {
      await admin.from("ig_outbox").update({ status: "blocked", last_error: SUPERSEDED_REASON }).eq("id", job.id).eq("status", "pending");
      return;
    }
  }
  const threadRes = await admin.from("ig_threads").select("state, human_locked, human_locked_by, attributes, score, last_user_message_at").eq("id", job.threadId).eq("business_id", job.account.businessId).maybeSingle();
  const row = threadRes.data || {};
  const thread = {
    state: row.state || (job.event.kind === "comment" ? "comment_to_dm" : "qualification"),
    human_locked: row.human_locked === true,
    attributes: row.attributes || {},
    score: row.score || null,
    lastUserMessageAt: row.last_user_message_at || new Date().toISOString()
  };
  if (thread.human_locked && job.threadId) {
    const own = await recentOwnTexts(admin, job.account.businessId, job.threadId);
    const outs = await admin.from("ig_messages").select("body").eq("business_id", job.account.businessId).eq("thread_id", job.threadId).eq("direction", "out").order("created_at", { ascending: false }).limit(20);
    if (releaseAutomationLock({
      humanLockedBy: row.human_locked_by,
      state: thread.state,
      outboundTexts: outs.error ? null : (outs.data || []).map((item) => item.body),
      ownTexts: own
    })) {
      thread.human_locked = false;
      await admin.from("ig_threads").update({ human_locked: false, updated_at: new Date().toISOString() }).eq("id", job.threadId).eq("business_id", job.account.businessId);
    }
  }
  // Every model key the shared provider reads. Claude was missing here, so a
  // business set to Claude always fell back to its second model.
  const env = {
    LLM_PROVIDER: Deno.env.get("LLM_PROVIDER") || "",
    ANTHROPIC_API_KEY: Deno.env.get("ANTHROPIC_API_KEY") || "",
    ANTHROPIC_MODEL: Deno.env.get("ANTHROPIC_MODEL") || "",
    OPENROUTER_API_KEY: Deno.env.get("OPENROUTER_API_KEY") || "",
    OPENROUTER_MODEL: Deno.env.get("OPENROUTER_MODEL") || "",
    XAI_API_KEY: Deno.env.get("XAI_API_KEY") || "",
    XAI_MODEL: Deno.env.get("XAI_MODEL") || "",
    OPENAI_API_KEY: Deno.env.get("OPENAI_API_KEY") || "",
    OPENAI_MODEL: Deno.env.get("OPENAI_MODEL") || "",
    GEMINI_API_KEY: Deno.env.get("GEMINI_API_KEY") || "",
    GOOGLE_API_KEY: Deno.env.get("GOOGLE_API_KEY") || "",
    GEMINI_MODEL: Deno.env.get("GEMINI_MODEL") || ""
  };
  const role = job.event.kind === "comment" ? "comment_to_dm" : "qualification";
  const setterOn = await agentEnabled(admin, job.account.businessId, "setter");
  if (!setterOn) {
    await admin.from("ig_outbox").update({ status: "blocked", last_error: "The agent is off." }).eq("id", job.id).eq("status", "pending");
    return;
  }
  const savedPrompt = await admin.from("acq_agent_prompts").select("body").eq("business_id", job.account.businessId).maybeSingle();
  const setterPrompt = savedPrompt.error || !savedPrompt.data ? "" : String(savedPrompt.data.body || "").trim();
  if (!setterPrompt) {
    await admin.from("ig_outbox").update({ status: "blocked", last_error: "Save a system prompt before the setter can reply." }).eq("id", job.id).eq("status", "pending");
    return;
  }
  const gate = await admin.from("acq_settings").select("office_mode, timezone, office_start, office_end, hours_by_day, reply_delay_seconds, reply_delay_max_seconds, setter_model, booking_fallback_url").eq("agent_id", job.account.businessId).maybeSingle();
  if (gate.error) {
    await admin.from("ig_outbox").update({ status: "failed", last_error: "The reply was not prepared." }).eq("id", job.id).eq("status", "pending");
    return;
  }
  const prefs = gate.data || {};
  if (!officeOpen({
    now: Date.now(),
    timeZone: prefs.timezone || "Europe/Madrid",
    mode: prefs.office_mode || "always",
    start: prefs.office_start,
    end: prefs.office_end,
    hoursByDay: prefs.hours_by_day || {}
  })) {
    await admin.from("ig_outbox").update({ status: "blocked", last_error: "Outside office hours." }).eq("id", job.id).eq("status", "pending");
    return;
  }
  if (!thread.human_locked) {
    const seenGate = await readDmGate(admin, job.account.businessId);
    if (seenGate.open) await markSeen(job.event, job.account.accountId, apiKey, fetch);
  }
  let heardVoice = null;
  if (!job.event.voice && current.data.payload && current.data.payload.voice) {
    job.event = { ...job.event, voice: current.data.payload.voice };
  }
  if (job.event.voice) {
    const heard = await understandVoice(job.event.voice, env, await voiceOptions(admin, job.account.businessId, { refresh: voiceRefreshRequest(job.event, apiKey) }));
    if (!heard.ok) {
      await voiceNotUnderstood(admin, job, current.data.payload.conversationRowId, heard.reason);
      return;
    }
    await recordVoiceTranscript(admin, job, current.data.payload.conversationRowId, heard);
    heardVoice = { transcribed: true, language: heard.language };
    job.event = { ...job.event, text: inboundText(job.event.text, heard.text) };
  }
  if (job.event.kind === "message" && job.threadId) {
    await transcribeBurstVoices(admin, job, env, apiKey, current.data.payload.conversationRowId);
    const burst = await loadUnansweredBurst(admin, job.account.businessId, job.threadId);
    const coalesced = coalesceBurst(burst);
    if (coalesced) job.event = { ...job.event, text: coalesced };
    if (!await stillOwnsBurstTurn(admin, { businessId: job.account.businessId, threadId: job.threadId, inboundMid: job.event.externalId || current.data.payload.inboundMid })) {
      await admin.from("ig_outbox").update({ status: "blocked", last_error: SUPERSEDED_REASON }).eq("id", job.id).eq("status", "pending");
      return;
    }
  }
  const loaded = await loadSetterReply(admin, job.account.businessId, env);
  const runtime = loaded.chain[0];
  if (!runtime) {
    await admin.from("ig_outbox").update({ status: "blocked", last_error: "The setter is not configured." }).eq("id", job.id).eq("status", "pending");
    return;
  }
  if (runtime.provider === "xai" && (runtime.model === "grok-4.3" || runtime.model === "grok-4.7")) {
    runtime.model = chooseModel({ preferred: runtime.model, text: job.event.text, state: thread.state });
  }
  let plan;
  try {
    const studio = await promptSections(admin, job.account.businessId, "inbound_manager");
    const roleSections = await promptSections(admin, job.account.businessId, role);
    const sections = { ...roleSections, ...studio };
    const tools = await admin.from("acq_agent_tools").select("kind, name, config").eq("business_id", job.account.businessId);
    if (tools.error) throw new Error("tools lookup failed");
    const settings = await admin.from("acq_settings").select("offer_summary, icp_notes, knowledge_base").eq("agent_id", job.account.businessId).maybeSingle();
    const brief = await admin.from("acq_business_briefs").select("fields").eq("business_id", job.account.businessId).maybeSingle();
    const knowledge = (settings.data
      ? "\n\nBusiness knowledge\nOffer: " + (settings.data.offer_summary || "") + "\nICP: " + (settings.data.icp_notes || "") + "\nNotes: " + (settings.data.knowledge_base || "")
      : "") + briefKnowledge(brief.data && brief.data.fields);
    // The booking link in this business's own setter prompt is the one sent.
    const bookingSettings = { booking_fallback_url: prefs.booking_fallback_url || "" };
    const booking = bookingBehaviour({
      sections,
      tools: tools.data || [],
      settings: bookingSettings,
      promptLink: promptBookingLink(setterPrompt)
    });
    const bookingLink = booking.link;
    const staleLinks = staleBookingLinks(bookingLink, storedBookingLinks(tools.data || [], bookingSettings));
    const clipRows = await admin.from("acq_owner_clips").select("id, label, when_to_use, kind, storage_path, mime_type, delivery_path, delivery_mime, active, speech_provider").eq("business_id", job.account.businessId).eq("active", true);
    const clips = clipRows.error ? [] : (clipRows.data || []);
    const sentRows = await admin.from("acq_clip_sends").select("clip_id").eq("business_id", job.account.businessId).eq("conversation_key", String(job.threadId || ""));
    const alreadySent = sentRows.error ? [] : (sentRows.data || []).map((item) => item.clip_id);
    const voiceRows = await admin.from("acq_voice_library").select("id, title, slot, storage_path, mime_type, active").eq("agent_id", job.account.businessId).eq("active", true);
    const catalog = voiceCatalog(voiceRows.error ? [] : voiceRows.data || []);
    const promptBody = expandPrompt(setterPrompt, bookingLink) + "\n\n" + tokenGuide(catalog, bookingLink) + "\n\n" + systemPrompt({}, booking) + knowledge + clipInstructions(clips);
    const memory = await loadMemory(admin, { businessId: job.account.businessId, conversationRowId: current.data.payload.conversationRowId, threadId: job.threadId, excludeId: job.id });
    const ask = (extra) => planGatewayReply({
      thread,
      eventKind: job.event.kind,
      text: job.event.text,
      now: Date.now(),
      booking,
      llm: () => completeJson({
        env,
        chain: loaded.chain,
        voice: loaded.voice,
        onError: (info) => logLlmError(admin, {
          businessId: job.account.businessId,
          purpose: "setter",
          ...info,
          message: info.auth && info.source === "own"
            ? "This business's Claude API key was rejected. Fell back to the next model."
            : info.message
        }),
        tools: [bookingTool()],
        system: promptBody + voiceRule(heardVoice) + memoryRule() + (extra || ""),
        messages: [{ role: "user", content: JSON.stringify(modelInbound({ inbound: job.event.text || "", state: thread.state, attributes: thread.attributes || {}, recent_messages: memory }, heardVoice)) }]
      })
    });
    plan = await ask("");
    const repeated = repeatedBubble(replyText(plan), ourRecentBubbles(memory));
    if (repeated) plan = await ask(retryRule(repeated));
    plan.clipChoice = chooseClip({
      requestedId: plan.clipId || clipFromSlot(plan.voiceNoteSlot, clips),
      clips,
      alreadySent,
      promptText: promptBody
    });
    plan.voiceCatalog = catalog;
    plan.bookingLink = bookingLink;
    plan.staleLinks = staleLinks;
  } catch (error) {
    const unconfigured = Boolean(error && typeof error === "object" && "code" in error && error.code === "llm_unconfigured");
    await admin.from("ig_outbox").update({
      status: unconfigured ? "blocked" : "failed",
      last_error: unconfigured ? "The setter is not configured." : "The reply was not prepared."
    }).eq("id", job.id).eq("status", "pending");
    return;
  }
  if (job.event.kind === "message" && job.threadId && !await stillOwnsBurstTurn(admin, { businessId: job.account.businessId, threadId: job.threadId, inboundMid: job.event.externalId || current.data.payload.inboundMid })) {
    await admin.from("ig_outbox").update({ status: "blocked", last_error: SUPERSEDED_REASON }).eq("id", job.id).eq("status", "pending");
    return;
  }
  const spoken = resolveOutgoing(replyText(plan), { voices: plan.voiceCatalog || [], bookingLink: plan.bookingLink, staleLinks: plan.staleLinks || [] });
  const text = spoken.text;
  const sentBookingLink = Boolean(plan.bookingLink && text && text.includes(plan.bookingLink));
  const nowIso = new Date().toISOString();
  const threadProgress = crmProgress({
    threadState: plan.state,
    score: plan.score,
    currentCrmState: "",
    currentLeadStatus: thread.score || "",
    sentBookingLink
  });
  const patch: { state?: string; score?: string; lead_status?: string; attributes?: Record<string, string>; updated_at: string } = {
    state: plan.state,
    lead_status: threadProgress.lead_status,
    attributes: plan.attributes || {},
    updated_at: nowIso
  };
  if (plan.score) patch.score = plan.score;
  await admin.from("ig_threads").update(patch).eq("id", job.threadId).eq("business_id", job.account.businessId);
  if (job.event.senderId) {
    const contact = await admin.from("acq_contacts").select("id, attributes, tags, crm_state, lead_status, is_converted").eq("business_id", job.account.businessId).eq("external_id", job.event.senderId).maybeSingle();
    const rules = await admin.from("acq_tag_rules").select("name, rule_text").eq("business_id", job.account.businessId);
    if (contact.data) {
      const next = leadPatch({
        attributes: contact.data.attributes,
        tags: contact.data.tags,
        extracted: plan.attributes,
        score: plan.score,
        inbound: job.event.text,
        rules: rules.data || []
      });
      const progress = crmProgress({
        threadState: plan.state,
        score: plan.score,
        currentCrmState: contact.data.crm_state,
        currentLeadStatus: contact.data.lead_status,
        sentBookingLink
      });
      const contactPatch: Record<string, unknown> = {
        attributes: next.attributes,
        tags: next.tags,
        crm_state: progress.crm_state,
        lead_status: progress.lead_status,
        updated_at: nowIso
      };
      if (progress.is_converted && !contact.data.is_converted) {
        contactPatch.is_converted = true;
        contactPatch.converted_at = nowIso;
      }
      await admin.from("acq_contacts").update(contactPatch).eq("id", contact.data.id).eq("business_id", job.account.businessId);
      // Stage history is written by the acq_contacts_stage_event trigger (acq_record_crm_stage) on crm_state changes.
    }
  }
  const tokenVoice = spoken.voices[0] && job.event.kind !== "comment" ? voiceClipPayload(spoken.voices[0]) : null;
  let chosen = tokenVoice || plan.clipChoice || null;
  if (chosen && !tokenVoice) {
    const recorded = await admin.from("acq_clip_sends").insert({
      business_id: job.account.businessId,
      clip_id: chosen.id,
      conversation_key: String(job.threadId || "")
    }).select("id");
    if (recorded.error || !recorded.data || !recorded.data.length) chosen = null;
  }
  const inboundMid = job.event.externalId || current.data.payload.inboundMid;
  if (job.event.kind === "message" && job.threadId) {
    const live = await admin.from("ig_outbox").select("status").eq("id", job.id).maybeSingle();
    if (!live.data || live.data.status !== "pending") return;
    if (!await stillOwnsBurstTurn(admin, { businessId: job.account.businessId, threadId: job.threadId, inboundMid })) {
      await admin.from("ig_outbox").update({ status: "blocked", last_error: SUPERSEDED_REASON }).eq("id", job.id).eq("status", "pending");
      await supersedeThreadReplies(admin, { businessId: job.account.businessId, threadId: job.threadId, keepId: null });
      return;
    }
  }
  if (!text && !chosen) {
    await admin.from("ig_outbox").update({ status: "done", last_error: null, payload: stampInboundMid(enqueueBody(job.event, "", current.data.payload.conversationRowId), inboundMid) }).eq("id", job.id).eq("status", "pending");
    return;
  }
  const wait = delaySeconds(prefs.reply_delay_seconds, prefs.reply_delay_max_seconds, Math.random);
  const splitLookup = await admin.from("acq_settings").select("reply_split_words").eq("agent_id", job.account.businessId).maybeSingle();
  const splitWords = splitLookup.error || !splitLookup.data || splitLookup.data.reply_split_words == null ? 15 : Number(splitLookup.data.reply_split_words);
  const parts = limitTurnQuestions(splitReply(text, splitWords));
  const outbound = parts[0] || "";
  if (!outbound && !chosen) {
    await admin.from("ig_outbox").update({ status: "done", last_error: null, payload: stampInboundMid(enqueueBody(job.event, "", current.data.payload.conversationRowId), inboundMid) }).eq("id", job.id).eq("status", "pending");
    return;
  }
  const payload = stampInboundMid(enqueueBody({ ...job.event, text: outbound }, outbound, current.data.payload.conversationRowId), inboundMid);
  // Each later message lands 10 to 20 s (a fresh random draw) after the one
  // before it. These times are estimates; each send moves the next one to land
  // exactly its gap after the real send.
  const gaps = drawGaps(parts.length, Math.random);
  const runAts = plannedRunAts(Date.now() + wait * 1000, parts, gaps);
  if (parts.length > 1) Object.assign(payload, partFields(job.id, 0, parts.length, 0));
  for (let index = 1; index < parts.length; index += 1) {
    await admin.from("ig_outbox").insert({
      business_id: job.account.businessId,
      thread_id: job.threadId,
      kind: current.data.kind || "reply",
      transport: "official",
      payload: { ...stampInboundMid(enqueueBody(job.event, parts[index], current.data.payload.conversationRowId), inboundMid), ...partFields(job.id, index, parts.length, gaps[index]) },
      run_at: new Date(runAts[index - 1]).toISOString(),
      status: "pending",
      idempotency_key: partKey(job.id, index)
    });
  }
  if (chosen) {
    payload.clip = {
      id: chosen.id,
      path: chosen.delivery_path || chosen.storage_path,
      mime: chosen.delivery_mime || chosen.mime_type,
      kind: chosen.kind || "audio",
      label: chosen.label || "Voice note",
      filename: chosen.filename || clipFileName(chosen),
      bucket: chosen.bucket || "owner-clips"
    };
  }
  const beforeTyping = waitBeforeTypingMs(wait, payload.text);
  if (wait > 25) {
    await admin.from("ig_outbox").update({ payload, run_at: new Date(Date.now() + beforeTyping).toISOString() }).eq("id", job.id).eq("status", "pending");
    if (job.event.kind === "message" && job.threadId && !await stillOwnsBurstTurn(admin, { businessId: job.account.businessId, threadId: job.threadId, inboundMid })) {
      await supersedeThreadReplies(admin, { businessId: job.account.businessId, threadId: job.threadId, keepId: null });
    }
    return;
  }
  if (beforeTyping > 0) await new Promise((resolve) => setTimeout(resolve, beforeTyping));
  await admin.from("ig_outbox").update({ payload }).eq("id", job.id).eq("status", "pending");
  if (job.event.kind === "message" && job.threadId && !await stillOwnsBurstTurn(admin, { businessId: job.account.businessId, threadId: job.threadId, inboundMid })) {
    await supersedeThreadReplies(admin, { businessId: job.account.businessId, threadId: job.threadId, keepId: null });
  }
}

// Earlier burst messages may still be the "Voice note" placeholder if their own
// turn was superseded before transcription. Transcribe those before coalescing.
async function transcribeBurstVoices(admin, job, env, apiKey, conversationRowId) {
  const burst = await loadUnansweredBurst(admin, job.account.businessId, job.threadId);
  const pending = burst.filter((row) => String(row.body || "").trim() === VOICE_PENDING_BODY);
  if (!pending.length) return;
  const queued = await admin.from("ig_outbox").select("id, payload").eq("business_id", job.account.businessId).eq("thread_id", job.threadId).order("created_at", { ascending: false }).limit(30);
  const voices = new Map();
  for (const row of queued.data || []) {
    const payload = row.payload || {};
    const mid = String(payload.inboundMid || "");
    if (mid && payload.voice) voices.set(mid, payload.voice);
  }
  for (const message of pending) {
    const mid = String(message.meta_mid || "");
    if (!mid || mid === String(job.event.externalId || "")) continue;
    const voice = voices.get(mid);
    if (!voice) continue;
    const heard = await understandVoice(voice, env, await voiceOptions(admin, job.account.businessId, { refresh: voiceRefreshRequest({ ...job.event, voice, externalId: mid }, apiKey) }));
    if (!heard.ok) continue;
    await recordVoiceTranscript(admin, { ...job, event: { ...job.event, text: message.body, externalId: mid } }, conversationRowId, heard);
  }
}

// The transcript replaces the "Voice note" placeholder on the stored inbound rows.
async function recordVoiceTranscript(admin, job, conversationRowId, heard) {
  const body = voiceBody(job.event.text, heard.text);
  const externalId = String(job.event.externalId || "");
  if (conversationRowId && externalId) {
    await admin.from("acq_messages").update({ body, metadata: voiceMetadata(heard) }).eq("business_id", job.account.businessId).eq("conversation_id", conversationRowId).eq("external_id", externalId);
  }
  if (externalId) await admin.from("ig_messages").update({ body }).eq("business_id", job.account.businessId).eq("meta_mid", externalId);
}

// No guessed reply: the thread goes to a person and shows up under needs attention.
async function voiceNotUnderstood(admin, job, conversationRowId, reason) {
  const businessId = job.account.businessId;
  const message = voiceFailureMessage(reason);
  await admin.from("ig_outbox").update({ status: "blocked", last_error: message }).eq("id", job.id).eq("status", "pending");
  if (job.threadId) await admin.from("ig_threads").update({ human_locked: true, updated_at: new Date().toISOString() }).eq("id", job.threadId).eq("business_id", businessId);
  await admin.from("acq_exceptions").insert({ agent_id: businessId, kind: "voice_note", message, target_id: null });
  const externalId = String(job.event.externalId || "");
  const typed = String(job.event.text || "").trim();
  const body = typed ? typed + "\n\n" + VOICE_FAILED_BODY : VOICE_FAILED_BODY;
  if (conversationRowId && externalId) {
    await admin.from("acq_messages").update({ body, metadata: { voice_note: { status: "failed", reason } } }).eq("business_id", businessId).eq("conversation_id", conversationRowId).eq("external_id", externalId);
  }
  if (externalId) await admin.from("ig_messages").update({ body }).eq("business_id", businessId).eq("meta_mid", externalId);
}

async function promptSections(admin, businessId, role) {
  const current = await admin.from("acq_prompt_current").select("version_id").eq("business_id", businessId).eq("role", role).maybeSingle();
  if (!current.data) return {};
  const version = await admin.from("acq_prompt_versions").select("sections").eq("id", current.data.version_id).eq("business_id", businessId).maybeSingle();
  const sections = version.data && version.data.sections;
  return sections && typeof sections === "object" ? sections : {};
}

async function sendPending(admin, apiKey, businessId) {
  if (!apiKey) return;
  const pending = await admin.from("ig_outbox").select("id, business_id, thread_id, kind, payload, attempts, status, created_at").eq("business_id", businessId).eq("transport", "official").eq("status", "pending").lte("run_at", new Date().toISOString()).order("run_at", { ascending: true }).limit(5);
  for (const row of pending.data || []) {
    if (!row.payload || row.payload.needsPlan) continue;
    if (!String(row.payload.text || "").trim() && !(row.payload.clip && row.payload.clip.path)) continue;
    await sendOne(admin, apiKey, row);
  }
}

async function sendOne(admin, apiKey, row) {
  const gate = await readDmGate(admin, row.business_id);
  if (!gate.open) {
    await admin.from("ig_outbox").update({ status: "blocked", last_error: gate.reason }).eq("id", row.id).eq("status", "pending");
    return;
  }
  if (await replySuperseded(admin, row)) {
    await blockSupersededReply(admin, row, "pending");
    return;
  }
  // A later message of a reply waits for the one before it and for its gap.
  const turn = await checkBubbleTurn(admin, row, Date.now());
  if (turn.action === "hold") {
    await admin.from("ig_outbox").update({ run_at: new Date(turn.runAt).toISOString() }).eq("id", row.id).eq("status", "pending");
    return;
  }
  if (turn.action === "stop") {
    await admin.from("ig_outbox").update({ status: "blocked", last_error: turn.reason }).eq("id", row.id).eq("status", "pending");
    return;
  }
  const stamped = await stampAgentEnabled(admin, row);
  if (sendBlocked(stamped)) {
    await admin.from("ig_outbox").update({ status: "blocked", last_error: "The agent is off." }).eq("id", row.id).eq("status", "pending");
    return;
  }
  if (privateReplyKind(row.kind) && row.payload) {
    delete row.payload.clip;
    delete row.payload.attachmentUrl;
    delete row.payload.attachmentType;
  }
  const locked = await admin.from("ig_outbox").update({ status: "running", attempts: (row.attempts || 0) + 1 }).eq("id", row.id).eq("status", "pending").select("id");
  if (!locked.data || !locked.data.length) return;
  let prepared = row;
  try {
    prepared = await withAttachment(row, apiKey, fetch, (clip) => downloadOwnerClip(admin, clip));
  } catch (_error) {
    await admin.from("ig_outbox").update({ status: "failed", last_error: "The voice note was not sent." }).eq("id", row.id);
    return;
  }
  const request = sendRequest(prepared);
  const result = await pauseThenSend(prepared, apiKey, async () => {
    try {
      const response = await fetch(API_BASE + request.path, {
        method: "POST",
        headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(request.body)
      });
      const payload = await response.json().catch(() => ({}));
      return interpretSend(response.status, payload);
    } catch (_error) {
      return { ok: false, status: "failed", error: "The reply was not sent." };
    }
  }, { fetchImpl: fetch });
  const written = outboxWriteStatus(result);
  const sentAt = Date.now();
  const patch: { status: string; last_error: string | null; payload?: Record<string, unknown> } = { status: written.status, last_error: written.last_error };
  if (result.ok && !privateReplyKind(row.kind)) patch.payload = sentPayload(row.payload, sentAt, result.messageId);
  await admin.from("ig_outbox").update(patch).eq("id", row.id);
  if (!result.ok) return;
  await scheduleNextBubble(admin, row, sentAt);
  const recorded = sentMessage(prepared);
  const conversationId = row.payload.conversationRowId;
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

async function planCommentVoice(admin, job, row) {
  const businessId = job.account.businessId;
  const enabled = await agentEnabled(admin, businessId, "comment_voice");
  const rulesRes = await admin.from("acq_comment_voice_rules").select("id, keywords, intent, message, clip_id, position").eq("business_id", businessId).order("position", { ascending: true });
  const capRes = await admin.from("acq_comment_voice_settings").select("daily_cap").eq("business_id", businessId).maybeSingle();
  if (rulesRes.error || capRes.error) {
    await admin.from("ig_outbox").update({ status: "blocked", last_error: "Comment voice is not ready." }).eq("id", job.id).eq("status", "pending");
    return;
  }
  const rules = rulesRes.data || [];
  const commentId = String(job.event.commentId || "");
  const commenterId = String(job.event.senderId || "");
  const priorComment = commentId
    ? await admin.from("acq_comment_voice_log").select("id").eq("business_id", businessId).eq("comment_id", commentId).limit(1)
    : { data: [] };
  const priorPerson = commenterId
    ? await admin.from("acq_comment_voice_log").select("id").eq("business_id", businessId).eq("commenter_id", commenterId).eq("queued", true).limit(1)
    : { data: [] };
  const today = await admin.from("acq_comment_voice_log").select("id", { count: "exact", head: true }).eq("business_id", businessId).eq("queued", true).gte("created_at", madridDayStartIso(Date.now()));
  let model = null;
  if (enabled && rules.some((rule) => String(rule.intent || "").trim())) {
    const quick = classifyComment({ text: job.event.text, rules });
    if (!quick.matched) model = await classifyWithModel(admin, businessId, job.event.text, rules);
  }
  const plan = commentVoicePlan({
    enabled,
    text: job.event.text,
    rules,
    model,
    commentId,
    commenterId,
    commentAt: job.event.commentedAt || (row.payload && row.payload.commentedAt) || new Date().toISOString(),
    now: Date.now(),
    dailyCap: capRes.data && capRes.data.daily_cap,
    seenComment: Boolean(priorComment.data && priorComment.data.length),
    seenCommenter: Boolean(priorPerson.data && priorPerson.data.length),
    sentToday: today.count || 0
  });
  const logged = await admin.from("acq_comment_voice_log").insert({
    business_id: businessId,
    comment_id: commentId,
    commenter_id: commenterId,
    commenter_username: String(job.event.username || "").slice(0, 80),
    comment_text: String(job.event.text || "").slice(0, 1000),
    matched: plan.log.matched,
    queued: false,
    reason: plan.log.reason,
    rule_id: plan.log.rule_id,
    clip_id: plan.log.clip_id
  });
  if (logged.error || !plan.send) {
    await admin.from("ig_outbox").update({
      status: enabled ? "done" : "blocked",
      last_error: enabled ? null : "The agent is off.",
      payload: { ...(row.payload || {}), needsPlan: false, decision: plan.log.reason }
    }).eq("id", job.id).eq("status", "pending");
    return;
  }
  const payload = enqueueBody(job.event, plan.send.text, row.payload && row.payload.conversationRowId);
  payload.needsPlan = false;
  payload.intendedClipId = plan.send.intendedClipId || "";
  const marked = await admin.from("acq_comment_voice_log").update({ queued: true }).eq("business_id", businessId).eq("comment_id", commentId);
  if (marked.error) payload.intendedClipId = payload.intendedClipId || "";
  await admin.from("ig_outbox").update({ payload }).eq("id", job.id).eq("status", "pending");
}

async function classifyWithModel(admin, businessId, text, rules) {
  const env = Deno.env.toObject();
  try {
    const loaded = await loadBusinessRuntime(admin, businessId, "setter", env);
    if (!loaded.runtime && !loaded.fallback) return null;
    const raw = await completeJson({
      env,
      runtime: loaded.runtime,
      fallback: loaded.fallback,
      onError: (info) => logLlmError(admin, { businessId, purpose: "comment_voice", ...info }),
      system: classifierSystem(rules),
      messages: [{ role: "user", content: String(text || "").slice(0, 2000) }],
      responseFormat: { type: "text" },
      maxTokens: 200,
      temperature: 0
    });
    return parseClassifier(typeof raw === "string" ? raw : "", rules);
  } catch (_error) {
    return null;
  }
}

async function downloadOwnerClip(admin, clip) {
  const file = await admin.storage.from(clip.bucket || "owner-clips").download(clip.path);
  if (file.error || !file.data) throw new Error("The voice note could not be read.");
  const bytes = new Uint8Array(await file.data.arrayBuffer());
  return { bytes, mime: clip.mime || "audio/wav", filename: clip.filename || "clip.wav" };
}

function clipFileName(clip) {
  const mime = String(clip.delivery_mime || clip.mime_type || "");
  const kind = clip.kind || "audio";
  if (kind === "image") return mime.includes("png") ? "clip.png" : "clip.jpg";
  if (kind === "video") return "clip.mp4";
  if (mime.includes("wav")) return "clip.wav";
  if (mime.includes("aac")) return "clip.aac";
  return "clip.m4a";
}
