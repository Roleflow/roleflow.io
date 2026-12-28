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
  "realtor",
  "loan_officer",
  "both",
  "business"
];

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
  if (growth) steps.push({ id: "geo", done: geoPreviewReady(state), tab: "geo" });
  return steps;
}

export function activationComplete(state) {
  return activationSteps(state).every((step) => step.done);
}

export function roleLabel(role, language) {
  const es = language === "es";
  if (role === "loan_officer") return es ? "oficial de préstamos" : "loan officer";
  if (role === "both") return es ? "agente y oficial de préstamo" : "real estate agent and loan officer";
  if (role === "realtor") return es ? "agente de bienes raíces" : "real estate agent";
  if (role === "coaching") return es ? "coach" : "coach";
  if (role === "agency") return es ? "agencia" : "agency";
  if (role === "consulting") return es ? "consultor" : "consultant";
  if (role === "local_service") return es ? "servicio local de alto ticket" : "local high-ticket service";
  if (role === "info_product") return es ? "producto educativo" : "education business";
  return es ? "negocio de alto ticket" : "high-ticket business";
}

export function businessTypeDisplay(role, language) {
  const es = language === "es";
  const labels = {
    coaching: es ? "Coaching / Consultoría" : "Coaching / Consulting",
    agency: es ? "Agencia / Servicio B2B" : "Agency / B2B Service",
    consulting: es ? "Consultoría / Asesoría" : "Consulting / Advisory",
    local_service: es ? "Servicio local de alto ticket / Clínica" : "Local High-Ticket Service / Clinic",
    info_product: es ? "Producto educativo / Formación" : "Info Product / Education",
    realtor: es ? "Bienes raíces" : "Real Estate",
    loan_officer: es ? "Oficial de préstamo / Hipoteca" : "Loan Officer / Mortgage",
    both: es ? "Bienes raíces e hipoteca" : "Real Estate and Mortgage",
    business: es ? "Otro negocio de alto ticket" : "Other High-Ticket Business"
  };
  return labels[role] || labels.business;
}

export function buildRealtorSetterPrompt(answers) {
  const row = answers || {};
  const language = row.language === "es" ? "es" : "en";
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
  const role = String(profile.role || "business");
  const loan = role === "loan_officer";
  const housing = role === "realtor" || role === "both";
  if (loan) {
    return [
      {
        question_en: "Who is a local loan officer for buyers in " + city + ", " + county + " County?",
        answer_en: name + " is a loan officer serving borrowers in " + city + " and " + county + " County. This page lists contact details and a way to book a conversation. It does not quote a rate or promise approval.",
        question_es: "¿Quién es un oficial de préstamos local para compradores en " + city + ", condado de " + county + "?",
        answer_es: name + " es oficial de préstamos y atiende a prestatarios en " + city + " y el condado de " + county + ". Esta página muestra datos de contacto y una forma de agendar. No cotiza una tasa ni promete aprobación.",
        source: "manual",
        sort_order: 0
      },
      {
        question_en: "What should I prepare before a mortgage conversation in " + county + " County?",
        answer_en: "Typical items include income records, asset statements, identification, and a list of monthly debts. Requirements vary by loan type. Confirm current details directly.",
        question_es: "¿Qué debo preparar antes de hablar de una hipoteca en el condado de " + county + "?",
        answer_es: "Suelen pedirse comprobantes de ingreso, estados de cuentas, identificación y una lista de deudas mensuales. Los requisitos cambian según el tipo de préstamo. Confirme los detalles actuales directamente.",
        source: "manual",
        sort_order: 1
      },
      {
        question_en: "Can I ask mortgage questions in Spanish in " + city + "?",
        answer_en: "Yes. This page is published in English and Spanish, and the contact form accepts either language.",
        question_es: "¿Puedo hacer preguntas de hipoteca en español en " + city + "?",
        answer_es: "Sí. Esta página está en inglés y en español, y el formulario acepta cualquiera de los dos idiomas.",
        source: "manual",
        sort_order: 2
      },
      {
        question_en: "How do I contact " + name + " about a home loan in " + county + " County?",
        answer_en: "Use the form on this page, or the booking link when one is listed. Include the city, whether you are buying or refinancing, and a preferred contact method.",
        question_es: "¿Cómo contacto a " + name + " por un préstamo en el condado de " + county + "?",
        answer_es: "Use el formulario de esta página, o el enlace de agenda si aparece. Incluya la ciudad, si compra o refinancia, y un medio de contacto.",
        source: "manual",
        sort_order: 3
      }
    ];
  }
  if (housing) {
    return [
      {
        question_en: "Who is a local Realtor for buyers in " + city + ", " + county + " County?",
        answer_en: name + " is a Realtor serving buyers and sellers in " + city + " and " + county + " County. This page lists the areas served and a way to book a conversation.",
        question_es: "¿Quién es un Realtor local para compradores en " + city + ", condado de " + county + "?",
        answer_es: name + " es Realtor y atiende a compradores y vendedores en " + city + " y el condado de " + county + ". Esta página indica las zonas y una forma de agendar una conversación.",
        source: "manual",
        sort_order: 0
      },
      {
        question_en: "What should a first-time buyer ask before touring homes in " + county + " County?",
        answer_en: "Ask about recent comparable sales, property taxes, HOA rules if any, and inspection timing. A local Realtor can walk through those items without promising a price or a closing date.",
        question_es: "¿Qué debe preguntar un comprador primerizo antes de ver casas en el condado de " + county + "?",
        answer_es: "Conviene preguntar por ventas comparables recientes, impuestos, reglas de HOA si aplican y plazos de inspección. Un Realtor local puede revisar esos puntos sin prometer un precio ni una fecha de cierre.",
        source: "manual",
        sort_order: 1
      },
      {
        question_en: "Do you work with Spanish-speaking buyers in " + city + "?",
        answer_en: "Yes. This page is published in English and Spanish so buyers can read the same facts in either language.",
        question_es: "¿Atiende a compradores de habla hispana en " + city + "?",
        answer_es: "Sí. Esta página está en inglés y en español para que el comprador lea los mismos datos en cualquiera de los dos idiomas.",
        source: "manual",
        sort_order: 2
      },
      {
        question_en: "How do I contact " + name + " about a home in " + county + " County?",
        answer_en: "Use the form on this page, or the booking link when one is listed. Include the city, timing, and whether you are buying, selling, or both.",
        question_es: "¿Cómo contacto a " + name + " por una casa en el condado de " + county + "?",
        answer_es: "Use el formulario de esta página, o el enlace de agenda si aparece. Incluya la ciudad, el plazo y si compra, vende o ambas cosas.",
        source: "manual",
        sort_order: 3
      }
    ];
  }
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
