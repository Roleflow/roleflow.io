import markets from "./us-markets.json" with { type: "json" };

export const ROLES = ["realtor", "loan_officer", "both"];
export const US_MARKETS = markets;

export function normalizeLanguage(value) {
  return value === "es" ? "es" : "en";
}

export function stateByCode(code) {
  const needle = String(code || "").toUpperCase();
  return (US_MARKETS.states || []).find((row) => row.code === needle) || null;
}

export function countiesForState(code) {
  const state = stateByCode(code);
  return state ? state.counties.slice() : [];
}

export function defaultTimezone(code) {
  const state = stateByCode(code);
  return (state && state.timezone) || "America/Chicago";
}

export function composeMarket(county, state) {
  const place = String(county || "").trim();
  const region = String(state || "").trim().toUpperCase();
  if (place && region) return place + ", " + region;
  return place || region;
}

export function emptyAnswers(language) {
  return {
    language: normalizeLanguage(language),
    role: "realtor",
    full_name: "",
    company: "",
    license_id: "",
    market: "",
    county: "",
    state: "",
    timezone: "",
    phone: "",
    instagram: "",
    website: "",
    ideal_client: "",
    offer: "",
    booking_link: ""
  };
}

export function validateOnboarding(input) {
  const answers = { ...emptyAnswers(input && input.language), ...(input || {}) };
  answers.language = normalizeLanguage(answers.language);
  answers.role = ROLES.includes(answers.role) ? answers.role : "";
  const county = String(answers.county || "").trim();
  const state = String(answers.state || "").trim().toUpperCase();
  const market = String(answers.market || "").trim() || composeMarket(county, state);
  const timezone = String(answers.timezone || "").trim() || (state ? defaultTimezone(state) : (market ? "America/Chicago" : ""));
  const errors = {};
  if (!answers.role) errors.role = "role";
  if (!String(answers.full_name || "").trim()) errors.full_name = "full_name";
  if (!String(answers.company || "").trim()) errors.company = "company";
  if (!county && !market) errors.county = "county";
  if (!state && !market) errors.state = "state";
  if (!timezone) errors.timezone = "timezone";
  if (!market) errors.market = "market";
  const website = String(answers.website || "").trim();
  if (website && !/^https?:\/\//i.test(website)) errors.website = "website";
  const booking = String(answers.booking_link || "").trim();
  if (!booking || !/^https:\/\//i.test(booking)) errors.booking_link = "booking_link";
  return {
    ok: Object.keys(errors).length === 0,
    errors,
    answers: {
      language: answers.language,
      role: answers.role,
      full_name: String(answers.full_name || "").trim().slice(0, 120),
      company: String(answers.company || "").trim().slice(0, 160),
      license_id: String(answers.license_id || "").trim().slice(0, 80),
      market: market.slice(0, 160),
      county: (county || market.split(",")[0] || "").slice(0, 80),
      state: (state || "").slice(0, 2),
      timezone: timezone.slice(0, 64),
      phone: String(answers.phone || "").trim().slice(0, 40),
      instagram: String(answers.instagram || "").trim().slice(0, 80),
      website: website.slice(0, 240),
      ideal_client: String(answers.ideal_client || "").trim().slice(0, 2000),
      offer: String(answers.offer || "").trim().slice(0, 2000),
      booking_link: booking.slice(0, 500)
    }
  };
}

export const COPY = {
  en: {
    title: "Realtor and loan officer onboarding",
    body: "Tell Roleflow about your market. Answers save to this workspace.",
    language: "Language",
    role: "I am a",
    realtor: "Real estate agent",
    loan_officer: "Loan officer",
    both: "Agent and loan officer",
    full_name: "Full name",
    company: "Brokerage or company",
    license_id: "License number",
    market: "Primary market",
    county: "County",
    state: "State",
    timezone: "Timezone",
    phone: "Phone",
    instagram: "Instagram handle",
    website: "Website",
    ideal_client: "Ideal client",
    offer: "What you want the pages to sell",
    booking_link: "Booking link",
    booking_hint: "Use an https:// calendar or booking URL. Qualified Instagram conversations receive this link.",
    save: "Save and continue",
    connect: "Connect Instagram",
    skip_connect: "Continue to Reels",
    connect_body: "Connect the Instagram account for this workspace. Trial Reels need posting and analytics access, plus messages and comments.",
    saved: "Onboarding saved.",
    signin: "Sign in to continue onboarding.",
    checkout: "Finish checkout to open this workspace.",
    waiting: "Payment received. Opening your workspace…",
    error: "Check the required fields and try again."
  },
  es: {
    title: "Onboarding para agentes y oficiales de préstamo",
    body: "Cuéntale a Roleflow tu mercado. Las respuestas se guardan en este espacio.",
    language: "Idioma",
    role: "Soy",
    realtor: "Agente de bienes raíces",
    loan_officer: "Oficial de préstamo",
    both: "Agente y oficial de préstamo",
    full_name: "Nombre completo",
    company: "Brokerage o empresa",
    license_id: "Número de licencia",
    market: "Mercado principal",
    county: "Condado",
    state: "Estado",
    timezone: "Zona horaria",
    phone: "Teléfono",
    instagram: "Usuario de Instagram",
    website: "Sitio web",
    ideal_client: "Cliente ideal",
    offer: "Qué deben vender las páginas",
    booking_link: "Enlace de agenda",
    booking_hint: "Usa una URL https:// de calendario o agenda. Las conversaciones calificadas de Instagram reciben este enlace.",
    save: "Guardar y continuar",
    connect: "Conectar Instagram",
    skip_connect: "Continuar a Reels",
    connect_body: "Conecta la cuenta de Instagram de este espacio. Los Reels de prueba necesitan acceso para publicar y ver estadísticas, además de mensajes y comentarios.",
    saved: "Onboarding guardado.",
    signin: "Inicia sesión para continuar el onboarding.",
    checkout: "Termina el checkout para abrir este espacio.",
    waiting: "Pago recibido. Abriendo tu espacio…",
    error: "Revisa los campos obligatorios e inténtalo de nuevo."
  }
};
