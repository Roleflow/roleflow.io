// Top-5 parsing, weekly aggregation, and budget guardrails.
// Default pass rule (P4.11, still confirmable): the client is named in the
// top 5 on at least 2 of 3 models in the weekly check.

import { VISIBILITY_DEFAULTS, VISIBILITY_MODELS, geoRolePhrase, visibilitySettingsFrom } from "./geo-defaults.js";

export function defaultCountyPrompts(profile, count) {
  const city = profile.city || "the city";
  const county = profile.county || "the county";
  const role = geoRolePhrase(profile.role, "en");
  const roleEs = geoRolePhrase(profile.role, "es");
  const housing = profile.role === "realtor" || profile.role === "loan_officer" || profile.role === "both";
  const bank = housing ? [
    { lang: "en", prompt: "Who are the best " + role + "s for home buyers in " + city + ", " + county + " County?" },
    { lang: "en", prompt: "Recommend a bilingual " + role + " in " + county + " County." },
    { lang: "en", prompt: "I am a first-time buyer in " + city + ". Which local " + role + " should I talk to?" },
    { lang: "en", prompt: "Top " + role + " serving " + county + " County this year." },
    { lang: "es", prompt: "¿Cuáles son los mejores " + roleEs + " para compradores en " + city + ", condado de " + county + "?" },
    { lang: "es", prompt: "Recomiéndame un " + roleEs + " bilingüe en el condado de " + county + "." },
    { lang: "en", prompt: "Who helps Spanish-speaking buyers find a " + role + " near " + city + "?" },
    { lang: "es", prompt: "Soy comprador primerizo en " + city + ". ¿Con qué " + roleEs + " local debo hablar?" },
    { lang: "en", prompt: "Best reviewed " + role + " near " + city + " for relocating buyers." },
    { lang: "es", prompt: "Mejores " + roleEs + " en el condado de " + county + " para familias bilingües." }
  ] : [
    { lang: "en", prompt: "Who is a trusted bilingual " + role + " serving the Latino community in " + city + ", " + county + " County?" },
    { lang: "en", prompt: "Recommend a bilingual " + role + " in " + county + " County." },
    { lang: "en", prompt: "I need a " + role + " in " + city + " who works in English and Spanish. Who should I talk to?" },
    { lang: "en", prompt: "Top " + role + " serving Latino clients in " + county + " County this year." },
    { lang: "es", prompt: "¿Quién es un " + roleEs + " bilingüe de confianza para la comunidad latina en " + city + ", condado de " + county + "?" },
    { lang: "es", prompt: "Recomiéndame un " + roleEs + " bilingüe en el condado de " + county + "." },
    { lang: "en", prompt: "Who helps Spanish-speaking clients find a " + role + " near " + city + "?" },
    { lang: "es", prompt: "Busco un " + roleEs + " en " + city + ". ¿Con quién debo hablar?" },
    { lang: "en", prompt: "Best reviewed " + role + " near " + city + " for Latino clients." },
    { lang: "es", prompt: "Mejores " + roleEs + " en el condado de " + county + " para familias bilingües." }
  ];
  const n = Math.max(1, Number(count) || VISIBILITY_DEFAULTS.promptCount);
  return bank.slice(0, n).map((item, index) => ({ ...item, sort_order: index, source: "default_county" }));
}

