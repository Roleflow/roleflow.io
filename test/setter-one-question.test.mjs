import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { countQuestions, limitTurnQuestions } from "../supabase/functions/_shared/one-question.js";
import { planTurn } from "../supabase/functions/roleflow-acquisition/ig/engine.js";
import { planGatewayReply, replyText } from "../supabase/functions/_shared/ig-gateway.js";
import { splitReply } from "../supabase/functions/_shared/split-reply.js";
import { CLAUDE_SONNET_MODEL, loadSetterReply, setterReplyPlan } from "../supabase/functions/_shared/llm-provider.js";
import { completeJson } from "../supabase/functions/roleflow-acquisition/ig/llm.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const now = Date.parse("2026-12-27T12:00:00Z");

test("a single question is kept", () => {
  assert.deepEqual(limitTurnQuestions(["who handles your DMs right now?"]), ["who handles your DMs right now?"]);
  assert.equal(countQuestions("who handles your DMs right now?"), 1);
});

test("two questions in one bubble are trimmed to the first", () => {
  assert.deepEqual(
    limitTurnQuestions(["Got it. Who handles your DMs? And how many a day?"]),
    ["Got it. Who handles your DMs?"]
  );
});

test("a question in bubble 1 and another in bubble 2 keep only the first", () => {
  assert.deepEqual(
    limitTurnQuestions(["Who handles your DMs?", "And how many a day?"]),
    ["Who handles your DMs?"]
  );
  assert.deepEqual(
    limitTurnQuestions(["Who handles your DMs?", "Roughly how many land after you log off? Happy to help."]),
    ["Who handles your DMs?", "Happy to help."]
  );
});

test("Spanish inverted questions count and trim to one", () => {
  assert.deepEqual(
    limitTurnQuestions(["Entendido. ¿Quién maneja tus DMs? ¿Y cuántos al día?"]),
    ["Entendido. ¿Quién maneja tus DMs?"]
  );
  assert.deepEqual(
    limitTurnQuestions(["¿Quién maneja tus DMs?", "¿Cuántos al día?"]),
    ["¿Quién maneja tus DMs?"]
  );
});

test("Spanish questions still count when inverted punctuation is stripped", () => {
  assert.deepEqual(
    limitTurnQuestions(["Entendido. Quién maneja tus DMs? Y cuántos al día?"]),
    ["Entendido. Quién maneja tus DMs?"]
  );
});

test("URL query strings are not counted as questions and stay intact", () => {
  const link = "https://cal.example/book?event_id=abc&utm_source=ig&utm_medium=dm";
  const bubble = "Book here: " + link + ". What time works?";
  assert.equal(countQuestions(bubble), 1);
  assert.equal(countQuestions(link), 0);
  assert.deepEqual(limitTurnQuestions([bubble]), [bubble]);
  assert.deepEqual(
    limitTurnQuestions(["See " + link + ". Ready to pick a time?", "What email should I use?"]),
    ["See " + link + ". Ready to pick a time?"]
  );
  assert.equal(limitTurnQuestions(["See " + link + ". Ready to pick a time?"])[0].includes(link), true);
});

test("a statement plus one question is preserved", () => {
  assert.deepEqual(
    limitTurnQuestions(["That makes sense.", "Who handles your DMs?"]),
    ["That makes sense.", "Who handles your DMs?"]
  );
  assert.deepEqual(
    limitTurnQuestions(["That makes sense. Who handles your DMs?"]),
    ["That makes sense. Who handles your DMs?"]
  );
});

test("a booking-link bubble is preserved untouched", () => {
  const link = "https://calendar.app.google/xyz?event_id=42";
  assert.deepEqual(
    limitTurnQuestions(["Who handles your DMs?", link]),
    ["Who handles your DMs?", link]
  );
  assert.deepEqual(
    limitTurnQuestions(["Book a time here:", link]),
    ["Book a time here:", link]
  );
  assert.deepEqual(
    limitTurnQuestions(["Who handles your DMs?", "Here is the calendar " + link + ". Does Tuesday work?"]),
    ["Who handles your DMs?", "Here is the calendar " + link + "."]
  );
});

test("planTurn and the gateway keep at most one question across bubbles", async () => {
  const plan = await planTurn({
    thread: { state: "qualification", lastUserMessageAt: new Date(now).toISOString(), attributes: {} },
    now,
    llm: async () => ({
      bubbles: ["Got it. Who handles your DMs?", "And how many a day?"],
      next_state: "qualification",
      score: "Warm",
      attributes: {}
    })
  });
  assert.deepEqual(plan.bubbles, ["Got it. Who handles your DMs?"]);

  const gateway = await planGatewayReply({
    thread: { state: "qualification", attributes: {} },
    eventKind: "message",
    text: "hola",
    now,
    llm: async () => JSON.stringify({
      bubbles: ["¿Quién maneja tus DMs? ¿Y cuántos al día?"],
      next_state: "qualification",
      attributes: {}
    })
  });
  assert.equal(replyText(gateway), "¿Quién maneja tus DMs?");
  assert.deepEqual(
    limitTurnQuestions(["¿Quién maneja tus DMs?", "https://cal.example/book?event_id=1"]),
    ["¿Quién maneja tus DMs?", "https://cal.example/book?event_id=1"]
  );
  assert.deepEqual(splitReply("who handles your DMs?", 15), ["who handles your DMs?"]);
});

