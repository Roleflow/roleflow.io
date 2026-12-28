// Hook -> Insight -> CTA scripts for local high-ticket businesses.
// Verified county facts stay in VERIFIED. Any other US county or city gets
// conservative bilingual copy without invented local program numbers.

export const SCRIPT_KEYWORDS = ["CASA", "GUIA", "FHA", "ITIN"];

const HOUSING_ROLES = new Set(["realtor", "loan_officer", "both"]);

const VERIFIED = {
  "maricopa|AZ": {
    county: "Maricopa County",
    state: "AZ",
    stateName: "Arizona",
    cities: "Phoenix o el West Valley",
    programEs: "Home in Five",
    programEn: "Home in Five",
    insightEs: "En Maricopa existe un programa que pocos explican bien: Home in Five. Te cubre hasta el seis por ciento para enganche y cierre, y con préstamo FHA entras desde el tres punto cinco por ciento. ¿Los requisitos reales? Crédito mínimo de seiscientos cuarenta, y completar un curso de ocho horas.",
    insightEn: "Maricopa County has a program few people explain well: Home in Five. It can cover up to six percent for down payment and closing, and an FHA loan starts at three point five percent down. The real requirements: a minimum 640 credit score, and an eight-hour homebuyer course.",
    facts: [
      "Home in Five serves Maricopa County with down payment and closing cost assistance up to 6%, minimum 640 FICO, and an 8-hour HUD-approved course.",
      "2026 HUD FHA 1-unit loan limit in Maricopa County is $557,750."
    ],
    faq: {
      questionEs: "¿Cuánta ayuda para el enganche puedo recibir al comprar casa en Maricopa County en 2026?",
      answerEs: "En Maricopa County puedes acceder a hasta 6% de ayuda para enganche y costos de cierre con Home in Five (crédito mínimo 640 FICO) o hasta 4% con Arizona Home Plus (crédito mínimo 620 FICO), además de préstamos FHA desde 3.5% de enganche con límite 2026 de $557,750. Solo se puede usar un programa de asistencia por compra y se requiere completar un curso HUD de 8 horas.",
      questionEn: "How much down payment assistance can homebuyers get in Maricopa County, AZ in 2026?",
      answerEn: "Maricopa County buyers can qualify for up to 6% in down payment and closing cost assistance through the Maricopa-exclusive Home in Five program (640 minimum FICO) or up to 4% through statewide Arizona Home Plus (620 minimum FICO), paired with FHA financing starting at 3.5% down up to the 2026 Maricopa FHA 1-unit limit of $557,750. Only one DPA program may be used per purchase, and an 8-hour HUD-approved homebuyer education course is required."
    }
  }
};

