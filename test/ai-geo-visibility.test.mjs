import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NAV_GROUPS, canonicalTab } from "../acquire/client-nav.mjs";
import { REALTOR_NAV_GROUPS, canonicalTab as canonicalModuleTab } from "../acquire/product-module.mjs";
import {
  enginesMentioningBrand,
  hostedPageStatus,
  priorityChecklist,
  queryEngineRows,
  trackedQueryCount,
  visibilityScorePercent
} from "../acquire/ai-geo-visibility-model.mjs";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const workforce = NAV_GROUPS.find((group) => group.id === "workforce");
assert.deepEqual(workforce.items.map((item) => item.tab), ["setter", "reels", "visibility"]);
assert.deepEqual(workforce.items.map((item) => item.label.en), ["Agentic Setter", "Content Generator", "AI GEO Visibility"]);
assert.equal(workforce.items.some((item) => /GEO Page/i.test(item.label.en)), false);
assert.deepEqual(REALTOR_NAV_GROUPS[0].items.map((item) => item.label.en), ["DM SDR Agent", "Content Generator", "AI GEO Visibility"]);
assert.equal(canonicalTab("geo"), "visibility");
assert.equal(canonicalTab("geo-page"), "visibility");
assert.equal(canonicalModuleTab("geo", "realtor_lo"), "visibility");
assert.equal(canonicalModuleTab("geo-page", "realtor_lo"), "visibility");

assert.equal(visibilityScorePercent([]), null);
assert.equal(visibilityScorePercent([{ status: "missing_key", mentioned: true }]), null);
assert.equal(visibilityScorePercent([
  { status: "ok", mentioned: true },
  { status: "ok", mentioned: false },
  { status: "ok", mentioned: true },
  { status: "error", mentioned: true }
]), 67);
assert.deepEqual(enginesMentioningBrand([]), { mentioned: null, total: 3 });
assert.deepEqual(enginesMentioningBrand([
  { model: "openai", status: "ok", mentioned: true },
  { model: "gemini", status: "ok", mentioned: false },
  { model: "anthropic", status: "ok", mentioned: true }
]), { mentioned: 2, total: 3 });
assert.equal(trackedQueryCount([], null, []), 0);
assert.equal(trackedQueryCount([{ prompt: "Who helps bilingual clients in Austin?", enabled: true }], null, []), 1);
assert.equal(hostedPageStatus(null).id, "missing");
assert.equal(hostedPageStatus({ published: false }).id, "draft");
assert.equal(hostedPageStatus({ published: true }).id, "published");

const rows = queryEngineRows(
  [{ prompt: "Who is a trusted bilingual coach in Austin?" }],
  [
    { prompt: "Who is a trusted bilingual coach in Austin?", model: "anthropic", status: "ok", mentioned: true, rank: 2 },
    { prompt: "Who is a trusted bilingual coach in Austin?", model: "gemini", status: "ok", mentioned: false },
    { prompt: "Who is a trusted bilingual coach in Austin?", model: "openai", status: "missing_key", mentioned: false }
  ]
);
assert.equal(rows.length, 1);
assert.equal(rows[0].engines.find((engine) => engine.model === "anthropic").id, "mentioned");
assert.equal(rows[0].engines.find((engine) => engine.model === "gemini").id, "absent");
assert.equal(rows[0].engines.find((engine) => engine.model === "openai").id, "unconfigured");

const checklist = priorityChecklist({
  page: { published: false },
  faqs: [{ question_en: "Q1", answer_en: "A1" }],
  instagramConnected: false,
  hasScan: false
});
assert.deepEqual(checklist.map((item) => item.done), [false, false, false, false]);
assert.equal(priorityChecklist({
  page: { published: true },
  faqs: [
    { question_en: "Q1", answer_en: "A1" },
    { question_en: "Q2", answer_en: "A2" },
    { question_en: "Q3", answer_en: "A3" },
    { question_en: "Q4", answer_en: "A4" }
  ],
  instagramConnected: true,
  hasScan: true
}).every((item) => item.done), true);

const panel = read("acquire/ai-visibility-panel.js");
const hosted = read("acquire/geo-page-panel.js");
assert.match(panel, /AI GEO Visibility/);
assert.match(panel, /Run Visibility Check/);
assert.match(panel, /Overall Visibility Score/);
assert.match(panel, /AI Engines Mentioning Brand/);
assert.match(panel, /Tracked Queries \/ Prompts/);
assert.match(panel, /Hosted Page Status/);
assert.match(panel, /Query-by-engine breakdown/);
assert.match(panel, /Priority improvements/);
assert.match(panel, /Public AI Profile \/ Hosted Page/);
assert.match(panel, /GEO Autopilot/);
assert.match(panel, /renderGeoPagePanel/);
assert.match(panel, /renderGeoAutopilotPanel/);
assert.match(panel, /No visibility check has run yet/);
assert.match(panel, /"--"/);
assert.match(hosted, /geo-page-edit/);
assert.match(hosted, /Published on the live URL/);
assert.match(hosted, /English bio/);
assert.match(hosted, /Bilingual Q&As|faq_q_en_/);
assert.match(hosted, /previewEmpty/);
assert.match(hosted, /Copy hosted page URL/);
assert.match(read("acquire/app.js"), /renderAiVisibilityPanel/);
assert.doesNotMatch(read("acquire/client-nav.mjs"), /label: \{ en: "GEO Page"/);
assert.doesNotMatch(read("acquire/product-module.mjs"), /Bilingual Authority Page/);

function visibleCopy(text) {
  return String(text || "")
    .replace(/realtor[A-Za-z0-9_-]*/gi, "")
    .replace(/Realtor[A-Za-z0-9]*/g, "")
    .replace(/\bnmls(_id|_number)?\b/gi, "")
    .replace(/\bbrokerage\b/gi, "")
    .replace(/["']loan_officer["']/g, "");
}

const visible = visibleCopy([
  panel,
  hosted,
  read("acquire/client-nav.mjs"),
  read("acquire/product-module.mjs"),
  read("acquire/ai-geo-visibility-model.mjs"),
  read("acquire/geo-autopilot-panel.js")
].join("\n"));
assert.doesNotMatch(visible, /realtor|loan officer|mortgage|brokerage|NMLS|real estate/i);
assert.doesNotMatch(visible, /Valiant|BabyLoveGrowth|Zernio|Grok Bot/);
assert.doesNotMatch(panel, /—/);

console.log("ai geo visibility tests passed");
