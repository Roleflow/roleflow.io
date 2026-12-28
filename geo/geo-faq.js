// Bilingual FAQ resolution for hosted GEO pages.
// Order: stored Q&As (manual or Phase 5 Reel scripts) → county workbook
// questions → county/role fallback generator. Never invents testimonials.

import { GEO_ROLES, geoRolePhrase } from "./geo-defaults.js";

const FALLBACK = {
  realtor: {
    en: [
      ["Who is a local Realtor for buyers in {city}, {county} County?", "{name} is a Realtor serving buyers in {city} and {county} County. This page lists the areas served, license details when provided, and a way to ask a question or book a conversation."],
      ["What should a first-time buyer ask before touring homes in {county} County?", "Ask about recent comparable sales, property taxes, HOA rules if any, inspection timing, and which loan types local lenders commonly see. A local Realtor can walk through those items for {city} without promising a price or a closing date."],
      ["Do you work with Spanish-speaking buyers in {city}?", "Yes. This page is published in English and Spanish so buyers can read the same facts in either language and send a question in the language they prefer."],
      ["How do I contact {name} about a home in {county} County?", "Use the form on this page, or the booking or contact link when one is listed. Include the city, timing, and whether you are buying, selling, or both."],
      ["What areas does {name} serve?", "{name} serves {city} and nearby communities in {county} County. Ask about a specific neighborhood when you write."]
    ],
    es: [
      ["¿Quién es un Realtor local para compradores en {city}, condado de {county}?", "{name} es Realtor y atiende a compradores en {city} y el condado de {county}. Esta página indica las zonas, la licencia cuando está disponible, y una forma de preguntar o agendar una conversación."],
      ["¿Qué debe preguntar un comprador primerizo antes de ver casas en el condado de {county}?", "Conviene preguntar por ventas comparables recientes, impuestos, reglas de HOA si aplican, plazos de inspección y tipos de préstamo habituales. Un Realtor local puede revisar esos puntos para {city} sin prometer un precio ni una fecha de cierre."],
      ["¿Atiende a compradores de habla hispana en {city}?", "Sí. Esta página está en inglés y en español para que el comprador lea los mismos datos y escriba en el idioma que prefiera."],
      ["¿Cómo contacto a {name} por una casa en el condado de {county}?", "Use el formulario de esta página, o el enlace de agenda o contacto si aparece. Incluya la ciudad, el plazo y si compra, vende o ambas cosas."],
      ["¿Qué zonas cubre {name}?", "{name} cubre {city} y comunidades cercanas del condado de {county}. Pregunte por un vecindario concreto al escribir."]
    ]
  },
  loan_officer: {
    en: [
      ["Who is a local loan officer for buyers in {city}, {county} County?", "{name} is a loan officer serving borrowers in {city} and {county} County. This page lists NMLS details when provided, areas served, and a way to ask about the loan process."],
      ["What documents do buyers in {county} County usually gather before a mortgage conversation?", "Typical items include income records, asset statements, identification, and a list of monthly debts. Requirements vary by loan type. This page does not quote a rate or promise approval."],
      ["Can I ask mortgage questions in Spanish in {city}?", "Yes. The questions and answers on this page are published in English and Spanish, and the contact form accepts either language."],
      ["How do I contact {name} about a home loan in {county} County?", "Use the form on this page, or the booking or contact link when one is listed. Include the city, whether you are buying or refinancing, and a preferred contact method."],
      ["Does {name} work with first-time buyers in {city}?", "First-time buyers in {city} can ask about loan types, down-payment ranges, and timelines. Program rules change, so confirm current details directly."]
    ],
    es: [
      ["¿Quién es un oficial de préstamos local para compradores en {city}, condado de {county}?", "{name} es oficial de préstamos y atiende a prestatarios en {city} y el condado de {county}. Esta página indica el NMLS cuando está disponible, las zonas y una forma de preguntar por el proceso."],
      ["¿Qué documentos suelen reunir los compradores del condado de {county} antes de hablar de una hipoteca?", "Suelen pedirse comprobantes de ingreso, estados de cuentas, identificación y una lista de deudas mensuales. Los requisitos cambian según el tipo de préstamo. Esta página no cotiza una tasa ni promete aprobación."],
      ["¿Puedo hacer preguntas de hipoteca en español en {city}?", "Sí. Las preguntas y respuestas de esta página están en inglés y en español, y el formulario acepta cualquiera de los dos idiomas."],
      ["¿Cómo contacto a {name} por un préstamo en el condado de {county}?", "Use el formulario de esta página, o el enlace de agenda o contacto si aparece. Incluya la ciudad, si compra o refinancia, y un medio de contacto."],
      ["¿Atiende {name} a compradores primerizos en {city}?", "Los compradores primerizos en {city} pueden preguntar por tipos de préstamo, rangos de enganche y plazos. Las reglas de los programas cambian; confirme los detalles actuales directamente."]
    ]
  }
};