const SERVICE_COPY = {
  realtor: {
    keyword: "CASA",
    hookEs: "Si pagas renta en {place}, deja de pensar que necesitas el veinte por ciento para comprar casa.",
    hookEn: "If you pay rent in {place}, stop thinking you need twenty percent down to buy a home.",
    insightEs: "En {place} muchos compradores primerizos empiezan con un préstamo FHA desde el tres punto cinco por ciento, si el crédito y los documentos califican. Un profesional local puede decirte qué papeles pedir antes de ver casas.",
    insightEn: "In {place} many first-time buyers start with an FHA loan from three point five percent down, when credit and documents qualify. A local professional can tell you which papers to gather before you tour homes.",
    ctaEs: "Si quieres ver si calificas este mes, guarda este video y comenta {keyword}, y te mando la guía gratis por mensaje.",
    ctaEn: "If you want to see whether you qualify this month, save this video and comment {keyword}, and I will send the free guide by message.",
    faqQEs: "¿Cómo empezar a comprar casa en {place}?",
    faqAEs: "En {place} conviene revisar crédito, juntar taxes, paystubs y estados de cuenta, y preguntar por préstamos FHA desde 3.5% de enganche cuando el prestatario califica. Los programas locales cambian; confirma los requisitos actuales con un profesional con licencia.",
    faqQEn: "How can a first-time buyer start in {place}?",
    faqAEn: "In {place}, start by reviewing credit, gathering tax returns, paystubs, and bank statements, and asking about FHA loans from 3.5% down when the borrower qualifies. Local programs change, so confirm current rules with a licensed professional.",
    fact: "FHA loans can start at 3.5% down when the borrower qualifies. Local assistance rules vary by county."
  },
  loan_officer: {
    keyword: "FHA",
    hookEs: "Si estás pagando renta en {place}, el enganche no tiene que ser el veinte por ciento para empezar.",
    hookEn: "If you are paying rent in {place}, the down payment does not have to be twenty percent to get started.",
    insightEs: "En {place} un oficial de préstamo puede revisar crédito, ingresos y documentos, y decirte si un préstamo FHA desde el tres punto cinco por ciento encaja. Los programas locales cambian; confirma las reglas actuales antes de ofertar.",
    insightEn: "In {place} a loan officer can review credit, income, and documents, and tell you whether an FHA loan from three point five percent down fits. Local programs change, so confirm current rules before you write an offer.",
    ctaEs: "Si quieres revisar tus números este mes, guarda este video y comenta {keyword}, y te mando la guía gratis por mensaje.",
    ctaEn: "If you want to review your numbers this month, save this video and comment {keyword}, and I will send the free guide by message.",
    faqQEs: "¿Qué revisa un oficial de préstamo en {place}?",
    faqAEs: "En {place} conviene revisar crédito, ingresos, deudas y documentos antes de buscar casa. Un oficial de préstamo con licencia puede explicar opciones FHA desde 3.5% cuando el prestatario califica.",
    faqQEn: "What does a loan officer review in {place}?",
    faqAEn: "In {place}, review credit, income, debts, and documents before you shop for a home. A licensed loan officer can explain FHA options from 3.5% down when the borrower qualifies.",
    fact: "A licensed loan officer can explain FHA options from 3.5% down when the borrower qualifies. Local assistance rules vary."
  },
  hvac: {
    keyword: "CLIMA",
    hookEs: "Si el aire en {place} ya no enfría como antes, no esperes a que falle en el día más caliente.",
    hookEn: "If the air in {place} is not cooling like it used to, do not wait for it to fail on the hottest day.",
    insightEs: "En {place} un técnico local puede revisar el sistema, el filtro y el termostato, y decirte si conviene reparar o reemplazar. Pide el diagnóstico por escrito antes de autorizar el trabajo.",
    insightEn: "In {place} a local technician can check the system, filter, and thermostat, and tell you whether repair or replacement makes sense. Ask for the diagnosis in writing before you approve the work.",
    ctaEs: "Si quieres una revisión esta semana, guarda este video y comenta {keyword}, y te mando la guía local por mensaje.",
    ctaEn: "If you want a check this week, save this video and comment {keyword}, and I will send the local guide by message.",
    faqQEs: "¿Cuándo conviene revisar el aire acondicionado en {place}?",
    faqAEs: "En {place} conviene revisar el sistema antes del pico de calor, cambiar el filtro y pedir un diagnóstico escrito si el equipo ya no enfría parejo.",
    faqQEn: "When should homeowners in {place} service an air conditioner?",
    faqAEn: "In {place}, service the system before peak heat, change the filter, and ask for a written diagnosis if cooling is uneven.",
    fact: "HVAC advice stays local and practical. No seasonal savings figures are invented."
  },
  roofing: {
    keyword: "TECHO",
    hookEs: "Si ves manchas en el techo en {place}, no tapes el problema con una cubeta y ya.",
    hookEn: "If you see ceiling stains in {place}, do not stop at a bucket under the leak.",
    insightEs: "En {place} un inspector de techos puede revisar flashing, tejas o membrana y decirte si hay daño activo. Pide fotos y un alcance por escrito antes de firmar.",
    insightEn: "In {place} a roof inspector can check flashing, shingles, or membrane and tell you whether damage is active. Ask for photos and a written scope before you sign.",
    ctaEs: "Si quieres revisar el techo este mes, guarda este video y comenta {keyword}, y te mando la guía local por mensaje.",
    ctaEn: "If you want the roof checked this month, save this video and comment {keyword}, and I will send the local guide by message.",
    faqQEs: "¿Qué debe incluir una inspección de techo en {place}?",
    faqAEs: "En {place} pide fotos, el origen de la filtración y un alcance por escrito. Confirma licencia y seguro antes de autorizar una reparación.",
    faqQEn: "What should a roof inspection in {place} include?",
    faqAEn: "In {place}, ask for photos, the leak source, and a written scope. Confirm license and insurance before you authorize a repair.",
    fact: "Roofing scripts stay inspection-first and do not invent storm or insurance claim outcomes."
  },
  solar: {
    keyword: "SOLAR",
    hookEs: "Si el recibo de luz en {place} sigue subiendo, primero entiende tu consumo, no un anuncio.",
    hookEn: "If the power bill in {place} keeps climbing, start with your usage, not an ad.",
    insightEs: "En {place} un asesor local puede revisar el recibo, el techo y el consumo, y decirte si solar tiene sentido. Pide el estimado de producción por escrito.",
    insightEn: "In {place} a local advisor can review the bill, roof, and usage, and tell you whether solar fits. Ask for the production estimate in writing.",
    ctaEs: "Si quieres revisar tu recibo este mes, guarda este video y comenta {keyword}, y te mando la guía local por mensaje.",
    ctaEn: "If you want your bill reviewed this month, save this video and comment {keyword}, and I will send the local guide by message.",
    faqQEs: "¿Qué debo revisar antes de poner solar en {place}?",
    faqAEs: "En {place} revisa 12 meses de consumo, la orientación del techo y un estimado de producción por escrito. Confirma permisos locales con el instalador.",
    faqQEn: "What should I review before going solar in {place}?",
    faqAEn: "In {place}, review 12 months of usage, roof orientation, and a written production estimate. Confirm local permits with the installer.",
    fact: "Solar scripts do not invent incentive amounts or payback years."
  },
  remodeling: {
    keyword: "CASA",
    hookEs: "Si tu cocina o baño en {place} ya no funciona para tu familia, empieza por el alcance, no por el Pinterest.",
    hookEn: "If your kitchen or bath in {place} no longer works for your household, start with the scope, not a mood board.",
    insightEs: "En {place} un contratista local puede medir, listar materiales y darte un alcance por escrito. Confirma licencia, seguro y calendario antes de dar un anticipo.",
    insightEn: "In {place} a local contractor can measure, list materials, and give you a written scope. Confirm license, insurance, and schedule before you pay a deposit.",
    ctaEs: "Si quieres ordenar el proyecto este mes, guarda este video y comenta {keyword}, y te mando la guía local por mensaje.",
    ctaEn: "If you want to organize the project this month, save this video and comment {keyword}, and I will send the local guide by message.",
    faqQEs: "¿Cómo empezar una remodelación en {place}?",
    faqAEs: "En {place} define el alcance, pide un presupuesto por escrito y confirma licencia y seguro. Los permisos locales se confirman antes de demoler.",
    faqQEn: "How should a remodel start in {place}?",
    faqAEn: "In {place}, define the scope, get a written bid, and confirm license and insurance. Local permits are confirmed before demolition.",
    fact: "Remodeling scripts do not invent permit fees or project prices."
  },
  plumbing_electrical: {
    keyword: "CASA",
    hookEs: "Si en {place} el agua no sale pareja o se botan los breakers, no lo dejes para el fin de semana.",
    hookEn: "If water pressure in {place} is uneven or breakers keep tripping, do not leave it for the weekend.",
    insightEs: "En {place} un plomero o electricista local puede encontrar la causa y darte un diagnóstico por escrito. Corta el agua o la corriente si hay riesgo, y pide licencia antes de autorizar.",
    insightEn: "In {place} a local plumber or electrician can find the cause and give you a written diagnosis. Shut off water or power if there is a hazard, and ask for a license before you approve work.",
    ctaEs: "Si quieres revisar el problema esta semana, guarda este video y comenta {keyword}, y te mando la guía local por mensaje.",
    ctaEn: "If you want the issue checked this week, save this video and comment {keyword}, and I will send the local guide by message.",
    faqQEs: "¿Cuándo llamar a un plomero o electricista en {place}?",
    faqAEs: "En {place} llama si hay fuga, olor a quemado, breakers que se botan o agua que no drena. Pide diagnóstico y precio por escrito.",
    faqQEn: "When should I call a plumber or electrician in {place}?",
    faqAEn: "In {place}, call for a leak, burning smell, tripping breakers, or water that will not drain. Ask for a written diagnosis and price.",
    fact: "Trade scripts stay safety-first and do not invent code citations."
  },
  med_spa: {
    keyword: "GUIA",
    hookEs: "Si estás comparando tratamientos en {place}, empieza por la consulta, no por el filtro.",
    hookEn: "If you are comparing treatments in {place}, start with the consult, not the filter.",
    insightEs: "En {place} una consulta local puede revisar tu historial, explicar el procedimiento y decirte qué esperar. Pide quién realiza el tratamiento y qué cuidados siguen.",
    insightEn: "In {place} a local consult can review your history, explain the procedure, and tell you what to expect. Ask who performs the treatment and which aftercare follows.",
    ctaEs: "Si quieres la guía de la consulta, guarda este video y comenta {keyword}, y te la mando por mensaje.",
    ctaEn: "If you want the consult guide, save this video and comment {keyword}, and I will send it by message.",
    faqQEs: "¿Qué preguntar en una consulta de med spa en {place}?",
    faqAEs: "En {place} pregunta quién realiza el tratamiento, qué incluye la consulta y qué cuidados siguen. Los resultados varían; no hay promesas de resultado.",
    faqQEn: "What should I ask at a med spa consult in {place}?",
    faqAEn: "In {place}, ask who performs the treatment, what the consult includes, and which aftercare follows. Results vary, and no outcome is promised.",
    fact: "Med spa scripts do not promise results or invent clinical claims."
  },
  dental: {
    keyword: "GUIA",
    hookEs: "Si llevas tiempo posponiendo al dentista en {place}, empieza por una revisión, no por adivinar.",
    hookEn: "If you have been putting off the dentist in {place}, start with an exam, not a guess.",
    insightEs: "En {place} una revisión local puede decirte qué está pasando y qué opciones hay. Pide el plan y el costo por escrito antes de empezar un tratamiento.",
    insightEn: "In {place} a local exam can tell you what is going on and which options exist. Ask for the plan and cost in writing before treatment starts.",
    ctaEs: "Si quieres la guía de la primera visita, guarda este video y comenta {keyword}, y te la mando por mensaje.",
    ctaEn: "If you want the first-visit guide, save this video and comment {keyword}, and I will send it by message.",
    faqQEs: "¿Qué incluye una primera visita dental en {place}?",
    faqAEs: "En {place} una primera visita suele incluir revisión, preguntas de historial y un plan por escrito. Confirma cobertura con tu seguro.",
    faqQEn: "What does a first dental visit in {place} include?",
    faqAEn: "In {place}, a first visit usually includes an exam, history questions, and a written plan. Confirm coverage with your insurer.",
    fact: "Dental scripts do not invent prices or treatment outcomes."
  },
  legal: {
    keyword: "GUIA",
    hookEs: "Si tienes una duda legal en {place}, no armes el caso con videos sueltos.",
    hookEn: "If you have a legal question in {place}, do not build the case from random videos.",
    insightEs: "En {place} una consulta puede ordenar los hechos, los documentos y los plazos. Lleva papeles, fechas y preguntas escritas. Esto no es asesoría para tu caso.",
    insightEn: "In {place} a consult can organize the facts, documents, and deadlines. Bring papers, dates, and written questions. This is not advice for your case.",
    ctaEs: "Si quieres la lista para la consulta, guarda este video y comenta {keyword}, y te la mando por mensaje.",
    ctaEn: "If you want the consult checklist, save this video and comment {keyword}, and I will send it by message.",
    faqQEs: "¿Qué llevar a una consulta legal en {place}?",
    faqAEs: "En {place} lleva identificación, documentos, fechas y una lista de preguntas. Una consulta no sustituye representación formal.",
    faqQEn: "What should I bring to a legal consult in {place}?",
    faqAEn: "In {place}, bring identification, documents, dates, and a question list. A consult does not replace formal representation.",
    fact: "Legal scripts stay educational and do not give case-specific advice."
  },
  insurance: {
    keyword: "GUIA",
    hookEs: "Si tu póliza en {place} se renovó sin que la leyeras, revisa coberturas antes de necesitarlas.",
    hookEn: "If your policy in {place} renewed without a read-through, check the coverage before you need it.",
    insightEs: "En {place} un agente local puede revisar límites, deducibles y exclusiones con tus documentos. Pide las diferencias por escrito antes de cambiar de póliza.",
    insightEn: "In {place} a local agent can review limits, deductibles, and exclusions with your documents. Ask for the differences in writing before you switch policies.",
    ctaEs: "Si quieres la lista de revisión, guarda este video y comenta {keyword}, y te la mando por mensaje.",
    ctaEn: "If you want the review checklist, save this video and comment {keyword}, and I will send it by message.",
    faqQEs: "¿Qué revisar en una póliza en {place}?",
    faqAEs: "En {place} revisa límites, deducible, exclusiones y qué documentos pedir en un reclamo. Confirma la póliza vigente con tu agente.",
    faqQEn: "What should I review on a policy in {place}?",
    faqAEn: "In {place}, review limits, deductible, exclusions, and which documents a claim needs. Confirm the current policy with your agent.",
    fact: "Insurance scripts do not invent premiums or claim outcomes."
  },
  coaching_consulting: {
    keyword: "GUIA",
    hookEs: "Si tu negocio en {place} está ocupado pero no avanza, el problema suele ser el siguiente paso, no más ruido.",
    hookEn: "If your business in {place} is busy but stuck, the gap is usually the next step, not more noise.",
    insightEs: "En {place} una sesión de diagnóstico puede ordenar oferta, seguimiento y agenda. Llega con números reales de las últimas semanas, no con metas inventadas.",
    insightEn: "In {place} a diagnostic session can organize the offer, follow-up, and calendar. Bring real numbers from recent weeks, not invented targets.",
    ctaEs: "Si quieres la guía de la sesión, guarda este video y comenta {keyword}, y te la mando por mensaje.",
    ctaEn: "If you want the session guide, save this video and comment {keyword}, and I will send it by message.",
    faqQEs: "¿Cómo preparar una sesión de coaching en {place}?",
    faqAEs: "En {place} lleva tu oferta, cómo llegan los clientes y qué se trabó las últimas semanas. La sesión ordena el siguiente paso.",
    faqQEn: "How should I prepare for a coaching session in {place}?",
    faqAEn: "In {place}, bring your offer, how clients arrive, and what stalled in recent weeks. The session organizes the next step.",
    fact: "Coaching scripts do not promise revenue or client counts."
  },
  agency: {
    keyword: "GUIA",
    hookEs: "Si publicas en {place} y los mensajes no se contestan a tiempo, el anuncio no es el único hueco.",
    hookEn: "If you post in {place} and messages sit unanswered, the ad is not the only gap.",
    insightEs: "En {place} una agencia local puede revisar oferta, seguimiento y agenda. Pide qué se mide cada semana y quién contesta los mensajes.",
    insightEn: "In {place} a local agency can review the offer, follow-up, and calendar. Ask what is measured each week and who answers the messages.",
    ctaEs: "Si quieres la guía de revisión, guarda este video y comenta {keyword}, y te la mando por mensaje.",
    ctaEn: "If you want the review guide, save this video and comment {keyword}, and I will send it by message.",
    faqQEs: "¿Qué debe revisar una agencia local en {place}?",
    faqAEs: "En {place} revisa oferta, respuesta a mensajes, seguimiento y citas. Pide un reporte semanal con números reales.",
    faqQEn: "What should a local agency review in {place}?",
    faqAEn: "In {place}, review the offer, message replies, follow-up, and bookings. Ask for a weekly report with real numbers.",
    fact: "Agency scripts do not promise leads or rankings."
  },
  other: {
    keyword: "GUIA",
    hookEs: "Si buscas {service} en {place}, empieza por una conversación clara, no por el primer anuncio.",
    hookEn: "If you are looking for {service} in {place}, start with a clear conversation, not the first ad.",
    insightEs: "En {place} un negocio local de {service} puede explicarte el proceso, el alcance y el siguiente paso. Pide el alcance por escrito antes de pagar.",
    insightEn: "In {place} a local {service} business can explain the process, the scope, and the next step. Ask for the scope in writing before you pay.",
    ctaEs: "Si quieres la guía local, guarda este video y comenta {keyword}, y te la mando por mensaje.",
    ctaEn: "If you want the local guide, save this video and comment {keyword}, and I will send it by message.",
    faqQEs: "¿Cómo empezar con {service} en {place}?",
    faqAEs: "En {place} pide el alcance, el proceso y el siguiente paso por escrito. Confirma quién hace el trabajo antes de pagar.",
    faqQEn: "How should I start with {service} in {place}?",
    faqAEn: "In {place}, ask for the scope, process, and next step in writing. Confirm who does the work before you pay.",
    fact: "Local service scripts stay conservative and do not invent prices or results."
  }
};

