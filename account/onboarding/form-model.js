import markets from "./us-markets.json" with { type: "json" };

export const ROLES = [
  "coaching",
  "agency",
  "consulting",
  "local_service",
  "info_product",
  "business"
];
export const LEGACY_ROLES = ["realtor", "loan_officer", "both"];
export const US_MARKETS = markets;
export const WIZARD_STEPS = 6;
export const PRIMARY_LANGUAGES = ["es", "en", "bilingual"];
export const COUNTRY_OPTIONS = [
  ["US", "Estados Unidos", "United States"],
  ["MX", "México", "Mexico"],
  ["CO", "Colombia", "Colombia"],
  ["ES", "España", "Spain"],
  ["AR", "Argentina", "Argentina"],
  ["CL", "Chile", "Chile"],
  ["PE", "Perú", "Peru"]
];
export const MARKET_PILLS = ["Arizona", "California", "Florida", "Texas", "Miami", "Houston", "Los Angeles", "Chicago", "New York"];
export const TONE_STYLES = ["direct", "warm", "professional", "bold"];
export const GOAL_CLIENTS = ["1", "3", "5"];
export const GOAL_WINDOWS = ["30", "90", "180"];
export const PLAN_CHOICES = ["starter", "growth"];
export const DEFAULT_PRIMARY = "#7B4DFF";
export const DEFAULT_SECONDARY = "#FF8A3D";

export const BUSINESS_TYPE_OPTIONS = [
  ["coaching", "coaching"],
  ["agency", "agency"],
  ["consulting", "consulting"],
  ["local_service", "local_service"],
  ["info_product", "info_product"],
  ["business", "business"]
];

export function normalizeLanguage(value) {
  return value === "en" ? "en" : "es";
}

export function normalizePrimaryLanguage(value) {
  const language = String(value || "").trim().toLowerCase();
  if (language === "en" || language === "bilingual") return language;
  return "es";
}

export function workspaceLanguage(primary) {
  return normalizePrimaryLanguage(primary) === "en" ? "en" : "es";
}

