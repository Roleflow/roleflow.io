import markets from "./us-markets.json" with { type: "json" };

export const ROLES = [
  "coaching",
  "agency",
  "consulting",
  "local_service",
  "info_product",
  "realtor",
  "loan_officer",
  "both",
  "business"
];
export const US_MARKETS = markets;

export const BUSINESS_TYPE_OPTIONS = [
  ["coaching", "coaching"],
  ["agency", "agency"],
  ["consulting", "consulting"],
  ["local_service", "local_service"],
  ["info_product", "info_product"],
  ["realtor", "realtor"],
  ["loan_officer", "loan_officer"],
  ["business", "business"]
];

export function normalizeLanguage(value) {
  return value === "es" ? "es" : "en";
}

export function normalizeRole(value) {
  const role = String(value || "").trim();
  return ROLES.includes(role) ? role : "";
}

export function businessTypeLabel(role, language) {
  const copy = COPY[normalizeLanguage(language)];
  return copy[role] || copy.business;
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
    role: "",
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
  answers.role = normalizeRole(answers.role || answers.business_type);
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
      business_type: answers.role,
      business_label: businessTypeLabel(answers.role, answers.language),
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
    title: "Roleflow Workspace Setup",
    body: "Set up this workspace for a high-ticket business serving the Latino demographic in English and Spanish.",
    language: "Language",
    role: "Business type",
    role_placeholder: "Choose a business type",
    coaching: "Coaching / Consulting",
    agency: "Agency / B2B Service",
    consulting: "Consulting / Advisory",
    local_service: "Local High-Ticket Service / Clinic",
    info_product: "Info Product / Education",
    realtor: "Real Estate",
    loan_officer: "Loan Officer / Mortgage",
    both: "Real Estate and Mortgage",
    business: "Other High-Ticket Business",
    full_name: "Full name",
    company: "Company / Brand name",
    license_id: "Optional credential / license ID",
    market: "Local market",
    county: "County",
    state: "State",
    timezone: "Timezone",
    phone: "Phone",
    instagram: "Instagram handle",
    website: "Website",
    ideal_client: "Ideal Latino client",
    offer: "Offer",
    booking_link: "Booking link",
    booking_hint: "Use an https:// calendar or booking URL. Qualified Instagram conversations receive this link.",
    save: "Save and continue",
    connect: "Connect Instagram",
    skip_connect: "Continue to Reels",
    connect_body: "Connect the Instagram account for this workspace. Trial Reels need posting and analytics access, plus messages and comments.",
    saved: "Workspace setup saved.",
    signin: "Sign in to continue workspace setup.",
    checkout: "Finish checkout to open this workspace.",
    waiting: "Payment received. Opening your workspace…",
    error: "Check the required fields and try again."
  },
  es: {
    title: "Configuración del espacio Roleflow",
    body: "Configura este espacio para un negocio de alto ticket que atiende a la comunidad latina en inglés y español.",
    language: "Idioma",
    role: "Tipo de negocio",
    role_placeholder: "Elige un tipo de negocio",
    coaching: "Coaching / Consultoría",
    agency: "Agencia / Servicio B2B",
    consulting: "Consultoría / Asesoría",
    local_service: "Servicio local de alto ticket / Clínica",
    info_product: "Producto educativo / Formación",
    realtor: "Bienes raíces",
    loan_officer: "Oficial de préstamo / Hipoteca",
    both: "Bienes raíces e hipoteca",
    business: "Otro negocio de alto ticket",
    full_name: "Nombre completo",
    company: "Nombre de la empresa / marca",
    license_id: "Credencial o licencia opcional",
    market: "Mercado local",
    county: "Condado",
    state: "Estado",
    timezone: "Zona horaria",
    phone: "Teléfono",
    instagram: "Usuario de Instagram",
    website: "Sitio web",
    ideal_client: "Cliente latino ideal",
    offer: "Oferta",
    booking_link: "Enlace de agenda",
    booking_hint: "Usa una URL https:// de calendario o agenda. Las conversaciones calificadas de Instagram reciben este enlace.",
    save: "Guardar y continuar",
    connect: "Conectar Instagram",
    skip_connect: "Continuar a Reels",
    connect_body: "Conecta la cuenta de Instagram de este espacio. Los Reels de prueba necesitan acceso para publicar y ver estadísticas, además de mensajes y comentarios.",
    saved: "Configuración guardada.",
    signin: "Inicia sesión para continuar la configuración.",
    checkout: "Termina el checkout para abrir este espacio.",
    waiting: "Pago recibido. Abriendo tu espacio…",
    error: "Revisa los campos obligatorios e inténtalo de nuevo."
  }
};