export function fillTemplate(text, vars) {
  return String(text || "").replace(/\{(name|city|county|state|role)\}/g, (_, key) => String(vars[key] || ""));
}

export function normalizeFaqItem(raw, index) {
  const item = raw && typeof raw === "object" ? raw : {};
  const questionEn = String(item.question_en || item.q_en || item.question || "").trim();
  const answerEn = String(item.answer_en || item.a_en || item.answer || "").trim();
  const questionEs = String(item.question_es || item.q_es || "").trim();
  const answerEs = String(item.answer_es || item.a_es || "").trim();
  if (!questionEn || !answerEn) return null;
  return {
    id: item.id || null,
    question_en: questionEn,
    answer_en: answerEn,
    question_es: questionEs || questionEn,
    answer_es: answerEs || answerEn,
    source: String(item.source || "manual"),
    reel_script_id: item.reel_script_id || item.reel_id || null,
    sort_order: Number.isFinite(Number(item.sort_order)) ? Number(item.sort_order) : index
  };
}

export function faqsFromReelScripts(scripts) {
  return (Array.isArray(scripts) ? scripts : [])
    .map((script, index) => normalizeFaqItem({
      question_en: script.question_en || script.faq_question_en || script.hook_en,
      answer_en: script.answer_en || script.faq_answer_en || script.script_en,
      question_es: script.question_es || script.faq_question_es || script.hook_es,
      answer_es: script.answer_es || script.faq_answer_es || script.script_es,
      source: "reel_script",
      reel_script_id: script.id || script.reel_script_id || script.reel_id || null,
      sort_order: index
    }, index))
    .filter(Boolean);
}

export function faqsFromCountyWorkbook(rows, profile) {
  const county = String(profile.county || "").toLowerCase();
  const city = String(profile.city || "").toLowerCase();
  const role = GEO_ROLES.includes(profile.role) ? profile.role : "business";
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => {
      const rowCounty = String(row.county || "").toLowerCase();
      const rowCity = String(row.city || "").toLowerCase();
      const rowRole = String(row.role || role).toLowerCase().replace(/\s+/g, "_");
      const countyOk = !rowCounty || rowCounty === county;
      const cityOk = !rowCity || rowCity === city;
      const roleOk = !row.role || rowRole === role || rowRole === "both";
      return countyOk && cityOk && roleOk && (row.question_en || row.question);
    })
    .map((row, index) => normalizeFaqItem({
      question_en: row.question_en || row.question,
      answer_en: row.answer_en || row.notes_en || defaultCountyAnswer(profile, "en", row),
      question_es: row.question_es || row.question_en || row.question,
      answer_es: row.answer_es || row.notes_es || defaultCountyAnswer(profile, "es", row),
      source: "county_workbook",
      sort_order: index
    }, index))
    .filter(Boolean);
}