SERVICE_COPY.both = SERVICE_COPY.realtor;
SERVICE_COPY.business = SERVICE_COPY.other;
SERVICE_COPY.coaching = SERVICE_COPY.coaching_consulting;
SERVICE_COPY.consulting = SERVICE_COPY.coaching_consulting;
SERVICE_COPY.local_service = SERVICE_COPY.other;
SERVICE_COPY.info_product = SERVICE_COPY.other;

export function marketKey(county, state) {
  const name = String(county || "").replace(/\s+County$/i, "").trim().toLowerCase();
  return name + "|" + String(state || "").trim().toUpperCase();
}

export function verifiedMarket(county, state) {
  const keyed = VERIFIED[marketKey(county, state)];
  if (keyed) return keyed;
  const name = String(county || "").replace(/\s+County$/i, "").trim().toLowerCase();
  if (name === "maricopa" && !String(state || "").trim()) return VERIFIED["maricopa|AZ"];
  return null;
}

export function pickKeyword(index) {
  return SCRIPT_KEYWORDS[Math.abs(Number(index) || 0) % SCRIPT_KEYWORDS.length];
}

export function countyLabel(county) {
  const name = String(county || "").trim();
  if (!name) return "";
  if (/county|parish|borough|census area/i.test(name)) return name;
  if (/^(miami-dade|district of columbia)$/i.test(name)) return name;
  return name + " County";
}

