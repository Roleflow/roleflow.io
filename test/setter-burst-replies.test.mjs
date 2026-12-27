// Rapid consecutive Instagram DMs from one lead become a single setter turn.
// A newer inbound message supersedes any overlapping plan or pending bubble.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BURST_MAX_WAIT_MS,
  BURST_QUIET_MS,
  SUPERSEDED_REASON,
  burstQuietLeftMs,
  coalesceBurst,
  isSetterReplyRow,
  isSupersedableReply,
  jobOwnsTurn,
  loadUnansweredBurst,
  pickLatestInbound,
  replyIsStale,
  replySuperseded,
  stampInboundMid,
  stillOwnsBurstTurn,
  supersedeThreadReplies,
  unansweredInbound,
  waitForBurstTurn
} from "../supabase/functions/_shared/burst-reply.js";
import { planPayload } from "../supabase/functions/_shared/ig-gateway.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

assert.equal(BURST_QUIET_MS, 3500);
assert.equal(BURST_MAX_WAIT_MS, 10000);
assert.equal(coalesceBurst([
  { direction: "in", body: "hey" },
  { direction: "in", body: "quick question" },
  { direction: "in", body: "what's the price?" }
]), "hey\nquick question\nwhat's the price?");
assert.equal(coalesceBurst([{ body: "  " }, { body: "ok" }]), "ok");

const burst = [
  { id: "1", direction: "in", kind: "text", body: "hey", created_at: "2026-12-27T10:00:00.000Z", meta_mid: "m1" },
  { id: "2", direction: "in", kind: "text", body: "price?", created_at: "2026-12-27T10:00:02.000Z", meta_mid: "m2" },
  { id: "c", direction: "in", kind: "comment", body: "nice post", created_at: "2026-12-27T10:00:03.000Z", meta_mid: "c1" },
  { id: "o", direction: "out", kind: "text", body: "Hi!", created_at: "2026-12-27T09:59:00.000Z" }
];
assert.equal(pickLatestInbound(burst).meta_mid, "m2");
assert.deepEqual(unansweredInbound(burst, "2026-12-27T09:59:00.000Z").map((row) => row.meta_mid), ["m1", "m2"]);
assert.deepEqual(unansweredInbound(burst, "2026-12-27T10:00:01.000Z").map((row) => row.meta_mid), ["m2"]);
assert.equal(jobOwnsTurn({ inboundMid: "m2", latestMid: "m2" }), true);
assert.equal(jobOwnsTurn({ inboundMid: "m1", latestMid: "m2" }), false);
assert.equal(jobOwnsTurn({ inboundMid: "", latestMid: "m2" }), true);
assert.equal(burstQuietLeftMs({ latestAt: "2026-12-27T10:00:02.000Z", now: Date.parse("2026-12-27T10:00:03.000Z") }), 2500);
assert.equal(burstQuietLeftMs({ latestAt: "2026-12-27T10:00:02.000Z", now: Date.parse("2026-12-27T10:00:06.000Z") }), 0);

assert.equal(isSetterReplyRow({ kind: "reply", payload: { eventKind: "message" } }), true);
assert.equal(isSetterReplyRow({ kind: "comment_private", payload: { eventKind: "comment" } }), false);
assert.equal(isSetterReplyRow({ kind: "recovery", payload: { eventKind: "message" } }), false);
assert.equal(isSupersedableReply({ kind: "reply", status: "pending", payload: { eventKind: "message", replyOf: "job", part: 1 } }), true);
assert.equal(isSupersedableReply({ kind: "reply", status: "done", payload: { eventKind: "message" } }), false);
assert.equal(isSupersedableReply({ kind: "human", status: "pending", payload: { text: "I'll take it" } }), false);

assert.equal(replyIsStale({ inboundMid: "m1", latestMid: "m2" }), true);
assert.equal(replyIsStale({ inboundMid: "m2", latestMid: "m2" }), false);
assert.equal(replyIsStale({ latestMid: "m2", latestAt: "2026-12-27T10:00:04.000Z", rowCreatedAt: "2026-12-27T10:00:00.000Z" }), true);
assert.equal(stampInboundMid({ text: "Hi" }, "m2").inboundMid, "m2");
assert.equal(planPayload({ text: "hey", externalId: "m9", kind: "message" }, "row-1").inboundMid, "m9");

