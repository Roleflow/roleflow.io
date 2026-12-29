// Honest AI GEO Visibility metrics from stored workspace rows.
// Empty scans stay empty. Nothing here invents a score.

import { VISIBILITY_MODELS, visibilitySettingsFrom } from "../geo/geo-defaults.js";
import { isGrowthPlan, isStarterPlan } from "./realtor-client.mjs";

export const VISIBILITY_ENGINE_COUNT = VISIBILITY_MODELS.length;

export function planBadge(billing) {
  if (isGrowthPlan(billing)) return { id: "growth", en: "Growth", es: "Growth" };
  if (isStarterPlan(billing)) return { id: "starter", en: "Starter", es: "Starter" };
  return { id: "", en: "", es: "" };
}

export function hostedPageStatus(page) {
  if (!page) return { id: "missing", published: false };
  return { id: page.published === true ? "published" : "draft", published: page.published === true };
}

export function latestRunResults(results, runId) {
  const rows = Array.isArray(results) ? results : [];
  if (!rows.length) return [];
  if (runId) return rows.filter((row) => row && row.run_id === runId);
  const newest = rows[0] && rows[0].created_at;
  if (!newest) return rows;
  const stamp = String(newest).slice(0, 10);
  return rows.filter((row) => String(row.created_at || "").slice(0, 10) === stamp);
}

export function visibilityScorePercent(results) {
  const ok = (Array.isArray(results) ? results : []).filter((row) => row && row.status === "ok");
  if (!ok.length) return null;
  const hits = ok.filter((row) => row.mentioned === true).length;
  return Math.round((hits / ok.length) * 100);
}

export function enginesMentioningBrand(results, models = VISIBILITY_MODELS) {
  const rows = Array.isArray(results) ? results : [];
  const list = Array.isArray(models) && models.length ? models : VISIBILITY_MODELS;
  if (!rows.length) return { mentioned: null, total: list.length };
  const mentioned = list.filter((model) => rows.some((row) => (
    row && row.model === model.id && row.status === "ok" && row.mentioned === true
  ))).length;
  return { mentioned, total: list.length };
}

export function trackedQueryCount(templates, settings, fallbackPrompts) {
  const saved = (Array.isArray(templates) ? templates : []).filter((row) => row && row.enabled !== false && String(row.prompt || "").trim());
  if (saved.length) return saved.length;
  const defaults = Array.isArray(fallbackPrompts) ? fallbackPrompts.filter((row) => row && String(row.prompt || "").trim()) : [];
  if (defaults.length) return defaults.length;
  if (settings) return visibilitySettingsFrom(settings).promptCount;
  return 0;
}

export function engineCell(row) {
  if (!row) return { id: "unscanned", mentioned: false, rank: null };
  if (row.status === "missing_key" || row.status === "skipped") return { id: "unconfigured", mentioned: false, rank: null };
  if (row.status === "budget_capped") return { id: "capped", mentioned: false, rank: null };
  if (row.status && row.status !== "ok") return { id: "error", mentioned: false, rank: null };
  if (row.mentioned === true) return { id: "mentioned", mentioned: true, rank: row.rank == null ? null : Number(row.rank) };
  return { id: "absent", mentioned: false, rank: null };
}

export function queryEngineRows(prompts, results, models = VISIBILITY_MODELS) {
  const list = Array.isArray(models) && models.length ? models : VISIBILITY_MODELS;
  const queries = [];
  const seen = new Set();
  (Array.isArray(prompts) ? prompts : []).forEach((item) => {
    const prompt = String((item && item.prompt) || item || "").trim();
    if (!prompt || seen.has(prompt)) return;
    seen.add(prompt);
    queries.push(prompt);
  });
  (Array.isArray(results) ? results : []).forEach((row) => {
    const prompt = String(row && row.prompt || "").trim();
    if (!prompt || seen.has(prompt)) return;
    seen.add(prompt);
    queries.push(prompt);
  });
  return queries.map((prompt) => ({
    prompt,
    engines: list.map((model) => {
      const match = (Array.isArray(results) ? results : []).find((row) => row && row.prompt === prompt && row.model === model.id);
      return { model: model.id, label: model.label, ...engineCell(match) };
    })
  }));
}

export function lastScanAt(runs, scores) {
  const runRows = Array.isArray(runs) ? runs : [];
  const finished = runRows
    .map((row) => row && (row.finished_at || row.started_at || row.created_at))
    .filter(Boolean)
    .sort()
    .pop();
  if (finished) return finished;
  const scoreRows = Array.isArray(scores) ? scores : [];
  const scored = scoreRows
    .map((row) => row && (row.created_at || row.week_start))
    .filter(Boolean)
    .sort()
    .pop();
  return scored || "";
}

export function faqCount(faqs) {
  return (Array.isArray(faqs) ? faqs : []).filter((item) => item && String(item.question_en || "").trim() && String(item.answer_en || "").trim()).length;
}

export function instagramConnected(state) {
  const source = state || {};
  const gateway = source.gatewayIg;
  if (gateway && gateway.status === "connected") return true;
  const ig = source.ig;
  return Boolean(ig && ig.status === "connected");
}

export function priorityChecklist(input) {
  const data = input || {};
  const page = data.page || null;
  const faqs = faqCount(data.faqs);
  return [
    {
      id: "publish",
      done: Boolean(page && page.published === true),
      en: "Publish the hosted page",
      es: "Publica la página hospedada"
    },
    {
      id: "faqs",
      done: faqs >= 4,
      en: "Add at least 4 FAQs",
      es: "Agrega al menos 4 preguntas frecuentes"
    },
    {
      id: "instagram",
      done: data.instagramConnected === true,
      en: "Connect the Instagram handle",
      es: "Conecta el usuario de Instagram"
    },
    {
      id: "scan",
      done: data.hasScan === true,
      en: "Run a weekly visibility check",
      es: "Corre una revisión semanal de visibilidad"
    }
  ];
}