export function placeLabel(input) {
  const city = String((input && input.city) || "").trim();
  const county = countyLabel(input && input.county);
  const state = String((input && input.state) || "").trim().toUpperCase();
  const parts = [];
  if (city) parts.push(city);
  if (county && county.toLowerCase() !== city.toLowerCase()) parts.push(county);
  if (state) parts.push(state);
  return parts.join(", ") || "your area";
}

export function normalizeBusinessRole(role) {
  const value = String(role || "").trim();
  if (SERVICE_COPY[value]) return value;
  if (value === "loan officer") return "loan_officer";
  if (value === "coaching" || value === "consulting") return "coaching_consulting";
  if (value === "local_service" || value === "info_product" || value === "business") return "other";
  return value ? "other" : "business";
}

export function isHousingRole(role) {
  return HOUSING_ROLES.has(normalizeBusinessRole(role));
}

function fill(template, vars) {
  return String(template || "").replace(/\{([a-z]+)\}/g, (_all, key) => {
    const value = vars && vars[key];
    return value == null ? "" : String(value);
  });
}

function serviceCopy(role, otherLabel) {
  const key = normalizeBusinessRole(role);
  const copy = SERVICE_COPY[key] || SERVICE_COPY.other;
  if (key !== "other") return copy;
  const service = String(otherLabel || "this service").trim() || "this service";
  return {
    ...copy,
    hookEs: copy.hookEs.replace("{service}", service),
    hookEn: copy.hookEn.replace("{service}", service),
    insightEs: copy.insightEs.replaceAll("{service}", service),
    insightEn: copy.insightEn.replaceAll("{service}", service),
    faqQEs: copy.faqQEs.replaceAll("{service}", service),
    faqAEs: copy.faqAEs.replaceAll("{service}", service),
    faqQEn: copy.faqQEn.replaceAll("{service}", service),
    faqAEn: copy.faqAEn.replaceAll("{service}", service)
  };
}