function fakeDb(tables) {
  const store = {
    ig_messages: (tables.ig_messages || []).map((row) => ({ ...row })),
    ig_outbox: (tables.ig_outbox || []).map((row) => ({ ...row, payload: { ...(row.payload || {}) } }))
  };
  return {
    store,
    from(table) {
      const filters = [];
      let patch = null;
      let order = [];
      let limit = null;
      let single = false;
      const api = {
        select() { return api; },
        update(values) { patch = values; return api; },
        eq(column, value) { filters.push((row) => row[column] === value); return api; },
        neq(column, value) { filters.push((row) => row[column] !== value); return api; },
        order(column, opts) { order.push([column, !opts || opts.ascending !== false]); return api; },
        limit(count) { limit = count; return api; },
        maybeSingle() { single = true; return api; },
        then(resolve) {
          let hit = (store[table] || []).filter((row) => filters.every((fn) => fn(row)));
          hit = hit.slice().sort((left, right) => {
            for (const [column, ascending] of order) {
              const a = left[column];
              const b = right[column];
              if (a === b) continue;
              const cmp = a > b ? 1 : -1;
              return ascending ? cmp : -cmp;
            }
            return 0;
          });
          if (limit != null) hit = hit.slice(0, limit);
          if (patch) hit.forEach((row) => Object.assign(row, patch, row.payload && patch.payload ? {} : {}));
          if (single) resolve({ data: hit[0] || null, error: null });
          else resolve({ data: hit, error: null });
        }
      };
      return api;
    }
  };
}

const businessId = "biz-a";
const threadId = "thread-1";
const db = fakeDb({
  ig_messages: [
    { id: "out-1", business_id: businessId, thread_id: threadId, direction: "out", kind: "text", body: "Hey, what do you sell?", created_at: "2026-12-27T10:00:00.000Z" },
    { id: "in-1", business_id: businessId, thread_id: threadId, direction: "in", kind: "text", body: "hey", meta_mid: "m1", created_at: "2026-12-27T10:01:00.000Z" },
    { id: "in-2", business_id: businessId, thread_id: threadId, direction: "in", kind: "text", body: "quick one", meta_mid: "m2", created_at: "2026-12-27T10:01:01.000Z" },
    { id: "in-3", business_id: businessId, thread_id: threadId, direction: "in", kind: "text", body: "price?", meta_mid: "m3", created_at: "2026-12-27T10:01:02.500Z" }
  ],
  ig_outbox: [
    { id: "job-1", business_id: businessId, thread_id: threadId, kind: "reply", status: "pending", payload: { needsPlan: true, eventKind: "message", inboundMid: "m1" } },
    { id: "job-2", business_id: businessId, thread_id: threadId, kind: "reply", status: "pending", payload: { needsPlan: true, eventKind: "message", inboundMid: "m2" } },
    { id: "job-3", business_id: businessId, thread_id: threadId, kind: "reply", status: "pending", payload: { needsPlan: true, eventKind: "message", inboundMid: "m3" } },
    { id: "old-part", business_id: businessId, thread_id: threadId, kind: "reply", status: "pending", payload: { text: "stale bubble", eventKind: "message", inboundMid: "m0", replyOf: "old", part: 1, parts: 2, gapMs: 12000 } },
    { id: "sent", business_id: businessId, thread_id: threadId, kind: "reply", status: "done", payload: { text: "already sent", eventKind: "message", inboundMid: "m0" } },
    { id: "follow", business_id: businessId, thread_id: threadId, kind: "recovery", status: "pending", payload: { text: "", event_kind: "message" } },
    { id: "comment", business_id: businessId, thread_id: threadId, kind: "comment_private", status: "pending", payload: { needsPlan: true, eventKind: "comment" } }
  ]
});

assert.deepEqual((await loadUnansweredBurst(db, businessId, threadId)).map((row) => row.body), ["hey", "quick one", "price?"]);
assert.equal(await stillOwnsBurstTurn(db, { businessId, threadId, inboundMid: "m3" }), true);
assert.equal(await stillOwnsBurstTurn(db, { businessId, threadId, inboundMid: "m1" }), false);

const cancelled = await supersedeThreadReplies(db, { businessId, threadId, keepId: "job-3" });
assert.equal(cancelled, 3);
assert.equal(db.store.ig_outbox.find((row) => row.id === "job-1").status, "blocked");
assert.equal(db.store.ig_outbox.find((row) => row.id === "job-1").last_error, SUPERSEDED_REASON);
assert.equal(db.store.ig_outbox.find((row) => row.id === "job-2").status, "blocked");
assert.equal(db.store.ig_outbox.find((row) => row.id === "old-part").status, "blocked");
assert.equal(db.store.ig_outbox.find((row) => row.id === "job-3").status, "pending");
assert.equal(db.store.ig_outbox.find((row) => row.id === "sent").status, "done");
assert.equal(db.store.ig_outbox.find((row) => row.id === "follow").status, "pending");
assert.equal(db.store.ig_outbox.find((row) => row.id === "comment").status, "pending");

assert.equal(await replySuperseded(db, {
  business_id: businessId,
  thread_id: threadId,
  kind: "reply",
  created_at: "2026-12-27T10:01:00.500Z",
  payload: { text: "stale", eventKind: "message", inboundMid: "m1" }
}), true);
assert.equal(await replySuperseded(db, {
  business_id: businessId,
  thread_id: threadId,
  kind: "reply",
  payload: { text: "fresh", eventKind: "message", inboundMid: "m3", replyOf: "job-3", part: 1 }
}), false);
assert.equal(await replySuperseded(db, {
  business_id: businessId,
  thread_id: threadId,
  kind: "recovery",
  payload: { event_kind: "message" }
}), false);