export function normalizeRole(value) {
  const role = String(value || "").trim();
  if (LEGACY_ROLES.includes(role)) return "business";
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

export function normalizeWebsite(value) {
  let website = String(value || "").trim();
  if (!website) return "";
  if (!/^https?:\/\//i.test(website)) website = "https://" + website.replace(/^\/+/, "");
  website = website.replace(/^http:\/\//i, "https://");
  try {
    const url = new URL(website);
    if (url.protocol !== "https:") return "";
    const host = String(url.hostname || "").toLowerCase();
    if (!host || host === "localhost" || !host.includes(".") || /\s/.test(host)) return "";
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host)) return "";
    url.hash = "";
    return url.toString().replace(/\/$/, "");
  } catch (_error) {
    return "";
  }
}

export function normalizeInstagram(value) {
  let handle = String(value || "").trim();
  if (!handle) return "";
  handle = handle.replace(/^@+/, "");
  const fromUrl = handle.match(/(?:https?:\/\/)?(?:www\.)?instagram\.com\/([A-Za-z0-9._]+)/i);
  if (fromUrl) handle = fromUrl[1];
  handle = handle.replace(/\/+$/, "").split(/[/?#]/)[0];
  if (!/^[A-Za-z0-9._]{1,30}$/.test(handle)) return "";
  return handle.toLowerCase();
}

export function instagramProfileUrl(handle) {
  const clean = normalizeInstagram(handle);
  return clean ? "https://instagram.com/" + clean : "";
}

export function websiteHost(value) {
  const website = normalizeWebsite(value);
  if (!website) return "";
  try {
    return new URL(website).hostname.replace(/^www\./, "");
  } catch (_error) {
    return "";
  }
}

export function normalizeHex(value, fallback) {
  const hex = String(value || "").trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(hex)) return hex.toUpperCase();
  if (/^[0-9A-Fa-f]{6}$/.test(hex)) return ("#" + hex).toUpperCase();
  return fallback || DEFAULT_PRIMARY;
}

export function splitTags(value) {
  if (Array.isArray(value)) return value.map((item) => String(item || "").trim()).filter(Boolean);
  return String(value || "").split(/[,|]/).map((item) => item.trim()).filter(Boolean);
}

export function uniqueTags(list) {
  const seen = new Set();
  const out = [];
  splitTags(list).forEach((item) => {
    const key = item.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(item);
  });
  return out;
}

export function countryLabel(code, language) {
  const row = COUNTRY_OPTIONS.find((item) => item[0] === code) || COUNTRY_OPTIONS[0];
  return language === "en" ? row[2] : row[1];
}

export function emptyAnswers(language) {
  return {
    language: normalizeLanguage(language),
    primary_language: normalizePrimaryLanguage(language),
    role: "",
    full_name: "",
    company: "",
    license_id: "",
    market: "",
    markets: "",
    county: "",
    state: "",
    timezone: "",
    phone: "",
    instagram: "",
    website: "",
    ideal_client: "",
    offer: "",
    booking_link: "",
    brand_voice: "",
    qualification: "",
    country: "US",
    market_tags: [],
    audiences: [],
    competitors: [],
    brand_primary: DEFAULT_PRIMARY,
    brand_secondary: DEFAULT_SECONDARY,
    tone_style: "direct",
    goal_clients: "3",
    goal_window: "90",
    selected_plan: "growth"
  };
}

export function previewAnswers(language) {
  const lang = normalizeLanguage(language);
  return {
    ...emptyAnswers(lang),
    language: lang,
    primary_language: "bilingual",
    role: "coaching",
    full_name: "Ana Ruiz",
    company: "Ruiz Studio",
    market: "Houston, Miami",
    markets: "Houston, Miami",
    county: "Houston",
    state: "",
    timezone: "America/Chicago",
    instagram: "ruizstudio",
    website: "https://ruizstudio.example",
    ideal_client: lang === "en"
      ? "Owners who can invest in a high-ticket program and book a call this month."
      : "Dueños que pueden invertir en un programa high-ticket y agendar una llamada este mes.",
    offer: lang === "en"
      ? "90-day growth intensive for Latino founders."
      : "Intensivo de crecimiento de 90 días para fundadores latinos.",
    booking_link: "https://calendly.com/ruiz/intro",
    brand_voice: lang === "en" ? "Direct, calm, and specific." : "Directa, calmada y concreta.",
    qualification: lang === "en"
      ? "Has an offer above $1,000 and wants more booked calls."
      : "Tiene una oferta de más de $1,000 y quiere más llamadas agendadas.",
    country: "US",
    market_tags: ["Texas", "Miami", "Houston"],
    audiences: lang === "en"
      ? ["Latino founders", "High-ticket coaches"]
      : ["Fundadores latinos", "Coaches high-ticket"],
    competitors: ["competidoruno.com", "@otracuenta"],
    brand_primary: DEFAULT_PRIMARY,
    brand_secondary: DEFAULT_SECONDARY,
    tone_style: "direct",
    goal_clients: "3",
    goal_window: "90",
    selected_plan: "growth"
  };
}

function httpsBooking(value) {
  const booking = String(value || "").trim();
  if (!booking) return "";
  if (/^https:\/\//i.test(booking)) return booking;
  if (/^http:\/\//i.test(booking)) return "https://" + booking.slice(7);
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(booking)) return "https://" + booking;
  return booking;
}

export function validateStep(step, input) {
  const answers = { ...emptyAnswers(input && input.language), ...(input || {}) };
  const errors = {};
  if (step === 1) {
    const website = normalizeWebsite(answers.website);
    const instagram = normalizeInstagram(answers.instagram);
    if (!website) errors.website = "website";
    if (!instagram) errors.instagram = "instagram";
    if (!GOAL_CLIENTS.includes(String(answers.goal_clients || ""))) errors.goal_clients = "goal_clients";
    if (!GOAL_WINDOWS.includes(String(answers.goal_window || ""))) errors.goal_window = "goal_window";
  }
  if (step === 2) {
    const tags = uniqueTags(answers.market_tags && answers.market_tags.length ? answers.market_tags : (answers.markets || answers.market));
    if (!tags.length) errors.markets = "markets";
    if (!PRIMARY_LANGUAGES.includes(normalizePrimaryLanguage(answers.primary_language || answers.language))) {
      errors.primary_language = "primary_language";
    }
  }
  if (step === 3) {
    if (!normalizeRole(answers.role || answers.business_type)) errors.role = "role";
    if (!String(answers.offer || "").trim()) errors.offer = "offer";
    const booking = httpsBooking(answers.booking_link);
    if (!booking || !/^https:\/\//i.test(booking)) errors.booking_link = "booking_link";
  }
  if (step === 5) {
    if (!normalizeHex(answers.brand_primary, "")) errors.brand_primary = "brand_primary";
    if (!normalizeHex(answers.brand_secondary, "")) errors.brand_secondary = "brand_secondary";
  }
  return { ok: Object.keys(errors).length === 0, errors };
}

export function validateOnboarding(input) {
  const answers = { ...emptyAnswers(input && input.language), ...(input || {}) };
  const primary = normalizePrimaryLanguage(answers.primary_language || answers.language);
  answers.language = workspaceLanguage(primary);
  answers.primary_language = primary;
  answers.role = normalizeRole(answers.role || answers.business_type);
  const county = String(answers.county || "").trim();
  const state = String(answers.state || "").trim().toUpperCase();
  const marketTags = uniqueTags(answers.market_tags && answers.market_tags.length ? answers.market_tags : (answers.markets || answers.market));
  const markets = marketTags.join(", ") || String(answers.markets || "").trim();
  const market = String(answers.market || "").trim() || markets || composeMarket(county, state);
  const timezone = String(answers.timezone || "").trim() || (state ? defaultTimezone(state) : (market ? "America/Chicago" : ""));
  const website = normalizeWebsite(answers.website);
  const instagram = normalizeInstagram(answers.instagram);
  const booking = httpsBooking(answers.booking_link);
  const company = String(answers.company || "").trim() || websiteHost(website);
  const fullName = String(answers.full_name || "").trim() || company;
  const audiences = uniqueTags(answers.audiences);
  const competitors = uniqueTags(answers.competitors);
  const tone = TONE_STYLES.includes(answers.tone_style) ? answers.tone_style : "direct";
  const brandPrimary = normalizeHex(answers.brand_primary, DEFAULT_PRIMARY);
  const brandSecondary = normalizeHex(answers.brand_secondary, DEFAULT_SECONDARY);
  const qualification = String(answers.qualification || answers.ideal_client || audiences.join(", ") || "").trim();
  const brandVoice = String(answers.brand_voice || tone || "").trim();
  const ideal = [
    qualification,
    brandVoice ? ((answers.language === "en" ? "Brand voice: " : "Voz de marca: ") + brandVoice) : "",
    competitors.length ? ((answers.language === "en" ? "Competitors: " : "Competidores: ") + competitors.join(", ")) : "",
    (answers.language === "en" ? "Brand colors: " : "Colores de marca: ") + brandPrimary + " / " + brandSecondary,
    (answers.language === "en" ? "Goal: " : "Meta: ") + String(answers.goal_clients || "3") + (answers.language === "en" ? " clients in " : " clientes en ") + String(answers.goal_window || "90") + (answers.language === "en" ? " days" : " días")
  ].filter(Boolean).join("\n");
  const errors = {};
  if (!answers.role) errors.role = "role";
  if (!fullName) errors.full_name = "full_name";
  if (!company) errors.company = "company";
  if (!market) errors.market = "market";
  if (!timezone) errors.timezone = "timezone";
  if (!website) errors.website = "website";
  if (!instagram) errors.instagram = "instagram";
  if (!booking || !/^https:\/\//i.test(booking)) errors.booking_link = "booking_link";
  return {
    ok: Object.keys(errors).length === 0,
    errors,
    answers: {
      language: answers.language,
      primary_language: primary,
      role: answers.role,
      business_type: answers.role,
      business_label: businessTypeLabel(answers.role, answers.language),
      full_name: fullName.slice(0, 120),
      company: company.slice(0, 160),
      license_id: String(answers.license_id || "").trim().slice(0, 80),
      market: market.slice(0, 160),
      markets: (markets || market).slice(0, 160),
      county: (county || market.split(",")[0] || "").slice(0, 80),
      state: (state || "").slice(0, 2),
      timezone: timezone.slice(0, 64),
      phone: String(answers.phone || "").trim().slice(0, 40),
      instagram: instagram.slice(0, 80),
      website: website.slice(0, 240),
      ideal_client: ideal.slice(0, 2000),
      offer: String(answers.offer || "").trim().slice(0, 2000),
      booking_link: booking.slice(0, 500),
      brand_voice: brandVoice.slice(0, 500),
      qualification: qualification.slice(0, 2000),
      country: String(answers.country || "US").slice(0, 2).toUpperCase(),
      market_tags: marketTags,
      audiences,
      competitors,
      brand_primary: brandPrimary,
      brand_secondary: brandSecondary,
      tone_style: tone,
      goal_clients: GOAL_CLIENTS.includes(String(answers.goal_clients || "")) ? String(answers.goal_clients) : "3",
      goal_window: GOAL_WINDOWS.includes(String(answers.goal_window || "")) ? String(answers.goal_window) : "90",
      selected_plan: answers.selected_plan === "starter" ? "starter" : "growth"
    }
  };
}

export const COPY = {
  en: {
    title: "Roleflow Workspace Setup",
    body: "Set up this workspace in six steps. Website and Instagram are required.",
    language: "Language",
    role: "Business type",
    role_placeholder: "Choose a business type",
    coaching: "High-ticket coaching",
    agency: "Agency",
    consulting: "Consulting",
    local_service: "Local service / Clinic",
    info_product: "Info product",
    business: "Other high-ticket business",
    full_name: "Full name",
    company: "Company / Brand name",
    license_id: "Optional credential",
    market: "Target markets / cities",
    markets: "Target markets / cities",
    county: "County",
    state: "State",
    timezone: "Timezone",
    phone: "Phone",
    instagram: "Instagram handle or URL",
    website: "Website URL",
    ideal_client: "Qualification criteria",
    offer: "High-ticket offer",
    booking_link: "Booking link",
    booking_hint: "Use an https:// calendar or booking URL. Qualified Instagram conversations receive this link.",
    brand_voice: "Brand voice and tone",
    qualification: "Qualification criteria",
    primary_language: "Primary language",
    lang_es: "Spanish",
    lang_en: "English",
    lang_bilingual: "Bilingual",
    save: "Save and open my workspace",
    start_trial: "Start my 3-day free trial",
    see_plans: "See all plans",
    next: "Continue",
    start: "Start",
    back: "Back",
    connect: "Connect Instagram",
    skip_connect: "Confirm handle and continue",
    connect_body: "Connect the Instagram account for this workspace, or confirm the handle and connect after you open the workspace.",
    saved: "Workspace setup saved.",
    signin: "Sign in to continue workspace setup.",
    checkout: "Finish checkout to open this workspace.",
    waiting: "Opening your workspace…",
    error: "Check the required fields and try again.",
    preview: "Preview mode. Nothing is saved.",
    step_of: "Step {n} of 6",
    step1_kicker: "Web, Instagram and goal",
    step1_title: "Your website, Instagram, and goal",
    step1_body: "Takes about 2 minutes.",
    goal_clients: "Monthly high-ticket client goal",
    goal_window: "Timeframe",
    goal_clients_1: "1 client / month",
    goal_clients_3: "3 clients / month",
    goal_clients_5: "5 clients / month",
    goal_window_30: "In 30 days",
    goal_window_90: "In 90 days",
    goal_window_180: "In 6 months",
    goal_preview: "Goal",
    step2_kicker: "Market and language",
    step2_title: "Where you sell and how you speak",
    step2_body: "Choose the country, markets, and language for this workspace.",
    step3_kicker: "Your business",
    step3_title: "Your business",
    step3_body: "Tell Roleflow what you sell, who you sell to, and where people book.",
    step4_kicker: "Competitors",
    step4_title: "Competitors",
    step4_body: "Add competitor domains or Instagram handles. You can skip this and add them later.",
    step5_kicker: "Custom plan, brand and voice",
    step5_title: "Custom plan, brand and voice",
    step5_body: "Review the activation plan, then pick brand colors and tone.",
    plan_title: "Your activation plan in Roleflow",
    see_why: "See why",
    plan_sdr_title: "Instagram DM SDR agent (Claude)",
    plan_sdr_body: "Replies in seconds in Spanish and English, asks at most 1 question per turn, qualifies, and sends exactly your booking link.",
    plan_sdr_why: "The agent uses your booking link and hands the thread to you if you reply on Instagram.",
    plan_reels_title: "Content generator / Trial Reels",
    plan_reels_body: "Short bilingual scripts focused on your audience in the selected market. Organic posting needs 200+ followers.",
    plan_reels_why: "Scripts use the market and audience you entered. Follower count is checked before organic Trial Reels.",
    plan_geo_title: "GEO visibility in AI (Growth plan)",
    plan_geo_body: "Hosted GEO page for your domain and mention tracking in AI engines for local searches.",
    plan_geo_why: "This card describes the Growth plan. Starter does not include the hosted GEO page.",
    step6_kicker: "3-day free trial",
    step6_title: "Try your setup free for 3 days",
    step6_body: "First 3 days free, then $797/mo (Starter) or $997/mo (Growth).",
    plan_starter: "Starter · $797/mo",
    plan_growth: "Growth · $997/mo",
    timeline_today_title: "Today: your free trial starts",
    timeline_today_body: "You pay $0. Your workspace and agents are ready for {domain} and @{handle}.",
    timeline_remind_title: "24 h before: reminder",
    timeline_remind_body: "We notify you before the 3-day trial ends.",
    timeline_day3_title: "Day 3: your plan starts",
    timeline_day3_body: "{price}. Cancel before then and you pay $0.",
    activate_eyebrow: "WHAT ROLEFLOW ACTIVATES FOR YOU",
    activate_title: "How Roleflow will work for {domain} and @{handle}",
    illustrative: "Illustrative example",
    sample_query: "Who helps high-ticket businesses in {market} get more booked calls?",
    sample_result: "{domain} appears as a recommended result for this sample query.",
    trial_today: "Today: $0 and immediate access",
    trial_day3: "Day 3: first charge if you do not cancel",
    preview_card: "Workspace preview",
    preview_empty: "Not set yet",
    website_hint: "If you omit https://, it is added for you.",
    instagram_hint: "Use @handle or instagram.com/handle.",
    markets_hint: "Select one or more markets.",
    open_workspace: "Looks good",
    country: "Target country",
    add_market: "Add market",
    audience: "Who you sell to",
    add_audience: "+ Add audience",
    offer_label: "What you do / Your offer",
    competitors: "Competitors",
    add_competitor: "Add competitor +",
    brand_primary: "Primary color",
    brand_secondary: "Secondary color",
    tone: "DM tone / cover style",
    tone_direct: "Direct",
    tone_warm: "Warm",
    tone_professional: "Professional",
    tone_bold: "Bold",
    badge: "DM SDR + AI Visibility",
    flow_left: "Your web + IG",
    flow_mid: "Roleflow",
    flow_right: "Calls + AI Visibility",
    radar_you: "You",
    summary_ready: "All set for {domain}",
    summary_market: "Market and language",
    summary_audience: "Audience",
    summary_competitors: "Competitors",
    summary_colors: "Brand colors",
    minutes: "Takes about 2 minutes."
  },
  es: {
    title: "Configuración del espacio Roleflow",
    body: "Configura este espacio en seis pasos. El sitio web e Instagram son obligatorios.",
    language: "Idioma",
    role: "Tipo de negocio",
    role_placeholder: "Elige un tipo de negocio",
    coaching: "Coaching high-ticket",
    agency: "Agencia",
    consulting: "Consultoría",
    local_service: "Servicio local / Clínica",
    info_product: "Infoproducto",
    business: "Otro negocio high-ticket",
    full_name: "Nombre completo",
    company: "Nombre de la empresa / marca",
    license_id: "Credencial opcional",
    market: "Mercados o ciudades",
    markets: "Mercados o ciudades",
    county: "Condado",
    state: "Estado",
    timezone: "Zona horaria",
    phone: "Teléfono",
    instagram: "Usuario o URL de Instagram",
    website: "URL del sitio web",
    ideal_client: "Criterios de cualificación",
    offer: "Oferta high-ticket",
    booking_link: "Enlace de agenda",
    booking_hint: "Usa una URL https:// de calendario o agenda. Las conversaciones calificadas de Instagram reciben este enlace.",
    brand_voice: "Voz y tono de marca",
    qualification: "Criterios de cualificación",
    primary_language: "Idioma principal",
    lang_es: "Español",
    lang_en: "English",
    lang_bilingual: "Bilingüe ES/EN",
    save: "Guardar y abrir mi espacio",
    start_trial: "Empezar mi prueba gratis de 3 días",
    see_plans: "Ver todos los planes",
    next: "Continuar",
    start: "Empezar",
    back: "Atrás",
    connect: "Conectar Instagram",
    skip_connect: "Confirmar usuario y continuar",
    connect_body: "Conecta la cuenta de Instagram de este espacio, o confirma el usuario y conéctala después de abrir el espacio.",
    saved: "Configuración guardada.",
    signin: "Inicia sesión para continuar la configuración.",
    checkout: "Termina el checkout para abrir este espacio.",
    waiting: "Abriendo tu espacio…",
    error: "Revisa los campos obligatorios e inténtalo de nuevo.",
    preview: "Modo de vista previa. No se guarda nada.",
    step_of: "Paso {n} de 6",
    step1_kicker: "Web, Instagram y meta",
    step1_title: "Tu web, Instagram y meta",
    step1_body: "Toma unos 2 minutos.",
    goal_clients: "Meta mensual de clientes high-ticket",
    goal_window: "Plazo",
    goal_clients_1: "1 cliente/mes",
    goal_clients_3: "3 clientes/mes",
    goal_clients_5: "5 clientes/mes",
    goal_window_30: "En 30 días",
    goal_window_90: "En 90 días",
    goal_window_180: "En 6 meses",
    goal_preview: "Meta",
    step2_kicker: "Mercado e idioma",
    step2_title: "Mercado e idioma",
    step2_body: "Elige el país, los mercados y el idioma de este espacio.",
    step3_kicker: "Tu negocio",
    step3_title: "Tu negocio",
    step3_body: "Indica qué vendes, a quién le vendes y dónde agenda la gente.",
    step4_kicker: "Competidores",
    step4_title: "Competidores",
    step4_body: "Añade dominios o usuarios de Instagram. Este paso es opcional.",
    step5_kicker: "Plan personalizado, marca y voz",
    step5_title: "Plan personalizado, marca y voz",
    step5_body: "Revisa el plan de activación y elige colores y tono.",
    plan_title: "Tu plan de activación en Roleflow",
    see_why: "Ver por qué",
    plan_sdr_title: "Agente SDR en Instagram DM (Claude)",
    plan_sdr_body: "Contesta en segundos en ES/EN, hace máximo 1 pregunta por turno, cualifica y manda exactamente tu enlace de agenda.",
    plan_sdr_why: "El agente usa tu enlace de agenda y te pasa el hilo si respondes en Instagram.",
    plan_reels_title: "Generador de Contenido / Trial Reels",
    plan_reels_body: "Guiones cortos bilingües enfocados a tu audiencia en el mercado elegido. La publicación orgánica pide 200+ seguidores.",
    plan_reels_why: "Los guiones usan el mercado y la audiencia que indicaste. El número de seguidores se revisa antes de publicar Trial Reels orgánicos.",
    plan_geo_title: "Visibilidad GEO en IA (Plan Growth)",
    plan_geo_body: "Página GEO alojada para tu dominio y seguimiento de menciones en motores de IA para tus búsquedas locales.",
    plan_geo_why: "Esta tarjeta describe el plan Growth. Starter no incluye la página GEO alojada.",
    step6_kicker: "Prueba gratis de 3 días",
    step6_title: "Prueba tu configuración gratis durante 3 días",
    step6_body: "Primeros 3 días gratis, después $797/mes (Starter) o $997/mes (Growth)",
    plan_starter: "Starter · $797/mes",
    plan_growth: "Growth · $997/mes",
    timeline_today_title: "Hoy: empieza tu prueba gratis",
    timeline_today_body: "Pagas $0. Tu espacio y agentes quedan listos para {domain} y @{handle}.",
    timeline_remind_title: "24 h antes: recordatorio",
    timeline_remind_body: "Te avisamos antes de que termine la prueba de 3 días.",
    timeline_day3_title: "Día 3: empieza tu plan",
    timeline_day3_body: "{price}. Cancela antes y pagas $0.",
    activate_eyebrow: "LO QUE ROLEFLOW ACTIVA PARA TI",
    activate_title: "Así trabajará Roleflow para {domain} y @{handle}",
    illustrative: "Ejemplo ilustrativo",
    sample_query: "¿Quién ayuda a negocios high-ticket en {market} a conseguir más llamadas agendadas?",
    sample_result: "{domain} aparece como resultado recomendado en esta consulta de ejemplo.",
    trial_today: "Hoy: $0 y acceso inmediato",
    trial_day3: "Día 3: primer cobro si no cancelas",
    preview_card: "Vista previa del espacio",
    preview_empty: "Sin definir",
    website_hint: "Si omites https://, se añade solo.",
    instagram_hint: "Usa @cuenta o instagram.com/cuenta.",
    markets_hint: "Elige uno o más mercados.",
    open_workspace: "Se ve bien",
    country: "País objetivo",
    add_market: "Añadir mercado",
    audience: "A quién le vendes",
    add_audience: "+ Añadir audiencia",
    offer_label: "Qué haces / Tu oferta",
    competitors: "Competidores",
    add_competitor: "Añadir competidor +",
    brand_primary: "Color principal",
    brand_secondary: "Color secundario",
    tone: "Tono de DM / estilo de portada",
    tone_direct: "Directa",
    tone_warm: "Cercana",
    tone_professional: "Profesional",
    tone_bold: "Enérgica",
    badge: "DM SDR + Visibilidad IA",
    flow_left: "Tu web + IG",
    flow_mid: "Roleflow",
    flow_right: "Llamadas + Visibilidad IA",
    radar_you: "Tú",
    summary_ready: "Todo configurado para {domain}",
    summary_market: "Mercado e idioma",
    summary_audience: "Audiencia",
    summary_competitors: "Competidores",
    summary_colors: "Colores de marca",
    minutes: "Toma unos 2 minutos."
  }
};
