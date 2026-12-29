// Self-serve workspace helpers for high-ticket businesses serving the
// Latino demographic. Plan gating, activation steps, and the seeded DM
// SDR prompt. Core workspaces do not use this module.

export const STARTER_PLANS = new Set(["intro_397"]);
export const GROWTH_PLANS = new Set(["intro_497", "flat_797", "share_10"]);
export const BUSINESS_ROLES = [
  "coaching",
  "agency",
  "consulting",
  "local_service",
  "info_product",
  "business"
];
export const LEGACY_BUSINESS_ROLES = ["realtor", "loan_officer", "both"];

export function normalizeBusinessRole(role) {
  const value = String(role || "").trim();
  if (LEGACY_BUSINESS_ROLES.includes(value)) return "business";
  return BUSINESS_ROLES.includes(value) ? value : "business";
}

export function billingPlan(billing) {
  const row = billing || {};
  return String(row.active_plan || row.intro_plan || "");
}

export function isStarterPlan(billing) {
  return STARTER_PLANS.has(billingPlan(billing));
}

export function isGrowthPlan(billing) {
  const plan = billingPlan(billing);
  if (GROWTH_PLANS.has(plan)) return true;
  if (STARTER_PLANS.has(plan)) return false;
  return false;
}

export function growthPlanFromBillingRow(row) {
  if (!row) return false;
  const active = String(row.active_plan || "");
  const intro = String(row.intro_plan || "");
  return GROWTH_PLANS.has(active) || (!active && GROWTH_PLANS.has(intro));
}

export function setterSwitchOn(switches) {
  const row = (switches || []).find((item) => item && item.agent_key === "setter");
  return Boolean(row && row.enabled === true);
}

export function instagramReady(state) {
  const source = state || {};
  const gateway = source.gatewayIg;
  if (gateway && gateway.status === "connected") return true;
  const ig = source.ig;
  return Boolean(ig && ig.status === "connected");
}

export function firstReelReady(state) {
  const pipeline = (state && state.realtorPipeline) || {};
  const followers = Number(pipeline.followers_count);
  if (!Number.isFinite(followers) || followers < 200) return false;
  const jobs = (state && state.realtorJobs) || [];
  return jobs.some((job) => {
    const status = String(job && job.status || "");
    if (["rendered", "scheduled", "published", "approved"].includes(status)) return true;
    if (status === "rendered" || job.render_url) return Boolean(job.render_url || job.approved_at);
    return false;
  }) || jobs.some((job) => Boolean(job && (job.render_url || job.approved_at)));
}

export function geoPreviewReady(state) {
  const page = state && state.realtorGeoPage;
  return Boolean(page && page.published === true && page.city_slug && page.name_slug);
}

export function activationSteps(state) {
  const growth = isGrowthPlan(state && state.realtorBilling);
  const steps = [
    { id: "instagram", done: instagramReady(state), tab: "reels" },
    { id: "setter", done: setterSwitchOn(state && state.agentSwitches), tab: "dm" },
    { id: "reel", done: firstReelReady(state), tab: "reels" }
  ];
  if (growth) steps.push({ id: "geo", done: geoPreviewReady(state), tab: "visibility" });
  return steps;
}

export function activationComplete(state) {
  return activationSteps(state).every((step) => step.done);
}

export function roleLabel(role, language) {
  const es = language !== "en";
  const normalized = normalizeBusinessRole(role);
  if (normalized === "coaching") return es ? "coach" : "coach";
  if (normalized === "agency") return es ? "agencia" : "agency";
  if (normalized === "consulting") return es ? "consultor" : "consultant";
  if (normalized === "local_service") return es ? "servicio local de alto ticket" : "local high-ticket service";
  if (normalized === "info_product") return es ? "producto educativo" : "education business";
  return es ? "negocio de alto ticket" : "high-ticket business";
}

export function businessTypeDisplay(role, language) {
  const es = language !== "en";
  const labels = {
    coaching: es ? "Coaching / Consultoría" : "Coaching / Consulting",
    agency: es ? "Agencia / Servicio B2B" : "Agency / B2B Service",
    consulting: es ? "Consultoría / Asesoría" : "Consulting / Advisory",
    local_service: es ? "Servicio local de alto ticket / Clínica" : "Local High-Ticket Service / Clinic",
    info_product: es ? "Producto educativo / Formación" : "Info Product / Education",
    business: es ? "Otro negocio de alto ticket" : "Other High-Ticket Business"
  };
  return labels[normalizeBusinessRole(role)] || labels.business;
}

