// Web-search / grounding calls for the weekly visibility check.
// Keys stay in the caller environment. Errors never include the key.

import { missingKeyResult, scoreModelAnswer } from "./geo-visibility.js";

const SEARCH_INSTRUCTION = "Answer with a numbered list of up to 5 local professionals. Use current public web results when you can. Do not invent licenses or reviews.";

export function providerKeys(env) {
  const src = env || {};
  return {
    openai: String(src.OPENAI_API_KEY || "").trim(),
    gemini: String(src.GEMINI_API_KEY || src.GOOGLE_API_KEY || "").trim(),
    anthropic: String(src.ANTHROPIC_API_KEY || "").trim()
  };
}

export async function runModelPrompt(model, prompt, clientName, topN, env, fetchImpl) {
  const keys = providerKeys(env);
  const fetchFn = fetchImpl || fetch;
  if (!keys[model]) return missingKeyResult(model, prompt);
  try {
    const answer = model === "openai"
      ? await askOpenAi(prompt, keys.openai, env, fetchFn)
      : model === "gemini"
        ? await askGemini(prompt, keys.gemini, env, fetchFn)
        : await askAnthropic(prompt, keys.anthropic, env, fetchFn);
    const scored = scoreModelAnswer(answer.text, clientName, topN);
    return {
      model,
      prompt,
      status: "ok",
      mentioned: scored.mentioned,
      in_top_n: scored.in_top_n,
      rank: scored.rank,
      top_names: scored.top_names,
      answer_excerpt: String(answer.text || "").slice(0, 1200),
      grounding: answer.grounding,
      error: ""
    };
  } catch (error) {
    const message = String(error && error.message ? error.message : error);
    const missing = /401|403|credit|quota|billing|insufficient/i.test(message);
    return {
      model,
      prompt,
      status: missing ? "missing_key" : "error",
      mentioned: false,
      in_top_n: false,
      rank: null,
      top_names: [],
      answer_excerpt: "",
      grounding: "",
      error: missing ? "API key or credit is not available for this model." : "The model did not return a usable answer."
    };
  }
}

async function askOpenAi(prompt, key, env, fetchFn) {
  const model = (env && env.OPENAI_VISIBILITY_MODEL) || "gpt-4.1";
  const response = await fetchFn("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      tools: [{ type: "web_search_preview" }],
      input: SEARCH_INSTRUCTION + "\n\n" + prompt
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String(response.status) + " " + redact(payload));
  const text = openaiText(payload);
  return { text, grounding: "web_search" };
}

function openaiText(payload) {
  if (payload && typeof payload.output_text === "string" && payload.output_text) return payload.output_text;
  const chunks = [];
  (payload && payload.output ? payload.output : []).forEach((item) => {
    (item.content || []).forEach((part) => {
      if (part && (part.text || part.output_text)) chunks.push(part.text || part.output_text);
    });
  });
  if (chunks.length) return chunks.join("\n");
  const choice = payload && payload.choices && payload.choices[0] && payload.choices[0].message;
  return choice && choice.content ? String(choice.content) : "";
}

async function askGemini(prompt, key, env, fetchFn) {
  const model = (env && env.GEMINI_VISIBILITY_MODEL) || "gemini-2.5-flash";
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(key);
  const response = await fetchFn(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: SEARCH_INSTRUCTION + "\n\n" + prompt }] }],
      tools: [{ google_search: {} }]
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String(response.status) + " " + redact(payload));
  const parts = payload && payload.candidates && payload.candidates[0] && payload.candidates[0].content
    ? payload.candidates[0].content.parts || []
    : [];
  const text = parts.map((part) => part.text || "").join("\n");
  return { text, grounding: "google_search" };
}

async function askAnthropic(prompt, key, env, fetchFn) {
  const model = (env && env.ANTHROPIC_VISIBILITY_MODEL) || "claude-sonnet-4-5";
  const response = await fetchFn("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      max_tokens: 1200,
      tools: [{ type: "web_search_20250305", name: "web_search" }],
      messages: [{ role: "user", content: SEARCH_INSTRUCTION + "\n\n" + prompt }]
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String(response.status) + " " + redact(payload));
  const text = (payload.content || []).filter((part) => part && part.type === "text").map((part) => part.text).join("\n");
  return { text, grounding: "web_search" };
}

function redact(payload) {
  return JSON.stringify(payload || {}).replace(/sk-[a-zA-Z0-9_-]+/g, "[redacted]").slice(0, 240);
}
