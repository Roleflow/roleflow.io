// Map high-ticket onboarding types onto hosted GEO roles and buyer-facing phrases.
// Public hosted pages still use geoRolePhrase. Visibility checks and Autopilot
// content use the client's actual business type.

export const HIGH_TICKET_TYPES = [
  "realtor",
  "loan_officer",
  "hvac",
  "roofing",
  "solar",
  "remodeling",
  "plumbing_electrical",
  "med_spa",
  "dental",
  "legal",
  "insurance",
  "coaching_consulting",
  "agency",
  "other",
  "coaching",
  "consulting",
  "local_service",
  "info_product",
  "business",
  "both"
];

const GEO_ROLE_FROM_TYPE = {
  realtor: "realtor",
  loan_officer: "loan_officer",
  both: "both",
  hvac: "local_service",
  roofing: "local_service",
  solar: "local_service",
  remodeling: "local_service",
  plumbing_electrical: "local_service",
  med_spa: "local_service",
  dental: "local_service",
  legal: "local_service",
  insurance: "local_service",
  coaching_consulting: "coaching",
  coaching: "coaching",
  consulting: "consulting",
  agency: "agency",
  local_service: "local_service",
  info_product: "info_product",
  other: "business",
  business: "business"
};

const PHRASES = {
  realtor: { en: "Realtor", es: "Realtor" },
  loan_officer: { en: "loan officer", es: "oficial de préstamos" },
  both: { en: "Realtor and loan officer", es: "Realtor y oficial de préstamos" },
  hvac: { en: "HVAC contractor", es: "contratista de HVAC" },
  roofing: { en: "roofing contractor", es: "contratista de techos" },
  solar: { en: "solar installer", es: "instalador solar" },
  remodeling: { en: "home remodeling contractor", es: "contratista de remodelación" },
  plumbing_electrical: { en: "plumbing and electrical contractor", es: "contratista de plomería y electricidad" },
  med_spa: { en: "med spa", es: "med spa" },
  dental: { en: "dentist", es: "dentista" },
  legal: { en: "attorney", es: "abogado" },
  insurance: { en: "insurance agent", es: "agente de seguros" },
  coaching_consulting: { en: "coach", es: "coach" },
  coaching: { en: "coach", es: "coach" },
  consulting: { en: "consultant", es: "consultor" },
  agency: { en: "agency", es: "agencia" },
  local_service: { en: "local high-ticket service", es: "servicio local de alto ticket" },
  info_product: { en: "education business", es: "producto educativo" },
  other: { en: "high-ticket business", es: "negocio de alto ticket" },
  business: { en: "high-ticket business", es: "negocio de alto ticket" }
};

export function normalizeBusinessType(value, fallback) {
  const raw = String(value || "").trim().toLowerCase().replace(/[\s/-]+/g, "_");
  if (HIGH_TICKET_TYPES.includes(raw)) return raw;
  if (raw === "loanofficer" || raw === "mortgage" || raw === "lender") return "loan_officer";
  if (raw === "real_estate" || raw === "agent") return "realtor";
  if (raw === "hvac_contractor") return "hvac";
  return fallback || "business";
}

export function geoRoleFromBusinessType(value) {
  const type = normalizeBusinessType(value, "business");
  return GEO_ROLE_FROM_TYPE[type] || "business";
}

export function visibilityRolePhrase(profile, language) {
  const src = profile && typeof profile === "object" ? profile : { role: profile };
  const type = normalizeBusinessType(src.business_type || src.role, "business");
  const phrase = PHRASES[type] || PHRASES.business;
  if (type === "other" && src.business_type_other) {
    return String(src.business_type_other).trim();
  }
  return language === "es" ? phrase.es : phrase.en;
}

export function credentialLabel(profile) {
  const src = profile && typeof profile === "object" ? profile : {};
  const type = normalizeBusinessType(src.business_type || src.role, "");
  if (type === "loan_officer" && (src.nmls_id || src.nmls_number)) {
    return "NMLS #" + String(src.nmls_id || src.nmls_number).trim();
  }
  if (src.license_number) return String(src.license_number).trim();
  if (src.nmls_id) return "NMLS #" + String(src.nmls_id).trim();
  return "";
}

export function competingTypes(left, right) {
  const a = normalizeBusinessType(left, "business");
  const b = normalizeBusinessType(right, "business");
  if (a === b) return true;
  const home = new Set(["hvac", "roofing", "solar", "remodeling", "plumbing_electrical"]);
  if (home.has(a) && home.has(b)) return true;
  return false;
}