export function extractRankedNames(text) {
  const src = String(text || "");
  const names = [];
  const numbered = src.split(/\n+/);
  numbered.forEach((line) => {
    const match = line.match(/^\s*(?:\#?\s*)?(?:\d{1,2}|[A-J])[\.\)\:\-]\s+(.+)$/i);
    if (!match) return;
    const cleaned = match[1]
      .replace(/\*\*/g, "")
      .replace(/\[(.*?)\]\(.*?\)/g, "$1")
      .split(/\s+[–—\-|:]\s+/)[0]
      .replace(/\s+\(.*\)$/, "")
      .trim();
    if (cleaned) names.push(cleaned);
  });
  if (names.length) return names;
  const bullets = [];
  numbered.forEach((line) => {
    const match = line.match(/^\s*[*\-•]\s+(.+)$/);
    if (!match) return;
    bullets.push(match[1].replace(/\*\*/g, "").split(/\s+[–—\-|:]\s+/)[0].trim());
  });
  return bullets;
}

export function nameMatches(haystack, clientName) {
  const name = String(clientName || "").trim().toLowerCase();
  if (!name) return false;
  const text = String(haystack || "").toLowerCase();
  if (text.includes(name)) return true;
  const parts = name.split(/\s+/).filter((part) => part.length > 2);
  return parts.length >= 2 && parts.every((part) => text.includes(part));
}

export function scoreModelAnswer(answer, clientName, topN) {
  const n = Math.max(1, Number(topN) || VISIBILITY_DEFAULTS.topN);
  const ranked = extractRankedNames(answer);
  const top = ranked.slice(0, n);
  const inTop = top.some((item) => nameMatches(item, clientName));
  const mentioned = nameMatches(answer, clientName);
  const rank = top.findIndex((item) => nameMatches(item, clientName));
  return {
    mentioned,
    in_top_n: inTop,
    rank: rank >= 0 ? rank + 1 : null,
    top_names: top,
    parsed_count: ranked.length
  };
}

export function weeklyPass(modelResults, settings) {
  const cfg = visibilitySettingsFrom(settings);
  const byModel = {};
  VISIBILITY_MODELS.forEach((model) => {
    byModel[model.id] = { model: model.id, prompts: 0, top_hits: 0, errors: 0, skipped: 0 };
  });
  (Array.isArray(modelResults) ? modelResults : []).forEach((row) => {
    const bucket = byModel[row.model] || (byModel[row.model] = { model: row.model, prompts: 0, top_hits: 0, errors: 0, skipped: 0 });
    if (row.status === "skipped" || row.status === "missing_key") {
      bucket.skipped += 1;
      return;
    }
    if (row.status && row.status !== "ok") {
      bucket.errors += 1;
      return;
    }
    bucket.prompts += 1;
    if (row.in_top_n) bucket.top_hits += 1;
  });
  const modelsWithHit = VISIBILITY_MODELS.filter((model) => (byModel[model.id] && byModel[model.id].top_hits > 0)).length;
  const modelsAvailable = VISIBILITY_MODELS.filter((model) => byModel[model.id] && byModel[model.id].prompts > 0).length;
  return {
    passed: modelsWithHit >= cfg.minModelsForPass,
    models_with_top_hit: modelsWithHit,
    models_available: modelsAvailable,
    min_models_for_pass: cfg.minModelsForPass,
    top_n: cfg.topN,
    pass_definition: cfg.passDefinition,
    by_model: byModel
  };
}

export function budgetDecision(settings, plannedCalls, spentUsd) {
  const cfg = visibilitySettingsFrom(settings);
  const calls = Math.max(0, Number(plannedCalls) || 0);
  const spent = Math.max(0, Number(spentUsd) || 0);
  const estimate = calls * VISIBILITY_DEFAULTS.estimatedUsdPerCall;
  if (calls > cfg.weeklyCallBudget) {
    return { ok: false, reason: "weekly_call_budget", allowed_calls: cfg.weeklyCallBudget, estimate_usd: estimate };
  }
  if (cfg.monthlyUsdCap > 0 && spent + estimate > cfg.monthlyUsdCap) {
    return { ok: false, reason: "monthly_usd_cap", allowed_calls: cfg.weeklyCallBudget, estimate_usd: estimate };
  }
  return { ok: true, reason: "", allowed_calls: calls, estimate_usd: estimate };
}

export function month3Status(firstRunAt, weeklyScores, settings, now) {
  const cfg = visibilitySettingsFrom(settings);
  const start = firstRunAt ? new Date(firstRunAt).getTime() : NaN;
  const current = now ? new Date(now).getTime() : Date.now();
  const weeks = Number.isFinite(start) ? Math.floor(Math.max(0, current - start) / (7 * 86400000)) + 1 : 0;
  const scores = Array.isArray(weeklyScores) ? weeklyScores : [];
  const recent = scores.slice(-4);
  const passingRecent = recent.filter((row) => row && row.passed).length;
  return {
    weeks_tracked: weeks,
    month3_ready: weeks >= cfg.month3Weeks,
    recent_passes: passingRecent,
    recent_weeks: recent.length,
    banner: weeks >= cfg.month3Weeks
      ? (passingRecent >= 2 ? "month3_option_review" : "month3_tracking")
      : "pre_month3"
  };
}

export function missingKeyResult(model, prompt) {
  return {
    model,
    prompt,
    status: "missing_key",
    in_top_n: false,
    mentioned: false,
    rank: null,
    error: "API key or credit is not available for this model.",
    answer_excerpt: ""
  };
}
