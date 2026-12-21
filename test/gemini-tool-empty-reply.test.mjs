import assert from "node:assert/strict";
import { completeJson } from "../supabase/functions/roleflow-acquisition/ig/llm.js";
import { bookingTool } from "../supabase/functions/_shared/llm-provider.js";

// Reproduces the live outage where an invalid Anthropic key falls back to
// gemini-3-flash-preview, which returns a bare book_call functionCall with no
// text. completeJson must retry once in JSON-only mode without tools on the
// winning provider (without re-hitting the rejected Anthropic key).
const calls = [];
const fetchImpl = async (url, init) => {
  const body = JSON.parse(init.body);
  calls.push({ url, hasTools: Boolean(body.tools && body.tools.length), mime: body.generationConfig?.responseMimeType || "" });
  if (url.includes("anthropic.com")) {
    return {
      ok: false,
      status: 401,
      json: async () => ({ error: { type: "authentication_error", message: "invalid x-api-key" } })
    };
  }
  if (body.tools && body.tools.length) {
    return {
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{ functionCall: { name: "book_call", args: { action: "offer" } } }]
          }
        }]
      })
    };
  }
  return {
    ok: true,
    json: async () => ({
      candidates: [{
        content: {
          parts: [{ text: JSON.stringify({ bubbles: ["hola, un placer.", "en que zona trabajas?"], score: "Warm", next_state: "qualification", no_response: false }) }]
        }
      }]
    })
  };
};

const errors = [];
const out = await completeJson({
  chain: [
    { provider: "anthropic", model: "claude-sonnet-5-5", apiKey: "sk-ant-bad", source: "own" },
    { provider: "gemini", model: "gemini-3-flash-preview", apiKey: "gem-key", source: "current" }
  ],
  tools: [bookingTool()],
  system: "setter prompt",
  messages: [{ role: "user", content: JSON.stringify({ inbound: "Scale" }) }],
  fetchImpl,
  onError: (info) => errors.push(info)
});

const parsed = JSON.parse(out);
assert.deepEqual(parsed.bubbles, ["hola, un placer.", "en que zona trabajas?"]);
assert.equal(parsed.score, "Warm");
// 1 rejected Anthropic call + 1 Gemini tool-only call + 1 Gemini JSON-only retry
assert.equal(calls.length, 3);
assert.equal(errors.length, 1, "should not re-hit the rejected Anthropic key on retry");
assert.equal(calls[1].hasTools, true);
assert.equal(calls[2].hasTools, false);
assert.equal(calls[2].mime, "application/json");

// When a provider returns BOTH bubbles and a book_call tool call, no retry occurs.
let singleCalls = 0;
const combined = await completeJson({
  runtime: { provider: "openai", model: "gpt-4.1-mini", apiKey: "sk-ok" },
  tools: [bookingTool()],
  system: "book",
  messages: [{ role: "user", content: "Thursday" }],
  fetchImpl: async () => {
    singleCalls += 1;
    return {
      ok: true,
      json: async () => ({
        choices: [{
          message: {
            content: JSON.stringify({ bubbles: ["Thursday works."], next_state: "booking" }),
            tool_calls: [{ id: "1", function: { name: "book_call", arguments: JSON.stringify({ action: "book", slot_start: "2026-12-22T15:00:00Z" }) } }]
          }
        }]
      })
    };
  }
});
assert.equal(singleCalls, 1);
const combinedParsed = JSON.parse(combined);
assert.equal(combinedParsed.booking_action, "book");
assert.deepEqual(combinedParsed.bubbles, ["Thursday works."]);

console.log("gemini tool-only empty reply recovery: ok");
