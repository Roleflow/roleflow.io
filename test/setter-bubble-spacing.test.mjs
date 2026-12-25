// Setter replies split into several Instagram messages go out 10 to 20 s apart
// (fresh uniform draw per gap), in order, with typing inside the gap.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BUBBLE_GAP_MAX_MS, BUBBLE_GAP_MIN_MS, BUBBLE_GIVE_UP_MS, EARLIER_NOT_SENT,
  bubbleGapMs, bubbleTurn, checkBubbleTurn, clampGapMs, drawGaps, partFields, partKey,
  plannedRunAts, runAtAfter, scheduleNextBubble, sentPayload
} from "../supabase/functions/_shared/bubble-spacing.js";
import { TYPING_MAX_MS, textLeadMs, typingLeadMs } from "../supabase/functions/_shared/typing-plan.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

// Gap draw: uniform over [10 s, 20 s], fresh per gap.
assert.equal(BUBBLE_GAP_MIN_MS, 10000);
assert.equal(BUBBLE_GAP_MAX_MS, 20000);
assert.equal(bubbleGapMs(() => 0), 10000);
assert.equal(bubbleGapMs(() => 1), 20000);
assert.equal(bubbleGapMs(() => 0.5), 15000);
assert.equal(bubbleGapMs(() => 7), 20000);
assert.equal(bubbleGapMs(() => NaN), 15000);
let seed = 7;
const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const draws = Array.from({ length: 5000 }, () => bubbleGapMs(rng));
assert.ok(draws.every((gap) => gap >= 10000 && gap <= 20000));
const mean = draws.reduce((a, b) => a + b, 0) / draws.length;
assert.ok(Math.abs(mean - 15000) < 250, "mean " + mean);
const buckets = [0, 0, 0, 0, 0];
draws.forEach((gap) => { buckets[Math.min(4, Math.floor((gap - 10000) / 2000))] += 1; });
buckets.forEach((count) => assert.ok(count > 850 && count < 1150, "bucket " + count));
assert.equal(clampGapMs(4000), 10000);
assert.equal(clampGapMs(99999), 20000);
assert.equal(clampGapMs(undefined), 10000);
const gaps = drawGaps(4, () => 0.25);
assert.deepEqual(gaps, [0, 12500, 12500, 12500]);

// Typing (max 6 s) always fits inside the smallest gap.
assert.ok(TYPING_MAX_MS < BUBBLE_GAP_MIN_MS);

// Planned times: message k lands gap_k after message k-1; typing starts inside the gap.
const texts = ["Hey, appreciate you reaching out.", "Quick question for you.", "a".repeat(400), "What do you do?"];
const first = Date.parse("2026-12-15T11:00:00.000Z");
const plan = plannedRunAts(first, texts, [0, 10000, 20000, 15000]);
assert.equal(plan.length, 3);
assert.equal(plan[0] + textLeadMs(texts[1]), first + 10000);
assert.equal(plan[1] + textLeadMs(texts[2]), first + 30000);
assert.equal(plan[2] + textLeadMs(texts[3]), first + 45000);
assert.equal(runAtAfter(first, 12000, texts[1]), first + 12000 - textLeadMs(texts[1]));

// Part fields.
assert.deepEqual(partFields("job-1", 0, 3, 0), { replyOf: "job-1", part: 0, parts: 3 });
assert.deepEqual(partFields("job-1", 2, 3, 12345), { replyOf: "job-1", part: 2, parts: 3, gapMs: 12345 });
assert.equal(partFields("job-1", 1, 3, 12000, first).prevSentAt, "2026-12-15T11:00:00.000Z");
assert.equal(partKey("job-1", 2), "job-1:part:2");
assert.equal(sentPayload({ text: "x" }, first).sentAt, "2026-12-15T11:00:00.000Z");

