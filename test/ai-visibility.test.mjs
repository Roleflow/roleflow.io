import assert from "node:assert/strict";
import fs from "node:fs";
import { visibilitySettingsFrom } from "../geo/geo-defaults.js";
import {
  budgetDecision,
  defaultCountyPrompts,
  extractRankedNames,
  month3Status,
  scoreModelAnswer,
  weeklyPass
} from "../geo/geo-visibility.js";
import { runModelPrompt } from "../geo/geo-visibility-providers.js";

const answer = `Here are local options:
1. Luis Ortega - Austin Realtor
2. Other Agent
3. Third Agent
4. Fourth Agent
5. Fifth Agent
6. Sixth Agent`;

assert.deepEqual(extractRankedNames(answer).slice(0, 2), ["Luis Ortega", "Other Agent"]);
const scored = scoreModelAnswer(answer, "Luis Ortega", 5);
assert.equal(scored.in_top_n, true);
assert.equal(scored.rank, 1);

const buried = scoreModelAnswer("1. Other Agent\n2. Third Agent\n3. Fourth Agent\n4. Fifth Agent\n5. Sixth Agent\n6. Luis Ortega", "Luis Ortega", 5);
assert.equal(buried.in_top_n, false);
assert.equal(buried.mentioned, true);

const pass = weeklyPass([
  { model: "openai", status: "ok", in_top_n: true },
  { model: "gemini", status: "ok", in_top_n: true },
  { model: "anthropic", status: "ok", in_top_n: false }
]);
assert.equal(pass.passed, true);
assert.equal(pass.models_with_top_hit, 2);

const fail = weeklyPass([
  { model: "openai", status: "ok", in_top_n: true },
  { model: "gemini", status: "missing_key", in_top_n: false },
  { model: "anthropic", status: "ok", in_top_n: false }
]);
assert.equal(fail.passed, false);

const settings = visibilitySettingsFrom({ prompt_count: 99, min_models_for_pass: 2 });
assert.equal(settings.promptCount, 20);
assert.equal(budgetDecision(settings, 80, 0).ok, false);
assert.equal(budgetDecision({ weekly_call_budget: 48, monthly_usd_cap: 25 }, 24, 0).ok, true);

const prompts = defaultCountyPrompts({ city: "Austin", county: "Travis", role: "realtor" }, 8);
assert.equal(prompts.length, 8);
assert.ok(prompts.some((row) => row.lang === "es"));

const month3 = month3Status("2026-09-01T00:00:00Z", [{ passed: true }, { passed: true }], {}, "2026-12-20T00:00:00Z");
assert.equal(month3.month3_ready, true);

const missing = await runModelPrompt("openai", "best realtor", "Luis Ortega", 5, {});
assert.equal(missing.status, "missing_key");

const fakeFetch = async () => ({
  ok: true,
  json: async () => ({ output_text: answer })
});
const live = await runModelPrompt("openai", "best realtor in Austin", "Luis Ortega", 5, { OPENAI_API_KEY: "sk-test" }, fakeFetch);
assert.equal(live.status, "ok");
assert.equal(live.in_top_n, true);

const prompt = "best realtor in Austin";
let openaiCalls = 0;
const openaiMissing = await runModelPrompt("openai", prompt, "Luis Ortega", 5, {
  GEMINI_API_KEY: "gemini-test",
  ANTHROPIC_API_KEY: "anthropic-test"
}, async () => {
  openaiCalls += 1;
  throw new Error("OpenAI should not be called without OPENAI_API_KEY");
});
assert.equal(openaiMissing.status, "missing_key");
assert.equal(openaiMissing.model, "openai");
assert.equal(openaiCalls, 0);

const gemini = await runModelPrompt("gemini", prompt, "Luis Ortega", 5, { GEMINI_API_KEY: "gemini-test" }, async () => ({
  ok: true,
  json: async () => ({ candidates: [{ content: { parts: [{ text: answer }] } }] })
}));
const claude = await runModelPrompt("anthropic", prompt, "Luis Ortega", 5, { ANTHROPIC_API_KEY: "anthropic-test" }, async () => ({
  ok: true,
  json: async () => ({ content: [{ type: "text", text: answer }] })
}));
const twoModel = weeklyPass([openaiMissing, gemini, claude]);
assert.equal(gemini.status, "ok");
assert.equal(claude.status, "ok");
assert.equal(twoModel.passed, true);
assert.equal(twoModel.models_available, 2);
assert.equal(twoModel.models_with_top_hit, 2);
assert.equal(twoModel.by_model.openai.skipped, 1);
assert.equal(twoModel.by_model.openai.prompts, 0);
assert.equal(twoModel.by_model.gemini.top_hits, 1);
assert.equal(twoModel.by_model.anthropic.top_hits, 1);

const migration = fs.readFileSync(new URL("../supabase/migrations/20261228200000_phase4_geo_visibility.sql", import.meta.url), "utf8");
assert.match(migration, /ai_visibility_runs/);
assert.match(migration, /ai_visibility_results/);
assert.match(migration, /ai_visibility_weekly_scores/);
assert.match(migration, /ai_visibility_prompt_templates/);
assert.match(fs.readFileSync(new URL("../acquire/ai-visibility-panel.js", import.meta.url), "utf8"), /AI GEO Visibility/);
assert.match(fs.readFileSync(new URL("../acquire/ai-visibility-panel.js", import.meta.url), "utf8"), /Run Visibility Check/);
assert.match(fs.readFileSync(new URL("../acquire/app.js", import.meta.url), "utf8"), /renderAiVisibilityPanel/);

console.log("ai visibility tests passed");