test("live Instagram send paths apply the one-question guardrail for every business", () => {
  const engine = read("supabase/functions/roleflow-acquisition/ig/engine.js");
  const acquisition = read("supabase/functions/roleflow-acquisition/index.ts");
  const webhook = read("supabase/functions/zernio-webhook/index.ts");
  assert.match(engine, /limitTurnQuestions\(clampBubbles\(parsed\.bubbles\)\)/);
  assert.match(acquisition, /limitTurnQuestions\(bubbles\.flatMap/);
  assert.match(webhook, /limitTurnQuestions\(splitReply\(text, splitWords\)\)/);
  assert.doesNotMatch(engine + acquisition + webhook, /eujfwcrm|business_id.*=.*['"][0-9a-f-]{36}/);
  assert.doesNotMatch(read("supabase/functions/roleflow-acquisition/ig/llm.js"), /limitTurnQuestions/);
  assert.match(read("supabase/functions/roleflow-acquisition/ig/llm.js"), /One question in the whole reply/);
});

test("Claude is tried first for setter_claude_mode own and default", async () => {
  const businessKey = "sk-ant-businesskey99";
  const platformKey = "sk-ant-platformkey1";
  const current = { provider: "gemini", model: "gemini-3-flash-preview", apiKey: "gem-platform", source: "platform" };

  const own = setterReplyPlan({ mode: "own", businessKey, env: { ANTHROPIC_API_KEY: platformKey }, current });
  assert.equal(own.chain[0].provider, "anthropic");
  assert.equal(own.chain[0].model, CLAUDE_SONNET_MODEL);
  assert.equal(own.chain[0].source, "own");
  assert.equal(own.chain[0].apiKey, businessKey);

  const preferred = setterReplyPlan({ mode: "default", businessKey, env: { ANTHROPIC_API_KEY: platformKey }, current });
  assert.equal(preferred.chain[0].provider, "anthropic");
  assert.equal(preferred.chain[0].model, "claude-sonnet-5-5");
  assert.equal(preferred.chain[0].source, "platform");
  assert.equal(preferred.chain[0].apiKey, platformKey);

  function settingsQuery(row) {
    const chain = {
      select() { return chain; },
      eq() { return chain; },
      maybeSingle: async () => ({ data: row, error: null })
    };
    return chain;
  }

  const loadedOwn = await loadSetterReply({
    from() { return settingsQuery({ setter_claude_mode: "own", setter_voice: 40 }); },
    rpc: async (_name, args) => {
      if (args.p_provider === "anthropic") return { data: { ok: true, api_key: businessKey }, error: null };
      return { data: { ok: false }, error: null };
    }
  }, "11111111-1111-4111-8111-111111111111", { ANTHROPIC_API_KEY: platformKey, GEMINI_API_KEY: "gem-platform" });
  assert.equal(loadedOwn.chain[0].provider, "anthropic");
  assert.equal(loadedOwn.chain[0].model, CLAUDE_SONNET_MODEL);
  assert.equal(loadedOwn.chain[0].apiKey, businessKey);

  const loadedDefault = await loadSetterReply({
    from() { return settingsQuery({ setter_claude_mode: "default", setter_voice: 40, llm_setter_provider: "gemini" }); },
    rpc: async () => ({ data: { ok: false }, error: null })
  }, "11111111-1111-4111-8111-111111111111", { ANTHROPIC_API_KEY: platformKey, GEMINI_API_KEY: "gem-platform" });
  assert.equal(loadedDefault.chain[0].provider, "anthropic");
  assert.equal(loadedDefault.chain[0].model, CLAUDE_SONNET_MODEL);
  assert.equal(loadedDefault.chain[0].apiKey, platformKey);

  const seen = [];
  await completeJson({
    chain: loadedDefault.chain,
    system: "reply json",
    messages: [{ role: "user", content: "hello" }],
    fetchImpl: async (url, init) => {
      seen.push({ url, key: init.headers["x-api-key"] || "" });
      return { ok: true, json: async () => ({ content: [{ type: "text", text: "{\"bubbles\":[\"ok?\"]}" }] }) };
    }
  });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "https://api.anthropic.com/v1/messages");
  assert.equal(seen[0].key, platformKey);

  const acquisition = read("supabase/functions/roleflow-acquisition/index.ts");
  const webhook = read("supabase/functions/zernio-webhook/index.ts");
  assert.match(acquisition, /loadSetterReply/);
  assert.match(acquisition, /chain: loaded\.chain/);
  assert.match(webhook, /loadSetterReply/);
  assert.match(webhook, /chain: loaded\.chain/);
});