export function localMarketSeed(input) {
  const county = String((input && input.county) || "").trim();
  const city = String((input && input.city) || "").trim();
  const state = String((input && input.state) || "").trim().toUpperCase();
  const role = normalizeBusinessRole(input && input.role);
  const place = placeLabel({ city, county, state });
  const compact = (city || county || "Local").replace(/\s+/g, "");
  return {
    county,
    city,
    state,
    role,
    place,
    source: "local_market_fallback",
    hashtags: [compact + "Local", compact + "Homes", "CasasEn" + compact].filter((tag) => tag.length > 4)
  };
}

export function buildReelScript(input) {
  const language = input && input.language === "en" ? "en" : "es";
  const county = String((input && input.county) || "").trim();
  const city = String((input && input.city) || "").trim();
  const state = String((input && input.state) || "").toUpperCase();
  const role = normalizeBusinessRole(input && input.role);
  const handle = String((input && input.igHandle) || "").replace(/^@/, "");
  const place = placeLabel({ city, county, state });
  const verified = isHousingRole(role) ? verifiedMarket(county, state) : null;
  const copy = serviceCopy(role, input && input.businessTypeOther);
  const keyword = String((input && input.keyword) || (isHousingRole(role) ? pickKeyword(input && input.sequence) : copy.keyword) || "GUIA").toUpperCase();
  const vars = { place, keyword, service: String((input && input.businessTypeOther) || "this service") };
  const hookEs = verified
    ? "Si pagas renta en " + verified.cities + ", deja de pensar que necesitas sesenta mil dólares para comprar casa."
    : fill(copy.hookEs, vars);
  const hookEn = verified
    ? "If you pay rent in Phoenix or the West Valley, stop thinking you need sixty thousand dollars to buy a home."
    : fill(copy.hookEn, vars);
  const insightEs = verified ? verified.insightEs : fill(copy.insightEs, vars);
  const insightEn = verified ? verified.insightEn : fill(copy.insightEn, vars);
  const ctaEs = fill(copy.ctaEs, vars);
  const ctaEn = fill(copy.ctaEn, vars);
  const hook = language === "en" ? hookEn : hookEs;
  const insight = language === "en" ? insightEn : insightEs;
  const cta = language === "en" ? ctaEn : ctaEs;
  const voiceover = [hook, insight, cta].join(" ");
  const faq = verified ? verified.faq : {
    questionEs: fill(copy.faqQEs, vars),
    answerEs: fill(copy.faqAEs, vars),
    questionEn: fill(copy.faqQEn, vars),
    answerEn: fill(copy.faqAEn, vars)
  };
  const seed = localMarketSeed({ county, city, state, role });
  return {
    structure: "Hook -> Insight -> CTA",
    language,
    durationTargetSec: [30, 35],
    keyword,
    voice: language === "en" ? { id: "rex", language: "en-US" } : { id: "rex", language: "es-MX" },
    hook,
    insight,
    cta,
    voiceover,
    caption: captionFor({ language, place, keyword, hook, housing: isHousingRole(role) }),
    beats: [
      { id: "hook", text: hook },
      { id: "insight", text: insight },
      { id: "cta", text: cta }
    ],
    client: {
      name: String((input && input.name) || ""),
      role,
      igHandle: handle,
      county: countyLabel(county) || county,
      city,
      state,
      place,
      language
    },
    publishing: {
      isTrialReel: true,
      graduationStrategy: "SS_PERFORMANCE",
      minFollowers: 200
    },
    verifiedFacts: verified ? verified.facts : [copy.fact],
    marketSeed: seed,
    geoHandoff: {
      county: place,
      clientHandle: handle ? "@" + handle : "",
      faqs: [faq],
      faqQuestionEs: faq.questionEs,
      faqQuestionEn: faq.questionEn,
      keyFacts: verified ? verified.facts : []
    }
  };
}

function captionFor({ language, place, keyword, hook, housing }) {
  const tag = String(place || "Local").replace(/[^A-Za-z0-9]+/g, "");
  if (language === "en") {
    const extra = housing ? " #FirstTimeBuyer #FHA" : " #LocalBusiness";
    return hook + "\n\nSave this video and comment " + keyword + " for the free " + place + " guide.\n\n#" + tag + extra;
  }
  const extra = housing ? " #PrimerosCompradores #CasaPropia" : " #NegocioLocal";
  return hook + "\n\nGuarda este video y comenta " + keyword + " para enviarte la guía gratis de " + place + ".\n\n#" + tag + extra;
}

export function dmTextForKeyword(keyword, language, county, city, state) {
  const key = String(keyword || "CASA").toUpperCase();
  const place = placeLabel({ county, city, state }) || countyLabel(county) || "your area";
  if (language === "en") {
    return "Here is the free " + place + " guide. Reply with your timeline and I will help you with the next step. Keyword: " + key + ".";
  }
  return "Aquí está la guía gratis de " + place + ". Responde con tu plazo y te ayudo con el siguiente paso. Palabra: " + key + ".";
}