// Turn rules.
const part = (extra) => ({ id: "p", business_id: "b", payload: { text: "Quick question for you.", replyOf: "job-1", part: 1, parts: 2, gapMs: 12000, ...extra } });
const lead = typingLeadMs(part());
assert.deepEqual(bubbleTurn({ payload: { text: "hi" } }, null, first), { action: "send" });
assert.deepEqual(bubbleTurn(part(), null, first), { action: "send" });
const sentPrev = { status: "done", payload: { sentAt: new Date(first).toISOString() } };
assert.deepEqual(bubbleTurn(part(), sentPrev, first + 1000), { action: "hold", runAt: first + 12000 - lead });
assert.deepEqual(bubbleTurn(part(), sentPrev, first + 12000 - lead), { action: "send" });
assert.deepEqual(bubbleTurn(part(), sentPrev, first + 40000), { action: "send" });
assert.deepEqual(bubbleTurn(part(), { status: "failed", payload: {} }, first), { action: "stop", reason: EARLIER_NOT_SENT });
assert.deepEqual(bubbleTurn(part(), { status: "blocked", payload: {} }, first), { action: "stop", reason: EARLIER_NOT_SENT });
assert.deepEqual(bubbleTurn(part(), { status: "not_thread_owner", payload: {} }, first), { action: "stop", reason: EARLIER_NOT_SENT });
assert.deepEqual(bubbleTurn(part(), { status: "running", run_at: new Date(first).toISOString(), payload: {} }, first + 2000), { action: "hold", runAt: first + 5000 });
assert.equal(bubbleTurn(part(), { status: "running", run_at: new Date(first).toISOString(), payload: {} }, first + BUBBLE_GIVE_UP_MS + 1).action, "stop");
// Previous still scheduled 5 minutes out (long reply delay): wait for it, never give up.
const later = first + 300000;
assert.deepEqual(bubbleTurn(part(), { status: "pending", run_at: new Date(later).toISOString(), payload: {} }, first), { action: "hold", runAt: later + 12000 - lead });
// Previous sent by the Meta path: its time rides on this row.
assert.deepEqual(bubbleTurn(part({ prevSentAt: new Date(first).toISOString() }), { status: "done", payload: {} }, first + 1000), { action: "hold", runAt: first + 12000 - lead });

// Fake outbox table for the DB helpers.
function fakeDb(rows) {
  const table = rows;
  return {
    rows: table,
    from() {
      const filters = [];
      let patch = null;
      const api = {
        select() { return api; },
        update(values) { patch = values; return api; },
        eq(column, value) { filters.push([column, value]); return api; },
        maybeSingle() { const hit = table.filter((row) => filters.every(([c, v]) => row[c] === v)); return Promise.resolve({ data: hit[0] || null, error: null }); },
        then(resolve) {
          const hit = table.filter((row) => filters.every(([c, v]) => row[c] === v));
          if (patch) hit.forEach((row) => Object.assign(row, patch));
          resolve({ data: hit, error: null });
        }
      };
      return api;
    }
  };
}

// Simulation: a 6-message reply sent by a dispatcher polling every 500 ms, as the
// webhook loop and the outbox tick do. Gaps between landed messages stay inside
// 10..20 s, order holds, and typing starts inside each gap.
for (let run = 0; run < 25; run += 1) {
  const words = ["Hey, appreciate the message.", "So you run a coaching business?", "How many leads come in each week right now?", "And how are you handling them today?", "Got it.", "Want me to send over the calendar?"];
  const start = Date.parse("2026-12-15T11:00:00.000Z");
  const draw = drawGaps(words.length, rng);
  const runAts = plannedRunAts(start, words, draw);
  const rows = words.map((text, index) => ({
    id: index === 0 ? "job" : "part-" + index,
    business_id: "b",
    status: "pending",
    idempotency_key: index === 0 ? "gw:1" : partKey("job", index),
    run_at: new Date(index === 0 ? start - textLeadMs(text) : runAts[index - 1]).toISOString(),
    payload: { text, ...partFields("job", index, words.length, draw[index]) }
  }));
  const db = fakeDb(rows);
  const landed = [];
  const typingAt = [];
  for (let now = start - 10000; now < start + 200000 && landed.length < words.length; now += 500) {
    const due = rows.filter((row) => row.status === "pending" && Date.parse(row.run_at) <= now).sort((a, b) => Date.parse(a.run_at) - Date.parse(b.run_at));
    for (const row of due) {
      const turn = await checkBubbleTurn(db, row, now);
      if (turn.action === "hold") { row.run_at = new Date(turn.runAt).toISOString(); continue; }
      assert.equal(turn.action, "send");
      typingAt.push(now);
      const sentAt = now + typingLeadMs(row);
      row.status = "done";
      row.payload = sentPayload(row.payload, sentAt);
      landed.push({ index: row.payload.part, sentAt });
      await scheduleNextBubble(db, row, sentAt);
    }
  }
  assert.deepEqual(landed.map((item) => item.index), [0, 1, 2, 3, 4, 5]);
  for (let index = 1; index < landed.length; index += 1) {
    const gap = landed[index].sentAt - landed[index - 1].sentAt;
    assert.ok(gap >= 10000 - 250 && gap <= 20000 + 500, "gap " + gap);
    assert.ok(Math.abs(gap - draw[index]) <= 750, "gap follows its draw: " + gap + " vs " + draw[index]);
    assert.ok(typingAt[index] > landed[index - 1].sentAt, "typing starts inside the gap");
  }
}