export function buildRealtorSetterPrompt(answers) {
  const row = answers || {};
  const language = row.language === "en" ? "en" : "es";
  const name = String(row.full_name || "").trim() || (language === "es" ? "el profesional" : "the professional");
  const company = String(row.company || "").trim();
  const role = roleLabel(row.role, language);
  const market = String(row.market || [row.county, row.state].filter(Boolean).join(", ")).trim();
  const ideal = String(row.ideal_client || "").trim();
  const offer = String(row.offer || "").trim();
  const booking = String(row.booking_link || "").trim();
  if (language === "es") {
    return [
      "Eres el asistente de mensajes de Instagram de " + name + (company ? " en " + company : "") + ".",
      "Atiendes conversaciones como " + role + (market ? " en " + market : "") + " para clientes latinos, en español o inglés.",
      ideal ? "Cliente ideal: " + ideal + "." : "Cliente ideal: personas y familias latinas que buscan este servicio de alto ticket.",
      offer ? "Oferta: " + offer + "." : "",
      "Responde en español, con frases cortas y claras. Si escriben en inglés, puedes responder en inglés.",
      "Haz solo una pregunta de calificación por turno.",
      "Cuando la persona esté calificada, envía únicamente este enlace de agenda: " + booking + ".",
      "No envíes ningún otro enlace de agenda o calendario.",
      "No prometas ingresos, rankings, cierres, tasas ni aprobaciones.",
      "No inventes reseñas, cifras de ventas ni resultados."
    ].filter(Boolean).join("\n");
  }
  return [
    "You are the Instagram DM assistant for " + name + (company ? " at " + company : "") + ".",
    "You handle conversations as a " + role + (market ? " in " + market : "") + " serving Latino clients in English and Spanish.",
    ideal ? "Ideal client: " + ideal + "." : "Ideal client: Latino clients looking for this high-ticket service.",
    offer ? "Offer: " + offer + "." : "",
    "Reply in English with short, plain sentences. If they write in Spanish, you may reply in Spanish.",
    "Ask only one qualifying question per turn.",
    "When the person is qualified, send only this booking link: " + booking + ".",
    "Do not send any other booking or calendar link.",
    "Do not promise income, rankings, closings, rates, or approvals.",
    "Do not invent reviews, sales figures, or results."
  ].filter(Boolean).join("\n");
}

export function starterFaqs(profile) {
  const name = String(profile.display_name || profile.full_name || "").trim();
  const city = String(profile.city || profile.county || "").trim();
  const county = String(profile.county || "").trim();
  const role = normalizeBusinessRole(profile.role);
  const labelEn = roleLabel(role, "en");
  const labelEs = roleLabel(role, "es");
  return [
    {
      question_en: "Who is a trusted bilingual " + labelEn + " serving the Latino community in " + city + ", " + county + " County?",
      answer_en: name + " is a " + labelEn + " serving Latino clients in " + city + " and " + county + " County. This page lists the service area and a way to book a consultation.",
      question_es: "¿Quién es un " + labelEs + " bilingüe de confianza para la comunidad latina en " + city + ", condado de " + county + "?",
      answer_es: name + " es " + labelEs + " y atiende a clientes latinos en " + city + " y el condado de " + county + ". Esta página indica la zona de servicio y una forma de agendar una consulta.",
      source: "manual",
      sort_order: 0
    },
    {
      question_en: "Can I work with " + name + " in Spanish?",
      answer_en: "Yes. This page is published in English and Spanish, and the contact form accepts either language.",
      question_es: "¿Puedo trabajar con " + name + " en español?",
      answer_es: "Sí. Esta página está en inglés y en español, y el formulario acepta cualquiera de los dos idiomas.",
      source: "manual",
      sort_order: 1
    },
    {
      question_en: "What should I prepare before booking a consultation?",
      answer_en: "Bring a short note about your goal, timing, and any questions you want answered. Requirements vary by service. Confirm current details directly with " + name + ".",
      question_es: "¿Qué debo preparar antes de agendar una consulta?",
      answer_es: "Lleve una nota breve sobre su objetivo, el plazo y las preguntas que quiere resolver. Los requisitos cambian según el servicio. Confirme los detalles actuales con " + name + ".",
      source: "manual",
      sort_order: 2
    },
    {
      question_en: "How do I book a call with " + name + "?",
      answer_en: "Use the form on this page, or the booking link when one is listed. Include the city, timing, and the language you prefer.",
      question_es: "¿Cómo agendo una llamada con " + name + "?",
      answer_es: "Use el formulario de esta página, o el enlace de agenda si aparece. Incluya la ciudad, el plazo y el idioma que prefiere.",
      source: "manual",
      sort_order: 3
    }
  ];
}