function defaultCountyAnswer(profile, lang, row) {
  const place = [profile.city, profile.county].filter(Boolean).join(", ");
  if (lang === "es") {
    return (row.notes_es || ("Datos locales de " + place + " para compradores. Confirme cifras actuales con " + (profile.display_name || "el profesional") + "."));
  }
  return (row.notes_en || ("Local buyer notes for " + place + ". Confirm current figures with " + (profile.display_name || "the professional") + "."));
}

const GENERAL_FALLBACK = {
  en: [
    ["Who is a trusted bilingual {role} serving the Latino community in {city}, {county} County?", "{name} is a {role} serving Latino clients in {city} and {county} County. This page lists the service area and a way to book a consultation."],
    ["Can I work with {name} in Spanish?", "Yes. This page is published in English and Spanish so clients can read the same facts in either language and send a question in the language they prefer."],
    ["What should I prepare before booking a consultation?", "Bring a short note about your goal, timing, and any questions you want answered. Requirements vary by service. Confirm current details directly with {name}."],
    ["How do I book a call with {name}?", "Use the form on this page, or the booking or contact link when one is listed. Include the city, timing, and the language you prefer."],
    ["What areas does {name} serve?", "{name} serves {city} and nearby communities in {county} County. Ask about a specific neighborhood when you write."]
  ],
  es: [
    ["¿Quién es un {role} bilingüe de confianza para la comunidad latina en {city}, condado de {county}?", "{name} es {role} y atiende a clientes latinos en {city} y el condado de {county}. Esta página indica la zona de servicio y una forma de agendar una consulta."],
    ["¿Puedo trabajar con {name} en español?", "Sí. Esta página está en inglés y en español para que el cliente lea los mismos datos y escriba en el idioma que prefiera."],
    ["¿Qué debo preparar antes de agendar una consulta?", "Lleve una nota breve sobre su objetivo, el plazo y las preguntas que quiere resolver. Los requisitos cambian según el servicio. Confirme los detalles actuales con {name}."],
    ["¿Cómo agendo una llamada con {name}?", "Use el formulario de esta página, o el enlace de agenda o contacto si aparece. Incluya la ciudad, el plazo y el idioma que prefiere."],
    ["¿Qué zonas cubre {name}?", "{name} cubre {city} y comunidades cercanas del condado de {county}. Pregunte por un vecindario concreto al escribir."]
  ]
};

export function fallbackFaqs(profile) {
  const role = GEO_ROLES.includes(profile.role) ? profile.role : "business";
  const housing = role === "realtor" || role === "both" || role === "loan_officer";
  const vars = {
    name: profile.display_name || profile.name || "",
    city: profile.city || "",
    county: profile.county || "",
    state: profile.state || "",
    role: housing ? role : geoRolePhrase(role, "en")
  };
  const varsEs = { ...vars, role: housing ? role : geoRolePhrase(role, "es") };
  const pack = housing ? FALLBACK[role === "loan_officer" ? "loan_officer" : "realtor"] : GENERAL_FALLBACK;
  return pack.en.map((pair, index) => ({
    question_en: fillTemplate(pair[0], vars),
    answer_en: fillTemplate(pair[1], vars),
    question_es: fillTemplate(pack.es[index][0], varsEs),
    answer_es: fillTemplate(pack.es[index][1], varsEs),
    source: "county_role_fallback",
    reel_script_id: null,
    sort_order: index
  }));
}

export function resolveFaqs(profile, options) {
  const opts = options || {};
  const stored = (Array.isArray(opts.faqs) ? opts.faqs : Array.isArray(profile.faqs) ? profile.faqs : [])
    .map(normalizeFaqItem)
    .filter(Boolean)
    .sort((a, b) => a.sort_order - b.sort_order);
  if (stored.length) return stored;
  const fromReels = faqsFromReelScripts(opts.reelScripts || profile.reel_scripts);
  if (fromReels.length) return fromReels;
  const fromCounty = faqsFromCountyWorkbook(opts.countyRows || profile.county_rows, profile);
  if (fromCounty.length) return fromCounty;
  return fallbackFaqs(profile);
}