// Debounce: the first job yields as soon as a newer inbound exists; the latest
// job waits out the quiet window, then plans with the coalesced burst.
{
  const live = fakeDb({
    ig_messages: [
      { id: "in-1", business_id: businessId, thread_id: threadId, direction: "in", kind: "text", body: "hey", meta_mid: "m1", created_at: "2026-12-27T10:01:00.000Z" }
    ],
    ig_outbox: []
  });
  let clock = Date.parse("2026-12-27T10:01:00.200Z");
  const sleeps = [];
  const first = waitForBurstTurn(live, {
    businessId,
    threadId,
    inboundMid: "m1",
    now: () => clock,
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
      if (live.store.ig_messages.length === 1) {
        live.store.ig_messages.push({
          id: "in-2", business_id: businessId, thread_id: threadId, direction: "in", kind: "text",
          body: "price?", meta_mid: "m2", created_at: new Date(clock).toISOString()
        });
      }
    }
  });
  const firstTurn = await first;
  assert.equal(firstTurn.action, "supersede");

  clock = Date.parse("2026-12-27T10:01:01.000Z");
  const latestTurn = await waitForBurstTurn(live, {
    businessId,
    threadId,
    inboundMid: "m2",
    now: () => clock,
    sleep: async (ms) => { clock += ms; }
  });
  assert.equal(latestTurn.action, "plan");
  assert.equal(latestTurn.text, "hey\nprice?");
}

// A different business/thread is isolated: cancelling one lead never touches another.
{
  const other = fakeDb({
    ig_messages: [],
    ig_outbox: [
      { id: "keep", business_id: "biz-b", thread_id: "thread-9", kind: "reply", status: "pending", payload: { eventKind: "message", inboundMid: "z1" } }
    ]
  });
  assert.equal(await supersedeThreadReplies(other, { businessId, threadId, keepId: "job-3" }), 0);
  assert.equal(other.store.ig_outbox[0].status, "pending");
}

const hook = read("supabase/functions/zernio-webhook/index.ts");
assert.match(hook, /waitForBurstTurn/);
assert.match(hook, /supersedeThreadReplies/);
assert.match(hook, /coalesceBurst/);
assert.match(hook, /stillOwnsBurstTurn/);
assert.match(hook, /replySuperseded/);
assert.match(hook, /stampInboundMid/);
assert.match(hook, /lockOnOutbound/);
assert.match(hook, /releaseAutomationLock/);
assert.match(hook, /resumeStuck/);
assert.match(hook, /recentOwnTexts/);
assert.match(hook, /connectedSenderOk/);
assert.match(hook, /drawGaps\(parts\.length, Math\.random\)/);
assert.doesNotMatch(hook, /from\("acq_stage_events"\)\.insert/);
const ingest = hook.slice(hook.indexOf("ingest: async"), hook.indexOf("if \(result.body"));
assert.ok(ingest.indexOf("acq_gateway_enqueue") < ingest.indexOf("supersedeThreadReplies"));
const planJob = hook.slice(hook.indexOf("async function planJob"), hook.indexOf("async function transcribeBurstVoices"));
assert.ok(planJob.indexOf("waitForBurstTurn") < planJob.indexOf("planGatewayReply"));
assert.ok(planJob.indexOf("stillOwnsBurstTurn") < planJob.indexOf("crmProgress"));
const sendOne = hook.slice(hook.indexOf("async function sendOne"), hook.indexOf("async function planCommentVoice"));
assert.ok(sendOne.indexOf("readDmGate(") < sendOne.indexOf("replySuperseded("));
assert.ok(sendOne.indexOf("replySuperseded(") < sendOne.indexOf("checkBubbleTurn("));
assert.ok(sendOne.indexOf("checkBubbleTurn(") < sendOne.indexOf("fetch(API_BASE"));

const tick = read("supabase/functions/ig-outbox-tick/index.ts");
const loop = tick.slice(tick.indexOf("for (const row of rows)"));
assert.ok(loop.indexOf("readDmGate(") < loop.indexOf("replySuperseded("));
assert.ok(loop.indexOf("replySuperseded(") < loop.indexOf("checkBubbleTurn("));
assert.ok(loop.indexOf("checkBubbleTurn(") < loop.indexOf("postOfficial("));
assert.match(tick, /scheduleNextBubble/);
assert.match(read("supabase/functions/_shared/burst-reply.js"), /every unanswered lead message|unanswered/);
assert.doesNotMatch(read("supabase/functions/_shared/burst-reply.js"), /eujfwcrm|roleflow\.io\/|business_id.*=.*['\"][0-9a-f-]{36}/);

console.log("setter burst reply tests passed");
