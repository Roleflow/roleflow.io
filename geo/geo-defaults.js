// Phase 4 defaults. Diego is still confirming prompt count (P4.13) and the
// Top-5 pass rule (P4.11). Change these values or the per-workspace settings
// row; the runner and scorecard read the same object.

export const GEO_ORIGIN = "https://www.roleflow.io";

export const GEO_ROLES = [
  "realtor",
  "loan_officer",
  "both",
  "coaching",
  "agency",
  "consulting",
  "local_service",
  "info_product",
  "business"
];

export function geoRoleLabel(role, language) {
  const es = language === "es";
  if (role === "loan_officer") return es ? "Oficial de préstamos" : "Loan Officer";
  if (role === "both") return es ? "Bienes raíces e hipoteca" : "Real Estate and Mortgage";
  if (role === "realtor") return es ? "Bienes raíces" : "Real Estate";
  if (role === "coaching") return es ? "Coach" : "Coach";
  if (role === "agency") return es ? "Agencia" : "Agency";
  if (role === "consulting") return es ? "Consultor" : "Consultant";
  if (role === "local_service") return es ? "Servicio local" : "Local Service";
  if (role === "info_product") return es ? "Producto educativo" : "Education";
  return es ? "Negocio de alto ticket" : "High-Ticket Business";
}

export function geoRolePhrase(role, language) {
  const es = language === "es";
  if (role === "loan_officer") return es ? "oficial de préstamos" : "loan officer";
  if (role === "both") return es ? "profesional de bienes raíces e hipoteca" : "real estate and mortgage professional";
  if (role === "realtor") return es ? "agente de bienes raíces" : "real estate agent";
  if (role === "coaching") return es ? "coach" : "coach";
  if (role === "agency") return es ? "agencia" : "agency";
  if (role === "consulting") return es ? "consultor" : "consultant";
  if (role === "local_service") return es ? "servicio local de alto ticket" : "local high-ticket service";
  if (role === "info_product") return es ? "producto educativo" : "education business";
  return es ? "negocio de alto ticket" : "high-ticket business";
}

export const LEAD_SOURCES = ["website", "instagram", "manual", "referral", "other"];

export const VISIBILITY_MODELS = [
  { id: "openai", label: "ChatGPT", vendor: "OpenAI" },
  { id: "gemini", label: "Gemini", vendor: "Google" },
  { id: "anthropic", label: "Claude", vendor: "Anthropic" }
];

export const VISIBILITY_DEFAULTS = {
  promptCount: 8,
  promptCountMin: 4,
  promptCountMax: 20,
  topN: 5,
  minModelsForPass: 2,
  modelCount: 3,
  weeklyCallBudget: 48,
  monthlyUsdCap: 25,
  estimatedUsdPerCall: 0.04,
  passDefinition: "client_named_in_top_5_on_at_least_2_of_3_models",
  month3Weeks: 12
};

export const COUNTY_WORKBOOK_COLUMNS = {
  county: ["county", "county_name", "condado"],
  state: ["state", "st", "estado"],
  city: ["city", "city_name", "ciudad", "municipality"],
  role: ["role", "profession", "tipo"],
  median_price: ["median_price", "median_home_price", "precio_mediano"],
  first_time_share: ["first_time_share", "first_time_buyer_share", "compradores_primerizos"],
  bilingual_share: ["bilingual_share", "spanish_speaking_share", "hogares_bilingues"],
  typical_down_payment: ["typical_down_payment", "down_payment", "enganche"],
  notes_en: ["notes_en", "notes", "buyer_notes"],
  notes_es: ["notes_es", "notas_es", "notas"],
  intent_cluster: ["intent_cluster", "cluster", "intent"],
  question_en: ["question_en", "buyer_question_en", "pregunta_en"],
  question_es: ["question_es", "buyer_question_es", "pregunta_es"]
};

export function clampPromptCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return VISIBILITY_DEFAULTS.promptCount;
  return Math.min(VISIBILITY_DEFAULTS.promptCountMax, Math.max(VISIBILITY_DEFAULTS.promptCountMin, Math.round(n)));
}

export function visibilitySettingsFrom(row) {
  const src = row && typeof row === "object" ? row : {};
  return {
    promptCount: clampPromptCount(src.prompt_count ?? src.promptCount ?? VISIBILITY_DEFAULTS.promptCount),
    topN: Math.max(1, Math.round(Number(src.top_n ?? src.topN ?? VISIBILITY_DEFAULTS.topN) || VISIBILITY_DEFAULTS.topN)),
    minModelsForPass: Math.max(1, Math.round(Number(src.min_models_for_pass ?? src.minModelsForPass ?? VISIBILITY_DEFAULTS.minModelsForPass) || VISIBILITY_DEFAULTS.minModelsForPass)),
    weeklyCallBudget: Math.max(1, Math.round(Number(src.weekly_call_budget ?? src.weeklyCallBudget ?? VISIBILITY_DEFAULTS.weeklyCallBudget) || VISIBILITY_DEFAULTS.weeklyCallBudget)),
    monthlyUsdCap: Math.max(0, Number(src.monthly_usd_cap ?? src.monthlyUsdCap ?? VISIBILITY_DEFAULTS.monthlyUsdCap) || VISIBILITY_DEFAULTS.monthlyUsdCap),
    passDefinition: String(src.pass_definition ?? src.passDefinition ?? VISIBILITY_DEFAULTS.passDefinition),
    month3Weeks: Math.max(1, Math.round(Number(src.month3_weeks ?? src.month3Weeks ?? VISIBILITY_DEFAULTS.month3Weeks) || VISIBILITY_DEFAULTS.month3Weeks))
  };
}