// A failed message stops the rest of its reply.
{
  const rows = [
    { id: "job", business_id: "b", status: "failed", payload: { text: "a", replyOf: "job", part: 0, parts: 3 } },
    { id: "p1", business_id: "b", status: "pending", idempotency_key: "job:part:1", payload: { text: "b", replyOf: "job", part: 1, parts: 3, gapMs: 12000 } }
  ];
  assert.deepEqual(await checkBubbleTurn(fakeDb(rows), rows[1], first), { action: "stop", reason: EARLIER_NOT_SENT });
}

// Wiring.
const hook = read("supabase/functions/zernio-webhook/index.ts");
assert.doesNotMatch(hook, /index \* 4/);
assert.match(hook, /drawGaps\(parts\.length, Math\.random\)/);
assert.match(hook, /partFields\(job\.id, index, parts\.length, gaps\[index\]\)/);
assert.match(hook, /idempotency_key: partKey\(job\.id, index\)/);
assert.match(hook, /FOLLOW_ON_HORIZON_MS = BUBBLE_GAP_MAX_MS \+ 1000/);
const sendOne = hook.slice(hook.indexOf("async function sendOne"), hook.indexOf("async function planCommentVoice"));
assert.ok(sendOne.indexOf("readDmGate(") < sendOne.indexOf("checkBubbleTurn("));
assert.ok(sendOne.indexOf("checkBubbleTurn(") < sendOne.indexOf("stampAgentEnabled("));
assert.ok(sendOne.indexOf("checkBubbleTurn(") < sendOne.indexOf("fetch(API_BASE"));
assert.match(sendOne, /sentPayload\(row\.payload, sentAt\)/);
assert.match(sendOne, /scheduleNextBubble\(admin, row, sentAt\)/);
assert.match(hook, /kickOutboxTick\(admin, fetch\)/);

const tick = read("supabase/functions/ig-outbox-tick/index.ts");
const loop = tick.slice(tick.indexOf("for (const row of rows)"));
assert.ok(loop.indexOf("readDmGate(") < loop.indexOf("checkBubbleTurn("));
assert.ok(loop.indexOf("checkBubbleTurn(") < loop.indexOf("postOfficial("));
assert.match(loop, /sentPayload\(row\.payload, sentAt\)/);
assert.match(loop, /scheduleNextBubble\(admin, row, sentAt\)/);
assert.match(tick, /watchReplyParts/);
assert.match(tick, /WATCH_MS = 62000/);
assert.match(tick, /waitUntil/);

const acquisition = read("supabase/functions/roleflow-acquisition/index.ts");
const gateway = acquisition.slice(acquisition.indexOf("async function deliverGateway"), acquisition.indexOf("async function postGraph"));
assert.doesNotMatch(gateway, /setTimeout\(resolve, 1500\)/);
assert.match(gateway, /transport: "official"/);
assert.match(gateway, /idempotency_key: partKey\(replyOf, index\)/);
assert.match(gateway, /kickOutboxTick\(db, fetch\)/);
const deliver = acquisition.slice(acquisition.indexOf("async function deliver("), acquisition.indexOf("async function gatewayTarget"));
assert.doesNotMatch(deliver, /setTimeout\(resolve, 1500\)/);
assert.match(deliver, /bubbleGapMs\(Math\.random\)/);
for (const call of acquisition.match(/await deliver\(db, businessId, thread, settings, (spoken|bubbles)[^\n]*/g)) assert.match(call, /row\.id\);$/);

console.log("setter bubble spacing tests passed");
